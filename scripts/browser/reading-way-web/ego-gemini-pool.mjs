// Gemini 웹채팅 전용 순환. 작업 JSON에 paidProfileIds와 freeProfileIds 배열을 순서대로 적는다.
export async function runWebPool(job, attempt) {
  if (job.profileId) return attempt(job.profileId, 1)
  if (job.resumeUrl) throw new Error('A saved conversation requires its original profileId')
  const profiles = [...new Set([...(job.paidProfileIds ?? []), ...(job.freeProfileIds ?? [])])]
  if (!profiles.length) throw new Error('No Gemini web profiles in the job')

  let result
  for (const [index, profile] of profiles.entries()) {
    result = await attempt(profile, index + 1)
    if (result.res.ok || !/^(?:limit_reached$|signed_out$|web_blocked$|no_input_box$|transient_error$|mode_failed:)/.test(result.res.why)) break
  }
  return result
}

const jobPath = new URL(import.meta.url).searchParams.get('job')
if (jobPath) {
  const fs = await import('node:fs/promises')
  const path = await import('node:path')
  const job = JSON.parse(await fs.readFile(jobPath, 'utf8'))
  const { allowedProfiles, byTurn } = await import('../gemini-accounts.mjs')
  for (const k of ['paidProfileIds', 'freeProfileIds']) if (job[k]) job[k] = byTurn(allowedProfiles(job[k]))
  const { res, prefix } = await runWebPool(job, (profile, index) => {
    const url = new URL('./ego-gemini-run.mjs', import.meta.url)
    url.search = new URLSearchParams({ job: jobPath, profile, attempt: index })
    return import(url.href)
  })
  const defaultDir = job.outputMode === 'text' ? 'C:/Users/webco/AppData/Local/Temp/feelandnote/gemini-web-ask' : 'C:/Users/webco/AppData/Local/Temp/feelandnote/rw-chrome/web'
  const outDir = (job.outDir || defaultDir).replace(/\/+$/, '')
  await fs.mkdir(outDir, { recursive: true })
  await fs.copyFile(prefix + '.gem-body.json', `${outDir}/${job.slug}.gem-body.json`)
  if (job.outputMode === 'text' && res.ok) {
    await fs.copyFile(prefix + '.gem-text.txt', `${outDir}/${job.slug}.gem-text.txt`).catch(() => {})
    if (job.outFile) {
      await fs.mkdir(path.dirname(job.outFile), { recursive: true })
      await fs.copyFile(prefix + '.gem-text.txt', job.outFile)
    }
    if (job.followUpFile && res.sourcesLen > 0) {
      await fs.mkdir(path.dirname(job.followUpFile), { recursive: true })
      await fs.copyFile(prefix + '.gem-followup.txt', job.followUpFile).catch(() => {})
    }
  }
  console.log(JSON.stringify(res))
}
