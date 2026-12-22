import { computeView, initialLive, reduceLive } from './liveReducer'
import type { LiveState, OutputFrame, PropDef, Slide } from './types'

/**
 * Round 142: what the stream shows, independently of the audience screen.
 *
 * - **follow** (the default, and what LeurCast always did): the stream, the feed for OBS and vMix and the recording show exactly
 *   what the audience screen shows.
 * - **own**: they show a slide of their own (an announcement, a countdown, a promo picture, a motion loop), sent with "Send to
 *   stream", while the audience screen goes on with the service. Nothing the operator does on the audience screen changes it,
 *   and nothing sent to the stream reaches the audience, stage or phone.
 *
 * The stream's own slide is kept in a separate live state, changed by its own commands only; `goLive` on the audience never
 * touches it. Videos and web pages stay with the audience screen for now: a video's sound is made on the stream's clock from the
 * audience screen's playback (Rounds 130-136), and web pages are mirrored from the audience window, so neither can be shown
 * independently without its own player. `streamSlideProblem` says so to the operator instead of sending a picture without sound.
 */
export type StreamProgramMode = 'follow' | 'own'

export interface StreamProgramState {
  mode: StreamProgramMode
  /** The stream's own slide and its black / clear state (a live state of its own). Ignored while following. */
  live: LiveState
  revision: number
}

export type StreamProgramCommand =
  | { type: 'send'; slide: Slide; cut?: boolean } // show this slide on the stream only (switches to own)
  | { type: 'follow' } // back to what the audience screen shows
  | { type: 'black' } // the stream's own slide to black and back (own only)

export const initialStreamProgram: StreamProgramState = { mode: 'follow', live: initialLive, revision: 0 }

/** Why a slide cannot be shown on the stream alone (null: it can). */
export function streamSlideProblem(s: Slide): string | null {
  if (s.media?.kind === 'video' || s.action?.asset.kind === 'video') return 'A video plays on the stream from the audience screen (its sound is made in step with it). To show it on the stream, play it on the audience screen, or turn the stream back to Follow audience.'
  if (s.elements?.some((e) => e.kind === 'web')) return 'A web page is shown on the stream as the audience window shows it. To show it on the stream, put it on the audience screen.'
  return null
}

export function reduceStreamProgram(s: StreamProgramState, c: StreamProgramCommand): StreamProgramState {
  switch (c.type) {
    case 'send': {
      if (streamSlideProblem(c.slide)) return s
      const live = reduceLive(s.mode === 'own' ? s.live : { ...initialLive, revision: s.live.revision }, { type: 'goLive', slide: c.slide, ...(c.cut ? { cut: true } : {}) })
      return { mode: 'own', live, revision: s.revision + 1 }
    }
    case 'follow':
      return s.mode === 'follow' ? s : { mode: 'follow', live: { ...initialLive, revision: s.live.revision + 1 }, revision: s.revision + 1 }
    case 'black':
      return s.mode === 'own' ? { ...s, live: reduceLive(s.live, { type: 'black' }), revision: s.revision + 1 } : s
  }
}

/** What the stream's page draws in place of the audience frame (null while following). */
export interface StreamOwn { frame: OutputFrame; revision: number; cut: boolean; label: string; lyrics: string }

export function streamOwnOf(s: StreamProgramState, lyricsOf: (f: OutputFrame) => string): StreamOwn | null {
  if (s.mode !== 'own') return null
  const frame = computeView(s.live)
  return { frame, revision: s.revision, cut: s.live.cut, label: s.live.current?.label ?? '', lyrics: lyricsOf(frame) }
}

/** One line for the operator: what the stream shows now. */
export function streamProgramLabel(s: StreamProgramState): string {
  if (s.mode === 'follow') return 'Stream follows the audience screen'
  if (s.live.black) return 'Stream: black (its own content)'
  const l = s.live.current?.label || s.live.current?.text.split('\n')[0] || 'a slide'
  return `Stream shows its own content: ${l.slice(0, 60)}`
}

/**
 * Round 142: where a prop (logo, text, clock, timer, lower third, scoreboard, announcement loop) shows. Missing = both, as before.
 * "stream" props are the stream's graphics: a logo or service information over the stream, the feed for OBS and vMix and the
 * recording, never on the projector; "audience" props stay off the stream.
 */
export type PropTarget = 'both' | 'audience' | 'stream'
export const isPropTarget = (x: unknown): x is PropTarget => x === 'both' || x === 'audience' || x === 'stream'
export const propShowsOn = (p: Pick<PropDef, 'target'>, output: 'audience' | 'stream'): boolean => !p.target || p.target === 'both' || p.target === output
