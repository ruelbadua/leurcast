import { useEffect, useMemo, useState, type CSSProperties } from 'react'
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

/** An SVG (or picture) with a design's colours and speed. Only an SVG can change; anything else is shown as it is. */
function PictureLoop({ url, still, stillUrl, colors, speed }: { url: string; still: boolean; stillUrl?: string; colors?: Record<string, string>; speed: number }) {
  const changed = !!(colors && Object.keys(colors).length) || speed !== 100
  const [src, setSrc] = useState<string | null>(changed ? null : url)
  const [video, setVideo] = useState(false)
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
  return src ? <img src={src} alt="" draggable={false} style={style} onError={() => { if (!changed) setVideo(true) }} /> : null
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
  if (svgMotion(id)) return <PictureLoop url={svgMotionUrl(id)} stillUrl={svgMotionThumbUrl(id)} still={still} colors={colors} speed={speed} />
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
