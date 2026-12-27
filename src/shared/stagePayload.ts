import { activeMessages, clockText } from './overlays'
import { convertText, hasAnyChords, sheetText } from './chords'
import { ATTENTION_BOX, frameCaption, stageBoxes, stageMessages, stageVisual, statusText, stageTimerText } from './stage'
import { embedUrl, webLabel } from './web'
import type { MediaState, OutputFrame, OverlayState, StageElementKind, StageFeed, StageLayout, TimerDef } from './types'

/** One box on the stage display, already resolved to the words, colour and size to draw. */
export interface StageItem {
  id: string
  kind: StageElementKind
  x: number; y: number; w: number; h: number // percent of the screen
  text: string
  caption: string // small heading above the text ("NEXT · Chorus"), empty when none
  color: string
  bold: boolean
  align: 'left' | 'center' | 'right'
  sizePct: number // percent of one thirteenth of the screen height
  scroll: boolean
  fill: string // box background ('' = none)
  zoom?: { scale: number; x: number; y: number } // the slide text of the stage follows Live Zoom (only on the current-slide and chords boxes)
  mono?: boolean // drawn in a fixed-width font with line breaks kept, so chords stay above the right words
  alt?: string // the same text with Nashville numbers instead of letters (a tablet can choose which to show)
  pref?: 'letters' | 'numbers' // what the song asks to show first when the tablet has no choice of its own
  frame?: { color: string; caption: string } // an outlined box with its caption in the bottom edge
  song?: StageFeed['song'] // round 190: the whole song, drawn in two columns
  over?: 'big' | 'flash' // round 206: a message over everything else; 'flash' changes its colour once a second
  media?: StageMedia // round 40: a picture, video or web page on air, drawn in this box instead of the words
}

/**
 * Round 40: what a tablet stage draws for a picture, video or web page on air. A browser cannot draw a whole designed slide, so it
 * gets the main thing on it: the web page, else the first picture, else the background picture or video. A playing video item
 * comes with its position (in whole seconds, so the page is not sent again four times a second) to stay in step.
 */
export type StageMedia =
  | { kind: 'image'; assetId: number; fit: 'contain' | 'cover' }
  | { kind: 'video'; assetId: number; loop: boolean; playing: boolean; positionSec: number | null }
  | { kind: 'web'; url: string; label: string }

