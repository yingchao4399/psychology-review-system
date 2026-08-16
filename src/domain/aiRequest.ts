export type AiRequestPhase = 'preparing' | 'connecting' | 'fallback' | 'done' | 'failed'

export interface AiRequestOptions {
  timeoutMs?: number
  connectingAfterMs?: number
  onPhase?: (phase: AiRequestPhase, message: string) => void
}

export class AiRequestError extends Error {
  constructor(message: string, public readonly code: 'timeout' | 'network' | 'http' | 'invalid-json') {
    super(message)
    this.name = 'AiRequestError'
  }
}

export async function requestJson<T>(path: string, init: RequestInit = {}, options: AiRequestOptions = {}): Promise<T> {
  const timeoutMs = options.timeoutMs ?? 8000
  const connectingAfterMs = options.connectingAfterMs ?? 1200
  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), timeoutMs)
  const connecting = window.setTimeout(() => options.onPhase?.('connecting', '正在连接模型服务…'), connectingAfterMs)

  options.onPhase?.('preparing', '正在整理上下文…')
  try {
    const response = await fetch(path, { ...init, signal: controller.signal })
    if (!response.ok) {
      const data = await response.json().catch(() => ({})) as { error?: string }
      throw new AiRequestError(data.error || '模型服务暂时不可用', 'http')
    }
    const data = await response.json().catch(() => {
      throw new AiRequestError('模型返回格式无效', 'invalid-json')
    })
    options.onPhase?.('done', '模型响应完成')
    return data as T
  } catch (error) {
    if (error instanceof AiRequestError) throw error
    if (error instanceof DOMException && error.name === 'AbortError') {
      options.onPhase?.('fallback', '模型响应较慢，已切换本地模式')
      throw new AiRequestError('模型响应超时，已使用本地降级结果', 'timeout')
    }
    options.onPhase?.('failed', '网络不可用，已切换本地模式')
    throw new AiRequestError(error instanceof Error ? error.message : '网络不可用', 'network')
  } finally {
    window.clearTimeout(timeout)
    window.clearTimeout(connecting)
  }
}
