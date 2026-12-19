/**
 * DeepSeek Harness LLM adapter backed by Ollama's native /api/chat NDJSON stream.
 * Plain ESM with no harness imports so it can be installed from a standalone repo.
 */
import { PROVIDER_ID } from './config.js'
import { OllamaError, failureOf } from './errors.js'
import { openChatStream, listTags, showModel } from './ollama-client.js'
import { buildChatPayload, summarizeShow, describeModel } from './mapper.js'

let attributionPromise
async function getAttribution() {
  if (!attributionPromise) {
    attributionPromise = (async () => {
      try {
        const mod = await import('@deepseek-ai/dsh-llm/attribution')
        if (typeof mod.attributionHeaders === 'function') return mod.attributionHeaders()
      } catch {
        // The standalone plugin falls back to the same public product identity.
      }
      const suffix = process.env.DSH_USER_AGENT_SUFFIX || ''
      const safeSuffix = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+(?:\/[!#$%&'*+.^_`|~0-9A-Za-z-]+)?$/.test(suffix) ? ` ${suffix}` : ''
      return { 'user-agent': `deepseek-harness/0.3.0-rc.4 (+https://github.com/deepseek-ai/deepseek-harness)${safeSuffix}` }
    })()
  }
  return attributionPromise
}

function stringifyArguments(raw) {
  if (typeof raw === 'string') {
    try {
      return JSON.stringify(JSON.parse(raw))
    } catch {
      return '{}'
    }
  }
  if (raw && typeof raw === 'object') {
    try {
      return JSON.stringify(raw)
    } catch {
      return '{}'
    }
  }
  return '{}'
}

export class OllamaAdapter {
  constructor(store, options = {}) {
    this.store = store
    this.fetchImpl = options.fetchImpl || fetch
    this.cache = new Map() // name → { key, at, record }
    this.callSeq = 0
  }

  get config() {
    return this.store.config
  }

  providerInfo(provider = PROVIDER_ID) {
    return { id: provider, name: 'Ollama（本地）' }
  }

  /**
   * Contract methods of DSH's LlmAdapter base class. The standalone plugin
   * deliberately has no harness import, so it provides the same defaults here.
   */
  providerRetryPolicy() {
    return undefined
  }

  imageRequestPricing() {
    return undefined
  }

  imageRequestTarget(_provider, _model, image) {
    return { width: image.width, height: image.height, maxImageBytes: image.bytes, imageTargetBytes: image.bytes }
  }

  async prepareCall(provider, model, signal) {
    return {
      model: await this.resolveModel(provider, model, signal),
      stream: (options) => this.stream(options),
    }
  }

  /** Full local catalog for the management UI, with capabilities and effective context. */
  async describeInstalled(options = {}) {
    const config = { ...this.store.config }
    const tags = await listTags(config, { timeoutMs: 5000, signal: options.signal, fetchImpl: this.fetchImpl })
    const now = Date.now()
    const records = await Promise.all(tags.map(async (tag) => {
      const name = String(tag.name || tag.model || '')
      if (!name) return null
      const key = `${tag.digest || ''}:${tag.modified_at || ''}`
      const cached = this.cache.get(name)
      let entry = cached && cached.key === key ? cached : null
      if (!entry) {
        let summary = { capabilities: [], contextLength: undefined, details: tag.details || {} }
        try {
          const show = await showModel(config, name, { timeoutMs: 8000, signal: options.signal, fetchImpl: this.fetchImpl })
          summary = summarizeShow(show)
        } catch {
          // A model can still be listed from tags even if /api/show is temporarily unavailable.
        }
        entry = { key, at: now, summary }
        this.cache.set(name, entry)
        if (this.cache.size > 300) {
          const oldest = [...this.cache.entries()].sort((a, b) => a[1].at - b[1].at)[0]
          if (oldest) this.cache.delete(oldest[0])
        }
      }
      const { summary } = entry
      const details = { ...(tag.details || {}), ...(summary.details || {}) }
      const caps = summary.capabilities || []
      const isEmbeddingOnly = caps.length > 0 && caps.every((cap) => cap === 'embedding')
      return {
        id: name,
        name,
        size: typeof tag.size === 'number' ? tag.size : 0,
        modifiedAt: tag.modified_at || null,
        digest: tag.digest || null,
        details,
        capabilities: caps,
        contextLength: summary.contextLength,
        effectiveContext: Math.min(summary.contextLength || config.numCtx, config.numCtx),
        chatCapable: !isEmbeddingOnly,
        description: describeModel(tag, summary).description,
      }
    }))
    return records.filter(Boolean).sort((a, b) => a.name.localeCompare(b.name))
  }

  async listModels() {
    try {
      const records = await this.describeInstalled()
      return records.filter((record) => record.chatCapable).map((record) => ({
        provider: PROVIDER_ID,
        id: record.id,
        name: record.name,
        description: record.description,
        inputModalities: ['text'],
        ...(record.capabilities.includes('tools') ? { badge: { text: { en: 'Tools', zh: '工具' }, tone: 'info' } }
          : record.capabilities.includes('thinking') ? { badge: { text: { en: 'Thinking', zh: '思考' }, tone: 'info' } } : {}),
      }))
    } catch {
      return []
    }
  }

  async resolveModel(provider, model, signal) {
    const config = { ...this.store.config }
    let record
    try {
      const tags = await listTags(config, { timeoutMs: 4000, signal, fetchImpl: this.fetchImpl })
      const tag = tags.find((item) => (item.name || item.model) === model)
      let summary = { capabilities: [], contextLength: undefined, details: tag?.details || {} }
      if (tag) {
        try {
          const key = `${tag.digest || ''}:${tag.modified_at || ''}`
          const cached = this.cache.get(model)
          if (cached && cached.key === key) summary = cached.summary
          else {
            summary = summarizeShow(await showModel(config, model, { timeoutMs: 8000, signal, fetchImpl: this.fetchImpl }))
            this.cache.set(model, { key, at: Date.now(), summary })
          }
        } catch {
          // Keep conservative defaults when /api/show fails.
        }
      }
      const caps = summary.capabilities || []
      const contextLength = summary.contextLength
      const contextWindow = Math.max(512, Math.min(contextLength || config.numCtx, config.numCtx))
      record = { caps, contextWindow }
    } catch {
      record = { caps: [], contextWindow: Math.max(512, config.numCtx) }
    }
    const resolved = {
      provider,
      id: model,
      name: model,
      description: model,
      inputModalities: ['text'],
      context: { contextWindow: record.contextWindow },
      ...(config.maxTokens > 0 ? { defaultMaxTokens: config.maxTokens } : {}),
    }
    if (record.caps.includes('thinking')) {
      resolved.reasoning = {
        efforts: [
          { id: 'off', name: '关闭思考', description: '直接回答，降低延迟' },
          { id: 'auto', name: '自动', description: '使用模型默认行为' },
          { id: 'on', name: '深入思考', description: '开启推理过程，回答更慢' },
        ],
        defaultEffort: config.thinkMode === 'on' ? 'on' : config.thinkMode === 'off' ? 'off' : 'auto',
      }
    }
    return resolved
  }

  async *stream(options) {
    const signal = options?.signal
    const config = { ...this.store.config }
    let payload
    try {
      payload = buildChatPayload(options, config)
    } catch (error) {
      yield { type: 'finish', reason: { kind: 'error', failure: { message: `请求格式无效：${error.message}`, code: 'INVALID_REQUEST' } } }
      return
    }
    let opened
    try {
      const attribution = await getAttribution()
      opened = await openChatStream(config, payload, signal, this.fetchImpl, attribution)
    } catch (error) {
      const failure = failureOf(error, signal)
      yield { type: 'finish', reason: failure.code === 'ABORTED' ? { kind: 'aborted', failure } : { kind: 'error', failure } }
      return
    }
    let nextIndex = 0
    let open = null
    let blockCount = 0
    let finished = false
    let terminalError = null
    const toolCalls = []
    const closeOpen = () => {
      if (!open) return undefined
      const chunk = {
        type: 'block-end',
        index: open.index,
        block: open.kind === 'reasoning' ? { type: 'reasoning', text: open.text } : { type: 'text', text: open.text },
      }
      open = null
      return chunk
    }
    try {
      for await (const chunk of opened.chunks) {
        if (signal?.aborted) throw new OllamaError('请求已取消', 'ABORTED')
        if (chunk && typeof chunk.error === 'string') throw new OllamaError(chunk.error, 'OLLAMA_ERROR', typeof chunk.status === 'number' ? chunk.status : undefined)
        const message = chunk?.message && typeof chunk.message === 'object' ? chunk.message : {}
        if (typeof message.thinking === 'string' && message.thinking.length > 0) {
          if (!open || open.kind !== 'reasoning') {
            const closing = closeOpen()
            if (closing) yield closing
            open = { kind: 'reasoning', index: nextIndex++, text: '' }
            yield { type: 'block-start', index: open.index, blockType: 'reasoning' }
          }
          open.text += message.thinking
          yield { type: 'reasoning-delta', index: open.index, text: message.thinking }
        }
        if (typeof message.content === 'string' && message.content.length > 0) {
          if (!open || open.kind !== 'text') {
            const closing = closeOpen()
            if (closing) yield closing
            open = { kind: 'text', index: nextIndex++, text: '' }
            yield { type: 'block-start', index: open.index, blockType: 'text' }
          }
          open.text += message.content
          yield { type: 'text-delta', index: open.index, text: message.content }
        }
        if (Array.isArray(message.tool_calls) && message.tool_calls.length > 0) {
          for (const call of message.tool_calls) {
            const name = String(call?.function?.name || call?.name || '')
            if (!name) continue
            const closing = closeOpen()
            if (closing) yield closing
            const args = stringifyArguments(call?.function?.arguments ?? call?.arguments)
            const id = String(call?.id || call?.function?.id || `ollama_${++this.callSeq}`)
            const index = nextIndex++
            blockCount += 1
            yield { type: 'block-start', index, blockType: 'tool-call' }
            yield { type: 'tool-call-delta', index, id, name, argumentsDelta: args }
            yield { type: 'block-end', index, block: { type: 'tool-call', id, name, arguments: args } }
            toolCalls.push({ id, name, args })
          }
        }
        if (chunk?.done === true) {
          const closing = closeOpen()
          if (closing) {
            yield closing
            blockCount += 1
          }
          const inputTokens = Number.isFinite(chunk.prompt_eval_count) ? Math.max(0, chunk.prompt_eval_count) : 0
          const outputTokens = Number.isFinite(chunk.eval_count) ? Math.max(0, chunk.eval_count) : 0
          yield { type: 'usage', usage: { inputTokens, outputTokens, totalTokens: inputTokens + outputTokens } }
          if (blockCount === 0 && toolCalls.length === 0) {
            yield { type: 'finish', reason: { kind: 'error', failure: { message: '模型返回了空响应（没有文本、思考或工具调用）', code: 'EMPTY_RESPONSE' } } }
          } else if (toolCalls.length > 0) {
            yield { type: 'finish', reason: { kind: 'tool-calls' } }
          } else if (chunk.done_reason === 'length') {
            yield { type: 'finish', reason: { kind: 'max-tokens' } }
          } else {
            yield { type: 'finish', reason: { kind: 'stop' } }
          }
          finished = true
          break
        }
      }
    } catch (error) {
      terminalError = error
    }
    if (finished) return
    const closing = closeOpen()
    if (closing) yield closing
    const failure = failureOf(terminalError || new OllamaError('Ollama 流在完成信号之前结束', 'STREAM_INTERRUPTED'), signal)
    yield {
      type: 'finish',
      reason: failure.code === 'ABORTED' ? { kind: 'aborted', failure } : { kind: 'error', failure },
    }
  }
}
