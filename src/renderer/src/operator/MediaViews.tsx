import { SVG_MOTIONS } from '@shared/motionDesigns'
import { useMotionCatalog } from './motionCatalog'
import { MotionDesignEditor } from './MotionDesignEditor'
import { useMotionDesigns } from '../components/MotionDesignView'
import { MotionLoopDialog, MotionThumb } from './BackgroundPicker'
import { useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { NO_PICKS, keepShown, pickAll, pickClick } from '@shared/multiSelect'
import { AlertTriangle, ArrowUpDown, Check, CheckSquare, Flag, Plus, SkipBack, SkipForward, ChevronRight, Download, Film, Folder, FolderPlus, HardDrive, Image as ImageIcon, LayoutGrid, Library, List, Music, Paintbrush, Pause, Pencil, TextCursorInput, Play, RotateCcw, Sparkles, Square, Trash2, Upload, UploadCloud, Volume2, VolumeX, Wrench, X, ChevronDown, FileSearch, FileX, FolderOpen, Images } from 'lucide-react'
import { sortAssets, sortEntries, type LocalListing } from '@shared/localFiles'
import { around, parseMarkers, type MediaMarker } from '@shared/markers'
import { askName } from './prompt'
import type { MediaSort } from '@shared/uiPrefs'
import { flushUi, updateUi, useUi } from './uiPrefs'
import { describeMediaError, formatBytes, formatDuration } from '@shared/media'
import { codecName } from '@shared/smoothVideo'
import type { MediaAsset, MediaCategory, MediaImportResult, MediaType, MediaUsage } from '@shared/types'
import { mediaUrl } from '../components/OutputView'
import { MediaThumb } from './BackgroundPicker'
import { Modal } from './Panels'
import { AddRowFit } from './AddContentBar'
import { ToolsRow } from './SlideTools'
import { MoreMenu } from './WorkHeader'
import { WorkPage } from './WorkPage'
import { useMedia } from './mediaStore'
import { StockDialog } from './StockView'
import { useOperator } from './store'
import { confirmAsk } from './confirm'
import { FloatingMenu, MenuIcon, menuDanger, menuItem } from './FloatingMenu'
import { AddToMenu } from './AddToMenu'
import { MissingMediaDialog } from './MissingMedia'
import { assetTarget, motionTarget } from './contentSlides'

const field = 'rounded-sm border border-line bg-base px-2 py-1.5 text-sm text-ink'
const btn = 'flex items-center justify-center gap-1.5 rounded-sm border border-line bg-raised px-2.5 py-2 text-xs hover:border-muted disabled:opacity-45'

/** The buttons of the two rows above the files: all of one height. */
const tool = 'flex h-8 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border bg-raised px-2.5 text-xs text-ink hover:border-muted disabled:opacity-45'
/** A label that leaves when the row is short of room (`from`: the first step without it). The button keeps its name for screen readers. */
function Label({ from, children }: { from: number; children: ReactNode }) { return useContext(AddRowFit) < from ? <span>{children}</span> : null }

const CHIPS: { label: string; type: MediaType | null; category: MediaCategory | null }[] = [
  { label: 'All', type: null, category: null }, { label: 'Images', type: 'image', category: null }, { label: 'Videos', type: 'video', category: null },
  { label: 'Audio', type: 'audio', category: null }, { label: 'Backgrounds', type: null, category: 'background' }, { label: 'Motion loops', type: null, category: 'motion' }, { label: 'Logos', type: null, category: 'logo' }
]

/**
 * The motion loops (round 44): your own designs, the built-in motion designs and the built-in loops, above your imported loops.
 * A click opens the large preview (with Customise… for the editor); New design opens the motion loop editor.
 */
function BuiltInLoops() {
  const [open, setOpen] = useState<string | null>(null)
  const [editor, setEditor] = useState(false)
  const importMotion = useMedia((s) => s.importMotion)
  const busy = useMedia((s) => s.busy)
  const { sections } = useMotionCatalog()
  const designs = useMotionDesigns((st) => st.list)
  // Round 45: right-click a loop to add it to a playlist or a presentation (or preview, customise or edit it).
  const [menu, setMenu] = useState<{ id: string; name: string; own: boolean; x: number; y: number } | null>(null)
  const [edit, setEdit] = useState<string | null>(null)
  return (
    <section aria-label="Built-in motion loops" className="flex flex-col gap-2">
      {menu && <AddToMenu anchor={{ x: menu.x, y: menu.y }} target={motionTarget(menu.id, menu.name)} onClose={() => setMenu(null)}
        extra={<>
          <button role="menuitem" className={menuItem} onClick={() => { setOpen(menu.id); setMenu(null) }}><MenuIcon><Play size={15} aria-hidden /></MenuIcon> Preview…</button>
          <button role="menuitem" className={menuItem} data-loop-customise onClick={() => { setEdit(menu.id); setMenu(null) }}><MenuIcon><Paintbrush size={15} aria-hidden /></MenuIcon> {menu.own ? 'Edit design…' : 'Customise…'}</button>
        </>} />}
      {edit && <MotionDesignEditor base={designs.find((d) => d.id === edit)?.base ?? edit} design={designs.find((d) => d.id === edit)} onClose={() => setEdit(null)} onSaved={() => setEdit(null)} />}
      {open && <MotionLoopDialog current={open} onClose={() => setOpen(null)} />}
      {editor && <MotionDesignEditor base={SVG_MOTIONS[0].id} onClose={() => setEditor(false)} onSaved={() => setEditor(false)} />}
      {sections.filter((sec) => sec.key !== 'imported').map((sec) => (
        <div key={sec.key} className="flex flex-col gap-2" data-library-section={sec.key}>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold">{sec.title} <span className="font-normal text-muted">· {sec.entries.length} · {sec.hint}</span></h3>
            {sec.key === 'own' && <button className={`${btn} ml-auto`} onClick={() => setEditor(true)} data-open-motion-editor><Paintbrush size={14} aria-hidden /> New design…</button>}
          </div>
          {sec.entries.length === 0 && sec.key === 'own' && <p className="text-xs text-muted">Open any loop below and press <b className="text-ink">Customise…</b>, or start with New design: change its colours, speed and effects and give it a name.</p>}
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2">
            {sec.entries.map((l) => <li key={l.id}><LoopCard id={l.id} name={l.name} mood={l.sub} onOpen={() => setOpen(l.id)} onMenu={(x, y) => setMenu({ id: l.id, name: l.name, own: sec.key === 'own', x, y })} /></li>)}
          </ul>
        </div>
      ))}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-semibold">Your motion loops <span className="font-normal text-muted">· imported SVG and GIF loops, and your video backgrounds</span></h3>
        <button className={`${btn} ml-auto`} disabled={busy !== null} onClick={() => void importMotion()} data-import-motion><Sparkles size={14} aria-hidden /> Import motion loop…</button>
      </div>
    </section>
  )
}

/** One built-in loop in the library: it plays while on screen; a click opens the large preview. */
function LoopCard({ id, name, mood, onOpen, onMenu }: { id: string; name: string; mood: string; onOpen: () => void; onMenu: (x: number, y: number) => void }) {
  return (
    <button data-library-loop={id} onClick={onOpen} title={`${name}: click to preview, right-click to add to a playlist or presentation`}
      onContextMenu={(e) => { e.preventDefault(); onMenu(e.clientX, e.clientY) }}
      className="block w-full overflow-hidden rounded-lg border border-line text-left hover:border-muted">
      <MotionThumb id={id} animate className="aspect-video w-full" />
      <span className="block bg-raised px-2 py-1 text-xs"><span className="font-semibold text-ink">{name}</span> <span className="text-muted">{mood}</span></span>
    </button>
  )
}

const SORTS: { id: MediaSort; label: string }[] = [{ id: 'newest', label: 'Newest first' }, { id: 'oldest', label: 'Oldest first' }, { id: 'type', label: 'By type' }, { id: 'name', label: 'Name A–Z' }]
const TYPE_ICON = { image: ImageIcon, video: Film, audio: Music, folder: Folder } as const
const fmtDate = (ms: number) => new Date(ms).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })

