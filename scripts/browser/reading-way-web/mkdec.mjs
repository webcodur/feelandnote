// agy 범위 조사 결과의 결정 파일을 만든다. 모델 관측값은 obs/<slug>.agy.json 실행 기록에서 가져온다.
// 사용: node mkdec.mjs <slug> <books 배열 JSON 파일>   → <slug>.decision.json
import { W } from './paths.mjs'
import fs from 'node:fs'
const [slug, booksFile] = process.argv.slice(2)
const books = JSON.parse(fs.readFileSync(booksFile, 'utf8'))
// 크롬 웹채팅(Neon·Helium 높음)으로 받은 결과는 obs/<slug>.web.json의 발송 전·수집 시 모드 라벨을 그대로 쓴다.
const webObs = `${W}/obs/${slug}.web.json`
let modelObservation
if (fs.existsSync(webObs)) {
  const o = JSON.parse(fs.readFileSync(webObs, 'utf8'))
  const m = (label) => { const family = /(Neon|네온)\s*(높음|High)/.test(label) ? 'Neon' : /(Helium|헬륨)\s*(높음|High)/.test(label) ? 'Helium' : null; if (!family) throw Error('not Neon/Helium High: ' + label); return { mode: family + 'High', family, version: null, label } }
  modelObservation = { preSendMode: m(o.preMode), preSendObservedAt: o.preAt, generationModeObservations: [], collectionStartMode: m(o.collectionMode), collectionMode: m(o.collectionMode), collectionObservedAt: o.collectionAt, actualModel: m(o.collectionMode).family + ' 높음', responseModelEvidence: 'Gemini 웹 모드 버튼 라벨', route: 'chrome-web ' + o.account }
} else {
  const obs = JSON.parse(fs.readFileSync(`${W}/obs/${slug}.agy.json`, 'utf8'))
  const family = { 'gemini-4-neon-high': 'Neon', 'gemini-helium-high': 'Helium' }[obs.model]
  if (!family) throw Error('unexpected model ' + obs.model)
  const mode = { mode: family + 'High', family, version: null, label: `agy --model ${obs.model} (CLI 명시 선택)` }
  modelObservation = { preSendMode: mode, preSendObservedAt: obs.startedAt, generationModeObservations: [], collectionStartMode: mode, collectionMode: mode, collectionObservedAt: obs.finishedAt, actualModel: obs.model, responseModelEvidence: 'agy --model flag', route: 'agy-cli' }
}
const d = { slug, original: `${W}/scoped/${slug}.agy.json`, modelObservation, books }
fs.writeFileSync(`${W}/${slug}.decision.json`, JSON.stringify(d, null, 2))
console.log('decision', slug, books.length)
