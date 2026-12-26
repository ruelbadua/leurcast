import { ArrangementBar } from './ArrangementBar'
import { openSettingsAt } from './SettingsDialog'
import { useServiceMode } from './serviceMode'
import { ChordChartDialog } from './ChordChartDialog'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, Check, Copy, ImageIcon, Film, GitMerge, ListPlus, Music2, Printer, RotateCcw, Scissors, Trash2, Maximize2, Pencil } from 'lucide-react'
import { LINES_PER_SLIDE, currentLinesPerSlide, parseLyrics, SECTION_KINDS, songToText } from '@shared/lyrics'
import { resolveFormat } from '@shared/format'
import { hasAnyChords, stripChords } from '@shared/chords'
import { resolveMedia } from '@shared/media'
import { flatten } from '@shared/songOps'
import type { DuplicateMatch } from '@shared/types'
import { creditLine, songCredit } from '@shared/ccli'
import { SlideFrame, Stage } from '../components/OutputView'
import { BackgroundPicker } from './BackgroundPicker'
import { SlideBackgroundControl } from './SlideBackground'
import { FormatControls } from './FormatControls'
import { useThemes } from './themeStore'
import { Modal } from './Panels'
import { hasHeadings, hostOf, markSections } from '@shared/lyricsSearch'
import { confirmAsk } from './confirm'
import { useLyrics } from './lyricsStore'
import { useOperator } from './store'
import { BgColorInput } from './BgColorInput'
import { askBackground } from './bulkBackground'
import { nextPicks } from './SlideCollection'

const field = 'rounded-sm border border-line bg-base px-2 py-1.5 text-sm text-ink'
const btn = 'flex items-center justify-center gap-1.5 rounded-sm border border-line bg-raised px-2 py-2 text-xs hover:border-muted'

export function SongBody() {
  const { song, trash: inTrash, duplicateSong, deleteSong, restoreSong, purgeSongById, playlist, addSongItem, setDialog } = useOperator()
  const service = useServiceMode()
  const trash = inTrash
  const [chart, setChart] = useState(false)
  if (!song) {
    return <p className="text-sm text-muted">Select a song from the list, or choose New song to paste lyrics.</p>
  }
  return (
    <section aria-label="Song editor" className="flex min-h-0 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-[200px] flex-1">
          <h2 className="truncate text-lg font-semibold text-ink" title={song.title}>{song.title || 'Untitled song'}</h2>
          <p className="truncate text-xs text-muted">{[song.author, song.key ? `Key ${song.key}` : '', song.ccliNumber ? `CCLI ${song.ccliNumber}` : ''].filter(Boolean).join(' · ') || 'No author yet'}</p>
        </div>
        {trash ? (
          <>
            <button className={btn} onClick={() => void restoreSong()}><RotateCcw size={14} /> Restore song</button>
            <button className={`${btn} border-live/60 text-live hover:border-live`} data-purge onClick={async () => {
              if (await confirmAsk(`Delete “${song.title}” permanently? Its words, sections and settings are erased and cannot be restored. Your CCLI usage history is kept.`, { title: 'Delete permanently', ok: 'Delete permanently', danger: true })) void purgeSongById(song.id)
            }}><Trash2 size={14} /> Delete permanently</button>
          </>
        ) : (
          <>
            {playlist && (
              <button className={`${btn} border-preview text-preview`} onClick={() => void addSongItem(song.id)} title={`Add this song to “${playlist.name}”`}>
                <ListPlus size={14} /> Add to service
              </button>
            )}
            {!service && <button className="flex items-center gap-1.5 rounded-lg bg-preview px-3.5 py-2 text-sm font-semibold text-onaccent hover:brightness-110" data-edit-song onClick={() => setDialog('songStudio')} title="The song editor: the words, sections, style, motion, notes, the song’s details and the lyrics text, all in one place"><Maximize2 size={14} /> Edit song</button>}
            <button className={btn} onClick={() => setChart(true)} title="Print a chord chart or lyric sheet"><Printer size={14} /> Print</button>
            {chart && <ChordChartDialog kind="song" onClose={() => setChart(false)} />}
            {!service && <>
            <button className={btn} onClick={() => setDialog('chords')} title="Write chords, set the key and the key the band plays in, and choose what the stage shows"><Music2 size={14} /> Chords{song.key ? ` · ${song.key}` : song.sections.some((s) => s.slides.some((x) => hasAnyChords(x.body))) ? ' ♪' : ''}…</button>
            <button className={btn} onClick={() => void duplicateSong()}><Copy size={14} /> Duplicate</button>
            <button className={`${btn} hover:border-live`} onClick={async () => {
              if (await confirmAsk(`Move “${song.title}” to Deleted songs? You can restore it later. Anything already on the audience screen stays.`)) void deleteSong()
            }}><Trash2 size={14} /> Delete</button>
            </>}
          </>
        )}
      </div>
      {!trash && <ArrangementBar song={song} />}
      <div className="flex items-center gap-3 border-b border-line pb-2">
        <h3 className="text-sm font-semibold text-ink">Slides</h3>
        <span className="text-xs text-muted">Double-click to go live · the pencil opens the slide in the song editor · drag to reorder</span>
        {!trash && !service && <LinesPerSlide />}
      </div>
      <SlideSections />
    </section>
  )
}

