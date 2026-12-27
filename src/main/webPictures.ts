import type { WebMirror } from './webMirror'

/** What a follower gets: a picture of the page, or why there is none ('wait': the page is not on the audience screen yet; 'none': no audience screen is open). */
export type WebPicture = { jpeg: Buffer; seq: number } | 'wait' | 'none'

/**
 * Round 195: the live web page as the audience screen shows it, for the stage window, stage tablets and extra outputs.
 *
 * Each of them used to load the page for itself (or left it out). Such a copy knows nothing of the pages turned on the audience
 * screen, so the stage stayed on the first page of a presentation while the audience was further on. Now they show the picture the
 * stream already used (webMirror.ts): one capture however many follow, and none at all while nobody does. A page that is not there
 * yet (still loading, or the audience screen opens later) is looked for again until it comes.
 */
export class WebPictures {
  /** Each follower, and whether calm pictures (at most four a second) are enough for it (round 208: the technician desk). */
  private followers = new Map<(p: WebPicture) => void, boolean>()
  private now: WebPicture = 'wait'
  private seq = 0
  private leave: (() => void) | null = null
  private timer: ReturnType<typeof setTimeout> | null = null
  /** Goes up at every start and stop, so an answer that comes late is not used. */
  private run = 0

  constructor(private mirror: Pick<WebMirror, 'watch'>, private audienceOpen: () => boolean, private retryMs = 400) {}

  get following(): number { return this.followers.size }

  /** Follows the page; the state of the moment comes at once. Returns how to stop. */
  follow(f: (p: WebPicture) => void, calm = false): () => void {
    this.followers.set(f, calm)
    if (this.followers.size === 1) { this.run++; this.now = this.audienceOpen() ? 'wait' : 'none'; f(this.now); void this.look(this.run) }
    else f(this.now)
    return () => {
      if (!this.followers.delete(f) || this.followers.size) return
      this.run++
      if (this.timer) clearTimeout(this.timer)
      this.timer = null
      this.leave?.()
      this.leave = null
    }
  }

  private tell(p: WebPicture): void {
    if (typeof p === 'string' && p === this.now) return
    this.now = p
    for (const f of [...this.followers.keys()]) { try { f(p) } catch { /* that follower has gone */ } }
  }

  private async look(run: number): Promise<void> {
    this.timer = null
    const again = (): void => { if (run === this.run) this.timer = setTimeout(() => void this.look(run), this.retryMs) }
    if (!this.audienceOpen()) { this.tell('none'); return again() }
    if (this.now === 'none') this.tell('wait')
    const leave = await this.mirror.watch({
      frame: (jpeg) => { if (run === this.run) this.tell({ jpeg, seq: ++this.seq }) },
      end: () => { if (run !== this.run) return; this.leave = null; this.tell(this.audienceOpen() ? 'wait' : 'none'); again() },
      calm: () => ![...this.followers.values()].includes(false)
    }, false).catch(() => null)
    if (run !== this.run) { leave?.(); return }
    if (leave) this.leave = leave
    else again()
  }
}

/** One follower for all stage tablets: each asks for the next picture and gets it when there is one (see /api/stage/web.jpg). */
export class WebPicturePoll {
  private waiting = new Set<() => void>()
  private now: WebPicture = 'wait'
  private off: (() => void) | null = null
  private idle: ReturnType<typeof setTimeout> | null = null
  constructor(private pictures: Pick<WebPictures, 'follow'>, private holdMs = 8000, private lingerMs = 1500) {}

  get busy(): number { return this.waiting.size }

  /** The picture after number `seen`; null when nothing new came in the time a request may wait. `gone` tells when the tablet hung up. */
  next(seen: number, gone: (cb: () => void) => void): Promise<WebPicture | null> {
    if (this.idle) { clearTimeout(this.idle); this.idle = null }
    if (!this.off) { this.now = 'wait'; this.off = this.pictures.follow((p) => { this.now = p; for (const w of [...this.waiting]) w() }) }
    const fresh = (): WebPicture | null => (this.now === 'none' || (typeof this.now === 'object' && this.now.seq !== seen) ? this.now : null)
    return new Promise((done) => {
      const finish = (p: WebPicture | null): void => {
        if (!this.waiting.delete(check)) return
        clearTimeout(t)
        if (!this.waiting.size && !this.idle) this.idle = setTimeout(() => { this.idle = null; if (!this.waiting.size) this.stop() }, this.lingerMs)
        done(p)
      }
      const check = (): void => { const p = fresh(); if (p) finish(p) }
      const t = setTimeout(() => finish(null), this.holdMs)
      this.waiting.add(check)
      gone(() => finish(null))
      check()
    })
  }

  stop(): void {
    if (this.idle) clearTimeout(this.idle)
    this.idle = null
    this.off?.()
    this.off = null
    for (const w of [...this.waiting]) w()
  }
}
