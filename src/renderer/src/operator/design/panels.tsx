import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Camera, Eye, EyeOff, FolderOpen, GripVertical, ImageIcon, Lock, Minus, Plus, Search, Share2, Trash2, Type, Unlock, Video } from 'lucide-react'
import type { LineStyle } from '@shared/design'
import { SHAPES } from '@shared/design'
import { elementDraw } from '@shared/elementDraw'
import { BACKGROUNDS, COMBOS, DESIGN_CATEGORIES, DESIGNS, FRAME_SHAPES, type DesignCategory } from '@shared/designLibrary'
import { bgGradient, DEFAULT_FORMAT, effectCss, parseBgGradient, type BgBlend } from '@shared/format'
import { applyFonts, applyLayout, applyLook, copyElements, elementLabel, FONT_PAIRS, layerTo, LAYOUTS, LOOKS, newShape, PALETTES, recolourSlide, withGroups } from '@shared/slideEdit'
import { ICON_GROUPS, ICONS, iconLabel } from '@shared/slideIcons'
import type { BackgroundMedia, PresentationFull, PresSlide, SlideElement } from '@shared/types'
import { BackgroundPicker, MediaThumb } from '../BackgroundPicker'
import { BgColorInput } from '../BgColorInput'
import { confirmAsk } from '../confirm'
import { Chips, ColorInput, ed, Slider } from '../EditorShell'
import { useMedia } from '../mediaStore'
import { ArtGenerator, SHAPE_GROUPS, ShapeIcon } from '../ObjectControls'
import { usePresentations } from '../presentationStore'
import { askName } from '../prompt'
import { useOperator } from '../store'
import { useThemes } from '../themeStore'
import * as C from './designCommands'
import { useDesignUi } from './designUi'
import { DesignThumb, SlideThumb } from './Thumb'
import { card } from './ui'

