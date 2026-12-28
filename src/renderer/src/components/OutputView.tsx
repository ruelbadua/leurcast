import { mediaSignature } from '@shared/media'
import { mapMedia, useSteadySrc } from './mediaScheme'
import { embedUrl, webLabel } from '@shared/web'
import { isWebPresentationUrl } from '@shared/liveNav'
import { isLayerLoopId, MOTION_CSS, motionHtml } from '@shared/motionLoops'
import { AnyMotionLoop } from './MotionDesignView'
import { textFxCss } from '@shared/design'
import { elementDraw as ED } from '@shared/elementDraw'
import { ICONS } from '@shared/slideIcons'
import { LiveInput } from './LiveInput'
import { WebCard, WebPicture, WebPictureContext } from './WebPicture'
import { KeepWebContext, KeptWebFrame } from './keptWeb'
import { RestContext, REST_CSS } from './restContext'
import { createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { DEFAULT_AUDIENCE_LAYOUT, type AudienceLayout } from '@shared/audienceLayout'
import { DEFAULT_FORMAT, effectCss, extraTextCss, isAngledOrient, isVerticalOrient, listText, orientRotation, resolveFormat, textBox, textOrient } from '@shared/format'
import { parseRich } from '@shared/richText'
import { motionCss, TEXT_MOTION_CSS, unitOf, type MotionFx, type TextMotion, hasMotion, outDurationMs } from '@shared/textMotion'
import { HOLE_MASK, timelineState, transitionAnimations, type TimelineState } from '@shared/animation'
import type { BackgroundMedia, OutputFrame, SecondLanguageSettings, SlideElement, TextFormat, TransitionType, WatermarkSettings, ZoomState } from '@shared/types'
import { DEFAULT_SECOND_LANGUAGE } from '@shared/validate'

/**
 * Where lyrics and the song credit sit on the audience screen (Audience display editor). Provided once by the operator window, the
 * audience screen and the second screen, so every place that draws a slide follows it.
 */
export const AudienceLayoutContext = createContext<AudienceLayout>(DEFAULT_AUDIENCE_LAYOUT)
/**
 * True in the operator window: a transparent slide is drawn on a grey checkerboard there, so it is clear the slide has no background
 * (the audience screen shows black; OBS and vMix show what is behind). Screens the audience sees never draw it.
 */
export const ShowTransparencyContext = createContext(false)
const CHECKERBOARD = 'repeating-conic-gradient(#2b2d31 0% 25%, #1b1c1f 0% 50%) 0 0 / 48px 48px'

/**
 * One ResizeObserver for every scaled slide in the window. Its callback runs after layout and before paint, so a size change is
 * answered in the same frame. (Round 41: one observer per card, each calling setState, drew the slides one frame late while a
 * column was dragged, and re-rendered every slide's whole tree on every frame.)
 */
const sizeSubs = new WeakMap<Element, () => void>()
let sizeObserver: ResizeObserver | null = null
export function observeSize(el: Element, onSize: () => void): () => void {
  if (typeof ResizeObserver === 'undefined') return () => {}
  sizeObserver ??= new ResizeObserver((entries) => { for (const e of entries) sizeSubs.get(e.target)?.() })
  sizeSubs.set(el, onSize)
  sizeObserver.observe(el)
  return () => { sizeObserver?.unobserve(el); sizeSubs.delete(el) }
}

/**
 * Renders children on a fixed logical canvas (w×h) and scales it to fit the container width. The scale is written straight onto
 * the canvas element when the box changes size, so dragging a column never re-renders the slide and the picture never lags behind.
 */
export function Stage({ w, h, children, className = '' }: { w: number; h: number; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = ref.current, canvas = inner.current
    if (!el || !canvas) return
    let last = -1
    const apply = () => { const s = el.clientWidth / w; if (s !== last) { last = s; canvas.style.transform = `scale(${s})` } }
    apply()
    return observeSize(el, apply)
  }, [w])
  return (
    <div ref={ref} dir="ltr" className={`relative w-full overflow-hidden bg-black ${className}`} style={{ aspectRatio: `${w} / ${h}`, contain: 'layout paint' }}>
      <div ref={inner} data-stage-canvas style={{ width: w, height: h, transform: 'scale(0.3)', transformOrigin: '0 0', position: 'absolute', left: 0, top: 0 }}>
        {children}
      </div>
    </div>
  )
}

/** Round 161: 'preview' is a video's small preview copy (or the original until it exists): for boxes that show it small, never the audience. */
export const mediaUrl = (kind: 'asset' | 'thumb' | 'preview', id: number): string => mapMedia(`media://${kind}/${id}`)

const cover = (m: BackgroundMedia, h: number): CSSProperties => ({ position: 'absolute', inset: 0, width: '100%', height: '100%', ...(ED.bgCss(m, h / 1080) as CSSProperties) })

/**
 * The loops' keyframes go into each window's document ONCE (round 41). Before, every MotionLoopView carried its own
 * <style> copy, so a page of 18 loops added 18 style sheets and each one made the whole window recompute its styles.
 */
function useMotionCss(ref: { current: HTMLElement | null }): void {
  useLayoutEffect(() => {
    const doc = ref.current?.ownerDocument
    if (!doc || doc.getElementById('cd-motion-css')) return
    const st = doc.createElement('style')
    st.id = 'cd-motion-css'
    st.textContent = MOTION_CSS
    doc.head.appendChild(st)
  }, [ref])
}

