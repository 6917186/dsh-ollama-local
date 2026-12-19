/** Locates, starts, observes and stops the local Ollama server owned by this plugin. */
import fs from 'node:fs'
import path from 'node:path'
import { spawn, spawnSync } from 'node:child_process'
import { getVersion } from './ollama-client.js'
import { DATA_HOME } from './config.js'

const isWin = process.platform === 'win32'

// Inherited values that would either redirect the service or override the
// device mode selected in the plugin.
const DEVICE_ENV_KEYS = [
  'OLLAMA_LLM_LIBRARY', 'OLLAMA_NUM_GPU',
  'CUDA_VISIBLE_DEVICES', 'ROCR_VISIBLE_DEVICES', 'HIP_VISIBLE_DEVICES',
  'GPU_DEVICE_ORDINAL', 'GGML_VK_VISIBLE_DEVICES',
]

/**
 * Environment for the plugin-owned `ollama serve` child. Ollama only reads
 * these at process start, so switching CPU/GPU requires a restart.
 */
export function buildLaunchEnv(config, baseEnv = process.env) {
  const env = { ...baseEnv, OLLAMA_HOST: `${config.host}:${config.port}` }
  if (config.modelsDir) env.OLLAMA_MODELS = config.modelsDir
  for (const key of DEVICE_ENV_KEYS) delete env[key]
  if (config.device === 'cpu') {
    // Invalid GPU ids hide every supported accelerator from Ollama. Setting
    // the backend library as well keeps CPU-only mode effective on old builds.
    env.OLLAMA_LLM_LIBRARY = 'cpu'
    env.CUDA_VISIBLE_DEVICES = '-1'
    env.ROCm_VISIBLE_DEVICES = '-1'
    env.ROCR_VISIBLE_DEVICES = '-1'
    env.HIP_VISIBLE_DEVICES = '-1'
    env.GPU_DEVICE_ORDINAL = '-1'
    env.GGML_VK_VISIBLE_DEVICES = '-1'
    env.OLLAMA_NUM_GPU = '0'
  }
  return env
}

export function readBinaryVersion(exe) {
  try {
    const run = spawnSync(exe, ['--version'], { encoding: 'utf8', timeout: 6000, windowsHide: true })
    const text = `${run.stdout || ''}\n${run.stderr || ''}`
    const match = /(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)/.exec(text)
    return match ? match[1] : undefined
  } catch {
    return undefined
  }
}

function existingFile(file) {
  try {
    return !!file && fs.statSync(file).isFile()
  } catch {
    return false
  }
}

function onPath() {
  const run = spawnSync(isWin ? 'where.exe' : 'which', ['ollama'], { encoding: 'utf8', timeout: 2500, windowsHide: true })
  const first = String(run.stdout || '').split(/\r?\n/).map((line) => line.trim()).find(Boolean)
  return first || ''
}

/**
 * Find an Ollama executable. Order: explicit setting, PATH, plugin-managed
 * runtime, common install locations. A stale explicit path falls through so the
 * UI can recover instead of becoming stuck.
 */
export function detectEngine(config, options = {}) {
  const home = options.homeDir || DATA_HOME
  const platform = options.platform || process.platform
  const versionOf = (file) => (options.skipVersion ? undefined : readBinaryVersion(file))
  const configured = String(config.enginePath || '').trim()
  const explicit = configured && existingFile(configured) ? { path: configured, source: 'configured' } : null
  if (explicit) return { found: true, ...explicit, version: versionOf(explicit.path) }
  const pathCandidate = onPath()
  if (pathCandidate && existingFile(pathCandidate)) return { found: true, path: pathCandidate, source: 'path', version: versionOf(pathCandidate) }
  const candidates = []
  if (platform === 'win32') {
    const env = options.env || process.env
    if (env.LOCALAPPDATA) candidates.push(path.join(env.LOCALAPPDATA, 'Programs', 'Ollama', 'ollama.exe'))
    if (env.ProgramFiles) candidates.push(path.join(env.ProgramFiles, 'Ollama', 'ollama.exe'))
    for (const letter of 'CDEFGHIJ') {
      candidates.push(`${letter}:\\Ollama\\ollama.exe`, `${letter}:\\Program Files\\Ollama\\ollama.exe`)
    }
  } else {
    candidates.push('/usr/local/bin/ollama', '/opt/homebrew/bin/ollama', '/usr/bin/ollama')
  }
  for (const candidate of candidates) {
    if (existingFile(candidate)) return { found: true, path: candidate, source: 'common', version: versionOf(candidate) }
  }
  // Managed runtime directories: runtime/<version>/…/ollama.exe (newest first).
  try {
    const root = path.join(home, 'runtime')
    const versions = fs.existsSync(root) ? fs.readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isDirectory()) : []
    versions.sort((a, b) => {
      try {
        return fs.statSync(path.join(root, b.name)).mtimeMs - fs.statSync(path.join(root, a.name)).mtimeMs
      } catch {
        return 0
      }
    })
    for (const entry of versions) {
      const dir = path.join(root, entry.name)
      for (const rel of ['ollama.exe', 'ollama', 'bin/ollama.exe', 'bin/ollama']) {
        const candidate = path.join(dir, ...rel.split('/'))
        if (existingFile(candidate)) return { found: true, path: candidate, source: 'managed', version: versionOf(candidate) }
      }
    }
  } catch {
    // ignore an unreadable runtime folder
  }
  return { found: false, path: '', configured: configured || undefined, version: undefined }
}

