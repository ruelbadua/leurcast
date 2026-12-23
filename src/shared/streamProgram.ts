import { computeView, initialLive, reduceLive } from './liveReducer'
import type { LiveState, OutputFrame, PropDef, Slide } from './types'
import type { SceneInfo } from './streamScenes'
import { browserStreamTransition } from './streamTransition'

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
 * touches it. Round 143: a video sent to the stream plays there alone, on a clock kept in main (`video`), its sound made by LeurCast
 * in step with that clock as for the audience screen's video. Web pages stay with the audience screen (they are a picture of the
 * audience window): `streamSlideProblem` says so to the operator.
 */
export type StreamProgramMode = 'follow' | 'own'

export interface StreamProgramState {
  mode: StreamProgramMode
  /** The stream's own slide and its black / clear state (a live state of its own). Ignored while following. */
  live: LiveState
  /**
   * Round 143: a video playing on the stream alone, with its clock kept here in main (the audience screen is not playing it, so
   * nothing else reports where it is). The stream page's picture and LeurCast's own decoding of its sound both follow this one clock
   * (shared/videoClock.ts), exactly as they follow the audience screen's video, so they stay in step the same way.
   */
  video?: StreamVideo | null
  /** Round 145: the stream shows the countdown screen (its own; the audience screen may show something else). */
  countdown?: boolean
  /** Round 145: a pre-service scene playing on the stream (shared/streamScenes.ts); the engine in main moves it on. */
  scene?: SceneInfo | null
  revision: number
}

/** The stream's own video: at wall-clock `at` (Date.now ms) it was at `positionMs`, moving on from there while `playing`. */
export interface StreamVideo { assetId: number; title: string; playing: boolean; loop: boolean; positionMs: number; at: number; seekToken: number; durMs: number }

export type StreamVideoOp = 'play' | 'pause' | 'restart' | 'loop'

export type StreamProgramCommand =
  | { type: 'send'; slide: Slide; cut?: boolean; scene?: SceneInfo } // show this slide on the stream only (switches to own); Round 150: scene = (main only) the running scene's step, set in the same change
  | { type: 'follow'; endLive?: boolean } // back to what the audience screen shows (Round 149: endLive = sent by End Live, which leaves a running scene alone)
  | { type: 'black' } // the stream's own slide to black and back (own only)
  | { type: 'video'; op: StreamVideoOp } // the stream's own video: play, pause, from the start, loop on/off
  | { type: 'videoEnded' } // (main only) the stream's own video reached its end
  | { type: 'videoLength'; assetId: number; durMs: number } // (main only) its length, read from the file when the library had none
  | { type: 'countdown'; scene?: SceneInfo } // Round 145: the countdown screen on the stream only (switches to own)
  | { type: 'scene'; id: string } // Round 145: play a saved pre-service scene on the stream (the engine in main runs it)
  | { type: 'stopScene' } // Round 145: stop the scene; the stream keeps what it shows now
  | { type: 'sceneInfo'; scene: SceneInfo | null } // (main only) where the running scene is

/** What the reducer needs besides the command: the time, and a video's length and name (from the media library). */
export interface StreamProgramEnv { now: number; videoInfo?(id: number): { durMs: number; title: string } | null }

/** Where the stream's own video is at `now` (ms). */
export function streamVideoPos(v: StreamVideo, now: number): number {
  let x = v.playing ? v.positionMs + Math.max(0, now - v.at) : v.positionMs
  if (v.durMs > 0) x = v.loop ? x % v.durMs : Math.min(x, v.durMs)
  return Math.max(0, x)
}
/** The stream's own video as the stream page and the stream's sound read it (the same shape as the audience screen's video). */
export function streamVideoMedia(v: StreamVideo | null | undefined, now: number): { assetId: number; playing: boolean; loop: boolean; positionMs: number; seekToken: number; at: number } | null {
  if (!v) return null
  const positionMs = Math.round(streamVideoPos(v, now))
  const ended = !v.loop && v.durMs > 0 && positionMs >= v.durMs
  return { assetId: v.assetId, playing: v.playing && !ended, loop: v.loop, positionMs, seekToken: v.seekToken, at: now }
}
/** Milliseconds until the stream's own video ends (null: it does not end by itself: paused, looping or of unknown length). */
export function streamVideoEndsIn(v: StreamVideo | null | undefined, now: number): number | null {
  if (!v || !v.playing || v.loop || v.durMs <= 0) return null
  return Math.max(0, v.durMs - streamVideoPos(v, now))
}