/** A built-in motion loop (shared/motionLoops). Its HTML comes only from the app's own presets. `still` freezes it. */
export function MotionLoopView({ id, still = false }: { id: string; still?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useMotionCss(ref)
  // Round 44: built-in motion designs (svg-…), imported loops (a-…) and the operator's own designs (u-…) are drawn by AnyMotionLoop.
  if (!isLayerLoopId(id)) return <div ref={ref} data-motion={id} style={{ position: 'absolute', inset: 0 }}><AnyMotionLoop id={id} still={still} /></div>
  return <div ref={ref} data-motion={id} style={{ position: 'absolute', inset: 0 }} dangerouslySetInnerHTML={{ __html: motionHtml(id, still) }} />
}

/**
 * Color, then an optional image or video, then dimming. `still` draws a video's thumbnail instead of playing it:
 * the operator window never decodes video, so a second copy cannot slow the audience screen down.
 */
/**
 * `motion` lets a motion loop move even while videos stay still (they cost almost nothing, a playing video does). Round 43: the Preview
 * and Live monitors always pass it, so loops move there even with still previews (the Light profile), as on the audience screen.
 */
export function Backdrop({ color, media, w, h, still = true, motion = false }: { color: string; media: BackgroundMedia | null; w: number; h: number; still?: boolean; motion?: boolean }) {
  const checker = useContext(ShowTransparencyContext) && color === 'transparent'
  return (
    <div data-transparent={color === 'transparent' || undefined} style={{ position: 'absolute', inset: 0, width: w, height: h, background: checker ? CHECKERBOARD : color, overflow: 'hidden' }}>
      {media?.kind === 'motion' && media.motion ? <MotionLoopView id={media.motion} still={still && !motion} /> : media && (media.kind === 'video' && !still
        ? <BackdropVideo src={mediaUrl('asset', media.assetId)} style={cover(media, h)} />
        : <img src={mediaUrl(media.kind === 'video' ? 'thumb' : 'asset', media.assetId)} alt="" draggable={false} style={cover(media, h)} />)}
      {media && media.dim > 0 && <div style={{ position: 'absolute', inset: 0, background: ED.dimCss(media) }} />}
    </div>
  )
}

/** A background video. Round 161: it pauses while the slide rests (covered by a full-screen video, or black) and carries on after. */
function BackdropVideo({ src: now, style }: { src: string; style: CSSProperties }) {
  const src = useSteadySrc(now)
  const resting = useContext(RestContext)
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (resting) el.pause()
    else void el.play().catch(() => undefined)
  }, [resting])
  return <video ref={ref} src={src} autoPlay={!resting} muted loop playsInline style={style} />
}

/** Where the whole picture goes so that only the kept part fills the box. */
export function cropCss(c: { l: number; t: number; r: number; b: number }): CSSProperties {
  const kw = Math.max(0.02, 1 - c.l - c.r), kh = Math.max(0.02, 1 - c.t - c.b)
  return { position: 'absolute', left: `${(-c.l / kw) * 100}%`, top: `${(-c.t / kh) * 100}%`, width: `${100 / kw}%`, height: `${100 / kh}%`, maxWidth: 'none', objectFit: 'fill' }
}

export const textStyle = (f: TextFormat, h: number): CSSProperties => ({
  color: f.color, fontFamily: `"${f.fontFamily}", "Segoe UI", "Nirmala UI", "Malgun Gothic", "Microsoft YaHei", "Leelawadee UI", system-ui, sans-serif`, fontSize: Math.round((h / 13) * (f.fontScale / 100)),
  lineHeight: f.lineHeight, fontWeight: f.bold ? 700 : 400, textAlign: f.align, whiteSpace: f.noWrap ? 'pre' : 'pre-wrap', overflowWrap: f.noWrap ? 'normal' : 'break-word',
  textShadow: f.shadow ? '0 3px 10px rgba(0,0,0,0.7)' : 'none',
  ...(extraTextCss(f) as CSSProperties)
})

/**
 * Words in a text style, with the extra styling: a panel or a highlight behind the text, and (for text boxes) bold, italic,
 * underline, strike, colour and highlight on parts of the text (shared/richText). The words are always drawn as text, never as HTML.
 */
type Run = { text: string; b?: boolean; i?: boolean; u?: boolean; s?: boolean; color?: string; mark?: string }
const runStyle = (r: Run): CSSProperties => ({
  ...(r.b ? { fontWeight: 700 } : {}), ...(r.i ? { fontStyle: 'italic' } : {}),
  ...(r.u || r.s ? { textDecoration: [r.u ? 'underline' : '', r.s ? 'line-through' : ''].filter(Boolean).join(' ') } : {}),
  ...(r.color ? { color: r.color } : {}),
  ...(r.mark ? { background: r.mark, padding: '0 .12em', borderRadius: '.15em', boxDecorationBreak: 'clone', WebkitBoxDecorationBreak: 'clone' } : {})
})

/** Which way the words are moving: arriving with the slide's IN effect, or leaving with its OUT effect. */
export interface MotionPlay { fx: MotionFx; phase: 'in' | 'out'; key?: number }

/**
 * The words split for an effect that moves them one line, word or letter at a time, keeping each part's formatting. Words stay
 * whole when lines wrap (their letters sit inside an unbreakable word), and the spaces stay ordinary spaces.
 */
