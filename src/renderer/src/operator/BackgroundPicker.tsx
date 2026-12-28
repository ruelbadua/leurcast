import { Fragment, useEffect, useRef, useState } from 'react'
import { MOTION_LOOPS } from '@shared/motionLoops'
import type { MotionDesign } from '@shared/motionDesigns'
import { useMotionDesigns } from '../components/MotionDesignView'
import { isHeavyLoop, useMotionCatalog } from './motionCatalog'
import { MotionDesignEditor } from './MotionDesignEditor'
import { MotionLoopView } from '../components/OutputView'
import { Modal } from './Panels'
import { Check, Film, ImageIcon, Music, Paintbrush, Pause, Play, Plus } from 'lucide-react'
import type { BackgroundMedia, MediaAsset } from '@shared/types'
import { mediaUrl } from '../components/OutputView'
import { useMedia } from './mediaStore'
import { loopFeature } from '@shared/planGates'
import { FEATURES, can } from '@shared/license'
import { requireFeature, useLicense } from './licenseStore'
import { ProMark } from './LicenseCard'
import { StockDialog } from './StockView'
import { RangeInput } from './RangeInput'

const btn = 'rounded-sm border border-line bg-raised px-2.5 py-1.5 text-xs hover:border-muted'

/** A small preview of a library file: its thumbnail, or an icon when it has none (audio, or not measured yet). */
export function MediaThumb({ asset, className = '' }: { asset: MediaAsset; className?: string }) {
  const Icon = asset.type === 'audio' ? Music : asset.type === 'video' ? Film : ImageIcon
  // An imported motion loop (SVG, GIF) shows the file itself, so it moves; a still thumbnail would hide what it is.
  const moving = asset.category === 'motion' && asset.type === 'image'
  return asset.hasThumbnail || asset.type === 'image' ? (
    <img src={mediaUrl(asset.hasThumbnail && !moving ? 'thumb' : 'asset', asset.id)} alt="" draggable={false} className={`object-cover ${className}`} />
  ) : (
    <div className={`grid place-items-center bg-base text-muted ${className}`}><Icon size={22} aria-hidden /></div>
  )
}

/**
 * A loop drawn small. With `animate` it plays while it is on screen (round 42: a page of loops plays, as a loop page should; the
 * ones scrolled out of sight pause, so a long list stays light). Without it, it is a still frame (lists). Round 44: animated files
 * (motion designs, imported loops and designs made from them) show their still picture in lists; the large preview plays them.
 */
