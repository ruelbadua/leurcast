import { spawn, type ChildProcess } from 'node:child_process'
import { createHash } from 'node:crypto'
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { constants as osConstants, setPriority } from 'node:os'
import {
  LOOP_VIDEO_FILE, LOOP_VIDEO_H, LOOP_VIDEO_W, designVideoPlan, designVideoSig, loopFrameTimes, loopVideoEncodeArgs, loopVideoFile,
  loopVideoHashInput, loopVideoSmallArgs, svgLoopPeriod, type LoopVideoEntry
} from '@shared/loopVideo'
import type { MotionDesign } from '@shared/motionDesigns'

/**
 * Round 163: makes the seamless videos of the built-in SVG motion loops (see shared/loopVideo.ts), one at a time, only while
 * nothing on the live side needs the computer: nothing live on the screens, no video playing, no stream, no recording. A loop
 * being made stops at once when that changes and starts again later from its first frame; nothing half made is ever played (it is
 * written under a temporary name and renamed when ffmpeg has finished it).
 *
 * Round 164: also the operator's own designs built on a built-in loop (their colours, speed and colour look drawn in), loops up to
 * 4 minutes long, and a small copy of each for the operator window's monitors. When a design is changed or deleted, its old video
 * is removed and the new one made.
 */
export interface LoopVideoDeps {
  dir: string
  ffmpeg: () => string | null
  busy: () => boolean
  /** The built-in loops: id and SVG text. */
  loops: () => Promise<{ id: string; svg: string }[]>
  /** Round 164: the operator's own designs (Settings › motionDesigns). */
  designs?: () => MotionDesign[]
  /** Draws the SVG at each time (with a CSS colour filter) and hands over each frame (BGRA, LOOP_VIDEO_W × LOOP_VIDEO_H); stops when `write` returns false. */
  draw: (svg: string, times: number[], write: (frame: Buffer) => Promise<boolean>, filter?: string) => Promise<boolean>
  log?: (level: 'info' | 'warn', msg: string) => void
  spawnFn?: typeof spawn
}

/** One video to have: a built-in loop (key = its id) or an own design (key = the design's id). */
export interface LoopVideoJob { key: string; svg: string; filter: string; rate: number; sig?: string; period: number; file: string }
/** An own design that plays a built-in loop's video faster (nothing of its own to make). */
interface Alias { key: string; base: string; rate: number; sig: string }

export const loopHash = (svg: string, filter = ''): string => createHash('sha256').update(loopVideoHashInput(svg, filter)).digest('hex')
const smallOf = (file: string): string => file.replace(/\.mp4$/, '.small.mp4')

export class LoopVideos {
  private ready = new Map<string, { file: string; small?: string }>() // key → files
  private jobs: LoopVideoJob[] = []
  private aliases: Alias[] = []
  private timer: ReturnType<typeof setInterval> | null = null
  private running = false
  private proc: ChildProcess | null = null
  private failed = new Set<string>() // files that could not be made (not tried again until LeurCast starts again)
  private quitting = false
  private started = false
  private planning: Promise<void> = Promise.resolve()
  constructor(private d: LoopVideoDeps) {}

  /** Whether a loop is being drawn now (for the System page's list of background jobs). */
  making(): boolean { return this.running }

  /** The loops with a finished video, as key → files and speed (served at media://loop-video/<file>). */
  list(): Record<string, LoopVideoEntry> {
    const out: Record<string, LoopVideoEntry> = {}
    for (const j of this.jobs) {
      const r = this.ready.get(j.key)
      if (r && r.file === j.file) out[j.key] = { file: r.file, ...(r.small ? { small: r.small } : {}), rate: j.rate, ...(j.sig ? { sig: j.sig } : {}) }
    }
    for (const a of this.aliases) {
      const b = out[a.base]
      if (b && b.rate === 1) out[a.key] = { file: b.file, ...(b.small ? { small: b.small } : {}), rate: a.rate, sig: a.sig }
    }
    return out
  }

  /** The planned videos, in the order they are made (for the tests and the log). */
  planned(): LoopVideoJob[] { return [...this.jobs] }

  /** Looks at what is already made, removes old versions, then makes the rest while the computer is free. */
  async start(): Promise<void> {
    this.started = true
    await this.plan()
    this.wake()
  }

