/** Optional one-click Ollama runtime download for Windows x64, from the official GitHub release. */
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import crypto from 'node:crypto'
import { Readable } from 'node:stream'
import { spawn } from 'node:child_process'
import { DATA_HOME } from './config.js'

const RELEASE_API = 'https://api.github.com/repos/ollama/ollama/releases/latest'

function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], ...options })
    let stdout = ''
    let stderr = ''
    const timeout = setTimeout(() => {
      try { child.kill() } catch { /* ignore */ }
      reject(new Error(`${command} 超时`))
    }, options.timeoutMs || 180_000)
    child.stdout?.on('data', (d) => { stdout += d })
    child.stderr?.on('data', (d) => { stderr += d })
    child.once('error', (error) => { clearTimeout(timeout); reject(error) })
    child.once('exit', (code) => {
      clearTimeout(timeout)
      if (code === 0) resolve({ stdout, stderr })
      else reject(new Error(`${command} 退出码 ${code}：${(stderr || stdout).trim().slice(-800)}`))
    })
  })
}

function findExecutable(root, depth = 0) {
  if (depth > 4) return undefined
  let entries
  try {
    entries = fs.readdirSync(root, { withFileTypes: true })
  } catch {
    return undefined
  }
  for (const entry of entries) {
    if (entry.isFile() && entry.name.toLowerCase() === 'ollama.exe') return path.join(root, entry.name)
  }
  for (const entry of entries) {
    if (entry.isDirectory()) {
      const found = findExecutable(path.join(root, entry.name), depth + 1)
      if (found) return found
    }
  }
  return undefined
}

export class EngineInstaller {
  constructor(store, runtime, options = {}) {
    this.store = store
    this.runtime = runtime
    this.homeDir = options.homeDir || DATA_HOME
    this.fetchImpl = options.fetchImpl || fetch
    this.platform = options.platform || process.platform
    this.arch = options.arch || process.arch
    this.controller = null
    this.state = { active: false, phase: 'idle', percent: 0, message: '', error: null, downloaded: 0, total: 0, version: null }
  }

  snapshot() {
    return { ...this.state }
  }

  start() {
    if (this.state.active) return this.snapshot()
    this.controller = new AbortController()
    this.state = { active: true, phase: 'checking', percent: 0, message: '正在查询官方最新版本…', error: null, downloaded: 0, total: 0, version: null }
    this.#run(this.controller.signal).catch(() => {})
    return this.snapshot()
  }

  cancel() {
    if (this.state.active && this.controller) {
      this.controller.abort()
      this.state.message = '正在取消安装…'
    }
  }