export function MotionThumb({ id, className = '', animate = false }: { id: string; className?: string; animate?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const [seen, setSeen] = useState(true)
  const design = useMotionDesigns((s) => s.list.find((d) => d.id === id))
  const heavy = isHeavyLoop(id, design?.base)
  useEffect(() => {
    const el = ref.current
    if (!animate || !el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver((e) => setSeen(e.some((x) => x.isIntersecting)), { rootMargin: '80px' })
    io.observe(el)
    return () => io.disconnect()
  }, [animate])
  const playing = animate && seen && !heavy
  // Pausing is a class on the wrapper, so the loop's layers are never rebuilt: playing again continues without a jump.
  return <div ref={ref} data-playing={playing ? '' : undefined} className={`relative overflow-hidden bg-black ${playing ? '' : 'ml-still'} ${className}`}><MotionLoopView id={id} still={heavy} /></div>
}

/**
 * Every motion loop (round 41, round 44): your own designs, the built-in motion designs, the built-in loops and the loops imported
 * into the media library. Click one and it plays large at once, with sample words over it and the Darken amount, BEFORE anything
 * changes. "Use this loop" (or a double-click, or Enter) applies it. "Customise…" opens the motion loop editor on it.
 * Without `onPick` it is a preview only (the media library). With `onPickAsset`, an imported file is given as a library file
 * (slide backgrounds); without it, as the loop id a-<asset> (the countdown).
 */
export function MotionLoopDialog({ current, onPick, onPickAsset, onClose, dim: dim0 = 20 }: {
  current: string | null
  onPick?: (id: string, dim: number) => void
  /** Round 43b: an imported motion loop (SVG, GIF) from the media library was chosen. */
  onPickAsset?: (asset: MediaAsset, dim: number) => void
  onClose: () => void
  dim?: number
}) {
  const importMotion = useMedia((s) => s.importMotion)
  const { sections, all, find } = useMotionCatalog()
  const [sel, setSel] = useState<string>(current && find(current) ? current : MOTION_LOOPS[0].id)
  const [dim, setDim] = useState(dim0)
  const [playing, setPlaying] = useState(true)
  const [words, setWords] = useState(true)
  const [editing, setEditing] = useState<{ base: string; design?: MotionDesign } | null>(null)
  const designs = useMotionDesigns((s) => s.list)
  const entry = find(sel) ?? all[0]
  const own = entry?.kind === 'imported' ? entry.asset : undefined
  const canUse = own && onPickAsset ? true : !!onPick
  // Round 109: built-in loops need Pro and motion designs Studio; your own imported and edited loops are free.
  const lic = useLicense((st) => st)
  const lockedFor = (id: string) => { const f = loopFeature(id); return f && lic.loaded && !can(lic.state, f) ? f : null }
  const apply = async (id = sel) => {
    const e = find(id)
    if (e?.kind === 'imported' && e.asset && onPickAsset) { onPickAsset(e.asset, dim); onClose(); return }
    if (!onPick) return
    const f = loopFeature(id)
    if (f && id !== current && !(await requireFeature(f))) return
    onPick(id, dim); onClose()
  }
  const move = (d: number) => { const i = all.findIndex((m) => m.id === sel); const n = all[(i + d + all.length) % all.length]; setSel(n.id); document.querySelector<HTMLElement>(`[data-loop="${n.id}"]`)?.focus() }
  const customise = () => {
    const d = designs.find((x) => x.id === sel)
    setEditing(d ? { base: d.base, design: d } : { base: sel })
  }
  return (
    <Modal title="Motion loops" width={1040} onClose={onClose}>
      {editing && <MotionDesignEditor base={editing.base} design={editing.design} onClose={() => setEditing(null)} onSaved={(id) => { setSel(id); setEditing(null) }} />}
      <div className="flex flex-col gap-4 md:flex-row" data-motion-dialog>
        <div className="flex flex-col gap-2 md:sticky md:top-0 md:w-[46%] md:shrink-0 md:self-start">
          <div className={`relative aspect-video w-full overflow-hidden rounded-lg border border-line bg-black ${playing ? '' : 'ml-still'}`} data-motion-preview={sel} aria-label={`Preview: ${entry?.name ?? ''}`} role="img">
            <MotionLoopView id={sel} />
            {dim > 0 && <div className="absolute inset-0" style={{ background: `rgba(0,0,0,${dim / 100})` }} />}
            {words && <div className="absolute inset-0 grid place-items-center px-[8%] text-center text-[clamp(14px,2.4vw,26px)] font-semibold leading-snug text-white [text-shadow:0_2px_8px_rgba(0,0,0,.6)]">Amazing grace, how sweet the sound<br />that saved a wretch like me</div>}
            <span className="absolute left-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-semibold text-white">Preview</span>
          </div>
          <div className="flex items-baseline justify-between gap-2"><b className="text-sm text-ink">{entry?.name}</b><span className="text-xs text-muted">{entry?.kind === 'imported' ? 'Imported motion loop' : entry?.sub}</span></div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
            <button className={`${btn} flex items-center gap-1`} aria-pressed={!playing} onClick={() => setPlaying(!playing)}>{playing ? <><Pause size={13} aria-hidden /> Pause</> : <><Play size={13} aria-hidden /> Play</>}</button>
            <button className={`${btn} flex items-center gap-1`} onClick={customise} data-motion-customise title="Change its colours, speed and effects, and keep it as your own design"><Paintbrush size={13} aria-hidden /> {entry?.kind === 'own' ? 'Edit design…' : 'Customise…'}</button>
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={words} onChange={(e) => setWords(e.target.checked)} /> Sample words</label>
            <label className="flex min-w-[160px] flex-1 items-center gap-2">Darken <RangeInput aria-label="Darken" min={0} max={80} value={dim} onChange={(e) => setDim(Number(e.target.value))} className="flex-1" /> <span className="w-8 text-right tabular-nums">{dim}%</span></label>
          </div>
          {canUse ? (
            <div className="mt-1 flex gap-2">
              <button className="flex-1 rounded-lg bg-preview px-3 py-2 text-sm font-semibold text-onaccent hover:brightness-110" data-motion-apply onClick={() => void apply()}><Check size={15} className="mr-1 inline" aria-hidden />Use this loop</button>
              <button className={`${btn} px-4 text-sm`} onClick={onClose}>Cancel</button>
            </div>
          ) : <p className="text-xs text-muted">To use a loop, choose <b className="text-ink">Motion…</b> in any background chooser (a song, a presentation, a slide or the countdown).</p>}
        </div>
        <ul className="grid min-w-0 flex-1 grid-cols-[repeat(auto-fill,minmax(132px,1fr))] content-start gap-2" role="listbox" aria-label="Motion loops"
          onKeyDown={(e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); move(1) } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); move(-1) } else if (e.key === 'Enter') { e.preventDefault(); void apply() } }}>
          {sections.map((sec) => (
            <Fragment key={sec.key}>
              <li className="col-span-full mt-1 flex flex-wrap items-center gap-2 text-xs font-semibold text-ink first:mt-0" data-loop-section={sec.key}>
                {sec.title} <span className="font-normal text-muted">({sec.entries.length})</span>
                {sec.key === 'own' && <button className={`${btn} ml-auto font-normal`} onClick={() => setEditing({ base: sel.startsWith('u-') ? (designs.find((d) => d.id === sel)?.base ?? MOTION_LOOPS[0].id) : sel })} data-new-design><Plus size={12} className="mr-0.5 inline" aria-hidden />New design</button>}
                {sec.key === 'imported' && <button className={`${btn} ml-auto font-normal`} onClick={() => void importMotion()} data-import-motion-dialog>Import motion loop (SVG, GIF)…</button>}
              </li>
              {sec.entries.length === 0 && <li className="col-span-full text-xs text-muted">{sec.key === 'own' ? 'Choose any loop and press Customise… to make it yours: new colours, speed, a colour shift, mirror, slow zoom and an extra moving layer.' : 'Moving SVG designs and animated GIFs you import appear here and in the media library under Motion loops.'}</li>}
              {sec.entries.map((m) => {
                const on = m.id === sel
                return (
                  <li key={m.id} role="option" aria-selected={on}>
                    <button data-loop={m.id} data-own-loop={m.asset?.id} tabIndex={on ? 0 : -1} onClick={() => setSel(m.id)} onDoubleClick={() => void apply(m.id)}
                      title={onPick || (m.asset && onPickAsset) ? `${m.name}: click to preview, double-click to use` : `${m.name}: click to preview`}
                      className={`relative block w-full overflow-hidden rounded-lg border-2 text-left transition-colors ${on ? 'border-preview ring-2 ring-preview/30' : 'border-line hover:border-muted'}`}>
                      {m.asset ? <MediaThumb asset={m.asset} className="aspect-video w-full" /> : <MotionThumb id={m.id} animate className="aspect-video w-full" />}
                      {on && <span className="absolute right-1.5 top-1.5 grid h-5 w-5 place-items-center rounded-full bg-preview text-onaccent"><Check size={12} aria-hidden /></span>}
                      {(onPick || onPickAsset) && current === m.id && <span className="absolute left-1.5 top-1.5 rounded-sm bg-black/60 px-1.5 text-[10px] text-white">In use</span>}
                      <span className="flex items-center justify-between gap-1 bg-raised px-2 py-1 text-[11px]"><span className="truncate font-semibold text-ink">{m.name}</span>{lockedFor(m.id) ? <ProMark tier={FEATURES[lockedFor(m.id)!].tier} /> : <span className="shrink-0 truncate text-muted">{m.sub}</span>}</span>
                    </button>
                  </li>
                )
              })}
            </Fragment>
          ))}
        </ul>
      </div>
    </Modal>
  )
}

