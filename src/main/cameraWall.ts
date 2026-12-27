import type { CameraSettings } from '@shared/camera'
import { cameraKey, shotOf, streamCameraKeys, wallCameras, wallOpens, WALL_EVERY_MS, type StreamShot, type WallOpen, type WallShot } from '@shared/cameraWall'

/** The hidden window that opens the cameras the stream does not have. `plan` replaces what it has open; it answers with `done(n)`. */
export interface WallWindow { plan(n: number, cams: WallOpen[]): void; close(): void }
export interface CameraWallDeps {
  camera(): CameraSettings
  /** A page that shows the stream is running: LeurCast's own (a stream, the feed for OBS and vMix, a recording) or a browser source. */
  streaming(): boolean
  /** The pictures of the cameras the stream's own process has; null when it did not answer in time (then it still has the ones it had). */
  streamShots(): Promise<StreamShot[] | null>
  open(): WallWindow
  /** Tell the output pages again (a camera they wait for is free now). */
  push(): void
  log?(m: string): void
  lingerMs?: number; settleMs?: number; holdMs?: number; pauseMs?: number
}
interface Shot { n: number; jpg: string; at: number }

/**
 * Round 198: the cameras' live pictures for the technician desk and (round 200) the operator's Camera panel. Nothing runs while nobody looks: the first question opens the hidden
 * window, and it is closed (every camera let go) a few seconds after the last one.
 */
export class CameraWall {
  private shots = new Map<string, Shot>()
  private errors = new Map<string, string>()
  private held = new Set<string>()
  private win: WallWindow | null = null
  private waiting = new Set<() => void>()
  private idle: ReturnType<typeof setTimeout> | null = null
  private n = 0
  private seq = 0
  private planned = ''
  /** The cameras the window has, or may still have: those of every plan it has not answered for. */
  private mayHave = new Map<number, string[]>()
  private pausedTill = 0
  private last: CameraSettings | null = null
  private giving: ReturnType<typeof setTimeout> | null = null
  private gaveUp = false
  private run = 0

  constructor(private d: CameraWallDeps) {}

  get watching(): boolean { return this.win !== null }
  get busy(): number { return this.waiting.size }

  /** The state of every camera, with the pictures newer than `seen`; waits for one (at most `holdMs`). `gone`: the desk hung up. */
  next(seen: ReadonlyMap<string, number>, gone: (cb: () => void) => void): Promise<WallShot[]> {
    if (this.idle) { clearTimeout(this.idle); this.idle = null }
    if (!this.win) this.start()
    return new Promise((done) => {
      let soon: ReturnType<typeof setTimeout> | null = null
      const finish = (): void => {
        if (!this.waiting.delete(check)) return
        clearTimeout(t); if (soon) clearTimeout(soon)
        if (!this.waiting.size) this.idle = setTimeout(() => { this.idle = null; if (!this.waiting.size) this.stop() }, this.d.lingerMs ?? 4000)
        done(this.read(seen))
      }
      // Pictures of several cameras come within a few milliseconds of each other: they go out together.
      const check = (): void => { if (!soon && this.read(seen).some((s) => s.jpg !== undefined)) soon = setTimeout(finish, 40) }
      const t = setTimeout(finish, this.d.holdMs ?? 1500)
      this.waiting.add(check)
      gone(finish)
      check()
    })
  }

  private read(seen: ReadonlyMap<string, number>): WallShot[] {
    const c = this.d.camera(), now = Date.now(), wants = this.d.streaming() ? streamCameraKeys(c) : []
    return wallCameras(c).map((w): WallShot => {
      const k = cameraKey(w), s = this.shots.get(k), live = !!s && now - s.at < 3000, err = this.errors.get(k)
      const base = { id: w.id, name: w.name, mirror: w.mirror, n: s?.n ?? 0 }
      if (live) return { ...base, state: 'live', note: '', ...(seen.get(w.id) !== s!.n ? { jpg: s!.jpg } : {}) }
      if (this.held.has(k) || wants.includes(k) || wants.includes('|')) return { ...base, state: 'stream', note: 'The stream has this camera. Its picture comes as soon as the stream shows it.' }
      if (now < this.pausedTill) return { ...base, state: 'paused', note: 'Let go for a moment, so the stream can open its camera.' }
      return err ? { ...base, state: 'error', note: err } : { ...base, state: 'wait', note: 'Opening the camera…' }
    })
  }

