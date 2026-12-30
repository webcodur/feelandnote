import { particleFor } from '@/lib/korean-particle'
import { TERRITORY_BY_ID } from '@/lib/game/suikoden/map'
import type { Locale } from '@/types/locale'
import { episodeTitle } from './story'
import type { BattleState, LogEntry } from '@/lib/game/suikoden/types'
export type { Locale }
export type NameLookup = { hero: (id: string) => string; territory: (id: string) => string; faction: (id: string) => string }
export const resolveLocale = (locale: string): Locale => locale.startsWith('en') ? 'en' : 'ko'
export const num = (locale: Locale, value: number | string): string => typeof value === 'string' ? value : new Intl.NumberFormat(locale).format(Math.round(value))

const KIND = { '이/가': 'subject', '을/를': 'object', '과/와': 'with', '으로/로': 'direction' } as const
/** 낱말에 맞는 조사를 붙인다. 숫자는 끝자리를 읽는 소리로 받침을 가른다 */
function J(word: string | number, kind: keyof typeof KIND): string {
  const text = String(word)
  const last = text.at(-1) ?? ''
  const spoken = /\d/.test(last) ? '영일이삼사오육칠팔구'[Number(last)] : text
  return `${text}${particleFor(spoken, KIND[kind])}`
}

export function getText(locale: Locale) {
  const t = (ko: string, en: string) => locale === 'en' ? en : ko
  const n = (value: number | string) => num(locale, value)
  /** 남은 세월 — 두 해가 넘으면 햇수로 */
  const span = (months: number) => months >= 24 ? t(`${Math.floor(months / 12)}년`, `${Math.floor(months / 12)} years`) : t(`${months}개월`, `${months} ${Number(months) === 1 ? 'month' : 'months'}`)
  const classes = { general: t('무장', 'General'), saint: t('성인', 'Healer'), strategist: t('책사', 'Strategist'), official: t('관리', 'Administrator'), artist: t('예인', 'Artist'), artisan: t('장인', 'Artisan'), ranger: t('협객', 'Ranger') }
  const buildings = { farmland: t('농장', 'Farmland'), market: t('시장', 'Market'), barracks: t('병영', 'Barracks'), academy: t('학당', 'Academy'), temple: t('사원', 'Temple'), theater: t('극장', 'Theater'), fortress: t('성채', 'Fortress'), tavern: t('주막', 'Tavern'), shipyard: t('조선소', 'Shipyard') }
  const tasks = { farm: t('농업', 'Farming'), commerce: t('상업', 'Commerce'), walls: t('수축', 'Fortify'), relief: t('구휼', 'Relief'), conscript: t('징병', 'Conscript'), train: t('훈련', 'Training'), subdue: t('토벌', 'Suppression'), search: t('탐색', 'Search'), recruit: t('등용', 'Recruitment'), move: t('이동', 'Travel'), build: t('건설', 'Build'), battle: t('출진', 'Battle'), diplomacy: t('외교', 'Diplomacy') }
  const errors: Record<string, string> = {
    default: t('명령을 실행하지 못했습니다. 현재 상태를 확인해 주세요.', 'The command could not be completed. Check the current situation.'),
    no_faction: t('거병한 뒤에 명령할 수 있습니다.', 'Raise your banner before issuing orders.'),
    not_enough_gold: t('금이 부족합니다.', 'Not enough gold.'), not_enough_food: t('군량이 부족합니다.', 'Not enough provisions.'),
    fame_low: t('명성이 부족합니다.', 'Your fame is too low.'), not_adjacent: t('이웃한 영토를 골라 주세요.', 'Choose a neighboring territory.'),
    target_cooldown: t('이 인물은 당분간 다시 설득할 수 없습니다.', 'This person needs time before another approach.'),
    star_locked: t('지금은 만날 수 없는 처지입니다.', 'This person cannot be reached right now.'), seek_done: t('이번 달에는 이미 사람을 보냈습니다.', 'You have already sent an envoy this month.'),
    already_acted: t('이번 달 명령을 이미 마쳤습니다.', 'This officer has already acted this month.'),
    order_max: t('민심이 이미 가득합니다.', 'Public order is already at its peak.'), training_max: t('훈련이 이미 가득합니다.', 'Training is already complete.'), troops_full: t('거느릴 수 있는 병력이 가득 찼습니다.', 'This officer cannot lead more troops.'),
    no_troops: t('거느린 병력이 없습니다.', 'This officer has no troops.'), population_low: t('인구가 적어 징병할 수 없습니다.', 'The population is too low to conscript.'), loyalty_max: t('충성이 이미 가득합니다.', 'Loyalty is already full.'), cannot_build: t('더 지을 자리가 없습니다.', 'There is no room for another building.'),
    dev_max: t('이미 개발 한도에 도달했습니다.', 'Development has reached its limit.'),
    no_units: t('출진할 수 있는 부대가 없습니다.', 'No troops are ready to deploy.'),
    need_shipyard: t('해로로 출진하려면 조선소가 필요합니다.', 'A shipyard is required for a naval sortie.'),
  }
  return {
    appName: t('천도', 'Cheondo'), appEn: 'Winds of Liangshan', tagline: t('인연을 모아 천하를 이끌다', 'Gather companions. Shape the realm.'),
    exit: t('나가기', 'Exit'), back: t('뒤로', 'Back'), cancel: t('취소', 'Cancel'), close: t('닫기', 'Close'), ok: t('확인', 'Confirm'),
    menu: t('메뉴', 'Menu'), music: t('배경 음악', 'Music'), sound: t('효과음', 'Sound effects'), clear: t('지우기', 'Clear'), zoomIn: t('확대', 'Zoom in'), zoomOut: t('축소', 'Zoom out'), recenter: t('제자리로', 'Recenter'), resume: t('계속하기', 'Resume'), toTitle: t('제목 화면', 'Title screen'), loading: t('인물 명부를 불러오는 중', 'Loading the roster'), retry: t('다시 시도', 'Retry'),
    loadFailed: t('인물 명부를 불러오지 못했습니다. 연결을 확인한 뒤 다시 시도해 주세요.', 'The roster could not be loaded. Check your connection and try again.'),
    saved: t('자동 저장', 'Autosaved'), saveWarn: t('저장하지 못했습니다. 창을 닫으면 진행이 사라질 수 있습니다.', 'Saving failed. Progress may be lost when you close this window.'),
    neutral: t('주인 없는 땅', 'Independent'), unaffiliated: t('재야', 'Unaffiliated'), ours: t('아군', 'Ours'), faction: (name: string) => t(`${name}군`, `${name}'s faction`),
    story: { next: t('다음', 'Next'), skip: t('건너뛰기', 'Skip'), odds: (p: number) => t(`${Math.round(p * 100)}% 확률:`, `${Math.round(p * 100)}% chance:`), otherwise: t('아니면:', 'Otherwise:'), short: t('금이나 군량이 모자랍니다', 'Not enough gold or provisions'), nothing: t('바뀌는 것 없음', 'Nothing changes') },
    rosterCount: (count: number | string) => t(`${n(count)}명의 인물이 기다립니다`, `${n(count)} ${Number(count) === 1 ? 'person' : 'people'} await`),
    date: (year: number, month: number) => t(`${year}년 ${month}월`, `${year} / ${month}`),
    seasons: { spring: t('봄', 'Spring'), summer: t('여름', 'Summer'), autumn: t('가을', 'Autumn'), winter: t('겨울', 'Winter') },
    difficulty: { easy: t('쉬움', 'Easy'), normal: t('보통', 'Normal'), hard: t('어려움', 'Hard') },
    eras: { early: t('근세', 'Early modern'), contemporary: t('현대', 'Contemporary'), ancient: t('고대', 'Ancient'), medieval: t('중세', 'Medieval'), modern: t('근현대', 'Modern'), unknown: t('미상', 'Unknown') },
    abilities: { command: t('통솔', 'Command'), martial: t('무력', 'Might'), intellect: t('지력', 'Intellect'), charm: t('매력', 'Charm') },
    abilityShort: { command: t('통', 'Cmd'), martial: t('무', 'Mgt'), intellect: t('지', 'Int'), charm: t('매', 'Cha') },
    virtues: { temperance: t('절제', 'Temperance'), diligence: t('근면', 'Diligence'), reflection: t('성찰', 'Reflection'), courage: t('용기', 'Courage'), loyalty: t('충의', 'Loyalty'), benevolence: t('인애', 'Benevolence'), fairness: t('공정', 'Fairness'), humility: t('겸양', 'Humility') },
    dispositions: { pessimism_optimism: [t('비관', 'Pessimism'), t('낙관', 'Optimism')], conservative_progressive: [t('보수', 'Conservative'), t('진보', 'Progressive')], individual_social: [t('개인', 'Individual'), t('공동체', 'Social')], cautious_bold: [t('신중', 'Cautious'), t('대담', 'Bold')] },
    classes, buildings, fameRanks: [t('무명', 'Unknown'), t('입문', 'Emerging'), t('유명', 'Known'), t('명망', 'Renowned'), t('위명', 'Celebrated'), t('영웅', 'Heroic'), t('전설', 'Legendary')],
    classDesc: { general: t('전열에서 돌격하는 지휘관', 'A commander who leads the front line'), saint: t('아군의 병력을 회복하는 치유자', 'A healer who restores allied troops'), strategist: t('지력으로 적의 진형을 흔드는 책사', 'A tactician who disrupts enemy formations'), official: t('방어와 내정에 능한 관리', 'An administrator skilled in defense and development'), artist: t('아군의 사기를 북돋는 예인', 'An artist who inspires allied morale'), artisan: t('공성에 능한 기술자', 'An engineer skilled in siege warfare'), ranger: t('후열에서도 적을 겨누는 협객', 'A ranger who can strike from the rear') },
    title: {
      continue: t('이어하기', 'Continue'), continueSub: (name: string, date: string, lands: number) => `${name} · ${date} · ${t(`영토 ${lands}`, `${lands} ${lands === 1 ? 'territory' : 'territories'}`)}`,
      newGame: t('새로운 천하', 'New realm'), newGameSub: t('주군을 고르고 강호로 떠납니다', 'Choose a lord and begin your journey'),
      codex: t('성도', 'Constellation'), codexSub: t('만나고 함께한 인물들의 기록', 'The people you have met and recruited'),
      howTo: t('길잡이', 'How to play'), howToSub: t('방랑에서 천하 통일까지', 'From wandering to unification'), exitSub: t('쉼터로 돌아갑니다', 'Return to the rest area'),
      overwrite: t('새 판을 시작하면 이전 자동 저장을 덮어씁니다. 새로 시작할까요?', 'Starting a new game will replace the previous autosave. Start anew?'), overwriteYes: t('새로 시작', 'Start anew'),
    },
    select: {
      title: t('주군을 고르세요', 'Choose your lord'), subtitle: (count: string) => t(`${count}명의 인물 중, 누구와 천하를 시작할까요?`, `Who among ${count} ${Number(count) === 1 ? 'person' : 'people'} will lead your journey?`),
      all: t('전체', 'All'), cls: t('병과', 'Class'), grade: t('등급', 'Grade'), era: t('시대', 'Era'), region: t('지역', 'Region'),
      search: t('이름으로 찾기', 'Search by name'), filter: t('거르기', 'Filter'), reset: t('조건 지우기', 'Clear filters'), see: (count: number | string) => t(`${n(count)}명 보기`, `Show ${n(count)}`), reality: t('실존', 'Origin'), featured: t('주목할 인물', 'Featured people'), random: t('무작위 선택', 'Random'), picked: t('선택한 주군', 'Selected lord'),
      difficulty: t('난이도', 'Difficulty'), start: t('강호로 떠나기', 'Begin your journey'), empty: t('조건에 맞는 인물이 없습니다.', 'No people match these filters.'),
      count: (count: number | string) => t(`${n(count)}명`, `${n(count)} ${Number(count) === 1 ? 'person' : 'people'}`), home: t('고향', 'Home'), natives: (count: number) => t(`고향 인물 ${n(count)}명`, `${n(count)} local people`),
      derived: t('직군과 지명도를 바탕으로 산출한 게임 능력치입니다.', 'These game stats are derived from profession and renown.'),
      real: t('실존', 'Historical'), fiction: t('허구', 'Fictional'), sort: t('정렬', 'Sort'), sortGrade: t('능력순', 'Ability'), sortName: t('이름순', 'Name'), sortRenown: t('지명도순', 'Renown'),
      startFame: t('시작 명성', 'Starting fame'), diffDesc: (factions: number, years: number, comebacks: number) => t(`경쟁 세력 ${factions}개 · 제한 ${years}년 · 재기 ${Number.isFinite(comebacks) ? `${comebacks}번` : '무제한'}`, `${factions} rival factions · ${years}-year limit · ${Number.isFinite(comebacks) ? comebacks : 'unlimited'} comeback${comebacks === 1 ? '' : 's'}`),
    },
    hud: {
      gold: t('금', 'Gold'), food: t('군량', 'Provisions'), fame: t('명성', 'Fame'), lands: t('영토', 'Territories'), officers: t('인재', 'Officers'), wander: t('방랑 중', 'Wandering'),
      roster: t('인재 명부', 'Roster'), diplomacy: t('외교', 'Diplomacy'), chronicle: t('연대기', 'Chronicle'), endTurn: t('다음 달', 'Next month'),
      idle: (count: number) => t(`명령 대기 ${n(count)}명`, `${n(count)} ${count === 1 ? 'officer' : 'officers'} ready`), pending: (count: number) => t(`미결 사건 ${count}건`, `${count} ${Number(count) === 1 ? 'event' : 'events'} pending`),
      resolveFirst: t('사건을 먼저 처리하세요', 'Resolve pending events first'), toMonth: (month: number) => t(`${month}월로`, `To month ${month}`),
      limit: (months: number) => t(`${span(months)} 남음`, `${span(months)} left`), foodLeft: (months: number) => t(`군량 약 ${months}개월분`, `About ${months} ${Number(months) === 1 ? 'month' : 'months'} of provisions`), foodLeftShort: (months: number) => `${months}${t('개월', ' mo')}`,
      foodWarn: t('군량과 금이 바닥나면 병사가 흩어집니다.', 'Troops will desert when provisions and gold run out.'),
      foodBuying: (gold: number | string) => t(`부족한 군량을 매달 금 ${n(gold)}으로 구매`, `Buying provisions for ${n(gold)} gold each month`), foodBuyingShort: (gold: string) => t(`군량 -${gold}금/월`, `Food -${gold} gold/mo`), foodBuyingWarn: t('군량 부족분은 금으로 사들이고 있습니다.', 'Gold is being used to cover the food shortage.'),
    },
    territory: {
      population: t('인구', 'People'), farm: t('농업', 'Farming'), commerce: t('상업', 'Commerce'), walls: t('성벽', 'Walls'), order: t('민심', 'Public order'),
      governor: t('태수', 'Governor'), governorHint: t('이 영토의 인재 중 태수를 임명합니다.', 'Appoint a governor from officers stationed here.'),
      capital: t('도읍', 'Capital'), buildings: t('시설', 'Buildings'), emptySlot: t('빈 터', 'Empty slot'), months: (months: number) => t(`${months}개월`, `${months} ${Number(months) === 1 ? 'month' : 'months'}`), defending: t('지키는 부대', 'Defenders'),
      delegate: t('위임', 'Delegate'), delegateOn: t('내정 위임 중', 'Development delegated'), delegateOff: t('직접 지휘', 'Direct control'), income: t('월 수입', 'Monthly income'),
      officers: t('주둔 인재', 'Stationed officers'), noOfficers: t('주둔한 인재가 없습니다.', 'No officers are stationed here.'),
      talent: t('재야 인재', 'Local talent'), known: (found: number, all: number) => t(`발견 ${found}/${all}명`, `Discovered ${found}/${all}`), noTalent: t('새로 만날 인재가 없습니다.', 'No new people remain to meet.'), unknownTalent: t('탐색으로 인재를 찾아보세요.', 'Search for undiscovered people.'),
      nativeCount: (count: number) => t(`이 땅의 인물 ${n(count)}명`, `${n(count)} natives`), militia: t('향병', 'Militia'), defense: t('방어', 'Defense'), threat: t('위협', 'Threat'), seaOnly: t('바다 건너로만 나아갈 수 있습니다. 조선소를 지으면 길이 열립니다.', 'Only the sea lies ahead. Build a shipyard to open the way.'), unguarded: t('방어 인재 없음', 'Unguarded'),
    },
    buildingDesc: {
      farmland: t('농업 생산을 늘립니다.', 'Increases food production.'), market: t('금 수입을 늘리고 군량 구매 비용을 줄입니다.', 'Increases gold income and reduces food purchase costs.'),
      barracks: t('병력 상한과 징병 효율을 높이고 병력을 보충합니다.', 'Increases troop capacity and conscription efficiency, and replenishes troops.'),
      academy: t('주둔 인재의 훈련도를 높입니다.', 'Improves stationed officers’ training.'), temple: t('부상을 치료하고 민심을 높입니다.', 'Heals wounds and improves public order.'),
      theater: t('명성과 민심을 높입니다.', 'Improves fame and public order.'), fortress: t('성벽을 보강합니다.', 'Reinforces the walls.'), tavern: t('인재 탐색과 방문에 도움이 됩니다.', 'Helps discover and attract people.'), shipyard: t('해로로 출진할 수 있습니다.', 'Allows sorties along sea routes.'),
    },
    commands: {
      ...tasks, reward: t('포상', 'Reward'), sortie: t('출진', 'Sortie'), governor: t('태수 임명', 'Appoint governor'), none: t('이번 달에 움직일 인재가 없습니다.', 'No officers are free this month.'), noKnown: t('먼저 탐색으로 인재를 찾아야 합니다.', 'Search for people first.'), noReward: t('포상할 인재가 없습니다.', 'There is no one to reward.'), all: (count: number) => t(`${count}명 모두 맡기기`, `Assign all ${count}`), allDone: (label: string, count: number) => t(`${label} · ${count}명에게 맡겼습니다.`, `${label} · assigned ${count}`), allFound: (count: number) => t(`인재 ${count}명을 발견했습니다.`, `Discovered ${count} ${Number(count) === 1 ? 'person' : 'people'}.`),
      pickOfficer: t('명령할 인재', 'Acting officer'), pickDest: t('목적지', 'Destination'), cost: (gold: number, food: number) => [gold ? `${t('금', 'Gold')} ${gold}` : '', food ? `${t('군량', 'Food')} ${food}` : ''].filter(Boolean).join(' · '), expect: (gain: number) => t(`예상 +${gain}`, `Expected +${gain}`), chance: (p: number) => t(`성공 ${Math.round(p * 100)}%`, `${Math.round(p * 100)}% chance`),
      groups: { develop: t('내정', 'Development'), military: t('군사', 'Military'), people: t('인재', 'Personnel') },
      desc: { reward: t('금을 내려 충성을 높입니다.', 'Spend gold to improve loyalty.'), farm: t('농업을 개발합니다.', 'Develop farming.'), commerce: t('상업을 개발합니다.', 'Develop commerce.'), walls: t('성벽을 수축합니다.', 'Fortify the walls.'), relief: t('군량을 나누어 민심을 높입니다.', 'Distribute provisions to improve public order.'), conscript: t('주민을 병사로 모집합니다.', 'Recruit local residents into the army.'), train: t('부대를 훈련합니다.', 'Train this officer’s troops.'), subdue: t('영토의 위협을 토벌합니다.', 'Suppress a local threat.'), search: t('이 땅의 인재를 찾습니다.', 'Search for local talent.'), recruit: t('발견한 인재를 설득합니다.', 'Persuade a discovered person to join.'), move: t('인재를 이웃 영토로 옮깁니다.', 'Move an officer to a neighboring territory.'), build: t('새 시설을 건설합니다.', 'Construct a new building.'), sortie: t('이웃 영토로 군을 보냅니다.', 'Send an army into a neighboring territory.') },
    },
    officer: { troops: t('병력', 'Troops'), training: t('훈련', 'Training'), loyalty: t('충성', 'Loyalty'), wound: t('부상', 'Wounds'), level: t('단계', 'Level'), ready: t('대기', 'Ready'), tasks, status: { free: t('재야', 'Independent'), lord: t('군주', 'Lord'), officer: t('소속 인재', 'Officer'), companion: t('동료', 'Companion'), prisoner: t('포로', 'Prisoner') } },
    roster: {
      title: t('인재 명부', 'Roster'), prisoners: t('포로', 'Prisoners'), empty: t('표시할 인재가 없습니다.', 'No people to display.'), sortBy: t('정렬 기준', 'Sort by'), starsView: t('성도 보기', 'Constellation view'), listView: t('목록 보기', 'List view'),
      filled: (count: number) => t(`108성 중 ${count}성`, `${count} of 108 stars`),
      col: { name: t('이름', 'Name'), cls: t('병과', 'Class'), grade: t('등급', 'Grade'), loc: t('위치', 'Location'), loyalty: t('충성', 'Loyalty'), star: t('성호', 'Star'), task: t('명령', 'Task'), troops: t('병력', 'Troops') },
    },
    stars: {
      title: t('108성', 'The 108 stars'), open: t('성도 열기', 'Open the star chart'), heavenly: t('하늘의 서른여섯 별', 'The 36 Heavenly Spirits'), earthly: t('땅의 일흔두 별', 'The 72 Earthly Fiends'), unknown: t('미지의 별', 'Unknown star'),
      next: (need: number, income: number, morale: number) => t(`${need}성이 모이면 수입 +${income}% · 사기 +${morale}`, `At ${need} stars: income +${income}%, morale +${morale}`),
      guide: t('별을 고르면 머무는 땅이 보입니다. 한 달에 한 번, 사람을 보내 청할 수 있습니다.', 'Select a star to see where it dwells. Once a month you may send an envoy to invite one.'), guideWander: t('별을 고르면 머무는 땅이 보입니다. 그 땅에서 인연을 찾으면 만나기 쉽습니다.', 'Select a star to see where it dwells. Seek encounters there to meet it.'),
      with: t('우리와 함께합니다.', 'Stands with you.'), at: (place: string) => t(`${place}에 머물고 있습니다.`, `Dwells in ${place}.`), serving: (faction: string, place: string) => t(`${faction}에 몸담고 ${place}에 있습니다.`, `Serves ${faction} in ${place}.`), captive: (place: string) => t(`${place}에 사로잡혀 있습니다.`, `Held captive in ${place}.`),
      locate: t('지도에서 보기', 'Show on map'), seek: (gold: string, p: number) => t(`사람을 보낸다 · 금 ${gold} · ${p}%`, `Send envoy · ${gold} gold · ${p}%`), envoy: (name: string) => t(`사절 ${name}`, `Envoy: ${name}`), noEnvoy: t('이번 달에 움직일 사람이 없습니다.', 'No one is free to go this month.'), wait: (months: number) => t(`${months}개월 뒤에 다시 청할 수 있습니다.`, `You may ask again in ${months} ${Number(months) === 1 ? 'month' : 'months'}.`),
    },
    goal: {
      stars: (now: number, need: number) => t(`별 ${now}/${need}`, `Stars ${now}/${need}`), mandate: (fame: number, need: number) => t(`천명까지 명성 ${fame}/${need}`, `Mandate: fame ${fame}/${need}`), mandateHint: t('명성이 차거나 108성이 모두 모이면 천명이 내려 마지막 결전이 열립니다.', 'When your fame is high enough, or all 108 stars gather, the mandate opens the final battle.'),
      rival: (faction: string, place: string) => t(`결전 · ${faction}의 ${place}`, `Final battle · ${faction}, ${place}`), left: (months: number) => span(months),
    },
    sheet: { bond: t('인연', 'Bonds'), bondNote: t('같은 나라, 같은 시절 사람과 함께 싸우면 공격이 10% 세집니다.', 'Fighting beside someone of the same nation and era adds 10% to attacks.'), profile: t('인물 소개', 'Profile'), home: t('고향', 'Home'), location: t('현재 위치', 'Location'), faction: t('소속', 'Faction'), reality: { real: t('실존', 'Historical'), fiction: t('허구', 'Fictional'), both: t('실존·전승', 'Historical and legendary') }, alive: t('생존', 'Living'), maxTroops: t('병력 상한', 'Troop capacity'), salary: t('월 봉록', 'Monthly salary'), skill: t('전투 기술', 'Battle skill'), row: t('기본 배치', 'Formation'), virtues: t('덕목', 'Virtues'), dispositions: t('성향', 'Dispositions'), record: t('기록', 'Record'), voice: t('인사 듣기', 'Hear greeting'), quote: t('한마디', 'Quote') },
    codex: { title: t('성도', 'Constellation'), desc: t('만난 인연은 판이 끝나도 남습니다.', 'The people you meet remain in your records after a game ends.'), filterAll: t('전체', 'All'), filterMet: t('만난 인물', 'Met'), filterJoined: t('함께한 인물', 'Joined'), unknown: t('미지', 'Not yet met'), progress: (met: string, joined: string, total: string) => t(`만남 ${met} · 동행 ${joined} / ${total}`, `Met ${met} · Joined ${joined} / ${total}`), lordTimes: (count: number) => t(`주군으로 ${count}회`, `Lord in ${count} games`) },
    advice: {
      title: t('다음 할 일', 'Next step'), hide: t('접기', 'Collapse'), show: t('다음 할 일 보기', 'Show next step'),
      march: (place: string) => t(`${J(place, '을/를')} 칠 때입니다`, `${place} is ready to be taken`),
      marchWhy: (from: string, count: number, edge: string, stay: number) => t(`${from}에서 부대 ${count}개면 ${edge}합니다. ${stay > 0 ? `${n(stay)}명은 남아 땅을 지킵니다.` : '모두 나서도 지금은 노리는 적이 약합니다.'}`, `${count} ${count === 1 ? 'unit' : 'units'} from ${from}: ${edge.toLowerCase()}. ${stay > 0 ? `${n(stay)} will stay to defend.` : 'Everyone goes, but no strong enemy is near for now.'}`),
      finalWhy: t('패자의 도읍입니다. 이곳을 무너뜨리면 천명을 이룹니다.', 'The overlord’s capital. Take it to fulfil the mandate.'), marchGo: t('출진 채비', 'Prepare to march'),
      seek: (name: string | null, place: string) => t(name ? `별의 주인 ${J(name, '을/를')} 부르세요` : `${place}의 미지의 별을 찾아보세요`, name ? `Call on ${name}, a person of destiny` : `Seek the unknown star in ${place}`),
      seekWhy: (envoy: string, gold: string, p: number) => t(`${J(envoy, '을/를')} 보냅니다. 금 ${gold}, 함께할 확률 ${p}%. 별은 봉록을 받지 않습니다.`, `Send ${envoy}: ${gold} gold, ${p}% chance. Stars draw no salary.`), seekGo: t('사람을 보낸다', 'Send envoy'),
      assign: (count: number) => t(`${n(count)}명이 명령을 기다립니다`, `${n(count)} ${count === 1 ? 'officer awaits' : 'officers await'} orders`),
      assignWhy: t('병력·상업·성벽 가운데 급한 일부터 알아서 나눕니다. 땅을 눌러 직접 시켜도 됩니다.', 'Hand out the most urgent work: troops, commerce, walls. Or tap a territory to give orders yourself.'),
      sailWhy: t('걸어 나갈 길이 없는 땅입니다. 조선소부터 지어 바닷길을 엽니다.', 'No land route leads out. A shipyard comes first, to open the sea.'),
      assignGo: t('모두 맡긴다', 'Assign all'), assigned: (count: number) => t(`${n(count)}명에게 일을 맡겼습니다.`, `Gave orders to ${n(count)} ${count === 1 ? 'officer' : 'officers'}.`),
      next: t('이달 할 일을 마쳤습니다', 'This month’s work is done'), nextWhy: t('달을 넘기면 수입이 들어오고 천하가 움직입니다.', 'End the month to collect income and see the realm move.'),
    },
    report: { title: (date: string) => t(`${date} 소식`, `${date} report`), quiet: t('큰 변화 없이 한 달이 흘렀습니다.', 'The month passed without major events.'), more: (count: number) => t(`외 ${count}건`, `${count} more`) },
    result: { unified: t('천하 통일', 'The realm united'), unifiedDesc: t('모든 땅에 하나의 깃발이 섰습니다.', 'One banner now flies over every territory.'), fallen: t('세력 패망', 'Your faction has fallen'), fallenDesc: t('마지막 땅을 잃었고, 다시 일어설 기회도 남지 않았습니다.', 'Your last land is lost, and no chance to rise again remains.'), mandate: t('천명을 이루다', 'The mandate fulfilled'), mandateDesc: t('패자의 도읍이 무너졌습니다. 108성의 이름이 천하에 남습니다.', 'The overlord’s capital has fallen. The names of the 108 stars will endure.'), timeout: t('시대의 끝', 'An era ends'), timeoutDesc: t('주어진 세월 안에 천명을 이루지 못했습니다.', 'The mandate was not fulfilled in time.'), again: t('다시 시작', 'Play again'), months: (count: number) => t(`${count}개월`, `${count} ${Number(count) === 1 ? 'month' : 'months'}`), stats: { lands: t('최대 영토', 'Most territories'), lost: t('패배', 'Battles lost'), recruited: t('등용', 'Recruited'), stars: t('108성', 'Stars'), turns: t('경과', 'Time elapsed'), won: t('승리', 'Battles won') } },
    howTo: { title: t('천도 길잡이', 'How to play'), steps: [
      { title: t('주군을 고르세요', 'Choose a lord'), body: t('인물의 고향에서 방랑을 시작합니다. 능력과 병과, 고향의 인재를 살펴보세요.', 'Begin wandering in your lord’s homeland. Consider their abilities, class and local talent.') },
      { title: t('108성을 찾으세요', 'Seek the 108 stars'), body: t('운명을 함께할 108명이 천하에 흩어져 있습니다. 지도의 ★은 별이 머무는 땅입니다. 찾아가 동료로 맞이하세요.', 'One hundred and eight people of destiny are scattered across the realm. A ★ on the map marks where they dwell. Go and win them over.') },
      { title: t('깃발을 세우세요', 'Raise your banner'), body: t('빈 땅에서 거병하면 영토를 경영합니다. 농업과 상업을 키우고, 성도에서 한 달에 한 번 별에게 사람을 보내세요.', 'Raise your banner in open land to govern it. Develop farming and commerce, and once a month send an envoy to a star from the star chart.') },
      { title: t('천명을 이루세요', 'Fulfill the mandate'), body: t('명성을 충분히 쌓거나 108성을 모두 모으면 천명이 내립니다. 앞을 막는 패자의 도읍을 무너뜨리면 승리합니다. 온 천하를 통일해도 승리합니다.', 'Earn enough fame or gather all 108 stars to receive the mandate. Take the capital of the overlord who bars your way to win. Uniting the realm also wins.') },
      { title: t('무너져도 다시 일어서세요', 'Fall and rise again'), body: t('마지막 땅을 잃으면 가까운 동료와 다시 방랑합니다. 쉬움은 몇 번이든, 보통은 두 번, 어려움은 한 번 일어설 수 있습니다.', 'Lose your last land and you wander again with your closest companions: without limit on Easy, twice on Normal, once on Hard.') },
    ] },
    threats: { bandits: t('도적', 'Bandits'), plague: t('역병', 'Plague'), flood: t('홍수', 'Flood') },
    battle: {
      attack: t('공격', 'Attack'), guard: t('방어', 'Guard'), duel: t('일기토', 'Duel'), outOfReach: t('앞줄이 막고 있어 닿지 않습니다.', 'The front line blocks the way.'), wait: (name: string) => t(`${name}의 차례`, `${name}’s turn`), retreat: t('후퇴', 'Retreat'), retreatConfirm: t('이 전투에서 후퇴할까요?', 'Retreat from this battle?'),
      auto: t('자동 전투', 'Auto battle'), autoShort: t('자동', 'Auto'), speed: t('속도', 'Speed'), begin: t('전투 시작', 'Begin battle'), continue: t('계속', 'Continue'), victory: t('승리', 'Victory'), defeat: t('패배', 'Defeat'),
      ours: t('아군', 'Ours'), enemy: t('적군', 'Enemy'), militia: t('향병', 'Militia'), front: t('전열', 'Front'), back: t('후열', 'Rear'), morale: t('사기', 'Morale'), round: (current: number, max: number) => t(`${current}/${max}회전`, `Round ${current}/${max}`),
      turnOrder: t('행동 순서', 'Turn order'), enemyTurn: t('적군 행동 중', 'Enemy turn'), firstMove: (name: string) => t(`${name} 선공`, `${name} acts first`),
      pickTarget: t('공격할 대상을 고르세요', 'Choose a target'), tapTarget: t('겨눈 적을 누르면 칩니다', 'Tap the marked foe'), tapAlly: t('겨눈 아군을 누르면 돕습니다', 'Tap the marked ally'), pickAlly: t('도울 아군을 고르세요', 'Choose an ally'), cooldown: (turns: number) => t(`${turns}회 뒤 사용`, `Wait ${turns}`),
      threat: (count: number, damage: string) => t(`적 ${count}부대가 이 부대를 노립니다. 예상 피해 ${damage}`, `${count} ${Number(count) === 1 ? 'foe aims' : 'foes aim'} at this unit for about ${damage}`),
      placement: t('부대 배치', 'Formation'), placementHint: t('두 부대를 차례로 누르면 자리를 바꿉니다.', 'Select two units to swap their positions.'), waveHint: t('적이 잃은 병력은 이달 안에 돌아오지 않습니다. 남은 부대로 바로 이어 치면 유리합니다.', 'The enemy will not recover its losses this month. Strike again with fresh troops.'),
      conquered: (place: string) => t(`${J(place, '을/를')} 점령했습니다`, `${place}: captured`), held: (place: string) => t(`${J(place, '을/를')} 지켜냈습니다`, `${place}: defended`), lost: (place: string) => t(`${J(place, '을/를')} 잃었습니다`, `${place}: lost`), failed: (place: string) => t(`${place} 공격에 실패했습니다`, `${place}: attack repelled`), lossesOurs: t('아군 손실', 'Our losses'), kill: t('패주', 'Rout'), ace: t('으뜸 공', 'Top honors'), aceDealt: (n: string) => t(`적 ${n}명을 무너뜨렸습니다.`, `Broke ${n} enemy troops.`),
      forecast: { damage: t('예상 피해', 'Damage'), heal: t('회복', 'Heals'), crit: t('회심', 'Critical'), back: t('되받는 피해', 'Taken back'), row: (count: number) => t(`한 줄 ${count}부대`, `Row of ${count}`), factors: { bond: t('인연', 'Bond'), morale: t('사기', 'Morale'), wound: t('부상', 'Wound'), rear: t('후열', 'Rear'), inspired: t('고무', 'Inspired'), weakened: t('약화', 'Weakened'), guard: t('적 방어', 'Guarded'), fortify: t('적 결계', 'Fortified'), walls: t('성벽', 'Walls') } }, lossesEnemy: t('적군 손실', 'Enemy losses'),
      skills: { charge: t('돌격', 'Charge'), fire: t('화공', 'Fire attack'), confuse: t('혼란', 'Confuse'), heal: t('치유', 'Heal'), fortify: t('결계', 'Fortify'), inspire: t('고무', 'Inspire'), volley: t('일제 사격', 'Volley'), siege: t('공성', 'Siege'), snipe: t('저격', 'Snipe') },
      skillDesc: { charge: t('더 세게 치지만 우리 병력도 조금 잃습니다.', 'A heavier blow that costs some of your troops.'), fire: t('지력으로 적 한 줄을 모두 불태웁니다.', 'Burns a whole enemy row, using intellect.'), confuse: t('걸리면 적이 다음 차례를 쉽니다.', 'If it lands, the enemy loses its next turn.'), heal: t('아군 한 부대의 병력을 되살립니다.', 'Restores one ally’s troops.'), fortify: t('아군 모두가 받는 피해를 줄입니다.', 'All allies take less damage.'), inspire: t('사기를 올리고 아군의 다음 공격을 강하게 합니다.', 'Raises morale and strengthens your next strikes.'), volley: t('적의 한 열을 공격합니다.', 'Attack an enemy row.'), siege: t('성벽을 무시하고 치며 성벽도 허뭅니다.', 'Ignores walls and wears them down.'), snipe: t('후열까지 노리고, 가끔 혼란에 빠뜨립니다.', 'Reaches the rear and may confuse.') },
      statuses: { guard: t('방어', 'Guarding'), fortify: t('결계', 'Fortified'), confused: t('혼란', 'Confused'), inspired: t('고무', 'Inspired'), weakened: t('약화', 'Weakened') },
    },
    duel: {
      title: t('일기토', 'Duel'), moves: { attack: t('공격', 'Attack'), guard: t('방어', 'Guard'), desperate: t('필살', 'Desperate strike') },
      accept: t('승부한다', 'Accept'), refuse: t('거절한다', 'Refuse'), draw: t('무승부', 'Draw'), round: (round: number) => t(`${round}합`, `Round ${round}`),
      challenge: (a: string, b: string) => t(`${J(a, '과/와')} ${b}의 승부`, `${a} faces ${b}`), incoming: (name: string) => t(`${J(name, '이/가')} 일기토를 청합니다.`, `${name} challenges you to a duel.`), win: (name: string) => t(`${name} 승리`, `${name} wins`),
      read: t('상대의 말을 읽으세요. 허세일 수도 있습니다.', 'Read your opponent’s words. They may be bluffing.'), rule: t('공격은 필살을 끊고, 방어는 공격을 막고, 필살은 방어를 부숩니다.', 'Attack interrupts desperate strikes; guard counters attack; desperate strikes break guard.'),
      hints: { attack: [t('빈틈을 놓치지 않겠다.', 'I will not miss an opening.'), t('정면으로 겨루자.', 'Face me head on.')], guard: [t('먼저 와 보아라.', 'Make your move.'), t('서두르지 않겠다.', 'I will not rush.')], desperate: [t('이번에 끝내겠다!', 'This ends now!'), t('모든 것을 걸겠다.', 'I stake everything on this strike.')] },
    },
    sortie: {
      bond: (name: string) => t(`${name}: 함께 싸우면 공격이 10% 세지는 인연`, `Bonded with ${name}: fighting together adds 10% to attacks`),
      title: t('출진', 'Sortie'), from: t('출발지', 'From'), to: t('목표', 'Target'), start: t('출진한다', 'Deploy'), pick: (selected: number, max: number) => t(`출진 부대 ${selected}/${max}`, `Units ${selected}/${max}`),
      ourPower: t('아군 전력', 'Our strength'), enemyPower: t('예상 적 전력', 'Estimated enemy strength'), advantage: [t('불리', 'Unfavorable'), t('접전', 'Even'), t('유리', 'Favorable'), t('우세', 'Overwhelming')], supply: (amount: number) => t(`군량 ${n(amount)} 필요`, `${n(amount)} provisions required`),
      leavesEmpty: (place: string) => t(`출진하면 ${place}의 수비가 비게 됩니다.`, `This sortie leaves ${place} undefended.`), expedition: t('천하의 결전입니다. 우리 땅 어디에 있든 가장 강한 무장을 골라 데려갈 수 있습니다.', 'This is the final battle. Take your strongest officers from any of your lands.'), noSource: t('출진할 수 있는 이웃 영토가 없습니다.', 'No neighboring territory can launch this sortie.'), siege: t('공성 병기', 'Siege engines'), siegeDesc: (now: number, left: number) => t(`성벽을 ${now}에서 ${J(left, '으로/로')} 낮추고 싸웁니다.`, `Fight with the walls lowered from ${now} to ${left}.`), siegeCost: (gold: number) => t(`금 ${gold}`, `${gold} gold`), needShipyard: (place: string) => t(`${place}에 조선소가 필요합니다.`, `${place} needs a shipyard.`), slowBreak: t('제한 라운드 안에 방어선을 무너뜨리기 어려울 수 있습니다.', 'Your army may not break the defenses before the round limit.'),
      errors,
    },
    diplomacy: {
      title: t('외교', 'Diplomacy'), none: t('외교할 세력이 없습니다.', 'There are no rival factions.'), envoy: t('사절', 'Envoy'), noEnvoy: t('행동 가능한 인재 없음', 'No officer ready'),
      relation: t('우호도', 'Relations'), power: t('전력', 'Strength'), powerVs: (enemy: string, ours: string) => t(`상대 ${enemy} · 아군 ${ours}`, `Theirs ${enemy} · Ours ${ours}`), lands: (count: number) => t(`영토 ${count}`, `${count} ${Number(count) === 1 ? 'land' : 'lands'}`), members: (count: number) => t(`인재 ${count}명`, `${count} ${Number(count) === 1 ? 'officer' : 'officers'}`),
      actions: { gift: t('친선', 'Send gift'), alliance: t('동맹', 'Alliance'), ceasefire: t('정전', 'Ceasefire'), surrender: t('항복 권고', 'Demand surrender'), break: t('조약 파기', 'Break treaty') },
      desc: { gift: t('금을 보내 우호도를 높입니다.', 'Send gold to improve relations.'), alliance: t('일정 기간 서로 공격하지 않는 동맹을 청합니다.', 'Propose an alliance and suspend hostilities.'), ceasefire: t('일정 기간 전투를 멈춥니다.', 'Propose a temporary ceasefire.'), surrender: t('전력과 우호도를 바탕으로 항복을 권합니다.', 'Demand surrender based on strength and relations.'), break: t('현재 조약을 파기합니다. 관계가 악화됩니다.', 'Break the current treaty at the cost of relations.') },
      personality: { conqueror: t('정복형', 'Conqueror'), schemer: t('책략형', 'Schemer'), benevolent: t('인덕형', 'Benevolent'), cautious: t('신중형', 'Cautious'), builder: t('경영형', 'Builder') },
      treaty: { alliance: t('동맹', 'Alliance'), ceasefire: t('정전', 'Ceasefire') }, until: (months: number) => t(`${months}개월 남음`, `${months} ${Number(months) === 1 ? 'month' : 'months'} remaining`),
      send: t('보낸다', 'Send'), breakDo: t('파기한다', 'Break'), odds: (p: number) => t(`성공 ${p}%`, `${p}% chance`), waitMonths: (months: number) => t(`${months}개월 뒤`, `In ${months} ${Number(months) === 1 ? 'month' : 'months'}`), needRelation: (relation: number) => t(`우호도 ${relation} 필요`, `Requires ${relation} relations`), notYet: t('아직 조건이 되지 않습니다.', 'The conditions are not yet met.'),
    },
    events: {
      accept: t('수락', 'Accept'), decline: t('거절', 'Decline'), command: t('직접 지휘', 'Command'), auto: t('자동 전투', 'Auto battle'), autoShort: t('자동', 'Auto'), yield: t('영토를 내준다', 'Yield territory'),
      invadedTitle: t('적의 침공', 'Invasion'), invaded: (faction: string, at: string) => t(`${J(faction, '이/가')} ${J(at, '을/를')} 침공했습니다.`, `${faction} has invaded ${at}.`), invadedCount: (count: number) => t(`적 부대 ${count}`, `${count} enemy units`), noDefenders: (place: string) => t(`${place}에 지킬 부대가 없습니다.`, `${place} has no defending units.`), ours: t('수비군', 'Defenders'),
      outlookLabel: t('예상 형세', 'Outlook'), outlook: [t('유리', 'Favorable'), t('대등', 'Even'), t('불리', 'Unfavorable'), t('매우 불리', 'Overwhelming enemy')],
      visitorTitle: t('인재 방문', 'A visitor'), visitor: (at: string) => t(`${at}에 인재가 찾아왔습니다.`, `A person has arrived in ${at}.`), welcome: t('맞이한다', 'Welcome'),
      discontentTitle: t('흔들리는 마음', 'Discontent'), discontent: (loyalty: number) => t(`충성이 ${loyalty}입니다. 마음을 돌릴 방도를 고르세요.`, `Loyalty is ${loyalty}. Choose how to respond.`), release: t('보내준다', 'Let go'), persuade: t('설득한다', 'Persuade'), reward: t('포상한다', 'Reward'),
      proposalAlliance: t('동맹 제안', 'Alliance proposal'), proposalCeasefire: t('정전 제안', 'Ceasefire proposal'), alliance: (faction: string) => t(`${J(faction, '이/가')} 동맹을 청합니다.`, `${faction} proposes an alliance.`), ceasefire: (faction: string, gold: number) => t(`${J(faction, '이/가')} 금 ${J(gold, '을/를')} 보내며 정전을 청합니다.`, `${faction} offers ${gold} gold for a ceasefire.`), refuseOffer: t('청을 거절한다', 'Decline offer'),
      prisonersTitle: t('포로 처분', 'Prisoners'), prisoners: t('등용을 권하거나 풀어줄 수 있습니다.', 'Attempt recruitment or release the prisoners.'), recruitTry: (p: number) => t(`등용 ${Math.round(p * 100)}%`, `Recruit ${Math.round(p * 100)}%`), free: t('석방', 'Release'), joined: t('합류', 'Joined'), refused: t('거절', 'Refused'), released: t('석방됨', 'Released'), kept: t('억류', 'Held'),
      defectedTitle: t('인재 이탈', 'An officer departs'), defectedMany: (count: number) => t(`인재 ${count}명 이탈`, `${count} ${Number(count) === 1 ? 'officer' : 'officers'} depart`), defected: t('충성이 낮아진 인재가 세력을 떠났습니다.', 'Officers with low loyalty have left the faction.'),
      fellTitle: t('세력 패망', 'A faction falls'), fell: (faction: string) => t(`${faction}의 깃발이 내려갔습니다.`, `${faction} has fallen.`), starsTitle: (count: number) => t(`별 ${count}개가 모이다`, `${count} stars assembled`),
      stars: { 12: t('열두 별이 한자리에 모였습니다. 작은 산채에 사람 소리가 가득합니다.', 'Twelve stars share one hall. Your small stronghold is alive with voices.'), 36: t('서른여섯 별이 모였습니다. 이제 길 가는 이들도 이 깃발의 이름을 압니다.', 'Thirty-six stars have come. Travelers on the road now know your banner.'), 72: t('일흔두 별이 모였습니다. 여러 세력이 이쪽 움직임에 귀를 세웁니다.', 'Seventy-two stars stand together. Every power listens for your next move.'), 108: t('백여덟 별이 모두 모였습니다. 흩어졌던 운명이 하나로 이어졌습니다.', 'All one hundred and eight have gathered. The scattered destinies are one.') } as Record<number, string>,
      starsGain: (income: number, morale: number, fame: number) => t(`수입 +${income}% · 싸움 시작 사기 +${morale} · 명성 +${fame}`, `Income +${income}% · Starting morale +${morale} · Fame +${fame}`),
      mandateTitle: t('천명이 내리다', 'The mandate of heaven'), mandate: (rival: string) => t(`천하가 당신의 이름을 부릅니다. ${J(rival, '이/가')} 패자를 자처하며 앞을 막아섰고, 다른 세력은 칼을 거두고 승부를 지켜봅니다.`, `The realm calls your name. ${rival} claims to be overlord and bars your way, while the others sheathe their swords to watch.`),
      mandateGoal: (place: string, months: number) => t(`${span(months)} 안에 패자의 도읍 ${J(place, '을/를')} 무너뜨리면 승리합니다. 우리 땅 어디서든 곧장 출진할 수 있습니다.`, `Take the overlord’s capital, ${place}, within ${span(months)} to win. You may march there directly from any of your lands.`), mandateOk: t('결전에 나선다', 'March to the final battle'),
    },
    wander: {
      title: t('강호 방랑', 'Wandering'), exileTitle: t('다시 길 위에 서다', 'On the road again'), exile: (lost: string, now: string, count: number) => t(`${J(lost, '이/가')} 무너졌습니다. ${count > 0 ? `끝까지 곁을 지킨 ${count}명과 함께` : '홀로'} ${J(now, '으로/로')} 몸을 피했습니다. 벗을 모아 다시 깃발을 세우세요.`, `${lost} has fallen. ${count > 0 ? `With the ${count} who stayed by your side, you` : 'Alone, you'} escape to ${now}. Gather friends and raise your banner again.`),
      exileLeft: (count: number) => Number.isFinite(count) ? t(count > 0 ? `앞으로 ${count}번 더 일어설 수 있습니다.` : '이번이 마지막 기회입니다.', count > 0 ? `You can rise again ${count} more time${count === 1 ? '' : 's'}.` : 'This is your last chance.') : t('몇 번이든 다시 일어설 수 있습니다.', 'You can rise again as often as you need.'), exileOk: t('다시 나선다', 'Set out again'), here: t('현재 위치', 'Current location'), party: t('동료', 'Companions'), part: t('헤어지기', 'Part ways'), partSure: t('정말 헤어지기', 'Confirm'), partyView: t('일행 살피기', 'View party'), noParty: t('아직 동료가 없습니다. 인연을 찾아보세요.', 'No companions yet. Seek encounters.'), go: (place: string) => t(`${J(place, '으로/로')} 떠나기`, `Travel to ${place}`), leadHere: t('이곳에 있다고 합니다', 'Said to be here'), slot: t('동료 자리', 'Companion slot'), locals: (count: number) => t(`재야 인물 ${count}명`, `${count} independent people`),
      search: t('인연을 찾는다', 'Seek encounters'), searchSub: t('한 달 동안 이 땅을 둘러봅니다.', 'Spend a month exploring this land.'), moveHint: t('이웃 땅을 골라 여행합니다. 한 달이 흐릅니다.', 'Choose a neighboring land to travel. A month will pass.'),
      turns: (count: number) => t(`방랑 ${count}개월`, `${count} ${Number(count) === 1 ? 'month' : 'months'} wandering`), seaFare: (gold: number) => t(`뱃삯 ${gold}`, `Sea fare ${gold}`), occupied: t('다른 세력의 영토', 'Another faction’s territory'),
      raise: t('거병한다', 'Raise your banner'), raiseSub: t('이 땅에서 동료들과 세력을 일으킵니다.', 'Found a faction here.'), raiseConfirm: (place: string) => t(`${place}에서 거병할까요?`, `Raise your banner in ${place}?`), capitalBlocked: t('다른 세력의 도읍에서는 거병할 수 없습니다.', 'You cannot raise an army in another faction’s capital.'), raiseGain: (gold: string, food: string) => t(`금 ${J(gold, '과/와')} 군량 ${J(food, '으로/로')} 시작합니다.`, `You start with ${gold} gold and ${food} provisions.`), raiseFew: t('동료가 셋은 되어야 첫 싸움이 수월합니다. 더 찾아보고 거병해도 늦지 않습니다.', 'Three companions make the first battles easier. You can keep searching before you raise.'), raiseIsland: t('걸어 나갈 길이 없는 땅입니다. 조선소를 지어야 다른 땅으로 나아갑니다.', 'No land route leads out of here. You will need a shipyard to expand.'), uprisingConfirm: (place: string, faction: string) => t(`${faction}의 ${J(place, '을/를')} 차지하고 거병할까요?`, `Seize ${place} from ${faction} and raise your banner?`), uprisingSub: t('영토를 빼앗긴 세력과 관계가 악화됩니다.', 'Relations with its former owner will deteriorate.'),
      enc: {
        hero: (name: string) => t(`${J(name, '과/와')}의 만남`, `Meeting ${name}`), invite: (p: number) => t(`동료로 청한다 (${Math.round(p * 100)}%)`, `Invite (${Math.round(p * 100)}%)`), talk: t('이야기한다', 'Talk'), leave: t('길을 떠난다', 'Leave'), full: t('동료 자리가 가득 찼습니다.', 'Your party is full.'),
        fight: t('맞서 싸운다', 'Fight'), flee: t('피한다', 'Flee'), pay: (gold: number) => t(`금 ${J(gold, '을/를')} 준다`, `Pay ${gold} gold`), banditsSub: (enemy: number, ours: number, p: number) => t(`도적 전력 ${enemy} · 일행 ${Math.round(ours)} · 승산 ${Math.round(p * 100)}%`, `Bandits ${enemy} · Party ${Math.round(ours)} · ${Math.round(p * 100)}% chance`),
        escort: (gold: number) => t(`호위한다 (보수 ${gold})`, `Escort (${gold} gold)`), decline: t('사양한다', 'Decline'), merchantSub: (p: number) => t(`길에서 습격받을 수 있습니다. 그때 승산 ${Math.round(p * 100)}%`, `You may be ambushed on the way. Chance to win: ${Math.round(p * 100)}%`),
        help: t('도와준다', 'Help'), villageSub: (gold: number, fame: number) => t(`도와주면 금 −${gold} · 명성 +${fame}`, `Help: Gold −${gold} · Fame +${fame}`), shrineSub: (gold: number, fame: number) => t(`점을 치면 금 −${gold} · 이름난 인물이 있는 곳을 압니다. 기도하면 명성 +${fame}`, `Divination: Gold −${gold}, reveals where a notable person is. Prayer: Fame +${fame}`), divine: t('점을 친다', 'Seek a divination'), rest: t('기도하고 쉰다', 'Pray and rest'),
        rumor: (name: string, place: string) => t(`${J(name, '이/가')} ${place}에 있다고 합니다.`, `${name} is said to be in ${place}.`), rumorSub: t('이름난 인물의 소식을 들었습니다.', 'You hear news of a notable person.'), lead: (name: string, at: string) => t(`${J(name, '이/가')} ${at}에 있다고 합니다.`, `${name} is said to be in ${at}.`), quiet: t('조용한 하루가 흘렀습니다.', 'A quiet day passes.'), ok: t('계속', 'Continue'),
        joined: (name: string) => t(`${J(name, '이/가')} 동료가 되었습니다.`, `${name} joins your party.`), refused: t('동행을 사양했습니다.', 'They declined.'), talked: t('이야기를 나누며 명성을 얻었습니다.', 'The conversation earned you fame.'), won: (gold: number) => t(`도적을 물리치고 금 ${J(gold, '을/를')} 얻었습니다.`, `Defeated the bandits and gained ${gold} gold.`), lost: (gold: number) => t(`패배하여 금 ${J(gold, '을/를')} 잃었습니다.`, `Lost ${gold} gold in defeat.`), paid: t('금을 주고 통과했습니다.', 'Paid to pass.'), fled: t('무사히 피했습니다.', 'Escaped safely.'), villageDone: t('마을을 돕고 명성을 얻었습니다.', 'Helping the village earned you fame.'), helped: t('호위를 마쳤습니다.', 'Completed the escort.'), defended: (gold: number) => t(`습격을 막고 금 ${J(gold, '을/를')} 받았습니다.`, `Repelled the ambush and received ${gold} gold.`), robbed: (gold: number) => t(`습격으로 금 ${J(gold, '을/를')} 잃었습니다.`, `Lost ${gold} gold in the ambush.`), rested: t('기도하며 명성을 얻었습니다.', 'Your prayers earned you fame.'), foretold: (name: string, at: string) => t(`${J(name, '이/가')} ${at}에 있다고 합니다.`, `${name} is said to be in ${at}.`), ignored: t('다시 길을 떠납니다.', 'You continue your journey.'),
      },
    },
    toast: {
      errors, farm_done: (gain: number) => t(`농업 +${gain}`, `Farming +${gain}`), commerce_done: (gain: number) => t(`상업 +${gain}`, `Commerce +${gain}`), walls_done: (gain: number) => t(`성벽 +${gain}`, `Walls +${gain}`), relief_done: (gain: number) => t(`민심 +${gain}`, `Order +${gain}`), conscript_done: (gain: number) => t(`병력 +${gain}`, `Troops +${gain}`), train_done: (gain: number) => t(`훈련 +${gain}`, `Training +${gain}`),
      subdue_ok: t('위협을 물리쳤습니다.', 'The threat has been suppressed.'), subdue_fail: t('토벌에 실패했습니다.', 'The suppression failed.'), search_found: (count: number) => t(`인재 ${count}명을 발견했습니다.`, `Discovered ${count} ${Number(count) === 1 ? 'person' : 'people'}.`), search_none: t('인재를 찾지 못했습니다.', 'No new talent was found.'), search_gold: (gold: number) => t(`금 ${J(gold, '을/를')} 얻었습니다.`, `Found ${gold} gold.`), search_exhausted: t('이 땅의 인재를 모두 만났습니다.', 'All local people have been discovered.'), recruit_ok: (name: string) => t(`${J(name, '이/가')} 합류했습니다.`, `${name} has joined.`), recruit_fail: (name: string) => t(`${name}의 마음을 얻지 못했습니다.`, `${name} declined to join.`), move_done: (where: string) => t(`${J(where, '으로/로')} 이동했습니다.`, `Moved to ${where}.`), build_started: (name: string, months: number) => t(`${name} 건설을 시작했습니다. ${months}개월 소요됩니다.`, `${name} construction started; ${months} ${Number(months) === 1 ? 'month' : 'months'} remaining.`), reward_done: (gain: number) => t(`충성 +${gain}`, `Loyalty +${gain}`), dismissed: t('인재를 내보냈습니다.', 'The officer has been dismissed.'), governor_set: t('태수를 임명했습니다.', 'A governor has been appointed.'), delegate_on: t('내정을 위임합니다.', 'Development delegated.'), delegate_off: t('직접 지휘합니다.', 'Direct control restored.'), gift_done: (gain: number) => t(`우호도 +${gain}`, `Relations +${gain}`), alliance_ok: t('동맹을 맺었습니다.', 'An alliance has been formed.'), alliance_fail: t('동맹 제안을 거절당했습니다.', 'The alliance proposal was declined.'), ceasefire_ok: t('정전을 맺었습니다.', 'A ceasefire has been agreed.'), ceasefire_fail: t('정전 제안을 거절당했습니다.', 'The ceasefire proposal was declined.'), surrender_ok: t('상대 세력이 항복했습니다.', 'The other faction has surrendered.'), surrender_fail: t('항복 권고를 거절당했습니다.', 'The surrender demand was rejected.'), break_done: t('조약을 파기했습니다.', 'The treaty has been broken.'),
    },
  }
}

