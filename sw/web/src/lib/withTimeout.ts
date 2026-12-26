/** 브라우저가 서버 응답을 기다리는 상한. 넘기면 실패로 끝내 화면이 뼈대에 갇히지 않게 한다. */
export const CLIENT_REQUEST_TIMEOUT_MS = 15_000

export class RequestTimeoutError extends Error {
  constructor() { super('Request timed out'); this.name = 'RequestTimeoutError' }
}

/** Server Action은 취소 신호를 받지 못하므로 기다리는 쪽만 끊는다. */
export function withTimeout<T>(request: Promise<T>, ms = CLIENT_REQUEST_TIMEOUT_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout>
  const limit = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new RequestTimeoutError()), ms) })
  return Promise.race([request, limit]).finally(() => clearTimeout(timer))
}
