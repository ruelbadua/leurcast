import { spawn, type ChildProcess } from 'node:child_process'
import { audioInputArgs, inputTestArgs, parseInputPeak, type Platform } from '@shared/stream'

/**
 * Round 164: "hear before you switch". Listens to one sound input for a few seconds with ffmpeg and reports how loud it is, so the
 * operator can check a microphone before choosing it, without touching the stream or a recording (they keep their own input).
 * One test at a time; it ends by itself after TEST_SEC, when another starts, or when the operator closes the panel.
 */
export const INPUT_TEST_SEC = 8

export interface InputTestDeps {
  ffmpeg: () => string | null
  platform: Platform
  send: (n: { device: string; db: number | null; done?: boolean; message?: string }) => void
  spawnFn?: typeof spawn
  now?: () => number
}

export class InputTester {
  private proc: ChildProcess | null = null
  private token = 0
  constructor(private d: InputTestDeps) {}

  start(device: string): { ok: boolean; message?: string } {
    this.stop()
    if (!device) return { ok: false, message: 'Choose an input to listen to.' }
    const ff = this.d.ffmpeg()
    if (!ff) return { ok: false, message: 'ffmpeg was not found, so inputs cannot be tested.' }
    const token = ++this.token
    let proc: ChildProcess
    try {
      proc = (this.d.spawnFn ?? spawn)(ff, inputTestArgs(audioInputArgs(device, this.d.platform), INPUT_TEST_SEC), { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true })
    } catch (e) { return { ok: false, message: e instanceof Error ? e.message : String(e) } }
    this.proc = proc
    const now = this.d.now ?? Date.now
    let line = '', tail = '', heard = false, sentAt = 0
    proc.stderr?.on('data', (b: Buffer) => {
      if (token !== this.token) return
      const text = line + b.toString()
      const lines = text.split(/\r?\n/)
      line = lines.pop() ?? ''
      for (const l of lines) {
        tail = (tail + '\n' + l).slice(-400)
        const db = parseInputPeak(l)
        if (db === undefined) continue
        heard = true
        const t = now()
        if (t - sentAt >= 120) { sentAt = t; this.d.send({ device, db }) } // about eight a second is plenty for a meter
      }
    })
    const end = (code: number | null): void => {
      if (token !== this.token) return
      this.proc = null
      const message = heard ? undefined : `“${device}” could not be opened${code !== 0 && tail.trim() ? ` (${tail.trim().split('\n').pop()})` : ''}. It may be unplugged or in use by another program.`
      this.d.send({ device, db: null, done: true, ...(message ? { message } : {}) })
    }
    proc.on('close', (c) => end(c))
    proc.on('error', () => end(-1))
    return { ok: true }
  }

  stop(): void {
    this.token++
    const p = this.proc
    this.proc = null
    if (p) try { p.kill('SIGKILL') } catch { /* gone */ }
  }
}