/** Sort order and grid/list view, shared by the library and the folders on this computer, and remembered with the layout. */
function ViewControls() {
  const ui = useUi(), tiny = useContext(AddRowFit) >= 4
  const set = (p: Partial<typeof ui.media>) => updateUi((u) => ({ ...u, media: { ...u.media, ...p } }), 0)
  return (
    <div className="flex shrink-0 items-center gap-2">
      <label className="flex items-center gap-1.5 text-xs text-muted">{!tiny && <ArrowUpDown size={14} aria-hidden />}
        <select aria-label="Sort media" value={ui.media.sort} onChange={(e) => set({ sort: e.target.value as MediaSort })} className={`${field} h-8 py-0 text-xs ${tiny ? 'w-[74px]' : ''}`}>
          {SORTS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        </select>
      </label>
      <div role="radiogroup" aria-label="View" className="flex rounded-lg border border-line bg-raised p-0.5">
        {(['grid', 'list'] as const).map((v) => {
          const Icon = v === 'grid' ? LayoutGrid : List
          return <button key={v} role="radio" aria-checked={ui.media.view === v} aria-label={v === 'grid' ? 'Grid view' : 'List view'} title={v === 'grid' ? 'Grid' : 'List'} onClick={() => set({ view: v })}
            className={`grid h-7 w-8 place-items-center rounded-md ${ui.media.view === v ? 'bg-preview text-onaccent' : 'text-muted hover:text-ink'}`}><Icon size={15} /></button>
        })}
      </div>
    </div>
  )
}

/** What the last import or delete did: a note over the bottom of the page, so the files never move. Good news leaves by itself. */
function MediaNote() {
  const busy = useMedia((s) => s.busy), message = useMedia((s) => s.message)
  const hide = () => useMedia.setState({ message: null })
  useEffect(() => {
    if (busy || !message?.ok) return
    const t = setTimeout(hide, 8000)
    return () => clearTimeout(t)
  }, [busy, message])
  if (!busy && !message) return null
  const bad = !busy && !message?.ok
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex justify-center">
      <p role={bad ? 'alert' : 'status'} data-media-note className={`pointer-events-auto flex max-h-40 max-w-full items-start gap-3 overflow-y-auto rounded-xl border bg-panel px-4 py-2.5 text-sm shadow-pop ${busy ? 'border-preview/60 text-preview' : bad ? 'border-live/60 text-live' : 'border-ok/50 text-ok'}`}>
        <span className="min-w-0 flex-1">{busy ?? message?.text}</span>
        {!busy && <button aria-label="Hide this message" title="Hide this message" onClick={hide} className="grid h-5 w-5 shrink-0 place-items-center rounded-sm text-muted hover:text-ink"><X size={13} aria-hidden /></button>}
      </p>
    </div>
  )
}

/** The kinds of files: chips, or one list where the row is short of room. */
function KindFilter() {
  const m = useMedia(), fit = useContext(AddRowFit)
  const at = CHIPS.findIndex((c) => m.type === c.type && m.category === c.category)
  if (fit >= (m.trash ? 1 : 2)) return ( // Deleted has longer buttons: there the chips leave first
    <select aria-label="Filter" data-media-kinds value={at} onChange={(e) => { const c = CHIPS[Number(e.target.value)]; m.setFilter({ type: c.type, category: c.category }) }} className={`${field} h-8 py-0 text-xs`}>
      {at < 0 && <option value={-1} />}{CHIPS.map((c, i) => <option key={c.label} value={i}>{c.label}</option>)}
    </select>
  )
  return (
    <div className="flex shrink-0 gap-1.5" role="group" aria-label="Filter" data-media-kinds>
      {CHIPS.map((c, i) => <button key={c.label} aria-pressed={i === at} onClick={() => m.setFilter({ type: c.type, category: c.category })}
        className={`whitespace-nowrap rounded-full border px-3 py-1 text-xs ${i === at ? 'border-preview text-preview' : 'border-line text-muted hover:text-ink'}`}>{c.label}</button>)}
    </div>
  )
}

/** The one question asked before a deleted file is erased for good. */
const purgeAsk = (name: string): Promise<boolean> =>
  confirmAsk(`Delete “${name}” permanently? The file is erased and cannot be restored. If a song, slide, theme or service still uses it, it stays in Deleted instead.`, { title: 'Delete permanently', ok: 'Delete permanently', danger: true })

