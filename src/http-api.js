/** HTTP routes exposed to DSH's same-origin Web UI under /api/ollama-local. */
import { listRunning, deleteModel, unloadModel, openPullStream, showModel } from './ollama-client.js'
import { publicConfig, parseRepoSpec, PACKAGE_NAME } from './config.js'
import { OllamaError, failureOf } from './errors.js'
import { runChat } from './chat-service.js'
import { summarizeShow } from './mapper.js'

export const API_PREFIX = '/api/ollama-local'

class HttpError extends Error {
  constructor(status, message, code = 'HTTP_ERROR') {
    super(message)
    this.status = status
    this.code = code
  }
}

function sameOrigin(req) {
  const origin = req.headers?.origin
  if (!origin) return true
  try {
    const parsed = new URL(origin)
    return parsed.host === req.headers.host
  } catch {
    return false
  }
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0
    let stopped = false
    const chunks = []
    req.on('data', (chunk) => {
      if (stopped) return
      size += chunk.length
      if (size > limit) {
        stopped = true
        reject(new HttpError(413, `请求体超过上限（${Math.round(limit / 1024)} KB）`, 'PAYLOAD_TOO_LARGE'))
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (stopped) return
      const raw = Buffer.concat(chunks).toString('utf8')
      if (!raw.trim()) { resolve({}); return }
      try {
        const parsed = JSON.parse(raw)
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not an object')
        resolve(parsed)
      } catch {
        reject(new HttpError(400, '请求体不是有效的 JSON 对象', 'INVALID_JSON'))
      }
    })
    req.on('error', (error) => { if (!stopped) reject(error) })
  })
}

function sendJson(res, status, value) {
  if (res.writableEnded || res.destroyed) return
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  res.end(JSON.stringify(value))
}

function ndjsonHeaders() {
  return {
    'content-type': 'application/x-ndjson; charset=utf-8',
    'cache-control': 'no-store, no-transform',
    'x-accel-buffering': 'no',
  }
}

async function writeWithBackpressure(res, text) {
  if (res.destroyed || res.writableEnded) return false
  if (!res.write(text)) {
    await new Promise((resolve) => {
      const done = () => { res.off('drain', done); res.off('close', done); resolve() }
      res.once('drain', done)
      res.once('close', done)
    })
  }
  return !res.destroyed && !res.writableEnded
}

function errorText(error) {
  return String(error?.message || error || '未知错误')
}

