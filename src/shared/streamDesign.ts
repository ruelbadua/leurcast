import { effectLayers, motionLayers } from './motionLoops'
import { designVideoSig } from './loopVideo'
import { designFilter, motionAssetId, retime, svgMotion, swapColors, USER_ID, type MotionDesign } from './motionDesigns'

/**
 * Round 124: an operator's own motion design (u-…, made in the motion loop editor) as the stream page and OBS/vMix browser sources
 * draw it. Those pages are plain HTML without the app's design list, so before this round a song or slide with an own design showed
 * only the slide colour in the live stream and the recording while the audience screen showed the design. Everything the page needs
 * is worked out here, the same way the audience screen draws it (renderer MotionDesignView DesignedLoop): the base loop with its
 * new colours and speed, the colour filter, mirror, the slow zoom and the extra moving layer.
 */
export interface StreamDesign {
  id: string
  /** Changes when the design's colours or speed change, so the page loads the new picture. */
  v: string
  /** CSS filter for hue, colourfulness and lightness ('' when unchanged). */
  filter: string
  mirror: boolean
  /** Length of one slow zoom in seconds, 0 for none. */
  zoomSec: number
  /** The extra moving layer (stars, rays, snow…) as CSS for one div each, already at the design's speed. */
  over: string[]
  /**
   * The base loop: a layered loop (CSS, colours and speed applied), a built-in moving picture by id, or an imported loop by asset
   * id. `changed` means the picture needs the design's colours or speed, which the page fetches from /motion-design/<id>.svg.
   */
  base: { layers: { root: string; layers: string[] } } | { svg: string; changed: boolean } | { asset: number; changed: boolean } | null
  /**
   * Round 165: what the design looks like in a made loop video (designVideoSig), for a design on a built-in moving picture. The page
   * plays the design's video only while the video's own `sig` is this, so an edited design is never shown from its old video.
   */
  vs?: string
}

export function streamDesign(d: MotionDesign): StreamDesign {
  const changed = !!(d.colors && Object.keys(d.colors).length) || d.speed !== 100
  const l = motionLayers(d.base)
  const f = (x: string): string => retime(swapColors(x, d.colors), d.speed)
  const asset = motionAssetId(d.base)
  return {
    id: d.id,
    v: `${d.speed}-${Object.entries(d.colors ?? {}).sort().map(([a, b]) => a.slice(1) + b.slice(1)).join('')}`.slice(0, 200),
    filter: designFilter(d),
    mirror: d.mirror,
    zoomSec: d.zoom ? Math.round((24 * 100) / d.speed) : 0,
    over: effectLayers(d.overlay, d.overlayColor, d.overlayColor2).map((x) => retime(x, d.speed)),
    base: l ? { layers: { root: f(l.root), layers: l.layers.map(f) } } : svgMotion(d.base) ? { svg: d.base, changed } : asset !== null ? { asset, changed } : null,
    ...(svgMotion(d.base) ? { vs: designVideoSig(d) } : {})
  }
}

/** The own design a frame's background uses, ready for the page (null when the frame has none or it was deleted). */
export function streamDesignFor(motionId: string | undefined, designs: MotionDesign[] | undefined): StreamDesign | null {
  if (!motionId || !USER_ID.test(motionId)) return null
  const d = designs?.find((x) => x.id === motionId)
  return d ? streamDesign(d) : null
}

/** The SVG text with a design's colours and speed, for /motion-design/<id>.svg (null when it is not an SVG). */
export function designSvg(d: MotionDesign, text: string): string { return retime(swapColors(text, d.colors), d.speed) }
