import 'server-only'

import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import { cookies } from 'next/headers'

const COOKIE_NAME = 'fn_engagement_visitor'

/**
 * @param persist 처음 온 방문자에게 쿠키를 심을지 여부. 서버 액션에서 쿠키를 쓰면 Next가 화면 전체를 다시 내려보내므로
 * 읽기만 하는 요청은 false로 부른다. 이때 돌려주는 값은 아무 기록과도 맞지 않는 임시 값이다.
 */
export async function getEngagementVisitor(persist: boolean): Promise<string> {
  const secret = process.env.DB_SECRET_KEY
  if (!secret) throw new Error('Participation server key is missing')
  const store = await cookies()
  const raw = store.get(COOKIE_NAME)?.value ?? ''
  const [savedId, savedSignature] = raw.split('.')
  const sign = (id: string) => createHmac('sha256', secret).update(`engagement:${id}`).digest('hex')
  const validId = /^[0-9a-f-]{36}$/.test(savedId ?? '')
  const expected = validId ? sign(savedId) : ''
  const valid = validId && /^[0-9a-f]{64}$/.test(savedSignature ?? '')
    && timingSafeEqual(Buffer.from(savedSignature, 'hex'), Buffer.from(expected, 'hex'))
  const id = valid ? savedId : randomUUID()
  if (!valid && persist) {
    store.set(COOKIE_NAME, `${id}.${sign(id)}`, {
      httpOnly: true, secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax', path: '/', maxAge: 365 * 24 * 60 * 60,
    })
  }
  return createHash('sha256').update(id).digest('hex')
}
