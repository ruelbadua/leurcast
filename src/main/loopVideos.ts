import { spawn, type ChildProcess } from 'node:child_process'
import { createHash } from 'node:crypto'
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { constants as osConstants, setPriority } from 'node:os'
import { LOOP_VIDEO_FILE, LOOP_VIDEO_H, LOOP_VIDEO_W, loopFrameTimes, loopVideoEncodeArgs, loopVideoFile, loopVideoHashInput, svgLoopPeriod } from '@shared/loopVideo'

/**
 * Round 163: makes the seamless videos of the built-in SVG motion loops (see shared/loopVideo.ts), one at a time, only while
 * nothing on the live side needs the computer: no video playing, no stream, no recording (the same rule as the preview copies of
 * Round 161). A loop being made stops at once when that changes and starts again later from its first frame; nothing half made
 * is ever played (it is written under a temporary name and renamed when ffmpeg has finished it).
 */
export interface LoopVideoDeps {
  dir: string
  ffmpeg: () => string | null
  busy: () => boolean
  /** The built-in loops: id and SVG text. */
  loops: () => Promise<{ id: string; svg: string }[]>
  /** Draws the SVG at each time and hands over each frame (BGRA, LOOP_VIDEO_W × LOOP_VIDEO_H); stops when `write` returns false. */
  draw: (svg: string, times: number[], write: (frame: Buffer) => Promise<boolean>) => Promise<boolean>
  log?: (level: 'info' | 'warn', msg: string) => void
  spawnFn?: typeof spawn
}

export const loopHash = (svg: string): string => createHash('sha256').update(loopVideoHashInput(svg)).digest('hex')

export class LoopVideos {
  private ready = new Map<string, string>() // id → file name
  private timer: ReturnType<typeof setInterval> | null = null
  private running = false
  private proc: ChildProcess | null = null
  private failed = new Set<string>()
  private done = false
  private quitting = false
  constructor(private d: LoopVideoDeps) {}

  /** Whether a loop is being drawn now (for the System page's list of background jobs). */
  making(): boolean { return this.running }
  /** The loops with a finished video, as id → file name (served at media://loop-video/<file>). */
  list(): Record<string, string> { return Object.fromEntries(this.ready) }

  /** Looks at what is already made, removes old versions, then makes the rest while the computer is free. */
  async start(): Promise<void> {
    await fs.mkdir(this.d.dir, { recursive: true }).catch(() => undefined)
    const loops = await this.d.loops()
    const want = new Map<string, string>()
    for (const l of loops) if (svgLoopPeriod(l.svg) !== null) want.set(l.id, loopVideoFile(l.id, loopHash(l.svg)))
    for (const n of await fs.readdir(this.d.dir).catch(() => [] as string[])) {
      const m = LOOP_VIDEO_FILE.exec(n)
      if (m && want.get(m[1]) === n) { const st = await fs.stat(join(this.d.dir, n)).catch(() => null); if (st && st.size > 0) { this.ready.set(m[1], n); continue } }
      if (m || /^\.partial-.*\.mp4$/.test(n)) await fs.rm(join(this.d.dir, n), { force: true }).catch(() => undefined) // an old version, or left half made
    }
    if (this.timer) return
    this.timer = setInterval(() => { void this.tick(loops) }, 15_000)
    this.timer.unref?.()
    void this.tick(loops)
  }

  stop(): void {
    this.quitting = true
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    try { this.proc?.kill('SIGKILL') } catch { /* gone */ }
  }

  private async tick(loops: { id: string; svg: string }[]): Promise<void> {
    if (this.running || this.done || this.quitting) return
    if (this.d.busy()) return
    const ff = this.d.ffmpeg()
    if (!ff) return
    const next = loops.find((l) => !this.ready.has(l.id) && !this.failed.has(l.id) && svgLoopPeriod(l.svg) !== null)
    if (!next) { this.done = true; if (this.timer) { clearInterval(this.timer); this.timer = null } return }
    this.running = true
    try { await this.make(ff, next.id, next.svg) } finally { this.running = false }
  }

  /** Draws and encodes one loop. Returns whether it was finished. */
  async make(ff: string, id: string, svg: string): Promise<boolean> {
    const period = svgLoopPeriod(svg)
    if (period === null) return false
    const name = loopVideoFile(id, loopHash(svg))
    const tmp = join(this.d.dir, `.partial-${name}`)
    const t0 = Date.now()
    const proc = (this.d.spawnFn ?? spawn)(ff, loopVideoEncodeArgs(tmp), { stdio: ['pipe', 'ignore', 'pipe'], windowsHide: true })
    this.proc = proc
    try { if (proc.pid) setPriority(proc.pid, osConstants.priority.PRIORITY_LOW) } catch { /* not allowed here */ }
    let err = ''
    proc.stderr?.on('data', (b: Buffer) => { err = (err + b.toString()).slice(-600) })
    const exited = new Promise<number | null>((res) => { proc.on('close', (c) => res(c)); proc.on('error', () => res(-1)) })
    let alive = true
    void exited.then(() => { alive = false })
    let stopped = ''
    const write = async (frame: Buffer): Promise<boolean> => {
      if (!alive) { stopped = 'ffmpeg ended'; return false }
      if (this.quitting) { stopped = 'closing'; return false }
      if (this.d.busy()) { stopped = 'the live service needs the computer'; return false }
      if (frame.length !== LOOP_VIDEO_W * LOOP_VIDEO_H * 4) { stopped = `a frame had the wrong size (${frame.length} bytes)`; return false }
      if (!proc.stdin!.write(frame)) await new Promise<void>((r) => { proc.stdin!.once('drain', r); exited.then(() => r()) })
      return alive
    }
    let drawn = false
    try { drawn = await this.d.draw(svg, loopFrameTimes(period), write) } catch (e) { stopped = e instanceof Error ? e.message : String(e) }
    if (!drawn || stopped) {
      try { proc.kill('SIGKILL') } catch { /* gone */ }
      await exited
      this.proc = null
      await fs.rm(tmp, { force: true }).catch(() => undefined)
      if (this.quitting) return false // LeurCast is closing: made again next time, nothing to report
      if (stopped === 'the live service needs the computer') this.d.log?.('info', `Motion loop video for ${id} paused: ${stopped}; it is made again later`)
      else { this.failed.add(id); this.d.log?.('warn', `Motion loop video for ${id} could not be made: ${stopped || 'drawing failed'}; the loop is drawn as before`) }
      return false
    }
    proc.stdin!.end()
    const code = await exited
    this.proc = null
    const st = await fs.stat(tmp).catch(() => null)
    if (code !== 0 || !st || st.size === 0) {
      this.failed.add(id)
      await fs.rm(tmp, { force: true }).catch(() => undefined)
      this.d.log?.('warn', `Motion loop video for ${id} could not be encoded (ffmpeg ${code}: ${err.trim().split('\n').pop() ?? ''}); the loop is drawn as before`)
      return false
    }
    await fs.rename(tmp, join(this.d.dir, name))
    this.ready.set(id, name)
    this.d.log?.('info', `Motion loop video made for ${id}: ${period} s, ${Math.round(st.size / 1024)} KB, in ${Math.round((Date.now() - t0) / 1000)} s`)
    return true
  }
}
