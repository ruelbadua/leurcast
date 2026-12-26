import { useContext, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { RestContext } from './restContext'
import { create } from 'zustand'
import { isLayerLoopId, motionLayers, effectLayers } from '@shared/motionLoops'
import { designFilter, motionAssetId, retime, svgMotion, svgMotionThumbUrl, svgMotionUrl, swapColors, USER_ID, type MotionDesign } from '@shared/motionDesigns'
import type { Settings } from '@shared/types'
import { mapMedia } from './mediaScheme'
import { designVideoSig, loopVideoPhase, loopVideoUsable, type LoopVideoEntry } from '@shared/loopVideo'

/**
 * Round 44: draws ANY motion loop id: the layered loops, the built-in motion designs (animated SVG), loops imported into the media
 * library (SVG, GIF, video) and the operator's own designs, which are one of those with new colours, speed, a colour shift, mirror,
 * a slow zoom and an extra moving layer. Every window keeps the operator's designs from Settings (MotionDesignsSync).
 */
export const useMotionDesigns = create<{ list: MotionDesign[]; set: (l: MotionDesign[]) => void }>((set) => ({ list: [], set: (list) => set({ list }) }))

/** Keeps this window's copy of the operator's designs (every window: operator, screens, stage). */
export function MotionDesignsSync() {
  useEffect(() => {
    const apply = (s: Settings | null | undefined) => useMotionDesigns.getState().set(s?.motionDesigns ?? [])
    void window.api?.settings?.get().then(apply).catch(() => undefined)
    const off = window.api?.settings?.onChanged(apply)
    return () => { off?.() }
  }, [])
  return null
}

export const useMotionDesign = (id: string): MotionDesign | undefined => useMotionDesigns((s) => (USER_ID.test(id) ? s.list.find((d) => d.id === id) : undefined))

// Fetched SVG text, once per file and window; a changed copy becomes a blob: URL shown in an <img> (nothing in it can run).
const texts = new Map<string, Promise<string | null>>()
function svgText(url: string): Promise<string | null> {
  let p = texts.get(url)
  if (!p) {
    p = fetch(url).then(async (r) => (r.ok && (r.headers.get('content-type') ?? '').includes('svg') ? r.text() : null)).catch(() => null)
    texts.set(url, p)
  }
  return p
}

/**
 * Round 79: how a moving SVG is drawn on a screen. Chromium redraws an animated SVG picture in full on every frame of the
 * display (at 1920 × 1080 that took 42 ms a frame here, so the audience screen managed 8 frames a second on one core). Instead the
 * picture's current frame is painted into a canvas at half the size, at most 30 times a second, and the graphics card scales it
 * up. The loops are soft gradients and slow movement, so half size looks the same from the room. 16 ms a frame here.
 */
export const SVG_LOOP_SCALE = 0.5
export const SVG_LOOP_FPS = 30

/**
 * Round 124: how an own design changes its picture (colour filter, mirror, slow zoom). On a moving SVG this is done while the
 * picture is painted into its half-size canvas, 30 times a second, instead of a CSS filter and transforms over the full-size screen
 * 60 times a second (a full-screen filter over a changing picture had the audience screen at 25 frames a second here).
 */
export interface LoopLook { filter: string; mirror: boolean; zoomSec: number }

/** The slow zoom as the ml-zoom keyframes draw it: 1 → 1.14 → 1, eased, over `sec` seconds. */
export const zoomAt = (ms: number, sec: number): number => (sec > 0 ? 1 + 0.07 * (1 - Math.cos((2 * Math.PI * (ms / 1000 % sec)) / sec)) : 1)

/** The same look as CSS, for a picture or video that is not painted into a canvas. */
function LookBox({ look, children }: { look?: LoopLook; children: React.ReactNode }) {
  if (!look || (!look.filter && !look.mirror && !look.zoomSec)) return <>{children}</>
  return (
    <div style={{ position: 'absolute', inset: 0, filter: look.filter || undefined, transform: look.mirror ? 'scaleX(-1)' : undefined }}>
      <div style={{ position: 'absolute', inset: 0, animation: look.zoomSec ? `ml-zoom ${look.zoomSec}s ease-in-out infinite` : undefined }}>{children}</div>
    </div>
  )
}

function SvgCanvasLoop({ src, style, look, tag }: { src: string; style: CSSProperties; look?: LoopLook; tag?: string }) {
  const lookRef = useRef(look)
  lookRef.current = look
  const canvas = useRef<HTMLCanvasElement>(null)
  // Round 161: while the slide rests (covered by a video, or black) no frame is copied; the picture's own clock keeps running.
  const restRef = useRef(false)
  restRef.current = useContext(RestContext)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const c = canvas.current
    const g = c?.getContext('2d', { alpha: false })
    if (!c || !g) { setFailed(true); return }
    // The picture stays in the page as one invisible pixel: Chromium only moves an SVG picture's animation while it is on screen
    // (detached or moved off screen, it froze), and one pixel costs nothing to draw.
    const img = new Image()
    img.decoding = 'async'
    img.alt = ''
    img.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none'
    let raf = 0, last = 0, stop = false
    let buf: HTMLCanvasElement | null = null, bufG: CanvasRenderingContext2D | null = null
    const size = (): void => {
      const r = c.getBoundingClientRect()
      const w = Math.max(64, Math.round((r.width || 1920) * window.devicePixelRatio * SVG_LOOP_SCALE))
      const h = Math.max(36, Math.round((r.height || 1080) * window.devicePixelRatio * SVG_LOOP_SCALE))
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h }
    }
    const tick = (now: number): void => {
      if (stop) return
      raf = requestAnimationFrame(tick)
      if (now - last < 1000 / SVG_LOOP_FPS - 2 || document.hidden || restRef.current) return
      last = now
      try {
        // Cover: fill the canvas, cutting off what does not fit (like object-fit: cover).
        const iw = img.naturalWidth || 1920, ih = img.naturalHeight || 1080
        const k = Math.max(c.width / iw, c.height / ih), dw = iw * k, dh = ih * k
        const lk = lookRef.current
        if (!lk || (!lk.filter && !lk.mirror && !lk.zoomSec)) g.drawImage(img, (c.width - dw) / 2, (c.height - dh) / 2, dw, dh)
        else {
          const z = zoomAt(now, lk.zoomSec)
          let pic: CanvasImageSource = img, pw = dw, ph = dh
          if (lk.zoomSec > 0) {
            // Drawn at one fixed size, then zoomed: an SVG drawn at a new size each frame made the browser keep a new picture of
            // it every frame (hundreds of MB until it cleared them).
            if (!buf) { buf = document.createElement('canvas'); bufG = buf.getContext('2d', { alpha: false }) }
            if (buf.width !== c.width || buf.height !== c.height) { buf.width = c.width; buf.height = c.height }
            bufG?.drawImage(img, (c.width - dw) / 2, (c.height - dh) / 2, dw, dh)
            pic = buf; pw = c.width; ph = c.height
          }
          g.save()
          g.filter = lk.filter || 'none'
          g.translate(c.width / 2, c.height / 2)
          g.scale(lk.mirror ? -z : z, z)
          g.drawImage(pic, -pw / 2, -ph / 2, pw, ph)
          g.restore()
        }
      } catch { stop = true; setFailed(true) }
    }
    img.onload = () => { if (stop) return; size(); raf = requestAnimationFrame(tick) }
    img.onerror = () => { if (!stop) setFailed(true) }
    document.body.appendChild(img)
    img.src = src
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(size) : null
    ro?.observe(c)
    return () => { stop = true; cancelAnimationFrame(raf); ro?.disconnect(); img.onload = null; img.onerror = null; img.remove() }
  }, [src])
  if (failed) return <LookBox look={look}><img src={src} alt="" draggable={false} style={style} data-loop-drawn={tag} /></LookBox>
  return <canvas ref={canvas} data-svg-loop data-loop-drawn={tag} style={{ ...style, objectFit: undefined, display: 'block' }} />
}

