/**
 * Normalized streaming playground behind the plugin's HTTP API. It also closes
 * the demo tool loop on the host so tool calling can be integration-tested.
 */
import { OllamaError, failureOf } from './errors.js'
import { openChatStream } from './ollama-client.js'
import { resolveThink } from './mapper.js'

export const DEMO_TIME_TOOL = Object.freeze({
  type: 'function',
  function: {
    name: 'get_current_time',
    description: 'Get the current date and time. Call this whenever the user asks for the current time or date.',
    parameters: {
      type: 'object',
      properties: {
        time_zone: {
          type: 'string',
          description: 'Optional IANA time zone such as Asia/Shanghai or UTC. Defaults to the local time zone.',
        },
      },
      required: [],
    },
  },
})

export const MAX_TOOL_ROUNDS = 4
export const MAX_MESSAGES = 100
export const MAX_TOTAL_CHARS = 400_000

export function executeDemoTool(name, args, now = new Date()) {
  if (name !== 'get_current_time') return { ok: false, error: `工具 ${name} 不在演示白名单中` }
  const input = args && typeof args === 'object' ? args : {}
  const zone = typeof input.time_zone === 'string' && input.time_zone.trim()
    ? input.time_zone.trim()
    : typeof input.timezone === 'string' && input.timezone.trim() ? input.timezone.trim() : undefined
  try {
    const formatter = new Intl.DateTimeFormat('zh-CN', {
      timeZone: zone,
      year: 'numeric', month: '2-digit', day: '2-digit',
      weekday: 'long', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
    })
    const resolvedZone = zone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'local'
    return { ok: true, timezone: resolvedZone, iso: now.toISOString(), formatted: formatter.format(now) }
  } catch {
    return { ok: false, error: `无效的 IANA 时区：${String(zone).slice(0, 64)}` }
  }
}

export function normalizeChatRequest(input, config) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new OllamaError('请求体必须是 JSON 对象', 'INVALID_REQUEST')
  const model = typeof input.model === 'string' ? input.model.trim() : ''
  if (!model || model.length > 200 || !/^[A-Za-z0-9._:/-]+$/.test(model)) throw new OllamaError('请选择有效的本地模型', 'INVALID_REQUEST')
  if (!Array.isArray(input.messages)) throw new OllamaError('messages 必须是数组', 'INVALID_REQUEST')
  if (input.messages.length > MAX_MESSAGES) throw new OllamaError(`消息数量超过上限（${MAX_MESSAGES} 条）`, 'INVALID_REQUEST')
  const roles = new Set(['system', 'user', 'assistant', 'tool'])
  let total = 0
  const messages = []
  if (typeof input.system === 'string' && input.system.trim()) {
    if (input.system.length > 100_000) throw new OllamaError('系统提示过长', 'INVALID_REQUEST')
    total += input.system.length
    messages.push({ role: 'system', content: input.system })
  }
  for (const raw of input.messages) {
    if (!raw || typeof raw !== 'object' || !roles.has(raw.role)) throw new OllamaError('messages 中存在无效角色', 'INVALID_REQUEST')
    let content = raw.content
    if (Array.isArray(content)) {
      content = content.filter((b) => b && b.type === 'text').map((b) => String(b.text || '')).join('\n')
    }
    if (typeof content !== 'string') throw new OllamaError(`消息（${raw.role}）的 content 必须是字符串`, 'INVALID_REQUEST')
    if (content.length > 200_000) throw new OllamaError('单条消息过长', 'INVALID_REQUEST')
    total += content.length
    if (total > MAX_TOTAL_CHARS) throw new OllamaError('对话总长度超过上限，请新建对话或缩短输入', 'INVALID_REQUEST')
    const message = { role: raw.role, content }
    if (raw.role === 'assistant' && typeof raw.thinking === 'string' && raw.thinking) message.thinking = raw.thinking.slice(0, 200_000)
    if (raw.role === 'tool') {
      if (typeof raw.tool_name !== 'string' || !raw.tool_name) throw new OllamaError('tool 角色消息缺少 tool_name', 'INVALID_REQUEST')
      message.tool_name = raw.tool_name
    }
    messages.push(message)
  }
  if (!messages.some((m) => m.role === 'user')) throw new OllamaError('请输入要发送的消息', 'INVALID_REQUEST')
  if (messages[messages.length - 1].role === 'assistant') throw new OllamaError('最后一条消息不能是 assistant', 'INVALID_REQUEST')
  const readNumber = (value, fallback, min, max, label) => {
    if (value === undefined || value === null || value === '') return fallback
    if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) throw new OllamaError(`${label} 超出范围（${min}–${max}）`, 'INVALID_REQUEST')
    return value
  }
  const thinkSetting = input.think === 'on' || input.think === 'off' || input.think === 'auto' ? input.think : config.thinkMode
  return {
    model,
    messages,
    think: thinkSetting,
    toolsEnabled: input.toolsEnabled !== false,
    temperature: readNumber(input.temperature, config.temperature, 0, 2, '温度'),
    topP: readNumber(input.topP, config.topP, 0.01, 1, 'top_p'),
    numCtx: Math.round(readNumber(input.numCtx, config.numCtx, 512, 131072, '上下文长度')),
    maxTokens: Math.round(readNumber(input.maxTokens, config.maxTokens, 0, 131072, '最大输出')),
  }
}