function MotionWords({ runs, play }: { runs: Run[]; play: MotionPlay }) {
  const unit = unitOf(play.fx.type)
  // Pieces in reading order: lines contain words, words contain letters.
  const lines: Run[][] = [[]]
  for (const r of runs) {
    r.text.split('\n').forEach((part, i) => { if (i > 0) lines.push([]); if (part) lines[lines.length - 1].push({ ...r, text: part }) })
  }
  if (unit === 'line') {
    return <>{lines.map((ln, i) => (
      <span key={i} className="tm-l" style={{ animation: motionCss(play.fx, play.phase, i, lines.length) }}>{ln.length ? ln.map((r, k) => <span key={k} style={runStyle(r)}>{r.text}</span>) : '\u00a0'}</span>
    ))}</>
  }
  const total = unit === 'word'
    ? lines.reduce((n, ln) => n + ln.reduce((m, r) => m + r.text.split(/\s+/).filter(Boolean).length, 0), 0)
    : lines.reduce((n, ln) => n + ln.reduce((m, r) => m + r.text.replace(/\s/g, '').length, 0), 0)
  let at = 0
  return <>{lines.map((ln, li) => (
    <span key={li} className="tm-l">
      {ln.length === 0 ? '\u00a0' : ln.map((r, ri) => (
        <span key={ri} style={runStyle(r)}>
          {r.text.split(/(\s+)/).map((w, wi) => {
            if (!w) return null
            if (/^\s+$/.test(w)) return <span key={wi}>{w}</span>
            if (unit === 'word') return <span key={wi} className="tm-u" style={{ animation: motionCss(play.fx, play.phase, at++, total) }}>{w}</span>
            return <span key={wi} style={{ display: 'inline-block', whiteSpace: 'nowrap' }}>{[...w].map((ch, ci) => <span key={ci} className="tm-u" style={{ animation: motionCss(play.fx, play.phase, at++, total) }}>{ch}</span>)}</span>
          })}
        </span>
      ))}
    </span>
  ))}</>
}

/**
 * Words in a text style, with the extra styling: a panel or a highlight behind the text, and (for text boxes) bold, italic,
 * underline, strike, colour and highlight on parts of the text (shared/richText). The words are always drawn as text, never as HTML.
 * `motion` moves them in or out (shared/textMotion): the whole block, or line by line, word by word or letter by letter.
 */
export function FormattedText(props: { text: string; f: TextFormat; style: CSSProperties; rich?: boolean; motion?: MotionPlay }) {
  // Round 45: text directions. Vertical ones run their lines along the box's height and sit in its middle; the 45° ones are drawn
  // narrower so that, turned, they stay inside the box; bottom to top and the angles turn the whole text about its centre.
  const f = props.f
  const o = f.orient || f.dir || f.vertical ? textOrient(f) : 'ltr'
  const vert = isVerticalOrient(o), angled = isAngledOrient(o)
  const turn = orientRotation(o)
  const size: CSSProperties = vert ? { width: 'auto', maxWidth: '100%', height: '100%', marginLeft: 'auto', marginRight: 'auto' } : angled ? { width: '72%', marginLeft: 'auto', marginRight: 'auto' } : {}
  if (!turn) return <TextBody {...props} style={{ ...props.style, ...size }} />
  return (
    <div data-text-turn={turn} style={{ ...size, transform: `rotate(${turn}deg)`, transformOrigin: 'center' }}>
      <TextBody {...props} style={{ ...props.style, ...(vert ? { width: 'auto', height: '100%' } : { width: '100%' }) }} />
    </div>
  )
}

function TextBody({ text: raw, f, style, rich = false, motion }: { text: string; f: TextFormat; style: CSSProperties; rich?: boolean; motion?: MotionPlay }) {
  const text = listText(raw, f.list)
  const box = textBox(f)
  const runs: Run[] | null = rich && text.includes('<') ? parseRich(text) : null
  const play = motion && motion.fx.type !== 'none' ? motion : undefined
  const split = !!play && unitOf(play.fx.type) !== 'block'
  const body: ReactNode = split
    ? <MotionWords key={play!.key} runs={runs ?? [{ text }]} play={play!} />
    : runs ? runs.map((r, i) => <span key={i} style={runStyle(r)}>{r.text}</span>) : text
  // A whole-block effect moves the text box itself (with its background panel, when it has one).
  const blockAnim: CSSProperties = play && !split ? { animation: motionCss(play.fx, play.phase) } : {}
  const k = play?.key
  if (!box) return <div key={k} style={{ ...style, ...blockAnim }}>{body}</div>
  if (box.style === 'lines') {
    return (
      <div key={k} style={{ ...style, ...blockAnim }}>
        <span style={{ background: box.background, padding: `0.05em ${box.pad}`, borderRadius: box.radius, boxDecorationBreak: 'clone', WebkitBoxDecorationBreak: 'clone' }}>{body}</span>
      </div>
    )
  }
  const { width: _w, ...rest } = style
  return (
    <div key={k} style={{ width: '100%', textAlign: style.textAlign, ...blockAnim }}>
      <div style={{ ...rest, display: 'inline-block', maxWidth: '100%', boxSizing: 'border-box', background: box.background, padding: box.pad, borderRadius: box.radius }}>{body}</div>
    </div>
  )
}
export const vAlign = (f: TextFormat) => (f.vAlign === 'top' ? 'flex-start' : f.vAlign === 'bottom' ? 'flex-end' : 'center')

/**
 * A web page on a slide (Canva, Figma, YouTube, Google Slides…): pasted share links become the site's player or presentation view.
 * Without an internet connection a clear message shows instead of a browser error page, and the page loads by itself once the
 * connection is back. Pages that need a sign-in show their own sign-in, which works because the frame keeps its cookies.
 */
