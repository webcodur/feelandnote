import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import test from 'node:test'
import { openPsqlSession } from './oracle-psql-session'

/** psql 흉내 — \echo는 그대로 찍고, 「FAIL」이 오면 오류를 남기고 끝난다. */
const FAKE = `require('readline').createInterface({input:process.stdin}).on('line',l=>{
  if(l.startsWith('\\\\echo '))console.log(l.slice(6));
  else if(l.startsWith('FAIL')){console.error('ERROR: boom');process.exit(3)}
  else console.log(process.pid+':'+l)})`
const fake = () => spawn(process.execPath, ['-e', FAKE])

test('여러 문장을 한 접속으로 보내고 결과를 섞지 않는다', async () => {
  const session = openPsqlSession({ open: fake })
  const [a, b] = [await session.run('one'), await session.run('two')]
  session.close()
  assert.match(a, /:one$/); assert.match(b, /:two$/)
  assert.equal(a.split(':')[0], b.split(':')[0])
})

test('문장이 실패하면 그 건만 오류이고 다음 건은 새 접속에서 돈다', async () => {
  const session = openPsqlSession({ open: fake })
  await assert.rejects(session.run('FAIL'), /boom/)
  assert.match(await session.run('next'), /:next$/)
  session.close()
})

test('접속 실패만 다시 시도한다', async () => {
  let opened = 0
  const session = openPsqlSession({ connectRetryMs: 1, open: () => {
    opened += 1
    return opened === 1 ? spawn(process.execPath, ['-e', "console.error('ssh: connect to host x port 22: timed out');process.exit(255)"]) : fake()
  } })
  assert.match(await session.run('one'), /:one$/)
  session.close()
  assert.equal(opened, 2)
})