const Head = ({ children, extra }: { children: ReactNode; extra?: ReactNode }) => <div className="flex items-center justify-between gap-2 pt-1"><h3 className="text-xs font-semibold text-ink">{children}</h3>{extra}</div>
const Find = ({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) => (
  <div className="relative">
    <Search size={14} aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
    <input type="search" aria-label={label} placeholder={label} value={value} onChange={(e) => onChange(e.target.value)} className="w-full rounded-xl border border-line bg-base py-2 pl-8 pr-2 text-sm text-ink" />
  </div>
)

/** Designs and pieces saved by the operator: ordinary templates in two groups, so they are backed up and move with everything else. */
function useOwn(group: string): { items: PresentationFull[]; reload: () => void } {
  const templates = usePresentations((s) => s.templates)
  const ids = templates.filter((t) => t.group === group).map((t) => `${t.id}:${t.updatedAt}`).join()
  const [items, setItems] = useState<PresentationFull[]>([])
  useEffect(() => {
    let live = true
    void Promise.all(ids.split(',').filter(Boolean).slice(0, 60).map((x) => window.api.presentations.get(Number(x.split(':')[0])).catch(() => null))).then((l) => { if (live) setItems(l.filter((p): p is PresentationFull => !!p && p.slides.length > 0)) })
    return () => { live = false }
  }, [ids])
  return { items, reload: () => void usePresentations.getState().load() }
}
const removeOwn = async (p: PresentationFull, reload: () => void): Promise<void> => {
  if (!await confirmAsk(`Delete “${p.title}” from your saved ones?\nSlides that already use it stay as they are.`)) return
  try { await window.api.presentations.remove(p.id); reload() } catch (e) { useDesignUi.getState().say((e as Error).message, true) }
}

/** Round 180: own designs as a file for another church's LeurCast, and back. */
const shareOwn = async (items: PresentationFull[], name: string): Promise<void> => {
  const say = useDesignUi.getState().say
  try { const r = await window.api.transfer.exportDesigns(items.map((p) => p.id), name); if (r) say(`Saved ${r.count} design${r.count === 1 ? '' : 's'} with ${r.count === 1 ? 'its' : 'their'} pictures. Open the file in another LeurCast with “Open a file”.`) } catch (e) { say((e as Error).message, true) }
}
const openOwn = async (reload: () => void): Promise<void> => {
  const say = useDesignUi.getState().say
  try {
    const r = await window.api.transfer.importPresentations()
    if (!r) return
    reload(); void useMedia.getState().load()
    say(r.added ? `${r.added} brought in${r.existing ? `, ${r.existing} already here` : ''}.` : 'Everything in that file is already here.')
  } catch (e) { say((e as Error).message, true) }
}

export function DesignsPanel() {
  const [cat, setCat] = useState<DesignCategory | 'all' | 'mine' | 'layouts'>('all')
  const [q, setQ] = useState('')
  const [asNew, setAsNew] = useState(false)
  const own = useOwn(C.MY_DESIGNS)
  const t = q.trim().toLowerCase()
  const list = DESIGNS.filter((d) => (t ? `${d.name} ${DESIGN_CATEGORIES.find((c) => c.id === d.category)!.label}`.toLowerCase().includes(t) : cat === 'all' || d.category === cat))
  const use = (make: (id: () => string) => PresSlide): void => {
    const n = C.now()
    // A slide that already has something on it is kept: the design comes as a new slide unless "this slide" was chosen.
    C.applyDesign({ make }, asNew || !n)
    useDesignUi.getState().say(asNew ? 'Design added as a new slide.' : 'Design put on this slide. Undo brings back what was there.')
  }
  return (
    <div className="flex flex-col gap-3">
      <Find value={q} onChange={setQ} label="Find a design" />
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Kind of design">
        {([['all', 'All'], ['mine', 'My designs'], ['layouts', 'Layouts'], ...DESIGN_CATEGORIES.map((c) => [c.id, c.label])] as [typeof cat, string][]).map(([id, label]) => (
          <button key={id} type="button" aria-pressed={cat === id && !t} onClick={() => { setCat(id); setQ('') }} className="rounded-full border border-line bg-raised px-2.5 py-1 text-[11px] text-muted hover:text-ink aria-pressed:border-preview aria-pressed:bg-preview/15 aria-pressed:text-ink">{label}</button>
        ))}
      </div>
      {cat !== 'layouts' && <Chips label="Where the design goes" value={asNew ? 'new' : 'this'} options={[{ id: 'this', label: 'On this slide' }, { id: 'new', label: 'As a new slide' }]} onChange={(v) => setAsNew(v === 'new')} />}
      {cat === 'layouts' && !t && <>
        <p className="text-xs text-muted">Moves this slide’s own words and pictures into another arrangement. Nothing is lost.</p>
        <div className="grid grid-cols-2 gap-2">{LAYOUTS.map((l) => (
          <button key={l.id} type="button" className={card} onClick={() => C.edit((els) => applyLayout(els, l, C.uid, usePresentations.getState().pres!.format))}>
            <span aria-hidden className="relative block aspect-video bg-base">{l.boxes.map((b, i) => <span key={i} className={`absolute rounded-[2px] ${b.pic ? 'bg-preview/40' : 'bg-muted/60'}`} style={{ left: `${b.x}%`, top: `${b.y + (b.pic ? 0 : b.h * 0.2)}%`, width: `${b.w}%`, height: `${b.pic ? b.h : b.h * 0.6}%` }} />)}</span>
            <span className="block truncate px-2 py-1.5 text-[11px] text-ink">{l.name}</span>
          </button>
        ))}</div>
      </>}
      {(cat === 'mine' || (cat === 'all' && !t && own.items.length > 0)) && <>
        <Head extra={<button type="button" className={ed.btn} onClick={() => void askName({ title: 'Save this slide to My designs', label: 'Name', initial: C.now()?.slide.name ?? 'My design', confirm: 'Save' }).then((v) => { if (v?.trim()) void C.saveDesign(v.trim()) })}><Plus size={13} aria-hidden /> Save this slide</button>}>My designs</Head>
        {own.items.length === 0 && <p className="text-xs text-muted">Save a slide here to use it again in any presentation.</p>}
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className={ed.btn} title="Designs from another church's LeurCast" onClick={() => void openOwn(own.reload)}><FolderOpen size={13} aria-hidden /> Open a file</button>
          {own.items.length > 0 && <button type="button" className={ed.btn} title="All of My designs in one file to share" onClick={() => void shareOwn(own.items, 'My slide designs')}><Share2 size={13} aria-hidden /> Share all</button>}
        </div>
        <div className="grid grid-cols-2 gap-2">{own.items.map((p) => (
          <div key={p.id} className="group/own relative">
            <button type="button" className={`${card} w-full`} onClick={() => use((id) => ({ ...p.slides[0], id: id(), background: p.slides[0].background ?? p.background, elements: copyElements(p.slides[0].elements, id, 0) }))}><SlideThumb slide={p.slides[0]} pres={p} /><span className="block truncate px-2 py-1.5 text-[11px] text-ink">{p.title}</span></button>
            <button type="button" aria-label={`Save ${p.title} as a file`} title="Save as a file to share" className="absolute right-8 top-1 z-1 grid h-6 w-6 place-items-center rounded-md bg-panel/90 text-muted opacity-0 hover:text-ink focus-visible:opacity-100 group-hover/own:opacity-100" onClick={() => void shareOwn([p], p.title)}><Share2 size={12} /></button>
            <button type="button" aria-label={`Delete ${p.title}`} className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-md bg-panel/90 text-muted opacity-0 hover:text-live focus-visible:opacity-100 group-hover/own:opacity-100" onClick={() => void removeOwn(p, own.reload)}><Trash2 size={12} /></button>
          </div>
        ))}</div>
      </>}
      {cat !== 'mine' && cat !== 'layouts' && (cat === 'all' && !t ? DESIGN_CATEGORIES : [null]).map((c) => {
        const l = c ? list.filter((d) => d.category === c.id) : list
        return l.length > 0 && (
          <div key={c?.id ?? 'one'} className="flex flex-col gap-2">
            {c && <Head>{c.label}</Head>}
            <div className="grid grid-cols-2 gap-2">{l.map((d) => (
              <button key={d.id} type="button" data-design={d.id} title={d.name} className={card} style={{ contentVisibility: 'auto', containIntrinsicSize: '140px 105px' }} onClick={() => use(d.make)}>
                <DesignThumb make={d.make} /><span className="block truncate px-2 py-1.5 text-[11px] text-ink">{d.name}</span>
              </button>
            ))}</div>
          </div>
        )
      })}
      {t && list.length === 0 && <p className="text-xs text-muted">No design has that name.</p>}
    </div>
  )
}

const LINES: { name: string; line: LineStyle }[] = [
  { name: 'Line', line: { w: 6, dash: 'solid', start: 'none', end: 'none' } }, { name: 'Dashes', line: { w: 6, dash: 'dash', start: 'none', end: 'none' } }, { name: 'Dots', line: { w: 8, dash: 'dot', start: 'none', end: 'none' } },
  { name: 'Arrow', line: { w: 6, dash: 'solid', start: 'none', end: 'arrow' } }, { name: 'Two-way arrow', line: { w: 6, dash: 'solid', start: 'arrow', end: 'arrow' } }, { name: 'Line with dots', line: { w: 5, dash: 'solid', start: 'dot', end: 'dot' } },
  // Round 193
  { name: 'Dash and dot', line: { w: 6, dash: 'dashdot', start: 'none', end: 'none' } }, { name: 'Double line', line: { w: 6, dash: 'double', start: 'none', end: 'none' } }, { name: 'Wavy line', line: { w: 5, dash: 'wavy', start: 'none', end: 'none' } },
  { name: 'Zigzag', line: { w: 5, dash: 'zigzag', start: 'none', end: 'none' } }, { name: 'Dashed arrow', line: { w: 6, dash: 'dash', start: 'none', end: 'arrow' } }, { name: 'Wavy arrow', line: { w: 5, dash: 'wavy', start: 'none', end: 'arrow' } },
  { name: 'Line with bars', line: { w: 5, dash: 'solid', start: 'bar', end: 'bar' } }, { name: 'Dot to arrow', line: { w: 5, dash: 'solid', start: 'dot', end: 'arrow' } }, { name: 'Thick bar', line: { w: 22, dash: 'solid', start: 'none', end: 'none' } }
]
/** The line itself, small, drawn as the slide draws it. */
const LineLook = ({ line }: { line: LineStyle }) => <span aria-hidden className="block h-6 w-16" dangerouslySetInnerHTML={{ __html: elementDraw.overlaySvg({ ...newShape('l', 'line'), line, fill: { type: 'solid', color: 'currentColor' } }, 64, 24, 0.5, ICONS, 'l') }} />
const tile = 'grid aspect-square cursor-grab place-items-center rounded-xl border border-line bg-raised text-ink hover:border-preview'
/** Two or more objects drawn as a small picture on a dark ground. */
const Pieces = ({ make }: { make: (id: () => string) => SlideElement[] }) => {
  const m = useMemo(() => (id: () => string): PresSlide => ({ id: 'x', name: '', background: '#1c2333', media: null, elements: make(id).map((e) => (e.kind === 'image' && !e.assetId ? { ...e, kind: 'shape' as const, fill: { type: 'solid' as const, color: '#5b6b8c' } } : e)), playback: null, notes: '' }), [make])
  return <DesignThumb make={m} />
}
export function ElementsPanel() {
  const [q, setQ] = useState('')
  const [kind, setKind] = useState<'all' | 'lines' | 'shapes' | 'frames' | 'groups' | 'icons'>('all')
  const own = useOwn(C.MY_ELEMENTS)
  const t = q.trim().toLowerCase()
  const has = (s: string): boolean => !t || s.toLowerCase().includes(t)
  /** A search looks through everything. */
  const show = (k: typeof kind): boolean => !!t || kind === 'all' || kind === k
  const lines = LINES.filter((l) => has(`${l.name} line`)), frames = FRAME_SHAPES.filter((s) => has(`${SHAPES.find((x) => x.id === s)?.label} picture frame`)), groups = COMBOS.filter((c) => has(`${c.name} ${c.group}`))
  const icons = Object.keys(ICONS).filter((k) => has(`${iconLabel(k)} ${ICONS[k][0]}`))
  return (
    <div className="flex flex-col gap-3">
      <Find value={q} onChange={setQ} label="Find a shape, icon or block" />
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Kind of element">
        {([['all', 'All'], ['lines', 'Lines'], ['shapes', 'Shapes'], ['frames', 'Picture frames'], ['groups', 'Ready blocks'], ['icons', 'Icons']] as [typeof kind, string][]).map(([id, label]) => (
          <button key={id} type="button" data-kind={id} aria-pressed={kind === id && !t} onClick={() => { setKind(id); setQ('') }} className="rounded-full border border-line bg-raised px-2.5 py-1 text-[11px] text-muted hover:text-ink aria-pressed:border-preview aria-pressed:bg-preview/15 aria-pressed:text-ink">{label}</button>
        ))}
      </div>
      <p className="text-[11px] text-muted">Click to add, or drag onto the slide.</p>
      {show('lines') && lines.length > 0 && <>
        <Head>Lines and arrows</Head>
        <div className="grid grid-cols-3 gap-2">{lines.map((l) => (
          <button key={l.name} type="button" aria-label={l.name} title={l.name} draggable onDragStart={(e) => C.carry(e, (at) => C.addLine(l.line, at))} onClick={() => C.addLine(l.line)} className="grid h-11 cursor-grab place-items-center rounded-xl border border-line bg-raised text-ink hover:border-preview">
            <LineLook line={l.line} />
          </button>
        ))}</div>
      </>}
      {show('shapes') && SHAPE_GROUPS.map((g) => {
        const l = SHAPES.filter((s) => s.group === g && has(`${s.label} ${g}`))
        return l.length > 0 && <div key={g} className="flex flex-col gap-2"><Head>{g}</Head>
          <div className="grid grid-cols-5 gap-1.5">{l.map((s) => <button key={s.id} type="button" data-shape={s.id} aria-label={s.label} title={s.label} draggable onDragStart={(e) => C.carry(e, (at) => C.addShape(s.id, at))} onClick={() => C.addShape(s.id)} className={tile}><ShapeIcon shape={s.id} size={32} /></button>)}</div>
        </div>
      })}
      {show('frames') && frames.length > 0 && <>
        <Head>Picture frames</Head>
        <div className="grid grid-cols-5 gap-1.5">{frames.map((s) => <button key={s} type="button" aria-label={`Picture frame: ${SHAPES.find((x) => x.id === s)?.label}`} title="Picture frame: drop a picture into it" draggable onDragStart={(e) => C.carry(e, (at) => C.addFrame(s, at))} onClick={() => C.addFrame(s)} className={`${tile} relative`}><ShapeIcon shape={s} size={34} className="opacity-60" /><ImageIcon size={12} aria-hidden className="absolute text-[16px]" /></button>)}</div>
        <button type="button" className={`${ed.btn} py-2`} onClick={() => C.addCamera()}><Camera size={15} aria-hidden /> Live camera in a frame</button>
      </>}
      {show('groups') && (['Content blocks', 'Photo layouts', 'Decorations', 'Labels', ...(t ? ['Headings' as const] : [])] as const).map((g) => groups.some((c) => c.group === g) && <div key={g} className="flex flex-col gap-2"><Head>{g}</Head>
          <div className="grid grid-cols-2 gap-2">{groups.filter((c) => c.group === g).map((c) => <button key={c.id} type="button" data-combo={c.id} title={c.name} draggable onDragStart={(e) => C.carry(e, (at) => C.addCombo(c, at))} onClick={() => C.addCombo(c)} className={card}><Pieces make={c.make} /><span className="block truncate px-2 py-1 text-[11px] text-ink">{c.name}</span></button>)}</div></div>)}
      {!t && show('groups') && <>
        <Head>My elements</Head>
        {own.items.length === 0 && <p className="text-xs text-muted">Right-click objects on the slide and choose Save to My elements.</p>}
        <div className="grid grid-cols-2 gap-2">{own.items.map((p) => (
          <div key={p.id} className="group/own relative"><button type="button" className={`${card} w-full`} onClick={() => C.add(copyElements(p.slides[0].elements, C.uid, 0))}><SlideThumb slide={p.slides[0]} pres={p} /><span className="block truncate px-2 py-1 text-[11px] text-ink">{p.title}</span></button>
            <button type="button" aria-label={`Delete ${p.title}`} className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-md bg-panel/90 text-muted opacity-0 hover:text-live focus-visible:opacity-100 group-hover/own:opacity-100" onClick={() => void removeOwn(p, own.reload)}><Trash2 size={12} /></button></div>
        ))}</div>
      </>}
      {show('icons') && ICON_GROUPS.map((g) => {
        const l = icons.filter((k) => ICONS[k][0] === g)
        return l.length > 0 && <div key={g} className="flex flex-col gap-2"><Head>Icons: {g}</Head>
          <div className="grid grid-cols-6 gap-1.5">{l.map((k) => <button key={k} type="button" data-icon={k} aria-label={iconLabel(k)} title={iconLabel(k)} draggable onDragStart={(e) => C.carry(e, (at) => C.addShape('icon', at, k))} onClick={() => C.addShape('icon', undefined, k)} className={tile}>
            <svg aria-hidden viewBox="0 0 24 24" width={20} height={20} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" dangerouslySetInnerHTML={{ __html: ICONS[k][1] }} /></button>)}</div>
        </div>
      })}
      {t && icons.length + lines.length + frames.length + groups.length === 0 && !SHAPES.some((s) => has(`${s.label} ${s.group}`)) && <p className="text-xs text-muted">Nothing has that name.</p>}
    </div>
  )
}

export function TextPanel() {
  const styles: { name: string; cls: string; p: Partial<SlideElement> }[] = [
    { name: 'Add a heading', cls: 'text-2xl font-extrabold', p: { text: 'Heading', y: 38, h: 22, x: 10, w: 80, format: { fontScale: 160, weight: 800, bold: true } } },
    { name: 'Add a subheading', cls: 'text-lg font-semibold', p: { text: 'Subheading', y: 42, h: 14, format: { fontScale: 95, weight: 600, bold: true } } },
    { name: 'Add body text', cls: 'text-sm', p: { text: 'Body text', y: 36, h: 28, format: { fontScale: 65, weight: 400, bold: false, align: 'left', vAlign: 'top' } } },
    { name: 'Add a list', cls: 'text-sm', p: { text: 'First point\nSecond point\nThird point', y: 32, h: 36, format: { fontScale: 70, weight: 400, bold: false, align: 'left', vAlign: 'top', list: 'bullet', lineHeight: 1.5 } } }
  ]
  return (
    <div className="flex flex-col gap-3">
      <button type="button" className={`${ed.primary} py-2.5 text-sm`} onClick={() => C.addText()}><Type size={16} aria-hidden /> Add a text box</button>
      {styles.map((s, i) => <button key={s.name} type="button" data-part={i === 0 ? 'add-heading' : undefined} draggable onDragStart={(e) => C.carry(e, (at) => C.addText(s.p, at))} onClick={() => C.addText(s.p)} className={`cursor-grab rounded-xl border border-line bg-raised px-3 py-3 text-left text-ink hover:border-preview ${s.cls}`}>{s.name}</button>)}
      <Head>Ready headings</Head>
      <div className="grid grid-cols-2 gap-2">{COMBOS.filter((c) => c.group === 'Headings').map((c) => <button key={c.id} type="button" data-combo={c.id} title={c.name} draggable onDragStart={(e) => C.carry(e, (at) => C.addCombo(c, at))} onClick={() => C.addCombo(c)} className={card}><Pieces make={c.make} /><span className="block truncate px-2 py-1 text-[11px] text-ink">{c.name}</span></button>)}</div>
      <p className="text-[11px] text-muted">Double-click words on the slide to type, and to make single words bold, coloured or highlighted.</p>
    </div>
  )
}

export function PicturesPanel() {
  const library = useMedia((s) => s.library), openPicker = useMedia((s) => s.openPicker)
  const [q, setQ] = useState(''), [kind, setKind] = useState<'image' | 'video'>('image'), [more, setMore] = useState(60)
  const file = useRef<HTMLInputElement>(null)
  const t = q.trim().toLowerCase()
  const list = library.filter((a) => !a.deleted && a.type === kind && (!t || a.name.toLowerCase().includes(t))).sort((a, b) => b.id - a.id)
  return (
    <div className="flex flex-col gap-3">
      <button type="button" className={`${ed.primary} py-2.5 text-sm`} onClick={() => file.current?.click()}><FolderOpen size={16} aria-hidden /> From this computer</button>
      <input ref={file} type="file" multiple accept="image/*,video/*" hidden aria-label="Files from this computer" onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length) void C.addFiles(f) }} />
      <p className="text-[11px] text-muted">You can also drop files on the slide or paste a picture.</p>
      <div className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-base p-1" role="radiogroup" aria-label="Kind">
        {([['image', 'Pictures', ImageIcon], ['video', 'Videos', Video]] as const).map(([id, label, Icon]) => <button key={id} type="button" role="radio" aria-checked={kind === id} onClick={() => setKind(id)} className="flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs text-muted aria-checked:bg-raised aria-checked:text-ink"><Icon size={14} aria-hidden /> {label}</button>)}
      </div>
      <Find value={q} onChange={setQ} label="Find in the media library" />
      <div className="grid grid-cols-3 gap-1.5">{list.slice(0, more).map((a) => (
        <button key={a.id} type="button" title={a.name} aria-label={a.name} draggable onDragStart={(e) => C.carry(e, (at, on) => (on && !on.locked && a.type === 'image' ? C.fillFrame(on.id, a) : C.addAsset(a, at)))} onClick={() => C.addAsset(a)} className="cursor-grab overflow-hidden rounded-lg border border-line hover:border-preview"><MediaThumb asset={a} className="aspect-square w-full" /></button>
      ))}</div>
      {list.length > more && <button type="button" className={ed.btn} onClick={() => setMore(more + 90)}>Show more ({list.length - more})</button>}
      {list.length === 0 && <p className="text-xs text-muted">{t ? 'Nothing has that name.' : `No ${kind === 'image' ? 'pictures' : 'videos'} in the media library yet.`}</p>}
      <button type="button" className={ed.btn} onClick={() => openPicker({ title: 'Choose a picture or video', types: ['image', 'video'], multi: true, onPick: (a) => C.addAsset(a) })}>Open the media library…</button>
    </div>
  )
}