function WebFrame({ url, h, id }: { url: string; h: number; id: string }) {
  const keep = useContext(KeepWebContext) !== null && isWebPresentationUrl(url)
  const [online, setOnline] = useState(() => typeof navigator === 'undefined' || navigator.onLine)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const up = () => { setOnline(true); setAttempt((a) => a + 1) }
    const down = () => setOnline(false)
    window.addEventListener('online', up); window.addEventListener('offline', down)
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', down) }
  }, [])
  if (!online) {
    return (
      <div style={{ width: '100%', height: '100%', background: '#0b1220', color: '#cbd5e1', display: 'grid', placeItems: 'center', textAlign: 'center', padding: '4%', boxSizing: 'border-box', fontFamily: '"Segoe UI", system-ui, sans-serif', fontSize: Math.max(14, h * 0.04) }}>
        {`No internet connection: ${webLabel(url)} will show as soon as the connection is back.`}
      </div>
    )
  }
  if (keep) return <KeptWebFrame key={attempt} url={url} id={id} />
  return <iframe data-shepherd-web key={attempt} title={webLabel(url)} src={embedUrl(url)} sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-presentation" referrerPolicy="strict-origin-when-cross-origin" allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowFullScreen style={{ width: '100%', height: '100%', border: 0, background: '#fff' }} />
}

/** A fill's picture, video or camera (its colours are the box's own background). */
function FillMedia({ e, still, h }: { e: SlideElement; still: boolean; h: number }) {
  const fill = e.fill, at: CSSProperties = { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }
  if (fill?.type === 'image') return <img src={mediaUrl('asset', fill.assetId)} alt="" draggable={false} style={{ ...at, objectFit: fill.fit }} />
  if (fill?.type === 'video') return still
    ? <img src={mediaUrl('thumb', fill.assetId)} alt="" draggable={false} style={at} />
    : <video src={mediaUrl('asset', fill.assetId)} autoPlay muted loop playsInline style={at} />
  return fill?.type === 'camera' ? <div style={{ position: 'absolute', inset: 0 }}><LiveInput still={still} h={h} /></div> : null
}

/** A drawing made by shared/elementDraw (an outline, a line, an icon, curved words). Its markup holds only checked values; words are escaped there. */
const Drawing = ({ svg }: { svg: string }) => svg ? <div aria-hidden style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }} dangerouslySetInnerHTML={{ __html: svg }} /> : null

/** What one object looks like, without its place and its movement. `w` and `h` are the slide's size. */
function ElementBody({ e, f, ts, w, h, still, motion, firstWeb = true }: { e: SlideElement; f: TextFormat; ts: TimelineState; w: number; h: number; still: boolean; motion?: MotionPlay; /** The slide's first web page: the one the audience screen's picture is of. */ firstWeb?: boolean }) {
  const webAs = useContext(WebPictureContext)
  const uid = `d${useId().replace(/[^A-Za-z0-9]/g, '')}`
  const pw = (w * e.w) / 100, ph = (h * e.h) / 100, k = h / 1080
  if (e.kind === 'web') {
    return still || webAs === 'card'
      ? <WebCard url={e.text} h={h} />
      : webAs === 'copy' ? <WebFrame url={e.text} h={h} id={e.id} />
        : firstWeb ? <WebPicture url={e.text} h={h} copy={() => (webAs === 'picture' ? <WebFrame url={e.text} h={h} id={e.id} /> : <WebCard url={e.text} h={h} />)} /> : <WebCard url={e.text} h={h} />
  }
  if (e.kind === 'text') {
    if (e.fx?.curve) return <Drawing svg={ED.curvedSvg(e, f, parseRich(e.text), pw, ph, h, uid, f.effect ? effectCss(f).textShadow : undefined).replace(' data-soft="', ' style="text-shadow:')} />
    // Round 179: words that come in piece by piece as the object's own entrance (typewriter, word by word, rising letters).
    const words: MotionPlay | undefined = ts.words ? { fx: { type: ts.words.type === 'typewriter' ? 'type-on' : ts.words.type === 'words' ? 'word-rise' : ts.words.type === 'words-fade' ? 'word-fade' : 'char-cascade', speed: 'custom', durationMs: ts.words.durationMs, delayMs: ts.words.delayMs, easing: 'smooth', loop: false }, phase: 'in' } : motion
    // Round 84: italic / font emphasis stays; Round 80: so does an underline.
    return <FormattedText rich motion={words} text={e.text} f={f} style={{ width: '100%', ...textStyle(f, h), ...textFxCss(e.fx, f.shadow, f, k), ...(ts.italic ? { fontStyle: 'italic' } : {}), ...(ts.font ? { fontFamily: `"${ts.font}", ${textStyle(f, h).fontFamily ?? 'sans-serif'}` } : {}) }} />
  }
  if (e.kind === 'shape' && (e.shape === 'line' || e.shape === 'icon')) return <Drawing svg={ED.overlaySvg(e, pw, ph, k, ICONS, uid)} />
  if (e.kind === 'image' && !e.assetId) return null
  return (
    <>
      <div style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden', ...(e.kind === 'shape' ? { background: ED.fillCss(e.fill) } : {}), ...(ED.clipCss(e.shape, e.fx, pw, ph, k) as CSSProperties) }}>
        {e.kind === 'shape' ? <FillMedia e={e} still={still} h={h} />
          : e.kind === 'camera' ? <LiveInput still={still} h={h} input={e.input} />
            // Cropped as in PowerPoint: the part kept is stretched over the box, the rest is cut away.
            : <img src={mediaUrl('asset', e.assetId!)} alt="" draggable={false} style={e.crop ? cropCss(e.crop) : { width: '100%', height: '100%', objectFit: e.fit, display: 'block' }} />}
      </div>
      <Drawing svg={ED.overlaySvg(e, pw, ph, k, ICONS, uid)} />
    </>
  )
}

