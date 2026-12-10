import { dropExpired, initialOverlay, nextExpiry, reduceOverlay } from '@shared/overlays'
import type { OverlayCommand, OverlayState } from '@shared/types'

/** Timers, messages and props live in the main process, so they keep running if a window reloads. */
export class OverlayController {
  private state: OverlayState = initialOverlay
  private emit: (s: OverlayState) => void
  private expiry: ReturnType<typeof setTimeout> | null = null
  constructor(emit: (s: OverlayState) => void) { this.emit = emit }

  get(): OverlayState { return this.state }
  dispatch(c: OverlayCommand, now = Date.now()): OverlayState {
    const next = reduceOverlay(this.state, c, now)
    if (next !== this.state) {
      this.state = next
      this.emit(next)
      this.scheduleExpiry()
    }
    return this.state
  }

  /** Round 74: a message with "hide after" really leaves the state at its time, so every output (phone, browser, stage) redraws. */
  private scheduleExpiry(): void {
    if (this.expiry) { clearTimeout(this.expiry); this.expiry = null }
    const at = nextExpiry(this.state)
    if (at === null) return
    this.expiry = setTimeout(() => {
      this.expiry = null
      const next = dropExpired(this.state, Date.now())
      if (next !== this.state) { this.state = next; this.emit(next) }
      this.scheduleExpiry()
    }, Math.max(0, at - Date.now()) + 20)
    this.expiry.unref?.()
  }
}