  /**
   * Round 166: looks at the videos already made, at launch, without making anything. Before, the list stayed empty until the
   * maker started (90 s after launch), so for the first minute and a half every screen drew its loops although the videos existed.
   */
  async scan(): Promise<void> {
    if (this.quitting) return
    await this.plan()
  }

  /** Round 164: the designs changed: plan again (a changed design's old video is removed, its new one made later). */
  async refresh(): Promise<void> {
    if (!this.started || this.quitting) return
    await this.plan()
    this.wake()
  }

  stop(): void {
    this.quitting = true
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    try { this.proc?.kill('SIGKILL') } catch { /* gone */ }
  }

  private wake(): void {
    if (this.timer || this.quitting) return
    this.timer = setInterval(() => { void this.tick() }, 15_000)
    this.timer.unref?.()
    void this.tick()
  }

  /** Works out which videos there should be, keeps the made ones that still match and removes the rest. One plan at a time. */
  private plan(): Promise<void> {
    const run = (): Promise<void> => this.planNow().catch((e) => { this.d.log?.('warn', `Motion loop videos could not be looked at: ${e instanceof Error ? e.message : String(e)}`) })
    this.planning = this.planning.then(run, run)
    return this.planning
  }

  private async planNow(): Promise<void> {
    await fs.mkdir(this.d.dir, { recursive: true }).catch(() => undefined)
    const loops = await this.d.loops()
    const jobs: LoopVideoJob[] = [], aliases: Alias[] = []
    const builtin = new Map(loops.map((l) => [l.id, l.svg]))
    for (const l of loops) {
      const period = svgLoopPeriod(l.svg)
      if (period !== null) jobs.push({ key: l.id, svg: l.svg, filter: '', rate: 1, period, file: loopVideoFile(l.id, loopHash(l.svg)) })
    }
    for (const d of (this.d.designs?.() ?? []).slice(0, 60)) {
      const svg = builtin.get(d.base)
      if (!svg) continue
      const p = designVideoPlan(d, svg)
      if (!p) continue
      const sig = designVideoSig(d)
      if (p.kind === 'base') { aliases.push({ key: d.id, base: d.base, rate: p.rate, sig }); continue }
      const period = svgLoopPeriod(p.svg)
      if (period === null) continue
      jobs.push({ key: d.id, svg: p.svg, filter: p.filter, rate: p.rate, sig, period, file: loopVideoFile(d.id, loopHash(p.svg, p.filter)) })
    }
    // Short built-in loops first (most used, quickest), then own designs, then the long built-in loops.
    const rank = (j: LoopVideoJob): number => (j.key.startsWith('u-') ? 1 : j.period <= 60 ? 0 : 2)
    jobs.sort((a, b) => rank(a) - rank(b) || a.period - b.period)
    const want = new Set(jobs.flatMap((j) => [j.file, smallOf(j.file)]))
    const have = new Set<string>()
    for (const n of await fs.readdir(this.d.dir).catch(() => [] as string[])) {
      const m = LOOP_VIDEO_FILE.exec(n)
      if (m && want.has(n)) { const st = await fs.stat(join(this.d.dir, n)).catch(() => null); if (st && st.size > 0) { have.add(n); continue } }
      // An old version, a deleted or changed design's video, or something left half made. One that a screen is playing right now
      // cannot be removed on Windows; it is removed next time.
      if (m || (/^\.partial-.*\.mp4$/.test(n) && !this.running)) await fs.rm(join(this.d.dir, n), { force: true }).catch(() => undefined)
    }
    const ready = new Map<string, { file: string; small?: string }>()
    for (const j of jobs) if (have.has(j.file)) ready.set(j.key, { file: j.file, ...(have.has(smallOf(j.file)) ? { small: smallOf(j.file) } : {}) })
    this.jobs = jobs
    this.aliases = aliases
    this.ready = ready
  }

  private async tick(): Promise<void> {
    if (this.running || this.quitting) return
    if (this.d.busy()) return
    const ff = this.d.ffmpeg()
    if (!ff) return
    const next = this.jobs.find((j) => !this.failed.has(j.file) && this.ready.get(j.key)?.file !== j.file)
    const small = next ? undefined : this.jobs.find((j) => { const r = this.ready.get(j.key); return r?.file === j.file && !r.small && !this.failed.has(smallOf(j.file)) })
    if (!next && !small) { if (this.timer) { clearInterval(this.timer); this.timer = null } return }
    this.running = true
    try {
      if (next) { if (await this.make(ff, next)) await this.makeSmall(ff, next) } else if (small) await this.makeSmall(ff, small)
    } finally { this.running = false }
  }