/** Positioned text boxes and pictures (presentations, Bible passages). Boxes are percentages of the slide. */
/** Round 181, slide designer: the objects whose effect plays once more. A new number draws them afresh, and only them. */
export const ReplayContext = createContext<{ ids: string[]; n: number } | null>(null)

/** `build` is how many clicks have played: boxes whose click has not come yet stay hidden. Omit it to show everything. */
/**
 * Round 179: the place and movement of an object are on one box, its look (turn, shadow, filters, transparency) on another inside it.
 * On one box, a slide-in took the place of the object's own turn while it played, and the object jumped at the end.
 */
export function SlideElementsView({ elements, format, w, h, animate = false, build = Infinity, still = true, textMotion }: { elements: SlideElement[]; format: TextFormat; w: number; h: number; animate?: boolean; build?: number; still?: boolean; textMotion?: MotionPlay }) {
  const again = useContext(ReplayContext)
  const web = elements.find((e) => e.kind === 'web')?.id
  return (
    <div style={{ position: 'absolute', inset: 0, width: w, height: h }}>
      {elements.map((e) => {
        const f0 = resolveFormat(format, e.format)
        // Round 78: the object's whole timeline (its first effect and any later ones: leave, come back, emphasis, motion path).
        // Round 181: a still picture of the whole slide (cards, the editor, Preview) shows every object as it was laid out. Before, it
        // showed the end of all clicks: an object that leaves on a click was missing there, and one that grows was drawn too large.
        const ts = timelineState(!animate && build === Infinity ? null : e.animation, build, e, animate)
        const f = ts.color && e.kind === 'text' ? { ...f0, color: ts.color } : f0
        const shown: SlideElement = ts.color && e.kind === 'shape' ? { ...e, fill: { type: 'solid', color: ts.color } } : e
        return (
          <div key={again?.ids.includes(e.id) ? `${e.id}#${again.n}` : e.id} data-el={e.id} style={{ position: 'absolute', left: `${e.x}%`, top: `${e.y}%`, width: `${e.w}%`, height: `${e.h}%`, ...(ED.outerCss(e, ts) as CSSProperties) }}>
            <div style={{ position: 'relative', width: '100%', height: '100%', boxSizing: 'border-box', display: 'flex', alignItems: vAlign(f), justifyContent: 'center', ...(ts.underline ? { textDecoration: 'underline', textDecorationThickness: '0.08em', textUnderlineOffset: '0.12em' } : {}), ...(ED.innerCss(e, h / 1080) as CSSProperties) }}>
              <ElementBody e={shown} f={f} ts={ts} w={w} h={h} still={still} motion={textMotion} firstWeb={e.id === web} />
            </div>
          </div>
        )
      })}
    </div>
  )
}

/** The text of one slide, inside the safe margin (projector overscan). When the slide has boxes, those are drawn instead. */
/** `alt` is the same words in a second language, drawn under the main text in its own size, colour and style. */
export function SlideText({ text, format = DEFAULT_FORMAT, elements, w, h, animate = false, build, still = true, alt, altStyle = DEFAULT_SECOND_LANGUAGE, motion }: { text: string; format?: TextFormat; elements?: SlideElement[] | null; w: number; h: number; animate?: boolean; build?: number; still?: boolean; alt?: string; altStyle?: SecondLanguageSettings; motion?: MotionPlay }) {
  const layout = useContext(AudienceLayoutContext)
  if (elements) return <SlideElementsView elements={elements} format={format} w={w} h={h} animate={animate} build={build} still={still} textMotion={motion} />
  const main = textStyle(format, h)
  const area = layout.textArea
  if (area) {
    // A lyrics area set in the Audience display editor: the words sit inside it (a small inner margin keeps them off its edges).
    const pad = Math.round(h * 0.012)
    return (
      <div style={{ position: 'absolute', left: (w * area.x) / 100, top: (h * area.y) / 100, width: (w * area.w) / 100, height: (h * area.h) / 100, display: 'flex', alignItems: vAlign(format), justifyContent: 'center', padding: pad, boxSizing: 'border-box', overflow: 'hidden' }}>
        <div style={{ width: '100%' }}>
          <FormattedText text={text} f={format} style={main} motion={motion} />
          {alt && <div style={{ ...main, fontSize: Math.round((main.fontSize as number) * altStyle.scale / 100), color: altStyle.color, fontStyle: altStyle.italic ? 'italic' : 'normal', fontWeight: 400, marginTop: '0.4em' }}>{alt}</div>}
        </div>
      </div>
    )
  }
  const px = Math.round((w * format.margin) / 100)
  const py = Math.round((h * format.margin) / 100)
  return (
    <div style={{ position: 'absolute', inset: 0, width: w, height: h, display: 'flex', alignItems: vAlign(format), justifyContent: 'center', padding: `${py}px ${px}px`, boxSizing: 'border-box' }}>
      <div style={{ width: '100%' }}>
        <FormattedText text={text} f={format} style={main} motion={motion} />
        {alt && <div style={{ ...main, fontSize: Math.round((main.fontSize as number) * altStyle.scale / 100), color: altStyle.color, fontStyle: altStyle.italic ? 'italic' : 'normal', fontWeight: 400, marginTop: '0.4em' }}>{alt}</div>}
      </div>
    </div>
  )
}

