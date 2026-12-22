import { initialStreamProgram, reduceStreamProgram, slideVideo, streamSlideProblem, streamVideoEndsIn, type StreamProgramCommand, type StreamProgramState } from '@shared/streamProgram'
import { isSlide } from '@shared/validate'

/** Round 142: checks a command from the operator window (anything else is refused). */
export function parseStreamProgramCommand(x: unknown): StreamProgramCommand | null {
  if (typeof x !== 'object' || x === null) return null
  const c = x as Record<string, unknown>
  if (c.type === 'follow' || c.type === 'black') return { type: c.type }
  if (c.type === 'video' && (c.op === 'play' || c.op === 'pause' || c.op === 'restart' || c.op === 'loop')) return { type: 'video', op: c.op }
  if (c.type === 'send' && isSlide(c.slide) && (c.cut === undefined || typeof c.cut === 'boolean')) return c.cut ? { type: 'send', slide: c.slide, cut: true } : { type: 'send', slide: c.slide }
  return null // 'videoEnded' only ever comes from the engine's own timer
}

export interface StreamProgramDeps {
  onChange(s: StreamProgramState, before: StreamProgramState): void
  /** Round 143: a video's length and name from the media library (null: not there, or deleted). */
  videoInfo?(id: number): { durMs: number; title: string } | null
  now?(): number
  /** Round 143: a video's length read from its file (ms, 0 when unknown), for a video the library has no length for yet. */
  probeLength?(id: number): Promise<number>
}

/**
 * Round 142: the stream's own content (see shared/streamProgram.ts), kept in the main process next to the audience's live state and
 * changed only by its own commands. It is not saved: after a restart the stream follows the audience screen, as it always did.
 * Round 143: it also keeps the clock of a video playing on the stream alone, and ends it on time (a timer, as nothing else plays it).
 */
export class StreamProgramEngine {
  private state: StreamProgramState = initialStreamProgram
  private endTimer: ReturnType<typeof setTimeout> | null = null
  private d: StreamProgramDeps
  constructor(d: StreamProgramDeps | ((s: StreamProgramState, before: StreamProgramState) => void)) {
    this.d = typeof d === 'function' ? { onChange: d } : d
  }
  get(): StreamProgramState { return this.state }
  private now(): number { return this.d.now?.() ?? Date.now() }
  /** Applies a command. A slide the stream cannot show alone throws the reason, for the operator. */
  dispatch(c: StreamProgramCommand): StreamProgramState {
    if (c.type === 'send') {
      const why = streamSlideProblem(c.slide); if (why) throw new Error(why)
      const v = slideVideo(c.slide)
      if (v && !this.d.videoInfo?.(v.id)) throw new Error(`The video "${v.title}" is not in the media library any more.`)
    }
    const before = this.state
    this.state = reduceStreamProgram(this.state, c, { now: this.now(), videoInfo: this.d.videoInfo })
    if (this.state !== before) {
      this.armEnd(); this.d.onChange(this.state, before)
      const v = this.state.video
      if (c.type === 'send' && v && v.durMs <= 0 && this.d.probeLength) {
        const id = v.assetId
        void this.d.probeLength(id).then((ms) => { if (ms > 0) this.dispatch({ type: 'videoLength', assetId: id, durMs: ms }) }).catch(() => {})
      }
    }
    else if (c.type === 'videoEnded') this.armEnd() // woke a moment early: wait for the rest
    return this.state
  }
  private armEnd(): void {
    if (this.endTimer) { clearTimeout(this.endTimer); this.endTimer = null }
    const ms = streamVideoEndsIn(this.state.video, this.now())
    if (ms === null) return
    this.endTimer = setTimeout(() => { this.endTimer = null; this.dispatch({ type: 'videoEnded' }) }, ms + 20)
    this.endTimer.unref?.()
  }
  dispose(): void { if (this.endTimer) clearTimeout(this.endTimer); this.endTimer = null }
}