export const initialStreamProgram: StreamProgramState = { mode: 'follow', live: initialLive, video: null, revision: 0 }

/** The video a slide plays (a media file picked in the library, or a video slide), or null. */
export const slideVideo = (s: Slide): { id: number; title: string } | null => (s.action?.asset.kind === 'video' ? { id: s.action.asset.id, title: s.action.asset.title } : null)

/** Why a slide cannot be shown on the stream alone (null: it can). */
export function streamSlideProblem(s: Slide): string | null {
  if (s.elements?.some((e) => e.kind === 'web')) return 'A web page is shown on the stream as the audience window shows it. To show it on the stream, put it on the audience screen.'
  return null
}

export function reduceStreamProgram(s: StreamProgramState, c: StreamProgramCommand, env: StreamProgramEnv = { now: Date.now() }): StreamProgramState {
  const now = env.now
  const v = s.video ?? null
  switch (c.type) {
    case 'send': {
      if (streamSlideProblem(c.slide)) return s
      const sv = slideVideo(c.slide)
      const info = sv ? env.videoInfo?.(sv.id) : null
      if (sv && !info) return s // not in the media library (any more)
      const live = reduceLive(s.mode === 'own' ? s.live : { ...initialLive, revision: s.live.revision }, { type: 'goLive', slide: c.slide, ...(c.cut ? { cut: true } : {}) })
      const video: StreamVideo | null = sv && info ? { assetId: sv.id, title: info.title || sv.title, playing: true, loop: false, positionMs: 0, at: now, seekToken: (v?.seekToken ?? 0) + 1, durMs: Math.max(0, info.durMs) } : null
      return { mode: 'own', live, video, countdown: false, scene: c.scene ?? s.scene ?? null, revision: s.revision + 1 }
    }
    case 'countdown': {
      if (s.mode === 'own' && s.countdown) return c.scene && c.scene !== s.scene ? { ...s, scene: c.scene, revision: s.revision + 1 } : s
      // Nothing behind the countdown screen (it covers the whole picture). Like sending a slide, it lifts the stream's black.
      const live: LiveState = { ...initialLive, revision: s.live.revision + 1 }
      return { mode: 'own', live, video: null, countdown: true, scene: c.scene ?? s.scene ?? null, revision: s.revision + 1 }
    }
    case 'scene':
    case 'stopScene':
      return s // the engine in main runs scenes
    case 'sceneInfo':
      return (s.scene ?? null) === c.scene ? s : { ...s, scene: c.scene, revision: s.revision + 1 }
    case 'follow':
      return s.mode === 'follow' && !s.scene ? s : { mode: 'follow', live: { ...initialLive, revision: s.live.revision + 1 }, video: null, countdown: false, scene: null, revision: s.revision + 1 }
    case 'black':
      return s.mode === 'own' ? { ...s, live: reduceLive(s.live, { type: 'black' }), revision: s.revision + 1 } : s
    case 'video': {
      if (s.mode !== 'own' || !v) return s
      const pos = streamVideoPos(v, now)
      const atEnd = !v.loop && v.durMs > 0 && pos >= v.durMs
      let nv: StreamVideo
      if (c.op === 'play') nv = v.playing && !atEnd ? v : atEnd ? { ...v, playing: true, positionMs: 0, at: now, seekToken: v.seekToken + 1 } : { ...v, playing: true, positionMs: pos, at: now }
      else if (c.op === 'pause') nv = v.playing ? { ...v, playing: false, positionMs: pos, at: now } : v
      else if (c.op === 'restart') nv = { ...v, playing: true, positionMs: 0, at: now, seekToken: v.seekToken + 1 }
      else nv = { ...v, loop: !v.loop, positionMs: atEnd ? v.durMs : pos, at: now }
      return nv === v ? s : { ...s, video: nv, revision: s.revision + 1 }
    }
    case 'videoLength': {
      if (!v || v.assetId !== c.assetId || v.durMs > 0 || !(c.durMs > 0)) return s
      return { ...s, video: { ...v, durMs: c.durMs }, revision: s.revision + 1 }
    }
    case 'videoEnded': {
      if (!v || !v.playing || v.loop || v.durMs <= 0 || streamVideoPos(v, now) < v.durMs) return s
      return { ...s, video: { ...v, playing: false, positionMs: v.durMs, at: now }, revision: s.revision + 1 }
    }
  }
}