/** "Lines per slide": 1, 2, 3, 4 or the whole stanza. Re-flows this song's slides at once (Undo brings the old ones back) and becomes the default for new songs. */
function LinesPerSlide() {
  const song = useOperator((s) => s.song)
  const relineSong = useOperator((s) => s.relineSong)
  if (!song) return null
  const now = currentLinesPerSlide(song.sections)
  const allOne = song.sections.every((sec) => sec.slides.length <= 1)
  // The choice that matches the slides now: a number when every slide fits it, All when each stanza is one longer slide.
  const active = now !== null ? now : allOne ? 0 : -1
  return (
    <div role="radiogroup" aria-label="Lines per slide" className="mb-1 ml-auto flex items-center gap-2 self-center text-xs text-muted" data-lines-per-slide>
      <span title="How many lines of each stanza go on one slide">Lines per slide</span>
      {/* One segmented control (round 42): a single rounded track, no border around each number; the chosen one is a raised pill. */}
      <div className="inline-flex items-center gap-0.5 rounded-lg bg-base p-0.5 ring-1 ring-inset ring-line" data-lines-group>
        {LINES_PER_SLIDE.map((n) => {
          const on = n === active
          return (
            <button key={n} role="radio" aria-checked={on} title={n ? `${n} line${n === 1 ? '' : 's'} on each slide` : 'Each stanza on one slide'}
              onClick={() => relineSong(n)} className={`min-w-8 rounded-md border-0 px-2.5 py-1 tabular-nums outline-hidden transition-colors focus-visible:ring-2 focus-visible:ring-preview ${on ? 'bg-preview font-semibold text-onaccent shadow-xs' : 'bg-transparent text-muted hover:bg-raised hover:text-ink'}`}>{n || 'All'}</button>
          )
        })}
      </div>
    </div>
  )
}

