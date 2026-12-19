/** Persistent, local-only settings for the Ollama plugin. Never stores credentials. */
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

export const PACKAGE_NAME = 'dsh-ollama-local'
export const PROVIDER_ID = 'ollama-local'
export const TARGET_MODEL = 'qwen3.5:4b'
export const TARGET_MODEL_LABEL = 'Qwen3.5-4B · Q4_K_M'
export const DATA_HOME = process.env.DSH_OLLAMA_HOME || path.join(os.homedir(), '.dsh', PACKAGE_NAME)
export const CONFIG_FILE = path.join(DATA_HOME, 'config.json')

export const DEFAULT_CONFIG = Object.freeze({
  version: 1,
  enginePath: '',
  host: '127.0.0.1',
  port: 11434,
  autoStart: true,
  // auto: let Ollama pick the fastest available backend; cpu / gpu force one.
  device: 'auto',
  // Download and preload TARGET_MODEL when the service becomes ready.
  autoPrepare: true,
  modelsDir: '',
  keepAlive: '5m',
  numCtx: 8192,
  temperature: 0.7,
  topP: 0.9,
  maxTokens: 0,
  thinkMode: 'auto',
  defaultModel: TARGET_MODEL,
  updateRepo: '6917186/dsh-ollama-local',
  updateRef: '',
})

const RULES = {
  enginePath: { type: 'string', max: 1024 },
  host: { type: 'enum', values: ['127.0.0.1', 'localhost', '::1'] },
  port: { type: 'int', min: 1024, max: 65535 },
  autoStart: { type: 'bool' },
  device: { type: 'enum', values: ['auto', 'cpu', 'gpu'] },
  autoPrepare: { type: 'bool' },
  modelsDir: { type: 'string', max: 1024 },
  keepAlive: { type: 'string', max: 24, pattern: /^(0|-?[1-9]\d*(s|m|h)?|0s)$/ },
  numCtx: { type: 'int', min: 512, max: 131072 },
  temperature: { type: 'number', min: 0, max: 2 },
  topP: { type: 'number', min: 0.01, max: 1 },
  maxTokens: { type: 'int', min: 0, max: 131072 },
  thinkMode: { type: 'enum', values: ['auto', 'on', 'off'] },
  defaultModel: { type: 'string', max: 200 },
  updateRepo: { type: 'string', max: 300 },
  updateRef: { type: 'string', max: 200 },
}

export function normalizeConfig(input) {
  const source = input && typeof input === 'object' ? input : {}
  const out = { ...DEFAULT_CONFIG }
  for (const key of Object.keys(DEFAULT_CONFIG)) {
    if (key === 'version') continue
    if (Object.hasOwn(source, key)) out[key] = source[key]
  }
  out.version = 1
  return out
}

/** Validate a partial user edit. Unknown keys are ignored; bad values throw a readable Error. */
export function validatePatch(patch) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw new Error('配置必须是一个对象')
  const clean = {}
  for (const [key, raw] of Object.entries(patch)) {
    const rule = RULES[key]
    if (!rule) continue
    if (rule.type === 'string') {
      if (typeof raw !== 'string') throw new Error(`${key} 必须是字符串`)
      const value = raw.trim()
      if (value.length > rule.max) throw new Error(`${key} 过长（最多 ${rule.max} 字符）`)
      if (rule.pattern && value !== '' && !rule.pattern.test(value)) throw new Error(`${key} 格式无效`)
      clean[key] = value
    } else if (rule.type === 'bool') {
      if (typeof raw !== 'boolean') throw new Error(`${key} 必须是布尔值`)
      clean[key] = raw
    } else if (rule.type === 'int' || rule.type === 'number') {
      if (typeof raw !== 'number' || !Number.isFinite(raw)) throw new Error(`${key} 必须是数字`)
      if (rule.type === 'int' && !Number.isInteger(raw)) throw new Error(`${key} 必须是整数`)
      if (raw < rule.min || raw > rule.max) throw new Error(`${key} 超出范围（${rule.min}–${rule.max}）`)
      clean[key] = raw
    } else if (rule.type === 'enum') {
      if (!rule.values.includes(raw)) throw new Error(`${key} 只能是 ${rule.values.join(' / ')}`)
      clean[key] = raw
    }
  }
  return clean
}

