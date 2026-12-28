import { TooLongMark, TooLongNote } from './TextFit'
import { ChordChartDialog } from './ChordChartDialog'
import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'
import { AlignCenter, AlignLeft, AlignRight, AlignVerticalJustifyCenter, AlignVerticalJustifyEnd, AlignVerticalJustifyStart, ChevronLeft, ChevronRight, Copy, CopyCheck, GripVertical, Image as ImageIcon, Layers, Music, Music2, Plus, Printer, Redo2, Trash2, Undo2, Wand2 } from 'lucide-react'
import { stripChords } from '@shared/chords'
import { resolveFormat } from '@shared/format'
import { resolveMedia } from '@shared/media'
import { SECTION_KINDS } from '@shared/lyrics'
import { colorVar, isSlideColor, sectionColor, type SlideColor } from '@shared/slideColors'
import { flatten, placeAt, stepSlide } from '@shared/songOps'
import { TEXT_MOTION_CSS, type MotionFx, type TextMotion } from '@shared/textMotion'
import type { TextFormat } from '@shared/types'
import { Backdrop, SlideText, Stage, type MotionPlay } from '../components/OutputView'
import { EditorShell, ed } from './EditorShell'
import { FormatControls } from './FormatControls'
import { MotionPanel } from './MotionPanel'
import { SlideBackgroundControl } from './SlideBackground'
import { ColorSwatches } from './SlideEditor'
import { SongTags } from './SongTags'
import { LyricsEditor, SongDetailsPanel } from './SongEditor'
import { confirmAsk } from './confirm'
import { useOperator } from './store'
import { useThemes } from './themeStore'

type Tab = 'style' | 'motion' | 'notes' | 'song'

/**
 * The song editor: one slide at a time, large, with everything about it around it. Style, Motion (IN and OUT effects) and Notes on
 * the left; the slide with its section, words and background in the middle; every slide of the song on the right. Each change is
 * saved as it is made, Undo takes it back, and "Applies to" chooses between this slide and the whole song.
 */
