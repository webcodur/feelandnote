// 천도 — 이야기 글과 그 장면 그림. 규칙과 수치는 lib/game/suikoden/episodes.ts가 쥐고, 여기는 말만 적는다.

import type { EpisodeCode, Effect } from '@/lib/game/suikoden/episodes'
import { particleFor } from '@/lib/korean-particle'
import type { Locale } from '@/types/locale'
import { num } from './i18n'

type Pair = [ko: string, en: string]
type Cast = (a: string, b: string) => Pair

/** 장면 그림 — public/images/game/suikoden/story/<이름>.webp */
export type SceneKey =
  | 'title' | 'pro-1' | 'pro-2' | 'pro-3' | 'bandits' | 'merchant' | 'village' | 'shrine' | 'rumor' | 'quiet'
  | 'invaded' | 'visitor' | 'discontent' | 'proposal' | 'prisoners' | 'feast' | 'mandate' | 'win' | 'fallen' | 'timeout' | 'duel' | 'siege'
export const sceneSrc = (key: SceneKey) => `/images/game/suikoden/story/${key}.webp`

const subject = (name: string) => `${name}${particleFor(name, 'subject')}`
const withJ = (name: string) => `${name}${particleFor(name, 'with')}`
const object = (name: string) => `${name}${particleFor(name, 'object')}`

interface EpisodeText {
  scene: SceneKey
  title: Pair
  body: Cast
  choices: Record<string, Cast>
  /** 확률로 갈린 뒤의 말 */
  ends?: Record<string, { win: Cast; lose: Cast }>
}

const EPISODE_TEXT: Record<EpisodeCode, EpisodeText> = {
  refugees: {
    scene: 'village', title: ['성문 앞의 피난민', 'Refugees at the gate'],
    body: () => ['물난리로 집을 잃은 사람들이 도읍의 성문 앞에 모였습니다. 노인이 앞으로 나와 며칠만 머물게 해 달라고 청합니다.', 'Families driven out by a flood have gathered at your capital’s gate. An elder steps forward and asks for shelter.'],
    choices: { feed: () => ['창고를 열어 먹인다', 'Open the granary'], enlist: () => ['젊은이를 군사로 받는다', 'Take the young as soldiers'], refuse: () => ['성문을 닫는다', 'Close the gate'] },
  },
  caravan: {
    scene: 'merchant', title: ['먼 길을 온 상단', 'A caravan from afar'],
    body: () => ['향료와 비단을 실은 상단이 도읍에 들어왔습니다. 우두머리가 다음 장삿길에 돈을 대 보지 않겠느냐고 묻습니다.', 'A caravan laden with spice and silk enters the capital. Its master asks whether you would back the next journey.'],
    choices: { invest: () => ['돈을 댄다', 'Invest'], escort: () => ['군사를 붙여 준다', 'Provide an escort'], toll: () => ['통행세를 거둔다', 'Collect a toll'] },
    ends: { invest: { win: () => ['상단이 짐을 모두 팔고 돌아왔습니다.', 'The caravan returned with everything sold.'], lose: () => ['상단이 사막에서 짐을 잃었습니다.', 'The caravan lost its cargo in the desert.'] } },
  },
  omen: {
    scene: 'shrine', title: ['연기에 비친 별', 'Stars in the smoke'],
    body: () => ['사당의 향 연기가 별자리 모양으로 피어올랐습니다. 백성들이 길한 징조인지 흉한 징조인지 물으러 옵니다.', 'Incense at the shrine rose in the shape of a constellation. People come to ask whether it bodes well or ill.'],
    choices: { rite: () => ['제사를 지내고 음식을 나눈다', 'Hold a rite and share food'], boast: () => ['천명의 징조라고 알린다', 'Proclaim it the mandate'], ignore: () => ['그냥 둔다', 'Let it be'] },
    ends: { boast: { win: () => ['소문이 이웃 나라까지 퍼졌습니다.', 'Word spread as far as the neighboring lands.'], lose: () => ['허풍이라는 비웃음을 샀습니다.', 'People laughed it off as a boast.'] } },
  },
  quarrel: {
    scene: 'discontent', title: ['두 사람의 다툼', 'A quarrel'],
    body: (a, b) => [`회의에서 ${withJ(a)} ${subject(b)} 크게 다투었습니다. 둘 다 물러서지 않고 당신의 판단을 기다립니다.`, `${a} and ${b} clashed in council. Neither will yield, and both await your word.`],
    choices: { first: (a) => [`${a}의 손을 들어 준다`, `Side with ${a}`], second: (_, b) => [`${b}의 손을 들어 준다`, `Side with ${b}`], reconcile: () => ['술자리를 마련해 화해시킨다', 'Host a dinner to reconcile them'] },
  },
  challenger: {
    scene: 'visitor', title: ['눈 속의 도전자', 'A challenger in the snow'],
    body: (a) => [`이름을 밝히지 않은 무사가 성문 앞에서 이 성의 으뜸 장수와 겨루고 싶다고 합니다. ${subject(a)} 칼을 챙깁니다.`, `A nameless warrior stands at the gate and asks to face your best fighter. ${a} reaches for a blade.`],
    choices: { fight: (a) => [`${object(a)} 내보낸다`, `Send out ${a}`], pay: () => ['노잣돈을 주어 보낸다', 'Send the stranger off with coin'] },
    ends: { fight: { win: (a) => [`${subject(a)} 이겼습니다. 무사는 절하고 떠났습니다.`, `${a} won. The stranger bowed and left.`], lose: (a) => [`${subject(a)} 졌습니다. 상처가 가볍지 않습니다.`, `${a} lost, and the wound is not slight.`] } },
  },
  spy: {
    scene: 'rumor', title: ['주막의 염탐꾼', 'A spy at the tavern'],
    body: () => ['주막에서 우리 군사의 수를 캐묻던 사람이 붙잡혔습니다. 이웃 세력이 보낸 염탐꾼입니다.', 'A man asking about your troop numbers was caught at the tavern. A neighboring faction sent him.'],
    choices: { mislead: () => ['거짓 소식을 쥐여 돌려보낸다', 'Send him back with false news'], expel: () => ['죄를 알리고 내쫓는다', 'Expose and expel him'] },
  },
  feast: {
    scene: 'feast', title: ['산채의 잔치', 'A feast'],
    body: () => ['한 해의 고된 일이 얼추 끝났습니다. 사람들이 올해는 잔치를 여느냐고 묻습니다.', 'The year’s hard work is nearly done, and people ask whether there will be a feast.'],
    choices: { grand: () => ['크게 연다', 'Hold a grand feast'], modest: () => ['조촐하게 연다', 'Keep it modest'], skip: () => ['다음으로 미룬다', 'Put it off'] },
  },
  bard: {
    scene: 'quiet', title: ['떠돌이 이야기꾼', 'A wandering bard'],
    body: () => ['떠돌이 이야기꾼이 당신이 걸어온 길을 노래로 만들고 싶다고 합니다. 먼 고을까지 다닐 노자가 필요하답니다.', 'A wandering bard wishes to turn your journey into song, but needs money to travel to distant towns.'],
    choices: { sponsor: () => ['노자를 댄다', 'Pay for the journey'], listen: () => ['한 곡만 듣는다', 'Hear just one song'] },
  },
}

