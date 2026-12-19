import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import crypto from 'node:crypto'
import { ConfigStore, normalizeConfig, validatePatch, publicConfig, parseRepoSpec, compareVersions, PACKAGE_NAME } from '../src/config.js'
import { OllamaError, failureOf } from '../src/errors.js'
import { toOllamaMessages, toOllamaTools, resolveThink, buildChatPayload, summarizeShow, describeModel } from '../src/mapper.js'
import { OllamaAdapter } from '../src/adapter.js'
import { normalizeChatRequest, executeDemoTool, runChat, MAX_TOOL_ROUNDS } from '../src/chat-service.js'
import { RuntimeManager, detectEngine } from '../src/runtime.js'
import { SelfUpdater, gitBlobSha } from '../src/self-update.js'
import { EngineInstaller } from '../src/engine-installer.js'
import { createApi } from '../src/http-api.js'

const temp = (label) => fsp.mkdtemp(path.join(os.tmpdir(), `ollama-local-${label}-`))
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const jsonResponse = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json' } })
const ndjson = (chunks, status = 200) => new Response(chunks.map((chunk) => `${JSON.stringify(chunk)}\n`).join(''), { status, headers: { 'content-type': 'application/x-ndjson' } })
async function tempStore(label, patch = {}) {
  const dir = await temp(label)
  const store = new ConfigStore(path.join(dir, 'config.json'))
  store.loadSync()
  if (Object.keys(patch).length) await store.update(patch)
  return { dir, store }
}
async function collect(iterable) {
  const out = []
  for await (const value of iterable) out.push(value)
  return out
}

test('configuration validates, persists and keeps secrets out of the public view', async () => {
  const defaults = normalizeConfig(null)
  assert.equal(defaults.numCtx, 8192)
  assert.equal(defaults.maxTokens, 0)
  assert.equal(defaults.temperature, 0.7)
  assert.equal(defaults.autoStart, true)
  const { version: _internal, ...visible } = defaults
  assert.deepEqual(publicConfig({ ...defaults, version: 'internal' }), visible)
  assert.throws(() => validatePatch({ numCtx: 100 }), /超出范围/)
  assert.throws(() => validatePatch({ temperature: NaN }), /必须是数字/)
  assert.throws(() => validatePatch({ host: 'bad host' }), /只能是/)
  assert.throws(() => validatePatch({ host: '0.0.0.0' }), /只能是/)
  assert.deepEqual(validatePatch({ unknown: 'ignored', temperature: 0.2 }), { temperature: 0.2 })
  const { dir, store } = await tempStore('config')
  await store.update({ defaultModel: 'qwen3:8b', thinkMode: 'on', temperature: 0.3, numCtx: 8192 })
  const reloaded = new ConfigStore(store.file)
  reloaded.loadSync()
  assert.equal(reloaded.config.defaultModel, 'qwen3:8b')
  assert.equal(reloaded.config.thinkMode, 'on')
  assert.equal(reloaded.config.numCtx, 8192)
  await fsp.rm(dir, { recursive: true, force: true })
})

test('repository specs and semantic versions are parsed strictly', () => {
  assert.deepEqual(parseRepoSpec('git+https://github.com/acme/dsh-ollama-local.git'), { owner: 'acme', repo: 'dsh-ollama-local', slug: 'acme/dsh-ollama-local', url: 'https://github.com/acme/dsh-ollama-local' })
  assert.equal(parseRepoSpec('github:acme/repo').owner, 'acme')
  assert.equal(parseRepoSpec('https://gitlab.com/acme/repo'), null)
  assert.equal(parseRepoSpec('owner/../repo'), null)
  assert.equal(compareVersions('1.2.0', '1.10.0'), -1)
  assert.equal(compareVersions('v2.0.0', '2.0.0'), 0)
  assert.equal(compareVersions('2.0.0-rc.1', '2.0.0'), -1)
  assert.equal(compareVersions('2.0.0-rc.2', '2.0.0-rc.10'), -1)
  assert.equal(compareVersions('2.0.0-alpha', '2.0.0-alpha.1'), -1)
  assert.equal(compareVersions('2.0.0-alpha.1', '2.0.0-alpha.beta'), -1)
  assert.equal(compareVersions('2.0.0+2', '2.0.0+9'), 0)
})

