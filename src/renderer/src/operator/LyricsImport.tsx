import { useEffect, useMemo, useState } from 'react'
import { AlignCenter, AlignLeft, AlignRight, ExternalLink, TriangleAlert } from 'lucide-react'
import { hasChordLines, joinChords, repeatsIn, wordsOnly, writeRepeats } from '@shared/chordLines'
import { guessKey, hasAnyChords, stripChords } from '@shared/chords'
import { DEFAULT_FORMAT } from '@shared/format'
import { buildSections } from '@shared/lyrics'
import { nothingLost, presentationSlides, sizeForSong, slidesFromLyrics } from '@shared/lyricsImport'
import { hasHeadings, hostOf, markSections } from '@shared/lyricsSearch'
import { flatten } from '@shared/songOps'
import type { DuplicateMatch, PresentationSummary, SongInput, TextFormat } from '@shared/types'
import { SlideFrame, Stage } from '../components/OutputView'
import { confirmAsk } from './confirm'
import { useLyrics } from './lyricsStore'
import { Modal } from './Panels'
import { usePresentations } from './presentationStore'
import { useOperator } from './store'
import { useThemes } from './themeStore'

const field = 'rounded-lg border border-line bg-base px-2.5 py-2 text-sm text-ink'
const chip = 'grid min-w-8 place-items-center rounded-lg px-2 py-1.5 text-xs text-muted hover:text-ink aria-checked:bg-raised aria-checked:font-semibold aria-checked:text-ink'
const group = 'flex w-fit max-w-full flex-wrap gap-0.5 rounded-xl border border-line bg-base p-0.5'
const uid = (): string => crypto.randomUUID()
type Dest = 'song' | 'open' | 'pres' | 'add'

function Choice<T extends string | number>({ label, value, of, on }: { label: string; value: T; of: readonly (readonly [T, React.ReactNode, string?])[]; on: (v: T) => void }) {
  return (
    <div className="flex flex-col gap-1"><span>{label}</span>
      <div role="radiogroup" aria-label={label} className={group}>{of.map(([v, l, t]) => <button key={v} type="button" role="radio" aria-checked={value === v} aria-label={t} title={t} onClick={() => on(v)} className={chip}>{l}</button>)}</div>
    </div>
  )
}

