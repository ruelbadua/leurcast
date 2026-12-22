import { initialStreamProgram, reduceStreamProgram, streamSlideProblem, type StreamProgramCommand, type StreamProgramState } from '@shared/streamProgram'
import { isSlide } from '@shared/validate'

/** Round 142: checks a command from the operator window (anything else is refused). */
export function parseStreamProgramCommand(x: unknown): StreamProgramCommand | null {
  if (typeof x !== 'object' || x === null) return null
  const c = x as Record<string, unknown>
  if (c.type === 'follow' || c.type === 'black') return { type: c.type }
  if (c.type === 'send' && isSlide(c.slide) && (c.cut === undefined || typeof c.cut === 'boolean')) return c.cut ? { type: 'send', slide: c.slide, cut: true } : { type: 'send', slide: c.slide }
  return null
}

/**
 * Round 142: the stream's own content (see shared/streamProgram.ts), kept in the main process next to the audience's live state and
 * changed only by its own commands. It is not saved: after a restart the stream follows the audience screen, as it always did.
 */
export class StreamProgramEngine {
  private state: StreamProgramState = initialStreamProgram
  constructor(private onChange: (s: StreamProgramState, before: StreamProgramState) => void) {}
  get(): StreamProgramState { return this.state }
  /** Applies a command. A slide the stream cannot show alone throws the reason, for the operator. */
  dispatch(c: StreamProgramCommand): StreamProgramState {
    if (c.type === 'send') { const why = streamSlideProblem(c.slide); if (why) throw new Error(why) }
    const before = this.state
    this.state = reduceStreamProgram(this.state, c)
    if (this.state !== before) this.onChange(this.state, before)
    return this.state
  }
}