test('message mapping keeps system, reasoning, tool calls and tool results in order', () => {
  const tools = [
    { name: 'read', description: 'Read a file', parameters: { type: 'object', properties: { path: { type: 'string' } } } },
    { name: 'read', description: 'duplicate' },
    { name: 'empty' },
    null,
  ]
  assert.deepEqual(toOllamaTools(tools), [
    { type: 'function', function: { name: 'read', description: 'Read a file', parameters: { type: 'object', properties: { path: { type: 'string' } } } } },
    { type: 'function', function: { name: 'empty', description: '', parameters: { type: 'object', properties: {} } } },
  ])
  assert.equal(toOllamaTools([]), undefined)
  const messages = toOllamaMessages({
    system: 'root system',
    messages: [
      { role: 'system', content: 'extra system' },
      { role: 'developer', content: [{ type: 'text', text: 'dev rule' }] },
      { role: 'user', content: [{ type: 'text', text: 'look' }, { type: 'image', data: 'ignored' }] },
      { role: 'assistant', content: '' },
      { role: 'assistant', content: [{ type: 'reasoning', text: 'plan' }, { type: 'text', text: 'calling' }, { type: 'tool-call', id: 'c1', name: 'read', arguments: '{"path":"a.txt"}' }] },
      { role: 'tool', toolCallId: 'c1', content: [{ type: 'text', text: 'file text' }] },
      { role: 'tool', toolCallId: 'missing', toolName: 'search', isError: true, content: 'bad' },
    ],
  })
  assert.deepEqual(messages, [
    { role: 'system', content: 'root system\n\nextra system\n\ndev rule' },
    { role: 'user', content: 'look\n[图片附件：当前路线仅发送文本，未附图片内容]' },
    { role: 'assistant', content: 'calling', thinking: 'plan', tool_calls: [{ function: { name: 'read', arguments: { path: 'a.txt' } } }] },
    { role: 'tool', tool_name: 'read', content: 'file text' },
    { role: 'tool', tool_name: 'search', content: '[工具返回错误]\nbad' },
  ])
})

test('payload honors reasoning, sampling, stop sequences and context limits', () => {
  const base = { ...normalizeConfig(null), temperature: 0.6, topP: 0.9, numCtx: 8192, maxTokens: 2048, keepAlive: '10m', thinkMode: 'on' }
  const payload = buildChatPayload({ model: 'qwen3:8b', messages: [{ role: 'user', content: 'hi' }], temperature: 0.1, maxTokens: 50, reasoningEffort: 'off', stop: ['END', 3, ''] }, base)
  assert.equal(payload.model, 'qwen3:8b')
  assert.equal(payload.stream, true)
  assert.equal(payload.keep_alive, '10m')
  assert.deepEqual(payload.options, { temperature: 0.1, top_p: 0.9, num_ctx: 8192, num_predict: 50, stop: ['END'] })
  assert.equal(payload.think, false)
  assert.equal('tools' in payload, false)
  assert.throws(() => buildChatPayload({}, base), /缺少模型名称/)
  assert.equal(resolveThink({ reasoningEffort: 'auto' }, { thinkMode: 'off' }), false)
  assert.equal(resolveThink({ reasoningEffort: 'auto' }, { thinkMode: 'auto' }), undefined)
  assert.equal(resolveThink({ reasoningEffort: 'high' }, { thinkMode: 'off' }), true)
  assert.deepEqual(summarizeShow({ model_info: { 'general.architecture': 'qwen', 'qwen.context_length': 32768, 'other.context_length': 1 }, capabilities: ['completion', 'thinking'], details: { family: 'qwen3' } }), { contextLength: 32768, capabilities: ['completion', 'thinking'], details: { family: 'qwen3' } })
  assert.match(describeModel({ name: 'qwen3:8b', details: { parameter_size: '8.2B', quantization_level: 'Q4_K_M', family: 'qwen3' } }, { capabilities: ['tools', 'thinking'] }).description, /8.2B.*Q4_K_M.*工具调用/)
})