const names = (all: string[]): string => { const l = [...new Set(all)]; return l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}` : l[0] }
/** Something about the words that one press puts right. */
export function Hint({ id, text, button, on }: { id: string; text: string; button: string; on: () => void }) {
  return <div role="status" data-hint={id} className="flex flex-wrap items-center gap-2 rounded-xl border border-warn bg-warn/15 px-3 py-2 text-xs text-warn"><span className="min-w-[180px] flex-1">{text}</span><button type="button" onClick={on} className="rounded-lg border border-line bg-raised px-3 py-1.5 text-ink hover:border-muted">{button}</button></div>
}

/**
 * Round 182: the words found on a web page (or selected, or pasted), before they become slides. Left the words, right the slides as they
 * will look; nothing is saved before the button at the bottom, and nothing that exists is replaced without a question.
 */
export function LyricsImportDialog() {
  const { settings, setDialog, song, importSong, applySections, showInfo } = useOperator()
  const themes = useThemes((s) => s.themes), P = usePresentations()
  const [draft] = useState(() => useLyrics.getState().draft)
  useEffect(() => () => useLyrics.setState({ draft: null }), [])
  useEffect(() => { void useThemes.getState().load() }, [])
  const [title, setTitle] = useState(draft?.title ?? ''), [author, setAuthor] = useState(draft?.author ?? ''), [lyrics, setLyrics] = useState(draft?.lyrics ?? '')
  const [max, setMax] = useState(settings.songMaxLines), [join, setJoin] = useState(true)
  const [look, setLook] = useState<number | null>(settings.defaultThemeId)
  const theme = themes.find((t) => t.id === look)?.data ?? null, base = theme?.format ?? DEFAULT_FORMAT
  const [size, setSize] = useState<number | null>(null) // null: as large as fits
  const [own, setOwn] = useState<Partial<Pick<TextFormat, 'align' | 'lineHeight' | 'vAlign'>>>({})
  const [dest, setDest] = useState<Dest>('song'), [target, setTarget] = useState<number | null>(null), [list, setList] = useState<PresentationSummary[]>([])
  const [mayUse, setMayUse] = useState(!draft?.from), [dupes, setDupes] = useState<DuplicateMatch[] | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null)
  useEffect(() => { window.api.presentations.list({ query: '', templates: false, trashed: false }).then((l) => { const mine = l.filter((p) => !p.builtin && !p.isTemplate); setList(mine); setTarget((t) => t ?? mine[0]?.id ?? null) }).catch(() => undefined) }, [])

  // Chords go into a song, where only the musicians see them; the words of a presentation are what everybody sees.
  const [chords, setChords] = useState(true), found = useMemo(() => hasAnyChords(lyrics), [lyrics]), forSong = dest === 'song' || dest === 'open', words = useMemo(() => (found && !(chords && forSong) ? wordsOnly(lyrics) : lyrics), [lyrics, found, chords, forSong])
  const above = useMemo(() => hasChordLines(lyrics), [lyrics]), again = useMemo(() => repeatsIn(lyrics), [lyrics])
  const sections = useMemo(() => (words.trim() ? slidesFromLyrics(words, max, join) : []), [words, max, join])
  const whole = useMemo(() => nothingLost(words, sections), [words, sections])
  const changed = lyrics.trim() !== (draft?.lyrics ?? '').trim()
  const leave = async (): Promise<void> => { if (!changed || !lyrics.trim() || await confirmAsk('The words you typed or corrected in this window are not saved yet.', { title: 'Close without importing?', ok: 'Close', cancel: 'Keep editing', danger: true })) setDialog(null) }
  const shaped: TextFormat = { ...base, ...own }, auto = useMemo(() => Math.min(sizeForSong(sections, { lineHeight: shaped.lineHeight, margin: shaped.margin }), Math.max(100, base.fontScale)), [sections, shaped.lineHeight, shaped.margin, base.fontScale])
  const format: TextFormat = { ...shaped, fontScale: size ?? auto }
  const count = sections.reduce((n, s) => n + s.slides.length, 0), first = stripChords(sections[0]?.slides[0] ?? ''), from = draft?.from ? `${hostOf(draft.from)} (${draft.from})` : ''
  const background = theme?.background ?? 'transparent', media = theme?.media ?? null
  const change = (fn: () => void): void => { fn(); setDupes(null); setError(null) }

  const go = async (): Promise<void> => {
    if (!count) { setError('There are no words to import.'); return }
    if (!whole) { setError('A line would be missing from the slides, so nothing was imported. Change the lines per slide, or check the words.'); return }
    if (dest !== 'open' && dest !== 'add' && !title.trim()) { setError('Enter a title for the song.'); return }
    if (!mayUse) { setError('Tick the box that says your church may use this song.'); return }
    setBusy(true); setError(null)
    try {
      if (dest === 'song') {
        if (!dupes) { const d = await window.api.songs.duplicates({ title, firstSlide: first }); if (d.length) { setDupes(d); return } }
        const input: SongInput = {
          title: title.trim(), author: author.trim(), copyright: (draft?.copyright ?? '').slice(0, 500), licenseInfo: from ? `Words from ${from}`.slice(0, 500) : '', ccliNumber: draft?.ccli ?? '', language: 'en', tags: '',
          background, backgroundMedia: media, format, ...(chords && found ? { key: guessKey(lyrics) ?? '' } : {}), originalImport: lyrics, sections: buildSections(sections, uid)
        }
        await importSong(input)
        setDialog('songStudio')
      } else if (dest === 'open') {
        if (!song) return
        const n = flatten(song.sections).length
        if (!(await confirmAsk(`The ${n} slide${n === 1 ? '' : 's'} of “${song.title}” are replaced by these ${count}. Its title, text style and background stay. Undo (Ctrl+Z) brings the old words back.`, { title: `Replace the words of “${song.title}”?`, ok: 'Replace the words', danger: true }))) return
        applySections(sections); setDialog('songStudio')
      } else if (dest === 'pres') {
        const made = await window.api.presentations.create({ title: title.trim(), category: 'lyrics', isTemplate: false, background, backgroundMedia: media, format, slides: presentationSlides(sections, uid, format, false, from) })
        setDialog(null); await P.load(); await P.open(made.id); showInfo(`Made “${made.title}” with ${count} slides`)
      } else {
        if (target === null) { setError('Choose a presentation.'); return }
        await P.open(target)
        const pres = usePresentations.getState().pres
        if (pres?.id !== target) { setError('That presentation could not be opened.'); return }
        useOperator.getState().select(pres.slides[pres.slides.length - 1]?.id ?? null)
        P.addSlides(presentationSlides(sections, uid, format, true, from)); setDialog(null); showInfo(`Added ${count} slides at the end of “${pres.title}”. Undo takes them away.`)
      }
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }
  const plan = count ? `${count} slide${count === 1 ? '' : 's'} in ${sections.length} part${sections.length === 1 ? '' : 's'}` : 'No words yet'

  return (
    <Modal title="Import this song" width={1120} onClose={() => void leave()}>
      <div data-import-song className="grid gap-x-5 gap-y-4 text-xs text-muted min-[900px]:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="flex min-w-0 flex-col gap-3">
          {draft?.from && <p data-import-source className="flex items-center gap-1.5">Words from <b className="truncate text-ink" title={draft.from}>{hostOf(draft.from)}</b><button type="button" aria-label="Open the page in your own browser" title="Open the page in your own browser" className="rounded p-1 hover:text-ink" onClick={() => void window.api.lyrics.outside()}><ExternalLink size={13} aria-hidden /></button></p>}
          {!!draft?.doubts.length && <div role="alert" data-import-doubts className="flex gap-2 rounded-xl border border-warn bg-warn/15 p-3 text-warn"><TriangleAlert size={16} aria-hidden className="mt-0.5 shrink-0" /><div className="flex flex-col gap-1"><b>Please check the words first</b>{draft.doubts.map((d) => <span key={d}>{d}</span>)}</div></div>}
          <div className="grid grid-cols-2 gap-3">
            <label className="flex min-w-0 flex-col gap-1">Title<input value={title} maxLength={200} onChange={(e) => change(() => setTitle(e.target.value))} className={field} /></label>
            <label className="flex min-w-0 flex-col gap-1">Artist or songwriter<input value={author} maxLength={200} onChange={(e) => setAuthor(e.target.value)} className={field} /></label>
          </div>
          <label className="flex flex-1 flex-col gap-1">Words
            <textarea value={lyrics} rows={14} spellCheck={false} onChange={(e) => change(() => setLyrics(e.target.value))} placeholder={'Paste or type the words here.\nAn empty line starts a new verse.\nName a part with a line like [Chorus].'} className={`${field} min-h-[220px] flex-1 resize-y leading-relaxed`} />
          </label>
          {above && <Hint id="chords" text="There are chords in lines of their own. As they are, the audience would see them." button="Put the chords into the words" on={() => change(() => setLyrics(joinChords(lyrics).text))} />}
          {!!again.fill.length && <Hint id="repeats" text={`${names(again.fill)} come${new Set(again.fill).size === 1 ? 's' : ''} again without the words written out.`} button="Write them out" on={() => change(() => setLyrics(writeRepeats(lyrics)))} />}
          {!!again.empty.length && <p role="status" data-hint="empty" className="rounded-xl border border-warn bg-warn/15 px-3 py-2 text-warn">{names(again.empty)} {new Set(again.empty).size === 1 ? 'has' : 'have'} no words and get{new Set(again.empty).size === 1 ? 's' : ''} no slide. Type them if they are sung.</p>}
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex-1">An empty line starts a new verse; [Chorus] names a part.</span>
            {lyrics.trim() && !hasHeadings(lyrics) && <button type="button" data-mark-sections className="rounded-lg border border-line bg-raised px-3 py-1.5 text-ink hover:border-muted" title="The part that comes back becomes the chorus, the others Verse 1, 2…" onClick={() => change(() => setLyrics(markSections(lyrics)))}>Name verses and chorus</button>}
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-3">
          <div className="flex flex-wrap gap-x-4 gap-y-3">
            <Choice label="Most lines on a slide" value={max} on={(v) => change(() => setMax(v))} of={[...new Set([1, 2, 3, 4, 5, 6, 8, settings.songMaxLines])].sort((a, b) => a - b).map((n) => [n, n, `${n} line${n === 1 ? '' : 's'}`] as const)} />
            <Choice label="Alignment" value={format.align} on={(align) => setOwn({ ...own, align })} of={[['left', <AlignLeft size={15} aria-hidden />, 'Left'], ['center', <AlignCenter size={15} aria-hidden />, 'Centre'], ['right', <AlignRight size={15} aria-hidden />, 'Right']]} />
            <Choice label="Place on the slide" value={format.vAlign} on={(vAlign) => setOwn({ ...own, vAlign })} of={[['top', 'Top'], ['middle', 'Middle'], ['bottom', 'Bottom']]} />
            <Choice label="Line spacing" value={format.lineHeight} on={(lineHeight) => setOwn({ ...own, lineHeight })} of={([[1.1, 'Tight'], [1.25, 'Normal'], [1.5, 'Wide']] as [number, string][]).concat([1.1, 1.25, 1.5].includes(base.lineHeight) ? [] : [[base.lineHeight, 'Look']])} />
            <label className="flex min-w-[170px] flex-1 flex-col gap-1"><span className="flex justify-between">Text size<span className="text-ink">{size === null ? `Fits by itself (${auto}%)` : `${size}%`}</span></span>
              <span className="flex items-center gap-2"><input type="range" aria-label="Text size" min={40} max={160} step={5} value={size ?? auto} onChange={(e) => setSize(Number(e.target.value))} className="min-w-0 flex-1" />{size !== null && <button type="button" className="rounded-lg border border-line bg-raised px-2 py-1 text-ink" onClick={() => setSize(null)}>Fit</button>}</span></label>
            {(dest === 'song' || dest === 'pres') && <label className="flex min-w-[150px] flex-1 flex-col gap-1">Look<select value={look ?? ''} onChange={(e) => { setLook(e.target.value ? Number(e.target.value) : null); setOwn({}); setSize(null) }} className={field}><option value="">Plain (no background)</option>{themes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>}
          </div>
          <div className="flex items-center justify-between gap-3"><b data-import-count className="text-sm text-ink">{plan}</b>{found && (forSong ? <label className="ml-auto flex items-center gap-1.5" title="Musicians see them on the stage screen; the audience never does"><input type="checkbox" data-keep-chords checked={chords} onChange={(e) => change(() => setChords(e.target.checked))} />Keep the chords</label> : <span className="ml-auto">Without the chords</span>)}<label className="flex items-center gap-1.5"><input type="checkbox" checked={join} onChange={(e) => change(() => setJoin(e.target.checked))} />Put short verses together</label></div>
          <div data-import-slides role="list" aria-label="The slides" className="grid max-h-[330px] min-h-[200px] content-start gap-2.5 overflow-y-auto rounded-xl border border-line bg-base p-2.5" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))' }}>
            {sections.flatMap((s, i) => s.slides.map((t, k) => (
              <div key={`${i}.${k}`} role="listitem" className="min-w-0">
                <div className="overflow-hidden rounded-lg ring-1 ring-line"><Stage w={960} h={540}><SlideFrame text={stripChords(t)} alt={s.alts?.[k] || undefined} background={background === 'transparent' ? '#000000' : background} media={media} format={dest === 'open' && song ? song.format : format} w={960} h={540} /></Stage></div>
                <div className="truncate pt-1 text-[11px]">{s.label}{s.slides.length > 1 ? ` · ${k + 1} of ${s.slides.length}` : ''}</div>
              </div>
            )))}
          </div>
          {!whole && <p role="alert" className="text-live">A line is missing from these slides. Nothing can be imported like this.</p>}
        </div>
      </div>
      <div className="sticky -bottom-4 -mx-5 -mb-4 mt-4 flex flex-col gap-3 border-t border-line bg-panel px-5 py-4 text-xs text-muted">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-ink">Import as</span>
          <div role="radiogroup" aria-label="Import as" className={group}>
            {([['song', 'New song'], ['pres', 'New presentation'], ...(list.length ? [['add', 'Add to a presentation']] : []), ...(song ? [['open', `Into “${song.title.length > 26 ? `${song.title.slice(0, 25)}…` : song.title}”`]] : [])] as [Dest, string][]).map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={dest === k} data-import-as={k} onClick={() => change(() => setDest(k))} className={chip}>{l}</button>)}
          </div>
          {dest === 'add' && <select aria-label="Presentation" value={target ?? ''} onChange={(e) => setTarget(Number(e.target.value))} className={`${field} max-w-[260px]`}>{list.map((p) => <option key={p.id} value={p.id}>{p.title} ({p.slideCount})</option>)}</select>}
        </div>
        {dupes && <p role="alert" className="rounded-lg border border-warn bg-warn/15 p-2 text-warn">You already have {dupes.map((d) => `“${d.title}” (${d.reason === 'title' ? 'same title' : 'same opening words'})`).join(', ')}. It stays as it is; press again to add this one beside it.</p>}
        {error && <p role="alert" className="text-live">{error}</p>}
        <div className="flex flex-wrap items-center gap-3">
          {draft?.from ? <label className="flex min-w-[260px] flex-1 items-start gap-2 text-ink"><input type="checkbox" data-may-use className="mt-0.5" checked={mayUse} onChange={(e) => change(() => setMayUse(e.target.checked))} />Our church may show this song: it is in the public domain, covered by our licence (such as CCLI), or we have permission.</label> : <span className="flex-1">Only show songs your church may use: public domain, a licence such as CCLI, or permission.</span>}
          <button type="button" className="rounded-lg border border-line bg-raised px-4 py-2 text-ink hover:border-muted" onClick={() => void leave()}>Cancel</button>
          <button type="button" data-import-go disabled={busy || !count || !whole || !mayUse} onClick={() => void go()} className="rounded-lg bg-preview px-5 py-2 text-xs font-semibold text-onaccent">{dupes ? 'Import anyway' : dest === 'open' ? 'Replace the words…' : dest === 'add' ? `Add ${count} slides` : `Import ${count} slides`}</button>
        </div>
      </div>
    </Modal>
  )
}
