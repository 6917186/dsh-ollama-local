/** Provider-neutral failure classification for Ollama HTTP, stream and transport errors. */
export class OllamaError extends Error {
  constructor(message, code = 'OLLAMA_ERROR', status) {
    super(message)
    this.name = 'OllamaError'
    this.code = code
    if (status !== undefined) this.status = status
  }
}

export function failureOf(error, signal) {
  if (signal?.aborted) return { message: '请求已取消', code: 'ABORTED' }
  const status = typeof error?.status === 'number' ? error.status : undefined
  let code = typeof error?.code === 'string' && error.code !== 'OLLAMA_ERROR' && /^[A-Z][A-Z0-9_]+$/.test(error.code) ? error.code : undefined
  if (!code) {
    if (status === 401 || status === 403) code = 'AUTH'
    else if (status === 429) code = 'RATE_LIMIT'
    else if (status === 400 || status === 422 || status === 413) code = 'INVALID_REQUEST'
    else if (status === 404) code = 'MODEL_NOT_FOUND'
    else if (status && status >= 500) code = 'SERVER'
    else if (error?.name === 'TimeoutError') code = 'TIMEOUT'
    else if (error?.name === 'TypeError' || /ECONNREFUSED|fetch failed|network|socket/i.test(String(error?.message))) code = 'TRANSPORT'
    else code = 'OLLAMA_ERROR'
  }
  const failure = { message: String(error?.message || error || '未知错误'), code }
  if (status !== undefined) failure.status = status
  return failure
}
