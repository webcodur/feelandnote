import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { homedir } from 'node:os'
import { resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const SSH_ARGS = ['-i', resolve(homedir(), '.ssh/feelandnote_oracle'), '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=10',
  '-o', 'ServerAliveInterval=15', 'ubuntu@152.67.198.197',
  'sudo docker exec -i feelandnote-db psql -U postgres -d postgres -X -q -A -t -v ON_ERROR_STOP=1']

interface Options {
  /** 접속 자체가 안 됐을 때 다시 시도할 횟수와 간격 */
  connectRetries?: number
  connectRetryMs?: number
  timeoutMs?: number
  onConnectRetry?: () => void
  /** 검사용 — 접속 명령을 바꿔 끼운다 */
  open?: () => ChildProcessWithoutNullStreams
}

/**
 * 접속 하나로 SQL을 차례차례 보낸다. 건마다 ssh를 새로 여는 배치가 쓴다.
 * 문장이 실패하면 psql이 끝나므로 그 건은 오류로 돌아가고, 다음 건은 새 접속에서 시작한다.
 * 접속이 맺어지기 전의 실패만 다시 시도한다 — SQL이 시작되지 않아 중복 반영이 없다.
 */
export function openPsqlSession({ connectRetries = 5, connectRetryMs = 60_000, timeoutMs = 45_000, onConnectRetry,
  open = () => spawn('ssh', SSH_ARGS, { windowsHide: true }) }: Options = {}) {
  let child: ChildProcessWithoutNullStreams | null = null

  const once = (sql: string) => new Promise<string>((done, fail) => {
    if (!child) {
      const opened = open()
      opened.stdout.setEncoding('utf8')
      opened.stderr.setEncoding('utf8')
      opened.stdin.on('error', () => { /* 종료 사유는 close의 stderr가 전한다 */ })
      opened.on('close', () => { if (child === opened) child = null })
      child = opened
    }
    const active = child
    const marker = `done-${randomUUID()}`
    let stdout = ''
    let stderr = ''
    const finish = (error: Error | null) => {
      clearTimeout(timer)
      active.stdout.off('data', onOut); active.stderr.off('data', onErr); active.off('close', onClose); active.off('error', onError)
      if (error) fail(error)
      else done(stdout.slice(0, stdout.indexOf(marker)).trim())
    }
    const onOut = (chunk: string) => { stdout += chunk; if (stdout.includes(marker)) finish(null) }
    const onErr = (chunk: string) => { stderr += chunk }
    const onClose = (code: number | null) => finish(new Error(stderr.trim() || `psql session closed (${code})`))
    const onError = (error: Error) => { child = null; finish(error) }
    const timer = setTimeout(() => {
      child = null
      active.kill()
      finish(new Error('psql session timed out; the last statement may still have been applied'))
    }, timeoutMs)
    active.stdout.on('data', onOut); active.stderr.on('data', onErr); active.on('close', onClose); active.on('error', onError)
    active.stdin.write(`${sql}\n\\echo ${marker}\n`)
  })

  return {
    async run(sql: string): Promise<string> {
      for (let attempt = 0; ; attempt += 1) {
        try {
          return await once(sql)
        } catch (error) {
          if (attempt >= connectRetries || !/^ssh: connect to host/m.test((error as Error).message)) throw error
          onConnectRetry?.()
          await delay(connectRetryMs)
        }
      }
    },
    close() { child?.stdin.end() },
  }
}