function SlideSections() {
  const { song, selectedId, select, goLive, live, settings, delSlide, setDialog, trash: inTrash, patchSongSlides, placeSongSlides, showInfo } = useOperator()
  const service = useServiceMode()
  const trash = inTrash || service // Service mode: no edit or delete buttons on the slides
  // Round 101: Ctrl+Click (or Cmd+Click) picks several slides, Shift+Click a range, as in Presentations; a plain click clears them.
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set())
  const [anchor, setAnchor] = useState<string | null>(null)
  const [drag, setDrag] = useState<string[] | null>(null)
  const [over, setOver] = useState<{ sec: string; before: string | null } | null>(null)
  const songId = song?.id
  useEffect(() => { setPicked(new Set()); setAnchor(null) }, [songId])
  const order = useMemo(() => (song ? song.sections.flatMap((sec) => sec.slides.map((x) => x.id)) : []), [song])
  useEffect(() => { setPicked((p) => (p.size && [...p].some((id) => !order.includes(id)) ? new Set([...p].filter((id) => order.includes(id))) : p)) }, [order])
  if (!song) return null
  const { outputWidth: w, outputHeight: h } = settings
  const click = (id: string, e: React.MouseEvent) => {
    const mods = { ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey }
    // The first Ctrl+Click keeps the slide that was already selected, so two slides are picked (as in a file list).
    const base = mods.ctrl && picked.size === 0 && selectedId && selectedId !== id && order.includes(selectedId) ? new Set([selectedId]) : picked
    setPicked(mods.ctrl || mods.shift ? nextPicks(base, order, anchor ?? selectedId, id, mods) : new Set())
    if (!mods.shift) setAnchor(id)
    select(id)
  }
  const targets = picked.size > 0 ? order.filter((id) => picked.has(id)) : selectedId && order.includes(selectedId) ? [selectedId] : []
  const background = async (all = false) => {
    const ids = all ? order : targets
    const n = ids.length
    const m = await askBackground({ title: all ? `Background for all ${n} slides` : `Background for ${n} slide${n === 1 ? '' : 's'}`, what: `${all ? 'Every slide of this song' : 'The picked slides'} show${all ? 's' : ''} this background (picture, video or motion loop). Remove background puts them back on the song’s own background.` })
    if (m === undefined) return
    patchSongSlides(ids, { media: m })
    showInfo(m ? `Background set on ${n} slide${n === 1 ? '' : 's'}` : `${n} slide${n === 1 ? '' : 's'} back on the song’s background`)
  }
  const endDrag = () => { setDrag(null); setOver(null) }
  const drop = (sec: string, before: string | null) => { if (drag) placeSongSlides(drag, sec, before); endDrag() }
  const marker = 'shadow-[inset_3px_0_0_0_rgb(var(--accent-rgb))]'
  return (
    <div onKeyDown={(e) => { if (e.key === 'Escape' && picked.size) { e.stopPropagation(); setPicked(new Set()) } }}>
      {!trash && (
        <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-muted" data-song-picks>
          <span>{picked.size > 1 ? <><b className="text-ink">{picked.size} slides</b> picked</> : 'Ctrl+Click to pick several slides · drag a slide to move it'}</span>
          <button className={btn} disabled={targets.length === 0} data-song-bulk-bg onClick={() => void background()} title="One background for the picked slides (Ctrl+Click or Shift+Click to pick), or the selected one"><ImageIcon size={14} /> Background…</button>
          <button className={btn} disabled={order.length === 0} data-song-all-bg onClick={() => void background(true)} title="One background for every slide of this song"><ImageIcon size={14} /> All slides…</button>
          {picked.size > 0 && <button className={btn} onClick={() => setPicked(new Set())}>Clear</button>}
        </div>
      )}
      {song.sections.map((sec) => (
        <div key={sec.id} className="mb-4">
          <h3 className="mb-2 text-sm font-semibold">{sec.label} <span className="text-xs font-normal text-muted">{sec.slides.length} slide{sec.slides.length === 1 ? '' : 's'}</span></h3>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-3" data-song-section={sec.id}
            onDragOver={(e) => { if (!drag || e.target !== e.currentTarget) return; e.preventDefault(); if (over?.sec !== sec.id || over.before !== null) setOver({ sec: sec.id, before: null }) }}
            onDrop={(e) => { if (e.target !== e.currentTarget) return; e.preventDefault(); drop(sec.id, null) }}>
            {sec.slides.map((sl, i) => {
              const isLive = live.current?.id === sl.id
              const on = picked.has(sl.id)
              const nextId = sec.slides[i + 1]?.id ?? null
              const mark = drag && over?.sec === sec.id && over.before === sl.id ? marker : ''
              return (
                <li key={sl.id} className={`group relative rounded-sm ${mark} ${drag?.includes(sl.id) ? 'opacity-40' : ''}`} data-song-slide={sl.id}
                  draggable={!trash}
                  onDragStart={(e) => { const ids = on && picked.size > 1 ? order.filter((id) => picked.has(id)) : [sl.id]; setDrag(ids); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', ids.join(',')) }}
                  onDragOver={(e) => {
                    if (!drag) return
                    e.preventDefault(); e.dataTransfer.dropEffect = 'move'
                    const r = e.currentTarget.getBoundingClientRect()
                    const before = e.clientX > r.left + r.width / 2 ? nextId : sl.id // the right half of a card drops after it
                    if (over?.sec !== sec.id || over.before !== before) setOver({ sec: sec.id, before })
                  }}
                  onDrop={(e) => { e.preventDefault(); e.stopPropagation(); drop(sec.id, over?.sec === sec.id ? over.before : sl.id) }}
                  onDragEnd={endDrag}>
                  <button onClick={(e) => click(sl.id, e)} onDoubleClick={() => { select(sl.id); goLive() }} aria-pressed={sl.id === selectedId} aria-selected={on}
                    className={`block w-full rounded-sm border-2 text-left ${isLive ? 'border-live' : sl.id === selectedId ? 'border-preview' : on ? 'border-preview/70' : 'border-line hover:border-muted'} ${on ? 'ring-2 ring-preview/60' : ''}`}>
                    <Stage w={w} h={h}><SlideFrame text={stripChords(sl.body)} background={sl.background ?? song.background} format={resolveFormat(song.format, sl.format)} media={resolveMedia(sl.media, song.backgroundMedia)} w={w} h={h} alt={settings.secondLanguage.show && sl.alt ? stripChords(sl.alt) : undefined} altStyle={settings.secondLanguage} /></Stage>
                    <div className="flex items-center justify-between bg-panel px-2 py-1 text-xs">
                      <span className="flex min-w-0 items-center gap-1 truncate text-muted">{on && <Check size={12} aria-label="Picked" className="text-preview" />}{sec.label}
                        {sl.media && sl.media !== 'none' && <span title="This slide has its own image or video" aria-label="Own image or video"><Film size={12} aria-hidden /></span>}
                        {sl.background && <span className="inline-block h-2.5 w-2.5 rounded-xs border border-line" style={{ background: sl.background }} title="This slide has its own color" />}
                      </span>
                      {isLive && <span className="font-bold text-live">LIVE</span>}
                    </div>
                  </button>
                  {!trash && (
                    <span className="absolute right-1.5 top-1.5 flex gap-1 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
                      <button aria-label={`Edit this ${sec.label} slide`} title="Edit this slide in the song editor" onClick={() => { select(sl.id); setDialog('songStudio') }}
                        className="grid h-7 w-7 place-items-center rounded-md bg-black/70 text-white hover:bg-black/90"><Pencil size={14} aria-hidden /></button>
                      <button aria-label={`Delete this ${sec.label} slide`} title="Delete this slide (Undo brings it back)" onClick={async () => {
                        const first = stripChords(sl.body).split('\n')[0].slice(0, 50)
                        if (await confirmAsk(`Delete this ${sec.label} slide${first ? ` (“${first}”)` : ''}? Undo (Ctrl+Z) brings it back.`)) delSlide(sl.id)
                      }} className="grid h-7 w-7 place-items-center rounded-md bg-black/70 text-white hover:bg-live"><Trash2 size={14} aria-hidden /></button>
                    </span>
                  )}
                </li>
              )
            })}
            {drag && <li aria-hidden className={`min-h-16 rounded-sm border-2 border-dashed ${over?.sec === sec.id && over.before === null ? 'border-preview' : 'border-line'}`}
              onDragOver={(e) => { e.preventDefault(); if (over?.sec !== sec.id || over.before !== null) setOver({ sec: sec.id, before: null }) }}
              onDrop={(e) => { e.preventDefault(); e.stopPropagation(); drop(sec.id, null) }} />}
          </ul>
        </div>
      ))}
    </div>
  )
}

/**
 * The song's own details, in the song editor's Song tab: colour, copyright, licence and language, key and chords, background and
 * theme, and the text format of every slide. (Before, these sat on the song page as well: now there is one editor.)
 */
export function SongDetailsPanel() {
  const { song, editSong, applyThemeToSong, transposeSong, convertSongChords, setDialog, patchAllSongSlides } = useOperator()
  const own = song ? song.sections.reduce((n, sec) => n + sec.slides.filter((x) => x.media !== null && x.media !== undefined).length, 0) : 0
  const themes = useThemes((s) => s.themes)
  const [themeId, setThemeId] = useState('')
  if (!song) return null
  return (
    <div className="flex flex-col gap-3 text-xs" data-song-details>
      <label className="flex items-center justify-between gap-2 text-xs text-muted">Song colour
        <BgColorInput value={song.background} onChange={(v) => editSong({ background: v })} />
      </label>
      <details className="text-xs text-muted">
        <summary className="cursor-pointer">Copyright, license and language</summary>
        <div className="mt-2 flex flex-col gap-3">
          <label className="flex flex-col gap-1">Copyright<input value={song.copyright} maxLength={500} onChange={(e) => editSong({ copyright: e.target.value })} className={field} /></label>
          <label className="flex flex-col gap-1">License information<input value={song.licenseInfo} maxLength={500} onChange={(e) => editSong({ licenseInfo: e.target.value })} className={field} /></label>
          <label className="flex flex-col gap-1">Language<input value={song.language} maxLength={40} onChange={(e) => editSong({ language: e.target.value })} className={field} /></label>
          <SongCreditPreview />
        </div>
      </details>
      <details className="text-xs text-muted">
        <summary className="cursor-pointer">Key and chords{song.key ? ` (${song.key})` : ''}</summary>
        <div className="mt-2 flex flex-col gap-3">
          <p>Type chords inside the lyrics in square brackets, like <code>[G]Amazing [C]grace</code>. The audience never sees them. The stage display shows them above the words, as letters or as Nashville numbers.</p>
          <div><button className={`${btn} border-preview text-preview`} onClick={() => setDialog('chordEditor')}>Open the Chord Editor</button></div>
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1">Song key
              <select aria-label="Song key" value={song.key ?? ''} onChange={(e) => editSong({ key: e.target.value })} className={field}>
                <option value="">Not set</option>
                {['C', 'C#', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'].flatMap((k) => [k, `${k}m`]).map((k) => <option key={k} value={k}>{k}</option>)}
              </select>
            </label>
            <div className="flex items-center gap-1" role="group" aria-label="Transpose this song">
              <button className={btn} onClick={() => transposeSong(-1)} title="Down one half step">Transpose −1</button>
              <button className={btn} onClick={() => transposeSong(1)} title="Up one half step">Transpose +1</button>
            </div>
            <div className="flex items-center gap-1" role="group" aria-label="Write chords as">
              <button className={btn} disabled={!song.key} onClick={() => convertSongChords('numbers')} title={song.key ? 'Rewrite the chords as Nashville numbers' : 'Choose the song key first'}>Chords → numbers</button>
              <button className={btn} disabled={!song.key} onClick={() => convertSongChords('letters')} title={song.key ? 'Rewrite Nashville numbers as chord letters' : 'Choose the song key first'}>Numbers → letters</button>
            </div>
          </div>
          <p>Transposing changes this song itself (Undo brings it back). In a minor key, numbers count from the relative major: in Em, G is 1 and Em is 6m.</p>
        </div>
      </details>
      <details className="text-xs text-muted">
        <summary className="cursor-pointer">Background image or video, and theme</summary>
        <div className="mt-2 flex flex-col gap-4">
          <BackgroundPicker value={song.backgroundMedia} onChange={(m) => editSong({ backgroundMedia: m })} />
          {own > 0 && <p data-own-bg className="rounded-md border border-line bg-base p-2">{own} slide{own === 1 ? ' has its' : 's have their'} own background, so {own === 1 ? 'it does' : 'they do'} not show the song’s. <button className="underline text-ink" onClick={() => patchAllSongSlides({ media: null })}>Use the song’s background on every slide</button></p>}
          <div className="flex flex-col gap-2">
            <label className="flex flex-col gap-1">Apply a theme to this song
              <select value={themeId} onChange={(e) => setThemeId(e.target.value)} className={field}>
                <option value="">Choose a theme…</option>
                {themes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </label>
            <button className={btn} disabled={!themeId} onClick={async () => {
              const t = themes.find((x) => String(x.id) === themeId)
              if (!t) return
              const overrides = song.sections.some((s) => s.slides.some((x) => x.background || x.media || x.format))
              if (overrides && !await confirmAsk('Some slides have their own background or text format. Applying the theme resets them. Continue?')) return
              applyThemeToSong(t.data)
            }}>Apply theme</button>
            <p>Copies the theme's color, background and text format onto every slide. You can still adjust slides afterwards, and the lyrics are never changed.</p>
          </div>
        </div>
      </details>
      <details className="text-xs text-muted">
        <summary className="cursor-pointer">Text format for every slide in this song</summary>
        <div className="mt-2 "><FormatControls value={song.format} onChange={(p) => editSong({ format: { ...song.format, ...p } })} /></div>
      </details>
    </div>
  )
}

export function LyricsEditor({ onApplied }: { onApplied?: () => void } = {}) {
  const { song, settings, applyLyrics, saveSetting } = useOperator()
  const current = useMemo(() => (song ? songToText(song.sections) : ''), [song])
  const [text, setText] = useState(current)
  const parsed = useMemo(() => parseLyrics(text, settings.songMaxLines), [text, settings.songMaxLines])
  if (!song) return null
  const slideCount = parsed.reduce((n, s) => n + s.slides.length, 0)
  const hasOverrides = song.sections.some((s) => s.slides.some((x) => x.background))
  const apply = async () => {
    if (hasOverrides && !await confirmAsk('Applying lyrics rebuilds the slides and resets any slide-specific background colors. Continue?')) return
    applyLyrics(text)
    onApplied?.()
  }
  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-muted">Use a blank line between slides and a line like [Verse 1] or [Chorus] to start a section. Long verses are split automatically; your own blank lines always win. For a second language, put a line of three dashes (<code>---</code>) in the slide and the translation under it.</p>
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={16} spellCheck={false} maxLength={100000}
        aria-label="Lyrics text" className={`${field} w-full resize-y font-mono leading-relaxed`} />
      <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
        <label className="flex items-center gap-2">Max lines per slide
          <input type="number" min={1} max={12} defaultValue={settings.songMaxLines} className={`${field} w-16`}
            onBlur={(e) => { const v = Number(e.target.value); if (Number.isInteger(v)) void saveSetting('songMaxLines', v) }} />
        </label>
        <span>{slideCount} slide{slideCount === 1 ? '' : 's'} in {parsed.length} section{parsed.length === 1 ? '' : 's'}</span>
        <div className="ml-auto flex gap-2">
          {song.originalImport !== null && (
            <button className={btn} onClick={() => setText(song.originalImport ?? '')}>Load original pasted text</button>
          )}
          <button className={btn} disabled={text === current} onClick={() => setText(current)}>Revert changes</button>
          <button disabled={text === current} onClick={apply} className="rounded-sm bg-preview px-3 py-2 text-xs font-semibold text-onaccent">Apply to slides</button>
        </div>
      </div>
    </div>
  )
}

export function SongSlideProperties() {
  const { song, selectedId, workTab, live, editSlideText, applySlideFormatToSong, applySlideBackground, splitAt, mergeNext, moveSlide, dupSlide, delSlide, patchSection, moveSec, delSec } = useOperator()
  const area = useRef<HTMLTextAreaElement>(null)
  const shell = 'border-l border-line bg-panel p-4 text-sm text-muted'
  if (!song) return <aside className={shell}>Open a song to edit its slides.</aside>
  if (workTab === 'lyrics') return <aside className={shell}>You are editing the lyrics as text. Choose Apply to slides, or switch to Slides to edit one slide at a time.</aside>
  const flat = flatten(song.sections)
  const pos = flat.findIndex((f) => f.slide.id === selectedId)
  if (pos < 0) return <aside className={shell}>Select a slide to edit it.</aside>
  const { slide, sectionId, indexInSection } = flat[pos]
  const sec = song.sections.find((s) => s.id === sectionId)
  if (!sec) return null
  const shown = slide.background ?? song.background
  const dirty = live.current?.id === slide.id && (live.current.text !== stripChords(slide.body) || live.current.background !== shown || (live.current.alt ?? '') !== stripChords(slide.alt ?? '').trim())
  return (
    <aside className="flex flex-col gap-4 overflow-auto border-l border-line bg-panel p-4" aria-label="Properties">
      <h2 className="text-sm font-semibold">Slide</h2>
      {dirty && <p className="rounded-sm border border-warn bg-warn/15 p-2 text-xs text-warn">Edits show on the audience screen only after you press Go Live.</p>}
      <textarea ref={area} value={slide.body} rows={6} maxLength={5000} aria-label="Slide text"
        onChange={(e) => editSlideText(slide.id, { body: e.target.value })} className={`${field} resize-none`} />
      <label className="flex flex-col gap-1 text-xs text-muted">Second language (shown under the words)
        <textarea value={slide.alt ?? ''} rows={3} maxLength={5000} aria-label="Slide text in a second language" placeholder="Optional: the same words in another language"
          onChange={(e) => editSlideText(slide.id, { alt: e.target.value })} className={`${field} resize-none italic`} />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <button className={btn} onClick={() => splitAt(slide.id, area.current?.selectionStart ?? 0)} title="Divide this slide where the text cursor is"><Scissors size={14} /> Split at cursor</button>
        <button className={btn} disabled={indexInSection >= sec.slides.length - 1} onClick={() => mergeNext(slide.id)}><GitMerge size={14} /> Merge with next</button>
        <button className={btn} disabled={pos === 0} onClick={() => moveSlide(slide.id, -1)}><ArrowUp size={14} /> Move earlier</button>
        <button className={btn} disabled={pos === flat.length - 1} onClick={() => moveSlide(slide.id, 1)}><ArrowDown size={14} /> Move later</button>
        <button className={btn} onClick={() => dupSlide(slide.id)}><Copy size={14} /> Duplicate</button>
        <button className={`${btn} hover:border-live`} onClick={() => delSlide(slide.id)}><Trash2 size={14} /> Delete</button>
      </div>
      <div className="border-t border-line pt-4">
        <SlideBackgroundControl value={{ background: slide.background, media: slide.media }} inheritedColor={song.background} parentName="song"
          onChange={(p) => editSlideText(slide.id, p)}
          onApply={[
            { label: 'Use for all slides in this section', run: async () => { if (await confirmAsk(`Give every slide in “${sec.label}” this slide’s background?`)) applySlideBackground(slide.id, 'section') } },
            { label: 'Use for every slide in the song', run: async () => { if (await confirmAsk('Give every slide in this song this slide’s background?')) applySlideBackground(slide.id, 'song') } }
          ]} />
      </div>
      <div className="flex flex-col gap-2 border-t border-line pt-4">
        <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={slide.format !== null}
          onChange={(e) => editSlideText(slide.id, { format: e.target.checked ? {} : null })} /> Customize text for this slide</label>
        {slide.format !== null && (
          <>
            <FormatControls value={resolveFormat(song.format, slide.format)} onChange={(p) => editSlideText(slide.id, { format: { ...(slide.format ?? {}), ...p } })} />
            <button className={btn} onClick={() => applySlideFormatToSong(slide.id)}>Apply to the whole song</button>
          </>
        )}
      </div>
      <div className="flex flex-col gap-2 border-t border-line pt-4">
        <h2 className="text-sm font-semibold">Section</h2>
        <input key={`${sec.id}:${sec.label}`} defaultValue={sec.label} maxLength={40} aria-label="Section name" className={field}
          onBlur={(e) => { const v = e.target.value.replace(/[[\]]/g, '').trim(); if (v && v !== sec.label) patchSection(sec.id, { label: v }) }} />
        <select value={SECTION_KINDS.includes(sec.kind as never) ? sec.kind : 'custom'} aria-label="Section type" className={field}
          onChange={(e) => patchSection(sec.id, { kind: e.target.value })}>
          {SECTION_KINDS.map((k) => <option key={k} value={k}>{k}</option>)}
        </select>
        <div className="grid grid-cols-3 gap-2">
          <button className={btn} disabled={song.sections[0]?.id === sec.id} onClick={() => moveSec(sec.id, -1)} aria-label="Move section up"><ArrowUp size={14} /></button>
          <button className={btn} disabled={song.sections[song.sections.length - 1]?.id === sec.id} onClick={() => moveSec(sec.id, 1)} aria-label="Move section down"><ArrowDown size={14} /></button>
          <button className={`${btn} hover:border-live`} aria-label="Delete section" onClick={async () => {
            if (await confirmAsk(`Delete “${sec.label}” and its ${sec.slides.length} slide${sec.slides.length === 1 ? '' : 's'}?`)) delSec(sec.id)
          }}><Trash2 size={14} /></button>
        </div>
      </div>
    </aside>
  )
}

export function NewSongDialog() {
  const { settings, setDialog, createSong, applyLyrics, song } = useOperator()
  // Round 181: words brought in from the web are checked here first; nothing is saved or replaced before the button is pressed.
  const [draft] = useState(() => useLyrics.getState().draft)
  useEffect(() => () => useLyrics.setState({ draft: null }), [])
  const [into, setInto] = useState<'new' | 'open'>('new')
  const [title, setTitle] = useState(draft?.title ?? '')
  const [author, setAuthor] = useState(draft?.author ?? '')
  const [lyrics, setLyrics] = useState(draft?.lyrics ?? '')
  const [maxLines, setMaxLines] = useState(settings.songMaxLines)
  const [dupes, setDupes] = useState<DuplicateMatch[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const parsed = useMemo(() => parseLyrics(lyrics, maxLines), [lyrics, maxLines])
  const slideCount = parsed.reduce((n, s) => n + s.slides.length, 0)

  const replace = async () => {
    if (!song || !lyrics.trim()) { setError('There are no words to put into the song.'); return }
    const n = flatten(song.sections).length
    if (!(await confirmAsk(`The ${n} slide${n === 1 ? '' : 's'} of “${song.title}” are replaced by these words. Its title, style and background stay. Undo (Ctrl+Z) brings the old words back.`, { title: `Replace the words of “${song.title}”?`, ok: 'Replace the words', danger: true }))) return
    applyLyrics(lyrics, maxLines)
    setDialog('songStudio')
  }
  const submit = async (force: boolean) => {
    if (!title.trim()) { setError('Enter a title for the song.'); return }
    setBusy(true)
    setError(null)
    try {
      if (!force) {
        const d = await window.api.songs.duplicates({ title, firstSlide: parsed[0]?.slides[0] ?? '' })
        if (d.length) { setDupes(d); setBusy(false); return }
      }
      await createSong({ title, author, lyrics, maxLines })
      if (draft) setDialog('songStudio') // on to the song editor, with the new song open
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <Modal title={draft ? 'Check the song' : 'New song'} width={640}>
      <div className="flex flex-col gap-3 text-xs text-muted">
        {draft && <p data-draft-note className="rounded-lg border border-line bg-raised px-3 py-2">Brought in{draft.from ? <> from <b className="text-ink">{hostOf(draft.from)}</b></> : ' from the clipboard'}. Nothing is saved until you press the button below. Only show songs your church may use (public domain, CCLI or permission).</p>}
        {draft && song && <div role="radiogroup" aria-label="Where the words go" className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-base p-1">
          {([['new', 'Make a new song'], ['open', `Put into “${song.title}”`]] as const).map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={into === k} onClick={() => { setInto(k); setDupes(null); setError(null) }} className="truncate rounded-lg px-2 py-1.5 text-muted aria-checked:bg-raised aria-checked:font-semibold aria-checked:text-ink">{l}</button>)}
        </div>}
        {into === 'new' && <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1">Title<input autoFocus value={title} maxLength={200} onChange={(e) => { setTitle(e.target.value); setDupes(null) }} className={field} /></label>
          <label className="flex flex-col gap-1">Author or songwriter<input value={author} maxLength={200} onChange={(e) => setAuthor(e.target.value)} className={field} /></label>
        </div>}
        <label className="flex flex-col gap-1">{draft ? 'Lyrics' : 'Lyrics (optional)'}
          <textarea value={lyrics} rows={draft ? 14 : 10} spellCheck={false} onChange={(e) => { setLyrics(e.target.value); setDupes(null) }}
            placeholder={'Paste lyrics here.\nA blank line starts a new slide.\nStart a section with a line like [Verse 1] or [Chorus].'}
            className={`${field} resize-y font-mono`} />
        </label>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2">Max lines per slide
            <input type="number" min={1} max={12} value={maxLines} onChange={(e) => setMaxLines(Math.min(12, Math.max(1, Number(e.target.value) || 4)))} className={`${field} w-16`} />
          </label>
          {lyrics.trim() && <span>{slideCount} slide{slideCount === 1 ? '' : 's'} in {parsed.length} section{parsed.length === 1 ? '' : 's'}</span>}
          {draft && lyrics.trim() && !hasHeadings(lyrics) && <button type="button" data-mark-sections className={`${btn} ml-auto`} title="The part that comes back becomes the chorus, the others Verse 1, 2…" onClick={() => setLyrics(markSections(lyrics))}>Mark verses and chorus</button>}
        </div>
        {dupes && (
          <div role="alert" className="rounded-sm border border-warn bg-warn/15 p-2 text-warn">
            This looks like a song you already have:
            <ul className="mt-1 list-disc pl-5">{dupes.map((d) => <li key={d.id}>{d.title} ({d.reason === 'title' ? 'same title' : 'same opening lyrics'})</li>)}</ul>
          </div>
        )}
        {error && <p role="alert" className="text-live">{error}</p>}
        <div className="flex justify-end gap-2">
          <button className={btn} onClick={() => setDialog(null)}>Cancel</button>
          <button disabled={busy} data-create-song onClick={() => void (into === 'open' ? replace() : submit(dupes !== null))} className="rounded-sm bg-preview px-4 py-2 text-xs font-semibold text-onaccent">
            {into === 'open' ? 'Replace the words…' : dupes ? 'Create anyway' : 'Create song'}
          </button>
        </div>
      </div>
    </Modal>
  )
}

/** What the song credit will read on the audience screen, and whether Settings shows it. */
function SongCreditPreview() {
  const song = useOperator((s) => s.song)
  const cc = useOperator((s) => s.settings.ccli)
  if (!song) return null
  const line = creditLine(songCredit(song), cc.licenseNumber)
  return (
    <div className="col-span-2 rounded-sm border border-line bg-base/60 px-3 py-2">
      <div className="mb-0.5 font-semibold text-ink">On screen as</div>
      {line ? <div className="text-ink">{line}</div> : <div>Nothing yet. Add an author, copyright or CCLI song number.</div>}
      <div className="mt-1">{cc.creditMode === 'off' ? 'Song credits are turned off.' : 'Shown according to'} <button className="underline" onClick={() => openSettingsAt('ccli')}>Settings → Song credits &amp; CCLI</button>.</div>
    </div>
  )
}
