import fs from 'node:fs'
import path from 'node:path'
import { agyCall, AGY_TEXT_MODEL } from '../../../../../.agents/skills/agy-antigravity/scripts/agy-call.mjs'
import { accountIneligible, createAgyRotation } from '../../../../../.agents/skills/agy-antigravity/scripts/agy-rotation.mjs'

const rotate = createAgyRotation({ invoke: callWithProbe })
const READ_ONLY_MCP = new Set(['wigolo', 'firecrawl'])

function mcpSafe() {
  const file = path.join(process.env.USERPROFILE, '.gemini/config/mcp_config.json')
  if (!fs.existsSync(file)) return
  const config = JSON.parse(fs.readFileSync(file, 'utf8'))
  if (Object.entries(config.mcpServers ?? {}).some(([name, server]) => server.disabled !== true && !READ_ONLY_MCP.has(name))) {
    throw Object.assign(new Error('Active global MCP requires a separate generation profile before running'), { globalStop: true })
  }
}

export { AGY_TEXT_MODEL }

async function callWithProbe(prompt, options) {
  try {
    return await agyCall(prompt, options)
  } catch (error) {
    if (!/agy 시간 초과/.test(error.message) || error.quotaExhausted || error.accountIneligible) throw error
    try {
      const probe = await agyCall('Reply with exactly: OK', { ...options, timeoutMs: 60_000 })
      if (probe.trim() !== 'OK') throw new Error('Probe did not return OK')
    } catch (probeError) {
      if (probeError.quotaExhausted || probeError.accountIneligible || /Individual quota reached/i.test(probeError.message) || accountIneligible(probeError.message)) throw probeError
      throw Object.assign(new Error('AGY unresponsive after one probe'), { globalStop: true })
    }
    throw error
  }
}

export async function agyText(prompt, { timeoutMs = 600_000, onModel } = {}) {
  mcpSafe()
  let busy = 0
  for (;;) {
    try {
      return await rotate(prompt, { timeoutMs, disableSlashCommands: true, onModel })
    } catch (error) {
      if (/No capacity available|UNAVAILABLE \(code 503\)|high traffic/i.test(String(error)) && busy < 5) {
        await new Promise(resolve => setTimeout(resolve, 60_000 * ++busy))
        continue
      }
      throw error
    }
  }
}

export function agyJson(text) {
  return JSON.parse(text.trim().replace(/^```(?:json)?\s*/, '').replace(/\s*```$/, ''))
}
