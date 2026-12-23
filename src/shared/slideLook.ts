import type { BackgroundMedia, Slide, SlideElement, TextFormat } from './types'
import { isSlide } from './validate'
import { cueText } from './countdownItem'

/**
 * Just what it takes to draw a slide small: its background, words or designed objects. The phone remote draws its slide
 * thumbnails from this with the same code that draws the browser output, so a thumbnail looks like the screen.
 */
export interface SlideLook {
  background: string
  media: BackgroundMedia | null
  format?: TextFormat
  text: string
  elements?: SlideElement[]
  alt?: string
  poster?: number // a slide that plays a video (a video item): the video's asset id, shown by its poster picture
}

const LOOK_TEXT = 1200 // a thumbnail never needs more words than this

/** A slide's look, with long words cut (a thumbnail shows only the start anyway). */
export function lookOf(s: Slide): SlideLook {
  const cut = (t: string) => (t.length > LOOK_TEXT ? t.slice(0, LOOK_TEXT) : t)
  if (s.countdown) { const c = countdownLook(s); if (c) return c }
  return {
    background: s.background, media: s.media ?? null, text: cut(s.text),
    ...(s.format ? { format: s.format } : {}),
    ...(s.elements ? { elements: s.elements.map((e) => ({ ...e, text: e.kind === 'web' ? e.text : cut(e.text) })) } : {}),
    ...(s.alt ? { alt: cut(s.alt) } : {}),
    ...(s.action?.type === 'playMedia' && s.action.asset.kind === 'video' ? { poster: s.action.asset.id } : {})
  }
}

/**
 * Round 158: a countdown item draws as the countdown it starts (its caption and length, on its own background colour, motion loop
 * or picture), not as the blank slide under it. Null when the look would not pass the checks (then the plain slide is drawn).
 */
function countdownLook(s: Slide): SlideLook | null {
  const cue = s.countdown
  if (!cue) return null
  const l = cue.look ?? {}
  const bg = typeof l.bgColor === 'string' && /^#[0-9a-f]{6}$/i.test(l.bgColor) ? l.bgColor : '#000000'
  const media: BackgroundMedia | null = typeof l.bgMotion === 'string' && l.bgMotion
    ? { assetId: 0, kind: 'motion', motion: l.bgMotion, dim: typeof l.bgDim === 'number' ? Math.max(0, Math.min(80, l.bgDim)) : 0, fit: 'cover' }
    : typeof l.bgAssetId === 'number' && l.bgAssetId > 0 && l.bgKind !== 'video'
      ? { assetId: l.bgAssetId, kind: 'image', dim: typeof l.bgDim === 'number' ? Math.max(0, Math.min(80, l.bgDim)) : 0, fit: 'cover' }
      : null
  const look: SlideLook = { background: bg, media, text: cueText(cue, 'Countdown'), ...(s.format ? { format: s.format } : {}) }
  return isSlideLook(look) ? look : { background: bg, media: null, text: cueText(cue, 'Countdown') }
}

/** A look as the operator window sent it: checked with the same rules as a slide, so nothing odd reaches a phone. */
export function isSlideLook(x: unknown): x is SlideLook {
  if (typeof x !== 'object' || x === null) return false
  const l = x as Record<string, unknown>
  if (l.poster !== undefined && !(typeof l.poster === 'number' && Number.isInteger(l.poster) && l.poster > 0)) return false
  const keys = Object.keys(l)
  if (keys.some((k) => !['background', 'media', 'format', 'text', 'elements', 'alt', 'poster'].includes(k))) return false
  return isSlide({ id: 'look', text: l.text, background: l.background, media: l.media, ...(l.format !== undefined ? { format: l.format } : {}), ...(l.elements !== undefined ? { elements: l.elements } : {}), ...(l.alt !== undefined ? { alt: l.alt } : {}) })
}