  async #run(signal) {
    let zipFile
    let stageDir
    try {
      if (this.platform !== 'win32' || this.arch !== 'x64') {
        throw new Error('一键下载目前仅支持 Windows x64。请先手动安装 Ollama，插件会自动检测；其他平台也请在配置中填写可执行文件路径。')
      }
      const headers = { accept: 'application/vnd.github+json', 'user-agent': 'dsh-ollama-local-installer' }
      const releaseResponse = await this.fetchImpl(RELEASE_API, { headers, signal })
      if (!releaseResponse.ok) throw new Error(`查询官方版本失败：GitHub 返回 HTTP ${releaseResponse.status}`)
      const release = await releaseResponse.json()
      const version = String(release.tag_name || '').replace(/^v/i, '')
      if (!version || !Array.isArray(release.assets)) throw new Error('官方发布信息格式异常')
      this.state.version = version
      const asset = release.assets.find((item) => /^ollama-windows-amd64\.zip$/i.test(item.name || ''))
      if (!asset?.browser_download_url) throw new Error('官方最新版本中没有找到 ollama-windows-amd64.zip')
      const downloads = path.join(this.homeDir, 'downloads')
      const runtimeRoot = path.join(this.homeDir, 'runtime')
      await fsp.mkdir(downloads, { recursive: true })
      await fsp.mkdir(runtimeRoot, { recursive: true })
      const stamp = `${process.pid}-${Date.now()}`
      zipFile = path.join(downloads, `ollama-${version}-${stamp}.zip`)
      this.state.phase = 'downloading'
      this.state.message = `正在下载 Ollama ${version}（Windows x64）…`
      this.state.total = Number(asset.size) || 0
      const download = await this.fetchImpl(asset.browser_download_url, { headers: { 'user-agent': headers['user-agent'] }, signal, redirect: 'follow' })
      if (!download.ok || !download.body) throw new Error(`下载失败：HTTP ${download.status}`)
      const totalHeader = Number(download.headers?.get?.('content-length'))
      if (!this.state.total && Number.isFinite(totalHeader)) this.state.total = totalHeader
      const hash = crypto.createHash('sha256')
      const out = fs.createWriteStream(zipFile)
      let downloaded = 0
      try {
        for await (const piece of Readable.fromWeb(download.body)) {
      if (signal.aborted) throw new Error('CANCELED')
          const buffer = Buffer.isBuffer(piece) ? piece : Buffer.from(piece)
          hash.update(buffer)
          downloaded += buffer.length
          this.state.downloaded = downloaded
          this.state.percent = this.state.total > 0 ? Math.min(98, Math.round((downloaded / this.state.total) * 95)) : 15
          this.state.message = `正在下载 Ollama ${version}：${(downloaded / 1048576).toFixed(1)}${this.state.total ? ` / ${(this.state.total / 1048576).toFixed(1)}` : ''} MB`
          if (!out.write(buffer)) await new Promise((resolve, reject) => { out.once('drain', resolve); out.once('error', reject) })
        }
      } finally {
        await new Promise((resolve) => out.end(resolve))
      }
      if (downloaded < 10_000) throw new Error('下载的文件过小，疑似未取得完整安装包')
      const actualSha256 = hash.digest('hex')
      const expected = typeof asset.digest === 'string' && asset.digest.startsWith('sha256:') ? asset.digest.slice(7).toLowerCase() : ''
      if (expected) {
        this.state.phase = 'verifying'
        this.state.message = '正在校验安装包 SHA-256…'
        if (actualSha256 !== expected) throw new Error('安装包 SHA-256 校验失败，已丢弃，不会执行该文件。')
      } else {
        this.state.message = '下载完成（发布页未提供摘要，使用官方 HTTPS 通道）…'
      }
      this.state.phase = 'extracting'
      this.state.percent = 96
      this.state.message = '正在解压运行时…'
      stageDir = path.join(runtimeRoot, `.staging-${stamp}`)
      await fsp.mkdir(stageDir, { recursive: true })
      if (this.platform === 'win32') {
        try {
          await run('tar.exe', ['-xf', zipFile, '-C', stageDir], { timeoutMs: 180_000 })
        } catch (tarError) {
          await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `Expand-Archive -LiteralPath '${zipFile.replace(/'/g, "''")}' -DestinationPath '${stageDir.replace(/'/g, "''")}' -Force`], { timeoutMs: 240_000 }).catch(() => { throw tarError })
        }
      }
      const stagedExe = findExecutable(stageDir)
      if (!stagedExe) throw new Error('解压后没有找到 ollama.exe')
      if (signal.aborted) throw new Error('CANCELED')
      const relativeExe = path.relative(stageDir, stagedExe)
      const safeVersion = version.replace(/[^0-9A-Za-z._-]/g, '_')
      let targetDir = path.join(runtimeRoot, `v${safeVersion}`)
      if (fs.existsSync(targetDir)) targetDir = path.join(runtimeRoot, `v${safeVersion}-${stamp}`)
      await fsp.rename(stageDir, targetDir)
      stageDir = undefined
      const finalExe = path.join(targetDir, relativeExe)
      await this.store.update({ enginePath: finalExe })
      this.state.phase = 'starting'
      this.state.percent = 98
      this.state.message = '安装完成，正在启动本地 Ollama 服务…'
      await this.runtime.start()
      this.state.phase = 'done'
      this.state.percent = 100
      this.state.message = `Ollama ${version} 已安装并启动`
    } catch (error) {
      const canceled = signal.aborted || error?.message === 'CANCELED'
      this.state.phase = canceled ? 'idle' : 'error'
      this.state.error = canceled ? null : String(error?.message || error)
      this.state.message = canceled ? '已取消安装' : '安装未完成'
    } finally {
      try {
        if (zipFile) await fsp.rm(zipFile, { force: true })
      } catch { /* ignore cleanup failure */ }
      try {
        if (stageDir) await fsp.rm(stageDir, { recursive: true, force: true })
      } catch { /* ignore cleanup failure */ }
      this.state.active = false
      this.controller = null
    }
  }
}
