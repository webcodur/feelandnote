// Claude API 지급 크레딧의 잔액·만료를 콘솔 Billing 화면에서 읽는다. 조회만 한다.
// 잔액을 주는 API가 없어 로그인된 Aside 프로필로 화면을 읽는다. 사용: pnpm credit:claude [--json]
import { spawn } from 'node:child_process';
import { AsideClient } from '../.agents/skills/aside-browser/scripts/aside-client.mjs';

const ACCOUNT = 'u0';
const PROFILE = 'Profile 0';
const EMAIL = 'webcodur@gmail.com';
const ASIDE_APP = 'C:\\Program Files\\Aside\\Application\\Aside.exe';
const BILLING_URL = 'https://platform.claude.com/spending/billing';
const START_LIMIT_MS = 25_000;
const MARK = '@@CREDIT@@';

const pageScript = `
const until = async (f, ms) => { const t = Date.now(); while (Date.now() - t < ms) { try { const v = await f(); if (v) return v; } catch (e) {} await sleep(250); } return null; };
const p = await openTab(${JSON.stringify(BILLING_URL)});
let out;
try {
  const text = () => p.evaluate(() => document.body.innerText);
  const loaded = async () => { const b = await text(); return /\\$\\s?\\d/.test(b) && !/로딩 중|Loading/.test(b) ? b : null; };
  const btn = p.getByRole('button', { name: /Google/ }).first();
  const first = await until(async () => (await btn.isVisible()) ? 'login' : (await loaded()) && 'in', 15000);
  if (first === 'login') {
    const before = new Set((await listBrowserTabs()).map(t => t.targetId));
    await btn.click();
    const info = await until(async () => (await listBrowserTabs()).find(t => /accounts\\.google\\.com/.test(t.url) && !before.has(t.targetId)), 8000);
    if (info) {
      const g = tabs.find(t => t !== p && /accounts\\.google\\.com/.test(t.url())) || await attachBrowserTab(info.targetId);
      const acc = g.getByText(${JSON.stringify(EMAIL)}, { exact: true }).first();
      if (await until(() => acc.isVisible(), 6000)) await acc.click();
      const go = g.getByRole('button', { name: /^(계속|Continue)$/ }).first();
      if (await until(() => go.isVisible(), 6000)) { try { await go.click(); } catch (e) {} }
    }
  }
  const body = await until(loaded, 20000);
  out = body ? { body } : { error: first === 'login' ? 'login' : 'load' };
} finally { await closeTab(p); }
console.log(${JSON.stringify(MARK)} + JSON.stringify(out) + ${JSON.stringify(MARK)});
`;

async function readBilling() {
  const client = new AsideClient({ account: ACCOUNT, timeoutMs: 90_000 });
  try {
    const reply = await client.callRepl(pageScript, 'Read Claude Console billing');
    const text = reply.content.filter(c => c.type === 'text').map(c => c.text).join('\n');
    const payload = text.split(MARK)[1];
    if (!payload) throw new Error(`화면 결과를 받지 못했다.\n${text.slice(-600)}`);
    return JSON.parse(payload);
  } finally {
    await client.close();
  }
}

async function readBillingStartingAside() {
  const deadline = Date.now() + START_LIMIT_MS;
  let started = false;
  for (;;) {
    try {
      return await readBilling();
    } catch (error) {
      if (!/isn't running|fetch failed|no normal browser window|not connected to the daemon/i.test(error.message)) throw error;
      if (Date.now() > deadline) throw error;
      if (!started) {
        started = true;
        console.error('Aside 창이 없어 새로 띄운다.');
        spawn(ASIDE_APP, [`--profile-directory=${PROFILE}`, '--new-window', 'about:blank'], { detached: true, stdio: 'ignore' }).unref();
      }
      await new Promise(resolve => setTimeout(resolve, 1500));
    }
  }
}

const money = value => (value === undefined ? null : Number(value.replaceAll(',', '')));

function parseBilling(body) {
  const grant = body.match(/(API credit[^\n\t]*?)\s+(?:US)?\$([\d,.]+)\s*\/\s*(?:US)?\$([\d,.]+)([\s\S]{0,300})/);
  if (!grant) throw new Error('지급 크레딧 줄을 찾지 못했다. 만료됐거나 콘솔 화면이 바뀌었다. 콘솔에서 직접 확인한다: ' + BILLING_URL);
  const [remaining, granted] = [money(grant[2]), money(grant[3])];
  return {
    name: grant[1].trim(),
    remaining,
    granted,
    used: Number((granted - remaining).toFixed(2)),
    expires: grant[4].match(/\d{4}년[^\n\t]*GMT[+-]\d+/)?.[0] ?? null,
    purchased: money(body.match(/구매한 크레딧은[^\n]*\n+(?:US)?\$([\d,.]+)/)?.[1]),
    paymentMethod: /등록된 결제 수단이 없습니다/.test(body) ? '없음' : '확인 필요',
  };
}

try {
  const result = await readBillingStartingAside();
  if (result.error === 'login') throw new Error(`콘솔 로그인을 끝내지 못했다. Aside의 ${EMAIL} 창에서 직접 로그인한 뒤 다시 실행한다: ${BILLING_URL}`);
  if (result.error) throw new Error('콘솔 화면이 시간 안에 열리지 않았다.');
  const credit = parseBilling(result.body);
  if (process.argv.includes('--json')) console.log(JSON.stringify(credit, null, 2));
  else {
    const usd = value => (value === null ? '확인 불가' : `${value.toFixed(2)}달러`);
    console.log([
      `${credit.name}`,
      `남은 금액  ${usd(credit.remaining)} / ${usd(credit.granted)} (사용 ${usd(credit.used)})`,
      `만료       ${credit.expires ?? '확인 불가'}`,
      `구매 잔액  ${usd(credit.purchased)}`,
      `결제 수단  ${credit.paymentMethod}`,
    ].join('\n'));
  }
} catch (error) {
  console.error(`조회 실패: ${error.message}`);
  process.exitCode = 1;
}