/** An SVG (or picture) with a design's colours and speed. Only an SVG can change; anything else is shown as it is. */
function PictureLoop({ url, still, stillUrl, colors, speed, svg = false, look, tag }: { url: string; still: boolean; stillUrl?: string; colors?: Record<string, string>; speed: number; svg?: boolean; look?: LoopLook; tag?: string }) {
  const changed = !!(colors && Object.keys(colors).length) || speed !== 100
  const [src, setSrc] = useState<string | null>(changed ? null : url)
  const [video, setVideo] = useState(false)
  // Whether the file is an SVG (built-in loops are; an imported loop is found out from the file itself).
  const [isSvg, setIsSvg] = useState(svg)
  useEffect(() => {
    if (svg || still) { setIsSvg(svg); return }
    let live = true
    void svgText(url).then((t) => { if (live) setIsSvg(t !== null) })
    return () => { live = false }
  }, [url, svg, still])
  useEffect(() => {
    if (!changed) { setSrc(url); return }
    let live = true, made: string | null = null
    void svgText(url).then((t) => {
      if (!live) return
      if (t === null) { setSrc(url); return }
      made = URL.createObjectURL(new Blob([retime(swapColors(t, colors), speed)], { type: 'image/svg+xml' }))
      setSrc(made)
    })
    return () => { live = false; if (made) URL.revokeObjectURL(made) }
  }, [url, changed, colors, speed])
  const style: CSSProperties = { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }
  if (still && stillUrl && !changed) return <LookBox look={look}><img src={stillUrl} alt="" draggable={false} style={style} /></LookBox>
  // An imported background video has the same kind of id; when the file is not a picture, it plays as a video instead.
  if (video) return <LookBox look={look}><video src={url} autoPlay={!still} muted loop playsInline style={style} /></LookBox>
  if (!src) return null
  if (!still && (isSvg || changed)) return <SvgCanvasLoop key={src} src={src} style={style} look={look} tag={tag} />
  return <LookBox look={look}><img src={src} alt="" draggable={false} style={style} data-loop-drawn={still ? undefined : tag} onError={() => { if (!changed) setVideo(true) }} /></LookBox>
}