/** What the stream's page draws in place of the audience frame (null while following). */
export interface StreamOwn { frame: OutputFrame; revision: number; cut: boolean; label: string; lyrics: string; media: ReturnType<typeof streamVideoMedia>; countdown?: boolean
  /** Round 149: a scene's next video (library id), loaded by the stream page before it plays. */
  nextVideo?: number
  /** Round 150: the running scene's step ("<scene id>:<step>") and the transition into it, when the step has its own. */
  step?: string
  stepTransition?: import('./streamTransition').StreamTransition }

export function streamOwnOf(s: StreamProgramState, lyricsOf: (f: OutputFrame) => string, now = Date.now()): StreamOwn | null {
  if (s.mode !== 'own') return null
  const frame = computeView(s.live)
  return { frame, revision: s.revision, cut: s.live.cut, label: s.countdown ? 'Countdown' : s.live.current?.label ?? '', lyrics: s.countdown ? '' : lyricsOf(frame), media: streamVideoMedia(s.video, now), ...(s.countdown ? { countdown: true } : {}), ...(s.scene?.nextVideo !== undefined ? { nextVideo: s.scene.nextVideo } : {}), ...(s.scene ? { step: `${s.scene.id}:${s.scene.step}` } : {}), ...(s.scene?.transition ? { stepTransition: browserStreamTransition(s.scene.transition) } : {}) }
}

/** One line for the operator: what the stream shows now. */
/** Round 144: what a phone, the Control API and Companion see of the stream's own content. */
export function remoteStreamContent(s: StreamProgramState, now: number): import('./remote').RemoteStreamContent {
  const v = s.mode === 'own' ? s.video ?? null : null
  return {
    mode: s.mode, black: s.mode === 'own' && s.live.black, label: s.mode !== 'own' ? '' : s.live.black ? 'black (its own content)' : s.scene ? `${s.scene.name}: ${s.scene.label}`.slice(0, 120) : s.countdown ? 'Countdown screen' : streamProgramLabel(s).replace(/^Stream (shows its own content|plays its own video|): ?/, '').replace(/^Stream: /, ''),
    video: v ? { title: v.title, playing: v.playing, loop: v.loop, positionMs: Math.round(streamVideoPos(v, now)), durationMs: v.durMs } : null,
    ...(s.mode === 'own' && s.countdown ? { countdown: true } : {}),
    ...(s.scene ? { scene: { id: s.scene.id, name: s.scene.name, step: s.scene.step, steps: s.scene.steps, label: s.scene.label } } : {})
  }
}

/** Round 144: a phone or Control API request on the stream's own content, as a stream program command; an Error says why not. */
export function streamContentCommand(op: import('./remote').StreamContentOp, s: StreamProgramState): StreamProgramCommand | Error {
  if (op === 'follow') return { type: 'follow' }
  if (op === 'countdown') return { type: 'countdown' }
  if (op === 'stopScene') return s.scene ? { type: 'stopScene' } : new Error('No scene is playing on the stream.')
  if (s.mode !== 'own') return new Error('The stream follows the audience screen. Send something to the stream first.')
  if (op === 'black') return { type: 'black' }
  if (!s.video) return new Error('The stream is not playing a video of its own.')
  if (op === 'playPause') return { type: 'video', op: s.video.playing ? 'pause' : 'play' }
  return { type: 'video', op }
}

export function streamProgramLabel(s: StreamProgramState): string {
  if (s.mode === 'follow') return 'Stream follows the audience screen'
  if (s.live.black) return 'Stream: black (its own content)'
  if (s.scene) return `Stream plays the scene "${s.scene.name}": ${s.scene.label.slice(0, 60)}`
  if (s.countdown) return 'Stream shows the countdown screen (its own)'
  if (s.video) return `Stream plays its own video: ${s.video.title.slice(0, 60)}`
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