test('adapter catalog exposes effective context, capabilities and reasoning efforts', async () => {
  const { store } = await tempStore('catalog', { numCtx: 8192, maxTokens: 777 })
  const calls = []
  const fetchImpl = async (url, init) => {
    calls.push({ url, init })
    if (url.endsWith('/api/tags')) return jsonResponse({ models: [
      { name: 'qwen3:8b', size: 5_000_000_000, digest: 'aaa', modified_at: '2026-01-01T00:00:00Z', details: { family: 'qwen3' } },
      { name: 'nomic-embed-text:latest', size: 100, digest: 'bbb', details: {} },
    ] })
    const body = JSON.parse(init.body)
    if (body.model === 'qwen3:8b') return jsonResponse({ capabilities: ['completion', 'tools', 'thinking'], model_info: { 'qwen3.context_length': 32768 }, details: { family: 'qwen3', parameter_size: '8.2B' } })
    return jsonResponse({ capabilities: ['embedding'], model_info: { 'bert.context_length': 8192 }, details: {} })
  }
  const adapter = new OllamaAdapter(store, { fetchImpl })
  const records = await adapter.describeInstalled()
  assert.equal(records.find((item) => item.id === 'qwen3:8b').effectiveContext, 8192)
  assert.equal(records.find((item) => item.id === 'qwen3:8b').chatCapable, true)
  assert.equal(records.find((item) => item.id === 'nomic-embed-text:latest').chatCapable, false)
  assert.equal(calls.length, 3)
  const models = await adapter.listModels()
  assert.equal(models.length, 1)
  assert.equal(models[0].id, 'qwen3:8b')
  assert.equal(models[0].badge.text.zh, '工具')
  const info = await adapter.resolveModel('ollama-local', 'qwen3:8b')
  assert.equal(info.provider, 'ollama-local')
  assert.equal(info.context.contextWindow, 8192)
  assert.equal(info.defaultMaxTokens, 777)
  assert.deepEqual(info.reasoning.efforts.map((effort) => effort.id), ['off', 'auto', 'on'])
  assert.equal(info.reasoning.defaultEffort, 'auto')
  assert.deepEqual(adapter.providerInfo(), { id: 'ollama-local', name: 'Ollama（本地）' })
  // DSH's LlmRuntime invokes the base-class contract methods on every adapter.
  assert.equal(adapter.providerRetryPolicy('ollama-local'), undefined)
  assert.equal(adapter.imageRequestPricing('ollama-local', 'qwen3:8b'), undefined)
  assert.deepEqual(adapter.imageRequestTarget('ollama-local', 'qwen3:8b', { width: 320, height: 200, bytes: 1234 }), { width: 320, height: 200, maxImageBytes: 1234, imageTargetBytes: 1234 })
  const prepared = await adapter.prepareCall('ollama-local', 'qwen3:8b')
  assert.equal(typeof prepared.stream, 'function')
  assert.equal(prepared.model.context.contextWindow, 8192)
})

