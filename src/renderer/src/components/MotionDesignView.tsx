import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { create } from 'zustand'
import { isLayerLoopId, motionLayers, effectLayers } from '@shared/motionLoops'
import { designFilter, motionAssetId, retime, svgMotion, svgMotionThumbUrl, svgMotionUrl, swapColors, USER_ID, type MotionDesign } from '@shared/motionDesigns'
import type { Settings } from '@shared/types'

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

function SvgCanvasLoop({ src, style }: { src: string; style: CSSProperties }) {
  const canvas = useRef<HTMLCanvasElement>(null)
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
    const size = (): void => {
      const r = c.getBoundingClientRect()
      const w = Math.max(64, Math.round((r.width || 1920) * window.devicePixelRatio * SVG_LOOP_SCALE))
      const h = Math.max(36, Math.round((r.height || 1080) * window.devicePixelRatio * SVG_LOOP_SCALE))
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h }
    }
    const tick = (now: number): void => {
      if (stop) return
      raf = requestAnimationFrame(tick)
      if (now - last < 1000 / SVG_LOOP_FPS - 2 || document.hidden) return
      last = now
      try {
        // Cover: fill the canvas, cutting off what does not fit (like object-fit: cover).
        const iw = img.naturalWidth || 1920, ih = img.naturalHeight || 1080
        const k = Math.max(c.width / iw, c.height / ih), dw = iw * k, dh = ih * k
        g.drawImage(img, (c.width - dw) / 2, (c.height - dh) / 2, dw, dh)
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
  if (failed) return <img src={src} alt="" draggable={false} style={style} />
  return <canvas ref={canvas} data-svg-loop style={{ ...style, objectFit: undefined, display: 'block' }} />
}

/** An SVG (or picture) with a design's colours and speed. Only an SVG can change; anything else is shown as it is. */
function PictureLoop({ url, still, stillUrl, colors, speed, svg = false }: { url: string; still: boolean; stillUrl?: string; colors?: Record<string, string>; speed: number; svg?: boolean }) {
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
  if (still && stillUrl && !changed) return <img src={stillUrl} alt="" draggable={false} style={style} />
  // An imported background video has the same kind of id; when the file is not a picture, it plays as a video instead.
  if (video) return <video src={url} autoPlay={!still} muted loop playsInline style={style} />
  if (!src) return null
  if (!still && (isSvg || changed)) return <SvgCanvasLoop key={src} src={src} style={style} />
  return <img src={src} alt="" draggable={false} style={style} onError={() => { if (!changed) setVideo(true) }} />
}

/** The layered loops as HTML, with a design's colours and speed. Built only from the app's presets and #rrggbb colours. */
function layerHtml(id: string, still: boolean, colors?: Record<string, string>, speed = 100): string {
  const l = motionLayers(id)
  if (!l) return ''
  const f = (x: string) => retime(swapColors(x, colors), speed)
  return `<div class="ml-root${still ? ' ml-still' : ''}" style="${f(l.root)}">${l.layers.map((x) => `<div style="${f(x)}"></div>`).join('')}</div>`
}

/** The loop itself (no design): a layered loop, a built-in motion design or an imported file. */
function BaseLoop({ id, still, colors, speed = 100 }: { id: string; still: boolean; colors?: Record<string, string>; speed?: number }) {
  const html = useMemo(() => (isLayerLoopId(id) ? layerHtml(id, still, colors, speed) : ''), [id, still, colors, speed])
  if (html) return <div style={{ position: 'absolute', inset: 0 }} dangerouslySetInnerHTML={{ __html: html }} />
  if (svgMotion(id)) return <PictureLoop url={svgMotionUrl(id)} stillUrl={svgMotionThumbUrl(id)} still={still} colors={colors} speed={speed} svg />
  const asset = motionAssetId(id)
  if (asset !== null) return <PictureLoop url={`media://asset/${asset}`} still={still} colors={colors} speed={speed} />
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
  const zoomSec = Math.round((24 * 100) / d.speed)
  return (
    <div className={still ? 'ml-still' : undefined} style={{ position: 'absolute', inset: 0, overflow: 'hidden' }} data-motion-design={d.id}>
      <div style={{ position: 'absolute', inset: 0, filter: filter || undefined, transform: d.mirror ? 'scaleX(-1)' : undefined }}>
        <div style={{ position: 'absolute', inset: 0, animation: d.zoom ? `ml-zoom ${zoomSec}s ease-in-out infinite` : undefined }}>
          <BaseLoop id={d.base} still={still} colors={d.colors} speed={d.speed} />
        </div>
      </div>
      {over.length > 0 && <div style={{ position: 'absolute', inset: 0 }} dangerouslySetInnerHTML={{ __html: over.map((x) => `<div style="${x}"></div>`).join('') }} />}
    </div>
  )
}
