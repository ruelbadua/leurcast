import { withoutClicks } from './animation'
import type { BrowserStreamLayout } from './streamLayout'
import type { StreamTransition } from './streamTransition'
import type { BrowserMusic } from './streamMix'
import type { FontFile } from './fonts'
import { chromaUniforms } from './chromaKey'
import { cameraRects, equalBg, sceneUsesCamera, type CameraRects, type CameraSettings, secondCameraOf } from './camera'
import type { StreamBackground } from './streamLayout'
import { computeView } from './liveReducer'
import type { AudienceLayout } from './audienceLayout'
import type { LiveState, MediaState, OutputFrame, OverlayState, PlaylistSlide, PropDef, SecondLanguageSettings, TimerDef, TransitionType, ZoomState } from './types'
import { activeMessages, clockText, timerText } from './overlays'
import { motionCss, outDurationMs, type TextMotion } from './textMotion'
import { streamDesignFor, type StreamDesign } from './streamDesign'
import type { MotionDesign } from './motionDesigns'
import type { StreamOwn } from './streamProgram'
import type { BrowserCountdown } from './streamCountdown'

/**
 * Everything an OBS/vMix browser source (or the streaming renderer) needs to draw the live output.
 * It is a plain snapshot: no secrets, nothing the audience screen would not already show.
 */
/** The full-screen video the operator is playing from the media bar. Pictures only: the sound is never part of a browser source. */
export interface BrowserMedia { assetId: number; playing: boolean; loop: boolean; positionMs: number; seekToken: number; at?: number } // at: when the position was read (ms), to follow it smoothly

/** The live camera as the stream and the web pages should draw it. Absent when the stream's scene is "slides only". */
export interface BrowserCamera { deviceId: string; deviceLabel: string; width: number; height: number; fps: number; mirror: boolean; rects: CameraRects; chroma?: ReturnType<typeof chromaUniforms> | null
  /** Round 150: the background around the two pictures of the "equal" layout (with its motion design, as the stream layout's). */
  bg?: StreamBackground & { design?: StreamDesign }
  /** Round 152: a second camera in the slides' picture ("equal" with two cameras); the page shows it only once it plays. */
  second?: { deviceId: string; deviceLabel: string; width: number; height: number; fps: number; mirror: boolean; rect: { x: number; y: number; w: number; h: number } } }

export interface BrowserOutput {
  revision: number
  width: number
  height: number
  frame: OutputFrame
  /** Only present while the live slide is zoomed in. */
  zoom?: ZoomState
  transition: { type: TransitionType; ms: number; cut: boolean }
  messages: { key: string; text: string; position: 'lower' | 'top' | 'center'; color: string; background: string; opacity: number; fontScale: number; scroll: boolean }[]
  /** Just the words, for lower-third captions. Empty while black, cleared or showing the test pattern. */
  lyrics: string
  label: string
  media: BrowserMedia | null
  camera: BrowserCamera | null
  /**
   * Round 180: a camera placed on a slide may be opened by the stream page (LeurCast's own and the one in OBS or vMix), and which one
   * when the object names none. Absent while the audience or second screen is open: it shows that camera, and Windows gives a camera to
   * one program's window at a time, so the stream must never take it from the projector.
   */
  slideCamera?: { deviceId: string; deviceLabel: string; width: number; height: number; fps: number; mirror: boolean }
  /** Round 141: the camera the stream no longer shows, which its page keeps open, hidden, for a quick way back (see browserCameraKeepOf). */
  cameraKeep?: { deviceId: string; deviceLabel: string; width: number; height: number; fps: number } | null
  fonts?: FontFile[] // fonts added for imported presentations: the page loads them from /fonts/<file>
  creditScale: number // percent size of the song credit line (frame.footer)
  altStyle: SecondLanguageSettings | null // how second-language lines (frame.alt) look
  layout: AudienceLayout | null // the lyrics and credit areas from the Audience display editor
  /** Props showing over the slides (logos, text, clocks, timers, lower thirds, scoreboards), with timer and clock text worked out. */
  props: BrowserProp[]
  /** The slide's text IN / OUT effects as CSS animations for the whole text (browser sources move the text as one block). */
  textAnim?: { in?: string; out?: string; outMs: number }
  /** Round 124: the operator's own motion design behind this slide (u-…), worked out for the page. */
  design?: StreamDesign
  /**
   * Round 55: the stream mixer's levels for the sound LeurCast's own stream page hands over (video sound and background music,
   * as multipliers), and the music it plays. Pages in OBS or vMix have no way to hand sound over and ignore this.
   */
  streamSound?: { video: number; music: number; tracks: BrowserMusic[]; camera?: number }
  /** Round 175: library files replaced since LeurCast started, with how many times: they get another address on the page. */
  replaced?: Record<number, number>
  /**
   * Round 142: the stream's own content ("Send to stream"). Only LeurCast's stream page (and the stream page in OBS or vMix) draws
   * it, in place of `frame`; the audience page, the lyrics page and phones ignore it. Absent while the stream follows the audience.
   */
  streamOwn?: Omit<StreamOwn, 'countdown'> & { design?: StreamDesign; countdown?: BrowserCountdown }
  /** Round 145: the countdown screen while the audience screen shows it (pages draw it over the slide, as the projector does). */
  countdown?: BrowserCountdown
  /** Round 146: the stream layout (background, program box, logo and words), when it is on. Only the stream page uses it. */
  streamLayout?: BrowserStreamLayout
  /** Round 149: the stream page's program transition (shared/streamTransition.ts). */
  streamTransition?: StreamTransition
}
export interface BrowserProp {
  target?: 'both' | 'audience' | 'stream'
  id: string; kind: PropDef['kind']; x: number; y: number; w: number; h: number; opacity: number; color: string; fontScale: number
  text: string; text2?: string; accent?: string; assetId?: number | null; teams?: PropDef['teams']; period?: string; clock?: string
  /** Round 173: an announcement loop. The page asks for its slides (/api/output/slideshow) once per `rev` and turns them by the clock, as the audience screen does. */
  show?: { id: number; sec: number; rev: string }
}