/**
 * Round 163: the built-in loops that have their seamless video (drawn once while the computer was free; main/loopVideos.ts). On the
 * screens (audience, second screen, stage) one video replaces drawing the SVG 30 times a second on the processor.
 *
 * Round 164:
 *  - A video that becomes known while its loop is already on screen (a screen opened with the loop live, before the list came)
 *    takes over at the same place in the loop and fades in over the drawing, which then stops; nothing jumps.
 *  - The operator's own designs built on a built-in loop have their own video (colours, speed and colour look drawn in); mirror,
 *    the slow zoom and the extra layer are added on top as before. A faster design without other changes plays the built-in
 *    loop's video faster. A video is used only while it still matches the design (`sig`), so an edited design is never shown
 *    from its old video.
 *  - The operator window's monitors play a small copy (512 × 288) instead of drawing the SVG.
 * The list is asked for when a loop appears and every minute while one is waiting for its video.
 */
const ROUTE = typeof location !== 'undefined' ? location.hash.replace(/^#\/?/, '') : ''
let ON_SCREEN = /^(audience|stage|output2|extra)\b/.test(ROUTE)
/** Round 165: where a window without LeurCast's api (the stream page's countdown frame) asks for the list instead. */
let loopVideoSource: (() => Promise<Record<string, LoopVideoEntry>>) | null = null
/**
 * Round 165: the stream page's countdown frame plays the full-size videos too (it is the stream's picture); it asks LeurCast's web
 * server with its own key. Called once when the frame starts.
 */
export function setLoopVideoSource(f: () => Promise<Record<string, LoopVideoEntry>>, fullSize: boolean): void {
  loopVideoSource = f
  ON_SCREEN = fullSize
  loopVideosAt = 0
  refreshLoopVideos()
}
let loopVideoFiles: Record<string, LoopVideoEntry> = {}
let loopVideosAt = 0
const loopVideoListeners = new Set<() => void>()
function refreshLoopVideos(): void {
  if (typeof window === 'undefined' || Date.now() - loopVideosAt < 60_000) return
  const api = (window as unknown as { api?: { loopVideos?: () => Promise<Record<string, LoopVideoEntry>> } }).api
  const ask = api?.loopVideos ?? loopVideoSource
  if (!ask) return
  loopVideosAt = Date.now()
  void ask().then((v) => {
    if (!v || typeof v !== 'object') return
    loopVideoFiles = v
    for (const f of loopVideoListeners) f()
  }, () => undefined)
}
refreshLoopVideos()

/** The made videos, kept up to date while a loop is shown (asked for at most once a minute in the whole window). */
function useLoopVideos(active: boolean): Record<string, LoopVideoEntry> {
  const [v, setV] = useState(loopVideoFiles)
  useEffect(() => {
    if (!active) return
    const f = (): void => setV(loopVideoFiles)
    loopVideoListeners.add(f)
    refreshLoopVideos()
    f()
    const t = setInterval(refreshLoopVideos, 60_000)
    return () => { loopVideoListeners.delete(f); clearInterval(t) }
  }, [active])
  return v
}

type DesignForVideo = Pick<MotionDesign, 'id' | 'base' | 'colors' | 'speed' | 'hue' | 'saturation' | 'brightness'>

/** Which video file this window plays for a loop (or an own design), and how fast; null when it is drawn. */
export function pickLoopVideo(list: Record<string, LoopVideoEntry>, id: string, design: DesignForVideo | undefined, onScreen: boolean): { file: string; rate: number } | null {
  const e = list[design ? design.id : id]
  if (!e) return null
  if (design ? e.sig !== designVideoSig(design) : e.sig !== undefined) return null
  const file = onScreen ? e.file : e.small
  return file && e.rate > 0 ? { file, rate: e.rate } : null
}

function LoopVideo({ file, rate, style, phase, onShown, onFail }: { file: string; rate: number; style: CSSProperties; phase?: (duration: number) => number; onShown?: () => void; onFail: () => void }) {
  const ref = useRef<HTMLVideoElement>(null)
  const rest = useContext(RestContext)
  const restRef = useRef(rest)
  restRef.current = rest
  const [visible, setVisible] = useState(!phase)
  // Covered by a playing video, or black: the loop pauses (no decoding) and carries on when it shows again.
  useEffect(() => { const v = ref.current; if (!v) return; if (rest) v.pause(); else void v.play().catch(() => undefined) }, [rest])
  useEffect(() => { const v = ref.current; if (v) { v.defaultPlaybackRate = rate; v.playbackRate = rate } }, [rate])
  useEffect(() => {
    const v = ref.current
    if (!v || !phase) return
    // Taking over from the drawing: start where the drawing is now, then fade in once the video really moves.
    let done = false
    const seek = (): void => { if (Number.isFinite(v.duration) && v.duration > 0) v.currentTime = phase(v.duration) }
    const moving = (): void => { if (done || restRef.current) return; done = true; seek(); requestAnimationFrame(() => setVisible(true)) }
    if (v.readyState >= 1) seek(); else v.addEventListener('loadedmetadata', seek, { once: true })
    v.addEventListener('playing', moving)
    return () => { v.removeEventListener('loadedmetadata', seek); v.removeEventListener('playing', moving) }
  }, [phase])
  return (
    <video ref={ref} data-loop-video={ON_SCREEN ? 'full' : 'small'} src={mapMedia(`media://loop-video/${file}`)} autoPlay muted loop playsInline disablePictureInPicture preload="auto"
      style={{ ...style, opacity: visible ? 1 : 0, transition: phase ? 'opacity 600ms ease-in-out' : undefined }}
      onTransitionEnd={() => { if (visible) onShown?.() }} onError={onFail} />
  )
}

/** A built-in SVG loop (or an own design on one): its seamless video when there is one that matches, else drawn as before. */
function BuiltinLoop({ id, still, colors, speed, look, design }: { id: string; still: boolean; colors?: Record<string, string>; speed: number; look?: LoopLook; design?: DesignForVideo }) {
  const mountAt = useRef(performance.now())
  const usable = !still && (design ? true : loopVideoUsable({ colors, speed, look }))
  const list = useLoopVideos(usable)
  const want = usable ? pickLoopVideo(list, id, design, ON_SCREEN) : null
  // Known when the loop appeared: the video plays from the start, nothing is drawn first.
  const [initial] = useState(() => want?.file ?? null)
  const [failed, setFailed] = useState<string | null>(null)
  const [shown, setShown] = useState<string | null>(null)
  const video = want && failed !== want.file ? want : null
  const fromStart = !!video && video.file === initial
  const phase = useMemo(() => (video && !fromStart ? (d: number) => loopVideoPhase((performance.now() - mountAt.current) / 1000, video.rate, d) : undefined), [video?.file, video?.rate, fromStart]) // eslint-disable-line react-hooks/exhaustive-deps
  const drawn = !video || (!fromStart && shown !== video.file)
  // The video's own look: its colours are drawn in already; mirror and the slow zoom are added on top, as for a drawing.
  const videoLook = useMemo<LoopLook | undefined>(() => (look ? { filter: '', mirror: look.mirror, zoomSec: look.zoomSec } : undefined), [look])
  // The same two places every time (drawing, video), so neither starts again when the other comes or goes.
  return (
    <>
      {drawn ? <PictureLoop url={mapMedia(svgMotionUrl(id))} stillUrl={mapMedia(svgMotionThumbUrl(id))} still={still} colors={colors} speed={speed} svg look={look} tag={design?.id ?? id} /> : null}
      {video ? (
        <LookBox key={`v-${video.file}`} look={videoLook}>
          <LoopVideo file={video.file} rate={video.rate} phase={phase} onShown={() => setShown(video.file)} onFail={() => setFailed(video.file)} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
        </LookBox>
      ) : null}
    </>
  )
}

/** The layered loops as HTML, with a design's colours and speed. Built only from the app's presets and #rrggbb colours. */
function layerHtml(id: string, still: boolean, colors?: Record<string, string>, speed = 100): string {
  const l = motionLayers(id)
  if (!l) return ''
  const f = (x: string) => retime(swapColors(x, colors), speed)
  return `<div class="ml-root${still ? ' ml-still' : ''}" style="${f(l.root)}">${l.layers.map((x) => `<div style="${f(x)}"></div>`).join('')}</div>`
}

/** The loop itself (no design): a layered loop, a built-in motion design or an imported file. */
function BaseLoop({ id, still, colors, speed = 100, look, design }: { id: string; still: boolean; colors?: Record<string, string>; speed?: number; look?: LoopLook; design?: DesignForVideo }) {
  const html = useMemo(() => (isLayerLoopId(id) ? layerHtml(id, still, colors, speed) : ''), [id, still, colors, speed])
  if (html) return <LookBox look={look}><div style={{ position: 'absolute', inset: 0 }} dangerouslySetInnerHTML={{ __html: html }} /></LookBox>
  if (svgMotion(id)) return <BuiltinLoop id={id} still={still} colors={colors} speed={speed} look={look} design={design} />
  const asset = motionAssetId(id)
  if (asset !== null) return <PictureLoop url={mapMedia(`media://asset/${asset}`)} still={still} colors={colors} speed={speed} look={look} />
  return null
}

/** Any motion loop by id. An own design that was deleted, or a removed file, shows nothing (the slide colour stays). */
export function AnyMotionLoop({ id, still = false }: { id: string; still?: boolean }) {
  const d = useMotionDesign(id)
  if (!USER_ID.test(id)) return <BaseLoop id={id} still={still} />
  if (!d) return null
  return <DesignedLoop design={d} still={still} />
}

/** An own design drawn: the base loop changed, then its extra layer. Also the editor's live preview (with an unsaved design). */
export function DesignedLoop({ design: d, still = false }: { design: MotionDesign; still?: boolean }) {
  const filter = designFilter(d)
  const over = useMemo(() => effectLayers(d.overlay, d.overlayColor, d.overlayColor2).map((x) => retime(x, d.speed)), [d.overlay, d.overlayColor, d.overlayColor2, d.speed])
  const zoomSec = d.zoom ? Math.round((24 * 100) / d.speed) : 0
  // Round 124: the look goes down to whatever draws the base (a canvas paints it in; anything else gets it as CSS, as before).
  const look = useMemo<LoopLook>(() => ({ filter, mirror: d.mirror, zoomSec }), [filter, d.mirror, zoomSec])
  return (
    <div className={still ? 'ml-still' : undefined} style={{ position: 'absolute', inset: 0, overflow: 'hidden' }} data-motion-design={d.id}>
      <BaseLoop id={d.base} still={still} colors={d.colors} speed={d.speed} look={look} design={d} />
      {over.length > 0 && <div style={{ position: 'absolute', inset: 0 }} dangerouslySetInnerHTML={{ __html: over.map((x) => `<div style="${x}"></div>`).join('') }} />}
    </div>
  )
}