/** One complete slide (background and text), for thumbnails and previews. */
/** `play`: the background video plays (web pages and the camera stay as pictures); `motion`: motion loops move. */
export function SlideFrame({ text, background, format, media = null, elements, w, h, still = true, alt, altStyle, play = false, motion = false, stillBackdrop = false, animate = false, build = 0, textMotion }: {
  text: string; background: string; format?: TextFormat; media?: BackgroundMedia | null; elements?: SlideElement[] | null; w: number; h: number; still?: boolean; alt?: string; altStyle?: SecondLanguageSettings; play?: boolean; motion?: boolean
  /** Round 79: the background as a still picture (a video's poster, a motion loop's still) while the words still move: the stage display. */
  stillBackdrop?: boolean
  /** Round 179: the objects make their entrance (announcement loops); without it the slide stands finished. */
  animate?: boolean
  /** With `animate`: how many clicks have played, and the words' own motion (the slide designer's preview). */
  build?: number; textMotion?: MotionPlay
}) {
  return (
    <div style={{ position: 'relative', width: w, height: h }}>
      <Backdrop color={background} media={media} w={w} h={h} still={stillBackdrop || (still && !play)} motion={!stillBackdrop && (motion || play)} />
      <SlideText text={text} format={format} elements={elements} w={w} h={h} still={still} alt={alt} altStyle={altStyle} animate={animate} build={animate ? build : undefined} motion={textMotion} />
    </div>
  )
}

/** The song credit (copyright / CCLI) along the bottom of the slide, small and in the slide's text colour. */
export function CreditLine({ text, format = DEFAULT_FORMAT, w, h, scale = 100 }: { text: string; format?: TextFormat; w: number; h: number; scale?: number }) {
  const area = useContext(AudienceLayoutContext).creditArea
  if (!text) return null
  if (area) {
    return (
      <div style={{ position: 'absolute', left: (w * area.x) / 100, top: (h * area.y) / 100, width: (w * area.w) / 100, height: (h * area.h) / 100, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', color: format.color, opacity: 0.85,
        fontFamily: `"${format.fontFamily}", "Segoe UI", system-ui, sans-serif`, fontSize: Math.max(10, Math.round((h / 48) * (scale / 100))), lineHeight: 1.25, textShadow: '0 1px 4px rgba(0,0,0,0.75)', overflow: 'hidden', pointerEvents: 'none' }}>
        <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%' }}>{text}</span>
      </div>
    )
  }
  const side = Math.round((w * Math.max(2, format.margin)) / 100)
  return (
    <div style={{ position: 'absolute', left: side, right: side, bottom: Math.round(h * Math.max(0.015, format.margin / 200)), textAlign: 'center', color: format.color, opacity: 0.85,
      fontFamily: `"${format.fontFamily}", "Segoe UI", system-ui, sans-serif`, fontSize: Math.max(10, Math.round((h / 48) * (scale / 100))), lineHeight: 1.25,
      textShadow: '0 1px 4px rgba(0,0,0,0.75)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', pointerEvents: 'none' }}>{text}</div>
  )
}

/** The church logo or watermark in one corner. Sizes are percentages, so it fits any screen it is drawn on. */
export function Watermark({ cfg }: { cfg: WatermarkSettings }) {
  if (!cfg.enabled || !cfg.assetId) return null
  // Placed freely in the Audience display editor.
  if (typeof cfg.x === 'number' && typeof cfg.y === 'number') {
    return <img src={mediaUrl('asset', cfg.assetId)} alt="" draggable={false}
      style={{ position: 'absolute', left: `${cfg.x}%`, top: `${cfg.y}%`, width: `${cfg.sizePct}%`, height: 'auto', maxHeight: '40%', objectFit: 'contain', opacity: cfg.opacity / 100, pointerEvents: 'none' }} />
  }
  const [v, hz] = cfg.corner.split('-') as ['top' | 'bottom', 'left' | 'right']
  return (
    <img src={mediaUrl('asset', cfg.assetId)} alt="" draggable={false}
      style={{ position: 'absolute', [v]: '2.5%', [hz]: '2%', width: `${cfg.sizePct}%`, height: 'auto', maxHeight: '40%', objectFit: 'contain', opacity: cfg.opacity / 100, pointerEvents: 'none' }} />
  )
}

type Anim = TransitionType | 'none'
interface Layer<T> { id: number; value: T; sig: string; anim: Anim }

/** Keeps the current and previous version of one visual stack so a change can transition. */
/** `keepFor` says how long a leaving layer must stay to finish its own exit (a text OUT effect), even with no transition. */
function useLayers<T>(value: T, sig: string, fadeMs: number, mode: TransitionType, cut: boolean, keepFor?: (leaving: T) => number) {
  const [layers, setLayers] = useState<Layer<T>[]>([{ id: 0, value, sig, anim: 'none' }])
  const counter = useRef(0)
  const latest = useRef(layers)
  latest.current = layers
  useEffect(() => {
    const effective: TransitionType = cut || fadeMs === 0 ? 'cut' : mode
    const leaving = latest.current[latest.current.length - 1]
    const keep = !cut && leaving && leaving.sig !== sig && keepFor ? keepFor(leaving.value) : 0
    setLayers((l) => {
      const top = l[l.length - 1]
      if (top.sig === sig) return l
      counter.current += 1
      const next: Layer<T> = { id: counter.current, value, sig, anim: effective === 'cut' ? 'none' : effective }
      return effective === 'cut' && keep === 0 ? [next] : [top, next]
    })
    const t = setTimeout(() => setLayers((l) => l.slice(-1)), Math.max(fadeMs, keep) + 80)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, fadeMs, mode, cut])
  const trans = layers.length === 2 ? layers[1].anim : 'none'
  const styleFor = (i: number, words = false): CSSProperties => {
    if (layers.length < 2 || trans === 'none') return {}
    const a = transitionAnimations(trans, fadeMs) // the leaving layer (0) and the arriving one (1)
    const animation = i === 0 ? a.out ?? (words ? a.words : undefined) : a.in
    return animation ? { animation, ...(i === 0 && words && trans === 'circle' ? { maskImage: HOLE_MASK } : {}) } : {}
  }
  return { layers, styleFor }
}