export function createApi(deps) {
  const { store, runtime, adapter, installer, updater, provisioner, version, dataDir, onCatalogChanged } = deps
  const activeChats = new Set()
  const activePulls = new Map()

  async function handlePull(req, res, body) {
    const model = typeof body.model === 'string' ? body.model.trim() : ''
    if (!model || model.length > 200 || !/^[A-Za-z0-9._:/-]+$/.test(model)) throw new HttpError(400, '模型名称无效', 'INVALID_MODEL')
    if (activePulls.has(model)) throw new HttpError(409, `模型 ${model} 正在下载中`, 'ALREADY_PULLING')
    const controller = new AbortController()
    activePulls.set(model, controller)
    const onClose = () => { if (!res.writableEnded) controller.abort() }
    res.on('close', onClose)
    let opened
    try {
      opened = await openPullStream({ ...store.config }, model, controller.signal)
    } catch (error) {
      activePulls.delete(model)
      res.off('close', onClose)
      const failure = failureOf(error, controller.signal)
      sendJson(res, failure.code === 'ABORTED' ? 499 : 502, { ok: false, error: failure.message, code: failure.code })
      return
    }
    res.writeHead(200, ndjsonHeaders())
    res.flushHeaders?.()
    let sawSuccess = false
    let failure = null
    try {
      for await (const chunk of opened.chunks) {
        if (controller.signal.aborted || res.destroyed) break
        if (chunk && typeof chunk.error === 'string') throw new OllamaError(chunk.error, 'OLLAMA_ERROR', typeof chunk.status === 'number' ? chunk.status : undefined)
        if (chunk?.status === 'success') sawSuccess = true
        const ok = await writeWithBackpressure(res, `${JSON.stringify(chunk)}\n`)
        if (!ok) break
      }
      if (!sawSuccess && !controller.signal.aborted && !res.destroyed) throw new OllamaError('下载流提前结束，未收到 success 状态', 'STREAM_INTERRUPTED')
    } catch (error) {
      failure = failureOf(error, controller.signal)
      if (!res.destroyed && !res.writableEnded) await writeWithBackpressure(res, `${JSON.stringify({ status: 'error', error: failure.message, code: failure.code })}\n`)
    } finally {
      activePulls.delete(model)
      res.off('close', onClose)
      if (!res.writableEnded) res.end()
    }
    if (sawSuccess) {
      try { onCatalogChanged?.() } catch { /* best effort */ }
    }
  }

  async function handleChat(req, res, body) {
    const controller = new AbortController()
    activeChats.add(controller)
    const onClose = () => { if (!res.writableEnded) controller.abort() }
    res.on('close', onClose)
    res.writeHead(200, ndjsonHeaders())
    res.flushHeaders?.()
    try {
      for await (const event of runChat(body, store.config, controller.signal)) {
        if (res.destroyed || res.writableEnded) break
        const ok = await writeWithBackpressure(res, `${JSON.stringify(event)}\n`)
        if (!ok) break
      }
    } catch (error) {
      if (!res.destroyed && !res.writableEnded) {
        const failure = failureOf(error, controller.signal)
        await writeWithBackpressure(res, `${JSON.stringify({ type: 'error', ...failure })}\n`)
      }
    } finally {
      activeChats.delete(controller)
      res.off('close', onClose)
      if (!res.writableEnded) res.end()
    }
  }

  async function route(req, res) {
    const url = new URL(req.url || '/', 'http://dsh.local')
    const pathname = url.pathname.replace(/\/+$/, '') || '/'
    const method = String(req.method || 'GET').toUpperCase()
    if (method !== 'GET' && method !== 'HEAD' && !sameOrigin(req)) {
      sendJson(res, 403, { ok: false, error: '拒绝跨站请求', code: 'CSRF' })
      return
    }
    const routePath = pathname.startsWith(API_PREFIX) ? pathname.slice(API_PREFIX.length) || '/' : pathname
    if (method === 'GET' && (routePath === '/' || routePath === '/status')) {
      const status = await runtime.status()
      const target = provisioner ? await provisioner.refresh() : undefined
      sendJson(res, 200, { ok: true, ...status, ...(target ? { target } : {}), config: publicConfig(store.config), plugin: { name: PACKAGE_NAME, version, dataDir }, configError: store.lastError })
      return
    }
    if (method === 'GET' && routePath === '/target') {
      if (!provisioner) throw new HttpError(503, '模型准备器尚未就绪', 'PROVISIONER_UNAVAILABLE')
      sendJson(res, 200, { ok: true, target: await provisioner.refresh() })
      return
    }
    if (method === 'POST' && routePath === '/target/prepare') {
      if (!provisioner) throw new HttpError(503, '模型准备器尚未就绪', 'PROVISIONER_UNAVAILABLE')
      // Do not hold an HTTP request open for a multi-gigabyte download. The
      // client polls /status and observes the target progress fields.
      void provisioner.prepare()
      sendJson(res, 202, { ok: true, target: provisioner.snapshot() })
      return
    }
    if (method === 'GET' && routePath === '/models') {
      const config = { ...store.config }
      try {
        const [models, running] = await Promise.all([adapter.describeInstalled(), listRunning(config, { timeoutMs: 4000 })])
        const runningByName = new Map(running.map((item) => [item.name || item.model, item]))
        const enriched = models.map((model) => {
          const live = runningByName.get(model.id)
          return { ...model, running: !!live, expiresAt: live?.expires_at || null, sizeVram: live?.size_vram || 0, contextLength: model.contextLength || null }
        }).sort((a, b) => Number(b.running) - Number(a.running) || a.name.localeCompare(b.name))
        const runningUnknown = running.filter((item) => !models.some((model) => model.id === (item.name || item.model)))
          .map((item) => ({ id: item.name || item.model, name: item.name || item.model, running: true, expiresAt: item.expires_at || null, sizeVram: item.size_vram || 0, size: item.size || 0, description: '', capabilities: [], details: {}, chatCapable: true }))
        sendJson(res, 200, { ok: true, models: [...enriched, ...runningUnknown], runningCount: running.length, engine: runtime.engineInfo() })
      } catch (error) {
        const failure = failureOf(error)
        sendJson(res, 200, { ok: true, running: false, models: [], runningCount: 0, warning: failure.message, code: failure.code, engine: runtime.engineInfo() })
      }
      return
    }
    if (method === 'GET' && routePath === '/models/show') {
      const model = url.searchParams.get('name') || ''
      if (!model || model.length > 200) throw new HttpError(400, '缺少模型名称', 'INVALID_MODEL')
      const show = await showModel({ ...store.config }, model, { timeoutMs: 10_000 })
      const summary = summarizeShow(show)
      sendJson(res, 200, { ok: true, model: { name: model, capabilities: summary.capabilities, contextLength: summary.contextLength, details: summary.details, parameters: show.parameters || '', template: show.template || '', modifiedAt: show.modified_at || null, license: show.license || '' } })
      return
    }
    if (method === 'POST' && routePath === '/config') {
      const body = await readBody(req, 64 * 1024)
      const result = await store.update(body)
      let warning = null
      try {
        await runtime.applyConfigChange(result.previous)
      } catch (error) {
        warning = `配置已保存，但服务操作未完成：${errorText(error)}`
      }
      if (!warning && provisioner && store.config.autoPrepare && (
        result.previous.device !== store.config.device
        || result.previous.autoPrepare !== store.config.autoPrepare
        || result.previous.autoStart !== store.config.autoStart
      )) {
        void provisioner.prepare()
      }
      const status = await runtime.status()
      sendJson(res, 200, { ok: true, warning, ...status, config: publicConfig(store.config), ...(provisioner ? { target: provisioner.snapshot() } : {}), plugin: { name: PACKAGE_NAME, version, dataDir } })
      return
    }
    if (method === 'POST' && routePath === '/engine/start') {
      await runtime.start()
      sendJson(res, 200, { ok: true, ...(await runtime.status()), config: publicConfig(store.config) })
      return
    }
    if (method === 'POST' && routePath === '/engine/stop') {
      await runtime.stop()
      sendJson(res, 200, { ok: true, ...(await runtime.status()), config: publicConfig(store.config) })
      return
    }
    if (method === 'POST' && routePath === '/engine/restart') {
      await runtime.restart()
      sendJson(res, 200, { ok: true, ...(await runtime.status()), config: publicConfig(store.config) })
      return
    }
    if (method === 'GET' && routePath === '/engine/install/status') {
      sendJson(res, 200, { ok: true, install: installer.snapshot() })
      return
    }
    if (method === 'POST' && routePath === '/engine/install') {
      sendJson(res, 202, { ok: true, install: installer.start() })
      return
    }
    if (method === 'POST' && routePath === '/engine/install/cancel') {
      installer.cancel()
      sendJson(res, 200, { ok: true, install: installer.snapshot() })
      return
    }
    if (method === 'POST' && routePath === '/pull') {
      const body = await readBody(req, 16 * 1024)
      await handlePull(req, res, body)
      return
    }
    if (method === 'POST' && routePath === '/delete') {
      const body = await readBody(req, 16 * 1024)
      const model = typeof body.model === 'string' ? body.model.trim() : ''
      if (!model || model.length > 200 || !/^[A-Za-z0-9._:/-]+$/.test(model)) throw new HttpError(400, '模型名称无效', 'INVALID_MODEL')
      if (activePulls.has(model)) throw new HttpError(409, '该模型正在下载中，不能删除', 'ALREADY_PULLING')
      await deleteModel({ ...store.config }, model, { timeoutMs: 30_000 })
      try { onCatalogChanged?.() } catch { /* best effort */ }
      sendJson(res, 200, { ok: true, deleted: model })
      return
    }
    if (method === 'POST' && routePath === '/unload') {
      const body = await readBody(req, 16 * 1024)
      const model = typeof body.model === 'string' ? body.model.trim() : ''
      if (!model || model.length > 200 || !/^[A-Za-z0-9._:/-]+$/.test(model)) throw new HttpError(400, '模型名称无效', 'INVALID_MODEL')
      await unloadModel({ ...store.config }, model, { timeoutMs: 30_000 })
      sendJson(res, 200, { ok: true, unloaded: model })
      return
    }
    if (method === 'POST' && routePath === '/chat') {
      const body = await readBody(req, 4 * 1024 * 1024)
      await handleChat(req, res, body)
      return
    }
    if (method === 'GET' && routePath === '/update/check') {
      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), 30_000)
      try {
        const result = await updater.check(controller.signal)
        sendJson(res, 200, { ok: true, ...result, repoInput: store.config.updateRepo, ref: store.config.updateRef || '', repoUrl: parseRepoSpec(store.config.updateRepo)?.url || '' })
      } catch (error) {
        sendJson(res, 200, { ok: false, error: errorText(error), currentVersion: version })
      } finally {
        clearTimeout(timeout)
      }
      return
    }
    if (method === 'POST' && routePath === '/update/apply') {
      const controller = new AbortController()
      // Downloads can be slow on a home connection; no short cutoff for apply.
      const onClose = () => { if (!res.writableEnded) controller.abort() }
      res.on('close', onClose)
      try {
        const result = await updater.apply(controller.signal)
        sendJson(res, 200, { ok: true, ...result })
      } catch (error) {
        sendJson(res, 409, { ok: false, error: errorText(error), code: error.code || 'UPDATE_FAILED' })
      } finally {
        res.off('close', onClose)
      }
      return
    }
    sendJson(res, 404, { ok: false, error: `未知接口：${method} ${routePath}`, code: 'NOT_FOUND' })
  }

  const handler = async (req, res) => {
    try {
      await route(req, res)
    } catch (error) {
      if (res.headersSent) {
        try { if (!res.writableEnded) res.end() } catch { /* ignore */ }
        return
      }
      const status = typeof error?.status === 'number' && error.status >= 400 && error.status < 600 ? error.status : 500
      if (error instanceof HttpError) sendJson(res, status, { ok: false, error: error.message, code: error.code })
      else {
        const failure = failureOf(error)
        sendJson(res, status === 500 && failure.code !== 'OLLAMA_ERROR' && failure.code !== 'SERVER' ? 502 : status, { ok: false, error: failure.message, code: failure.code })
      }
    }
  }

  const dispose = () => {
    for (const controller of activeChats) controller.abort()
    activeChats.clear()
    for (const controller of activePulls.values()) controller.abort()
    activePulls.clear()
    provisioner?.dispose()
  }
  return { handler, dispose }
}
