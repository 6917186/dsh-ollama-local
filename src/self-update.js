/**
 * In-plugin online update from the plugin's own public GitHub repository.
 * Stores the repository address and ref in the local config (never credentials).
 * Applying an update snapshots the installed directory first and atomically
 * replaces only files whose Git blob differs. A DSH restart activates new code.
 */
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { DATA_HOME, parseRepoSpec, compareVersions, PACKAGE_NAME } from './config.js'

const API = 'https://api.github.com'

export function gitBlobSha(buffer) {
  return crypto.createHash('sha1').update(`blob ${buffer.length}\0`).update(buffer).digest('hex')
}

function safeRel(rel) {
  if (typeof rel !== 'string' || !rel || rel.includes('\\') || rel.includes('\0')) return false
  const parts = rel.split('/')
  return parts.every((part) => part && part !== '.' && part !== '..' && !part.includes(':'))
}

/** Parse and validate a repository/ref choice before making network calls. */
export function normalizeUpdateSettings(config) {
  const repo = parseRepoSpec(config.updateRepo)
  if (!repo) throw new Error('请先填写有效的 GitHub 仓库地址，例如 https://github.com/owner/repo 或 owner/repo')
  const ref = typeof config.updateRef === 'string' && config.updateRef.trim() ? config.updateRef.trim() : ''
  if (ref && !/^[A-Za-z0-9._/-]{1,200}$/.test(ref)) throw new Error('更新分支或标签只能包含字母、数字、点、下划线、斜杠和连字符')
  return { repo, ref }
}

export async function githubRequest(url, { fetchImpl = fetch, accept = 'application/vnd.github+json', signal, timeoutMs = 25_000 } = {}) {
  const controller = signal ? null : new AbortController()
  const timeout = setTimeout(() => controller?.abort(), timeoutMs)
  try {
    const response = await fetchImpl(url, {
      headers: {
        accept,
        'user-agent': 'dsh-ollama-local',
        'x-github-api-version': '2022-11-28',
      },
      signal: signal || controller.signal,
    })
    if (!response.ok) {
      let detail = ''
      try {
        const body = await response.json()
        detail = body?.message || ''
      } catch { /* ignore non-JSON error */ }
      if (response.status === 404) throw new Error('仓库、分支或文件不存在（私有仓库请改为公开，或手动 git 更新）')
      if (response.status === 403 || response.status === 429) throw new Error(`GitHub 拒绝了请求（HTTP ${response.status}）${detail ? `：${detail}` : '，可能触发了访问频率限制，请稍后再试'}`)
      throw new Error(`GitHub 请求失败（HTTP ${response.status}）${detail ? `：${detail}` : ''}`)
    }
    return response
  } catch (error) {
    if (error?.name === 'AbortError') throw new Error('连接 GitHub 超时，请检查网络或代理后重试')
    if (error instanceof TypeError) throw new Error(`无法连接 GitHub：${error.message}`)
    throw error
  } finally {
    clearTimeout(timeout)
  }
}

export class SelfUpdater {
  constructor(store, options = {}) {
    this.store = store
    this.dataDir = options.dataDir || DATA_HOME
    this.pluginDir = options.pluginDir || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
    this.fetchImpl = options.fetchImpl || fetch
    this.currentVersion = options.currentVersion || '0.0.0'
    this.stateFile = path.join(this.dataDir, 'update-state.json')
    this.busy = false
    this.lastError = null
    this.lastResult = null
  }

  state() {
    try {
      if (fs.existsSync(this.stateFile)) return JSON.parse(fs.readFileSync(this.stateFile, 'utf8'))
    } catch { /* ignore corrupt state */ }
    return {}
  }

  async saveState(next) {
    await fsp.mkdir(this.dataDir, { recursive: true })
    const tmp = `${this.stateFile}.${process.pid}.tmp`
    await fsp.writeFile(tmp, `${JSON.stringify(next, null, 2)}\n`, 'utf8')
    await fsp.rename(tmp, this.stateFile)
  }