/** Alignment pattern for lining up a projector: color bars, grayscale ramp, grid, and the safe-area boxes (5% and 10%). */
function TestPattern({ w, h }: { w: number; h: number }) {
  const bars = ['#ffffff', '#ffff00', '#00ffff', '#00ff00', '#ff00ff', '#ff0000', '#0000ff', '#000000']
  const font = Math.round(h / 22)
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ position: 'absolute', inset: 0 }}>
      <rect width={w} height={h} fill="#1c1c1c" />
      {bars.map((c, i) => <rect key={c} x={(i * w) / 8} y={0} width={w / 8} height={h * 0.3} fill={c} />)}
      {Array.from({ length: 16 }, (_, i) => <rect key={i} x={(i * w) / 16} y={h * 0.3} width={w / 16} height={h * 0.08} fill={`rgb(${i * 17},${i * 17},${i * 17})`} />)}
      {Array.from({ length: 15 }, (_, i) => <line key={`v${i}`} x1={((i + 1) * w) / 16} y1={h * 0.38} x2={((i + 1) * w) / 16} y2={h} stroke="#555" strokeWidth={2} />)}
      {Array.from({ length: 8 }, (_, i) => <line key={`h${i}`} x1={0} y1={((i + 1) * h) / 9} x2={w} y2={((i + 1) * h) / 9} stroke="#555" strokeWidth={2} />)}
      <rect x={w * 0.05} y={h * 0.05} width={w * 0.9} height={h * 0.9} fill="none" stroke="#ffd400" strokeWidth={4} strokeDasharray="24 12" />
      <rect x={w * 0.1} y={h * 0.1} width={w * 0.8} height={h * 0.8} fill="none" stroke="#00e5ff" strokeWidth={4} strokeDasharray="24 12" />
      <circle cx={w / 2} cy={h * 0.69} r={h * 0.2} fill="none" stroke="#fff" strokeWidth={4} />
      <line x1={w / 2 - h * 0.25} y1={h * 0.69} x2={w / 2 + h * 0.25} y2={h * 0.69} stroke="#fff" strokeWidth={3} />
      <line x1={w / 2} y1={h * 0.69 - h * 0.25} x2={w / 2} y2={h * 0.69 + h * 0.25} stroke="#fff" strokeWidth={3} />
      <text x={w / 2} y={h * 0.55} textAnchor="middle" fontSize={font} fill="#fff" fontFamily="Segoe UI, sans-serif">TEST PATTERN · {w} × {h}</text>
      <text x={w * 0.105} y={h * 0.135} fontSize={font * 0.7} fill="#00e5ff" fontFamily="Segoe UI, sans-serif">Title safe 10%</text>
      <text x={w * 0.055} y={h * 0.085} fontSize={font * 0.7} fill="#ffd400" fontFamily="Segoe UI, sans-serif">Action safe 5%</text>
    </svg>
  )
}

/**
 * Draws the audience output. The background (color, image or video) and the text transition separately, so a looping
 * video keeps playing when only the lyrics change. The transition styles are listed in shared/animation.ts. `foreground` (full-screen video) sits above the slide; black and the test pattern sit above that.
 */
/** A live camera shown with the slides: where the slides go, the camera itself, and (for "words over the camera") a caption. */
export interface CameraPlacement { slides: { x: number; y: number; w: number; h: number }; slidesVisible: boolean; slidesOnTop?: boolean; node: ReactNode; caption?: ReactNode
  /** Round 150: drawn under everything ("two equal pictures": the scene's background), and the slides then get rounded corners. */
  backdrop?: ReactNode; slidesRounded?: boolean }

