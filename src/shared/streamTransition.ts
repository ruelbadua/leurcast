/**
 * Round 149 (user: "Add professional and smooth transition effects when switching between different camera layouts and positions,
 * camera to slides and slides to camera, different camera sources, other presentation and streaming scenes … Fade, Crossfade, Cut
 * and other professional transitions, with configurable transition durations … no black screens, flickering, audio interruptions
 * or dropped frames").
 *
 * The stream's program transition: how the stream page goes from one picture to the next when the program itself changes (the
 * camera comes or goes, the camera layout or the camera changes, the stream layout changes, the stream starts or stops showing its
 * own content, a scene moves to its next step, one video follows another). The words on a slide keep the slide's own transition.
 *
 * How it stays clean (pages.ts, PROGRAM_TRANSITION_JS): the old picture is copied (the slides as they are, every video and camera
 * as its last picture) into a layer over the program, the new program is put in place under it at once, and only that copy moves
 * or fades away. Nothing is ever taken away before its replacement is there: a video that is still loading, or a camera still
 * opening, keeps the old picture on top until it shows its first picture. The sound is not touched (it is mixed apart from the
 * picture), and the encoder keeps getting its pictures at the same pace (the page only animates).
 */
export type StreamTransitionType = 'cut' | 'crossfade' | 'dip' | 'move' | 'slide' | 'wipe' | 'zoom'
export interface StreamTransition { type: StreamTransitionType; ms: number }

export const STREAM_TRANSITIONS: { id: StreamTransitionType; label: string; hint: string }[] = [
  { id: 'crossfade', label: 'Crossfade', hint: 'The new picture fades in over the old one (a dissolve). The usual choice.' },
  { id: 'move', label: 'Move', hint: 'Camera and slides glide to their new places and sizes; anything new fades in.' },
  { id: 'dip', label: 'Fade through black', hint: 'The old picture fades to black, the new one fades up from black.' },
  { id: 'cut', label: 'Cut', hint: 'Straight to the new picture, without an effect.' },
  { id: 'slide', label: 'Slide', hint: 'The old picture slides away to the left, uncovering the new one.' },
  { id: 'wipe', label: 'Wipe', hint: 'An edge sweeps from left to right, uncovering the new picture.' },
  { id: 'zoom', label: 'Zoom', hint: 'The old picture grows a little and fades away.' }
]
export const STREAM_TRANSITION_MIN_MS = 100
export const STREAM_TRANSITION_MAX_MS = 3000
export const DEFAULT_STREAM_TRANSITION: StreamTransition = { type: 'crossfade', ms: 500 }

const TYPES = new Set<string>(STREAM_TRANSITIONS.map((t) => t.id))
export function isStreamTransition(x: unknown): x is StreamTransition {
  if (typeof x !== 'object' || x === null) return false
  const t = x as Record<string, unknown>
  return typeof t.type === 'string' && TYPES.has(t.type) && typeof t.ms === 'number' && Number.isFinite(t.ms) && t.ms >= 0 && t.ms <= STREAM_TRANSITION_MAX_MS
}
/** The transition as the stream page uses it (a broken or missing setting is the default; Cut has no length). */
export function browserStreamTransition(x: unknown): StreamTransition {
  if (!isStreamTransition(x)) return { ...DEFAULT_STREAM_TRANSITION }
  if (x.type === 'cut') return { type: 'cut', ms: 0 }
  return { type: x.type, ms: Math.round(Math.max(STREAM_TRANSITION_MIN_MS, Math.min(STREAM_TRANSITION_MAX_MS, x.ms))) }
}

/**
 * What the program shows, as far as a program transition is concerned (the stream page keeps one of these, see pages.ts): a change
 * of any part starts a transition. Slides changing inside the same program are not in it (they use the slide's own transition).
 */
export interface ProgramKey {
  /** The camera on the program: its device and its place (x,y,w,h in %), or '' when no camera is shown. */
  camera: string
  /** The camera's stream (a new stream: another camera, or the same one opened again). */
  camStream: string
  /** The full-screen video's asset id, or ''. */
  video: string
  /** The stream layout ('' when off). */
  layout: string
  /** 'own' while the stream shows its own content (a scene, Send to stream), 'follow' while it follows the audience screen. */
  source: string
  /** The countdown screen is shown. */
  countdown: string
  /**
   * Round 150: the running scene's step ("<scene>:<step>") while that step has a transition of its own, else '' or missing. So a
   * step with its own transition gets it also when only the slide changes (slides otherwise keep the slide's own transition).
   */
  step?: string
}
/**
 * Which effect a change of the program gets (null: nothing changed, or the first picture). Self-contained: the stream page runs this
 * very function (pages.ts puts its source in the page), so the rules are tested here once.
 *  - Cut (or no length) is always a cut.
 *  - Move: the same camera moving to another place or size, or another stream layout (the program box glides). It is used for
 *    such changes when the setting is Move or Crossfade (a crossfade between two places of the same live camera shows it twice).
 *    A Move setting gives the other changes a crossfade (they have nothing to glide).
 *  - Everything else: the setting.
 */
export function effectFor(t: StreamTransition, a: ProgramKey | null, b: ProgramKey): StreamTransitionType | null {
  if (!a) return null
  const keys: (keyof ProgramKey)[] = ['camera', 'camStream', 'video', 'layout', 'source', 'countdown', 'step']
  const changed = keys.filter((k) => (a[k] ?? '') !== (b[k] ?? ''))
  if (changed.length === 0) return null
  if (t.type === 'cut' || !(t.ms > 0)) return 'cut'
  const sameCam = (x: string, y: string): boolean => x !== '' && y !== '' && x.split('#')[0] === y.split('#')[0]
  const glide = changed.every((k) => k === 'layout' || (k === 'camera' && sameCam(a.camera, b.camera)))
  if (glide && (t.type === 'move' || t.type === 'crossfade')) return 'move'
  return t.type === 'move' ? 'crossfade' : t.type
}
