// Gemini 웹채팅 전용 순환. 작업 JSON에 paidProfileIds와 freeProfileIds 배열을 순서대로 적는다.
export async function runWebPool(job, attempt) {
  if (job.profileId) return attempt(job.profileId, 1)
  if (job.resumeUrl) throw new Error('A saved conversation requires its original profileId')
  const profiles = [...new Set([...(job.paidProfileIds ?? []), ...(job.freeProfileIds ?? [])])]
  if (!profiles.length) throw new Error('No Gemini web profiles in the job')

  let result
  for (const [index, profile] of profiles.entries()) {
    result = await attempt(profile, index + 1)
    if (result.res.ok || !/^(?:limit_reached$|signed_out$|web_blocked$|mode_failed:)/.test(result.res.why)) break
  }
  return result
}

const jobPath = new URL(import.meta.url).searchParams.get('job')
if (jobPath) {
  const fs = await import('node:fs/promises')
  const job = JSON.parse(await fs.readFile(jobPath, 'utf8'))
  const { res, prefix } = await runWebPool(job, (profile, index) => {
    const url = new URL('./ego-gemini-run.mjs', import.meta.url)
    url.search = new URLSearchParams({ job: jobPath, profile, attempt: index })
    return import(url.href)
  })
  const outDir = job.outDir || 'C:/Users/webco/AppData/Local/Temp/feelandnote/rw-chrome/web'
  await fs.copyFile(prefix + '.gem-body.json', `${outDir}/${job.slug}.gem-body.json`)
  console.log(JSON.stringify(res))
}