export interface BrowserOutputOptions { slideCamera?: boolean; replaced?: Record<number, number>; streamOwn?: StreamOwn | null; fonts?: FontFile[]; transitionType: TransitionType; transitionMs: number; width: number; height: number; media?: MediaState | null; camera?: CameraSettings | null; creditScale?: number; altStyle?: SecondLanguageSettings | null; layout?: AudienceLayout | null; props?: PropDef[]; timers?: TimerDef[]; now?: number; streamSound?: BrowserOutput['streamSound']; motionDesigns?: MotionDesign[]
  /** Round 145: the countdown screen as pages draw it, and whether the audience screen shows it (else only a stream showing its own countdown uses it). */
  countdown?: BrowserCountdown | null; countdownOnAudience?: boolean; streamLayout?: BrowserStreamLayout | null; streamTransition?: StreamTransition
  slideshowRev?: (presentationId: number) => string | null }

/** Only a video has a picture to show; background music is heard, not seen. */
export function browserMediaOf(m: MediaState | null | undefined): BrowserMedia | null {
  if (!m || !m.asset || m.asset.kind !== 'video') return null
  return { assetId: m.asset.id, playing: m.playing && m.status !== 'ended' && m.status !== 'error', loop: m.loop, positionMs: Math.round(m.positionMs), seekToken: m.seek?.token ?? 0, at: Date.now() }
}

/**
 * What must change on a browser source: the video, whether it plays, loops, or was moved. The position is left out on purpose,
 * because it changes several times a second and each source follows the video by itself once it has started.
 */
export const mediaSignature = (m: BrowserMedia | null): string => (m ? `${m.assetId}|${m.playing}|${m.loop}|${m.seekToken}` : '')

export function browserCameraOf(c: CameraSettings | null | undefined, width: number, height: number, motionDesigns?: MotionDesign[]): BrowserCamera | null {
  if (!c || !sceneUsesCamera(c.stream)) return null
  const keyed = !!c.chroma?.on
  const rects = cameraRects(c.stream, width / height, keyed)
  let bg: BrowserCamera['bg']
  if (rects.backdrop) {
    const b = equalBg(c.stream)
    const md = b.kind === 'motion' && b.motion ? streamDesignFor(b.motion, motionDesigns) : null
    bg = { ...b, ...(md ? { design: md } : {}) }
  }
  const two = rects.secondCamera ? secondCameraOf(c, c.stream) : null
  const second = two && rects.secondCamera ? { deviceId: two.deviceId, deviceLabel: two.deviceLabel, width: c.width, height: c.height, fps: c.fps, mirror: two.mirror, rect: rects.secondCamera } : null
  return { deviceId: c.deviceId, deviceLabel: c.deviceLabel, width: c.width, height: c.height, fps: c.fps, mirror: c.mirror, rects, chroma: keyed && c.chroma ? chromaUniforms(c.chroma) : null, ...(bg ? { bg } : {}), ...(second ? { second } : {}) }
}

/**
 * Round 141: the camera the stream page may keep open while the stream shows no camera: only while the projector does not use it
 * either, since LeurCast's own window may not be able to open a camera another process holds (Windows).
 */
export function browserCameraKeepOf(c: CameraSettings | null | undefined): BrowserOutput['cameraKeep'] {
  if (!c || sceneUsesCamera(c.stream) || sceneUsesCamera(c.screen)) return null
  return { deviceId: c.deviceId, deviceLabel: c.deviceLabel, width: c.width, height: c.height, fps: c.fps }
}

export function lyricsOf(frame: OutputFrame): string {
  if (frame.black || frame.test) return ''
  const raw = frame.elements ? frame.elements.filter((e) => e.kind === 'text').map((e) => e.text).join('\n') : frame.text
  return raw.replace(/\r/g, '').trim().slice(0, 2000)
}

