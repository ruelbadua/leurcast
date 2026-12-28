import { dropExpired, initialOverlay, nextExpiry, reduceOverlay } from '@shared/overlays'
import type { OverlayCommand, OverlayState } from '@shared/types'

/**
 * Timers, messages and props live in the main process, so they keep running if a window reloads.
 * Round 227: during a rehearsal there are two of them. `get()` is what the operator practises with; `forAudience()` is what the
 * screens had when the rehearsal began, and it goes on by itself (a countdown keeps counting, a message still leaves at its time).
 */
export class OverlayController {
  private state: OverlayState = initialOverlay
  private kept: OverlayState | null = null
  private emit: (s: OverlayState) => void
  private expiry: ReturnType<typeof setTimeout> | null = null
  constructor(emit: (s: OverlayState) => void) { this.emit = emit }

  get(): OverlayState { return this.state }
  /** What the audience sees. The revision is the one of `get()`, so a screen that changes from one to the other never skips it. */
  forAudience(): OverlayState { return this.kept ? { ...this.kept, revision: this.state.revision } : this.state }

  /** `real`: also for the audience while the operator practises (the countdown of the service starts by itself). */
  dispatch(c: OverlayCommand, now = Date.now(), real = false): OverlayState {
    if (c.type === 'practiceScreen' && !this.kept) return this.state
    let next = reduceOverlay(this.state, c, now)
    if (real && this.kept) {
      this.kept = reduceOverlay(this.kept, c, now)
      const { screen: _practised, ...rest } = next
      next = { ...rest, revision: this.state.revision + 1 }
    }
    this.put(next)
    return this.state
  }

  /** A rehearsal starts (the audience keeps what it has) or ends (everything is as it was; what was practised is gone). */
  practise(on: boolean): void {
    if (on) { this.kept ??= this.state; return }
    if (!this.kept) return
    const back = { ...this.kept, revision: this.state.revision + 1 }
    this.kept = null
    this.put(back)
  }

  private put(next: OverlayState): void {
    if (next === this.state) return
    this.state = next
    this.emit(next)
    this.scheduleExpiry()
  }

  /** Round 74: a message with "hide after" really leaves the state at its time, so every output (phone, browser, stage) redraws. */
  private scheduleExpiry(): void {
    if (this.expiry) { clearTimeout(this.expiry); this.expiry = null }
    const times = [nextExpiry(this.state), this.kept && nextExpiry(this.kept)].filter((t): t is number => t !== null)
    if (!times.length) return
    this.expiry = setTimeout(() => {
      this.expiry = null
      const now = Date.now(), next = dropExpired(this.state, now), kept = this.kept && dropExpired(this.kept, now)
      if (next !== this.state || kept !== this.kept) {
        this.kept = kept
        this.state = next === this.state ? { ...next, revision: next.revision + 1 } : next
        this.emit(this.state)
      }
      this.scheduleExpiry()
    }, Math.max(0, Math.min(...times) - Date.now()) + 20)
    this.expiry.unref?.()
  }
}
