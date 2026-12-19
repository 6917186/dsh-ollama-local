/** Pure conversions between DeepSeek Harness generation options and Ollama's chat payload. */

function textOf(content, role) {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  const parts = []
  for (const block of content) {
    if (!block || typeof block !== 'object') continue
    if (block.type === 'text' && typeof block.text === 'string') parts.push(block.text)
    else if (block.type === 'image') parts.push('[图片附件：当前路线仅发送文本，未附图片内容]')
    else if (block.type === 'file') parts.push(`[文件附件：${block.attachment?.name || '请按会话中提供的只读路径读取'}]`)
    else if (role === 'user' && block.type === 'reasoning' && typeof block.text === 'string') parts.push(block.text)
  }
  return parts.join('\n')
}

function normalizeArguments(raw) {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed
    } catch {
      // fall through to an empty argument object for an invalid historical call
    }
  }
  return {}
}

export function toOllamaMessages(options) {
  const source = Array.isArray(options?.messages) ? options.messages : []
  const out = []
  const systemParts = []
  if (typeof options?.system === 'string' && options.system.trim()) systemParts.push(options.system)
  const callNames = new Map()
  for (const message of source) {
    if (!message || typeof message !== 'object') continue
    const role = message.role
    const content = message.content
    if (role === 'system' || role === 'developer') {
      const text = textOf(content, role)
      if (text.trim()) systemParts.push(text)
      continue
    }
    if (role === 'user') {
      out.push({ role: 'user', content: textOf(content, 'user') })
      continue
    }
    if (role === 'assistant') {
      let text = ''
      let thinking = ''
      const toolCalls = []
      if (typeof content === 'string') text = content
      else if (Array.isArray(content)) {
        for (const block of content) {
          if (!block || typeof block !== 'object') continue
          if (block.type === 'text') text += block.text || ''
          else if (block.type === 'reasoning') thinking += block.text || ''
          else if (block.type === 'tool-call') {
            const name = String(block.name || '')
            if (!name) continue
            if (block.id) callNames.set(String(block.id), name)
            toolCalls.push({ function: { name, arguments: normalizeArguments(block.arguments) } })
          }
        }
      }
      const mapped = { role: 'assistant', content: text }
      if (thinking) mapped.thinking = thinking
      if (toolCalls.length) mapped.tool_calls = toolCalls
      // An empty assistant turn provides nothing for the template; skip it.
      if (mapped.content || mapped.thinking || mapped.tool_calls) out.push(mapped)
      continue
    }
    if (role === 'tool') {
      const callId = String(message.toolCallId || message.source?.callId || '')
      const name = callNames.get(callId) || message.toolName || message.name || 'unknown_tool'
      let result = textOf(content, 'tool')
      if (message.isError === true) result = `[工具返回错误]\n${result}`
      out.push({ role: 'tool', tool_name: String(name), content: result })
    }
  }
  const system = systemParts.join('\n\n').trim()
  if (system) out.unshift({ role: 'system', content: system })
  return out
}

export function toOllamaTools(tools) {
  if (!Array.isArray(tools)) return undefined
  const mapped = []
  const seen = new Set()
  for (const tool of tools) {
    if (!tool || typeof tool.name !== 'string' || !tool.name || seen.has(tool.name)) continue
    seen.add(tool.name)
    mapped.push({
      type: 'function',
      function: {
        name: tool.name,
        description: typeof tool.description === 'string' ? tool.description : '',
        parameters: tool.parameters && typeof tool.parameters === 'object' ? tool.parameters : { type: 'object', properties: {} },
      },
    })
  }
  return mapped.length ? mapped : undefined
}

export function resolveThink(options, config) {
  const effort = options?.reasoningEffort === undefined ? undefined : String(options.reasoningEffort)
  if (effort === 'off' || effort === 'false' || effort === 'none') return false
  if (effort === 'on' || effort === 'think' || effort === 'true' || effort === 'high') return true
  if (effort === 'auto' || effort === undefined || effort === '') {
    if (config.thinkMode === 'on') return true
    if (config.thinkMode === 'off') return false
    return undefined
  }
  return undefined
}

export function buildChatPayload(options, config) {
  const model = String(options?.model || '')
  if (!model) throw new Error('缺少模型名称')
  const messages = toOllamaMessages(options)
  const payload = {
    model,
    messages,
    stream: true,
    keep_alive: config.keepAlive,
    options: {
      temperature: typeof options?.temperature === 'number' ? options.temperature : config.temperature,
      top_p: config.topP,
      num_ctx: config.numCtx,
    },
  }
  const maxTokens = typeof options?.maxTokens === 'number' && options.maxTokens > 0 ? options.maxTokens : config.maxTokens
  if (typeof maxTokens === 'number' && maxTokens > 0) payload.options.num_predict = maxTokens
  if (Array.isArray(options?.stop) && options.stop.length) payload.options.stop = options.stop.filter((s) => typeof s === 'string' && s.length)
  const think = resolveThink(options, config)
  if (think !== undefined) payload.think = think
  const tools = toOllamaTools(options?.tools)
  if (tools) payload.tools = tools
  return payload
}

/** Extract useful context length, capability names and human-readable metadata from /api/show. */
export function summarizeShow(show) {
  const info = show?.model_info && typeof show.model_info === 'object' ? show.model_info : {}
  let contextLength
  for (const [key, value] of Object.entries(info)) {
    if (key.endsWith('.context_length') && typeof value === 'number' && value > 0) {
      contextLength = value
      break
    }
  }
  const capabilities = Array.isArray(show?.capabilities) ? show.capabilities.filter((c) => typeof c === 'string') : []
  const details = show?.details && typeof show.details === 'object' ? show.details : {}
  return { contextLength, capabilities, details }
}

export function describeModel(tag, showSummary) {
  const name = String(tag?.name || tag?.model || '')
  const details = showSummary?.details && Object.keys(showSummary.details).length ? showSummary.details : (tag?.details || {})
  const caps = showSummary?.capabilities || []
  const bits = []
  if (details.parameter_size) bits.push(details.parameter_size)
  if (details.quantization_level) bits.push(details.quantization_level)
  if (details.family) bits.push(details.family)
  const extra = []
  if (caps.includes('tools')) extra.push('工具调用')
  if (caps.includes('thinking')) extra.push('深度思考')
  if (caps.includes('vision')) extra.push('视觉')
  if (caps.includes('embedding')) extra.push('向量嵌入')
  return {
    name,
    description: [bits.join(' · '), extra.length ? extra.join(' / ') : ''].filter(Boolean).join(' — ') || '本地模型',
  }
}
