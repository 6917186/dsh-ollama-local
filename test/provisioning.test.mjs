import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { buildLaunchEnv, terminateOwned } from '../src/runtime.js'
import { ModelProvisioner } from '../src/model-prepare.js'
import { ConfigStore, TARGET_MODEL } from '../src/config.js'
import { createApi, API_PREFIX } from '../src/http-api.js'

test('device mode builds a clean launch environment for the owned runtime', () => {
  const base = { PATH: 'x', OLLAMA_HOST: '0.0.0.0:9999', CUDA_VISIBLE_DEVICES: '0', OLLAMA_LLM_LIBRARY: 'rocm', OLLAMA_KEEP_ALIVE: '15m' }
  const cpu = buildLaunchEnv({ host: '127.0.0.1', port: 11434, modelsDir: 'D:\\models', device: 'cpu' }, base)
  assert.equal(cpu.OLLAMA_HOST, '127.0.0.1:11434')
  assert.equal(cpu.OLLAMA_MODELS, 'D:\\models')
  assert.equal(cpu.OLLAMA_KEEP_ALIVE, '15m', 'unrelated inherited settings stay intact')
  assert.equal(cpu.CUDA_VISIBLE_DEVICES, '-1')
  assert.equal(cpu.ROCR_VISIBLE_DEVICES, '-1')
  assert.equal(cpu.HIP_VISIBLE_DEVICES, '-1')
  assert.equal(cpu.GGML_VK_VISIBLE_DEVICES, '-1')
  assert.equal(cpu.OLLAMA_LLM_LIBRARY, 'cpu')
  const gpu = buildLaunchEnv({ host: 'localhost', port: 11500, device: 'gpu' }, base)
  assert.equal(gpu.OLLAMA_HOST, 'localhost:11500')
  assert.equal(gpu.CUDA_VISIBLE_DEVICES, undefined, 'inherited GPU masking must not disable GPU mode')
  assert.equal(gpu.OLLAMA_LLM_LIBRARY, undefined)
  assert.equal(gpu.OLLAMA_MODELS, undefined, 'empty modelsDir falls back to Ollama default')
  const auto = buildLaunchEnv({ host: '127.0.0.1', port: 11434, device: 'auto' }, base)
  assert.equal(auto.CUDA_VISIBLE_DEVICES, undefined)
  assert.equal(auto.OLLAMA_LLM_LIBRARY, undefined)
})

test('owned shutdown removes child inference processes before stopping their parent', { skip: process.platform !== 'win32' }, async () => {
  const worker = "const {spawn}=require('node:child_process');const grand=spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{stdio:'ignore',windowsHide:true});process.stdout.write(String(grand.pid));setInterval(()=>{},1000)"
  const child = spawn(process.execPath, ['-e', worker], { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true })
  let grandPid = 0
  try {
    const [chunk] = await once(child.stdout, 'data')
    grandPid = Number(String(chunk))
    assert.ok(grandPid > 0)
    terminateOwned(child)
    await Promise.race([once(child, 'exit'), new Promise((resolve) => setTimeout(resolve, 3000))])
    let alive = true
    for (let i = 0; i < 20; i++) {
      try {
        process.kill(grandPid, 0)
        await new Promise((resolve) => setTimeout(resolve, 100))
      } catch {
        alive = false
        break
      }
    }
    assert.equal(alive, false, 'the grandchild must not survive as an orphan')
  } finally {
    if (grandPid) spawnSync('taskkill.exe', ['/PID', String(grandPid), '/T', '/F'], { stdio: 'ignore', windowsHide: true })
    if (child.exitCode === null) spawnSync('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true })
  }
})

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } })
}

