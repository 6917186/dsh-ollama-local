/** Downloads and preloads the plugin's target model, exposing live progress. */
import { TARGET_MODEL, TARGET_MODEL_LABEL } from './config.js'
import { listRunning, listTags, openPullStream, requestJson } from './ollama-client.js'

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function statusText(status) {
  const s = String(status || '')
  if (/success/i.test(s)) return '模型下载完成'
  if (/verif/i.test(s)) return '正在校验模型文件…'
  if (/writ/i.test(s)) return '正在写入模型文件…'
  if (/manifest/i.test(s)) return '正在获取模型清单…'
  if (/pull/i.test(s)) return '正在下载模型层…'
  return s || '正在准备模型…'
}

function hasModel(items, model) {
  return items.some((item) => (item.name || item.model) === model || (item.name || item.model) === `${model}:latest`)
}

export class ModelProvisioner {
  constructor({ store, runtime }) {
    this.store = store
    this.runtime = runtime
    this.model = TARGET_MODEL
    this.label = TARGET_MODEL_LABEL
    this.active = false
    this.phase = 'idle'
    this.message = '等待检查模型'
    this.error = null
    this.installed = false
    this.running = false
    this.completed = 0
    this.total = 0
    this.percent = 0
    this.layers = new Map()
    this.controller = null
    this.task = null
    this.updatedAt = Date.now()
  }

  snapshot() {
    return {
      model: this.model,
      label: this.label,
      quantization: 'Q4_K_M',
      active: this.active,
      phase: this.phase,
      message: this.message,
      error: this.error,
      installed: this.installed,
      running: this.running,
      ready: this.installed && this.running,
      completed: this.completed,
      total: this.total,
      percent: this.percent,
      updatedAt: this.updatedAt,
    }
  }

  #set(patch) {
    Object.assign(this, patch, { updatedAt: Date.now() })
  }

  /** Read-only state refresh used by the status endpoint. */
  async refresh() {
    if (this.active) return this.snapshot()
    try {
      const config = { ...this.store.config }
      const [tags, running] = await Promise.all([
        listTags(config, { timeoutMs: 2500 }),
        listRunning(config, { timeoutMs: 2500 }),
      ])
      const installed = hasModel(tags, this.model)
      const isRunning = installed && hasModel(running, this.model)
      const previousError = this.phase === 'error' ? this.error : null
      this.#set({
        installed,
        running: isRunning,
        phase: isRunning ? 'ready' : installed ? 'installed' : previousError ? 'error' : 'idle',
        message: isRunning ? '模型已加载，可以在 DSH 模型列表中选择使用' : installed ? '模型已安装，等待启动' : previousError ? '模型准备失败' : '模型尚未下载',
        error: previousError,
      })
    } catch {
      // The service may still be starting or not installed; keep the last
      // useful state and let /status report the engine condition separately.
      if (!this.active && this.phase === 'ready') this.#set({ running: false, phase: this.installed ? 'installed' : 'idle', message: '服务暂不可用，模型状态待确认' })
    }
    return this.snapshot()
  }

  prepare() {
    if (this.task) return this.task
    this.task = this.#prepare().finally(() => { this.task = null })
    return this.task
  }

  async #prepare() {
    this.controller = new AbortController()
    const signal = this.controller.signal
    this.layers = new Map()
    this.#set({ active: true, phase: 'checking', message: '正在检查 Ollama 服务和目标模型…', error: null, completed: 0, total: 0, percent: 0 })
    try {
      await this.runtime.start()
      const config = { ...this.store.config }
      let tags = await listTags(config, { timeoutMs: 5000 })
      let installed = hasModel(tags, this.model)
      if (!installed) {
        this.#set({ phase: 'downloading', message: '正在下载 Qwen3.5-4B（Q4_K_M，约 3.3 GB）…' })
        const opened = await openPullStream(config, this.model, signal)
        let sawSuccess = false
        for await (const chunk of opened.chunks) {
          if (signal.aborted) throw new Error('模型下载已取消')
          if (chunk && typeof chunk.error === 'string') throw new Error(chunk.error)
          if (chunk && typeof chunk.completed === 'number' && typeof chunk.total === 'number' && chunk.total > 0) {
            const key = chunk.digest || 'default'
            this.layers.set(key, { completed: Math.min(chunk.completed, chunk.total), total: chunk.total })
            let completed = 0
            let total = 0
            for (const layer of this.layers.values()) { completed += layer.completed; total += layer.total }
            this.#set({ completed, total, percent: total ? Math.min(100, Math.floor((completed / total) * 100)) : 0 })
          }
          if (chunk?.status === 'success') sawSuccess = true
          if (chunk?.status) this.#set({ message: statusText(chunk.status) })
        }
        if (!sawSuccess) throw new Error('下载流提前结束，未收到成功确认')
        tags = await listTags(config, { timeoutMs: 5000 })
        installed = hasModel(tags, this.model)
        if (!installed) throw new Error('下载已结束，但本地模型列表中没有目标模型')
      }
      this.#set({ installed: true, running: false, phase: 'starting', message: '模型已安装，正在加载到内存…', completed: this.total || this.completed, percent: 100 })
      // An empty prompt loads the weights and returns without generating text.
      await requestJson(config, '/api/generate', {
        body: { model: this.model, prompt: '', keep_alive: storeKeepAlive(config), stream: false, options: { num_ctx: config.numCtx || 8192 } },
        signal,
        timeoutMs: 300_000,
      })
      let running = hasModel(await listRunning(config, { timeoutMs: 5000 }), this.model)
      // Some versions finish loading shortly after /api/generate returns.
      for (let attempt = 0; !running && attempt < 8; attempt += 1) {
        if (signal.aborted) break
        await sleep(250)
        running = hasModel(await listRunning(config, { timeoutMs: 5000 }), this.model)
      }
      this.#set({
        active: false,
        installed: true,
        running,
        phase: running ? 'ready' : 'installed',
        message: running ? 'Qwen3.5-4B 已启动，可在 DSH 模型列表中选择 ollama-local/qwen3.5:4b' : '模型已安装，但尚未确认加载；首次对话时会自动加载',
        error: null,
        percent: 100,
      })
    } catch (error) {
      const canceled = signal.aborted
      this.#set({
        active: false,
        running: false,
        phase: canceled ? 'idle' : 'error',
        message: canceled ? '模型准备已取消' : '模型准备失败',
        error: canceled ? null : String(error?.message || error),
      })
    } finally {
      this.controller = null
    }
    return this.snapshot()
  }

  dispose() {
    this.controller?.abort()
  }
}

function storeKeepAlive(config) {
  // Ollama accepts a duration string such as "5m" directly.
  return config.keepAlive || '5m'
}
