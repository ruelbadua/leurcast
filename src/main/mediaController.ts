import { applyReport, initialMedia, pauseForReload, reduceMedia, resumeAfterCrash } from '@shared/mediaReducer'
import type { MediaCommand, MediaReport, MediaState } from '@shared/types'

/** Authoritative playback state, kept in the main process so it survives audience window reloads. */
export class MediaController {
  private state: MediaState = initialMedia
  private emit: (s: MediaState) => void
  constructor(emit: (s: MediaState) => void) { this.emit = emit }

  get(): MediaState { return this.state }
  dispatch(c: MediaCommand): MediaState {
    this.state = reduceMedia(this.state, c)
    this.emit(this.state)
    return this.state
  }
  report(r: MediaReport): void {
    const next = applyReport(this.state, r)
    if (next === this.state) return
    this.state = next
    this.emit(this.state)
  }
  private readyPages = new Set<number>()
  /**
   * The audience screen says it is ready. A page that was ready before has reloaded (a crash or Ctrl+R): playback never restarts by
   * itself. Round 80: a page that is ready for the first time is a new window, usually opened by the Go Live that also started the
   * video; pausing then left the first video of a service paused on the projector (it played only from the second Go Live on).
   */
  onAudienceReady(pageId: number): MediaState {
    if (!this.readyPages.has(pageId)) { this.readyPages.add(pageId); this.crashed = false; return this.state }
    if (this.crashed) {
      // Round 81: LeurCast reloaded the screen after its page crashed: the video carries on from where it was.
      this.crashed = false
      this.state = resumeAfterCrash(this.state)
      this.emit(this.state)
      return this.state
    }
    return this.onAudienceReload()
  }
  private crashed = false
  /** Round 81: the audience page crashed; the reload that follows is LeurCast's, not the operator's. */
  markCrash(): void { this.crashed = true }
  /** The audience screen (re)loaded: never restart playback by itself. */
  onAudienceReload(): MediaState {
    this.state = pauseForReload(this.state)
    this.emit(this.state)
    return this.state
  }
}