  private start(): void {
    this.win = this.d.open()
    this.planned = ''
    this.d.log?.('Camera pictures: someone is looking at them')
    void this.loop(++this.run)
  }

  private async loop(run: number): Promise<void> {
    while (run === this.run && this.win) {
      const got = this.d.streaming() ? await this.d.streamShots().catch(() => null) : []
      if (run !== this.run || !this.win) return
      const held = new Set<string>(got ? [] : this.held)
      if (got) for (const w of wallCameras(this.d.camera())) { const s = shotOf(w, got); if (s) { held.add(cameraKey(w)); if (s.jpg) this.put(cameraKey(w), s.jpg) } }
      this.held = held
      this.plan()
      await new Promise((r) => setTimeout(r, WALL_EVERY_MS))
    }
  }

  private plan(camera = this.d.camera()): void {
    if (!this.win) return
    const cams = Date.now() < this.pausedTill ? [] : wallOpens(camera, this.d.streaming(), this.held)
    const key = JSON.stringify(cams)
    if (key === this.planned) return
    this.planned = key
    for (const k of [...this.errors.keys()]) if (!cams.some((c) => c.key === k)) this.errors.delete(k)
    this.mayHave.set(++this.n, cams.map((c) => c.key))
    this.win.plan(this.n, cams)
  }

  /** The window has let go of everything that is not in plan `n`. */
  done(n: number): void {
    for (const k of [...this.mayHave.keys()]) if (k < n) this.mayHave.delete(k)
    if (this.giving && !this.inTheWay(this.d.camera())) this.gave()
  }
  picture(key: string, jpeg: Buffer): void { if (this.win && this.planned.includes(JSON.stringify(key))) { this.errors.delete(key); this.put(key, jpeg.toString('base64')) } }
  failed(key: string, why: string): void { this.errors.set(key, why) }

  private put(key: string, jpg: string): void {
    this.shots.set(key, { n: ++this.seq, jpg, at: Date.now() })
    for (const w of [...this.waiting]) w()
  }

  private inTheWay(c: CameraSettings): boolean {
    const want = streamCameraKeys(c), mine = new Set([...this.mayHave.values()].flat())
    return want.some((k) => mine.has(k)) || (want.includes('|') && mine.size > 0)
  }

  /**
   * The camera settings the output pages get. When the stream is to show a camera this window has, the pages keep the settings they had
   * until it is let go (a fraction of a second), so the stream's first try to open it already works instead of finding it in use.
   */
  forStream(c: CameraSettings): CameraSettings {
    if (this.gaveUp || !this.win || !this.d.streaming() || !this.inTheWay(c)) { this.last = c; return c }
    // The camera the stream shows until then stays its own.
    if (this.last) for (const k of streamCameraKeys(this.last)) this.held.add(k)
    this.plan(c)
    if (!this.last || this.inTheWay(this.last)) { this.last = c; return c } // nothing better to show meanwhile: the page tries again by itself
    if (!this.giving) this.giving = setTimeout(() => this.gave(true), 1500)
    return this.last
  }
  private gave(late = false): void {
    if (this.giving) clearTimeout(this.giving)
    this.giving = null
    const tell = (): void => { this.gaveUp = late; try { this.d.push() } finally { this.gaveUp = false } }
    // Windows takes a moment to free a camera after a program has closed it.
    if (late) tell(); else setTimeout(tell, this.d.settleMs ?? 150)
  }

  /** A line from a page that shows the stream: when it could not open a camera, every camera here is let go for a while. */
  heard(line: string): void {
    if (!this.win || !/^The stream could not open the (second )?camera |^The camera on the slide did not open /.test(line)) return
    this.pausedTill = Date.now() + (this.d.pauseMs ?? 15_000)
    this.plan()
  }

  /** The hidden window ended by itself: the next question opens another. */
  lost(): void { this.win = null; this.clear() }
  stop(): void {
    if (this.idle) clearTimeout(this.idle)
    this.idle = null
    const w = this.win
    this.win = null
    this.clear()
    if (w) { w.close(); this.d.log?.('Camera pictures: nobody is looking any more; the cameras are let go') }
  }
  private clear(): void {
    this.run++
    this.shots.clear(); this.errors.clear(); this.held.clear(); this.mayHave.clear()
    this.planned = ''; this.pausedTill = 0
    if (this.giving) this.gave()
  }
}