export function OutputView({ frame, w, h, fadeMs, mode, cut = false, still = false, foreground, camera, zoom, watermark, creditScale = 100, altStyle, playMedia = false, motion = true, covered = false }: {
  frame: OutputFrame; w: number; h: number; fadeMs: number; mode: TransitionType; cut?: boolean; still?: boolean; foreground?: ReactNode; camera?: CameraPlacement
  zoom?: ZoomState; watermark?: WatermarkSettings; creditScale?: number; altStyle?: SecondLanguageSettings
  /** The operator's monitors: play background videos and motion loops while web pages and the camera stay as pictures. */
  playMedia?: boolean
  /** Round 79: whether motion loops move. The screens always; the operator's Live monitor only with moving previews on. */
  motion?: boolean
  /**
   * Round 85: a full-screen video covers the slide (it is opaque, black around the picture). The slide under it then rests: it is
   * not drawn (hidden), so a web page there (Canva, YouTube…), a motion loop or a moving background stops painting and Chromium
   * slows a hidden web page down, and the screen's effort goes to the video. Nothing is unloaded, so the slide is back at once, as
   * it was, when the video is taken away. Videos started from the phone or Quick show play over whatever slide is live.
   */
  covered?: boolean
}) {
  const box = camera?.slides ?? { x: 0, y: 0, w: 100, h: 100 }
  // Round 161: nobody sees the slide (a full-screen video over it, or black): its loops and background video rest.
  const resting = covered || frame.black
  const sw = (w * box.w) / 100 // the slides are drawn for their own box, so side by side has the words laid out for the narrower area
  const sh = (h * box.h) / 100
  const m = frame.media
  const backSig = `${frame.background}|${mediaSignature(m)}`
  const textSig = `${frame.text}|${JSON.stringify(frame.format)}|${frame.elements ? JSON.stringify(frame.elements) : ''}|${frame.footer ?? ''}|${frame.alt ?? ''}|${altStyle ? JSON.stringify(altStyle) : ''}|${frame.motion ? JSON.stringify(frame.motion) : ''}`
  // A slide that carries its own transition (from PowerPoint, or chosen in the editor) arrives with it instead of the default.
  const slideMs = frame.transition ? frame.transition.durationMs : fadeMs
  const slideMode = frame.transition ? frame.transition.type : mode
  const back = useLayers({ color: frame.background, media: m }, backSig, slideMs, slideMode, cut)
  // Words with their own IN / OUT effect play it instead of the slide transition (the background still makes the transition).
  const moving = !still
  const text = useLayers({ text: frame.text, format: frame.format, elements: frame.elements, footer: frame.footer ?? '', alt: frame.alt, motion: moving && hasMotion(frame.motion) ? frame.motion : undefined },
    textSig, slideMs, slideMode, cut, (leaving) => outDurationMs(leaving.motion))
  // Round 179: the slide that leaves keeps the clicks it had. Drawn with "all clicks played", objects that had not come yet appeared
  // for the length of the transition. The arriving slide's count is used from the moment its layer is there, not before.
  const builds = useRef(new Map<number, number | undefined>())
  const topLayer = text.layers[text.layers.length - 1]
  if (topLayer.sig === textSig) builds.current.set(topLayer.id, frame.build)
  for (const id of [...builds.current.keys()]) if (!text.layers.some((l) => l.id === id)) builds.current.delete(id)
  const playFor = (m: TextMotion | undefined, i: number): MotionPlay | undefined => {
    if (!m || cut) return undefined
    const last = i === text.layers.length - 1
    if (last && m.in && m.in.type !== 'none') return { fx: m.in, phase: 'in' }
    if (!last && m.out && m.out.type !== 'none') return { fx: m.out, phase: 'out' }
    return undefined
  }
  return (
    <div style={{ position: 'relative', width: w, height: h, overflow: 'hidden' }}>
      {/* "Slides in a corner over the camera": the camera first, the small slides drawn over it. */}
      {camera?.backdrop}
      {camera?.slidesOnTop && camera.node}
      <RestContext.Provider value={resting}>
      <div data-resting={resting || undefined} style={{ position: 'absolute', left: `${box.x}%`, top: `${box.y}%`, width: `${box.w}%`, height: `${box.h}%`, overflow: 'hidden', ['--sw' as string]: sw, visibility: covered || (camera && !camera.slidesVisible) ? 'hidden' : 'visible',
        ...(camera?.slidesOnTop ? { borderRadius: Math.round(w * 0.008), boxShadow: '0 8px 30px rgba(0,0,0,.55)' } : {}),
        ...(camera?.slidesRounded ? { borderRadius: Math.round(w * 0.012), boxShadow: `0 ${w * 0.006}px ${w * 0.02}px rgba(0,0,0,.55)` } : {}),
        // Live zoom: only the slide is magnified. Messages, the logo and the camera stay where they are.
        ...(zoom && zoom.scale > 1 ? { transform: `scale(${zoom.scale})`, transformOrigin: `${zoom.x}% ${zoom.y}%` } : {}) }}>
        {back.layers.map((l, i) => (
          <div key={l.id} style={{ position: 'absolute', inset: 0, ...back.styleFor(i) }}>
            <Backdrop color={l.value.color} media={l.value.media} w={sw} h={sh} still={still && !playMedia} motion={motion} />
          </div>
        ))}
        {moving && <style>{TEXT_MOTION_CSS}</style>}
        {resting && <style>{REST_CSS}</style>}
        {text.layers.map((l, i) => {
          const play = playFor(l.value.motion, i)
          return (
          <div key={l.id} style={{ position: 'absolute', inset: 0, ...(play ? {} : text.styleFor(i, true)) }}>
            <SlideText text={l.value.text} format={l.value.format} elements={l.value.elements} w={sw} h={sh} animate={!still} still={still} build={builds.current.get(l.id)} alt={l.value.alt} altStyle={altStyle} motion={play} />
            <CreditLine text={l.value.footer} format={l.value.format} w={sw} h={sh} scale={creditScale} />
          </div>
          )
        })}
      </div>
      </RestContext.Provider>
      {!camera?.slidesOnTop && camera?.node}
      {camera?.caption}
      {foreground}
      {watermark && <Watermark cfg={watermark} />}
      {frame.test && <TestPattern w={w} h={h} />}
      <div style={{ position: 'absolute', inset: 0, background: '#000', opacity: frame.black ? 1 : 0, transition: 'opacity 120ms linear', pointerEvents: 'none' }} />
    </div>
  )
}