test('target provisioner downloads with progress, preloads, then reports ready', async () => {
  const originalFetch = globalThis.fetch
  const calls = []
  let pulled = false
  let loaded = false
  let releaseSecondChunk
  const gate = new Promise((resolve) => { releaseSecondChunk = resolve })
  try {
    globalThis.fetch = async (url, init = {}) => {
      const pathname = new URL(url).pathname
      calls.push({ pathname, method: init.method || 'GET', body: init.body ? JSON.parse(init.body) : undefined })
      if (pathname === '/api/tags') return json({ models: pulled ? [{ name: TARGET_MODEL, size: 3_290_000_000 }] : [] })
      if (pathname === '/api/ps') return json({ models: loaded ? [{ name: TARGET_MODEL, size: 3_290_000_000 }] : [] })
      if (pathname === '/api/pull') {
        const encoder = new TextEncoder()
        const stream = new ReadableStream({
          async start(controller) {
            controller.enqueue(encoder.encode(JSON.stringify({ status: 'pulling a1', digest: 'sha256:a1', completed: 300, total: 1000 }) + '\n'))
            await gate
            controller.enqueue(encoder.encode(JSON.stringify({ status: 'pulling a1', digest: 'sha256:a1', completed: 1000, total: 1000 }) + '\n' +
              JSON.stringify({ status: 'pulling b2', digest: 'sha256:b2', completed: 600, total: 600 }) + '\n' +
              JSON.stringify({ status: 'success' }) + '\n'))
            pulled = true
            controller.close()
          },
        })
        return new Response(stream, { status: 200, headers: { 'content-type': 'application/x-ndjson' } })
      }
      if (pathname === '/api/generate') { loaded = true; return json({ done: true }) }
      return json({ error: 'unexpected ' + pathname }, 404)
    }
    let starts = 0
    const store = { config: { host: '127.0.0.1', port: 11434, device: 'gpu', modelsDir: '', keepAlive: '5m' } }
    const provisioner = new ModelProvisioner({ store, runtime: { start: async () => { starts += 1 } } })
    const task = provisioner.prepare()
    await new Promise((resolve) => setTimeout(resolve, 20))
    let snap = provisioner.snapshot()
    assert.equal(snap.active, true)
    assert.equal(snap.phase, 'downloading')
    assert.equal(snap.percent, 30)
    assert.equal(snap.completed, 300)
    assert.equal(snap.total, 1000)
    releaseSecondChunk()
    snap = await task
    assert.equal(starts, 1)
    assert.equal(snap.phase, 'ready')
    assert.equal(snap.active, false)
    assert.equal(snap.installed, true)
    assert.equal(snap.running, true)
    assert.equal(snap.ready, true)
    assert.equal(snap.percent, 100)
    assert.equal(snap.error, null)
    const pull = calls.find((c) => c.pathname === '/api/pull')
    assert.equal(pull.body.model, TARGET_MODEL)
    assert.equal(pull.body.stream, true)
    const generate = calls.find((c) => c.pathname === '/api/generate')
    assert.deepEqual(generate.body, { model: TARGET_MODEL, prompt: '', keep_alive: '5m', stream: false, options: { num_ctx: 8192 } })
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('target provisioner skips downloading an installed model and surfaces pull errors', async () => {
  const originalFetch = globalThis.fetch
  const paths = []
  let installed = true
  let mode = 'ready'
  try {
    globalThis.fetch = async (url, init = {}) => {
      const pathname = new URL(url).pathname
      paths.push(pathname)
      if (pathname === '/api/tags') return json({ models: installed ? [{ name: TARGET_MODEL }] : [] })
      if (pathname === '/api/ps') return json({ models: [{ name: TARGET_MODEL }] })
      if (pathname === '/api/generate') return json({ done: true })
      if (pathname === '/api/pull') {
        if (mode === 'error') return json({ error: 'pull stream unavailable' }, 500)
        return new Response(new ReadableStream({ start(controller) { controller.close() } }), { status: 200 })
      }
      return json({}, 404)
    }
    const store = { config: { host: '127.0.0.1', port: 11434, device: 'auto', keepAlive: '5m' } }
    const provisioner = new ModelProvisioner({ store, runtime: { start: async () => {} } })
    const ready = await provisioner.prepare()
    assert.equal(ready.ready, true)
    assert.equal(paths.includes('/api/pull'), false, 'installed model must not be downloaded again')
    installed = false
    mode = 'error'
    const failed = await provisioner.prepare()
    assert.equal(failed.active, false)
    assert.equal(failed.phase, 'error')
    assert.match(failed.error, /pull stream unavailable/)
    await provisioner.refresh()
    assert.equal(provisioner.snapshot().error, 'pull stream unavailable', 'refresh does not hide an actionable error')
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('HTTP target endpoints expose progress and start preparation without blocking', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'dsh-ollama-provision-test-'))
  const store = new ConfigStore(path.join(dir, 'config.json'))
  let prepareCalls = 0
  let snapshot = { model: TARGET_MODEL, label: 'Qwen3.5-4B · Q4_K_M', active: false, phase: 'idle', installed: false, running: false, ready: false, percent: 0 }
  const provisioner = {
    snapshot: () => ({ ...snapshot }),
    refresh: async () => ({ ...snapshot }),
    prepare: () => { prepareCalls += 1; snapshot = { ...snapshot, active: true, phase: 'checking' }; return new Promise(() => {}) },
    dispose() {},
  }
  const runtime = { status: async () => ({ running: false, owned: false, engine: { found: false }, logs: [] }), probe: async () => false }
  const api = createApi({ store, runtime, adapter: {}, installer: { snapshot: () => ({ active: false }), cancel() {} }, updater: { check: async () => ({}) }, provisioner, version: '0.1.0', dataDir: dir })
  const server = http.createServer(api.handler)
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${server.address().port}${API_PREFIX}`
  try {
    const status = await (await fetch(`${base}/status`)).json()
    assert.equal(status.target.model, TARGET_MODEL)
    assert.equal(status.config.device, 'auto')
    assert.equal(status.config.autoPrepare, true)
    assert.equal(status.config.defaultModel, TARGET_MODEL)
    const started = await fetch(`${base}/target/prepare`, { method: 'POST' })
    assert.equal(started.status, 202)
    const body = await started.json()
    assert.equal(body.ok, true)
    assert.equal(body.target.active, true)
    assert.equal(body.target.phase, 'checking')
    assert.equal(prepareCalls, 1)
    await new Promise((resolve) => setTimeout(resolve, 10))
    assert.equal(prepareCalls, 1, 'POST only kicks off the singleton preparation task')
    api.dispose()
  } finally {
    await new Promise((resolve) => server.close(resolve))
    await rm(dir, { recursive: true, force: true })
  }
})
