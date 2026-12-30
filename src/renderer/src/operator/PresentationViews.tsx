import { TooLongNote, useLongBoxes } from './TextFit'
import { canHalve, halvePresSlide } from '@shared/presSlides'
import { useT } from './useT'
import { MissingMediaBanner, usedAssetIds } from './MissingMedia'
import { useEffect, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { useServiceMode } from './serviceMode'
import { PptIcon } from '../components/PptIcon'
import { useUi } from './uiPrefs'
import { FoldButton } from './SidebarFold'
import { detailField, toolBtn, WorkHeader } from './WorkHeader'
import { HotkeyInput, takenKeys } from './ServiceTiming'
import { groupNames } from '@shared/organize'
import { AddContentBar } from './AddContentBar'
import { WorkPage } from './WorkPage'
import { askName } from './prompt'
import { GroupedList, type ListEntry } from './GroupedList'
import { nextPicks, SlideCollection, ViewSwitch, type CollectionSlide } from './SlideCollection'
import { normalizeWebUrl } from '@shared/web'
import { colorVar } from '@shared/slideColors'
import { ArrowDown, ArrowUp, CopyCheck, Globe, Presentation, Rows3, Ungroup, Copy, FileUp, Film, ImageIcon, LayoutTemplate, ListPlus, Plus, Redo2, RotateCcw, Trash2, Type, Undo2, Shapes } from 'lucide-react'
import { buildDurationMs, buildInOrder, clearAnimations, DEFAULT_ELEMENT_ANIMATION, describeFollow, ELEMENT_ANIMATIONS, TRANSITIONS, maxBuildStep, withoutFollow, type ElementAnimType } from '@shared/animation'
import { resolveFormat } from '@shared/format'
import { allObjects } from '@shared/slideEdit'
import { SLIDE_KINDS, type SlideKind } from '@shared/slideElements'
import type { PresCategory, PresentationFull, PresSlide, TransitionType } from '@shared/types'
import { BackgroundPicker } from './BackgroundPicker'
import { FormatControls } from './FormatControls'
import { useMedia } from './mediaStore'
import { Modal } from './Panels'
import { usePresentations } from './presentationStore'
import { SlideBackgroundControl } from './SlideBackground'
import { picksAll, SlideCanvas } from './SlideCanvas'
import { useThemes } from './themeStore'
import { liveSlideOf } from '@shared/slideElements'
import { useOperator } from './store'
import { SlideMusicControl } from './SlideMusicControl'
import { autoSlideColor } from '@shared/slideColors'
import { askBackground } from './bulkBackground'
import { useAddTarget } from './addTarget'
import { openEditor } from './SlideEditor'
import { confirmAsk } from './confirm'
import { BgColorInput } from './BgColorInput'

const field = 'rounded-sm border border-line bg-base px-2 py-1.5 text-sm text-ink'
const btn = 'flex items-center justify-center gap-1.5 rounded-sm border border-line bg-raised px-2.5 py-2 text-xs hover:border-muted disabled:opacity-45'
/** A presentation made with Add › Web content (it is named “Web: site” unless renamed). */
const isWebPres = (title: string): boolean => /^Web: /.test(title)

export const PRES_CATEGORIES: { id: PresCategory; label: string }[] = [
  { id: 'sermon', label: 'Sermon' }, { id: 'announcements', label: 'Announcements' }, { id: 'scripture', label: 'Scripture' },
  { id: 'welcome', label: 'Welcome' }, { id: 'worship', label: 'Worship' }, { id: 'lyrics', label: 'Lyrics' }, { id: 'events', label: 'Events' },
  { id: 'offering', label: 'Offering' }, { id: 'countdown', label: 'Countdown' }, { id: 'prayer', label: 'Prayer and closing' }, { id: 'powerpoint', label: 'PowerPoint' }, { id: 'other', label: 'Other' }
]
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

type PresSort = 'manual' | 'name' | 'recent' | 'slides'
/** The list in the order chosen; "Your order" keeps the order you dragged them into. Groups stay groups. */
function sortPresentations<T extends { title: string; updatedAt: string; slideCount: number }>(l: T[], by: PresSort): T[] {
  if (by === 'manual') return l
  const c = [...l]
  if (by === 'name') c.sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base', numeric: true }))
  if (by === 'recent') c.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  if (by === 'slides') c.sort((a, b) => b.slideCount - a.slideCount)
  return c
}

export function PresentationSidebar() {
  const tr = useT()
  const { list: allList, templates: allTemplates, category, query, setQuery, trash, setTrash, pres, open, renameById, duplicateById, removeById, setGroupOf, reorderList } = usePresentations()
  const setDialog = useOperator((s) => s.setDialog)
  const entry = (p: { id: number; title: string; slideCount: number; builtin: boolean; category: PresCategory; group: string }): ListEntry => ({ id: p.id, title: p.title, subtitle: `${p.category === 'powerpoint' ? 'PowerPoint · ' : ''}${p.slideCount} slide${p.slideCount === 1 ? '' : 's'}${p.builtin ? ' · built in' : ''}`, group: p.group, locked: p.builtin })
  const ppt = new Set(allList.concat(allTemplates).filter((p) => p.category === 'powerpoint').map((p) => p.id))
  const setCategory = usePresentations((s) => s.setCategory)
  const [sort, setSortState] = useState<PresSort>(() => { try { return (localStorage.getItem('shepherd.presSort') as PresSort) || 'manual' } catch { return 'manual' } })
  const setSort = (v: PresSort) => { setSortState(v); try { localStorage.setItem('shepherd.presSort', v) } catch { /* only a convenience */ } }
  const list = sortPresentations(allList.filter((p) => !category || p.category === category), sort).map(entry)
  const templates = sortPresentations(allTemplates.filter((p) => !category || p.category === category), sort).map(entry)
  const edit = !trash
  return (
    <section aria-label="Presentations" className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-col gap-2 p-2">
        <div className="flex items-center gap-1.5">
          <FoldButton />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search titles and slide text" aria-label="Search presentations" className={`${field} min-w-0 flex-1`} />
        </div>
        <div className="flex gap-2">
          <select aria-label="Show presentations of kind" value={category ?? ''} onChange={(e) => setCategory((e.target.value || null) as PresCategory | null)} className={`${field} min-w-0 flex-1 text-xs`}>
            <option value="">Every kind</option>{PRES_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
          <select aria-label="Sort presentations" value={sort} onChange={(e) => setSort(e.target.value as PresSort)} className={`${field} min-w-0 flex-1 text-xs`}>
            <option value="manual">Your order</option><option value="name">Name A–Z</option><option value="recent">Recently changed</option><option value="slides">Most slides</option>
          </select>
        </div>
        <div className="flex gap-2">
          <button data-part="new-presentation" onClick={() => setDialog('newPresentation')} className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-preview px-2 py-1.5 text-xs font-semibold text-onaccent"><Plus size={14} className="shrink-0" /> <span className="truncate">{tr('ui.new')}</span></button>
          <button data-help="import-slides" onClick={() => { useAddTarget.getState().set('presentation'); setDialog('importSlides') }} title="Bring in a PowerPoint or PDF file, or photos as a slideshow" className="flex items-center gap-1.5 rounded-lg border border-line px-2 py-1.5 text-xs text-ink hover:bg-raised"><FileUp size={14} aria-hidden /> Import…</button>
          <button onClick={() => setTrash(!trash)} aria-pressed={trash} className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-xs ${trash ? 'border-warn text-warn' : 'border-line text-muted hover:text-ink'}`}><Trash2 size={14} className="shrink-0" /> {tr('ui.deleted')}</button>
        </div>
      </div>
      <GroupedList label="Presentations" storageKey="presentations" heading={trash ? tr('ui.deleted') : category ? `${PRES_CATEGORIES.find((c) => c.id === category)?.label ?? ''} presentations` : tr('nav.presentations')}
        entries={list} activeId={pres?.id ?? null} onOpen={(id) => void open(id)} onRename={edit ? renameById : undefined} onDuplicate={edit ? duplicateById : undefined}
        onDelete={edit ? removeById : undefined} onGroup={edit ? setGroupOf : undefined} onReorder={edit && sort === 'manual' ? reorderList : undefined}
        onArrange={edit && sort === 'manual' ? (next, changed) => usePresentations.getState().arrangeList(next.order, changed) : undefined}
        icon={(e) => isWebPres(e.title) ? <Globe size={15} aria-hidden className="shrink-0" style={{ color: 'var(--ic-blue)' }} /> : ppt.has(e.id) ? <PptIcon size={15} className="shrink-0" style={{ color: 'var(--ic-orange)' }} /> : <Presentation size={15} aria-hidden className="shrink-0" style={{ color: colorVar(e.locked ? 'violet' : 'blue') }} />} color={() => 'blue'}
        empty={trash ? 'Nothing deleted.' : 'No presentations yet. Choose New.'} />
      {!trash && templates.length > 0 && (
        <div className="flex max-h-[38%] min-h-0 flex-col border-t border-line">
          <GroupedList collapsible label="Templates and designs" storageKey="presentation-templates" heading="Templates and designs" entries={templates} activeId={pres?.id ?? null}
            onOpen={(id) => void open(id)} onRename={renameById} onDuplicate={duplicateById} onDelete={removeById} onGroup={setGroupOf} onReorder={reorderList} empty="" />
        </div>
      )}
    </section>
  )
}

export function NewPresentationDialog() {
  const { templates, createNew } = usePresentations()
  const setDialog = useOperator((s) => s.setDialog)
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState<PresCategory>('sermon')
  const [templateId, setTemplateId] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  return (
    <Modal title="New presentation" width={500}>
      <div className="flex flex-col gap-3 text-xs text-muted">
        <label className="flex flex-col gap-1">Title<input data-part="presentation-title" autoFocus value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} className={field} /></label>
        <label className="flex flex-col gap-1">Kind
          <select value={category} onChange={(e) => setCategory(e.target.value as PresCategory)} className={field}>{PRES_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select>
        </label>
        <label className="flex flex-col gap-1">Start from
          <select value={templateId ?? ''} onChange={(e) => {
            const id = e.target.value ? Number(e.target.value) : null
            setTemplateId(id)
            const t = templates.find((x) => x.id === id)
            if (t) setCategory(t.category)
          }} className={field}>
            <option value="">One blank title slide</option>
            {templates.map((t) => <option key={t.id} value={t.id}>{t.title} ({t.slideCount} slides)</option>)}
          </select>
        </label>
        {error && <p role="alert" className="text-live">{error}</p>}
        <div className="flex justify-end gap-2">
          <button className={btn} onClick={() => setDialog(null)}>Cancel</button>
          <button data-part="presentation-create" className="rounded-sm bg-preview px-4 py-2 text-xs font-semibold text-onaccent" onClick={() => { if (!title.trim()) { setError('Enter a title.'); return } void createNew({ title: title.trim(), category, templateId }) }}>Create</button>
        </div>
      </div>
    </Modal>
  )
}

export function PresentationBody() {
  const hiddenParts = useUi().hidden
  const setDialog = useOperator((s) => s.setDialog)
  const P = usePresentations()
  const { pres } = P
  // Round 180: Ctrl+A picks everything on the slide that is open below (the browser marked the words of the whole page instead).
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const S = usePresentations.getState(), o = useOperator.getState()
      if (e.defaultPrevented || o.dialog || !picksAll(e) || document.querySelector('[role=dialog], [role=alertdialog], [role=menu]')) return
      e.preventDefault()
      const canvas = document.querySelector('[data-design-canvas]'), slide = S.pres?.slides.find((x) => x.id === o.selectedId)
      if (!canvas || !slide) return
      S.selectElements(allObjects(slide.elements))
      canvas.scrollIntoView({ block: 'nearest' })
      canvas.querySelector<HTMLElement>('[data-object]')?.focus({ preventScroll: true }) // so the arrows and Delete act on them
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const { selectedId, select, goLive, live, settings, playlist, addPresentationItem } = useOperator()
  const tr = useT()
  const [kind, setKind] = useState<SlideKind>('text')
  const reorderMode = usePresentations((s) => s.reorderMode)
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set())
  const [anchor, setAnchor] = useState<string | null>(null)
  const [many, setMany] = useState(false) // Round 222: every press picks, as with Ctrl held down (for a touch screen)
  const service = useServiceMode()
  const presId = pres?.id
  useEffect(() => { setPicked(new Set()); setAnchor(null); setMany(false) }, [presId, service])
  if (!pres) return <p className="text-sm text-muted">{tr('ui.pickPresentation')}</p>
  const { outputWidth: w, outputHeight: h } = settings
  const readOnly = pres.builtin || service // built-in templates, and everything in Service mode
  const slide = pres.slides.find((s) => s.id === selectedId) ?? null
  const idx = slide ? pres.slides.findIndex((s) => s.id === slide.id) : -1
  // A group action applies to the picked slides, or to the open slide when none are picked.
  const some = pres.slides.filter((s) => picked.has(s.id)).map((s) => s.id) // only slides that are still there (after Undo, say)
  const targets = some.length > 0 ? some : slide ? [slide.id] : []
  const cards: CollectionSlide[] = pres.slides.map((s, i) => ({
    ...liveSlideOf(pres, s), name: s.name, group: s.group ?? '', autoColor: autoSlideColor({ group: s.group, index: i }),
    hint: <>{s.media && s.media !== 'none' && <span title="Own image or video"><Film size={12} aria-hidden /></span>}{s.playback && <span title="Plays a video or audio file" className="text-preview">▶</span>}</>
  }))
  const noPicks = (e: ReactKeyboardEvent) => { if (e.key === 'Escape' && (some.length || many)) { e.stopPropagation(); setPicked(new Set()); setMany(false) } }
  const groupTargets = async () => {
    const name = await askName({ title: `Group ${targets.length} slide${targets.length === 1 ? '' : 's'}`, label: 'Group name', suggestions: groupNames(pres.slides, (x) => x.group ?? ''), confirm: 'Group' })
    if (name) P.groupSlides(targets, name)
  }
  return (
    <WorkPage label="Presentation" top={pres.id} head={<>
      {!P.trash && <MissingMediaBanner checkKey={`pr-${pres.id}`} where="presentation" ids={usedAssetIds(pres)} />}
      <WorkHeader title={pres.title} placeholder="Presentation title" readOnly={readOnly} onTitle={(v) => P.setMeta({ title: v })}
        badge={pres.isTemplate ? <span className="shrink-0 rounded-full border border-preview px-2 py-0.5 text-[10px] font-bold tracking-wider text-preview">TEMPLATE</span> : P.trash ? <span className="shrink-0 rounded-full border border-warn px-2 py-0.5 text-[10px] font-bold tracking-wider text-warn">DELETED</span> : undefined}
        details={<>
          <label className="flex items-center gap-1.5"><Shapes size={14} aria-hidden /><span className="sr-only">Kind</span>
            <select value={pres.category} disabled={readOnly} onChange={(e) => P.setMeta({ category: e.target.value as PresCategory })} className={detailField}>{PRES_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select>
          </label>
          <span className="tabular-nums">{pres.slides.length} slide{pres.slides.length === 1 ? '' : 's'}</span>
          {service ? <span className="flex items-center gap-1 font-semibold text-preview">Service mode: editing is locked</span> : readOnly && <span>Built in: duplicate it to make changes.</span>}
        </>}
        actions={<>
          <button className={`${toolBtn} w-8 justify-center px-0`} aria-label="Undo" disabled={readOnly || !P.canUndo} onClick={P.undo} title="Undo (Ctrl+Z when not typing)"><Undo2 size={15} aria-hidden /></button>
          <button className={`${toolBtn} w-8 justify-center px-0`} aria-label="Redo" disabled={readOnly || !P.canRedo} onClick={P.redo} title="Redo"><Redo2 size={15} aria-hidden /></button>
          {P.trash
            ? <>
              <button className={toolBtn} onClick={() => void P.restore()}><RotateCcw size={14} aria-hidden /> Restore</button>
              <button className={`${toolBtn} border-live/60 text-live hover:border-live`} data-purge onClick={async () => {
                if (await confirmAsk(`Delete “${pres.title}” permanently? Its slides are erased and cannot be restored. Media files in your library are not affected.`, { title: 'Delete permanently', ok: 'Delete permanently', danger: true })) void P.purge()
              }}><Trash2 size={14} aria-hidden /> Delete permanently</button>
            </>
            : <button className={`${toolBtn} border-preview/60 text-preview hover:border-preview`} disabled={!playlist || pres.isTemplate} title={pres.isTemplate ? 'Make a presentation from this template first' : playlist ? `Add to the service “${playlist.name}”` : 'Open a playlist first'} onClick={async () => { await P.saveNow(); void addPresentationItem(pres.id) }}><ListPlus size={14} aria-hidden /><span className="tool-label">Add to service</span></button>}
        </>}
        more={[
          { label: 'Duplicate', icon: <Copy size={14} aria-hidden />, run: () => void P.duplicate() },
          pres.isTemplate
            ? { label: 'New presentation from this', icon: <LayoutTemplate size={14} aria-hidden />, run: () => void P.duplicate({ asTemplate: false, title: `${pres.title} – ${today()}` }) }
            : { label: 'Save as template', icon: <LayoutTemplate size={14} aria-hidden />, run: () => void P.duplicate({ asTemplate: true, title: `${pres.title} (template)` }) },
          ...(!readOnly && !P.trash ? [{ label: 'Delete presentation', icon: <Trash2 size={14} aria-hidden />, danger: true, run: async () => { if (await confirmAsk(`Move “${pres.title}” to Deleted? You can restore it later.`)) void P.remove() } }] : [])
        ]} />
      {P.message && <p role="status" className="text-sm text-warn">{P.message}</p>}
      {hiddenParts.includes('addContent') ? <div className="flex justify-end"><ViewSwitch /></div> : <AddContentBar target="presentation" compact trailing={<ViewSwitch />} />}
      </>}>
      <div onKeyDown={noPicks}>
        {/* Stays while the cards scroll, and leaves with them: the slide editor below gets the room. */}
        <div className="sticky -top-1 z-10 -mt-1 mb-1 flex flex-wrap items-center gap-2 bg-base pb-1.5 pt-1" data-pres-picks>
          <h2 className="text-sm font-semibold">Slides <span className="font-normal text-muted">{some.length > 1 ? <>— <b className="text-ink">{some.length} slides</b> picked</> : many ? '— press every slide that you want' : service ? '— click to preview; double-click to go live' : '— click to edit; double-click to go live; Ctrl+click to pick several'}</span></h2>
          <span className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-2">
            {!readOnly && (
              <>
                <button className={`${btn} ${many ? 'border-preview text-preview' : ''}`} aria-pressed={many} data-pick-several title="Every press picks a slide, so no keyboard is needed (or hold Ctrl and click)" onClick={() => { setMany(!many); if (many) setPicked(new Set()) }}><CopyCheck size={14} aria-hidden /> Pick several</button>
                {some.length > 1 && <>
                  <button className={btn} data-pres-bulk-dup title="The picked slides once more, after the last one picked" onClick={() => { const added = P.duplicateSlides(some); if (!added.length) return; setPicked(new Set(added)); useOperator.getState().showInfo(`${added.length} slides duplicated. Undo (Ctrl+Z) takes them away.`) }}><Copy size={14} /> Duplicate</button>
                  <button className={btn} data-pres-bulk-del title="Delete the picked slides" onClick={async () => { if (await confirmAsk(`Delete the ${some.length} picked slides? Undo (Ctrl+Z) brings them back.`)) { P.deleteSlides(some); setPicked(new Set()) } }}><Trash2 size={14} className="text-live" /> Delete</button>
                </>}
                <button className={btn} disabled={targets.length === 0} title="Put the picked slides (or the open one) in a group" onClick={() => void groupTargets()}><Rows3 size={14} /> Group…</button>
                <button className={btn} disabled={targets.length === 0 || !targets.some((id) => pres.slides.find((x) => x.id === id)?.group)} title="Take the picked slides (or the open one) out of their group" onClick={() => P.groupSlides(targets, '')}><Ungroup size={14} /> Ungroup</button>
                <button className={btn} disabled={targets.length === 0} title="One background (picture, video or motion loop) for the picked slides (Ctrl+Click or Shift+Click to pick), or the open one" onClick={async () => {
                  const m = await askBackground({ title: `Background for ${targets.length} slide${targets.length === 1 ? '' : 's'}`, what: 'The picked slides show this background. Remove background puts them back on the presentation’s own background.' })
                  if (m === undefined) return
                  P.setSlidesMedia(targets, m)
                  useOperator.getState().showInfo(m ? `Background set on ${targets.length} slide${targets.length === 1 ? '' : 's'}` : 'Slides back on the presentation’s background')
                }}><ImageIcon size={14} /> Background…</button>
              </>
            )}
          </span>
        </div>
        <SlideCollection slides={cards} w={w} h={h} previewId={selectedId} liveId={live.current?.id ?? null} picked={picked}
          onPreview={(id, e) => { setPicked(nextPicks(new Set(some), pres.slides.map((x) => x.id), many && !e.shift ? null : anchor, id, { ...e, ctrl: e.ctrl || many })); if (!e.shift) setAnchor(id); select(id); P.selectElement(null) }}
          onGoLive={(id) => { select(id); goLive() }}
          onSendToPlaylist={(id, playlistId) => {
            // The picked slides when this is one of them, else just this slide; positions in the presentation, in its order.
            const ids = picked.has(id) && picked.size > 1 ? pres.slides.filter((x) => picked.has(x.id)).map((x) => x.id) : [id]
            const positions = ids.map((x) => pres.slides.findIndex((s) => s.id === x)).filter((n) => n >= 0)
            void P.saveNow().then(() => useOperator.getState().sendSlidesToPlaylist(playlistId, pres.id, positions))
          }}
          onMove={readOnly || !reorderMode ? undefined : (id, to, group) => { P.moveSlideTo(id, to); if ((pres.slides.find((x) => x.id === id)?.group ?? '') !== group) P.groupSlides([id], group) }}
          onArrange={readOnly || !reorderMode ? undefined : (next) => P.arrangeSlides(next.order, next.groups)}
          onEdit={readOnly ? undefined : (id) => openEditor({ presSlideId: id })}
          onColor={readOnly ? undefined : (id, c) => P.patchSlide(id, { color: c ?? undefined })}
          reorderNote={readOnly ? 'Built-in templates are read only. Duplicate it to reorder its slides.' : undefined}
          emptyText="This presentation has no slides yet. Use Add content above, or Add slide below." />
        {!readOnly && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <select aria-label="Kind of slide to add" value={kind} onChange={(e) => setKind(e.target.value as SlideKind)} className={field}>{SLIDE_KINDS.map((k) => <option key={k.kind} value={k.kind}>{k.label}</option>)}</select>
            <button className={`${btn} border-preview text-preview`} onClick={() => { P.addSlide(kind); if (kind === 'blank') setDialog('designSlide') }}><Plus size={14} /> Add slide</button>
            <button className={btn} onClick={() => { P.addSlide('blank'); setDialog('designSlide') }}><Plus size={14} /> Add &amp; design…</button>
            {slide && (
              <>
                <button className={btn} onClick={() => P.duplicateSlide(slide.id)}><Copy size={14} /> Duplicate slide</button>
                <button className={btn} disabled={idx <= 0} onClick={() => P.moveSlide(slide.id, -1)}><ArrowUp size={14} /> Earlier</button>
                <button className={btn} disabled={idx >= pres.slides.length - 1} onClick={() => P.moveSlide(slide.id, 1)}><ArrowDown size={14} /> Later</button>
                <button className={`${btn} hover:border-live`} onClick={async () => {
                  const filled = slide.elements.some((e) => e.text.trim() || e.assetId)
                  if (!filled || await confirmAsk(`Delete the slide “${slide.name}” and everything on it?`)) P.deleteSlide(slide.id)
                }}><Trash2 size={14} /> Delete slide</button>
              </>
            )}
          </div>
        )}
      </div>

      {slide && !service && (
        <div className="mt-3">
          <h2 className="mb-2 text-sm font-semibold">Edit slide <span className="font-normal text-muted">— drag a box to move it, drag any of its eight handles to resize, and edit its text in the panel on the right</span></h2>
          <SlideCanvas pres={pres} slide={slide} selectedIds={P.selectedIds} readOnly={readOnly} onSelect={P.selectElements} onEdit={(fn, key, pick) => P.editElements(slide.id, fn, key, pick)} />
          <div className="mt-2 empty:hidden"><PresTooLong pres={pres} slide={slide} readOnly={readOnly} /></div>
          {!readOnly && (
            <div className="mt-2 flex gap-2">
              <button className={btn} onClick={() => P.addElement(slide.id, 'text')}><Type size={14} /> Add text box</button>
              <button className={btn} onClick={() => P.addElement(slide.id, 'image')}><ImageIcon size={14} /> Add picture</button>
              <button className={btn} onClick={() => setDialog('designSlide')}>Open the slide designer…</button>
            </div>
          )}
        </div>
      )}
    </WorkPage>
  )
}

/** The address of a web page on a slide. It is only saved once it is a valid https address, so a half-typed one never breaks the slide. */
export function WebAddress({ value, onCommit }: { value: string; onCommit: (url: string) => void }) {
  const [draft, setDraft] = useState(value)
  const ok = normalizeWebUrl(draft) !== null
  return (
    <div className="flex flex-col gap-1.5">
      <label className="flex flex-col gap-1">Address (https)
        <input value={draft} aria-label="Web address" spellCheck={false} maxLength={500} className={field} onChange={(e) => setDraft(e.target.value)}
          onBlur={() => { const u = normalizeWebUrl(draft); if (u) { setDraft(u); if (u !== value) onCommit(u) } else setDraft(value) }} />
      </label>
      {!ok && <span className="text-live">Use a full https address, like https://example.com/page.</span>}
      <span>Shown live on the audience screen only. A few sites refuse to appear inside another page; those stay blank. Check it on the audience screen first.</span>
    </div>
  )
}

export function PresentationProperties() {
  const P = usePresentations()
  const { pres, selectedElementId } = P
  const selectedId = useOperator((s) => s.selectedId)
  const shortcuts = useOperator((s) => s.settings.shortcuts)
  const openPicker = useMedia((s) => s.openPicker)
  const library = useMedia((s) => s.library)
  const themes = useThemes((s) => s.themes)
  const [themeId, setThemeId] = useState('')
  const shell = 'border-l border-line bg-panel p-4 text-sm text-muted'
  const service = useServiceMode()
  if (service) return <aside className={shell}><p className="text-sm text-muted"><b className="text-ink">Service mode.</b> Editing is locked so nothing changes by accident during worship. Switch to Prepare at the top to edit.</p></aside>
  if (!pres) return <aside className={shell}>Open a presentation to edit its slides.</aside>
  const slide = pres.slides.find((s) => s.id === selectedId)
  const el = slide?.elements.find((e) => e.id === selectedElementId)
  const ro = pres.builtin
  const asset = el?.assetId ? library.find((a) => a.id === el.assetId) : undefined
  return (
    <aside className="flex flex-col gap-4 overflow-auto border-l border-line bg-panel p-4" aria-label="Properties">
      {ro && <p className="rounded-sm border border-line bg-base p-2 text-xs">Built-in template (read only). Choose Duplicate to edit a copy.</p>}
      <fieldset disabled={ro} className="flex flex-col gap-4">
        {slide && el && (
          <div className="flex flex-col gap-3 text-xs text-muted">
            <h2 className="text-sm font-semibold text-ink">{el.kind === 'image' ? 'Picture' : el.kind === 'web' ? 'Web page' : el.kind === 'shape' ? 'Shape' : el.kind === 'camera' ? 'Camera' : 'Text box'}</h2>
            {el.kind === 'shape' || el.kind === 'camera' ? (
              <button className={btn} onClick={() => useOperator.getState().setDialog('designSlide')}>Style it in the slide designer…</button>
            ) : el.kind === 'web' ? (
              <WebAddress key={el.id} value={el.text} onCommit={(u) => P.patchElement(slide.id, el.id, { text: u })} />
            ) : el.kind === 'text' ? (
              <>
                <textarea value={el.text} rows={5} maxLength={5000} aria-label="Text" onChange={(e) => P.patchElement(slide.id, el.id, { text: e.target.value })} className={`${field} resize-none`} />
                <p className="text-[11px] leading-snug text-muted">Tip: double-click the box on the slide to type there and make single words bold, italic, coloured or highlighted.</p>
                <FormatControls value={resolveFormat(pres.format, el.format)} onChange={(p) => P.patchElement(slide.id, el.id, { format: { ...(el.format ?? {}), ...p } })} />
                {el.format && <button className={btn} onClick={() => P.patchElement(slide.id, el.id, { format: null })}>Use the presentation’s text format</button>}
              </>
            ) : (
              <>
                <div className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-sm text-ink">{asset ? asset.name : el.assetId ? 'File removed from the library' : 'No picture chosen'}</span>
                  <button className={btn} onClick={() => openPicker({ title: 'Choose a picture', types: ['image'], onPick: (a) => P.patchElement(slide.id, el.id, { assetId: a.id }) })}>{el.assetId ? 'Change…' : 'Choose…'}</button>
                </div>
                <label className="flex items-center justify-between">Fit
                  <select value={el.fit} className={field} onChange={(e) => P.patchElement(slide.id, el.id, { fit: e.target.value as 'cover' | 'contain' })}>
                    <option value="contain">Show the whole picture</option><option value="cover">Fill the box (crop edges)</option>
                  </select>
                </label>
              </>
            )}
            <div className="grid grid-cols-4 gap-2">
              {(['x', 'y', 'w', 'h'] as const).map((k) => (
                <label key={k} className="flex flex-col gap-1">{k === 'x' ? 'Left' : k === 'y' ? 'Top' : k === 'w' ? 'Width' : 'Height'} %
                  <input type="number" min={0} max={100} step={0.5} value={el[k]} onChange={(e) => P.patchElement(slide.id, el.id, { [k]: Number(e.target.value) })} className={field} />
                </label>
              ))}
            </div>
            <fieldset className="flex flex-col gap-2 rounded-sm border border-line p-2">
              <legend className="px-1">Animation</legend>
              <select aria-label="Animation" value={el.animation?.type ?? 'none'} className={field}
                onChange={(e) => { const t = e.target.value as ElementAnimType; P.patchElement(slide.id, el.id, { animation: t === 'none' ? (el.animation?.then?.length ? { ...el.animation, type: 'none' } : null) : { ...(el.animation ?? DEFAULT_ELEMENT_ANIMATION), type: t } }) }}>
                {ELEMENT_ANIMATIONS.map((a) => <option key={a.type} value={a.type}>{a.label}</option>)}
              </select>
              {el.animation && el.animation.type !== 'none' && (
                <div className="grid grid-cols-2 gap-2">
                  <label className="col-span-2 flex flex-col gap-1">Starts
                    <select aria-label="Start" value={(el.animation.step ?? 0) === 0 ? 'auto' : 'click'} className={field}
                      onChange={(e) => P.patchElement(slide.id, el.id, { animation: { ...el.animation!, step: e.target.value === 'auto' ? 0 : Math.max(1, el.animation!.step ?? 1) } })}>
                      <option value="auto">By itself when the slide goes live</option>
                      <option value="click">On a click (Next)</option>
                    </select>
                  </label>
                  {(el.animation.step ?? 0) > 0 && (
                    <label className="col-span-2 flex flex-col gap-1">Click number
                      <input type="number" min={1} max={60} step={1} value={el.animation.step} className={field}
                        onChange={(e) => { const v = Math.round(Number(e.target.value)); if (Number.isFinite(v)) P.patchElement(slide.id, el.id, { animation: { ...el.animation!, step: Math.min(60, Math.max(1, v)) } }) }} />
                    </label>
                  )}
                  {(el.animation.step ?? 0) > 0 && (
                    <label className="col-span-2 flex items-center gap-2">
                      <input type="checkbox" checked={el.animation.exit === true} onChange={(e) => P.patchElement(slide.id, el.id, { animation: { ...el.animation!, exit: e.target.checked } })} />
                      Leaves instead of arriving
                    </label>
                  )}
                  <label className="flex flex-col gap-1">Wait (ms)
                    <input type="number" min={0} max={20000} step={100} value={el.animation.delayMs} className={field}
                      onChange={(e) => { const v = Math.round(Number(e.target.value)); if (Number.isFinite(v)) P.patchElement(slide.id, el.id, { animation: { ...el.animation!, delayMs: Math.min(20000, Math.max(0, v)) } }) }} />
                  </label>
                  <label className="flex flex-col gap-1">Takes (ms)
                    <input type="number" min={50} max={5000} step={50} value={el.animation.durationMs} className={field}
                      onChange={(e) => { const v = Math.round(Number(e.target.value)); if (Number.isFinite(v)) P.patchElement(slide.id, el.id, { animation: { ...el.animation!, durationMs: Math.min(5000, Math.max(50, v)) } }) }} />
                  </label>
                </div>
              )}
              {(el.animation?.then?.length ?? 0) > 0 && (
                // Round 80: the later effects an object brought from PowerPoint (spins, motion paths, colour changes, going out…).
                <div className="flex flex-col gap-1.5" data-effects-list>
                  <div className="flex items-center justify-between"><span className="font-semibold text-ink">Then</span>
                    <button className="text-xs text-muted underline hover:text-ink" onClick={() => P.patchElement(slide.id, el.id, { animation: el.animation!.type === 'none' ? null : { ...el.animation!, then: undefined } })}>Remove all</button>
                  </div>
                  <ol className="flex flex-col gap-1">
                    {el.animation!.then!.map((f, i) => (
                      <li key={i} className="flex items-center gap-2 rounded-sm border border-line px-2 py-1" data-effect={f.kind === 'emphasis' ? f.type : f.kind}>
                        <label className="flex shrink-0 items-center gap-1 text-xs" title="The click this effect plays on">Click
                          <input type="number" min={0} max={60} step={1} value={f.step} className={`${field} w-14`} aria-label={`Click number for ${describeFollow(f)}`}
                            onChange={(e) => { const v = Math.round(Number(e.target.value)); if (!Number.isFinite(v)) return; const then = el.animation!.then!.map((x, j) => (j === i ? { ...x, step: Math.min(60, Math.max(0, v)) } : x)); P.patchElement(slide.id, el.id, { animation: { ...el.animation!, then } }) }} />
                        </label>
                        <span className="min-w-0 flex-1 truncate text-ink" title={describeFollow(f)}>{describeFollow(f)}</span>
                        <button aria-label={`Remove ${describeFollow(f)}`} title="Remove this effect" className="shrink-0 rounded p-1 text-muted hover:bg-raised hover:text-live"
                          onClick={() => P.patchElement(slide.id, el.id, { animation: withoutFollow(el.animation!, i) })}><Trash2 size={13} aria-hidden /></button>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
              <p>Animations play on the audience screen and the stream, not in these previews. With click animations, Next plays one click before moving on.</p>
            </fieldset>
            <div className="grid grid-cols-3 gap-2">
              <button className={btn} onClick={() => P.moveElement(slide.id, el.id, 1)} title="Bring forward"><ArrowUp size={14} /> Forward</button>
              <button className={btn} onClick={() => P.moveElement(slide.id, el.id, -1)} title="Send backward"><ArrowDown size={14} /> Back</button>
              <button className={`${btn} hover:border-live`} onClick={() => P.deleteElement(slide.id, el.id)}><Trash2 size={14} /> Delete</button>
            </div>
          </div>
        )}
        {slide && !el && (
          <div className="flex flex-col gap-4 text-xs text-muted">
            <label className="flex flex-col gap-1">Slide name<input value={slide.name} maxLength={80} onChange={(e) => P.patchSlide(slide.id, { name: e.target.value })} className={field} /></label>
            {slide.elements.length > 1 && (
              <fieldset className="flex flex-col gap-2 rounded-sm border border-line p-2">
                <legend className="px-1">Build in order</legend>
                <p>Make the boxes appear one after another, top to bottom.</p>
                <div className="grid grid-cols-2 gap-2">
                  <button className={btn} onClick={() => P.setSlideElements(slide.id, buildInOrder(slide.elements, 'slide-up', 400))}>Slide up, 0.4 s apart</button>
                  <button className={btn} onClick={() => P.setSlideElements(slide.id, buildInOrder(slide.elements, 'fade', 800))}>Fade in, 0.8 s apart</button>
                </div>
                {buildDurationMs(slide.elements) > 0 && (
                  <button className={btn} onClick={() => P.setSlideElements(slide.id, clearAnimations(slide.elements))}>Remove all animations ({(buildDurationMs(slide.elements) / 1000).toFixed(1)} s)</button>
                )}
              </fieldset>
            )}
            <SlideBackgroundControl value={{ background: slide.background, media: slide.media }} inheritedColor={pres.background} parentName="presentation"
              onChange={(p) => P.patchSlide(slide.id, p)}
              onApply={[{ label: 'Use this background on every slide', run: async () => { if (await confirmAsk('Give every slide in this presentation this slide’s background?')) P.applyBackgroundToAll(slide.id) } }]} />
            <div className="flex flex-col gap-2 border-t border-line pt-4">
              <h3 className="text-sm font-semibold text-ink">Video or audio slide</h3>
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate">{slide.playback ? `Plays “${slide.playback.title}”` : 'This slide does not play a file'}</span>
                <button className={btn} onClick={() => openPicker({ title: 'Choose a video or audio file', types: ['video', 'audio'], onPick: (a) => P.patchSlide(slide.id, { playback: { id: a.id, kind: a.type === 'video' ? 'video' : 'audio', title: a.name } }) })}>{slide.playback ? 'Change…' : 'Choose…'}</button>
                {slide.playback && <button className={btn} onClick={() => P.patchSlide(slide.id, { playback: null })}>Clear</button>}
              </div>
              {slide.playback && <p>Going live on this slide starts the file; the picture on screen does not change. Use the playback bar to pause, seek or stop.</p>}
            </div>
            {maxBuildStep(slide.elements) > 0 && <p className="rounded-sm border border-line p-2">This slide has {maxBuildStep(slide.elements)} click{maxBuildStep(slide.elements) === 1 ? '' : 's'}: Next plays them one by one before moving to the next slide.</p>}
            <div className="flex flex-col gap-1 border-t border-line pt-4">
              <span>How this slide arrives</span>
              <div className="grid grid-cols-2 gap-2">
                <select aria-label="Slide transition" value={slide.transition?.type ?? ''} className={field}
                  onChange={(e) => P.patchSlide(slide.id, { transition: e.target.value === '' ? null : { type: e.target.value as TransitionType, durationMs: slide.transition?.durationMs ?? 700 } })}>
                  <option value="">Default transition</option>
                  {TRANSITIONS.map((t) => <option key={t.type} value={t.type}>{t.label}</option>)}
                </select>
                <input type="number" aria-label="Transition length (ms)" min={0} max={3000} step={100} disabled={!slide.transition} value={slide.transition?.durationMs ?? ''} className={field}
                  onChange={(e) => { const v = Math.round(Number(e.target.value)); if (slide.transition && Number.isFinite(v)) P.patchSlide(slide.id, { transition: { ...slide.transition, durationMs: Math.min(3000, Math.max(0, v)) } }) }} />
              </div>
              {pres.slides.some((s) => s.transition) && (
                <button className={`${btn} mt-1`} title="Every slide changes with the app’s transition (bottom of the screen), as quick as you press Next"
                  onClick={() => { const n = pres.slides.filter((s) => s.transition).length; P.clearTransitions(); useOperator.getState().showInfo(`${n} slide${n === 1 ? '' : 's'} now use the default transition`) }}>
                  Use the default transition on every slide ({pres.slides.filter((s) => s.transition).length} have their own)
                </button>
              )}
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-line pt-4">
              <span>Hotkey <span className="block text-[11px]">Press it to put this slide on screen.</span></span>
              <HotkeyInput value={slide.hotkey ?? null} taken={takenKeys(shortcuts)} label="Hotkey for this slide"
                onChange={(k) => { for (const o of pres.slides) if (o.id !== slide.id && k && o.hotkey === k) P.patchSlide(o.id, { hotkey: undefined }); P.patchSlide(slide.id, { hotkey: k ?? undefined }) }} />
            </div>
            <div className="border-t border-line pt-4">
              <SlideMusicControl music={slide.music} field={field} btn={btn} onChange={(m) => P.patchSlide(slide.id, { music: m })} />
            </div>
            <label className="flex flex-col gap-1 border-t border-line pt-4">Go to the next slide by itself after (seconds)
              <input type="number" min={1} max={3600} step={1} value={slide.advanceSec ?? ''} placeholder="Off" className={field}
                onChange={(e) => { const n = Math.round(Number(e.target.value)); P.patchSlide(slide.id, { advanceSec: e.target.value === '' || !(n >= 1) ? null : Math.min(3600, n) }) }} />
              <span>Leave empty to move on only when you press Next. Black screen or Freeze holds the timer.</span>
            </label>
            <label className="flex flex-col gap-1 border-t border-line pt-4">Notes (never on the audience screen; shown on the stage display only if its layout has a Notes box)
              <textarea value={slide.notes} rows={3} maxLength={2000} onChange={(e) => P.patchSlide(slide.id, { notes: e.target.value })} className={`${field} resize-none`} />
            </label>
          </div>
        )}
        <details className="border-t border-line pt-4 text-xs text-muted">
          <summary className="cursor-pointer text-sm font-semibold text-ink">Look of the whole presentation</summary>
          <div className="mt-3 flex flex-col gap-3">
            <label className="flex flex-col gap-1">Apply a theme
              <select value={themeId} onChange={(e) => setThemeId(e.target.value)} className={field}><option value="">Choose a theme…</option>{themes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
            </label>
            <button className={btn} disabled={!themeId} onClick={async () => {
              const t = themes.find((x) => String(x.id) === themeId)
              if (t && await confirmAsk('Applying a theme resets every slide’s own background and every box’s own text format. Continue?')) P.applyThemeData(t.data)
            }}>Apply theme</button>
            <label className="flex items-center justify-between">Background color
              <BgColorInput value={pres.background} onChange={(v) => P.setMeta({ background: v })} />
            </label>
            <BackgroundPicker value={pres.backgroundMedia} onChange={(m) => P.setMeta({ backgroundMedia: m })} />
            <FormatControls value={pres.format} onChange={(p) => P.setMeta({ format: { ...pres.format, ...p } })} />
          </div>
        </details>
      </fieldset>
    </aside>
  )
}

/** Round 222: "Text too long" under the slide, with a button that shares the words over two slides where that can be done. */
function PresTooLong({ pres, slide, readOnly }: { pres: PresentationFull; slide: PresSlide; readOnly: boolean }) {
  const words = liveSlideOf(pres, slide), long = useLongBoxes(words)
  const can = !readOnly && long.length > 0 && halvePresSlide(pres.slides, slide.id, long, () => 'x') !== null
  return <TooLongNote slide={words} tip={canHalve(slide) ? 'Make the text smaller or its box wider, or share the words over two slides.' : 'Make the text smaller or its box wider.'}
    fix={can ? { label: 'Make two slides', run: () => { if (usePresentations.getState().halveSlide(slide.id, long)) useOperator.getState().showInfo('Two slides now. Undo (Ctrl+Z) puts them back together.') } } : undefined} />
}