test('adapter streaming normalizes thinking, text, tool calls, usage and terminal conditions', async () => {
  const { store } = await tempStore('stream')
  let script = []
  let captured
  const fetchImpl = async (url, init) => {
    captured = { url, headers: init.headers, body: JSON.parse(init.body) }
    if (script.error) return new Response(script.error.body, { status: script.error.status })
    return ndjson(script.chunks)
  }
  const adapter = new OllamaAdapter(store, { fetchImpl })
  script = { chunks: [
    { message: { role: 'assistant', thinking: '先想', content: '' }, done: false },
    { message: { role: 'assistant', thinking: '再想', content: '答' }, done: false },
    { message: { role: 'assistant', content: '案' }, done: false },
    { message: { role: 'assistant', content: '', tool_calls: [{ function: { name: 'read', arguments: '{"path":"a.txt"}' } }, { function: { name: 'time', arguments: { time_zone: 'UTC' } } }] }, done: false },
    { message: { role: 'assistant', content: '' }, done: true, done_reason: 'stop', prompt_eval_count: 12, eval_count: 5 },
  ] }
  const events = await collect(adapter.stream({ model: 'qwen3:8b', messages: [{ role: 'user', content: '你好' }], tools: [{ name: 'read', description: 'read', parameters: { type: 'object' } }], reasoningEffort: 'on' }))
  assert.equal(captured.url, 'http://127.0.0.1:11434/api/chat')
  assert.equal(captured.body.think, true)
  assert.equal(captured.body.tools[0].function.name, 'read')
  assert.match(captured.headers['user-agent'], /deepseek-harness|^dsh-/i)
  assert.deepEqual(events.filter((event) => event.type === 'block-start').map((event) => [event.index, event.blockType]), [[0, 'reasoning'], [1, 'text'], [2, 'tool-call'], [3, 'tool-call']])
  assert.equal(events.filter((event) => event.type === 'reasoning-delta').map((event) => event.text).join(''), '先想再想')
  assert.equal(events.filter((event) => event.type === 'text-delta').map((event) => event.text).join(''), '答案')
  const ends = events.filter((event) => event.type === 'block-end')
  assert.deepEqual(ends[0].block, { type: 'reasoning', text: '先想再想' })
  assert.deepEqual(ends[1].block, { type: 'text', text: '答案' })
  assert.equal(ends[2].block.type, 'tool-call')
  assert.equal(ends[2].block.name, 'read')
  assert.deepEqual(JSON.parse(ends[2].block.arguments), { path: 'a.txt' })
  assert.match(ends[2].block.id, /^ollama_/)
  assert.notEqual(ends[3].block.id, ends[2].block.id)
  assert.deepEqual(events.find((event) => event.type === 'usage'), { type: 'usage', usage: { inputTokens: 12, outputTokens: 5, totalTokens: 17 } })
  assert.deepEqual(events.at(-1), { type: 'finish', reason: { kind: 'tool-calls' } })

  const finishKind = async (chunks) => {
    script = { chunks }
    const out = await collect(adapter.stream({ model: 'm', messages: [{ role: 'user', content: 'x' }] }))
    return out.at(-1)
  }
  assert.deepEqual(await finishKind([{ message: { content: 'ok' }, done: true }]), { type: 'finish', reason: { kind: 'stop' } })
  assert.deepEqual(await finishKind([{ message: { content: 'ok' }, done: true, done_reason: 'length' }]), { type: 'finish', reason: { kind: 'max-tokens' } })
  assert.equal((await finishKind([{ message: { content: '' }, done: true, prompt_eval_count: 3, eval_count: 0 }])).reason.failure.code, 'EMPTY_RESPONSE')
  assert.equal((await finishKind([{ message: { content: 'half' }, done: false }])).reason.failure.code, 'STREAM_INTERRUPTED')
  assert.equal((await finishKind([{ error: 'model runner crashed', status: 500 }])).reason.failure.code, 'SERVER')
  script = { error: { status: 404, body: 'model "missing" not found' } }
  assert.equal((await collect(adapter.stream({ model: 'missing', messages: [] }))).at(-1).reason.failure.code, 'MODEL_NOT_FOUND')
  script = { chunks: [] }
  assert.equal((await collect(adapter.stream({ messages: [] }))).at(-1).reason.failure.code, 'INVALID_REQUEST')
})

