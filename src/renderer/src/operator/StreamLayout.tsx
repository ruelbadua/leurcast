import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { ArrowDown, ArrowUp, Copy, Eye, EyeOff, Image as ImageIcon, LayoutTemplate, Plus, Trash2, Type, X } from 'lucide-react'
import { activeLayoutId, DEFAULT_STREAM_LAYOUT, layoutOf, MAX_SAVED_LAYOUTS, MAX_STREAM_LAYERS, migrateLayouts, newImageLayer, newTextLayer, programRect, PROGRAM_SIZE, type SavedStreamLayout, type StreamBackground, type StreamLayer, type StreamLayout } from '@shared/streamLayout'
import { confirmAsk } from './confirm'
import { MOTION_LOOPS } from '@shared/motionLoops'
import { SVG_MOTIONS } from '@shared/motionDesigns'
import type { MediaAsset } from '@shared/types'
import { mediaUrl, MotionLoopView } from '../components/OutputView'
import { useOperator } from './store'
import { toast } from './Toasts'

const field = 'h-8 rounded-md border border-line bg-base px-2 text-xs text-ink'
const small = 'flex h-8 items-center gap-1.5 rounded-md border border-line bg-raised px-2 text-xs font-semibold text-ink hover:border-muted disabled:opacity-40'
const label = 'flex items-center justify-between gap-2 text-xs'
const newId = (): string => `ly-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const clamp = (n: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, Math.round(n * 10) / 10))
const FONTS = ['Inter', 'Segoe UI', 'Arial', 'Georgia', 'Montserrat', 'Roboto', 'Open Sans', 'Times New Roman']

type Sel = 'background' | 'program' | string

/**
 * Round 146: the stream layout. A canvas the size of the stream: a background (colour, blend, picture, video or motion loop), the
 * program (what the stream shows) in a box that can be made smaller and moved, and layers over it: a logo and words. Drag a box to
 * move it, its corner to size it. Saved with Save; it shows on the stream (and the feed for OBS and vMix, and the recording) only
 * while "Use this layout on the stream" is ticked. The audience screen never changes.
 */
/** The saved layouts the editor starts from: the saved ones, else the Round 146 layout as "Layout 1", else a new one. */
function startList(current: StreamLayout, saved: SavedStreamLayout[]): { list: SavedStreamLayout[]; onAir: string | null } {
  if (saved.length) return { list: saved, onAir: activeLayoutId(current, saved) }
  const m = migrateLayouts(current, [])
  if (m) return { list: m.saved, onAir: current.enabled ? m.saved[0].id : null }
  return { list: [{ id: 'layout-1', name: 'Layout 1', ...layoutOf(DEFAULT_STREAM_LAYOUT) }], onAir: null }
}
const newLayoutId = (): string => `layout-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`

export function StreamLayoutDialog({ onClose }: { onClose: () => void }) {
  const current = useOperator((x) => x.settings.streamLayout) ?? DEFAULT_STREAM_LAYOUT
  const savedList = useOperator((x) => x.settings.streamLayouts) ?? []
  const church = useOperator((x) => x.settings.churchName) ?? ''
  const saveSetting = useOperator((x) => x.saveSetting)
  // Round 147: several saved layouts. The editor works on a copy of the list and the one on the stream; Save writes both.
  const [start] = useState(() => startList(current, savedList))
  const [list, setList] = useState<SavedStreamLayout[]>(start.list)
  const [onAir, setOnAir] = useState<string | null>(start.onAir)
  const [curId, setCurId] = useState<string>(start.onAir ?? start.list[0].id)
  const item = list.find((x) => x.id === curId) ?? list[0]
  const l: StreamLayout = { enabled: onAir === item.id, ...layoutOf(item), id: item.id, name: item.name }
  const [sel, setSel] = useState<Sel>('program')
  const [dirty, setDirty] = useState(false)
  const [images, setImages] = useState<MediaAsset[]>([])
  const [videos, setVideos] = useState<MediaAsset[]>([])
  const canvas = useRef<HTMLDivElement>(null)
  useEffect(() => {
    void window.api.media.list({ query: '', type: 'image', category: null, trashed: false }).then(setImages).catch(() => {})
    void window.api.media.list({ query: '', type: 'video', category: null, trashed: false }).then(setVideos).catch(() => {})
  }, [])
  useEffect(() => {
    const k = (e: KeyboardEvent): void => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [onClose])
  const change = (f: (x: StreamLayout) => StreamLayout): void => {
    const id = item.id
    setList((ls) => ls.map((x) => { if (x.id !== id) return x; const n = f({ enabled: false, ...layoutOf(x), id: x.id, name: x.name }); return { id: x.id, name: x.name, ...layoutOf(n) } }))
    setDirty(true)
  }
  const pick = (id: string): void => { setCurId(id); setSel('program') }
  const rename = (name: string): void => { setList((ls) => ls.map((x) => (x.id === item.id ? { ...x, name } : x))); setDirty(true) }
  const addLayout = (copy: boolean): void => {
    if (list.length >= MAX_SAVED_LAYOUTS) return
    const n: SavedStreamLayout = copy ? { ...structuredClone(item), id: newLayoutId(), name: `${item.name} copy`.slice(0, 60) } : { id: newLayoutId(), name: `Layout ${list.length + 1}`, ...layoutOf(DEFAULT_STREAM_LAYOUT) }
    setList((ls) => [...ls, n]); setCurId(n.id); setSel('program'); setDirty(true)
  }
  const removeLayout = async (): Promise<void> => {
    if (list.length <= 1) return
    if (!(await confirmAsk(`Delete the stream layout "${item.name}"?${onAir === item.id ? ' It is on the stream now: the stream goes back to the full program when you save.' : ''}`, { title: 'Delete layout', ok: 'Delete', danger: true }))) return
    const rest = list.filter((x) => x.id !== item.id)
    if (onAir === item.id) setOnAir(null)
    setList(rest); setCurId(rest[0].id); setSel('program'); setDirty(true)
  }
  const setBg = (p: Partial<StreamBackground>): void => change((x) => ({ ...x, background: { ...x.background, ...p } }))
  const setLayer = (id: string, p: Partial<StreamLayer>): void => change((x) => ({ ...x, layers: x.layers.map((y) => (y.id === id ? ({ ...y, ...p } as StreamLayer) : y)) }))
  const layer = l.layers.find((y) => y.id === sel) ?? null
  const save = async (): Promise<void> => {
    const clean = list.map((x) => ({ ...x, name: x.name.trim().slice(0, 60) || 'Layout' }))
    const air = onAir ? clean.find((x) => x.id === onAir) ?? null : null
    try {
      await saveSetting('streamLayouts', clean)
      await saveSetting('streamLayout', air ? { enabled: true, ...layoutOf(air), id: air.id, name: air.name } : { ...current, enabled: false })
      setList(clean); setDirty(false)
      toast(air ? `Stream layouts saved. The stream shows "${air.name}".` : 'Stream layouts saved. No layout is on the stream.', 'ok')
    } catch (e) { toast(e instanceof Error ? e.message : String(e), 'warn') }
  }
  const addLayer = (kind: 'image' | 'text'): void => {
    const y = kind === 'text' ? newTextLayer(newId()) : newImageLayer(newId(), images[0]?.id ?? null)
    change((x) => ({ ...x, layers: [...x.layers, y].slice(0, MAX_STREAM_LAYERS) })); setSel(y.id)
  }
  const moveLayer = (id: string, d: number): void => change((x) => { const a = [...x.layers]; const i = a.findIndex((y) => y.id === id), j = i + d; if (i < 0 || j < 0 || j >= a.length) return x; [a[i], a[j]] = [a[j], a[i]]; return { ...x, layers: a } })

  // Dragging: the box (move) or its corner (size), in shares of the canvas.
  const drag = (e: RPointerEvent, target: Sel, mode: 'move' | 'size'): void => {
    e.preventDefault(); e.stopPropagation(); setSel(target)
    const r = canvas.current?.getBoundingClientRect(); if (!r) return
    const sx = e.clientX, sy = e.clientY
    const start = target === 'program' ? { ...l.program } : l.layers.find((y) => y.id === target)
    if (!start) return
    const el = e.currentTarget as HTMLElement
    el.setPointerCapture?.(e.pointerId)
    const onMove = (ev: PointerEvent): void => {
      const dx = ((ev.clientX - sx) / r.width) * 100, dy = ((ev.clientY - sy) / r.height) * 100
      if (target === 'program') {
        const p = start as StreamLayout['program']
        if (mode === 'move') change((x) => ({ ...x, program: { ...x.program, x: clamp(p.x + dx, 0, 100 - x.program.size), y: clamp(p.y + dy, 0, 100 - x.program.size) } }))
        else change((x) => { const size = clamp(p.size + Math.max(dx, dy), PROGRAM_SIZE.min, Math.min(PROGRAM_SIZE.max, 100 - Math.max(p.x, p.y))); return { ...x, program: { ...x.program, size } } })
      } else {
        const s = start as StreamLayer
        if (mode === 'move') setLayer(s.id, { x: clamp(s.x + dx, -20, 100), y: clamp(s.y + dy, -20, 100) })
        else setLayer(s.id, { w: clamp(s.w + dx, 2, 150), h: clamp(s.h + dy, 2, 150) })
      }
    }
    const onUp = (): void => { window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp) }
    window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp)
  }

  const b = l.background
  const pr = programRect(l.program)
  const CW = 576, CH = 324 // the canvas preview, 16:9
  const handle = (target: Sel) => <span aria-hidden onPointerDown={(e) => drag(e, target, 'size')} className="absolute -bottom-1.5 -right-1.5 h-3 w-3 cursor-nwse-resize rounded-sm border border-white bg-preview" />
  return createPortal(
    <div className="fixed inset-0 z-[150] flex items-center justify-center bg-black/60 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div role="dialog" aria-modal="true" aria-label="Stream layout" data-stream-layout className="flex max-h-[92vh] w-full max-w-5xl flex-col gap-3 overflow-hidden rounded-xl border border-line bg-panel p-4 text-sm text-ink shadow-2xl">
        <div className="flex items-center gap-2">
          <LayoutTemplate size={16} aria-hidden /><b className="flex-1">Stream layout</b>
          <button className={small} aria-label="Close" onClick={onClose}><X size={14} aria-hidden /></button>
        </div>
        <p className="text-xs text-muted">How the stream looks (the stream, the feed for OBS and vMix and the recording): a background, the program (what the stream shows) in a box, and a logo or words over it. Drag a box to move it and its corner to size it. The audience screen never changes.</p>
        <div className="flex flex-wrap items-center gap-1.5" data-layout-list>
          <select className={`${field} min-w-0 max-w-[14rem]`} aria-label="Saved layouts" value={item.id} onChange={(e) => pick(e.target.value)} data-layout-select>
            {list.map((x) => <option key={x.id} value={x.id}>{x.name}{onAir === x.id ? ' (on the stream)' : ''}</option>)}
          </select>
          <input className={`${field} w-44`} aria-label="Layout name" maxLength={60} value={item.name} onChange={(e) => rename(e.target.value)} data-layout-name />
          <button className={small} disabled={list.length >= MAX_SAVED_LAYOUTS} onClick={() => addLayout(false)} data-layout-new><Plus size={14} aria-hidden /> New</button>
          <button className={small} disabled={list.length >= MAX_SAVED_LAYOUTS} onClick={() => addLayout(true)} data-layout-copy><Copy size={14} aria-hidden /> Duplicate</button>
          <button className={small} disabled={list.length <= 1} onClick={() => void removeLayout()} aria-label="Delete this layout" data-layout-delete><Trash2 size={14} aria-hidden /></button>
          <label className="ml-auto flex items-center gap-2 text-xs font-semibold">
            <input type="checkbox" checked={onAir === item.id} onChange={(e) => { setOnAir(e.target.checked ? item.id : null); setDirty(true) }} data-layout-enabled />
            Use this layout on the stream
          </label>
        </div>
        <div className="flex min-h-0 flex-1 gap-3 overflow-y-auto">
          <div className="flex shrink-0 flex-col gap-2">
            <div ref={canvas} data-layout-canvas className="relative overflow-hidden rounded-md border border-line" style={{ width: CW, height: CH, background: b.kind === 'gradient' ? `linear-gradient(${b.angle}deg, ${b.color}, ${b.color2})` : b.color }} onPointerDown={() => setSel('background')}>
              {b.kind === 'image' && b.assetId !== null && <img src={mediaUrl('asset', b.assetId)} alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover" />}
              {b.kind === 'video' && b.assetId !== null && <img src={mediaUrl('thumb', b.assetId)} alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover" />}
              {b.kind === 'motion' && b.motion && <div className="absolute inset-0" style={{ transform: `scale(${CW / 1920})`, transformOrigin: '0 0', width: 1920, height: 1080 }}><MotionLoopView id={b.motion} /></div>}
              {b.kind !== 'color' && b.kind !== 'gradient' && b.dim > 0 && <div className="absolute inset-0" style={{ background: `rgba(0,0,0,${b.dim / 100})` }} />}
              <div data-layout-program onPointerDown={(e) => drag(e, 'program', 'move')} className={`absolute grid cursor-move place-items-center text-center ${sel === 'program' ? 'outline outline-2 outline-preview' : ''}`}
                style={{ left: `${pr.x}%`, top: `${pr.y}%`, width: `${pr.w}%`, height: `${pr.h}%`, borderRadius: `${(l.program.radius / 100) * CH * pr.h / 100}px`, background: 'linear-gradient(160deg,#1f2937,#0b1220)', boxShadow: [l.program.border > 0 ? `0 0 0 ${Math.max(1, l.program.border * CH / 1080)}px ${l.program.borderColor}` : '', l.program.shadow ? '0 6px 18px rgba(0,0,0,.55)' : ''].filter(Boolean).join(',') || undefined }}>
                <div className="pointer-events-none text-[11px] font-semibold text-white/80">Program<div className="font-normal text-white/50">what the stream shows · {Math.round(pr.w)}%</div></div>
                {sel === 'program' && handle('program')}
              </div>
              {l.layers.map((y) => (
                <div key={y.id} data-layout-layer={y.kind} onPointerDown={(e) => drag(e, y.id, 'move')} className={`absolute flex cursor-move items-center ${sel === y.id ? 'outline outline-2 outline-preview' : ''} ${y.visible ? '' : 'opacity-30'}`}
                  style={{ left: `${y.x}%`, top: `${y.y}%`, width: `${y.w}%`, height: `${y.h}%`, opacity: y.visible ? y.opacity / 100 : 0.3, justifyContent: y.kind === 'text' ? (y.align === 'left' ? 'flex-start' : y.align === 'right' ? 'flex-end' : 'center') : 'center' }}>
                  {y.kind === 'image' ? (y.assetId !== null ? <img src={mediaUrl('asset', y.assetId)} alt="" draggable={false} className="pointer-events-none h-full w-full" style={{ objectFit: y.fit }} /> : <span className="text-[10px] text-white/70">Pick a picture</span>) : (
                    <span className="pointer-events-none whitespace-pre-wrap" style={{ fontFamily: `"${y.font}", "Segoe UI", sans-serif`, fontSize: (y.size / 100) * CH, color: y.color, fontWeight: y.bold ? 700 : 400, textAlign: y.align, lineHeight: 1.15, textShadow: y.shadow ? '0 2px 6px rgba(0,0,0,.7)' : undefined, background: y.plate ? y.plateColor : undefined, padding: y.plate ? '.15em .5em' : undefined, borderRadius: y.plate ? '.2em' : undefined }}>
                      {y.text.replace(/\{church\}/gi, church || 'Church').replace(/\{time\}/gi, new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })).replace(/\{date\}/gi, new Date().toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' }))}
                    </span>
                  )}
                  {sel === y.id && handle(y.id)}
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button className={`${small} ${sel === 'background' ? '!border-preview' : ''}`} onClick={() => setSel('background')} data-layout-pick="background">Background</button>
              <button className={`${small} ${sel === 'program' ? '!border-preview' : ''}`} onClick={() => setSel('program')} data-layout-pick="program">Program</button>
              <button className={small} disabled={l.layers.length >= MAX_STREAM_LAYERS} onClick={() => addLayer('image')} data-layout-add="image"><ImageIcon size={14} aria-hidden /> Logo or picture</button>
              <button className={small} disabled={l.layers.length >= MAX_STREAM_LAYERS} onClick={() => addLayer('text')} data-layout-add="text"><Type size={14} aria-hidden /> Words</button>
            </div>
            <ol className="flex flex-col gap-1" aria-label="Layers over the program, top last">
              {l.layers.map((y, i) => (
                <li key={y.id} className={`flex items-center gap-1.5 rounded-md border px-1.5 py-1 text-xs ${sel === y.id ? 'border-preview bg-preview/10' : 'border-line bg-raised'}`}>
                  {y.kind === 'image' ? <ImageIcon size={13} aria-hidden /> : <Type size={13} aria-hidden />}
                  <button className="min-w-0 flex-1 truncate text-left" onClick={() => setSel(y.id)}>{y.name}{y.kind === 'text' ? `: ${y.text}` : ''}</button>
                  <button className={small} aria-label={y.visible ? 'Hide' : 'Show'} onClick={() => setLayer(y.id, { visible: !y.visible })}>{y.visible ? <Eye size={13} aria-hidden /> : <EyeOff size={13} aria-hidden />}</button>
                  <button className={small} aria-label="Move down" disabled={i === 0} onClick={() => moveLayer(y.id, -1)}><ArrowDown size={13} aria-hidden /></button>
                  <button className={small} aria-label="Move up" disabled={i === l.layers.length - 1} onClick={() => moveLayer(y.id, 1)}><ArrowUp size={13} aria-hidden /></button>
                  <button className={small} aria-label="Remove" onClick={() => { change((x) => ({ ...x, layers: x.layers.filter((z) => z.id !== y.id) })); setSel('program') }}><Trash2 size={13} aria-hidden /></button>
                </li>
              ))}
            </ol>
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-2" data-layout-panel={sel === 'background' || sel === 'program' ? sel : 'layer'}>
            {sel === 'background' && (<>
              <b className="text-xs">Background</b>
              <label className={label}>Kind
                <select className={field} aria-label="Background kind" value={b.kind} onChange={(e) => setBg({ kind: e.target.value as StreamBackground['kind'], ...(e.target.value === 'motion' && !b.motion ? { motion: MOTION_LOOPS[0]?.id ?? null } : {}), ...((e.target.value === 'image' || e.target.value === 'video') ? { assetId: (e.target.value === 'image' ? images : videos)[0]?.id ?? null } : {}) })}>
                  <option value="color">Colour</option><option value="gradient">Blend of two colours</option><option value="image">Picture</option><option value="video">Video (silent, looping)</option><option value="motion">Motion loop</option>
                </select>
              </label>
              {(b.kind === 'color' || b.kind === 'gradient') && <label className={label}>Colour<input type="color" aria-label="Background colour" value={b.color} onChange={(e) => setBg({ color: e.target.value })} /></label>}
              {b.kind === 'gradient' && (<>
                <label className={label}>Second colour<input type="color" aria-label="Second colour" value={b.color2} onChange={(e) => setBg({ color2: e.target.value })} /></label>
                <label className={label}>Direction<input type="range" min={0} max={360} value={b.angle} onChange={(e) => setBg({ angle: Number(e.target.value) })} aria-label="Direction" /></label>
              </>)}
              {(b.kind === 'image' || b.kind === 'video') && (
                <label className={label}>{b.kind === 'image' ? 'Picture' : 'Video'}
                  <select className={`${field} min-w-0 max-w-[60%]`} aria-label="Background file" value={b.assetId ?? ''} onChange={(e) => setBg({ assetId: e.target.value ? Number(e.target.value) : null })}>
                    <option value="">Choose…</option>
                    {(b.kind === 'image' ? images : videos).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                  </select>
                </label>
              )}
              {b.kind === 'motion' && (
                <label className={label}>Motion loop
                  <select className={`${field} min-w-0 max-w-[60%]`} aria-label="Motion loop" value={b.motion ?? ''} onChange={(e) => setBg({ motion: e.target.value || null })}>
                    {MOTION_LOOPS.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                    {SVG_MOTIONS.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                  </select>
                </label>
              )}
              {b.kind !== 'color' && b.kind !== 'gradient' && <label className={label}>Darken {b.dim}%<input type="range" min={0} max={80} value={b.dim} onChange={(e) => setBg({ dim: Number(e.target.value) })} aria-label="Darken" /></label>}
              <p className="text-[11px] text-muted">The background shows around the program, and through a slide with a see-through background.</p>
            </>)}
            {sel === 'program' && (<>
              <b className="text-xs">Program</b>
              <label className={label}>Size {Math.round(l.program.size)}%<input type="range" min={PROGRAM_SIZE.min} max={PROGRAM_SIZE.max} value={l.program.size} aria-label="Program size" data-layout-size
                onChange={(e) => change((x) => { const size = Number(e.target.value); return { ...x, program: { ...x.program, size, x: Math.min(x.program.x, 100 - size), y: Math.min(x.program.y, 100 - size) } } })} /></label>
              <div className="flex flex-wrap gap-1.5">
                {([['Full', 100, 0, 0], ['Left', 76, 3, 12], ['Centre', 80, 10, 10], ['Right', 76, 21, 12]] as const).map(([n, size, x, y]) => (
                  <button key={n} className={small} onClick={() => change((v) => ({ ...v, program: { ...v.program, size, x, y } }))}>{n}</button>
                ))}
              </div>
              <label className={label}>Rounded corners<input type="range" min={0} max={20} value={l.program.radius} onChange={(e) => change((x) => ({ ...x, program: { ...x.program, radius: Number(e.target.value) } }))} aria-label="Rounded corners" /></label>
              <label className={label}>Border {l.program.border}px<input type="range" min={0} max={30} value={l.program.border} onChange={(e) => change((x) => ({ ...x, program: { ...x.program, border: Number(e.target.value) } }))} aria-label="Border" /></label>
              <label className={label}>Border colour<input type="color" value={l.program.borderColor} onChange={(e) => change((x) => ({ ...x, program: { ...x.program, borderColor: e.target.value } }))} aria-label="Border colour" /></label>
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={l.program.shadow} onChange={(e) => change((x) => ({ ...x, program: { ...x.program, shadow: e.target.checked } }))} /> Shadow</label>
              <p className="text-[11px] text-muted">The program is everything the stream shows: the slides, the camera scene, web pages, videos and the countdown. Props, messages and Black stay over the whole stream.</p>
            </>)}
            {layer && (<>
              <input className={field} aria-label="Layer name" value={layer.name} maxLength={60} onChange={(e) => setLayer(layer.id, { name: e.target.value })} />
              {layer.kind === 'image' ? (<>
                <label className={label}>Picture
                  <select className={`${field} min-w-0 max-w-[60%]`} aria-label="Layer picture" value={layer.assetId ?? ''} onChange={(e) => setLayer(layer.id, { assetId: e.target.value ? Number(e.target.value) : null })}>
                    <option value="">Choose…</option>
                    {images.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                  </select>
                </label>
                <label className={label}>Fit<select className={field} value={layer.fit} onChange={(e) => setLayer(layer.id, { fit: e.target.value as 'contain' | 'cover' })} aria-label="Fit"><option value="contain">Whole picture</option><option value="cover">Fill the box</option></select></label>
                {images.length === 0 && <p className="text-[11px] text-muted">Add the logo to the media library first.</p>}
              </>) : (<>
                <textarea className={`${field} h-16 py-1`} aria-label="Words" maxLength={300} value={layer.text} onChange={(e) => setLayer(layer.id, { text: e.target.value })} data-layout-text />
                <p className="text-[11px] text-muted">{'{time}'}, {'{date}'} and {'{church}'} are filled in.</p>
                <label className={label}>Font<input className={field} list="stream-layout-fonts" aria-label="Font" value={layer.font} onChange={(e) => setLayer(layer.id, { font: e.target.value.slice(0, 80) || 'Inter' })} /></label>
                <datalist id="stream-layout-fonts">{FONTS.map((f) => <option key={f} value={f} />)}</datalist>
                <label className={label}>Size<input type="range" min={1} max={20} step={0.5} value={layer.size} onChange={(e) => setLayer(layer.id, { size: Number(e.target.value) })} aria-label="Text size" /></label>
                <label className={label}>Colour<input type="color" value={layer.color} onChange={(e) => setLayer(layer.id, { color: e.target.value })} aria-label="Text colour" /></label>
                <label className={label}>Align<select className={field} value={layer.align} onChange={(e) => setLayer(layer.id, { align: e.target.value as 'left' })} aria-label="Align"><option value="left">Left</option><option value="center">Centre</option><option value="right">Right</option></select></label>
                <div className="flex flex-wrap gap-3 text-xs">
                  <label className="flex items-center gap-1.5"><input type="checkbox" checked={layer.bold} onChange={(e) => setLayer(layer.id, { bold: e.target.checked })} /> Bold</label>
                  <label className="flex items-center gap-1.5"><input type="checkbox" checked={layer.shadow} onChange={(e) => setLayer(layer.id, { shadow: e.target.checked })} /> Shadow</label>
                  <label className="flex items-center gap-1.5"><input type="checkbox" checked={layer.plate} onChange={(e) => setLayer(layer.id, { plate: e.target.checked })} /> Plate</label>
                  {layer.plate && <input type="color" value={layer.plateColor} onChange={(e) => setLayer(layer.id, { plateColor: e.target.value })} aria-label="Plate colour" />}
                </div>
              </>)}
              <label className={label}>See-through {100 - layer.opacity}%<input type="range" min={0} max={100} value={100 - layer.opacity} onChange={(e) => setLayer(layer.id, { opacity: 100 - Number(e.target.value) })} aria-label="See-through" /></label>
            </>)}
          </div>
        </div>
        <div className="flex items-center justify-end gap-2">
          {dirty && <span className="mr-auto text-[11px] text-warn">Not saved yet</span>}
          <button className={small} onClick={onClose}>Cancel</button>
          <button className="flex h-8 items-center rounded-md bg-preview px-3 text-xs font-semibold text-onaccent hover:brightness-110" onClick={() => void save()} data-layout-save>Save layout</button>
        </div>
      </div>
    </div>,
    document.body
  )
}
