import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { parseEnv } from 'node:util'
import { agyCall, AGY_TEXT_MODEL } from './agy-call.mjs'

const splitAccounts = (value = '') => value.split(',').map(email => email.trim().toLowerCase()).filter(Boolean)
const WEB_BO_ENV = new URL('../../../../sw/web-bo/.env', import.meta.url)

function accountSettings() {
  let file = {}
  try { file = parseEnv(readFileSync(WEB_BO_ENV, 'utf8')) } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
  return {
    preferred: splitAccounts(process.env.AGY_PREFERRED_ACCOUNTS ?? file.AGY_PREFERRED_ACCOUNTS),
    excluded: new Set([
      ...splitAccounts(file.AGY_EXCLUDE_ACCOUNTS), ...splitAccounts(process.env.AGY_EXCLUDE_ACCOUNTS),
    ]),
  }
}

function agm(args) {
  const bin = process.env.AGM_BIN || (process.platform === 'win32' ? join(homedir(), 'go/bin/agm.exe') : 'agm')
  return execFileSync(bin, args, { input: 'y\n', encoding: 'utf8', timeout: 60_000, windowsHide: true })
}

function listAccounts() {
  return [...agm(['list']).matchAll(/^[ \t]*(\S+@\S+)[ \t]+([^\r\n]*?)[ \t]+(?:\d+%|-)[ \t]+(?:\d+%|-)[ \t]+(?:\d+%|-)[ \t]*\r?$/gm)]
    .map(([, email, status]) => ({ email: email.toLowerCase(), active: /\bcli\b/.test(status) }))
}

function switchAccount(email) {
  // AGM closes all agy processes when switching the CLI credentials.
  if (process.platform === 'win32' && /"agy\.exe"/i.test(execFileSync('tasklist.exe', ['/FI', 'IMAGENAME eq agy.exe', '/FO', 'CSV', '/NH'], { encoding: 'utf8', windowsHide: true, timeout: 15_000 }))) {
    throw Object.assign(new Error('AGY CLI 계정 전환 대기: 다른 agy 호출이 실행 중입니다'), { code: 'AGY_CLI_BUSY', globalStop: true })
  }
  agm(['switch', email, '--target', 'agy'])
  if (!listAccounts().some(row => row.active && row.email === email)) throw new Error('AGM CLI 계정 전환 확인 실패')
}

function listModels() {
  const bin = process.env.AGY_BIN ?? 'C:/Users/webco/AppData/Local/agy/bin/agy.exe'
  return execFileSync(bin, ['models'], { encoding: 'utf8', timeout: 60_000, windowsHide: true })
}

export const accountIneligible = message => /Eligibility check failed|not eligible|verify your (?:identity|account)|본인 인증/i.test(message)
const authRequired = message => /Authentication required|UNAUTHENTICATED|authentication timed out|login required|로그인 필요/i.test(message)
const modelUnavailable = message => !/\b503\b|no capacity|high traffic/i.test(message)
  && /model.*(?:not found|not available|not supported|not recognized|unknown)|unknown model/i.test(message)

// Each batch owns its CLI usage state. Web Gemini has its own profile and quota state.
export function createAgyRotation({
  allowSwitch = process.env.AGY_ALLOW_SWITCH === '1',
  onlyAccounts, skipAccounts = [], invoke = agyCall,
  accounts = listAccounts, selectAccount = switchAccount, models = listModels, settings = accountSettings,
} = {}) {
  const { preferred, excluded } = settings()
  const only = onlyAccounts?.length ? new Set(onlyAccounts.map(email => email.toLowerCase())) : null
  const unavailable = new Set(skipAccounts.map(email => email.toLowerCase()))
  const inFlight = new Set()
  let current
  let selecting

  function eligible(row) {
    return !excluded.has(row.email) && !unavailable.has(row.email) && (!only || only.has(row.email))
  }

  function select() {
    const rows = accounts()
    let active = rows.find(row => row.active)?.email
    const preferredActive = preferred.includes(active) ? [active] : []
    const order = [...new Set([...(only ?? [...preferredActive, ...preferred]), active, ...rows.map(row => row.email)])]
    const candidates = order.map(email => rows.find(row => row.email === email))
      .filter(row => row && eligible(row) && (allowSwitch || row.active))

    for (const { email } of candidates) {
      if (email !== active) {
        try {
          selectAccount(email)
          active = email
        } catch (error) {
          if (error.code === 'AGY_CLI_BUSY') throw error
          unavailable.add(email)
          continue
        }
      }
      try {
        const listed = models().match(/\b(?:gemini|claude)-[\w.-]+\b/g) ?? []
        if (listed.includes(AGY_TEXT_MODEL)) {
          console.error(JSON.stringify({ event: 'agy_model_selected', model: AGY_TEXT_MODEL }))
          return email
        }
      } catch (error) {
        const output = [error.message, error.stderr, error.stdout].join('\n')
        if (!accountIneligible(output)) throw error
      }
      unavailable.add(email)
    }
    throw Object.assign(new Error(`AGY CLI 풀에 ${AGY_TEXT_MODEL}을 쓸 수 있는 계정이 없습니다`), { code: 'AGY_POOL_EXHAUSTED', globalStop: true })
  }

  async function run(prompt, { onModel, ...options } = {}) {
    for (;;) {
      if (!current) {
        selecting ??= Promise.allSettled(inFlight).then(() => { current = select() })
          .finally(() => { selecting = undefined })
        await selecting
      }
      const selection = current
      if (!accounts().some(row => row.active && row.email === selection)) {
        throw Object.assign(new Error('실행 중 AGY CLI 계정이 외부에서 바뀌었습니다'), { code: 'AGY_CLI_CHANGED', globalStop: true })
      }
      const call = Promise.resolve().then(() => invoke(prompt, { privateLog: true, ...options, model: AGY_TEXT_MODEL }))
      inFlight.add(call)
      try {
        const result = await call
        onModel?.(AGY_TEXT_MODEL)
        return result
      } catch (error) {
        const message = String(error.message ?? error)
        const ineligible = error.accountIneligible || accountIneligible(message)
        if (!ineligible && authRequired(message)) {
          throw Object.assign(error, { globalStop: true })
        }
        if (!ineligible && !error.quotaExhausted && !/Individual quota reached/i.test(message) && !modelUnavailable(message)) {
          throw error
        }
        unavailable.add(selection)
        if (current === selection) current = undefined
      } finally {
        inFlight.delete(call)
      }
    }
  }

  return run
}
