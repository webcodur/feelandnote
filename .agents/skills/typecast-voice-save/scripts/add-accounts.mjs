#!/usr/bin/env node
// ego 프로필을 하나씩 열어 타입캐스트에 들어가 보고, 들어가지는 계정마다 녹음용 프로젝트를 찾거나 만들어 목록 파일에 더한다(계정 수 = 동시에 녹음하는 갈래 수).
// 누르는 것은 「구글로 계속하기」와 구글 계정 고르기, 「새 프로젝트」뿐이다. 회원가입(생년월일 등 필수 정보)·권한 동의·비밀번호·2단계 인증 화면에서는 멈추고 그 프로필을 건너뛴다(사람 몫이다).
// 사용: node add-accounts.mjs --out <목록 파일.json> [--profiles "w1,w2"] [--skip "현진,wcotk"] [--name par] [--probe]
//   --probe  로그인도 하지 않고 지금 들어가져 있는지만 본다
// 이미 목록에 있는 프로필은 건너뛴다. 결과는 목록 파일의 tried 에 적어 두고, 다시 돌리면 실패한 프로필만 다시 해 본다.
import { existsSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs, runEgo } from "./ego-run.mjs";

const a = parseArgs();
if (!a.out) { console.error('사용: node add-accounts.mjs --out <목록 파일.json> [--profiles "w1,w2"] [--skip "현진,wcotk"] [--name par] [--probe]'); process.exit(2); }
const probe = process.argv.includes("--probe");
const list = (s) => (s || "").split(",").map((x) => x.trim()).filter(Boolean);
const out = resolve(a.out), name = a.name || "par";
const read = () => (existsSync(out) ? JSON.parse(readFileSync(out, "utf8")) : { projects: [] });
const all = runEgo(async () => (await profiles()).map((p) => ({ id: p.id, name: p.name })), {});
const have = new Set(read().projects.map((p) => p.profile).filter(Boolean)), only = list(a.profiles), skip = new Set(list(a.skip));
const todo = all.filter((p) => !have.has(p.name) && !have.has(p.id) && !skip.has(p.name) && !skip.has(p.id) && (!only.length || only.includes(p.name) || only.includes(p.id)));
console.log(`프로필 ${all.length}개 · 이미 쓰는 것 ${have.size} · 해 볼 것 ${todo.length}`);

for (const p of todo) {
  let r;
  try {
    r = runEgo(async (P, lib) => lib.withTask(`typecast account ${Date.now()}`, async (task) => {
      const page = task.page("p1");
      const HOME = "https://studio.typecast.ai/text-to-speech";
      const ready = () => page.evaluate(() => [...document.querySelectorAll("button,a")].some((b) => (b.innerText || "").trim() === "새 프로젝트")).catch(() => false);
      const wait = async () => { for (let t = 0; t < 40; t++) { if (await ready()) return "ready"; if (t > 4 && (await page.url()).includes("/sign-in")) return "login"; await page.waitForTimeout(500); } return "unknown"; };
      try {
        await page.goto(HOME, { timeout: 60000 });
        let s = await wait();
        if (s !== "ready" && P.probe) return { state: s };
        if (s === "login") { await lib.ensureLogin(page, ready, true); await page.goto(HOME, { timeout: 60000 }); s = await wait(); }
        if (s !== "ready") return { state: "fail", why: `스튜디오가 열리지 않는다(${await page.url()})` };
        if (P.probe) return { state: "ready" };
        const find = () => page.evaluate((n) => [...document.querySelectorAll('a[href*="/text-to-speech/"]')].find((el) => (el.innerText || "").trim().split("\n")[0].trim() === n)?.getAttribute("href") || null, P.name);
        let href = await find(), made = false;
        if (!href) {
          await page.click("text=새 프로젝트", { label: "new project" });
          await page.waitForSelector("[role=dialog] input", { timeout: 10000 });
          await page.fill("[role=dialog] input", P.name);
          await page.waitForTimeout(500);
          await page.evaluate(() => [...document.querySelector("[role=dialog]").querySelectorAll("button")].find((b) => b.innerText.trim() === "확인")?.click());
          for (let t = 0; t < 40 && !/\/text-to-speech\/[0-9a-f]{24}/.test(await page.url()); t++) await page.waitForTimeout(500);
          const u = await page.url();
          if (!/\/text-to-speech\/[0-9a-f]{24}/.test(u)) return { state: "fail", why: "프로젝트를 만들지 못했다" };
          href = new URL(u).pathname; made = true;
        }
        return { state: "ready", url: `https://studio.typecast.ai${href}`, made };
      } catch (e) { return { state: "fail", why: e.message }; }
    }, P.profile), { profile: p.id, name, probe });
  } catch (e) { r = { state: "fail", why: e.message }; }
  console.log(`${p.name} (${p.id}): ${r.state === "ready" ? `됨${r.url ? (r.made ? " · 프로젝트 만듦" : " · 있던 프로젝트") : ""}` : r.state === "login" ? "로그인 안 됨" : `안 됨 — ${r.why || r.state}`}`);
  if (probe) continue;
  const j = read();
  if (r.url) j.projects.push({ url: r.url, profile: p.name, name });
  j.tried = { ...(j.tried || {}), [p.name]: { at: new Date().toISOString(), ok: !!r.url, ...(r.url ? {} : { why: r.why }) } };
  writeFileSync(out + ".tmp", JSON.stringify(j, null, 2) + "\n"); renameSync(out + ".tmp", out);
}