export function publicConfig(config) {
  const { version: _version, ...rest } = config
  return { ...rest }
}

export function parseRepoSpec(input) {
  let text = String(input || '').trim()
  if (!text) return null
  text = text.replace(/^git\+/, '').replace(/\.git$/i, '').replace(/\/+$/, '')
  let match = /^https?:\/\/(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+)(?:\/.*)?$/i.exec(text)
    || /^github:([\w.-]+)\/([\w.-]+)$/i.exec(text)
    || /^([\w.-]+)\/([\w.-]+)$/.exec(text)
  if (!match) return null
  const owner = match[1]
  const repo = match[2]
  if (!owner || !repo || owner === '.' || owner === '..' || repo === '.' || repo === '..') return null
  return { owner, repo, slug: `${owner}/${repo}`, url: `https://github.com/${owner}/${repo}` }
}

export function compareVersions(a, b) {
  const parse = (v) => String(v || '0.0.0').replace(/^v/i, '').split('-')[0].split('.').map((n) => Number.parseInt(n, 10) || 0)
  const left = parse(a)
  const right = parse(b)
  for (let i = 0; i < Math.max(left.length, right.length, 3); i += 1) {
    const delta = (left[i] || 0) - (right[i] || 0)
    if (delta !== 0) return delta > 0 ? 1 : -1
  }
  // SemVer prerelease precedence. Build metadata (+) never affects ordering.
  const release = (v) => String(v || '0.0.0').replace(/^v/i, '').split('+')[0]
  const [aMain, ...aPreParts] = release(a).split('-')
  const [bMain, ...bPreParts] = release(b).split('-')
  const aPre = aPreParts.join('-')
  const bPre = bPreParts.join('-')
  if (!aPre && !bPre) return 0
  if (!aPre) return 1
  if (!bPre) return -1
  const aIds = aPre.split('.')
  const bIds = bPre.split('.')
  for (let i = 0; i < Math.max(aIds.length, bIds.length); i += 1) {
    if (aIds[i] === undefined) return -1
    if (bIds[i] === undefined) return 1
    const an = /^\d+$/.test(aIds[i]) ? Number(aIds[i]) : null
    const bn = /^\d+$/.test(bIds[i]) ? Number(bIds[i]) : null
    if (an !== null && bn !== null) {
      if (an !== bn) return an > bn ? 1 : -1
    } else if (an !== null) return -1
    else if (bn !== null) return 1
    else if (aIds[i] !== bIds[i]) return aIds[i] > bIds[i] ? 1 : -1
  }
  return 0
}

export class ConfigStore {
  constructor(file = CONFIG_FILE) {
    this.file = file
    this.config = normalizeConfig(null)
    this.lastError = null
  }
  loadSync() {
    try {
      if (fs.existsSync(this.file)) {
        this.config = normalizeConfig(JSON.parse(fs.readFileSync(this.file, 'utf8')))
      }
    } catch (error) {
      this.lastError = `读取配置失败，已使用默认值：${error.message}`
      this.config = normalizeConfig(null)
    }
    return this.config
  }
  async save() {
    await fsp.mkdir(path.dirname(this.file), { recursive: true })
    const tmp = `${this.file}.${process.pid}.tmp`
    await fsp.writeFile(tmp, `${JSON.stringify(this.config, null, 2)}\n`, 'utf8')
    await fsp.rename(tmp, this.file)
  }
  async update(patch) {
    const clean = validatePatch(patch)
    const previous = { ...this.config }
    this.config = { ...this.config, ...clean }
    try {
      await this.save()
    } catch (error) {
      this.config = previous
      throw error
    }
    this.lastError = null
    return { config: this.config, previous, changed: clean }
  }
}
