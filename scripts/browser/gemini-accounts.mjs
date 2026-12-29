// 웹 Gemini에 써도 되는 ego 프로필. 목록은 영상 저장소의 gem-profiles.json `use` 하나가 쥔다. 읽지 못하면 아무 계정도 쓰지 않는다.
// 다른 구글 계정은 자동 사용 때문에 제한될 수 있어 보류했다. 목록을 늘리는 것은 사용자만 한다.
import fs from 'node:fs'
export const GEMINI_PROFILES = JSON.parse(fs.readFileSync('D:/feelandnote/video/shorts/gem-profiles.json', 'utf8')).use
// 이메일로 계정을 가리는 도구(agy 순환, Aside)가 쓰는 같은 두 계정
export const GOOGLE_ACCOUNTS = new Set(['webcodur.tk001@gmail.com', 'webcodur@gmail.com'])
export function assertGoogleAccount(email) {
  if (!GOOGLE_ACCOUNTS.has(String(email).toLowerCase())) throw new Error('보류한 구글 계정이거나 계정을 확인하지 못했다. 요청을 보내지 않는다')
}
export const allowedProfiles = (ids) => ids.filter((id) => GEMINI_PROFILES.includes(id))
export function assertGeminiProfile(id) {
  if (!GEMINI_PROFILES.includes(id)) throw new Error(`보류한 구글 계정이다: ${id}. 웹 Gemini는 ${GEMINI_PROFILES.join('·')}만 쓴다`)
}