export type CheondoText = ReturnType<typeof getText>

export function formatYear(locale: Locale, year: number | null): string {
  if (year === null) return locale === 'en' ? 'Unknown' : '미상'
  return year < 0 ? (locale === 'en' ? `${-year} BCE` : `기원전 ${-year}년`) : (locale === 'en' ? String(year) : `${year}년`)
}
export function encounterTitle(locale: Locale, kind: string): string {
  const labels: Record<string, [string, string]> = { hero: ['새로운 인연', 'A new acquaintance'], bandits: ['길을 막은 도적', 'Bandits on the road'], merchant: ['상인의 부탁', 'A merchant’s request'], village: ['마을의 사정', 'A village in need'], shrine: ['길가의 사원', 'A roadside temple'], rumor: ['강호의 소문', 'A rumor'], quiet: ['잠깐의 휴식', 'A quiet rest'] }
  return labels[kind]?.[locale === 'en' ? 1 : 0] ?? ''
}
/** 기록 한 줄 — 사건마다 온전한 문장. 엔진이 남긴 값을 그대로 늘어놓지 않는다 */
type LogWords = Record<'hero' | 'target' | 'faction' | 'defender' | 'owner' | 'at' | 'to' | 'from' | 'thing' | 'threat' | 'treaty' | 'fame' | 'amount' | 'gold' | 'found' | 'story', string>
const LOG_LINES: Record<string, (w: LogWords) => [string, string]> = {
  wander_start: (w) => [`${J(w.hero, '이/가')} ${w.at}에서 길을 나섰습니다.`, `${w.hero} set out from ${w.at}.`],
  wander_move: (w) => [`${w.from}에서 ${J(w.to, '으로/로')} 옮겨 갔습니다.`, `Travelled from ${w.from} to ${w.to}.`],
  wander_joined: (w) => [`${J(w.hero, '이/가')} 동료가 되었습니다.`, `${w.hero} joined as a companion.`],
  raise: (w) => [`${J(w.hero, '이/가')} ${w.at}에 깃발을 세웠습니다.`, `${w.hero} raised a banner in ${w.at}.`],
  uprising: (w) => [`${w.faction}의 ${w.at}에서 봉기했습니다.`, `Rose up in ${w.at} against ${w.faction}.`],
  volunteers: (w) => [`${w.at}에서 의용병 ${w.amount}명이 모였습니다.`, `${w.amount} volunteers gathered in ${w.at}.`],
  invaded: (w) => [`${J(w.faction, '이/가')} ${J(w.at, '을/를')} 침공했습니다.`, `${w.faction} invaded ${w.at}.`],
  conquer: (w) => [`${J(w.faction, '이/가')} ${w.owner}의 ${J(w.at, '을/를')} 점령했습니다.`, `${w.faction} took ${w.at} from ${w.owner}.`],
  conquer_neutral: (w) => [`${J(w.faction, '이/가')} 주인 없던 ${J(w.at, '을/를')} 차지했습니다.`, `${w.faction} claimed ${w.at}.`],
  repelled: (w) => [`${w.at}에서 ${w.faction}의 공격이 막혔습니다.`, `The attack by ${w.faction} on ${w.at} was repelled.`],
  faction_fell: (w) => [`${J(w.faction, '이/가')} 무너졌습니다.`, `${w.faction} has fallen.`],
  succession: (w) => [`${J(w.hero, '이/가')} ${J(w.faction, '을/를')} 이어받았습니다.`, `${w.hero} now leads ${w.faction}.`],
  prisoner_joined: (w) => [`포로 ${J(w.hero, '이/가')} 합류했습니다.`, `The prisoner ${w.hero} joined us.`],
  captured_turned: (w) => [`사로잡힌 ${J(w.hero, '이/가')} ${w.faction}에 넘어갔습니다.`, `${w.hero}, captured, went over to ${w.faction}.`],
  prisoner_returned: (w) => [`${w.faction}에 잡혔던 ${J(w.hero, '이/가')} 돌아왔습니다.`, `${w.hero} returned from captivity under ${w.faction}.`],
  prisoner_rescued: (w) => [`${w.at}에서 ${J(w.hero, '을/를')} 구해 냈습니다.`, `Rescued ${w.hero} in ${w.at}.`],
  unpaid: () => ['금이 모자라 봉록을 주지 못했습니다.', 'Salaries went unpaid for lack of gold.'],
  food_bought: (w) => [`금 ${w.gold}으로 군량 ${J(w.amount, '을/를')} 사들였습니다.`, `Bought ${w.amount} provisions for ${w.gold} gold.`],
  starving: () => ['군량이 떨어져 병사가 흩어졌습니다.', 'Troops deserted as provisions ran out.'],
  build_done: (w) => [`${w.at}에 ${J(w.thing, '이/가')} 완공되었습니다.`, `${w.thing} completed in ${w.at}.`],
  threat: (w) => [`${w.at}에 ${J(w.threat, '이/가')} 닥쳤습니다. 토벌을 맡기세요.`, `${w.threat} struck ${w.at}. Send someone to deal with it.`],
  defected: (w) => [`${J(w.hero, '이/가')} ${J(w.faction, '을/를')} 떠났습니다.`, `${w.hero} left ${w.faction}.`],
  stars: (w) => [`별 ${J(w.amount, '이/가')} 한자리에 모였습니다.`, `${w.amount} stars have gathered.`],
  star_joined: (w) => [`별의 주인 ${J(w.hero, '이/가')} 찾아왔습니다.`, `${w.hero}, a person of destiny, joined us.`],
  episode: (w) => [`${w.at}에서 「${w.story}」 일을 매듭지었습니다.`, `Settled “${w.story}” in ${w.at}.`],
  mandate: (w) => [`천명이 내렸습니다. ${w.at}의 ${J(w.faction, '이/가')} 앞을 막습니다.`, `The mandate has come. ${w.faction} bars the way at ${w.at}.`],
  exile: (w) => [`${J(w.from, '을/를')} 잃고 ${J(w.to, '으로/로')} 길을 나섰습니다.`, `Lost ${w.from} and fled to ${w.to}.`],
  harvest: () => ['가을걷이로 군량이 크게 늘었습니다.', 'The autumn harvest filled the granaries.'],
  drought: (w) => [`${w.at}에 가뭄이 들어 군량 ${J(w.amount, '을/를')} 잃었습니다.`, `Drought in ${w.at} cost ${w.amount} provisions.`],
  flood: (w) => [`${w.at}에 홍수가 나 농업이 ${w.amount} 줄었습니다.`, `Flooding in ${w.at} cut farming by ${w.amount}.`],
  plague: (w) => [`${w.at}에 역병이 돌았습니다.`, `Plague spread through ${w.at}.`],
  locusts: (w) => [`${w.at}에 메뚜기 떼가 들어 군량 ${J(w.amount, '을/를')} 잃었습니다.`, `Locusts in ${w.at} ate ${w.amount} provisions.`],
  festival: (w) => [`${w.at}에서 축제가 열려 민심이 올랐습니다.`, `A festival in ${w.at} lifted public order.`],
  bumper: (w) => [`${w.at}에 풍년이 들었습니다.`, `${w.at} enjoyed a bountiful harvest.`],
  fame_rank: (w) => [`명성이 「${w.fame}」에 이르렀습니다.`, `Our name is now “${w.fame}”.`],
  treaty_end: (w) => [`${J(w.faction, '과/와')} 맺은 ${J(w.treaty, '이/가')} 끝났습니다.`, `The ${w.treaty} with ${w.faction} has ended.`],
  subdue_ok: (w) => [`${J(w.hero, '이/가')} ${w.at}의 ${J(w.threat, '을/를')} 물리쳤습니다.`, `${w.hero} dealt with the ${w.threat} in ${w.at}.`],
  subdue_fail: (w) => [`${J(w.hero, '이/가')} ${w.at}의 ${J(w.threat, '을/를')} 막지 못했습니다.`, `${w.hero} failed to stop the ${w.threat} in ${w.at}.`],
  search_found: (w) => [`${J(w.hero, '이/가')} ${w.at}에서 인재 ${w.found}명을 찾았습니다.`, `${w.hero} found ${w.found} new talent in ${w.at}.`],
  recruit_ok: (w) => [`${J(w.hero, '이/가')} ${J(w.target, '을/를')} 데려왔습니다.`, `${w.hero} recruited ${w.target}.`],
  dismissed: (w) => [`${J(w.hero, '을/를')} 내보냈습니다.`, `${w.hero} was dismissed.`],
  alliance: (w) => [`${J(w.faction, '과/와')} 동맹을 맺었습니다.`, `Formed an alliance with ${w.faction}.`],
  ceasefire: (w) => [`${J(w.faction, '과/와')} 정전했습니다.`, `Agreed a ceasefire with ${w.faction}.`],
  treaty_broken: (w) => [`${J(w.faction, '과/와')} 맺은 조약을 깼습니다.`, `Broke the treaty with ${w.faction}.`],
  surrender: (w) => [`${J(w.faction, '이/가')} 항복했습니다.`, `${w.faction} surrendered.`],
  visitor_joined: (w) => [`${w.at}에 찾아온 ${J(w.hero, '을/를')} 맞이했습니다.`, `Welcomed ${w.hero}, who came to ${w.at}.`],
  discontent_resolved: (w) => [`${w.hero}의 불만을 들었습니다.`, `Heard out ${w.hero}’s grievances.`],
}
export function formatLog(locale: Locale, entry: LogEntry, names: NameLookup): string {
  const T = getText(locale), p = entry.params, en = locale === 'en'
  const line = LOG_LINES[entry.code]
  if (!line) return en ? 'News from the realm.' : '천하에 소식이 있습니다.'
  const str = (key: string) => String(p[key] ?? ''), amount = (key: string) => (typeof p[key] === 'number' ? num(locale, p[key] as number) : '')
  const land = (key: string) => (str(key) in TERRITORY_BY_ID ? names.territory(str(key)) : '')
  const faction = (key: string) => (p[key] ? names.faction(str(key)) : T.neutral)
  return line({
    hero: p.hero ? names.hero(str('hero')) : '', target: p.target ? names.hero(str('target')) : '',
    faction: faction('faction'), defender: faction('defender'), owner: entry.code === 'conquer' ? faction('from') : '',
    at: land('at'), to: land('to'), from: land('from'),
    thing: T.buildings[str('building') as keyof typeof T.buildings] ?? '', threat: T.threats[str('threat') as keyof typeof T.threats] ?? '',
    treaty: p.kind === 'alliance' ? (en ? 'alliance' : '동맹') : (en ? 'ceasefire' : '정전'), fame: T.fameRanks[Number(p.rank)] ?? '',
    story: episodeTitle(str('episode'))[en ? 1 : 0], amount: amount('amount'), gold: amount('gold'), found: amount('found'),
  })[en ? 1 : 0]
}
export function formatBattleLog(locale: Locale, entry: BattleState['log'][number] | undefined, nameOf: (id: string) => string): string {
  if (!entry) return ''
  const T = getText(locale), p = entry.params
  const who = nameOf(String(p.unit ?? '')), target = nameOf(String(p.target ?? ''))
  const amount = p.dmg ?? p.amount
  const n = typeof amount === 'number' ? num(locale, amount) : ''
  const skill = T.battle.skills[p.skill as keyof typeof T.battle.skills] ?? ''
  const ko: Record<string, () => string> = {
    attack: () => `${J(who, '이/가')} ${J(target, '을/를')} 쳐 ${n}명을 무너뜨렸습니다.`,
    attack_crit: () => `회심의 일격! ${J(who, '이/가')} ${target}의 병력 ${n}명을 무너뜨렸습니다.`,
    skill_hit: () => `${who}의 ${skill}! ${target}의 병력 ${n}명을 무너뜨렸습니다.`,
    skill_row: () => `${who}의 ${skill}! 적 한 줄에서 ${n}명을 무너뜨렸습니다.`,
    rout: () => `${who} 부대가 패주합니다.`,
    confused_skip: () => `${J(who, '이/가')} 혼란에 빠져 움직이지 못합니다.`,
    confuse_ok: () => `${J(target, '이/가')} ${who}의 계략에 혼란에 빠졌습니다.`,
    confuse_fail: () => `${J(target, '이/가')} ${who}의 계략을 버텨 냈습니다.`,
    heal: () => `${J(who, '이/가')} ${target}의 병력 ${n}명을 되살렸습니다.`,
    fortify: () => `${J(who, '이/가')} 아군의 수비를 다졌습니다.`,
    inspire: () => `${J(who, '이/가')} 사기를 ${n} 올렸습니다. 다음 공격이 강해집니다.`,
    guard: () => `${J(who, '이/가')} 방어 자세를 잡았습니다.`,
    duel_start: () => `${J(who, '이/가')} ${target}에게 일기토를 걸었습니다.`,
    duel_refused: () => `${J(target, '이/가')} ${who}의 일기토를 피했습니다.`,
    duel_draw: () => '일기토는 승부가 나지 않았습니다.',
    duel_win: () => `${J(who, '이/가')} 일기토에서 이겼습니다.`,
    siege_fall: () => '방어선이 무너졌습니다.',
    siege_hold: () => '방어선이 끝까지 버텼습니다.',
    battle_end: () => '전투가 끝났습니다.',
  }
  const en: Record<string, () => string> = {
    attack: () => `${who} strikes ${target} for ${n}.`,
    attack_crit: () => `Critical! ${who} hits ${target} for ${n}.`,
    skill_hit: () => `${who}: ${skill}! ${target} loses ${n}.`,
    skill_row: () => `${who}: ${skill}! The enemy row loses ${n}.`,
    rout: () => `${who}’s unit is routed.`,
    confused_skip: () => `${who} is confused and cannot act.`,
    confuse_ok: () => `${who} throws ${target} into confusion.`,
    confuse_fail: () => `${target} resists ${who}’s ploy.`,
    heal: () => `${who} restores ${n} troops to ${target}.`,
    fortify: () => `${who} fortifies the line.`,
    inspire: () => `${who} raises morale by ${n}. The next strikes hit harder.`,
    guard: () => `${who} takes a guard stance.`,
    duel_start: () => `${who} challenges ${target} to a duel.`,
    duel_refused: () => `${target} declines ${who}’s duel.`,
    duel_draw: () => 'The duel ends in a draw.',
    duel_win: () => `${who} wins the duel.`,
    siege_fall: () => 'The defenses fall.',
    siege_hold: () => 'The defenses hold.',
    battle_end: () => 'The battle is over.',
  }
  return (locale === 'en' ? en : ko)[entry.code]?.() ?? ''
}

export const eraOf = (birth: number | null): 'ancient' | 'medieval' | 'early' | 'modern' | 'contemporary' | 'unknown' => birth === null ? 'unknown' : birth < 500 ? 'ancient' : birth < 1500 ? 'medieval' : birth < 1800 ? 'early' : birth < 1945 ? 'modern' : 'contemporary'