function toolArguments(raw) {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed
    } catch {
      // treat invalid arguments as empty
    }
  }
  return {}
}

export async function* runChat(request, rawConfig, signal, options = {}) {
  const config = { ...rawConfig }
  const fetchImpl = options.fetchImpl || fetch
  let normalized
  try {
    normalized = normalizeChatRequest(request, config)
  } catch (error) {
    yield { type: 'error', ...failureOf(error, signal) }
    return
  }
  const { model, messages, think, toolsEnabled, temperature, topP, numCtx, maxTokens } = normalized
  try {
    for (let round = 1; round <= MAX_TOOL_ROUNDS; round += 1) {
      if (signal?.aborted) throw new OllamaError('已停止生成', 'ABORTED')
      const payload = {
        model,
        messages,
        stream: true,
        keep_alive: config.keepAlive,
        options: { temperature, top_p: topP, num_ctx: numCtx },
        ...(maxTokens > 0 ? { options: { temperature, top_p: topP, num_ctx: numCtx, num_predict: maxTokens } } : {}),
        ...(toolsEnabled ? { tools: [DEMO_TIME_TOOL] } : {}),
      }
      const thinkChoice = resolveThink({ reasoningEffort: think === 'on' ? 'on' : think === 'off' ? 'off' : 'auto' }, config)
      if (thinkChoice !== undefined) payload.think = thinkChoice
      yield { type: 'round_start', round }
      const opened = await openChatStream(config, payload, signal, fetchImpl)
      let content = ''
      let thinking = ''
      const calls = []
      let doneReason = 'stop'
      let completed = false
      for await (const chunk of opened.chunks) {
        if (signal?.aborted) throw new OllamaError('已停止生成', 'ABORTED')
        if (chunk && typeof chunk.error === 'string') throw new OllamaError(chunk.error, 'OLLAMA_ERROR', typeof chunk.status === 'number' ? chunk.status : undefined)
        const message = chunk?.message && typeof chunk.message === 'object' ? chunk.message : {}
        if (typeof message.thinking === 'string' && message.thinking) {
          thinking += message.thinking
          yield { type: 'reasoning_delta', round, text: message.thinking }
        }
        if (typeof message.content === 'string' && message.content) {
          content += message.content
          yield { type: 'content_delta', round, text: message.content }
        }
        if (Array.isArray(message.tool_calls)) {
          for (const call of message.tool_calls) {
            const name = String(call?.function?.name || call?.name || '')
            if (!name) continue
            calls.push({ name, arguments: toolArguments(call?.function?.arguments ?? call?.arguments) })
          }
        }
        if (chunk?.done === true) {
          completed = true
          doneReason = chunk.done_reason === 'length' ? 'length' : 'stop'
          const inputTokens = Number.isFinite(chunk.prompt_eval_count) ? Math.max(0, chunk.prompt_eval_count) : 0
          const outputTokens = Number.isFinite(chunk.eval_count) ? Math.max(0, chunk.eval_count) : 0
          yield { type: 'usage', round, inputTokens, outputTokens, totalTokens: inputTokens + outputTokens }
        }
      }
      if (!completed) throw new OllamaError('Ollama 流在完成信号之前结束', 'STREAM_INTERRUPTED')
      if (calls.length === 0) {
        if (!content && !thinking) throw new OllamaError('模型返回了空响应（没有文本或思考内容）', 'EMPTY_RESPONSE')
        yield { type: 'done', reason: doneReason, rounds: round }
        return
      }
      // The demo exposes exactly one host-side tool. Never execute any other name.
      const assistantMessage = { role: 'assistant', content }
      if (thinking) assistantMessage.thinking = thinking
      assistantMessage.tool_calls = calls.map((call) => ({ function: { name: call.name, arguments: call.arguments } }))
      messages.push(assistantMessage)
      for (let index = 0; index < calls.length; index += 1) {
        if (signal?.aborted) throw new OllamaError('已停止生成', 'ABORTED')
        const call = calls[index]
        yield { type: 'tool_call', round, index, name: call.name, arguments: call.arguments }
        const result = toolsEnabled ? executeDemoTool(call.name, call.arguments, options.now ? options.now() : new Date()) : { ok: false, error: '工具演示已关闭' }
        yield { type: 'tool_result', round, index, name: call.name, arguments: call.arguments, ok: result.ok === true, result }
        messages.push({ role: 'tool', tool_name: call.name, content: JSON.stringify(result) })
      }
      if (round === MAX_TOOL_ROUNDS) {
        yield { type: 'error', message: `模型连续请求工具超过 ${MAX_TOOL_ROUNDS} 轮，已停止。可换用指令更明确的模型或重新提问。`, code: 'TOOL_LOOP_LIMIT' }
        return
      }
    }
  } catch (error) {
    yield { type: 'error', ...failureOf(error, signal) }
  }
}