test('chat normalization rejects malformed or oversized input', () => {
  const config = normalizeConfig(null)
  assert.equal(normalizeChatRequest({ model: 'qwen3:8b', messages: [{ role: 'user', content: 'hi' }] }, config).numCtx, 8192)
  assert.throws(() => normalizeChatRequest({ model: 'bad model', messages: [] }, config), /有效的本地模型/)
  assert.throws(() => normalizeChatRequest({ model: 'm', messages: [{ role: 'admin', content: 'x' }] }, config), /无效角色/)
  assert.throws(() => normalizeChatRequest({ model: 'm', messages: [{ role: 'user', content: 3 }] }, config), /必须是字符串/)
  assert.throws(() => normalizeChatRequest({ model: 'm', messages: [{ role: 'assistant', content: 'x' }] }, config), /请输入要发送的消息/)
  assert.throws(() => normalizeChatRequest({ model: 'm', messages: [{ role: 'user', content: 'x' }, { role: 'assistant', content: 'y' }] }, config), /最后一条消息不能是 assistant/)
  assert.throws(() => normalizeChatRequest({ model: 'm', messages: [{ role: 'user', content: 'x' }], temperature: 9 }, config), /温度/)
  assert.throws(() => normalizeChatRequest({ model: 'm', messages: [{ role: 'tool', content: 'x' }] }, config), /tool_name/)
  assert.equal(normalizeChatRequest({ model: 'm', messages: [{ role: 'user', content: 'x' }], temperature: 0, maxTokens: 0, toolsEnabled: false }, config).temperature, 0)
})

test('chat tool loop executes only the time whitelist and feeds results back', async () => {
  const now = new Date('2026-12-19T08:00:00Z')
  const config = normalizeConfig(null)
  const ok = executeDemoTool('get_current_time', { time_zone: 'Asia/Shanghai' }, now)
  assert.equal(ok.ok, true)
  assert.equal(ok.timezone, 'Asia/Shanghai')
  assert.match(ok.formatted, /2026/)
  assert.equal(executeDemoTool('get_current_time', { time_zone: 'Not/AZone' }, now).ok, false)
  assert.equal(executeDemoTool('exec_shell', {}, now).ok, false)
  const payloads = []
  let round = 0
  const fetchImpl = async (_url, init) => {
    const payload = JSON.parse(init.body)
    payloads.push(payload)
    round += 1
    if (round === 1) return ndjson([
      { message: { role: 'assistant', thinking: 'need clock', content: '', tool_calls: [{ function: { name: 'get_current_time', arguments: { time_zone: 'Asia/Shanghai' } } }] }, done: false },
      { message: { role: 'assistant', content: '' }, done: true, prompt_eval_count: 20, eval_count: 4 },
    ])
    return ndjson([
      { message: { role: 'assistant', content: '现在是北京时间 16:00。' }, done: false },
      { message: { role: 'assistant', content: '' }, done: true, done_reason: 'stop', prompt_eval_count: 35, eval_count: 9 },
    ])
  }
  const events = await collect(runChat({ model: 'qwen3:8b', messages: [{ role: 'user', content: '现在几点？' }] }, config, undefined, { fetchImpl, now: () => now }))
  assert.equal(payloads.length, 2)
  assert.equal(payloads[0].tools[0].function.name, 'get_current_time')
  const toolMessage = payloads[1].messages.find((message) => message.role === 'tool')
  assert.equal(toolMessage.tool_name, 'get_current_time')
  assert.equal(JSON.parse(toolMessage.content).timezone, 'Asia/Shanghai')
  assert.equal(payloads[1].messages.some((message) => message.role === 'assistant' && Array.isArray(message.tool_calls)), true)
  assert.equal(events.filter((event) => event.type === 'tool_result').length, 1)
  assert.equal(events.filter((event) => event.type === 'content_delta').map((event) => event.text).join(''), '现在是北京时间 16:00。')
  assert.deepEqual(events.at(-1), { type: 'done', reason: 'stop', rounds: 2 })
})