export function MediaBody() {
  const m = useMedia()
  const ui = useUi()
  const [over, setOver] = useState(0)
  const [stock, setStock] = useState(false)
  const [place, setPlace] = useState<'library' | 'computer'>('library')
  const onDrop = (files: File[]) => { setOver(0); const paths = window.api.media.pathsFor(files).filter(Boolean); if (paths.length) { setPlace('library'); void m.importPaths(paths) } }
  const assets = useMemo(() => sortAssets(m.assets, ui.media.sort), [m.assets, ui.media.sort])
  const order = useMemo(() => assets.map((a) => a.id), [assets])
  // Picks follow what is shown: a search, a filter or a delete drops what is no longer in the list.
  useEffect(() => { const k = keepShown(useMedia.getState().picks, order); if (k !== useMedia.getState().picks) m.setPicks(k) }, [order]) // eslint-disable-line react-hooks/exhaustive-deps
  const picked = m.picks.ids
  const many = picked.length > 1
  // Round 42: right-click a file for Rename… (a small dialog) and Delete; double-click its name to rename it in place.
  const [menu, setMenu] = useState<{ a: MediaAsset; x: number; y: number } | null>(null)
  const [editing, setEditing] = useState<number | null>(null)
  const renameAsk = async (a: MediaAsset) => {
    const v = await askName({ title: 'Rename', label: 'Name', initial: a.name, confirm: 'Rename' })
    if (v && v.trim() && v.trim() !== a.name) void m.update(a.id, { name: v.trim().slice(0, 120) })
  }
  const onMenu = (e: React.MouseEvent, a: MediaAsset) => { e.preventDefault(); setMenu({ a, x: e.clientX, y: e.clientY }) }
  const nameEl = (a: MediaAsset, cls: string) => editing === a.id ? (
    <input autoFocus defaultValue={a.name} maxLength={120} aria-label={`Rename ${a.name}`} data-inline-rename className="w-full min-w-0 rounded-sm border border-preview bg-base px-1 py-0.5 text-sm text-ink outline-hidden"
      onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()} onFocus={(e) => e.currentTarget.select()}
      onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { e.currentTarget.value = a.name; setEditing(null) } }}
      onBlur={(e) => { const v = e.currentTarget.value.trim(); setEditing(null); if (v && v !== a.name) void m.update(a.id, { name: v }) }} />
  ) : <span className={cls} title={`${a.name} (double-click to rename)`} onDoubleClick={(e) => { e.stopPropagation(); if (!m.trash) setEditing(a.id) }}>{a.name}</span>
  const click = (e: React.MouseEvent, id: number) => {
    m.select(id)
    m.setPicks(pickClick(m.picks, id, order, { ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey }))
  }
  const tick = (id: number) => m.setPicks(pickClick(m.picks, id, order, { toggle: true }))
  const deletePicked = async () => {
    const ids = picked.length ? picked : m.selectedId !== null ? [m.selectedId] : []
    if (!ids.length) return
    const names = assets.filter((a) => ids.includes(a.id)).slice(0, 6).map((a) => `• ${a.name}`).join('\n') + (ids.length > 6 ? `\n…and ${ids.length - 6} more` : '')
    if (m.trash) {
      if (await confirmAsk(`Delete ${ids.length} file${ids.length === 1 ? '' : 's'} permanently?\n\n${names}\n\nThis cannot be undone. Files still used by a song, slide, theme or service are kept.`, { title: 'Delete permanently', ok: 'Delete permanently', danger: true })) void m.purgeMany(ids)
    } else if (await confirmAsk(`Move ${ids.length} file${ids.length === 1 ? '' : 's'} to Deleted?\n\n${names}\n\nAnything that uses them keeps working until you remove them for good.`)) void m.trashMany(ids)
  }
  const onKeys = (e: React.KeyboardEvent) => {
    const typing = (e.target as HTMLElement).closest('input, textarea, select, [contenteditable="true"]')
    if (typing || place !== 'library') return
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') { e.preventDefault(); m.setPicks(pickAll({ ids: [], anchor: null }, order)) }
    else if (e.key === 'Delete' && (picked.length || m.selectedId !== null)) { e.preventDefault(); void deletePicked() }
    else if (e.key === 'Escape' && picked.length) { e.stopPropagation(); m.setPicks(NO_PICKS) }
  }
  const tickBox = (id: number) => (
    <span role="checkbox" aria-checked={picked.includes(id)} aria-label="Pick this file" tabIndex={-1}
      onClick={(e) => { e.stopPropagation(); tick(id) }}
      className={`grid h-5 w-5 shrink-0 place-items-center rounded-sm border-2 transition ${picked.includes(id) ? 'border-preview bg-preview text-onaccent' : 'border-white/70 bg-black/40 text-transparent'} ${many ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'}`}>
      <Check size={13} strokeWidth={3} aria-hidden className={picked.includes(id) ? '' : 'invisible'} />
    </span>
  )
  const at = place === 'computer' ? 'computer' : m.trash ? 'deleted' : 'library'
  const go = (id: typeof at) => { setPlace(id === 'computer' ? 'computer' : 'library'); if (id !== 'computer' && m.trash !== (id === 'deleted')) m.setTrash(id === 'deleted') }
  const tab = (id: typeof at, label: string, Icon: typeof Folder) => (
    <button role="tab" aria-selected={at === id} aria-label={label} title={label} data-media-place={id} onClick={() => go(id)} className={`flex h-7 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 text-xs font-semibold ${at === id ? 'bg-preview text-onaccent' : 'text-muted hover:text-ink'}`}><Icon size={14} aria-hidden /><Label from={3}>{label}</Label></button>
  )
  const tabs = <div role="tablist" aria-label="Where" className="flex shrink-0 rounded-lg border border-line bg-raised p-0.5">{tab('library', 'Library', Library)}{tab('computer', 'This computer', HardDrive)}{tab('deleted', 'Deleted', Trash2)}</div>
  const keep = m.trash ? 2 : 1
  const all = order.length > 0 && order.every((x) => picked.includes(x))
  // Round 232: two rows that stay in place: where and what to add, then what you see and what to do with the picked files.
  const head = <>
    <ToolsRow>
      {tabs}
      <input type="search" value={m.query} onChange={(e) => m.setQuery(e.target.value)} placeholder="Search media" aria-label="Search media" className={`${field} h-8 w-32 min-w-[120px] flex-1 py-0`} />
      {!m.trash && <>
        <button className={`${tool} border-preview text-preview`} data-help="media-import" aria-label="Import files…" title="Import files…: pictures, videos and audio" disabled={m.busy !== null} onClick={() => void m.importDialog()}><Upload size={14} aria-hidden /><Label from={3}>Import files…</Label></button>
        <button className={`${tool} border-line`} disabled={m.busy !== null} onClick={() => void m.importMotion()} aria-label="Import motion loop…" title="Import motion loop…: moving SVG designs and animated GIFs. They appear under Motion loops." data-import-motion-toolbar><Sparkles size={14} aria-hidden /><Label from={1}>Import motion loop…</Label></button>
        <button className={`${tool} border-line`} data-help="media-stock" onClick={() => setStock(true)} aria-label="Stock backgrounds…" title="Stock backgrounds…: search free photos and videos from Pexels"><Images size={14} aria-hidden /><Label from={1}>Stock backgrounds…</Label></button>
      </>}
      <MoreTools />
    </ToolsRow>
    <ToolsRow>
      <KindFilter />
      <span className="flex-1" />
      <button className={`${tool} border-line`} disabled={order.length === 0} aria-label={all ? 'Select none' : 'Select all'} onClick={() => m.setPicks(pickAll(m.picks, order))} title={`${all ? 'Select none' : 'Select all'}: every file shown (Ctrl+A). Ctrl+click picks one more, Shift+click picks a range.`}>
        <CheckSquare size={14} aria-hidden /><Label from={keep}>{all ? 'Select none' : 'Select all'}</Label>
      </button>
      {picked.length > 0 && <button className={`${tool} border-preview/60 tabular-nums text-preview`} data-media-picked aria-label={`${picked.length} picked. Clear the picks`} title={`${picked.length} of ${order.length} files picked. Press to clear the picks (Esc)`} onClick={() => m.setPicks(NO_PICKS)}>{picked.length}<X size={13} aria-hidden /></button>}
      {m.trash && <button className={`${tool} border-line`} disabled={!picked.length} aria-label="Restore" title="Restore: bring the picked files back to the library" onClick={() => void m.restoreMany(picked)}><RotateCcw size={14} aria-hidden /><Label from={keep}>Restore</Label></button>}
      <button className={`${tool} border-live/60 text-live hover:border-live`} data-media-delete disabled={!picked.length} aria-label={m.trash ? 'Delete permanently' : 'Delete'} title={m.trash ? 'Delete permanently: erase the picked files' : 'Delete: move the picked files to Deleted'} onClick={() => void deletePicked()}><Trash2 size={14} aria-hidden /><Label from={keep}>{m.trash ? 'Delete permanently' : 'Delete'}</Label></button>
      <span className="h-5 w-px shrink-0 bg-line" aria-hidden />
      <ViewControls />
    </ToolsRow>
  </>
  return (
    <div className="relative flex min-h-0 flex-1 flex-col" onKeyDown={onKeys}
      onDragEnter={(e) => { if (Array.from(e.dataTransfer.types).includes('Files')) { e.preventDefault(); setOver((n) => n + 1) } }}
      onDragOver={(e) => { if (Array.from(e.dataTransfer.types).includes('Files')) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy' } }}
      onDragLeave={() => setOver((n) => Math.max(0, n - 1))}
      onDrop={(e) => { e.preventDefault(); onDrop(Array.from(e.dataTransfer.files)) }}>
      {over > 0 && (
        <div className="pointer-events-none absolute inset-0 z-20 grid place-items-center rounded-xl border-2 border-dashed border-preview bg-base/85 backdrop-blur-xs">
          <div className="flex flex-col items-center gap-2 text-center"><UploadCloud size={40} className="text-preview" aria-hidden /><span className="text-lg font-semibold text-ink">Drop to add to the media library</span><span className="text-xs text-muted">Pictures, videos and audio. Each file is copied once into the media folder.</span></div>
        </div>
      )}
      <MediaNote />
      {place === 'computer' ? <LocalBrowser tabs={tabs} /> : <WorkPage label="Media library" floating={false} top={`${m.trash} ${m.type} ${m.category}`} head={head}>
      <div className="flex flex-col gap-3">
      {!m.trash && m.category === 'motion' && <BuiltInLoops />}
      {assets.length === 0 ? (
        <div className="grid place-items-center rounded-xl border-2 border-dashed border-line py-12 text-center">
          <UploadCloud size={30} className="mb-2 text-muted" aria-hidden />
          <p className="text-sm text-muted">{m.trash ? 'No deleted files.' : 'No media yet. Drag pictures, videos or audio here, choose Import files…, or browse This computer.'}</p>
        </div>
      ) : ui.media.view === 'grid' ? (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3">
          {assets.map((a) => {
            const gone = m.missing.includes(a.id)
            const Icon = TYPE_ICON[a.type]
            return (
              <li key={a.id} className="group relative">
                <div role="button" tabIndex={0} onClick={(e) => click(e, a.id)} onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); click(e as unknown as React.MouseEvent, a.id) } }} onContextMenu={(e) => onMenu(e, a)} aria-pressed={m.selectedId === a.id || picked.includes(a.id)} data-asset={a.id}
                  className={`block w-full cursor-pointer overflow-hidden rounded-lg border-2 bg-panel text-left transition-colors ${many ? (picked.includes(a.id) ? 'border-preview ring-2 ring-preview/30' : 'border-line hover:border-muted') : m.selectedId === a.id ? 'border-preview' : 'border-line hover:border-muted'}`}>
                  <MediaThumb asset={a} className="aspect-video w-full" />
                  <div className="p-2">
                    <div className="flex min-w-0 items-center gap-1.5 text-sm"><Icon size={13} aria-hidden className="shrink-0" />{nameEl(a, 'truncate')}</div>
                    <div className="truncate text-xs text-muted">{a.durationMs ? `${formatDuration(a.durationMs)} · ` : ''}{formatBytes(a.sizeBytes)}</div>
                    {gone && <div className="flex items-center gap-1 text-xs font-semibold text-live"><AlertTriangle size={12} /> FILE MISSING</div>}
                    {a.probeError && !gone && <div className="flex items-center gap-1 text-xs font-semibold text-warn"><AlertTriangle size={12} /> CAN’T PLAY</div>}
                  </div>
                </div>
                <div className="absolute left-2 top-2">{tickBox(a.id)}</div>
              </li>
            )
          })}
        </ul>
      ) : (
        <div role="table" aria-label="Media files" className="overflow-clip rounded-lg border border-line">
          <div role="row" className="grid grid-cols-[20px_56px_minmax(0,1fr)_80px_80px_90px_110px] sticky -top-px z-10 gap-3 border-b border-line bg-raised px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">
            <span /><span /><span role="columnheader">Name</span><span role="columnheader">Type</span><span role="columnheader">Length</span><span role="columnheader">Size</span><span role="columnheader">Added</span>
          </div>
          {assets.map((a) => {
            const gone = m.missing.includes(a.id)
            const Icon = TYPE_ICON[a.type]
            return (
              <div key={a.id} role="row" tabIndex={0} onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); click(e as unknown as React.MouseEvent, a.id) } }} onContextMenu={(e) => onMenu(e, a)} onClick={(e) => click(e, a.id)} aria-pressed={m.selectedId === a.id || picked.includes(a.id)} data-asset={a.id}
                className={`group grid w-full cursor-pointer grid-cols-[20px_56px_minmax(0,1fr)_80px_80px_90px_110px] items-center gap-3 border-b border-line px-3 py-1.5 text-left text-sm last:border-b-0 ${(many ? picked.includes(a.id) : m.selectedId === a.id) ? 'bg-preview/15' : 'hover:bg-raised'}`}>
                {tickBox(a.id)}
                <MediaThumb asset={a} className="aspect-video w-14 rounded-sm" />
                <span className="flex min-w-0 items-center gap-1.5">{nameEl(a, 'truncate')}{gone && <AlertTriangle size={13} className="shrink-0 text-live" aria-label="File missing" />}{a.probeError && !gone && <AlertTriangle size={13} className="shrink-0 text-warn" aria-label="Can’t play" />}</span>
                <span className="flex items-center gap-1.5 text-xs capitalize text-muted"><Icon size={13} aria-hidden />{a.type}</span>
                <span className="text-xs tabular-nums text-muted">{a.durationMs ? formatDuration(a.durationMs) : '—'}</span>
                <span className="text-xs tabular-nums text-muted">{formatBytes(a.sizeBytes)}</span>
                <span className="text-xs text-muted">{a.createdAt ? fmtDate(Date.parse(a.createdAt.replace(' ', 'T') + (a.createdAt.includes('Z') ? '' : 'Z'))) : ''}</span>
              </div>
            )
          })}
        </div>
      )}
      </div>
      </WorkPage>}
      {stock && <StockDialog onClose={() => setStock(false)} />}
      {menu && !menu.a.deleted && (
        <AddToMenu anchor={{ x: menu.x, y: menu.y }} target={assetTarget(menu.a)} onClose={() => setMenu(null)} extra={<>
          <button role="menuitem" className={menuItem} onClick={() => { const a = menu.a; setMenu(null); void renameAsk(a) }}><MenuIcon><Pencil size={15} aria-hidden /></MenuIcon> Rename…</button>
          <button role="menuitem" className={menuItem} onClick={() => { const a = menu.a; setMenu(null); setEditing(a.id) }}><MenuIcon><TextCursorInput size={15} aria-hidden /></MenuIcon> Rename here</button>
          <button role="menuitem" className={`${menuItem} ${menuDanger}`} onClick={async () => { const a = menu.a; setMenu(null); if (await confirmAsk(`Move “${a.name}” to Deleted?`)) void m.trashAsset(a.id) }}><MenuIcon tone="danger"><Trash2 size={15} aria-hidden /></MenuIcon> Delete</button>
        </>} />
      )}
      {menu && menu.a.deleted && (
        <FloatingMenu anchor={{ x: menu.x, y: menu.y }} onClose={() => setMenu(null)} label={`${menu.a.name}`} width={220}>
          <button role="menuitem" className={menuItem} disabled={!!menu.a.deleted} onClick={() => { const a = menu.a; setMenu(null); void renameAsk(a) }}><Pencil size={15} aria-hidden /> Rename…</button>
          <button role="menuitem" className={menuItem} disabled={!!menu.a.deleted} onClick={() => { const a = menu.a; setMenu(null); setEditing(a.id) }}><TextCursorInput size={15} aria-hidden /> Rename here</button>
          {menu.a.deleted
            ? <>
              <button role="menuitem" className={menuItem} onClick={() => { const a = menu.a; setMenu(null); void m.restoreAsset(a.id) }}><RotateCcw size={15} aria-hidden /> Restore</button>
              <button role="menuitem" className={`${menuItem} ${menuDanger}`} data-purge onClick={async () => { const a = menu.a; setMenu(null); if (await purgeAsk(a.name)) void m.purgeMany([a.id]) }}><Trash2 size={15} aria-hidden /> Delete permanently</button>
            </>
            : <button role="menuitem" className={`${menuItem} ${menuDanger}`} onClick={async () => { const a = menu.a; setMenu(null); if (await confirmAsk(`Move “${a.name}” to Deleted?`)) void m.trashAsset(a.id) }}><Trash2 size={15} aria-hidden /> Delete</button>}
        </FloatingMenu>
      )}
    </div>
  )
}

