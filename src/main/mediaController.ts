import { advanceDetached, applyReport, initialMedia, pauseForReload, reattach, reduceMedia } from '@shared/mediaReducer'
import type { MediaCommand, MediaReport, MediaState } from '@shared/types'

/** A screen that opens this soon after the video was put live was opened with it. */
const TOGETHER_MS = 5000

/**
 * Authoritative playback state, kept in the main process so it survives audience window reloads.
 * Round 162: also when the audience screen is closed or crashes. Its clock then keeps running here (the stage display and the second
 * screen keep following it), and the screen that opens next carries on at the current time instead of starting the video again.
 */
export class MediaController {
  private state: MediaState = initialMedia
  private emit: (s: MediaState) => void
  private clock: ReturnType<typeof setInterval> | null = null
  private clockAt = 0
  private aloneAt: number | null = null
  /** `screenOpen`: whether the audience screen's window is there to play what is loaded; `durationOf`: a file's length from the library. */
  constructor(emit: (s: MediaState) => void, private now: () => number = () => Date.now(), private d: { screenOpen?(): boolean; durationOf?(id: number): number | null } = {}) { this.emit = emit }

  get(): MediaState { return this.state }
  dispatch(c: MediaCommand): MediaState {
    this.tickClock()
    this.state = reduceMedia(this.state, c)
    if (c.type === 'load') {
      this.aloneAt = null
      if (this.d.screenOpen?.() === false) {
        // Round 172: no audience screen is open, so nothing would ever report this file as playing: it stayed on "loading" and the
        // stream started it again every 10 seconds. Its time runs here instead, as after a screen is closed (see detach).
        this.state = { ...this.state, durationMs: this.d.durationOf?.(c.asset.id) ?? 0 }
        this.aloneAt = this.now()
        this.startClock()
      }
    }
    if (this.clock) {
      // Commands while no screen plays: the time runs on from the new place (a seek), stops (stop/pause) or starts again (play).
      if (!this.state.asset) this.stopClock(false)
      else this.state = { ...this.state, detached: true, status: this.state.playing ? 'playing' : this.state.status === 'ended' ? 'ended' : 'paused' }
    }
    this.emit(this.state)
    return this.state
  }
  report(r: MediaReport): void {
    if (this.clock) return // a late report from the window that has gone
    const next = applyReport(this.state, r)
    if (next === this.state) return
    this.state = next
    this.emit(this.state)
  }

  /** Round 162: the audience screen went away (closed, or its page crashed) while this may be playing: keep the time running. */
  detach(): void {
    if (this.clock || !this.state.asset) return
    this.state = { ...this.state, detached: true }
    this.emit(this.state)
    this.startClock()
  }
  private startClock(): void {
    this.clockAt = this.now()
    if (this.clock) return
    this.clock = setInterval(() => { this.tickClock(); this.emit(this.state) }, 250)
    this.clock.unref?.()
  }
  private tickClock(): void {
    if (!this.clock) return
    const t = this.now()
    this.state = { ...advanceDetached(this.state, t - this.clockAt), detached: true }
    this.clockAt = t
  }
  private stopClock(reattachIt: boolean): void {
    if (!this.clock) return
    this.tickClock()
    clearInterval(this.clock)
    this.clock = null
    this.state = reattachIt ? reattach(this.state) : (() => { const { detached: _d, ...s } = this.state; return s })()
  }

  private readyPages = new Set<number>()
  /**
   * The audience screen says it is ready. A page that was ready before has reloaded (a crash or Ctrl+R): playback never restarts by
   * itself. Round 80: a page that is ready for the first time is a new window, usually opened by the Go Live that also started the
   * video; pausing then left the first video of a service paused on the projector (it played only from the second Go Live on).
   * Round 162: a screen that opens (or comes back from a crash) while the time ran on here carries on at that time.
   */
  onAudienceReady(pageId: number): MediaState {
    const fresh = !this.readyPages.has(pageId)
    this.readyPages.add(pageId)
    if (this.clock) {
      // Round 172: a screen opened together with the video (the first Go Live of a service) shows it from the beginning, as always.
      const together = this.aloneAt !== null && this.now() - this.aloneAt < TOGETHER_MS && this.state.playing
      this.stopClock(true)
      if (together) this.state = { ...this.state, positionMs: 0, seek: { ms: 0, token: this.state.seek?.token ?? 1 } }
      this.emit(this.state)
      return this.state
    }
    if (fresh) return this.state
    return this.onAudienceReload()
  }
  /** Round 81: the audience page crashed; the reload that follows is LeurCast's, not the operator's. Round 162: its time runs on. */
  markCrash(): void { this.detach() }
  /** The audience screen (re)loaded: never restart playback by itself. */
  onAudienceReload(): MediaState {
    this.state = pauseForReload(this.state)
    this.emit(this.state)
    return this.state
  }
  dispose(): void { if (this.clock) clearInterval(this.clock); this.clock = null }
}