test('chat loop reports unknown tools, respects disabled tools and caps runaway calls', async () => {
  const config = normalizeConfig(null)
  const seen = []
  const call = { function: { name: 'delete_everything', arguments: {} } }
  const fetchImpl = async (_url, init) => {
    const payload = JSON.parse(init.body)
    seen.push(payload)
    return ndjson([{ message: { role: 'assistant', content: '', tool_calls: [call] }, done: true }])
  }
  const unknown = await collect(runChat({ model: 'm', messages: [{ role: 'user', content: 'x' }], toolsEnabled: false }, config, undefined, { fetchImpl }))
  assert.equal('tools' in seen[0], false)
  assert.equal(unknown.find((event) => event.type === 'tool_result').ok, false)
  assert.equal(unknown.at(-1).code, 'TOOL_LOOP_LIMIT')
  assert.equal(seen.length, MAX_TOOL_ROUNDS)
})

test('runtime detects binaries and only controls its own child process', async () => {
  const home = await temp('runtime')
  const exe = path.join(home, 'custom-ollama.exe')
  await fsp.writeFile(exe, 'fixture')
  const info = detectEngine({ enginePath: exe }, { homeDir: home, platform: 'win32', env: {}, skipVersion: true })
  assert.equal(info.found, true)
  assert.equal(info.path, exe)
  assert.equal(info.source, 'configured')
  const { store } = await tempStore('runtime-store')
  const runtime = new RuntimeManager(store, { homeDir: home })
  runtime.probe = async () => '0.15.0'
  runtime.engineInfo = () => ({ found: true, path: exe, source: 'configured', version: '0.15.0' })
  runtime.owned = false
  const status = await runtime.status()
  assert.equal(status.running, true)
  assert.equal(status.owned, false)
  assert.equal(status.endpoint, 'http://127.0.0.1:11434')
  assert.deepEqual(await runtime.start(), { started: false, version: '0.15.0' })
  await assert.rejects(runtime.stop(), /外部进程启动/)
  runtime.probe = async () => undefined
  runtime.engineInfo = () => ({ found: false, path: '' })
  await assert.rejects(runtime.start(), /未找到 Ollama/)
  await fsp.rm(home, { recursive: true, force: true })
})

class MockGitHub {
  constructor(commit, files, version) {
    this.commit = commit
    this.files = files
    this.version = version
    this.requests = []
  }
  async fetch(url) {
    url = String(url)
    this.requests.push(url)
    const files = { 'package.json': Buffer.from(`${JSON.stringify({ name: PACKAGE_NAME, version: this.version }, null, 2)}\n`), ...this.files }
    if (url.includes('/commits/')) return jsonResponse({ sha: this.commit })
    if (url.includes('/contents/package.json')) return new Response(files['package.json'])
    if (url.includes('/git/trees/')) return jsonResponse({ truncated: false, tree: Object.entries(files).map(([name, buffer]) => ({ path: name, type: 'blob', mode: '100644', sha: gitBlobSha(buffer) })) })
    const match = /\/git\/blobs\/([0-9a-f]{40})$/.exec(url)
    if (match) {
      for (const [name, buffer] of Object.entries(files)) if (gitBlobSha(buffer) === match[1]) return new Response(buffer)
    }
    return jsonResponse({ message: 'Not Found' }, 404)
  }
}