/** The library's housekeeping, in one menu. */
function MoreTools() {
  const m = useMedia()
  const [finding, setFinding] = useState(false)
  return (
    <>
      <MoreMenu label="Tools" title="Tools for the media library" className={`${tool} border-line`} mark="media-tools" items={[
        { label: 'Check for missing files', icon: <FileSearch size={15} aria-hidden />, run: () => void m.checkMissing() },
        { label: 'Find missing files…', icon: <FileX size={15} aria-hidden />, run: () => setFinding(true) },
        { label: 'Remove unused files…', icon: <Trash2 size={15} aria-hidden />, run: () => void m.removeUnused() },
        { label: 'Open the media folder', icon: <FolderOpen size={15} aria-hidden />, run: () => void window.api.media.openFolder() }
      ]}><Wrench size={14} aria-hidden /><Label from={2}>Tools</Label><ChevronDown size={13} aria-hidden /></MoreMenu>
      {finding && <MissingMediaDialog onClose={() => setFinding(false)} />}
    </>
  )
}

/** Which files of a folder are shown. */
function ShowKind({ value, onChange }: { value: MediaType | null; onChange: (t: MediaType | null) => void }) {
  const tiny = useContext(AddRowFit) >= 4
  return (
    <select aria-label="Show" value={value ?? ''} onChange={(e) => onChange((e.target.value || null) as MediaType | null)} className={`${field} h-8 py-0 text-xs ${tiny ? 'w-[74px]' : ''}`}>
      <option value="">Everything</option><option value="image">Pictures</option><option value="video">Videos</option><option value="audio">Audio</option>
    </select>
  )
}

const localUrl = (p: string) => `media://local/?p=${encodeURIComponent(p)}`

/**
 * This computer: folders of pictures, videos and music you add (Pictures, a USB stick, a shared drive). Browse them like a file
 * window and import what you need: double-click one, or tick several and Import. Nothing is copied until you import.
 */