  /** Draws and encodes one loop. Returns whether it was finished. */
  async make(ff: string, job: { key: string; svg: string; filter?: string }): Promise<boolean> {
    const filter = job.filter ?? ''
    const period = svgLoopPeriod(job.svg)
    if (period === null) return false
    const id = job.key
    const name = loopVideoFile(id, loopHash(job.svg, filter))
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
    try { drawn = await this.d.draw(job.svg, loopFrameTimes(period), write, filter || undefined) } catch (e) { stopped = e instanceof Error ? e.message : String(e) }
    if (!drawn || stopped) {
      try { proc.kill('SIGKILL') } catch { /* gone */ }
      await exited
      this.proc = null
      await fs.rm(tmp, { force: true }).catch(() => undefined)
      if (this.quitting) return false // LeurCast is closing: made again next time, nothing to report
      if (stopped === 'the live service needs the computer') this.d.log?.('info', `Motion loop video for ${id} paused: ${stopped}; it is made again later`)
      else { this.failed.add(name); this.d.log?.('warn', `Motion loop video for ${id} could not be made: ${stopped || 'drawing failed'}; the loop is drawn as before`) }
      return false
    }
    proc.stdin!.end()
    const code = await exited
    this.proc = null
    const st = await fs.stat(tmp).catch(() => null)
    if (code !== 0 || !st || st.size === 0) {
      this.failed.add(name)
      await fs.rm(tmp, { force: true }).catch(() => undefined)
      this.d.log?.('warn', `Motion loop video for ${id} could not be encoded (ffmpeg ${code}: ${err.trim().split('\n').pop() ?? ''}); the loop is drawn as before`)
      return false
    }
    // A design changed while it was being made: the file is kept only if it is still the one wanted.
    const want = this.jobs.find((j) => j.key === id)
    if (want && want.file !== name) { await fs.rm(tmp, { force: true }).catch(() => undefined); return false }
    await fs.rename(tmp, join(this.d.dir, name))
    this.ready.set(id, { file: name })
    this.d.log?.('info', `Motion loop video made for ${id}: ${period} s, ${Math.round(st.size / 1024)} KB, in ${Math.round((Date.now() - t0) / 1000)} s`)
    return true
  }

  /** Round 164: the operator's small copy, scaled down from the finished video by ffmpeg (stops, like drawing, when something goes live). */
  async makeSmall(ff: string, job: { key: string; file: string }): Promise<boolean> {
    const small = smallOf(job.file)
    const tmp = join(this.d.dir, `.partial-${small}`)
    const proc = (this.d.spawnFn ?? spawn)(ff, loopVideoSmallArgs(join(this.d.dir, job.file), tmp), { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true })
    this.proc = proc
    try { if (proc.pid) setPriority(proc.pid, osConstants.priority.PRIORITY_LOW) } catch { /* not allowed here */ }
    let err = ''
    proc.stderr?.on('data', (b: Buffer) => { err = (err + b.toString()).slice(-600) })
    let stopped = false
    const watch = setInterval(() => { if (this.quitting || this.d.busy()) { stopped = true; try { proc.kill('SIGKILL') } catch { /* gone */ } } }, 1000)
    const code = await new Promise<number | null>((res) => { proc.on('close', (c) => res(c)); proc.on('error', () => res(-1)) })
    clearInterval(watch)
    this.proc = null
    const st = await fs.stat(tmp).catch(() => null)
    if (stopped || code !== 0 || !st || st.size === 0) {
      await fs.rm(tmp, { force: true }).catch(() => undefined)
      if (!stopped) { this.failed.add(small); this.d.log?.('warn', `Small motion loop video for ${job.key} could not be made (ffmpeg ${code}: ${err.trim().split('\n').pop() ?? ''})`) }
      return false
    }
    const r = this.ready.get(job.key)
    if (r?.file !== job.file) { await fs.rm(tmp, { force: true }).catch(() => undefined); return false }
    await fs.rename(tmp, join(this.d.dir, small))
    r.small = small
    return true
  }
}