test('self updater snapshots, writes changed blobs and records no-op remote trees', async () => {
  const root = await temp('updater')
  const pluginDir = path.join(root, 'plugin')
  const dataDir = path.join(root, 'data')
  await fsp.mkdir(path.join(pluginDir, 'src'), { recursive: true })
  const configFile = path.join(pluginDir, 'config.json')
  const store = new ConfigStore(configFile)
  store.loadSync()
  await store.update({ updateRepo: 'https://github.com/acme/dsh-ollama-local', updateRef: 'main' })
  const localManifest = Buffer.from(`${JSON.stringify({ name: PACKAGE_NAME, version: '0.1.0' }, null, 2)}\n`)
  const oldSource = Buffer.from('export const version = 1\n')
  await fsp.writeFile(path.join(pluginDir, 'package.json'), localManifest)
  await fsp.writeFile(path.join(pluginDir, 'src', 'index.js'), oldSource)

  const same = new MockGitHub('a'.repeat(40), { 'src/index.js': oldSource }, '0.1.0')
  const updater = new SelfUpdater(store, { pluginDir, dataDir, currentVersion: '0.1.0', fetchImpl: (...args) => same.fetch(...args) })
  const first = await updater.check()
  assert.equal(first.ok, true)
  assert.equal(first.available, true)
  const noop = await updater.apply()
  assert.equal(noop.updated, false)
  assert.equal(noop.upToDate, true)
  assert.equal(noop.changedFiles, 0)
  assert.equal(updater.state().installedCommit, 'a'.repeat(40))
  assert.equal(await fsp.stat(path.join(dataDir, 'updates', 'backups')).catch(() => null), null)
  assert.equal((await updater.check()).available, false)

  const newManifest = Buffer.from(`${JSON.stringify({ name: PACKAGE_NAME, version: '0.2.0' })}\n`)
  const newSource = Buffer.from('export const version = 2\n')
  const changed = new MockGitHub('b'.repeat(40), { 'src/index.js': newSource, 'src/new.js': Buffer.from('new\n') }, '0.2.0')
  const update2 = new SelfUpdater(store, { pluginDir, dataDir, currentVersion: '0.1.0', fetchImpl: (...args) => changed.fetch(...args) })
  assert.equal((await update2.check()).available, true)
  const result = await update2.apply()
  assert.equal(result.updated, true)
  assert.equal(result.toVersion, '0.2.0')
  assert.equal(result.changedFiles, 3)
  assert.equal(await fsp.readFile(path.join(pluginDir, 'src', 'index.js'), 'utf8'), 'export const version = 2\n')
  assert.equal(await fsp.readFile(path.join(pluginDir, 'src', 'new.js'), 'utf8'), 'new\n')
  assert.match(JSON.parse(await fsp.readFile(path.join(pluginDir, 'package.json'), 'utf8')).version, /0\.2\.0/)
  assert.ok(fs.existsSync(path.join(result.backupDir, 'src', 'index.js')))
  assert.match(await fsp.readFile(path.join(result.backupDir, 'src', 'index.js'), 'utf8'), /version = 1/)
  assert.equal(update2.state().installedCommit, 'b'.repeat(40))
  assert.equal(update2.state().changedFiles, 3)
  assert.equal(changed.requests.some((url) => url.includes('/commits/main')), true)
  await fsp.rm(root, { recursive: true, force: true })
})

test('self updater rejects a lower remote version and rolls back partial writes', async () => {
  const root = await temp('rollback')
  const pluginDir = path.join(root, 'plugin')
  const dataDir = path.join(root, 'data')
  await fsp.mkdir(path.join(pluginDir, 'blocked.js'), { recursive: true })
  await fsp.mkdir(dataDir)
  const configFile = path.join(root, 'config.json')
  const store = new ConfigStore(configFile)
  store.loadSync()
  await store.update({ updateRepo: 'acme/repo', updateRef: 'main' })
  await fsp.writeFile(path.join(pluginDir, 'package.json'), Buffer.from('{"name":"dsh-ollama-local","version":"0.1.0"}\n'))
  // A directory at a target file path makes that target's final rename fail.
  await fsp.mkdir(path.join(pluginDir, 'blocked.js'), { recursive: true })
  const failing = new MockGitHub('c'.repeat(40), { 'src/changed.js': Buffer.from('new\n'), 'blocked.js': Buffer.from('will fail\n') }, '0.2.0')
  const updater = new SelfUpdater(store, { pluginDir, dataDir, currentVersion: '0.1.0', fetchImpl: (...args) => failing.fetch(...args) })
  // Earlier writes must be reverted and newly added files removed.
  await assert.rejects(updater.apply(), /已从快照回滚/)
  assert.match(await fsp.readFile(path.join(pluginDir, 'package.json'), 'utf8'), /0\.1\.0/)
  assert.equal(fs.existsSync(path.join(pluginDir, 'src', 'changed.js')), false)
  assert.equal(updater.state().installedCommit, undefined)
  const lower = new MockGitHub('d'.repeat(40), {}, '0.0.9')
  const down = new SelfUpdater(store, { pluginDir, dataDir, currentVersion: '0.1.0', fetchImpl: (...args) => lower.fetch(...args) })
  await assert.rejects(down.apply(), /低于当前版本/)
  await fsp.rm(root, { recursive: true, force: true })
})