function LocalBrowser({ tabs }: { tabs: ReactNode }) {
  const ui = useUi()
  const m = useMedia()
  const folders = ui.media.folders
  const [path, setPath] = useState<string | null>(folders[0] ?? null)
  const [listing, setListing] = useState<LocalListing | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [picked, setPicked] = useState<string[]>([])
  const [filter, setFilter] = useState<MediaType | null>(null)
  const [q, setQ] = useState('')
  useEffect(() => { if (path && !folders.some((f) => path.startsWith(f))) setPath(folders[0] ?? null) }, [folders, path])
  useEffect(() => {
    setPicked([]); setError(null)
    if (!path) { setListing(null); return }
    let gone = false
    window.api.media.listLocal(path).then((l) => { if (!gone) setListing(l) }).catch((e: Error) => { if (!gone) { setListing(null); setError(e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')) } })
    return () => { gone = true }
  }, [path])
  const add = async () => {
    const f = await window.api.media.addLocalFolder()
    if (!f) return
    updateUi((u) => ({ ...u, media: { ...u.media, folders: [...u.media.folders.filter((x) => x !== f), f] } }), 0)
    await flushUi() // the main process lists only folders it knows
    setPath(f)
  }
  const remove = (f: string) => updateUi((u) => ({ ...u, media: { ...u.media, folders: u.media.folders.filter((x) => x !== f) } }), 0)
  const shown = listing ? sortEntries(listing.entries.filter((e) => (e.kind === 'folder' || !filter || e.kind === filter) && (!q.trim() || e.name.toLowerCase().includes(q.trim().toLowerCase()))), ui.media.sort) : []
  const files = shown.filter((e) => e.kind !== 'folder')
  const importNow = async (paths: string[]) => { if (paths.length) { await m.importPaths(paths); setPicked([]) } }
  const crumbs = listing ? (() => {
    const rel = listing.path.slice(listing.folder.length).split(/[\\/]/).filter(Boolean)
    const sep = listing.folder.includes('\\') ? '\\' : '/'
    return [{ name: listing.folder.split(/[\\/]/).filter(Boolean).pop() ?? listing.folder, path: listing.folder }, ...rel.map((n, i) => ({ name: n, path: listing.folder + sep + rel.slice(0, i + 1).join(sep) }))]
  })() : []
  const toggle = (p: string) => setPicked((s) => (s.includes(p) ? s.filter((x) => x !== p) : [...s, p]))
  const head = <>
    <ToolsRow>
      {tabs}
      {path ? <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find in this folder" aria-label="Find in this folder" className={`${field} h-8 w-24 min-w-[88px] flex-1 py-0`} /> : <span className="flex-1" />}
      {path && <ShowKind value={filter} onChange={setFilter} />}
      <ViewControls />
    </ToolsRow>
    {path && <ToolsRow>
      <nav aria-label="Folder path" className="flex min-w-0 flex-1 items-center gap-1 text-sm">
        {crumbs.map((c, i) => <span key={c.path} className="flex min-w-0 items-center gap-1">{i > 0 && <ChevronRight size={13} className="shrink-0 text-muted" aria-hidden />}<button className={`truncate rounded-sm px-1 ${i === crumbs.length - 1 ? 'font-semibold text-ink' : 'text-muted hover:text-ink'}`} title={c.name} onClick={() => setPath(c.path)}>{c.name}</button></span>)}
      </nav>
      <span className="shrink-0 whitespace-nowrap text-xs text-muted">{files.length} file{files.length === 1 ? '' : 's'}{listing?.truncated ? ' (the first 2000)' : ''}</span>
      <button className={`${tool} border-line`} disabled={!files.length} onClick={() => setPicked(picked.length === files.length ? [] : files.map((f) => f.path))}><CheckSquare size={14} aria-hidden /> {files.length > 0 && picked.length === files.length ? 'Pick none' : 'Pick all'}</button>
      <button disabled={picked.length === 0 || m.busy !== null} onClick={() => void importNow(picked)} data-local-import title="Copy the picked files into the library" className="flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-preview px-3 text-xs font-semibold text-onaccent disabled:opacity-40"><Download size={13} aria-hidden /> Import{picked.length ? ` ${picked.length}` : ''}<Label from={1}>into the library</Label></button>
    </ToolsRow>}
  </>
  return (
    <WorkPage label="Media library" floating={false} top={path} head={head}>
    <div className="grid grid-cols-[clamp(150px,24%,220px)_minmax(0,1fr)] gap-3">
      <nav aria-label="Folders on this computer" className="sticky top-0 flex self-start flex-col gap-1 rounded-lg border border-line bg-panel p-2">
        <span className="px-1 pb-1 text-[11px] font-bold uppercase tracking-wider text-muted">Folders</span>
        {folders.map((f) => (
          <div key={f} className={`group flex items-center gap-1 rounded-md ${path && path.startsWith(f) ? 'bg-preview/15 text-ink' : 'text-muted hover:bg-raised hover:text-ink'}`}>
            <button className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1.5 text-left text-sm" title={f} onClick={() => setPath(f)}><Folder size={15} aria-hidden className="shrink-0" /><span className="truncate">{f.split(/[\\/]/).filter(Boolean).pop() ?? f}</span></button>
            <button className="mr-1 grid h-6 w-6 shrink-0 place-items-center rounded-sm text-muted opacity-0 hover:text-live group-hover:opacity-100 focus:opacity-100" aria-label={`Remove ${f} from the list`} title="Remove from the list (nothing is deleted)" onClick={() => remove(f)}><X size={13} /></button>
          </div>
        ))}
        <button className={`${btn} mt-1`} onClick={() => void add()}><FolderPlus size={14} aria-hidden /> Add a folder…</button>
        <p className="px-1 pt-1 text-[11px] text-muted">Add Pictures, Videos, Music, a USB stick or a shared drive. Only the folders you add are shown.</p>
      </nav>
      <div className="flex min-w-0 flex-col gap-2">
        {!path ? (
          <div className="grid place-items-center rounded-xl border-2 border-dashed border-line py-14 text-center text-sm text-muted">
            <HardDrive size={30} className="mb-2" aria-hidden />Add a folder to browse the pictures, videos and music on this computer.
            <button className={`${btn} mt-3 border-preview text-preview`} onClick={() => void add()}><FolderPlus size={14} aria-hidden /> Add a folder…</button>
          </div>
        ) : <>
          {error && <p role="alert" className="text-sm text-live">{error}</p>}
          {shown.length === 0 && !error && <p className="py-10 text-center text-sm text-muted">No pictures, videos or audio here.</p>}
          {ui.media.view === 'grid' ? (
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3">
              {shown.map((e) => {
                const Icon = TYPE_ICON[e.kind]
                const sel = picked.includes(e.path)
                return (
                  <li key={e.path} className="group relative">
                    <button onClick={() => (e.kind === 'folder' ? setPath(e.path) : toggle(e.path))} onDoubleClick={() => { if (e.kind !== 'folder') void importNow([e.path]) }}
                      aria-pressed={e.kind === 'folder' ? undefined : sel} title={e.kind === 'folder' ? `Open ${e.name}` : `${e.name}: click to pick, double-click to import now`}
                      className={`block w-full overflow-hidden rounded-lg border-2 bg-panel text-left ${sel ? 'border-preview' : 'border-line hover:border-muted'}`}>
                      <span className="relative grid aspect-video w-full place-items-center overflow-hidden bg-base">
                        {e.kind === 'image' ? <img src={localUrl(e.path)} alt="" loading="lazy" draggable={false} className="h-full w-full object-cover" />
                          : e.kind === 'video' ? <video src={`${localUrl(e.path)}#t=1`} preload="metadata" muted className="h-full w-full object-cover" />
                          : <Icon size={30} aria-hidden className="text-muted" />}
                        {sel && <span className="absolute right-1.5 top-1.5 grid h-5 w-5 place-items-center rounded-full bg-preview text-onaccent"><Check size={12} /></span>}
                      </span>
                      <span className="flex items-center gap-1.5 p-2 text-sm"><Icon size={13} aria-hidden className="shrink-0" /><span className="truncate">{e.name}</span></span>
                    </button>
                  </li>
                )
              })}
            </ul>
          ) : (
            <div role="table" aria-label="Files in this folder" className="overflow-hidden rounded-lg border border-line">
              {shown.map((e) => {
                const Icon = TYPE_ICON[e.kind]
                const sel = picked.includes(e.path)
                return (
                  <button key={e.path} role="row" onClick={() => (e.kind === 'folder' ? setPath(e.path) : toggle(e.path))} onDoubleClick={() => { if (e.kind !== 'folder') void importNow([e.path]) }}
                    className={`grid w-full grid-cols-[24px_minmax(0,1fr)_80px_90px_110px] items-center gap-3 border-b border-line px-3 py-2 text-left text-sm last:border-b-0 ${sel ? 'bg-preview/15' : 'hover:bg-raised'}`}>
                    <Icon size={15} aria-hidden />
                    <span className="truncate">{e.name}</span>
                    <span className="text-xs capitalize text-muted">{e.kind}</span>
                    <span className="text-xs tabular-nums text-muted">{e.kind === 'folder' ? '' : formatBytes(e.sizeBytes)}</span>
                    <span className="text-xs text-muted">{fmtDate(e.modifiedMs)}</span>
                  </button>
                )
              })}
            </div>
          )}
        </>}
      </div>
    </div>
    </WorkPage>
  )
}

export function MediaProperties() {
  const m = useMedia()
  const a = m.assets.find((x) => x.id === m.selectedId)
  const [usage, setUsage] = useState<MediaUsage | null>(null)
  const [playError, setPlayError] = useState<string | null>(null)
  useEffect(() => {
    setUsage(null)
    setPlayError(null)
    if (a) void window.api.media.usage(a.id).then(setUsage).catch(() => undefined)
  }, [a?.id, a?.sha256]) // eslint-disable-line react-hooks/exhaustive-deps
  const shell = 'border-l border-line bg-panel p-4 text-sm text-muted'
  if (!a) return <aside className={shell}>Select a file to see its details, test it, or rename it.</aside>
  const gone = m.missing.includes(a.id)
  const src = mediaUrl('asset', a.id)
  const onErr = (code: number | undefined) => setPlayError(describeMediaError(code))
  return (
    <aside className="flex flex-col gap-3 overflow-auto border-l border-line bg-panel p-4" aria-label="Properties">
      {a.type === 'image' && <img src={src} alt="" className="max-h-48 w-full rounded-sm border border-line bg-base object-contain" />}
      {a.type === 'video' && <video key={a.sha256} src={src} controls preload="metadata" className="max-h-48 w-full rounded-sm border border-line bg-black" onError={(e) => onErr(e.currentTarget.error?.code)} />}
      {a.type === 'audio' && <audio key={a.sha256} src={src} controls preload="metadata" className="w-full" onError={(e) => onErr(e.currentTarget.error?.code)} />}
      {a.type !== 'image' && <p className="text-xs">This player runs in the operator window so you can test the file. Use “Play on audience screen” to try it on the projector.</p>}
      {gone && <p role="alert" className="rounded-sm border border-live bg-live/15 p-2 text-xs text-live">The file is missing from disk. Use Find missing files… (Tools) to relink it from where it came from, or Replace file to choose a new copy.</p>}
      {(a.probeError || playError) && <p role="alert" className="rounded-sm border border-warn bg-warn/15 p-2 text-xs text-warn">{playError ?? a.probeError}</p>}
      {a.type !== 'image' && <MarkerList asset={a} />}
      {(a.probeError || playError) && a.type !== 'image' && (
        <button className={`${btn} border-preview text-preview`} disabled={m.busy !== null} title="Makes an MP4 (H.264 and AAC) that every screen can play, in place of this file; everything that uses it keeps working"
          onClick={async () => { try { await window.api.media.convert(a.id); await m.load(); useOperator.getState().showInfo(`“${a.name}” was converted and now plays everywhere`) } catch (e) { useOperator.getState().setNotice((e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')) } }}>
          Convert to MP4
        </button>
      )}
      {a.type === 'video' && !a.probeError && !playError && <SmoothVideoRow asset={a} busy={m.busy !== null} reload={() => m.load()} />}
      <label className="flex flex-col gap-1 text-xs">Name
        <input key={`${a.id}:${a.name}`} defaultValue={a.name} maxLength={120} className={field}
          onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== a.name) void m.update(a.id, { name: v }) }} />
      </label>
      <label className="flex flex-col gap-1 text-xs">Category
        <select value={a.category} className={field} onChange={(e) => void m.update(a.id, { category: e.target.value as MediaCategory })}>
          {(['image', 'video', 'audio', 'background', 'motion', 'logo', 'other'] as const).map((c) => <option key={c} value={c}>{c === 'motion' ? 'motion loop' : c}</option>)}
        </select>
      </label>
      <dl className="grid grid-cols-[90px_1fr] gap-x-2 gap-y-1 text-xs">
        <dt>Type</dt><dd className="text-ink">{a.mime || a.type}</dd>
        <dt>Size</dt><dd className="text-ink">{formatBytes(a.sizeBytes)}</dd>
        {a.width && a.height && <><dt>Dimensions</dt><dd className="text-ink">{a.width} × {a.height}</dd></>}
        {a.durationMs && <><dt>Length</dt><dd className="text-ink">{formatDuration(a.durationMs)}</dd></>}
        <dt>Added</dt><dd className="text-ink">{a.createdAt.slice(0, 10)}</dd>
        <dt>Used in</dt>
        <dd className="text-ink">{usage === null ? '…' : usage.total === 0 ? 'Nothing yet' : [...usage.songs.map((s) => `Song: ${s}`), ...usage.themes.map((s) => `Theme: ${s}`), ...usage.playlists.map((s) => `Playlist: ${s}`), ...usage.presentations.map((s) => `Presentation: ${s}`)].join('; ')}</dd>
      </dl>
      <div className="grid grid-cols-2 gap-2">
        {a.type !== 'image' && (
          <button className={`${btn} col-span-2 border-preview text-preview`} disabled={gone || !!a.probeError} onClick={() => {
            void m.playAsset(a)
            if (a.type === 'video') useOperator.getState().ensureAudience() // a sound needs no screen
          }}><Play size={14} /> Play on audience screen</button>
        )}
        <button className={btn} onClick={() => void m.replace(a.id)}>Replace file…</button>
        <button className={btn} onClick={() => void m.reprobe(a.id)}><RotateCcw size={14} /> Re-check</button>
        {a.deleted ? (
          <>
            <button className={btn} onClick={() => void m.restoreAsset(a.id)}><RotateCcw size={14} /> Restore</button>
            <button className={`${btn} border-live/60 text-live hover:border-live`} data-purge onClick={async () => { if (await purgeAsk(a.name)) void m.purgeMany([a.id]) }}><Trash2 size={14} /> Delete permanently</button>
          </>
        ) : (
          <button className={`${btn} col-span-2 hover:border-live`} onClick={async () => {
            const n = usage?.total ?? 0
            if (await confirmAsk(n ? `“${a.name}” is used in ${n} place${n === 1 ? '' : 's'}. Move it to Deleted? Those places keep working until you remove the file for good.` : `Move “${a.name}” to Deleted?`)) void m.trashAsset(a.id)
          }}><Trash2 size={14} /> Delete</button>
        )}
      </div>
    </aside>
  )
}

/**
 * Choose a file (backgrounds, playlist items, presentation slides). Round 112: besides the media library, straight from a folder in
 * the Local Library or from anywhere on this computer. A file picked there is brought into the library in the same step (checked,
 * converted when needed, never stored twice) and remembers where it came from, so it keeps working when the original is moved,
 * renamed or the USB stick is unplugged, and can be found again there if the library copy is ever lost.
 */
export function MediaPickerDialog() {
  const picker = useMedia((s) => s.picker)
  const library = useMedia((s) => s.library)
  const close = useMedia((s) => s.closePicker)
  const folders = useUi().media.folders
  const [q, setQ] = useState('')
  const [tab, setTab] = useState<'library' | 'local'>('library')
  const [working, setWorking] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => { setTab('library'); setErr(null); setWorking(null); setQ('') }, [picker])
  if (!picker) return null
  const list = library.filter((a) => picker.types.includes(a.type) && a.name.toLowerCase().includes(q.trim().toLowerCase()))
  const kinds = picker.types.map((t) => (t === 'image' ? 'pictures' : t === 'video' ? 'videos' : 'audio files'))
  const what = kinds.length > 1 ? `${kinds.slice(0, -1).join(', ')} or ${kinds[kinds.length - 1]}` : kinds[0]
  /** Brings files in and hands the ones of the right kind to the caller, in the order chosen. */
  const finish = async (r: MediaImportResult | null): Promise<void> => {
    if (!r) return
    const got = (r.picked ?? []).filter((a) => picker.types.includes(a.type))
    await useMedia.getState().load()
    if (got.length === 0) { setErr(r.errors[0] ?? `That is not one of the ${what} this needs.`); return }
    // Pictures and previews for new files, as the media library makes them on import.
    void useMedia.getState().reprobeMany(r.added.map((a) => a.id))
    close()
    for (const a of picker.multi ? got : got.slice(0, 1)) await picker.onPick(a)
    if (r.errors.length) useOperator.getState().setNotice(`Some files could not be used: ${r.errors.join(' · ')}`)
  }
  const bring = async (label: string, run: () => Promise<MediaImportResult | null>): Promise<void> => {
    setErr(null); setWorking(label)
    try { await finish(await run()) } catch (e) { setErr((e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')) } finally { setWorking(null) }
  }
  const tabBtn = (id: 'library' | 'local', label: string, Icon: typeof Library) => (
    <button role="tab" aria-selected={tab === id} onClick={() => setTab(id)} data-picker-tab={id}
      className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${tab === id ? 'bg-preview/15 text-ink' : 'text-muted hover:text-ink'}`}><Icon size={14} aria-hidden /> {label}</button>
  )
  return (
    <Modal title={picker.title} width={720} onClose={close}>
      <div className="flex flex-col gap-3 text-xs text-muted">
        <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="Where to choose from">
          {tabBtn('library', 'Media library', Library)}
          {tabBtn('local', 'Local Library', HardDrive)}
          <span className="flex-1" />
          <button className={btn} disabled={working !== null} data-picker-computer onClick={() => void bring('Bringing in…', () => window.api.media.pickFromComputer(picker.types))}
            title="Choose files anywhere on this computer. They are added to the media library in the same step.">
            <Upload size={14} aria-hidden /> From this computer…
          </button>
        </div>
        {working && <p role="status" className="text-preview">{working} Large videos can take a moment while a smooth copy is made.</p>}
        {err && <p role="alert" className="text-live">{err}</p>}
        {tab === 'library' ? <>
          <input autoFocus type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" aria-label="Search media" className={field} />
          {list.length === 0 ? <p className="py-6 text-center">{library.length === 0 ? `The media library is empty. Choose ${what} from the Local Library or from this computer.` : 'Nothing matches.'}</p> : (
            <ul className="grid max-h-[360px] grid-cols-[repeat(auto-fill,minmax(120px,1fr))] gap-2 overflow-auto">
              {list.map((a) => (
                <li key={a.id}>
                  <button className="block w-full rounded-sm border border-line bg-panel text-left hover:border-preview" onClick={() => { close(); void picker.onPick(a) }}>
                    <MediaThumb asset={a} className="aspect-video w-full rounded-t" />
                    <span className="block truncate p-1.5 text-ink">{a.name}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </> : (
          <LocalPickList folders={folders} types={picker.types} multi={!!picker.multi} busy={working !== null}
            onUse={(paths) => void bring(`Bringing in ${paths.length} file${paths.length === 1 ? '' : 's'}…`, () => window.api.media.importPaths(paths))} />
        )}
        <div className="flex items-center justify-between gap-2">
          <span>Files from this computer are kept in the media library, so the service still works if the original is moved or the drive is unplugged.</span>
          <button className={btn} onClick={close}>Cancel</button>
        </div>
      </div>
    </Modal>
  )
}

/** Round 112: the Local Library folders (Media library › This computer) inside the picker: open folders, click a file to use it. */
function LocalPickList({ folders, types, multi, busy, onUse }: { folders: string[]; types: MediaType[]; multi: boolean; busy: boolean; onUse: (paths: string[]) => void }) {
  const [path, setPath] = useState<string | null>(folders[0] ?? null)
  const [listing, setListing] = useState<LocalListing | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [picked, setPicked] = useState<string[]>([])
  const [q, setQ] = useState('')
  const sort = useUi().media.sort
  useEffect(() => {
    setPicked([]); setError(null)
    if (!path) { setListing(null); return }
    let gone = false
    window.api.media.listLocal(path).then((l) => { if (!gone) setListing(l) }).catch((e: Error) => { if (!gone) { setListing(null); setError(e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')) } })
    return () => { gone = true }
  }, [path])
  const add = async () => {
    const f = await window.api.media.addLocalFolder()
    if (!f) return
    updateUi((u) => ({ ...u, media: { ...u.media, folders: [...u.media.folders.filter((x) => x !== f), f] } }), 0)
    await flushUi() // the main process lists only folders it knows
    setPath(f)
  }
  if (folders.length === 0) {
    return (
      <div className="grid place-items-center rounded-xl border-2 border-dashed border-line py-10 text-center text-sm">
        <HardDrive size={28} className="mb-2" aria-hidden />No Local Library folders yet. Add your Pictures, Videos or Music folder, a USB stick or a shared drive.
        <button className={`${btn} mt-3 border-preview text-preview`} onClick={() => void add()}><FolderPlus size={14} aria-hidden /> Add a folder…</button>
      </div>
    )
  }
  const shown = listing ? sortEntries(listing.entries.filter((e) => (e.kind === 'folder' || types.includes(e.kind)) && (!q.trim() || e.name.toLowerCase().includes(q.trim().toLowerCase()))), sort) : []
  const up = listing && listing.path !== listing.folder ? listing.path.replace(/[\\/][^\\/]+[\\/]?$/, '') : null
  return (
    <div className="flex min-h-0 flex-col gap-2" data-local-pick>
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="Local Library folder" className={`${field} max-w-[240px] text-xs`} value={folders.find((f) => path?.startsWith(f)) ?? ''} onChange={(e) => setPath(e.target.value)}>
          {folders.map((f) => <option key={f} value={f}>{f.split(/[\\/]/).filter(Boolean).pop() ?? f}</option>)}
        </select>
        <button className={btn} disabled={!up} onClick={() => up && setPath(up)} aria-label="Up one folder">Up</button>
        <span className="min-w-0 flex-1 truncate" title={listing?.path}>{listing?.path ?? ''}</span>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find in this folder" aria-label="Find in this folder" className={`${field} w-40 text-xs`} />
        <button className={btn} onClick={() => void add()} title="Add another folder to the Local Library"><FolderPlus size={14} aria-hidden /></button>
      </div>
      {error && <p role="alert" className="text-live">{error}</p>}
      {!error && listing && shown.length === 0 && <p className="py-8 text-center">Nothing of this kind in this folder.</p>}
      <ul className="grid max-h-[340px] grid-cols-[repeat(auto-fill,minmax(120px,1fr))] gap-2 overflow-auto">
        {shown.map((e) => {
          const Icon = TYPE_ICON[e.kind]
          const sel = picked.includes(e.path)
          return (
            <li key={e.path}>
              <button disabled={busy && e.kind !== 'folder'} data-local-entry={e.kind}
                onClick={() => (e.kind === 'folder' ? setPath(e.path) : multi ? setPicked((s) => (s.includes(e.path) ? s.filter((x) => x !== e.path) : [...s, e.path])) : onUse([e.path]))}
                onDoubleClick={() => { if (e.kind !== 'folder' && multi) onUse([e.path]) }}
                title={e.kind === 'folder' ? `Open ${e.name}` : multi ? `${e.name}: click to pick, double-click to use it now` : `Use ${e.name}`}
                className={`block w-full overflow-hidden rounded-sm border bg-panel text-left disabled:opacity-50 ${sel ? 'border-preview' : 'border-line hover:border-preview'}`}>
                <span className="relative grid aspect-video w-full place-items-center overflow-hidden bg-base">
                  {e.kind === 'image' ? <img src={localUrl(e.path)} alt="" loading="lazy" draggable={false} className="h-full w-full object-cover" />
                    : e.kind === 'video' ? <video src={`${localUrl(e.path)}#t=1`} preload="metadata" muted className="h-full w-full object-cover" />
                    : <Icon size={26} aria-hidden className="text-muted" />}
                  {sel && <span className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-preview text-onaccent"><Check size={12} /></span>}
                </span>
                <span className="flex items-center gap-1 p-1.5 text-ink"><Icon size={12} aria-hidden className="shrink-0" /><span className="truncate">{e.name}</span></span>
              </button>
            </li>
          )
        })}
      </ul>
      {multi && (
        <div className="flex items-center justify-end gap-2">
          <span>{picked.length ? `${picked.length} picked` : 'Click files to pick them, or double-click one to use it now.'}</span>
          <button disabled={picked.length === 0 || busy} onClick={() => onUse(picked)} data-local-use className="rounded-lg bg-preview px-3 py-1.5 font-semibold text-onaccent disabled:opacity-40">Use {picked.length || ''}</button>
        </div>
      )}
    </div>
  )
}

/** Play, pause, seek, stop and volume for the video or audio on the audience screen. Shown only while a file is loaded. */
export function MediaTransport() {
  const { playback: p, command } = useMedia()
  const [scrub, setScrub] = useState<number | null>(null)
  const asset = useMedia((s) => s.library.find((a) => a.id === p.asset?.id))
  const markers = asset?.markers ?? []
  const near = around(markers, scrub ?? p.positionMs)
  if (!p.asset) return null
  const commit = () => { if (scrub !== null) { void command({ type: 'seek', ms: scrub }); setScrub(null) } }
  const pos = scrub ?? p.positionMs
  const state = p.status === 'error' ? 'Cannot play' : p.status === 'loading' ? 'Loading…' : p.status === 'ended' ? 'Finished' : p.playing ? 'Playing' : 'Paused'
  return (
    <section aria-label="Media playback" className="flex flex-wrap items-center gap-3 border-t border-line bg-raised px-4 py-2 text-xs">
      <span className="min-w-0 max-w-[220px] truncate text-sm font-semibold" title={p.asset.title}>{p.asset.kind === 'video' ? 'Video' : 'Audio'}: {p.asset.title}</span>
      <button className={btn} onClick={() => void command({ type: p.playing ? 'pause' : 'play' })} aria-label={p.playing ? 'Pause' : 'Play'}>
        {p.playing ? <><Pause size={14} /> Pause</> : <><Play size={14} /> Play</>}
      </button>
      <button className={btn} title="Back to the start and play" onClick={() => { void command({ type: 'seek', ms: 0 }).then(() => command({ type: 'play' })) }}><RotateCcw size={14} /> Restart</button>
      <button className={btn} onClick={() => void command({ type: 'stop' })}><Square size={14} /> {p.asset.kind === 'video' ? 'Remove from screen' : 'Stop'}</button>
      <span className="w-10 text-right tabular-nums">{formatDuration(pos)}</span>
      <div className="relative min-w-[160px] flex-1">
        <input type="range" aria-label="Seek" className="w-full" min={0} max={Math.max(1, p.durationMs)} step={500} value={Math.min(pos, Math.max(1, p.durationMs))}
          disabled={p.durationMs === 0} onChange={(e) => setScrub(Number(e.target.value))} onPointerUp={commit} onKeyUp={commit} onBlur={commit} />
        {p.durationMs > 0 && markers.map((mk) => (
          <button key={mk.id} title={`${mk.name} · ${formatDuration(mk.ms)}`} aria-label={`Jump to ${mk.name}`} onClick={() => void command({ type: 'seek', ms: mk.ms })}
            className="absolute -top-1.5 h-3 w-3 -translate-x-1/2 rotate-45 rounded-[2px] border border-panel bg-warn shadow-sm hover:scale-125" style={{ left: `${Math.min(100, (mk.ms / p.durationMs) * 100)}%` }} />
        ))}
      </div>
      <span className="w-10 tabular-nums">{formatDuration(p.durationMs)}</span>
      <button className={btn} aria-pressed={p.muted} aria-label={p.muted ? 'Unmute' : 'Mute'} onClick={() => void command({ type: 'mute', muted: !p.muted })}>{p.muted ? <VolumeX size={14} /> : <Volume2 size={14} />}</button>
      <input type="range" aria-label="Volume" className="w-24" min={0} max={1} step={0.05} value={p.volume} onChange={(e) => void command({ type: 'volume', value: Number(e.target.value) })} />
      <label className="flex items-center gap-1.5"><input type="checkbox" checked={p.loop} onChange={(e) => void command({ type: 'loop', loop: e.target.checked })} /> Loop</label>
      <span role="status" className={p.status === 'error' ? 'font-semibold text-warn' : 'text-muted'}>{state}{p.error ? ` — ${p.error}` : ''}</span>
      <div className="flex basis-full flex-wrap items-center gap-1.5" role="group" aria-label="Markers">
        <span className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-muted"><Flag size={12} aria-hidden /> Markers</span>
        <button className={btn} disabled={!near.previous} title="Back to the marker before (the start of the part playing now)" aria-label="Previous marker" onClick={() => near.previous && void command({ type: 'seek', ms: near.previous.ms })}><SkipBack size={13} /></button>
        <button className={btn} disabled={!near.next} title={near.next ? `Next marker: ${near.next.name}` : 'No marker after this point'} aria-label="Next marker" onClick={() => near.next && void command({ type: 'seek', ms: near.next.ms })}><SkipForward size={13} /></button>
        {markers.map((mk) => (
          <button key={mk.id} onClick={() => void command({ type: 'seek', ms: mk.ms })} title={`Jump to ${formatDuration(mk.ms)}`}
            className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 ${near.previous?.id === mk.id ? 'border-warn bg-warn/15 text-ink' : 'border-line text-muted hover:border-muted hover:text-ink'}`}>
            <span className="h-1.5 w-1.5 rotate-45 bg-warn" aria-hidden />{mk.name}<span className="tabular-nums opacity-70">{formatDuration(mk.ms)}</span>
          </button>
        ))}
        {asset && <button className={btn} title="Add a marker at this point (name it, for example Chorus or Testimony)" onClick={() => void addMarkerAt(asset.id, markers, pos)}><Plus size={13} aria-hidden /> Marker here</button>}
        {markers.length === 0 && <span className="text-muted">Add markers to jump straight to a part of this {p.asset.kind === 'video' ? 'video' : 'file'}.</span>}
      </div>
    </section>
  )
}

/** Adds a marker at a point of a file, asking for its name. */
async function addMarkerAt(assetId: number, markers: MediaMarker[], ms: number): Promise<void> {
  const name = await askName({ title: `Marker at ${formatDuration(ms)}`, label: 'Name', initial: `Marker ${markers.length + 1}`, suggestions: ['Intro', 'Verse', 'Chorus', 'Bridge', 'Testimony', 'Ending'], confirm: 'Add' })
  if (!name) return
  await saveMarkers(assetId, [...markers, { id: `m${Date.now().toString(36)}`, name: name.slice(0, 60), ms: Math.round(ms) }])
}
async function saveMarkers(assetId: number, list: MediaMarker[]): Promise<void> {
  try { await window.api.media.setMarkers(assetId, parseMarkers(list)); await useMedia.getState().load() } catch (e) { useOperator.getState().setNotice((e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')) }
}
const parseTime = (s: string): number | null => {
  const m = s.trim().match(/^(?:(\d+):)?(\d{1,2}):(\d{2})(?:\.(\d))?$|^(\d+)$/)
  if (!m) return null
  if (m[5]) return Number(m[5]) * 1000
  return ((Number(m[1] ?? 0) * 60 + Number(m[2])) * 60 + Number(m[3])) * 1000 + Number(m[4] ?? 0) * 100
}

/** A file's markers in its details: rename, move to another time, remove, play from one, or add one at a time you type. */
function MarkerList({ asset }: { asset: MediaAsset }) {
  const command = useMedia((s) => s.command)
  const playing = useMedia((s) => s.playback.asset?.id === asset.id)
  const markers = asset.markers ?? []
  const [at, setAt] = useState('')
  const put = (list: MediaMarker[]) => void saveMarkers(asset.id, list)
  const play = async (ms: number) => {
    if (!playing) await command({ type: 'load', asset: { id: asset.id, kind: asset.type === 'video' ? 'video' : 'audio', title: asset.name }, autoplay: true })
    if (asset.type === 'video') useOperator.getState().ensureAudience()
    setTimeout(() => void command({ type: 'seek', ms }), playing ? 0 : 400)
  }
  const add = () => { const ms = parseTime(at); if (ms === null || (asset.durationMs && ms > asset.durationMs)) return; void addMarkerAt(asset.id, markers, ms); setAt('') }
  return (
    <div className="flex flex-col gap-2 border-t border-line pt-3">
      <h3 className="flex items-center gap-1.5 text-xs font-semibold text-ink"><Flag size={13} aria-hidden /> Markers</h3>
      {markers.length === 0 && <p className="text-xs text-muted">Named points to jump to while it plays (Chorus, Testimony starts…). Add them here or with Marker here while it plays.</p>}
      <ul className="flex flex-col gap-1">
        {markers.map((mk) => (
          <li key={mk.id} className="flex items-center gap-1.5">
            <button className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-muted hover:bg-raised hover:text-ink" aria-label={`Play from ${mk.name}`} title="Play from here on the audience screen" onClick={() => void play(mk.ms)}><Play size={13} /></button>
            <input key={`${mk.id}:t:${mk.ms}`} defaultValue={formatDuration(mk.ms)} aria-label={`Time of ${mk.name}`} className={`${field} w-16 px-1.5 py-1 text-xs tabular-nums`}
              onBlur={(e) => { const ms = parseTime(e.target.value); if (ms !== null && ms !== mk.ms) put(markers.map((x) => (x.id === mk.id ? { ...x, ms } : x))) }} />
            <input key={`${mk.id}:n:${mk.name}`} defaultValue={mk.name} maxLength={60} aria-label="Marker name" className={`${field} min-w-0 flex-1 px-2 py-1 text-xs`}
              onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== mk.name) put(markers.map((x) => (x.id === mk.id ? { ...x, name: v } : x))) }} />
            <button className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-muted hover:bg-raised hover:text-live" aria-label={`Remove ${mk.name}`} onClick={() => put(markers.filter((x) => x.id !== mk.id))}><X size={13} /></button>
          </li>
        ))}
      </ul>
      <div className="flex items-center gap-1.5">
        <input value={at} onChange={(e) => setAt(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add() }} placeholder="m:ss" aria-label="Time for a new marker" className={`${field} w-20 px-2 py-1 text-xs`} />
        <button className={btn} disabled={parseTime(at) === null} onClick={add}><Plus size={13} aria-hidden /> Add marker</button>
      </div>
    </div>
  )
}

/**
 * Round 84: what this video is (codec, size, frame rate) and, when it is heavy for the screens, a button that keeps a 1080p H.264
 * copy in its place. Everything that uses the video keeps working (same library entry).
 */
function SmoothVideoRow({ asset, busy, reload }: { asset: MediaAsset; busy: boolean; reload: () => Promise<void> }) {
  const [info, setInfo] = useState<{ text: string; reasons: string[] } | null>(null)
  const [working, setWorking] = useState(false)
  useEffect(() => {
    let alive = true
    setInfo(null)
    window.api.media.videoInfo(asset.id).then((r) => {
      if (alive && r) setInfo({ text: `${codecName(r.info.codec)} · ${r.info.width} × ${r.info.height}${r.info.fps ? ` · ${Math.round(r.info.fps * 100) / 100} frames a second` : ''}${r.info.tenBit ? ' · 10-bit' : ''}`, reasons: r.reasons })
    }).catch(() => undefined)
    return () => { alive = false }
  }, [asset.id, asset.sha256])
  if (!info) return null
  const heavy = info.reasons.length > 0
  return (
    <div className={`flex flex-col gap-1.5 rounded-sm border p-2 text-xs ${heavy ? 'border-warn bg-warn/10' : 'border-line'}`} data-smooth-info={heavy ? 'heavy' : 'easy'}>
      <span>{info.text}</span>
      {heavy
        ? <><span className="text-warn">May drop frames on the screens: {info.reasons.join('; ')}.</span>
          <button className="self-start rounded-lg border border-preview px-2.5 py-1 font-semibold text-preview disabled:opacity-50" disabled={busy || working} data-smooth-make
            title="Makes a 1080p H.264 MP4 of this video in its place, which the graphics card plays easily; everything that uses it keeps working. The file on your computer is not changed."
            onClick={async () => {
              setWorking(true)
              try {
                const r = await window.api.media.smooth(asset.id)
                await reload()
                useOperator.getState().showInfo(r.changed ? `“${r.asset.name}” now plays smoothly (1080p H.264)` : `“${r.asset.name}” already plays easily`)
              } catch (e) { useOperator.getState().setNotice((e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')) } finally { setWorking(false) }
            }}>{working ? 'Making it smooth…' : 'Make it play smoothly (1080p H.264)'}</button></>
        : <span className="text-ok">Plays easily on the screens (H.264, 1920 × 1080 or smaller).</span>}
    </div>
  )
}