  async #get(url, accept, signal) {
    return githubRequest(url, { fetchImpl: this.fetchImpl, accept, signal })
  }

  async #remoteInfo(signal) {
    const { repo, ref } = normalizeUpdateSettings(this.store.config)
    let branch = ref
    if (!branch) {
      const repoResponse = await this.#get(`${API}/repos/${repo.owner}/${repo.repo}`, 'application/vnd.github+json', signal)
      const repoData = await repoResponse.json()
      branch = typeof repoData.default_branch === 'string' && repoData.default_branch ? repoData.default_branch : 'main'
    }
    const encodedBranch = branch.split('/').map(encodeURIComponent).join('/')
    const commitResponse = await this.#get(`${API}/repos/${repo.owner}/${repo.repo}/commits/${encodedBranch}`, 'application/vnd.github+json', signal)
    const commit = await commitResponse.json()
    const sha = typeof commit.sha === 'string' ? commit.sha : ''
    if (!/^[0-9a-f]{40}$/i.test(sha)) throw new Error('GitHub 返回的提交标识无效')
    const rawBase = `${API}/repos/${repo.owner}/${repo.repo}/contents/package.json?ref=${encodeURIComponent(sha)}`
    const manifestResponse = await this.#get(rawBase, 'application/vnd.github.raw+json', signal)
    let manifest
    try {
      manifest = JSON.parse(await manifestResponse.text())
    } catch {
      throw new Error('仓库根目录的 package.json 无法解析，可能不是本插件的独立仓库')
    }
    if (manifest.name !== PACKAGE_NAME) throw new Error(`仓库包名是 ${manifest.name || '未知'}，不是 ${PACKAGE_NAME}`)
    return { repo, branch, sha, manifest, remoteVersion: String(manifest.version || '0.0.0') }
  }

  /** Cheap check: 3 unauthenticated REST reads, no repository download. */
  async check(signal) {
    try {
      const info = await this.#remoteInfo(signal)
      const state = this.state()
      const versionDelta = compareVersions(info.remoteVersion, this.currentVersion)
      // A same-version commit can still contain fixes. When this installation
      // has never recorded its source commit, offer a check of the remote tree;
      // apply() detects a zero-file diff and records the commit without backup.
      const sameVersionUnknownOrDifferent = versionDelta === 0 && state.installedCommit !== info.sha
      const available = versionDelta > 0 || sameVersionUnknownOrDifferent
      this.lastError = null
      return {
        ok: true,
        configured: true,
        repo: info.repo,
        branch: info.branch,
        sha: info.sha,
        currentVersion: this.currentVersion,
        remoteVersion: info.remoteVersion,
        installedCommit: state.installedCommit || null,
        available,
        sameCommit: state.installedCommit === info.sha,
        summary:
          versionDelta > 0
            ? `发现新版本 ${info.remoteVersion}`
            : sameVersionUnknownOrDifferent
              ? '发现远端代码可能包含新提交，可下载比对'
              : versionDelta === 0
                ? '当前已是最新版本'
                : '当前本地版本比远端更新',
      }
    } catch (error) {
      this.lastError = String(error?.message || error)
      return { ok: false, error: this.lastError, currentVersion: this.currentVersion }
    }
  }

  /**
   * Download changed blobs from the exact checked commit, snapshot, then apply.
   * All network work finishes before any installed file is touched.
   */
  async apply(signal) {
    if (this.busy) throw new Error('已有一个更新正在进行')
    this.busy = true
    let backupDir
    let staging
    let changedWritten = []
    let activeTmp
    try {
      const info = await this.#remoteInfo(signal)
      const versionDelta = compareVersions(info.remoteVersion, this.currentVersion)
      const state = this.state()
      if (versionDelta <= 0 && state.installedCommit === info.sha) {
        this.lastError = null
        return { updated: false, upToDate: true, version: info.remoteVersion, sha: info.sha, message: '当前已是最新版本，无需更新' }
      }
      if (versionDelta < 0) throw new Error('远端版本低于当前版本，已拒绝“更新”以免降级')
      const treeResponse = await this.#get(`${API}/repos/${info.repo.owner}/${info.repo.repo}/git/trees/${info.sha}?recursive=1`, 'application/vnd.github+json', signal)
      const treeData = await treeResponse.json()
      if (treeData.truncated === true) throw new Error('仓库文件树过大被 GitHub 截断，请使用 git / pnpm 手动更新')
      if (!Array.isArray(treeData.tree)) throw new Error('GitHub 返回的文件树无效')
      const blobs = treeData.tree.filter((entry) => entry.type === 'blob' && (entry.mode === '100644' || entry.mode === '100755') && safeRel(entry.path) && !entry.path.startsWith('.git/'))
      if (!blobs.some((entry) => entry.path === 'package.json')) throw new Error('远端文件树缺少 package.json')
      const stamp = new Date().toISOString().replace(/[:.]/g, '-')
      const updatesRoot = path.join(this.dataDir, 'updates')
      staging = path.join(updatesRoot, `staging-${stamp}`)
      await fsp.mkdir(staging, { recursive: true })
      const pending = []
      let downloadedBytes = 0
      for (const entry of blobs) {
        if (signal?.aborted) throw new Error('更新已取消')
        const target = path.join(this.pluginDir, ...entry.path.split('/'))
        let same = false
        try {
          const local = await fsp.readFile(target)
          same = gitBlobSha(local) === entry.sha
        } catch { /* new file */ }
        if (!same) pending.push({ entry, target, localPath: path.join(staging, ...entry.path.split('/')) })
      }
      // Download sequential batches of 4 to stay friendly to unauthenticated rate limits.
      for (let i = 0; i < pending.length; i += 4) {
        if (signal?.aborted) throw new Error('更新已取消')
        const batch = pending.slice(i, i + 4)
        await Promise.all(batch.map(async ({ entry, localPath }) => {
          if ((entry.size || 0) > 8 * 1024 * 1024) throw new Error(`文件 ${entry.path} 超过 8 MB 安全上限`)
          const response = await this.#get(`${API}/repos/${info.repo.owner}/${info.repo.repo}/git/blobs/${entry.sha}`, 'application/vnd.github.raw+json', signal)
          const buffer = Buffer.from(await response.arrayBuffer())
          downloadedBytes += buffer.byteLength
          if (downloadedBytes > 40 * 1024 * 1024) throw new Error('本次更新下载量超过 40 MB 安全上限')
          if (gitBlobSha(buffer) !== entry.sha) throw new Error(`文件 ${entry.path} 的 blob 校验失败`)
          await fsp.mkdir(path.dirname(localPath), { recursive: true })
          await fsp.writeFile(localPath, buffer, { mode: entry.mode === '100755' ? 0o755 : 0o644 })
        }))
      }
      if (pending.length === 0) {
        // Same version, same (or byte-identical) tree: only remember the commit.
        await this.saveState({
          installedCommit: info.sha,
          version: info.remoteVersion,
          updatedAt: new Date().toISOString(),
          previousVersion: this.currentVersion,
          changedFiles: 0,
        })
        this.lastError = null
        const result = { updated: false, upToDate: true, version: info.remoteVersion, sha: info.sha, changedFiles: 0, message: '当前已是最新版本，无需更新' }
        this.lastResult = result
        return result
      }
      // Snapshot the currently installed package (without VCS/dependencies) before touching it.
      backupDir = path.join(updatesRoot, 'backups', `${this.currentVersion}-${stamp}`)
      await fsp.mkdir(path.dirname(backupDir), { recursive: true })
      await this.#copyTree(this.pluginDir, backupDir)
      // Apply: temp file + rename replaces the directory entry without rewriting a hardlinked inode.
      try {
        for (const item of pending) {
          const { localPath, target } = item
          await fsp.mkdir(path.dirname(target), { recursive: true })
          const tmp = `${target}.${process.pid}.${crypto.randomBytes(3).toString('hex')}.tmp`
          activeTmp = tmp
          await fsp.copyFile(localPath, tmp)
          await fsp.rename(tmp, target)
          activeTmp = undefined
          changedWritten.push(item.entry.path)
        }
      } catch (error) {
        // Restore every file in the snapshot on a partial write failure.
        try {
          if (activeTmp) await fsp.rm(activeTmp, { force: true })
          // Files added by this attempt did not exist in the snapshot; remove them.
          for (const rel of changedWritten) {
            const backupFile = path.join(backupDir, ...rel.split('/'))
            if (!fs.existsSync(backupFile)) await fsp.rm(path.join(this.pluginDir, ...rel.split('/')), { force: true })
          }
          await this.#copyTree(backupDir, this.pluginDir)
          error.message = `${error.message}（已从快照回滚）`
        } catch (rollbackError) {
          error.message = `${error.message}；回滚也失败：${rollbackError.message}，备份位于 ${backupDir}`
        }
        throw error
      }
      await this.saveState({
        installedCommit: info.sha,
        version: info.remoteVersion,
        updatedAt: new Date().toISOString(),
        previousVersion: this.currentVersion,
        backupDir,
        changedFiles: changedWritten.length,
      })
      this.lastError = null
      const result = {
        updated: true,
        fromVersion: this.currentVersion,
        toVersion: info.remoteVersion,
        sha: info.sha,
        changedFiles: changedWritten.length,
        backupDir,
        restartRequired: true,
        message: `已更新到 ${info.remoteVersion}（写入 ${changedWritten.length} 个文件）。重启 DeepSeek Harness 后生效；旧版本已备份。`,
      }
      this.lastResult = result
      return result
    } catch (error) {
      this.lastError = String(error?.message || error)
      throw error
    } finally {
      this.busy = false
      try {
        if (staging) await fsp.rm(staging, { recursive: true, force: true })
      } catch { /* ignore */ }
    }
  }

  async #copyTree(from, to, relBase = '') {
    await fsp.mkdir(to, { recursive: true })
    const entries = await fsp.readdir(from, { withFileTypes: true })
    for (const entry of entries) {
      if (!relBase && (entry.name === '.git' || entry.name === 'node_modules')) continue
      const src = path.join(from, entry.name)
      const dst = path.join(to, entry.name)
      if (entry.isDirectory()) await this.#copyTree(src, dst, relBase || entry.name)
      else if (entry.isFile()) {
        await fsp.mkdir(path.dirname(dst), { recursive: true })
        await fsp.copyFile(src, dst)
      }
    }
  }
}
