import type { Slide } from './types'
import { isStreamTransition, type StreamTransition } from './streamTransition'
import { isMotionId } from './motionLoops'

/**
 * Round 145: pre-service scenes. A scene is a saved rotation the stream plays on its own while the audience screen shows something
 * else: the countdown screen for a while, a promo video to its end, the slides of a presentation (announcements) a few seconds
 * each, then round again. It runs on the stream program (shared/streamProgram.ts), so the stream, the feed for OBS and vMix and the
 * recording show it and nothing reaches the projector, the stage or phones' audience view.
 *
 * It stops when the operator sends something else to the stream, presses Follow audience or Stop scene, and, when the scene asks
 * for it, by itself when the countdown reaches zero: the stream then follows the audience screen, ready for the service.
 */
export type StreamSceneItem =
  | { kind: 'countdown'; seconds: number; transition?: StreamTransition }
  | { kind: 'video'; assetId: number; title: string; times?: number; transition?: StreamTransition }
  | { kind: 'slides'; presentationId: number; title: string; seconds: number; transition?: StreamTransition }
  | { kind: 'picture'; assetId: number; title: string; seconds: number; transition?: StreamTransition }
  | { kind: 'loop'; motion: string; title: string; seconds: number; transition?: StreamTransition }
/*
 * Round 150 (user: "Add configurable transitions for each individual step within a scene"): `transition` is how the stream goes
 * INTO this step (and, for slides, from one of its slides to the next). Missing: the stream's own transition (stream bar).
 * Round 174: a single picture or motion loop is a step by itself (no presentation needed), and a video may play several times
 * (`times`; missing: once).
 */

export interface StreamScene {
  id: string
  name: string
  items: StreamSceneItem[]
  /** When the countdown screen's countdown reaches zero, stop the scene and let the stream follow the audience screen. */
  followAtZero: boolean
  /**
   * Round 148: the saved stream layout (shared/streamLayout.ts) the stream uses while the scene plays, 'off' for none; absent: the
   * layout is left as it is.
   */
  layout?: string
  /** Round 148: the stream layout to use when the scene ends (stopped, other content sent, or the countdown at zero), or 'off'. */
  endLayout?: string
}

/** Round 148: a scene's layout choice: a saved layout's id, or 'off'. */
export const SCENE_LAYOUT_OFF = 'off'
const layoutRef = (x: unknown): boolean => x === undefined || (typeof x === 'string' && /^[a-z0-9-]{1,40}$/i.test(x))
/** What a scene's layout choice does: undefined (leave the layout), null (no layout), or a saved layout's id. */
export function sceneLayoutTarget(v: string | undefined): string | null | undefined {
  return v === undefined ? undefined : v === SCENE_LAYOUT_OFF ? null : v
}

export const MAX_STREAM_SCENES = 20
export const MAX_SCENE_ITEMS = 30
export const SCENE_SECONDS = { min: 3, max: 3600 } as const
export const DEFAULT_SCENE_SECONDS = { countdown: 30, slides: 8, picture: 10, loop: 30 } as const
export const MAX_VIDEO_TIMES = 20

const text = (x: unknown, max: number): x is string => typeof x === 'string' && x.length <= max && !/[\u0000-\u001f\u007f]/.test(x)
const id = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x) && x > 0 && x <= Number.MAX_SAFE_INTEGER
const secs = (x: unknown): boolean => typeof x === 'number' && Number.isInteger(x) && x >= SCENE_SECONDS.min && x <= SCENE_SECONDS.max

export function isStreamSceneItem(x: unknown): x is StreamSceneItem {
  if (typeof x !== 'object' || x === null) return false
  const o = x as Record<string, unknown>
  if (o.transition !== undefined && !isStreamTransition(o.transition)) return false
  const n = Object.keys(o).length - (o.transition !== undefined ? 1 : 0)
  if (o.kind === 'countdown') return secs(o.seconds) && n === 2
  if (o.kind === 'video') {
    if (o.times !== undefined && !(typeof o.times === 'number' && Number.isInteger(o.times) && o.times >= 1 && o.times <= MAX_VIDEO_TIMES)) return false
    return id(o.assetId) && text(o.title, 200) && n === (o.times !== undefined ? 4 : 3)
  }
  if (o.kind === 'picture') return id(o.assetId) && text(o.title, 200) && secs(o.seconds) && n === 4
  if (o.kind === 'loop') return isMotionId(o.motion) && text(o.title, 200) && secs(o.seconds) && n === 4
  if (o.kind === 'slides') return id(o.presentationId) && text(o.title, 200) && secs(o.seconds) && n === 4
  return false
}

export function isStreamScene(x: unknown): x is StreamScene {
  if (typeof x !== 'object' || x === null) return false
  const o = x as Record<string, unknown>
  return typeof o.id === 'string' && /^[a-z0-9-]{1,40}$/i.test(o.id) && text(o.name, 80) && o.name.trim().length > 0 &&
    Array.isArray(o.items) && o.items.length <= MAX_SCENE_ITEMS && o.items.every(isStreamSceneItem) && typeof o.followAtZero === 'boolean' &&
    layoutRef(o.layout) && layoutRef(o.endLayout)
}

export function isStreamScenes(x: unknown): x is StreamScene[] {
  return Array.isArray(x) && x.length <= MAX_STREAM_SCENES && x.every(isStreamScene) && new Set(x.map((s: StreamScene) => s.id)).size === x.length
}