export function BackgroundPanel() {
  const P = usePresentations(), n = C.now(), out = useOperator((s) => s.settings)
  if (!n || !P.pres) return null
  const { slide } = n, bg = slide.background ?? P.pres.background, g = parseBgGradient(bg)
  const media: BackgroundMedia | null = slide.media === 'none' ? null : slide.media ?? P.pres.backgroundMedia
  const set = (p: Partial<Pick<PresSlide, 'background' | 'media'>>): void => P.patchSlide(slide.id, p)
  const blend = (p: Partial<BgBlend>): void => { if (g) set({ background: bgGradient({ ...g, ...p }) }) }
  const m = (p: Partial<BackgroundMedia>): void => { if (media) set({ media: { ...media, ...p } }) }
  return (
    <div className="flex flex-col gap-3 text-xs text-muted">
      <div data-part="background-colors" className="grid grid-cols-4 gap-1.5">{BACKGROUNDS.map((b) => <button key={b.name} type="button" aria-label={b.name} title={b.name} aria-pressed={bg === b.value} onClick={() => set({ background: b.value, ...(slide.media === null && P.pres!.backgroundMedia ? { media: 'none' as const } : {}) })} className="aspect-video rounded-lg border border-line aria-pressed:ring-2 aria-pressed:ring-preview" style={{ background: b.value }} />)}</div>
      <Chips label="Kind of background" value={bg === 'transparent' ? 'clear' : g ? 'blend' : 'plain'} options={[{ id: 'plain', label: 'Colour' }, { id: 'blend', label: 'Gradient' }, { id: 'clear', label: 'Transparent' }]}
        onChange={(v) => set({ background: v === 'clear' ? 'transparent' : v === 'plain' ? (g?.from ?? '#0b1530') : bgGradient({ type: 'gradient', from: /^#/.test(bg) ? bg : '#0b1530', to: '#1c2f5c', angle: 150 }) })} />
      {bg === 'transparent' && <p>Black on a projector; see-through in OBS, vMix and over the camera.</p>}
      {!g && bg !== 'transparent' && <div className="flex items-center justify-between">Colour<BgColorInput label="Slide color" value={bg} onChange={(v) => set({ background: v })} /></div>}
      {g && <>
        <ColorInput label="First colour" value={g.from} onChange={(c) => blend({ from: c })} />
        {g.mid && <ColorInput label="Middle colour" value={g.mid} onChange={(c) => blend({ mid: c })} />}
        <ColorInput label="Last colour" value={g.to} onChange={(c) => blend({ to: c })} />
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className={ed.btn} onClick={() => blend({ mid: g.mid ? undefined : '#6b4fa0' })}>{g.mid ? 'Two colours' : 'Three colours'}</button>
          <button type="button" className={ed.btn} onClick={() => blend({ from: g.to, to: g.from })}>Swap</button>
          <button type="button" className={ed.btn} onClick={() => blend({ kind: g.kind === 'radial' ? 'linear' : 'radial' })}>{g.kind === 'radial' ? 'Straight' : 'Round'}</button>
        </div>
        {g.kind !== 'radial' && <Slider label="Angle" value={g.angle} min={0} max={360} step={5} unit="°" onChange={(v) => blend({ angle: v })} />}
      </>}
      <Head>Picture, video or motion loop</Head>
      <BackgroundPicker value={media} onChange={(v) => set({ media: v ?? (P.pres!.backgroundMedia ? 'none' : null) })} />
      {media && media.kind !== 'motion' && <>
        <Slider exact label="Zoom" value={media.zoom ?? 100} min={100} max={300} unit="%" reset={100} onChange={(v) => m({ zoom: v })} />
        <Slider exact label="Across" value={media.posX ?? 50} min={0} max={100} unit="%" reset={50} onChange={(v) => m({ posX: v })} />
        <Slider exact label="Up and down" value={media.posY ?? 50} min={0} max={100} unit="%" reset={50} onChange={(v) => m({ posY: v })} />
        <Slider exact label="Blur" value={media.blur ?? 0} min={0} max={40} unit=" px" reset={0} onChange={(v) => m({ blur: v })} />
        <label className="flex items-center gap-2"><input type="checkbox" checked={!!media.flip} onChange={(e) => m({ flip: e.target.checked || undefined })} /> Mirror</label>
      </>}
      {media && media.dim > 0 && <ColorInput label="Colour of the overlay (Darken)" value={media.tint ?? '#000000'} onChange={(c) => m({ tint: c })} />}
      <div className="flex flex-wrap gap-1.5">
        <button type="button" className={ed.btn} onClick={() => { P.applyBackgroundToAll(slide.id); useDesignUi.getState().say('Background put on every slide.') }}>Use on every slide</button>
        <button type="button" className={ed.btn} disabled={slide.background === null && slide.media === null} onClick={() => set({ background: null, media: null })}>Back to the presentation’s</button>
      </div>
      <details className="rounded-xl border border-line p-2.5"><summary className="cursor-pointer text-ink">Make a background picture</summary>
        <div className="pt-2.5"><ArtGenerator aspect={out.outputWidth / out.outputHeight} onUse={(id) => { set({ media: { assetId: id, kind: 'image', dim: 0, fit: 'cover' } }); useDesignUi.getState().say('Background picture put on this slide.') }} /></div>
      </details>
    </div>
  )
}

export function StylesPanel() {
  const P = usePresentations(), themes = useThemes((s) => s.themes)
  const [all, setAll] = useState(false)
  useEffect(() => { if (themes.length === 0) void useThemes.getState().load() }, [themes.length])
  const n = C.now()
  if (!n || !P.pres) return null
  const apply = (fn: (s: PresSlide, p: PresentationFull) => PresSlide): void => (all ? P.editSlides(fn) : P.editSlide(n.slide.id, fn))
  return (
    <div className="flex flex-col gap-3">
      <Chips label="Where the style goes" value={all ? 'all' : 'one'} options={[{ id: 'one', label: 'This slide' }, { id: 'all', label: 'Every slide' }]} onChange={(v) => setAll(v === 'all')} />
      <Head>Looks</Head>
      <p className="text-[11px] text-muted">Colours, fonts and the heading’s effect together. Pictures and places stay as they are.</p>
      <div className="grid grid-cols-2 gap-2">{LOOKS.map((l) => {
        const p = PALETTES.find((x) => x.id === l.palette)!, f = FONT_PAIRS.find((x) => x.id === l.fonts)!
        return (
          <button key={l.id} type="button" data-look={l.id} title={`${p.name}, ${f.head}`} className={card} onClick={() => apply((s, pr) => applyLook(s, l, pr))}>
            <span aria-hidden className="flex h-14 flex-col items-center justify-center gap-0.5" style={{ background: `linear-gradient(150deg, ${p.bg}, ${p.bg2})` }}>
              <span className="text-lg leading-none" style={{ color: p.text, fontFamily: f.head, fontWeight: f.weight, ...(l.effect ? effectCss({ ...DEFAULT_FORMAT, color: p.text, effect: l.effect, effectColor: p.accent }) : {}) }}>Grace</span><span className="text-[10px]" style={{ color: p.accent, fontFamily: f.body }}>and peace</span>
            </span><span className="block truncate px-2 py-1 text-[11px] text-ink">{l.name}</span>
          </button>
        )
      })}</div>
      <Head>Colours</Head>
      <div className="grid grid-cols-2 gap-2">{PALETTES.map((p) => (
        <button key={p.id} type="button" data-palette={p.id} title={p.name} className={card} onClick={() => apply((s, pr) => recolourSlide(s, p, pr))}>
          <span aria-hidden className="flex h-9">{[p.bg, p.bg2, p.text, p.accent, p.soft].map((c, i) => <span key={i} className="flex-1" style={{ background: c }} />)}</span><span className="block truncate px-2 py-1 text-[11px] text-ink">{p.name}</span>
        </button>
      ))}</div>
      <Head>Fonts</Head>
      <div className="grid grid-cols-2 gap-2">{FONT_PAIRS.map((f) => (
        <button key={f.id} type="button" title={`${f.head} and ${f.body}`} className={`${card} px-2.5 py-2`} onClick={() => apply((s, pr) => ({ ...s, elements: applyFonts(s.elements, f, pr.format) }))}>
          <span className="block truncate text-[16px] leading-tight text-ink" style={{ fontFamily: f.head, fontWeight: f.weight }}>{f.name}</span><span className="block truncate text-[11px] text-muted" style={{ fontFamily: f.body }}>{f.body}</span>
        </button>
      ))}</div>
      <Head>Themes</Head>
      <p className="text-[11px] text-muted">A theme sets the background and text look of every slide in this presentation.</p>
      {themes.map((t) => (
        <button key={t.id} type="button" onClick={async () => { if (await confirmAsk(`Put the theme “${t.name}” on every slide?\nThe slides’ own backgrounds and text looks are replaced. Undo brings them back.`, { ok: 'Use theme' })) P.applyThemeData(t.data) }} className="flex w-full items-center gap-3 rounded-xl border border-line bg-raised p-2 text-left hover:border-preview">
          <span className="grid h-9 w-14 shrink-0 place-items-center rounded-lg border border-line text-xs font-bold" style={{ background: t.data.background, color: t.data.format.color }}>Aa</span><span className="min-w-0 flex-1 truncate text-sm text-ink">{t.name}</span>
        </button>
      ))}
      {themes.length === 0 && <p className="text-xs text-muted">No themes yet. Make one under More, Themes and templates.</p>}
    </div>
  )
}

const upper = (e: React.DragEvent): boolean => { const r = e.currentTarget.getBoundingClientRect(); return e.clientY < r.top + r.height / 2 }
/** Every object, the front one first: pick, rename, reorder, hide, lock. */
export function LayersPanel() {
  const P = usePresentations(), n = C.now()
  const [drag, setDrag] = useState<string | null>(null), [over, setOver] = useState<number | null>(null), [naming, setNaming] = useState<string | null>(null)
  if (!n || !P.pres) return null
  const list = [...n.slide.elements].reverse()
  if (list.length === 0) return <p className="text-xs text-muted">This slide has no objects yet.</p>
  return (
    <div className="flex flex-col gap-2">
      <p className="text-[11px] text-muted">The top one is in front. Drag to change the order, double-click to rename.</p>
      <ul className="flex flex-col gap-1" data-layers onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null) }}>
        {list.map((e, i) => {
          const on = P.selectedIds.includes(e.id), name = elementLabel(e)
          return (
            <li key={e.id} draggable={!n.ro && naming !== e.id} data-layer={e.id}
              onDragStart={(ev) => { ev.dataTransfer.setData('text/x-layer', e.id); ev.dataTransfer.effectAllowed = 'move'; setDrag(e.id) }} onDragEnd={() => { setDrag(null); setOver(null) }}
              onDragOver={(ev) => { if (!ev.dataTransfer.types.includes('text/x-layer')) return; ev.preventDefault(); setOver(upper(ev) ? i : i + 1) }}
              onDrop={(ev) => { ev.preventDefault(); const id = ev.dataTransfer.getData('text/x-layer'), from = list.findIndex((x) => x.id === id), to = upper(ev) ? i : i + 1; if (from >= 0) C.edit((els) => layerTo(els, id, to > from ? to - 1 : to)); setDrag(null); setOver(null) }}
              className={`group/ly relative flex items-center gap-1 rounded-lg border px-1 py-1 ${on ? 'border-preview bg-preview/10' : 'border-line bg-raised hover:border-muted'} ${drag === e.id ? 'opacity-40' : ''} ${e.groupId ? 'ml-3' : ''}`}>
              {drag && over === i && <span aria-hidden className="absolute -top-1 left-0 right-0 h-0.5 rounded-sm bg-preview" />}
              {drag && over === i + 1 && i === list.length - 1 && <span aria-hidden className="absolute -bottom-1 left-0 right-0 h-0.5 rounded-sm bg-preview" />}
              <GripVertical size={13} aria-hidden className="shrink-0 cursor-grab text-muted" />
              {naming === e.id
                ? <input autoFocus defaultValue={e.name ?? name} maxLength={60} aria-label="Name" className="min-w-0 flex-1 rounded-md border border-line bg-base px-1.5 py-0.5 text-xs text-ink" onKeyDown={(ev) => { ev.stopPropagation(); if (ev.key === 'Enter') ev.currentTarget.blur(); if (ev.key === 'Escape') setNaming(null) }}
                  onBlur={(ev) => { const v = ev.target.value.trim(); setNaming(null); if (v !== name) C.edit((els) => els.map((x) => (x.id === e.id ? { ...x, name: v || undefined } : x))) }} />
                : <button type="button" aria-pressed={on} onDoubleClick={() => { if (!n.ro) setNaming(e.id) }}
                  onClick={(ev) => { if (e.hidden) return; const m = withGroups(n.slide.elements, [e.id]); P.selectElements(ev.shiftKey || ev.ctrlKey || ev.metaKey ? (on ? P.selectedIds.filter((x) => !m.includes(x)) : [...P.selectedIds, ...m]) : m) }}
                  className={`flex min-w-0 flex-1 items-center gap-2 py-0.5 text-left text-xs ${e.hidden ? 'text-muted line-through' : 'text-ink'}`}>
                  <LayerIcon e={e} /><span className="truncate">{name}</span>
                </button>}
              <button type="button" aria-label={`${e.locked ? 'Unlock' : 'Lock'} ${name}`} title={e.locked ? 'Unlock' : 'Lock'} disabled={n.ro} onClick={() => C.lock([e.id])} className={`rounded-md p-1 hover:text-ink ${e.locked ? 'text-warn' : 'text-muted opacity-0 focus-visible:opacity-100 group-hover/ly:opacity-100'}`}>{e.locked ? <Lock size={13} /> : <Unlock size={13} />}</button>
              <button type="button" aria-label={`${e.hidden ? 'Show' : 'Hide'} ${name}`} title={e.hidden ? 'Show' : 'Hide: it stays in the slide but no screen shows it'} disabled={n.ro} onClick={() => C.hide([e.id])} className={`rounded-md p-1 hover:text-ink ${e.hidden ? 'text-warn' : 'text-muted opacity-0 focus-visible:opacity-100 group-hover/ly:opacity-100'}`}>{e.hidden ? <EyeOff size={13} /> : <Eye size={13} />}</button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
export function LayerIcon({ e }: { e: SlideElement }) {
  const box = 'grid h-5 w-5 shrink-0 place-items-center text-muted'
  if (e.kind === 'text') return <span aria-hidden className={box}><Type size={13} /></span>
  if (e.kind === 'camera') return <span aria-hidden className={box}><Camera size={13} /></span>
  if (e.kind === 'shape' && e.shape && e.shape !== 'line' && e.shape !== 'icon') return <span aria-hidden className={box}><ShapeIcon shape={e.shape} size={18} /></span>
  if (e.kind === 'shape') return <span aria-hidden className={box}>{e.shape === 'line' ? <Minus size={13} /> : <svg viewBox="0 0 24 24" width={13} height={13} fill="none" stroke="currentColor" strokeWidth={2} dangerouslySetInnerHTML={{ __html: (e.icon && ICONS[e.icon]?.[1]) || '' }} />}</span>
  return <span aria-hidden className={box}><ImageIcon size={13} /></span>
}