function killTree(pid) {
  if (!pid) return
  try {
    if (isWin) {
      spawnSync('taskkill.exe', ['/PID', String(pid), '/T', '/F'], { windowsHide: true, timeout: 6000, stdio: 'ignore' })
    } else {
      process.kill(pid, 'SIGTERM')
    }
  } catch {
    // already gone
  }
}

export function terminateOwned(child) {
  if (!child) return
  // On Windows taskkill /T needs the parent to still exist to discover its
  // descendants (Ollama's llama-server runner). Kill the tree before the
  // parent, otherwise the runner survives as an orphan and keeps model VRAM/RAM.
  if (isWin) killTree(child.pid)
  try {
    if (child.exitCode === null) child.kill()
  } catch {
    // already gone
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

export class RuntimeManager {
  constructor(store, options = {}) {
    this.store = store
    this.homeDir = options.homeDir || DATA_HOME
    this.child = null
    this.owned = false
    this.starting = null
    this.stopping = false
    this.logs = []
    this.lastError = null
    this.detectionCache = new Map()
    this.versionProbeMs = options.versionProbeMs || 1800
  }

  get config() {
    return this.store.config
  }

  engineInfo() {
    let info = detectEngine(this.config, { homeDir: this.homeDir, skipVersion: true })
    if (!info.found) return { ...info, version: undefined }
    // Cache the version probe keyed by path+mtime to keep /status responsive.
    let mtime = 0
    try {
      mtime = fs.statSync(info.path).mtimeMs
    } catch {
      // ignore
    }
    const key = `${info.path}:${mtime}`
    if (this.detectionCache.get(key) === undefined) this.detectionCache.set(key, readBinaryVersion(info.path))
    info = { ...info, version: this.detectionCache.get(key) }
    return info
  }

  appendLog(stream, chunk) {
    const text = String(chunk).replace(/\r/g, '')
    for (const line of text.split('\n')) {
      const trimmed = line.trimEnd()
      if (!trimmed) continue
      this.logs.push(`${stream === 'stderr' ? '!' : ' '} ${trimmed}`)
    }
    if (this.logs.length > 60) this.logs.splice(0, this.logs.length - 60)
  }

  async probe() {
    try {
      return await getVersion(this.config, { timeoutMs: this.versionProbeMs })
    } catch {
      return undefined
    }
  }

  async status() {
    const version = await this.probe()
    const running = version !== undefined
    if (!running && this.child && this.child.exitCode !== null) {
      this.child = null
      this.owned = false
    }
    const engine = this.engineInfo()
    return {
      running,
      version: version || (running ? 'unknown' : null),
      owned: running && this.owned,
      starting: !!this.starting,
      pid: this.owned && this.child ? this.child.pid : null,
      device: this.config.device,
      accelerator: this.config.device === 'cpu' ? 'CPU' : this.config.device === 'gpu' ? 'GPU（Ollama 选择）' : '自动选择',
      endpoint: `http://${this.config.host === '::1' ? '[::1]' : this.config.host}:${this.config.port}`,
      engine,
      logs: this.logs.slice(-30),
      lastError: this.lastError,
    }
  }

  async start() {
    if (this.starting) return this.starting
    this.starting = this.#start().finally(() => {
      this.starting = null
    })
    return this.starting
  }

  async #start() {
    this.lastError = null
    const already = await this.probe()
    if (already) return { started: false, version: already }
    const engine = this.engineInfo()
    if (!engine.found) {
      this.lastError = '未找到 Ollama。请先安装运行时，或在“引擎”中填写 ollama 可执行文件路径。'
      throw new Error(this.lastError)
    }
    const env = buildLaunchEnv(this.config)
    this.logs = []
    let child
    try {
      child = spawn(engine.path, ['serve'], {
        env,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      })
    } catch (error) {
      this.lastError = `无法启动 Ollama：${error.message}`
      throw new Error(this.lastError)
    }
    this.child = child
    this.owned = true
    child.stdout?.setEncoding('utf8').on('data', (chunk) => this.appendLog('stdout', chunk))
    child.stderr?.setEncoding('utf8').on('data', (chunk) => this.appendLog('stderr', chunk))
    let exited = false
    child.once('exit', (code, signal) => {
      exited = true
      if (this.child === child) {
        this.child = null
        this.owned = false
      }
      this.appendLog('stderr', `[Ollama 服务退出 code=${code ?? 'null'} signal=${signal ?? 'null'}]`)
    })
    child.once('error', (error) => {
      exited = true
      this.appendLog('stderr', `[启动失败] ${error.message}`)
    })
    const deadline = Date.now() + 20_000
    while (Date.now() < deadline) {
      if (exited) break
      const version = await this.probe()
      if (version) return { started: true, version }
      await sleep(250)
    }
    const tail = this.logs.slice(-6).join(' | ')
    this.lastError = exited
      ? `Ollama 启动后立即退出。${tail || '请检查端口是否被占用或配置是否正确。'}`
      : '等待 Ollama 服务就绪超时（20 秒）。'
    if (!exited && this.owned && this.child === child) killTree(child.pid)
    this.child = null
    this.owned = false
    throw new Error(this.lastError)
  }

  async stop() {
    if (this.stopping) return { stopped: false, running: !!(await this.probe()) }
    const version = await this.probe()
    if (!version) {
      if (this.child && this.child.exitCode === null) killTree(this.child.pid)
      this.child = null
      this.owned = false
      return { stopped: false, running: false }
    }
    if (!this.owned || !this.child) {
      throw new Error('该 Ollama 服务由外部进程启动，插件只能管理自己启动的实例。可从系统托盘退出 Ollama 后重试。')
    }
    this.stopping = true
    const child = this.child
    try {
      terminateOwned(child)
      const deadline = Date.now() + 8000
      while (Date.now() < deadline) {
        if (!(await this.probe())) break
        await sleep(200)
      }
      if (await this.probe()) throw new Error('已发送停止信号，但 Ollama 仍在响应。')
      this.child = null
      this.owned = false
      return { stopped: true, running: false }
    } finally {
      this.stopping = false
    }
  }

  async restart() {
    await this.stop()
    return this.start()
  }

  async applyConfigChange(previous) {
    const c = this.config
    const endpointChanged = previous.host !== c.host || previous.port !== c.port
    const launchChanged = previous.enginePath !== c.enginePath || previous.modelsDir !== c.modelsDir || previous.device !== c.device
    const wasRunning = !!(await this.probe())
    if (wasRunning && !this.owned && (endpointChanged || launchChanged)) {
      throw new Error('当前连接的是外部启动的 Ollama，插件无法改变它的 CPU/GPU 模式。请先从系统托盘退出 Ollama，再点击“启动服务”。')
    }
    if (wasRunning && this.owned && (endpointChanged || launchChanged)) {
      await this.restart()
    } else if (!wasRunning && c.autoStart && (!previous.autoStart || launchChanged || endpointChanged)) {
      // Saving an unrelated preference must not restart a service the user
      // explicitly stopped. Start only when auto-start was just enabled or
      // the launch/endpoint settings changed.
      await this.start()
    }
  }

  async dispose() {
    if (!this.owned) return
    try {
      const child = this.child
      terminateOwned(child)
    } catch {
      // best effort during shutdown
    }
    this.child = null
    this.owned = false
  }
}