export function episodeText(locale: Locale, code: string, cast: string[]) {
  const e = EPISODE_TEXT[code as EpisodeCode]
  if (!e) return null
  const i = locale === 'en' ? 1 : 0
  const say = (f: Cast) => f(cast[0] ?? '', cast[1] ?? '')[i]
  return {
    scene: e.scene, title: e.title[i], body: say(e.body),
    choice: (id: string) => say(e.choices[id] ?? (() => ['', ''])),
    end: (id: string, won: boolean) => { const x = e.ends?.[id]; return x ? say(won ? x.win : x.lose) : null },
  }
}
export const episodeTitle = (code: string): Pair => EPISODE_TEXT[code as EpisodeCode]?.title ?? ['', '']

/** 바뀌는 것을 한 줄로 — 「군량 −500 · 민심 +14」 */
export function effectLine(locale: Locale, o: Effect, cast: string[]): string {
  const ko = locale !== 'en'
  const a = cast[0] ?? '', b = cast[1] ?? ''
  const rows: [number | undefined, string, string][] = [
    [o.gold, '금', 'Gold'], [o.food, '군량', 'Provisions'], [o.fame, '명성', 'Fame'], [o.order, '도읍 민심', 'Capital order'], [o.commerce, '도읍 상업', 'Capital commerce'],
    [o.troops, '주군 병력', 'Your troops'], [o.loyalty, '모두의 충성', 'Everyone’s loyalty'], [o.first, `${a} 충성`, `${a} loyalty`], [o.second, `${b} 충성`, `${b} loyalty`],
    [o.xp, `${a} 경험`, `${a} XP`], [o.wound, `${a} 부상`, `${a} wound`],
  ]
  const parts = rows.filter(([v]) => v).map(([v, k, e]) => `${ko ? k : e} ${v! > 0 ? '+' : '−'}${num(locale, Math.abs(v!))}`)
  if (o.delay) parts.push(ko ? `다른 세력의 출진이 ${o.delay}개월 늦어짐` : `Rival sorties delayed ${o.delay} months`)
  return parts.join(' · ')
}

