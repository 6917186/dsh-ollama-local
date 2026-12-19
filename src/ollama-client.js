/** Minimal Ollama HTTP client. All calls stay on the configured loopback endpoint. */
import { OllamaError } from './errors.js'

export function baseUrl(config) {
  const host = config.host === '::1' ? '[::1]' : config.host === 'localhost' ? 'localhost' : config.host
  return `http://${host}:${config.port}`
}

async function errorFromResponse(response) {
  let text = ''
  try {
    text = await response.text()
  } catch {
    // ignore an unreadable error body
  }
  let message = text.trim()
  try {
    const parsed = JSON.parse(text)
    if (parsed && typeof parsed.error === 'string') message = parsed.error
    else if (parsed && typeof parsed.message === 'string') message = parsed.message
  } catch {
    // plain text error
  }
  if (message.length > 1200) message = `${message.slice(0, 1200)}…`
  if (!message) message = `Ollama 返回 HTTP ${response.status}`
  return new OllamaError(message, undefined, response.status)
}

export async function* iterateNdjson(response) {
  if (!response.body) return
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      let newline
      while ((newline = buffer.indexOf('\n')) !== -1) {
        const line = buffer.slice(0, newline).trim()
        buffer = buffer.slice(newline + 1)
        if (line) yield JSON.parse(line)
      }
    }
    buffer += decoder.decode()
    const tail = buffer.trim()
    if (tail) yield JSON.parse(tail)
  } finally {
    try {
      reader.releaseLock()
    } catch {
      // stream already released
    }
  }
}

export async function ollamaRequest(config, pathname, options = {}) {
  const {
    method = pathname === '/api/tags' || pathname === '/api/version' || pathname === '/api/ps' ? 'GET' : 'POST',
    body,
    signal,
    timeoutMs = 20_000,
    fetchImpl = fetch,
  } = options
  let timeoutSignal
  if (timeoutMs > 0) timeoutSignal = AbortSignal.timeout(timeoutMs)
  const combined = signal && timeoutSignal ? AbortSignal.any([signal, timeoutSignal]) : signal || timeoutSignal
  let response
  try {
    response = await fetchImpl(`${baseUrl(config)}${pathname}`, {
      method,
      headers: {
        accept: 'application/json',
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      ...(combined ? { signal: combined } : {}),
    })
  } catch (error) {
    if (signal?.aborted) throw new OllamaError('请求已取消', 'ABORTED')
    if (error?.name === 'TimeoutError' || timeoutSignal?.aborted) {
      throw new OllamaError(`Ollama 请求超时（${Math.round(timeoutMs / 1000)} 秒）`, 'TIMEOUT')
    }
    const cause = error?.cause?.code ? `（${error.cause.code}）` : ''
    throw new OllamaError(`无法连接 Ollama ${baseUrl(config)}${cause}`, 'TRANSPORT')
  }
  if (!response.ok) throw await errorFromResponse(response)
  return response
}

export async function requestJson(config, pathname, options = {}) {
  const response = await ollamaRequest(config, pathname, options)
  const text = await response.text()
  if (!text.trim()) return {}
  try {
    return JSON.parse(text)
  } catch {
    throw new OllamaError(`Ollama ${pathname} 返回了无法解析的响应`, 'INVALID_RESPONSE')
  }
}

export async function getVersion(config, options = {}) {
  const data = await requestJson(config, '/api/version', { timeoutMs: 2500, ...options })
  if (!data || typeof data.version !== 'string') throw new OllamaError('Ollama 版本响应格式异常', 'INVALID_RESPONSE')
  return data.version
}

export async function listTags(config, options = {}) {
  const data = await requestJson(config, '/api/tags', options)
  return Array.isArray(data.models) ? data.models : []
}

export async function listRunning(config, options = {}) {
  const data = await requestJson(config, '/api/ps', options)
  return Array.isArray(data.models) ? data.models : []
}

export async function showModel(config, model, options = {}) {
  return requestJson(config, '/api/show', { ...options, body: { model } })
}

export async function deleteModel(config, model, options = {}) {
  return requestJson(config, '/api/delete', { ...options, body: { model } })
}

export async function unloadModel(config, model, options = {}) {
  return requestJson(config, '/api/generate', { ...options, body: { model, keep_alive: 0 } })
}

/**
 * Start a streaming pull and hand back the upstream NDJSON reader. Pulls can take
 * a long time, so no client-side timeout is applied; the caller owns the signal.
 */
export async function openPullStream(config, model, signal, fetchImpl = fetch) {
  let response
  try {
    response = await fetchImpl(`${baseUrl(config)}/api/pull`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/x-ndjson' },
      body: JSON.stringify({ model, stream: true }),
      signal,
    })
  } catch (error) {
    if (signal?.aborted) throw new OllamaError('已取消下载', 'ABORTED')
    throw new OllamaError(`无法连接 Ollama ${baseUrl(config)}：${error?.message || error}`, 'TRANSPORT')
  }
  if (!response.ok) throw await errorFromResponse(response)
  return { response, chunks: iterateNdjson(response) }
}

export async function openChatStream(config, payload, signal, fetchImpl = fetch, attribution = {}) {
  let response
  try {
    response = await fetchImpl(`${baseUrl(config)}/api/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/x-ndjson', ...attribution },
      body: JSON.stringify(payload),
      signal,
    })
  } catch (error) {
    if (signal?.aborted) throw new OllamaError('请求已取消', 'ABORTED')
    const cause = error?.cause?.code ? `（${error.cause.code}）` : ''
    throw new OllamaError(`无法连接 Ollama ${baseUrl(config)}${cause}`, 'TRANSPORT')
  }
  if (!response.ok) throw await errorFromResponse(response)
  return { response, chunks: iterateNdjson(response) }
}