export function SongStudio() {
  const { song, editSong, editSlideText, applySlideBackground, patchAllSongSlides, addSongSlide, dupSlide, delSlide, dupSongSlides, delSongSlides, undoSong, redoSong, canUndo, canRedo, settings, setDialog, applyThemeToSong, selectedId, select } = useOperator()
  const [chart, setChart] = useState(false)
  // Round 208: dragging a slide in the list on the right. `at`: the row it would go before, `to` its section.
  const [drag, setDrag] = useState<{ ids: readonly string[]; at: number; to: string } | null>(null)
  // Round 209: several slides picked with Ctrl+Click or Shift+Click; the grip of one of them moves them all.
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set())
  // Round 221: every press picks, as with Ctrl held down (for a touch screen).
  const [many, setMany] = useState(false)
  const anchor = useRef<string | null>(null)
  const [moved, setMoved] = useState('')
  const list = useRef<HTMLUListElement>(null)
  const themes = useThemes((s) => s.themes)
  useEffect(() => { void useThemes.getState().load() }, [])
  const flat = useMemo(() => (song ? flatten(song.sections) : []), [song])
  const [current, setCurrent] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('style')
  const [view, setView] = useState<'slide' | 'lyrics'>('slide')
  const [scope, setScope] = useState<'slide' | 'song'>('slide')
  const [preview, setPreview] = useState<MotionPlay | undefined>(undefined)
  const [bgOpen, setBgOpen] = useState(false)
  const [colorFor, setColorFor] = useState<string | null>(null)
  const replay = useRef(0)
  useEffect(() => {
    if (!flat.length) { setCurrent(null); return }
    if (!current || !flat.some((f) => f.slide.id === current)) setCurrent(flat.find((f) => f.slide.id === selectedId)?.slide.id ?? flat[0].slide.id)
  }, [flat, current, selectedId])
  // Slides that are gone (deleted, undone, another song) are not picked any more.
  useEffect(() => { setPicked((p) => ([...p].every((id) => flat.some((f) => f.slide.id === id)) ? p : new Set([...p].filter((id) => flat.some((f) => f.slide.id === id))))) }, [flat])
  if (!song) {
    return <EditorShell title="Song editor" icon={<Music size={17} />} onClose={() => setDialog(null)}><p className="m-auto text-sm text-muted">Open a song first.</p></EditorShell>
  }
  const idx = Math.max(0, flat.findIndex((f) => f.slide.id === current))
  const cur = flat[idx]
  const slide = cur?.slide
  const sec = cur ? song.sections.find((s) => s.id === cur.sectionId) : undefined
  const go = (i: number) => { const f = flat[Math.max(0, Math.min(flat.length - 1, i))]; if (f) { setCurrent(f.slide.id); select(f.slide.id) } }
  const label = (i: number) => { const f = flat[i]; const s = song.sections.find((x) => x.id === f.sectionId); return s && s.slides.length > 1 ? `${f.sectionLabel} (${f.indexInSection + 1})` : f.sectionLabel }
  const colorOf = (i: number): SlideColor | null => { const f = flat[i]; const s = song.sections.find((x) => x.id === f.sectionId); return isSlideColor(f.slide.color) ? f.slide.color : sectionColor(s?.kind ?? '', s?.label) }
  const { placeSongSlides } = useOperator.getState()
  /** All picked slides, in the song's order. */
  const order = (): string[] => flat.filter((f) => picked.has(f.slide.id)).map((f) => f.slide.id)
  /** The slides a grip moves: all picked ones when it is the grip of one of them, else its own; in the song's order. */
  const group = (id: string): string[] => (picked.has(id) ? order() : [id])
  const pick = (e: MouseEvent, i: number): void => {
    const id = flat[i].slide.id
    if (e.shiftKey) {
      const a = Math.max(0, flat.findIndex((f) => f.slide.id === (anchor.current ?? current)))
      setPicked(new Set(flat.slice(Math.min(a, i), Math.max(a, i) + 1).map((f) => f.slide.id)))
      return
    }
    anchor.current = id
    if (!e.ctrlKey && !e.metaKey && !many) { setPicked(new Set()); go(i); return }
    // As on the song's page: the first Ctrl+Click keeps the slide that is open, so two are picked.
    const next = new Set(picked.size || !current || many ? picked : [current])
    if (next.has(id) && (many || !(picked.size === 0 && id === current))) next.delete(id); else next.add(id)
    setPicked(next)
  }
  /** Follows the finger or the mouse from the grip: the slide is only moved when it is let go. Near the list's ends the list scrolls. */
  const startDrag = (e: PointerEvent<HTMLButtonElement>, id: string): void => {
    const ul = list.current
    if (!ul || e.button !== 0) return
    e.preventDefault(); e.currentTarget.focus()
    const from = flat.findIndex((f) => f.slide.id === id), y0 = e.clientY, ids = group(id)
    let y = y0, at = from, after = false, going = false, raf = 0
    const look = (): void => {
      const items = [...ul.children] as HTMLElement[]
      // Between the middles of two rows; the nearer one of them says which section it goes to (placeAt).
      const k = items.findIndex((li) => { const r = li.getBoundingClientRect(); return y < r.top + r.height / 2 })
      at = k < 0 ? items.length : k
      after = at > 0 && y < items[at - 1].getBoundingClientRect().bottom
      const secs = useOperator.getState().song?.sections ?? [], to = placeAt(secs, ids, at, after)
      setDrag({ ids, at: to ? at : -1, to: secs.find((s) => s.id === to?.sectionId)?.label ?? '' })
    }
    const tick = (): void => {
      const r = ul.getBoundingClientRect(), edge = 44
      const by = y < r.top + edge ? -Math.min(14, (r.top + edge - y) / 4) : y > r.bottom - edge ? Math.min(14, (y - r.bottom + edge) / 4) : 0
      if (by) { const was = ul.scrollTop; ul.scrollTop += by; if (ul.scrollTop !== was) look() }
      raf = requestAnimationFrame(tick)
    }
    const move = (ev: globalThis.PointerEvent): void => {
      if (ev.pointerId !== e.pointerId) return
      y = ev.clientY
      if (!going) { if (Math.abs(y - y0) < 4) return; going = true; raf = requestAnimationFrame(tick) }
      look()
    }
    const end = (keep: boolean): void => {
      cancelAnimationFrame(raf)
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', cancel); window.removeEventListener('keydown', key, true)
      setDrag(null)
      if (!keep || !going) return
      const to = placeAt(useOperator.getState().song?.sections ?? [], ids, at, after)
      if (to) { placeSongSlides(ids, to.sectionId, to.beforeId); setCurrent(id); select(id) }
    }
    const up = (ev: globalThis.PointerEvent): void => { if (ev.pointerId === e.pointerId) end(true) }
    const cancel = (ev: globalThis.PointerEvent): void => { if (ev.pointerId === e.pointerId) end(false) }
    const key = (ev: globalThis.KeyboardEvent): void => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); end(false) } }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', cancel); window.addEventListener('keydown', key, true)
  }
  const gripKey = (e: KeyboardEvent<HTMLButtonElement>, id: string): void => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
    e.preventDefault(); e.stopPropagation()
    const ids = group(id)
    const to = stepSlide(song.sections, ids, e.key === 'ArrowUp' ? -1 : 1)
    if (!to) return
    placeSongSlides(ids, to.sectionId, to.beforeId); setCurrent(id); select(id)
    const now = flatten(useOperator.getState().song?.sections ?? []), n = now.findIndex((f) => f.slide.id === id)
    setMoved(`${ids.length > 1 ? `${ids.length} slides moved. ` : ''}Slide ${n + 1} of ${now.length}, in ${now[n]?.sectionLabel ?? ''}`)
    requestAnimationFrame(() => list.current?.querySelector<HTMLElement>(`[data-grip="${id}"]`)?.focus())
  }
  const { outputWidth: w, outputHeight: h } = settings
  const format: TextFormat = resolveFormat(song.format, slide?.format)
  const media = slide ? resolveMedia(slide.media, song.backgroundMedia) : null
  const setFormat = (p: Partial<TextFormat>) => {
    if (!slide) return
    if (scope === 'song') editSong({ format: { ...song.format, ...p } })
    else editSlideText(slide.id, { format: { ...(slide.format ?? {}), ...p } })
  }
  const setMotion = (m: TextMotion | undefined) => {
    if (!slide) return
    if (scope === 'song') patchAllSongSlides({ motion: m })
    else editSlideText(slide.id, { motion: m })
  }
  const playPreview = (fx: MotionFx, phase: 'in' | 'out') => { replay.current += 1; setPreview({ fx, phase, key: replay.current }) }
  const words = slide ? stripChords(slide.body) : ''
  const small = 'flex items-center gap-1 rounded-md border border-line px-2 py-1.5 text-ink hover:border-muted'
  const tool = 'grid h-9 w-9 place-items-center rounded-lg border border-line bg-raised text-ink hover:border-muted disabled:opacity-40'
  const aligns = [['left', AlignLeft], ['center', AlignCenter], ['right', AlignRight]] as const
  const valigns = [['top', AlignVerticalJustifyStart], ['middle', AlignVerticalJustifyCenter], ['bottom', AlignVerticalJustifyEnd]] as const
  return (
    <EditorShell title={song.title || 'Song editor'} icon={<Music size={17} />} onClose={() => setDialog(null)} onEscape={() => { if (!picked.size && !many) return false; setPicked(new Set()); setMany(false); return true }}
      footer={<><span className="text-xs text-muted">{flat.length} slide{flat.length === 1 ? '' : 's'} · {song.sections.length} section{song.sections.length === 1 ? '' : 's'}</span><button className={`${ed.primary} ml-auto`} onClick={() => setDialog(null)}>Done</button></>}>
      <style>{TEXT_MOTION_CSS}</style>
      <div className="flex min-h-0 w-full flex-col">
        {/* Song details and tags */}
        <div className="flex flex-wrap items-center gap-2 border-b border-line bg-panel px-4 py-2.5">
          <input aria-label="Title" value={song.title} maxLength={200} onChange={(e) => editSong({ title: e.target.value })} className={`${ed.field} min-w-[220px] flex-1 text-[16px] font-semibold`} />
          <input aria-label="Author" placeholder="Author" value={song.author} maxLength={200} onChange={(e) => editSong({ author: e.target.value })} className={`${ed.field} w-56`} />
          <input aria-label="CCLI song number" placeholder="CCLI #" value={song.ccliNumber} maxLength={40} onChange={(e) => editSong({ ccliNumber: e.target.value })} className={`${ed.field} w-32`} />
          <button className={`${ed.btn} border-preview/60 text-preview`} onClick={() => setDialog('chordEditor')}><Music2 size={14} /> Chords</button>
          <button className={ed.btn} title="Print a chord chart or lyric sheet" onClick={() => setChart(true)}><Printer size={14} /> Print</button>
          {chart && <ChordChartDialog kind="song" onClose={() => setChart(false)} />}
        </div>
        <div className="border-b border-line bg-panel px-4 py-2"><SongTags value={song.tags} onChange={(tags) => editSong({ tags })} /></div>
        <div className="flex min-h-0 flex-1">
          {/* Left: Style, Motion, Notes */}
          <aside aria-label="Slide settings" className="flex w-[clamp(272px,22%,320px)] shrink-0 flex-col border-r border-line bg-panel">
            <div role="tablist" className="m-3 grid grid-cols-4 gap-1 rounded-xl border border-line bg-base p-1">
              {(['style', 'motion', 'notes', 'song'] as const).map((t) => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`rounded-lg py-1.5 text-sm font-semibold capitalize ${tab === t ? 'bg-ink text-base' : 'text-muted hover:text-ink'}`}>{t}</button>)}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
              {tab === 'song' ? <SongDetailsPanel /> : !slide ? <p className="text-xs text-muted">Add a slide on the right.</p> : tab === 'style' ? (
                <div className="flex flex-col gap-3">
                  <div className="flex justify-between">
                    <span className="flex gap-1" role="group" aria-label="Alignment">{aligns.map(([a, I]) => <button key={a} aria-pressed={format.align === a} aria-label={`Align ${a}`} onClick={() => setFormat({ align: a })} className={`grid h-8 w-8 place-items-center rounded-lg ${format.align === a ? 'bg-preview text-onaccent' : 'text-muted hover:bg-raised'}`}><I size={15} /></button>)}</span>
                    <span className="flex gap-1" role="group" aria-label="Position">{valigns.map(([a, I]) => <button key={a} aria-pressed={format.vAlign === a} aria-label={`Text at the ${a}`} onClick={() => setFormat({ vAlign: a })} className={`grid h-8 w-8 place-items-center rounded-lg ${format.vAlign === a ? 'bg-preview text-onaccent' : 'text-muted hover:bg-raised'}`}><I size={15} /></button>)}</span>
                  </div>
                  <h3 className="text-sm font-semibold text-ink">Text styling</h3>
                  <FormatControls value={format} onChange={setFormat} />
                  {scope === 'slide' && slide.format && <button className={ed.btn} onClick={() => editSlideText(slide.id, { format: null })}>Use the song’s style on this slide</button>}
                </div>
              ) : tab === 'motion' ? (
                <MotionPanel value={slide.motion} onChange={setMotion} onPreview={playPreview} />
              ) : (
                <div className="flex flex-col gap-3 text-xs text-muted">
                  <label className="flex flex-col gap-1"><span className="text-sm font-semibold text-ink">Notes</span>Only the stage display shows them, never the audience.
                    <textarea value={slide.notes ?? ''} rows={6} maxLength={2000} onChange={(e) => editSlideText(slide.id, { notes: e.target.value })} className={`${ed.field} resize-y`} placeholder="Band: keys only on this line…" /></label>
                  <label className="flex flex-col gap-1"><span className="text-sm font-semibold text-ink">Second language</span>The same words in another language, shown smaller under the lyrics.
                    <textarea value={slide.alt ?? ''} rows={4} maxLength={5000} onChange={(e) => editSlideText(slide.id, { alt: e.target.value })} className={`${ed.field} resize-y`} /></label>
                </div>
              )}
            </div>
            {slide && tab !== 'notes' && tab !== 'song' && (
              <div className="flex flex-col gap-2 border-t border-line p-3">
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted">Apply to all slides</span>
                {tab === 'style' ? (
                  <div className="grid grid-cols-2 gap-2">
                    <button className={ed.btn} title="Give every slide this slide’s look (and make it the song’s)" onClick={() => { editSong({ format }); patchAllSongSlides({ format: null }) }}><Layers size={14} /> Style</button>
                    <button className={ed.btn} title="Every slide gets this alignment and position" onClick={() => editSong({ format: { ...song.format, align: format.align, vAlign: format.vAlign } })}><AlignCenter size={14} /> Alignment</button>
                  </div>
                ) : <button className={ed.btn} title="Every slide of the song gets these IN and OUT effects" onClick={() => patchAllSongSlides({ motion: slide.motion })}><Layers size={14} /> Animation</button>}
              </div>
            )}
          </aside>

          {/* Middle: the slide */}
          <main className="flex min-w-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
            <div className="flex flex-wrap items-center gap-2">
              <div role="tablist" aria-label="Edit" className="flex gap-1 rounded-xl border border-line bg-base p-1">
                {(['slide', 'lyrics'] as const).map((v) => <button key={v} role="tab" aria-selected={view === v} onClick={() => setView(v)} data-studio-view={v}
                  className={`rounded-lg px-3 py-1 text-sm font-semibold ${view === v ? 'bg-ink text-base' : 'text-muted hover:text-ink'}`}>{v === 'slide' ? 'Slide by slide' : 'Lyrics text'}</button>)}
              </div>
              {view === 'slide' && (
                <span className="ml-auto flex items-center gap-1.5">
                  <button className={tool} aria-label="Undo" disabled={!canUndo} onClick={undoSong}><Undo2 size={15} /></button>
                  <button className={tool} aria-label="Redo" disabled={!canRedo} onClick={redoSong}><Redo2 size={15} /></button>
                  <span className="mx-2 text-sm tabular-nums text-muted">{flat.length ? idx + 1 : 0} of {flat.length}</span>
                  <button className={tool} aria-label="Previous slide" disabled={idx <= 0} onClick={() => go(idx - 1)}><ChevronLeft size={16} /></button>
                  <button className={tool} aria-label="Next slide" disabled={idx >= flat.length - 1} onClick={() => go(idx + 1)}><ChevronRight size={16} /></button>
                </span>
              )}
            </div>
            {view === 'lyrics' ? <LyricsEditor key={song.id} onApplied={() => setView('slide')} /> : <>
            <div className="flex flex-wrap items-center gap-2">
              {slide && <button aria-label="Colour label" title="Colour label" onClick={() => setColorFor(colorFor ? null : slide.id)} className="h-5 w-5 rounded-sm" style={{ background: colorOf(idx) ? colorVar(colorOf(idx)!) : 'transparent', border: '1px solid rgb(var(--c-line))' }} />}
              <select aria-label="Slide" value={current ?? ''} onChange={(e) => go(flat.findIndex((f) => f.slide.id === e.target.value))} className={`${ed.field} w-56 min-w-0 shrink font-semibold max-xl:w-40`}>
                {flat.map((f, i) => <option key={f.slide.id} value={f.slide.id}>{label(i)}</option>)}
              </select>
              {sec && (
                <select aria-label="Section kind" value={sec.kind} onChange={(e) => useOperator.getState().patchSection(sec.id, { kind: e.target.value })} className={ed.field}>
                  {SECTION_KINDS.map((k) => <option key={k} value={k}>{k}</option>)}
                </select>
              )}
              {sec && <input aria-label="Section name" value={sec.label} maxLength={40} onChange={(e) => useOperator.getState().patchSection(sec.id, { label: e.target.value })} className={`${ed.field} w-36 max-xl:w-28`} />}
            </div>
            {colorFor && slide && colorFor === slide.id && (
              <div className="rounded-xl border border-line bg-panel p-3"><ColorSwatches value={isSlideColor(slide.color) ? slide.color : null} auto={sectionColor(sec?.kind ?? '', sec?.label)} onChange={(c) => { editSlideText(slide.id, { color: c ?? undefined }); setColorFor(null) }} /></div>
            )}
            <div className="fit-room"><div data-song-canvas style={{ '--fit': w / h } as CSSProperties} className="fit-box overflow-hidden rounded-xl border border-line" onMouseLeave={() => setPreview(undefined)}>
              <Stage w={w} h={h} className="fx-show">
                {slide && <Backdrop color={slide.background ?? song.background} media={media} w={w} h={h} motion />}
                {slide && <SlideText key={preview?.key ?? 0} text={words} format={format} w={w} h={h} motion={preview} still={false} />}
              </Stage>
            </div></div>
            <TooLongNote slide={slide ? { text: words, format, alt: slide.alt ? stripChords(slide.alt) : undefined } : null} tip="Make the text smaller under Style, or share the words over two slides."
              fix={slide && words.trim().includes('\n') ? { label: 'Make two slides', run: () => useOperator.getState().halveSlide(slide.id) } : undefined} />
            {slide && (
              <>
                <label className="flex flex-col gap-1 text-xs text-muted">Words on this slide (chords in square brackets, like [G]Amazing; the audience never sees them)
                  <textarea aria-label="Slide words" value={slide.body} rows={4} maxLength={5000} onChange={(e) => editSlideText(slide.id, { body: e.target.value })} className={`${ed.field} resize-y font-medium`} />
                </label>
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-panel px-3 py-2 text-xs text-muted">
                  <button className={ed.btn} aria-expanded={bgOpen} onClick={() => setBgOpen(!bgOpen)}><ImageIcon size={14} /> Background{slide.media && slide.media !== 'none' ? ': own' : slide.media === 'none' ? ': none' : ': song’s'}</button>
                  <span className="flex items-center gap-1.5">Applies to
                    <span role="radiogroup" aria-label="Applies to" className="flex rounded-lg border border-line bg-base p-0.5">
                      {(['slide', 'song'] as const).map((sc) => <button key={sc} role="radio" aria-checked={scope === sc} onClick={() => setScope(sc)} className={`rounded-md px-2.5 py-1 ${scope === sc ? 'bg-raised font-semibold text-ink' : 'hover:text-ink'}`}>{sc === 'slide' ? 'This slide' : 'All slides'}</button>)}
                    </span>
                  </span>
                  <span className="ml-auto flex items-center gap-1.5"><Wand2 size={14} aria-hidden /> Template
                    <select aria-label="Apply a theme" value="" className={ed.field} onChange={async (e) => {
                      const t = themes.find((x) => String(x.id) === e.target.value)
                      if (t && (await confirmAsk(`Apply the theme “${t.name}” to this song? Slides with their own look are reset to it.`))) applyThemeToSong(t.data)
                    }}>
                      <option value="">Choose a theme…</option>{themes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                    </select>
                  </span>
                </div>
                {bgOpen && (
                  <div className="rounded-xl border border-line bg-panel p-3">
                    <SlideBackgroundControl value={{ background: slide.background, media: slide.media }} inheritedColor={song.background} parentName="song"
                      onChange={(p) => editSlideText(slide.id, p as never)}
                      onApply={[
                        { label: 'Use for all slides in this section', run: () => applySlideBackground(slide.id, 'section') },
                        { label: 'Use for every slide in the song', run: () => applySlideBackground(slide.id, 'song') }
                      ]} />
                  </div>
                )}
              </>
            )}
            </>}
          </main>

          {/* Right: the slides */}
          <aside aria-label="Slides" className="flex w-[clamp(224px,20%,290px)] shrink-0 flex-col border-l border-line bg-panel">
            <div className="flex flex-wrap items-center gap-1.5 p-3">
              <span className="mr-auto text-[11px] font-bold uppercase tracking-wider text-muted">Slides</span>
              <button className={`${ed.primary} px-3 py-1.5`} title="A new slide after this one" onClick={() => { const id = addSongSlide(slide?.id ?? null); if (id) setCurrent(id) }}><Plus size={14} /> New</button>
              <select aria-label="Add a section" value="" className={`${ed.field} w-24 text-xs`} onChange={(e) => { if (e.target.value) { const id = addSongSlide(null, e.target.value); if (id) setCurrent(id) } }}>
                <option value="">+ Section</option>{SECTION_KINDS.map((k) => <option key={k} value={k}>{k}</option>)}
              </select>
              <button className={`${tool} hover:border-live hover:text-live`} aria-label="Delete this slide" disabled={!slide} onClick={async () => { if (slide && (await confirmAsk(`Delete this slide (${label(idx)})?`))) delSlide(slide.id) }}><Trash2 size={15} /></button>
            </div>
            {flat.length > 1 && (
              <div className="flex flex-col gap-1.5 px-3 pb-2 text-[11px] text-muted" data-studio-picked={picked.size > 1 ? '' : undefined}>
                <p>{picked.size > 1 ? <><b className="text-ink">{picked.size} slides</b> picked. Drag one <GripVertical size={11} aria-hidden className="inline align-[-1px]" /> to move them.</>
                  : many ? 'Press every slide that you want.' : <>Drag <GripVertical size={11} aria-hidden className="inline align-[-1px]" /> to move a slide, also into another section. Ctrl+Click picks several.</>}</p>
                <div className="flex flex-wrap gap-1.5">
                  <button className={`${small} ${many ? 'border-preview text-preview' : ''}`} aria-pressed={many} data-pick-several title="Every press picks a slide, so no keyboard is needed (or hold Ctrl and click)" onClick={() => { setMany(!many); if (many) setPicked(new Set()) }}><CopyCheck size={12} aria-hidden /> Pick several</button>
                  {picked.size > 1 && <>
                    <button className={small} data-studio-dup title="The picked slides once more, after the last one picked in each section" onClick={() => { const added = dupSongSlides(order()); setPicked(new Set(added)); if (added[0]) { setCurrent(added[0]); select(added[0]) } setMoved(`${added.length} slides duplicated`) }}><Copy size={12} aria-hidden /> Duplicate</button>
                    <button className={small} data-studio-del title="Delete the picked slides" onClick={async () => { const ids = order(); if (await confirmAsk(`Delete the ${ids.length} picked slides? Undo (Ctrl+Z) brings them back.`)) { delSongSlides(ids); setPicked(new Set()); setMoved(`${ids.length} slides deleted`) } }}><Trash2 size={12} aria-hidden className="text-live" /> Delete</button>
                    <button className={small} onClick={() => setPicked(new Set())}>Clear</button>
                  </>}
                </div>
              </div>
            )}
            <p role="status" className="sr-only">{moved}</p>
            <ul ref={list} data-studio-slides className={`min-h-0 flex-1 overflow-y-auto px-2 pb-2 ${drag ? 'select-none' : ''}`}>
              {flat.map((f, i) => {
                const on = f.slide.id === current
                const c = colorOf(i)
                return (
                  <li key={f.slide.id} data-studio-slide={f.slide.id} className={`group relative mb-1 flex items-center gap-1.5 rounded-lg border py-2 pl-1 pr-2 ${on ? 'border-preview bg-preview/10' : picked.has(f.slide.id) ? 'border-preview/50 bg-preview/15' : 'border-transparent hover:bg-raised'} ${drag?.ids.includes(f.slide.id) ? 'opacity-40' : ''}`}>
                    {drag && drag.at === i && <DropLine to={drag.to} className="-top-[3px]" />}
                    {drag && drag.at === flat.length && i === flat.length - 1 && <DropLine to={drag.to} className="-bottom-[3px]" />}
                    <button data-grip={f.slide.id} aria-label={`Move ${label(i)}`} title="Drag to move this slide (or press the up and down arrow keys here)" onPointerDown={(e) => startDrag(e, f.slide.id)} onKeyDown={(e) => gripKey(e, f.slide.id)}
                      className="grid h-8 w-5 shrink-0 cursor-grab touch-none place-items-center rounded-md text-muted hover:text-ink active:cursor-grabbing"><GripVertical size={14} aria-hidden /></button>
                    <span aria-hidden className="h-3 w-3 shrink-0 rounded-xs" style={{ background: c ? colorVar(c) : 'rgb(var(--c-line))' }} />
                    <button className="min-w-0 flex-1 text-left" aria-pressed={picked.size > 0 ? picked.has(f.slide.id) : undefined} onClick={(e) => pick(e, i)}>
                      <span className="block truncate text-sm font-semibold text-ink">{label(i)}</span>
                      <span className="block truncate text-[11px] text-muted">{stripChords(f.slide.body).split('\n')[0] || '(empty)'}{f.slide.motion ? ' · ✦' : ''}</span>
                    </button>
                    <TooLongMark small slide={{ text: stripChords(f.slide.body), format: resolveFormat(song.format, f.slide.format), alt: f.slide.alt ? stripChords(f.slide.alt) : undefined }} />
                    <button className="grid h-7 w-7 place-items-center rounded-md text-muted hover:bg-base hover:text-ink" aria-label={`Duplicate ${label(i)}`} title="Duplicate" onClick={() => dupSlide(f.slide.id)}><Copy size={13} /></button>
                    <button className="grid h-7 w-7 place-items-center rounded-full text-ok hover:bg-ok/15" aria-label={`New slide after ${label(i)}`} title="New slide after this one" onClick={() => { const id = addSongSlide(f.slide.id); if (id) setCurrent(id) }}><Plus size={14} /></button>
                  </li>
                )
              })}
            </ul>
          </aside>
        </div>
      </div>
    </EditorShell>
  )
}

/** Where the dragged slide would go, with the name of the section it would be in. */
function DropLine({ to, className }: { to: string; className: string }) {
  return (
    <span aria-hidden data-drop-line={to} className={`pointer-events-none absolute inset-x-0 z-10 h-[3px] rounded-full bg-preview ${className}`}>
      {to && <span className="absolute right-1 top-1/2 max-w-[70%] -translate-y-1/2 truncate rounded-full bg-preview px-2 text-[10px] font-bold leading-4 text-onaccent">{to}</span>}
    </span>
  )
}