/** 새 판을 여는 이야기. 셋째 장은 주군의 이름을 부른다 */
export function prologue(locale: Locale, lord: string): { scene: SceneKey; text: string }[] {
  const ko = locale !== 'en'
  return [
    { scene: 'pro-1', text: ko ? '깊은 밤, 산속에 큰 돌이 떨어졌습니다. 갈라진 틈에서 백여덟 줄기의 빛이 하늘로 솟았습니다.' : 'In the dead of night a great stone fell on the mountain. From its cracks, one hundred and eight lights rose into the sky.' },
    { scene: 'pro-2', text: ko ? '빛은 별이 되어 온 세상에 흩어졌습니다. 나라도 시대도 다른 백여덟 사람이 그 별을 하나씩 안았습니다.' : 'The lights became stars and scattered over the world. One hundred and eight people, from every land and age, each came to bear one.' },
    { scene: 'pro-3', text: ko ? `첫째 별 천괴성은 ${lord}에게 내렸습니다. ${subject(lord)} 나머지 별을 찾아 길을 나섭니다.` : `The first of the stars came to ${lord}, who now sets out to find the rest.` },
  ]
}

/** 길에서 만난 일 — 달마다 글이 바뀐다 */
const MEET_TEXT: Record<string, Pair[]> = {
  bandits: [
    ['횃불을 든 무리가 고갯길을 막아섰습니다. 두목이 칼을 어깨에 걸치고 통행세를 부릅니다.', 'A band with torches blocks the pass. Their leader, sword on shoulder, names a toll.'],
    ['숲에서 휘파람 소리가 나더니 앞뒤로 사람이 나타났습니다. 짐을 내려놓으라고 소리칩니다.', 'A whistle sounds in the woods, and men appear ahead and behind, shouting for your packs.'],
    ['다리 건너편에 도적들이 불을 피우고 앉아 있습니다. 건너려면 저들을 지나야 합니다.', 'Bandits sit around a fire across the bridge. The only way over is past them.'],
  ],
  merchant: [
    ['비단을 가득 실은 상단이 멈춰 서 있습니다. 앞길에 도적이 나온다는 말에 떠나지 못하고 있답니다.', 'A caravan laden with silk stands idle. Word of bandits ahead has kept it from leaving.'],
    ['늙은 상인이 소매를 붙잡습니다. 다음 고을까지만 함께 가 주면 값을 치르겠다고 합니다.', 'An old merchant catches your sleeve and offers to pay if you walk with them to the next town.'],
    ['호위 무사들이 간밤에 달아났다고 합니다. 상인은 당신의 칼을 보고 반색합니다.', 'The caravan’s guards fled in the night. The merchant brightens at the sight of your sword.'],
  ],
  village: [
    ['마을 우물이 무너져 사람들이 먼 개울까지 물을 길으러 다닙니다. 젊은이는 모두 싸움터로 나갔습니다.', 'The village well has collapsed, and people haul water from a distant stream. The young have all gone to war.'],
    ['큰물이 지나간 마을입니다. 노인과 아이들이 진흙 속에서 살림을 건지고 있습니다.', 'A flood has passed through. The old and the young are digging their belongings out of the mud.'],
    ['추수할 때가 지났는데 들에 곡식이 그대로 서 있습니다. 일손이 없다고 합니다.', 'Harvest time is past, yet the grain still stands. There is no one left to cut it.'],
  ],
  shrine: [
    ['산길 끝에 작은 사당이 있습니다. 향이 아직 타고 있는데 사람은 보이지 않습니다.', 'A small shrine stands at the end of the path. Incense still burns, but no one is there.'],
    ['비를 피해 들어간 사당에서 늙은 지기가 차를 내옵니다. 점괘를 볼 줄 안다고 합니다.', 'Sheltering from rain in a shrine, you are served tea by its old keeper, who says they can read fortunes.'],
    ['돌계단에 이끼가 두껍습니다. 처마 끝 풍경이 바람도 없이 한 번 울립니다.', 'Moss lies thick on the stone steps. A wind bell rings once, though the air is still.'],
  ],
  quiet: [
    ['주막마다 들렀지만 이렇다 할 소식이 없습니다. 달이 차고 기울었습니다.', 'You stopped at every inn and heard nothing of note. The moon waxed and waned.'],
    ['고을 하나를 다 돌았습니다. 낯선 얼굴은 많았으나 마음이 닿는 이는 없었습니다.', 'You walked the whole district. There were many strangers, but none you were drawn to.'],
    ['먼 길에 지친 말을 쉬게 했습니다. 다음 달에는 다른 길로 가 볼 만합니다.', 'You rested the weary horses. Next month may be the time for another road.'],
  ],
}
export function meetLine(locale: Locale, kind: string, turn: number): string | null {
  const lines = MEET_TEXT[kind]
  return lines ? lines[turn % lines.length][locale === 'en' ? 1 : 0] : null
}