test('runtime installer verifies asset checksum before extracting', async () => {
  const home = await temp('installer')
  const { store } = await tempStore('installer-store')
  const runtime = { start: async () => ({}) }
  const bytes = Buffer.alloc(12_345, 7)
  let downloads = 0
  const fetchImpl = async (url) => {
    if (String(url).endsWith('/releases/latest')) return jsonResponse({ tag_name: 'v0.15.0', assets: [{ name: 'ollama-windows-amd64.zip', size: bytes.length, browser_download_url: 'https://example.invalid/ollama.zip', digest: `sha256:${'0'.repeat(64)}` }] })
    downloads += 1
    return new Response(bytes, { headers: { 'content-length': String(bytes.length) } })
  }
  const installer = new EngineInstaller(store, runtime, { homeDir: home, fetchImpl, platform: 'win32', arch: 'x64' })
  installer.start()
  for (let i = 0; i < 100 && installer.snapshot().active; i += 1) await sleep(20)
  const state = installer.snapshot()
  assert.equal(state.active, false)
  assert.equal(state.phase, 'error')
  assert.match(state.error, /SHA-256 校验失败/)
  assert.equal(state.version, '0.15.0')
  assert.equal(downloads, 1)
  const downloadsDir = path.join(home, 'downloads')
  assert.deepEqual(await fsp.readdir(downloadsDir), [])
  const other = new EngineInstaller(store, runtime, { homeDir: home, fetchImpl, platform: 'darwin', arch: 'arm64' })
  other.start()
  for (let i = 0; i < 100 && other.snapshot().active; i += 1) await sleep(10)
  assert.equal(other.snapshot().phase, 'error')
  assert.match(other.snapshot().error, /仅支持 Windows x64/)
  await fsp.rm(home, { recursive: true, force: true })
})

test('HTTP API keeps same-origin checks, reports status and validates updates', async () => {
  const { store } = await tempStore('api')
  const runtime = {
    status: async () => ({ running: false, version: null, owned: false, starting: false, endpoint: 'http://127.0.0.1:11434', engine: { found: false }, logs: [], lastError: null }),
    start: async () => ({}),
    engineInfo: () => ({ found: false }),
  }
  const updater = { check: async () => ({ ok: true, configured: true, available: false, currentVersion: '0.1.0', remoteVersion: '0.1.0', summary: '当前已是最新版本' }), apply: async () => ({ updated: false }) }
  const api = createApi({ store, runtime, adapter: {}, installer: { snapshot: () => ({ active: false }), start: () => ({}), cancel() {} }, updater, version: '0.1.0', dataDir: '/tmp/unused', onCatalogChanged: () => {} })
  const server = http.createServer(api.handler)
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${server.address().port}`
  try {
    const status = await (await fetch(`${base}/api/ollama-local/status`)).json()
    assert.equal(status.ok, true)
    assert.equal(status.plugin.version, '0.1.0')
    assert.equal(status.config.numCtx, 8192)
    const rejected = await fetch(`${base}/api/ollama-local/config`, { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://evil.example' }, body: JSON.stringify({ temperature: 0.2 }) })
    assert.equal(rejected.status, 403)
    assert.equal((await rejected.json()).code, 'CSRF')
    const invalid = await fetch(`${base}/api/ollama-local/config`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ numCtx: 99 }) })
    assert.equal(invalid.status, 500)
    assert.equal((await invalid.json()).ok, false)
    const invalidJson = await fetch(`${base}/api/ollama-local/config`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{oops' })
    assert.equal(invalidJson.status, 400)
    const update = await (await fetch(`${base}/api/ollama-local/update/check`)).json()
    assert.equal(update.ok, true)
    assert.equal(update.available, false)
    api.dispose()
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
})