/** One step of a running scene: a slide for some seconds, a video until it ends, or the countdown screen for some seconds. */
export type SceneStep =
  | { kind: 'slide'; slide: Slide; ms: number; label: string; transition?: StreamTransition }
  | { kind: 'video'; slide: Slide; label: string; times?: number; transition?: StreamTransition }
  | { kind: 'countdown'; ms: number; label: string; transition?: StreamTransition }

/** What the operator, phones, the Control API and Companion see of a running scene. */
export interface SceneInfo { id: string; name: string; step: number; steps: number; label: string; followAtZero: boolean; note?: string
  /** Round 149: the library video of the step after this one, so the stream page can load it before it is needed. */
  nextVideo?: number
  /** Round 150: the transition into this step (its item's own), when it has one. */
  transition?: StreamTransition }

/** A slide that plays a library video on the stream (the same shape as a video picked in the media library). */
export function videoSlide(assetId: number, title: string): Slide {
  return { id: `scene-video-${assetId}`, text: '', background: '#000000', action: { type: 'playMedia', asset: { id: assetId, kind: 'video', title } }, label: title }
}

/** Round 174: a slide that is only a picture, or only a motion loop, filling the stream (as a slide's background shows it). */
export function pictureSlide(assetId: number, title: string): Slide {
  return { id: `scene-picture-${assetId}`, text: '', background: '#000000', media: { assetId, kind: 'image', dim: 0, fit: 'contain' }, label: title }
}
export function loopSlide(motion: string, title: string): Slide {
  return { id: `scene-loop-${motion}`, text: '', background: '#000000', media: { assetId: 0, kind: 'motion', motion, dim: 0, fit: 'cover' }, label: title }
}

export interface SceneResolver {
  /** The slides of a presentation, ready to show (null: it is gone). */
  slides(presentationId: number): Slide[] | null
  /** A video's name from the media library (null: not there any more). */
  video(assetId: number): { title: string } | null
  /** Round 174: a picture's name from the media library (null: not there any more). */
  picture?(assetId: number): { title: string } | null
  /** Round 174: whether a motion loop (built in, imported or an own design) is still there. */
  loop?(motion: string): boolean
  /** Why a slide cannot be shown on the stream alone (shared/streamProgram streamSlideProblem). */
  problem(slide: Slide): string | null
}

/**
 * The steps a scene plays, in order. Items that cannot play are left out and named in `skipped` (a deleted presentation or video,
 * a web page, which shows on the stream only as the audience window shows it).
 */
export function sceneSteps(scene: StreamScene, r: SceneResolver): { steps: SceneStep[]; skipped: string[] } {
  const steps: SceneStep[] = []
  const skipped: string[] = []
  for (const it of scene.items) {
    const tr = it.transition ? { transition: it.transition } : {}
    if (it.kind === 'countdown') { steps.push({ kind: 'countdown', ms: it.seconds * 1000, label: 'Countdown', ...tr }); continue }
    if (it.kind === 'video') {
      const v = r.video(it.assetId)
      if (!v) { skipped.push(`the video "${it.title}" (not in the media library)`); continue }
      steps.push({ kind: 'video', slide: videoSlide(it.assetId, v.title || it.title), label: v.title || it.title, ...(it.times && it.times > 1 ? { times: it.times } : {}), ...tr })
      continue
    }
    if (it.kind === 'picture') {
      const p = r.picture?.(it.assetId)
      if (!p) { skipped.push(`the picture "${it.title}" (not in the media library)`); continue }
      steps.push({ kind: 'slide', slide: pictureSlide(it.assetId, p.title || it.title), ms: it.seconds * 1000, label: p.title || it.title, ...tr })
      continue
    }
    if (it.kind === 'loop') {
      if (r.loop && !r.loop(it.motion)) { skipped.push(`the motion loop "${it.title}" (deleted)`); continue }
      steps.push({ kind: 'slide', slide: loopSlide(it.motion, it.title), ms: it.seconds * 1000, label: it.title, ...tr })
      continue
    }
    const slides = r.slides(it.presentationId)
    if (!slides) { skipped.push(`"${it.title}" (the presentation is gone)`); continue }
    let n = 0
    slides.forEach((s, i) => {
      if (r.problem(s)) return
      n++
      steps.push({ kind: 'slide', slide: s, ms: it.seconds * 1000, label: `${it.title} ${i + 1}/${slides.length}`, ...tr })
    })
    if (n < slides.length) skipped.push(n === 0 ? `"${it.title}" (nothing on it can show on the stream alone)` : `${slides.length - n} slide(s) of "${it.title}" with a web page`)
  }
  return { steps, skipped }
}

/** A new, empty scene with a name not yet used. */
export function newScene(existing: readonly StreamScene[], idOf: () => string): StreamScene {
  let n = existing.length + 1
  while (existing.some((s) => s.name === `Pre-service ${n}`)) n++
  return { id: idOf(), name: `Pre-service ${n}`, items: [{ kind: 'countdown', seconds: DEFAULT_SCENE_SECONDS.countdown }], followAtZero: true }
}

/** One line about an item, for the editor and the phone. */
export function sceneItemLabel(it: StreamSceneItem): string {
  if (it.kind === 'countdown') return `Countdown screen, ${it.seconds} s`
  if (it.kind === 'video') return `Video: ${it.title} (${it.times && it.times > 1 ? `${it.times} times` : 'to its end'})`
  if (it.kind === 'picture') return `Picture: ${it.title}, ${it.seconds} s`
  if (it.kind === 'loop') return `Motion loop: ${it.title}, ${it.seconds} s`
  return `Slides: ${it.title}, ${it.seconds} s each`
}