export function buildBrowserOutput(live: LiveState, overlay: OverlayState, o: BrowserOutputOptions): BrowserOutput {
  const frame = computeView(live)
  const design = frame.media?.kind === 'motion' ? streamDesignFor(frame.media.motion, o.motionDesigns) : null
  return {
    revision: live.revision * 100000 + overlay.revision,
    width: o.width, height: o.height, frame, ...(live.zoom.scale > 1 && !frame.test ? { zoom: live.zoom } : {}),
    transition: { type: o.transitionType, ms: o.transitionMs, cut: live.cut },
    messages: activeMessages(overlay, o.now ?? Date.now()).filter((m) => m.def.target !== 'stage').map((m) => ({
      key: m.key, text: m.def.text.slice(0, 500), position: m.def.position, color: m.def.color, background: m.def.background, opacity: m.def.opacity, fontScale: m.def.fontScale, scroll: m.def.scroll
    })),
    lyrics: lyricsOf(frame),
    label: live.current?.label ?? '',
    media: browserMediaOf(o.media),
    camera: browserCameraOf(o.camera, o.width, o.height, o.motionDesigns),
    cameraKeep: browserCameraKeepOf(o.camera),
    ...(o.slideCamera && o.camera ? { slideCamera: { deviceId: o.camera.deviceId, deviceLabel: o.camera.deviceLabel, width: o.camera.width, height: o.camera.height, fps: o.camera.fps, mirror: o.camera.mirror } } : {}),
    ...(o.fonts?.length ? { fonts: o.fonts } : {}),
    creditScale: o.creditScale ?? 100,
    altStyle: o.altStyle ?? null,
    layout: o.layout ?? null,
    props: browserProps(overlay, o.props ?? [], o.timers ?? [], o.now ?? Date.now(), o.slideshowRev),
    ...(frame.motion && !live.cut ? { textAnim: blockAnim(frame.motion) } : {}),
    ...(o.streamSound ? { streamSound: o.streamSound } : {}),
    ...(o.replaced && Object.keys(o.replaced).length > 0 ? { replaced: o.replaced } : {}),
    ...(design ? { design } : {}),
    ...(o.countdown && o.countdownOnAudience ? { countdown: o.countdown } : {}),
    ...(o.streamOwn ? { streamOwn: withDesign(o.streamOwn, o.motionDesigns, o.countdown ?? null) } : {}),
    ...(o.streamLayout ? { streamLayout: o.streamLayout } : {}),
    ...(o.streamTransition ? { streamTransition: o.streamTransition } : {})
  }
}

/** Round 173: an announcement loop's slides as the pages draw them. */
export function browserSlideshow(slides: PlaylistSlide[], designs?: MotionDesign[]): OutputFrame[] {
  return slides.map((s) => {
    const d = s.media?.kind === 'motion' ? streamDesignFor(s.media.motion, designs) : null
    return {
      text: s.text, background: s.background, format: s.format, elements: s.elements ? withoutClicks(s.elements) : null, black: false, test: false, build: 0, transition: null,
      media: s.media ? { ...s.media, ...(d ? { design: d } : {}) } as OutputFrame['media'] : null
    }
  })
}

function withDesign(s: StreamOwn, designs: MotionDesign[] | undefined, cd: BrowserCountdown | null): NonNullable<BrowserOutput['streamOwn']> {
  const d = s.frame.media?.kind === 'motion' ? streamDesignFor(s.frame.media.motion, designs) : null
  const { countdown, ...rest } = s
  return { ...rest, ...(d ? { design: d } : {}), ...(countdown && cd ? { countdown: cd } : {}) }
}

export function browserProps(overlay: OverlayState, defs: PropDef[], timers: TimerDef[], now: number, rev?: (presentationId: number) => string | null): BrowserProp[] {
  const timer = (id: string | null) => timerText(timers.find((t) => t.id === id), overlay, now)
  return defs.filter((p) => overlay.props.includes(p.id)).map((p) => ({
    ...(p.target && p.target !== 'both' ? { target: p.target } : {}),
    id: p.id, kind: p.kind, x: p.x, y: p.y, w: p.w, h: p.h, opacity: p.opacity, color: p.color, fontScale: p.fontScale,
    text: p.kind === 'clock' ? clockText(now, !!p.seconds) : p.kind === 'timer' ? timer(p.timerId) : p.text.slice(0, 300),
    ...(p.kind === 'lowerThird' ? { text2: p.text2 ?? '', accent: p.accent ?? '#3aa6ff' } : {}),
    ...(p.kind === 'scoreboard' ? { teams: p.teams ?? [], period: p.period ?? '', accent: p.accent ?? '#facc15', clock: p.timerId ? timer(p.timerId) : '' } : {}),
    ...(p.kind === 'image' ? { assetId: p.assetId } : {}),
    ...(p.kind === 'slideshow' && p.presentationId ? { show: { id: p.presentationId, sec: p.interval ?? 8, rev: rev?.(p.presentationId) ?? '' } } : {})
  }))
}

function blockAnim(m: TextMotion): { in?: string; out?: string; outMs: number } {
  const inn = m.in && m.in.type !== 'none' ? motionCss(m.in, 'in') : undefined
  const out = m.out && m.out.type !== 'none' ? motionCss(m.out, 'out') : undefined
  return { ...(inn ? { in: inn } : {}), ...(out ? { out } : {}), outMs: outDurationMs(m) }
}