export function stageMediaOf(frame: OutputFrame | null, media: Pick<MediaState, 'asset' | 'status' | 'positionMs' | 'playing'> | null | undefined): StageMedia | undefined {
  const kind = stageVisual(frame, media)
  if (kind === 'video' && media?.asset) return { kind: 'video', assetId: media.asset.id, loop: false, playing: media.status === 'playing' || media.status === 'loading', positionSec: Math.floor(media.positionMs / 1000) }
  if (kind !== 'slide' || !frame) return undefined
  const els = frame.elements ?? []
  const web = els.find((e) => e.kind === 'web' && /^https:\/\//i.test(e.text))
  if (web) return { kind: 'web', url: embedUrl(web.text), label: webLabel(web.text) }
  const img = els.find((e) => e.kind === 'image' && e.assetId)
  if (img?.assetId) return { kind: 'image', assetId: img.assetId, fit: 'contain' }
  const shape = els.find((e) => e.kind === 'shape' && (e.fill?.type === 'image' || e.fill?.type === 'video'))
  if (shape?.fill && (shape.fill.type === 'image' || shape.fill.type === 'video')) return shape.fill.type === 'image' ? { kind: 'image', assetId: shape.fill.assetId, fit: 'contain' } : { kind: 'video', assetId: shape.fill.assetId, loop: true, playing: true, positionSec: null }
  if (frame.media?.kind === 'image') return { kind: 'image', assetId: frame.media.assetId, fit: 'contain' }
  if (frame.media?.kind === 'video') return { kind: 'video', assetId: frame.media.assetId, loop: true, playing: true, positionSec: null }
  return undefined
}
const zoomOf = (f: StageFeed): { zoom?: { scale: number; x: number; y: number } } => (f.zoom && f.zoom.scale > 1 ? { zoom: f.zoom } : {})

export interface StagePayload { background: string; hasLive: boolean; items: StageItem[] }

/**
 * The stage (confidence) display as plain data, for tablets and any browser. It mirrors the stage window in the app:
 * same layout, same colours (including the high-contrast variant), same wording. Timers and the clock are resolved to
 * the text they show at `now`, so the page only has to draw.
 */
export function buildStagePayload(feed: StageFeed, layout: StageLayout, overlay: OverlayState, timers: readonly TimerDef[], now: number, visual?: StageMedia): StagePayload {
  const hc = layout.highContrast
  const says = stageMessages(activeMessages(overlay, now))
  const status = statusText(feed)
  const items: StageItem[] = [...stageBoxes(layout.elements, feed), ...(says.large.length ? [ATTENTION_BOX] : [])].map((e) => {
    const color = hc ? (e.kind === 'next' || e.kind === 'nextItem' || e.kind === 'notes' ? '#ffd400' : e.kind === 'status' ? '#ff4d4d' : '#ffffff') : e.color
    const base: StageItem = { id: e.id, kind: e.kind, x: e.x, y: e.y, w: e.w, h: e.h, text: '', caption: '', color, bold: hc ? true : e.bold, align: e.align, sizePct: e.fontScale, scroll: false, fill: '', ...(e.frame ? { frame: { color: e.frameColor ?? '#d8dce4', caption: frameCaption(e) } } : {}) }
    switch (e.kind) {
      case 'title': return { ...base, text: feed.title }
      case 'section': return { ...base, text: feed.section }
      case 'position': return { ...base, text: feed.position }
      case 'current': return visual && e.media !== false ? { ...base, text: '', media: visual } : { ...base, text: feed.current || (feed.kind === 'loop' && e.media !== false ? feed.title || 'Motion loop' : ''), ...zoomOf(feed) } // a browser stage has no loops: its name
      case 'fullSong': return visual ? { ...base, media: visual } : feed.song ? { ...base, song: feed.song } : { ...base, text: feed.current, ...zoomOf(feed) }
      case 'status': return { ...base, text: status }
      case 'clock': return { ...base, text: clockText(now) }
      case 'timer': return { ...base, text: stageTimerText(e, feed.plan, timers, overlay, now) }
      case 'nextItem': return { ...base, text: feed.nextItem ? `${e.showLabel ? 'NEXT UP: ' : ''}${feed.nextItem}` : '' }
      case 'next': return { ...base, text: feed.next, caption: e.showLabel && feed.next ? `NEXT${feed.nextSection ? ` · ${feed.nextSection}` : ''}` : '' }
      // A song with chords shows them over the words, always left-aligned so the columns line up; any other slide shows its plain words.
      case 'chords': {
        const raw = feed.chords && hasAnyChords(feed.chords) ? feed.chords : ''
        if (!raw) return visual && e.media !== false ? { ...base, text: '', media: visual } : { ...base, text: feed.current, ...zoomOf(feed) }
        return {
          ...base, text: sheetText(raw), align: 'left', mono: true, ...zoomOf(feed),
          ...(feed.key ? { alt: sheetText(convertText(raw, 'numbers', feed.key)) } : {}),
          ...(feed.chordMode === 'numbers' ? { pref: 'numbers' as const } : {})
        }
      }
      case 'videoTime': return { ...base, text: '' } // the video clock needs the app's own player state, which a browser stage does not have
      case 'notes': return { ...base, text: feed.notes ?? '', caption: e.showLabel && feed.notes ? 'NOTES' : '' }
      case 'sermon': return { ...base, text: feed.sermon ?? '', caption: e.showLabel && feed.sermon ? `SERMON NOTES${feed.sermonPage ? ` · ${feed.sermonPage}` : ''}` : '' }
      case 'message': {
        const big = e === ATTENTION_BOX, msgs = big ? says.large : says.normal
        if (msgs.length === 0) return { ...base, text: '' }
        return { ...base, text: msgs.map((m) => m.def.text).join('   ·   '), color: '#ffffff', bold: true, align: 'center', scroll: !big && msgs[0].def.scroll, fill: e.frame ? '' : '#c2410c', ...(big ? { over: says.flash ? 'flash' as const : 'big' as const } : {}) }
      }
      // A picture of the audience screen is drawn only in the app's stage window; a web page (round 195) is one here too.
      case 'livePreview': return visual?.kind === 'web' ? { ...base, media: visual } : { ...base, text: '' }
    }
  })
  return { background: hc ? '#000000' : layout.background, hasLive: feed.hasLive, items }
}