/** Choose an image or video from the media library, with how much to darken it and how it fills the screen. */
export function BackgroundPicker({ value, onChange }: { value: BackgroundMedia | null; onChange: (m: BackgroundMedia | null) => void }) {
  const library = useMedia((s) => s.library)
  const [stock, setStock] = useState(false)
  const [motion, setMotion] = useState(false)
  const { find } = useMotionCatalog()
  const loop = value?.kind === 'motion' && value.motion ? find(value.motion) ?? { id: value.motion, name: 'Motion loop' } : undefined
  const openPicker = useMedia((s) => s.openPicker)
  const asset = value && value.kind !== 'motion' ? library.find((a) => a.id === value.assetId) : undefined
  const choose = () => openPicker({
    title: 'Choose a background', types: ['image', 'video'],
    onPick: (a) => onChange({ assetId: a.id, kind: a.type === 'video' ? 'video' : 'image', dim: value?.dim ?? 30, fit: value?.fit ?? 'cover' })
  })
  return (
    <div className="flex flex-col gap-2 text-xs text-muted">
      {motion && <MotionLoopDialog current={loop?.id ?? null} onClose={() => setMotion(false)}
        dim={value?.dim ?? 20} onPick={(id, dim) => onChange({ assetId: 0, kind: 'motion', motion: id, dim, fit: 'cover' })}
        onPickAsset={(a, dim) => onChange({ assetId: a.id, kind: a.type === 'video' ? 'video' : 'image', dim, fit: 'cover' })} />}
      {stock && <StockDialog onClose={() => setStock(false)} onUse={(a) => onChange({ assetId: a.id, kind: a.type === 'video' ? 'video' : 'image', dim: value?.dim ?? 30, fit: value?.fit ?? 'cover' })} />}
      {/* The buttons wrap under the name when the panel is narrow, so nothing is pushed out of sight. */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex min-w-[180px] flex-1 items-center gap-3">
          {loop ? <MotionThumb id={loop.id} className="h-12 w-20 shrink-0 rounded-sm border border-line" /> : asset ? <MediaThumb asset={asset} className="h-12 w-20 shrink-0 rounded-sm border border-line" /> : <div className="grid h-12 w-20 shrink-0 place-items-center rounded-sm border border-dashed border-line">None</div>}
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm text-ink" title={loop ? loop.name : asset?.name}>{loop ? `${loop.name} (motion loop)` : value ? (asset ? `${asset.name}${asset.category === 'motion' ? ' (motion loop)' : ''}` : 'File removed from the library') : 'No image or video'}</div>
            {value && !asset && !loop && <div className="text-warn">The file is gone, so only the color shows.</div>}
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button className={btn} onClick={choose}>{value ? 'Change…' : 'Choose…'}</button>
          <button className={btn} onClick={() => setMotion(true)} title="Moving backgrounds: the built-in loops and the ones you imported">Motion…</button>
          <button className={btn} onClick={() => setStock(true)} title="Search free photos and videos from Pexels">Stock…</button>
          {value && <button className={btn} onClick={() => onChange(null)}>Remove</button>}
        </div>
      </div>
      {value && (
        <>
          <label className="flex flex-col gap-1">Darken {value.dim}% (keeps lyrics readable)
            <RangeInput min={0} max={80} step={5} value={value.dim} onChange={(e) => onChange({ ...value, dim: Number(e.target.value) })} />
          </label>
          {value.kind !== 'motion' && <label className="flex items-center justify-between">Fit
            <select value={value.fit} onChange={(e) => onChange({ ...value, fit: e.target.value as BackgroundMedia['fit'] })} className="rounded-sm border border-line bg-base px-2 py-1.5 text-sm text-ink">
              <option value="cover">Fill the screen (crop edges)</option><option value="contain">Show the whole picture</option>
            </select>
          </label>}
          {value.kind === 'motion' && <p>Motion loops are drawn by the app and keep moving when only the words change.</p>}
          {value.kind === 'video' && <p>Videos play silently and loop behind the text.</p>}
        </>
      )}
    </div>
  )
}
