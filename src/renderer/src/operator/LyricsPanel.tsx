import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, Check, ClipboardPaste, Download, ExternalLink, TextSelect, Globe, Maximize2, Minimize2, ShieldCheck, ShieldOff, PanelRightClose, PanelRightOpen, RotateCw, Search, WifiOff, TriangleAlert, X } from 'lucide-react'
import { hostOf, isResultsPage, isSearchEngine, MAX_QUERY, SEARCH_ENGINES } from '@shared/lyricsSearch'
import { LYRICS_W, useLyrics } from './lyricsStore'
import { ResizeHandle } from './SidebarFold'

const Icon = ({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: ReactNode }) => (
  <button type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted hover:bg-raised hover:text-ink disabled:pointer-events-none disabled:opacity-35">{children}</button>
)

/**
 * Round 181: finding lyrics on the web without leaving Songs. The search engine's own page is shown beside the songs; the words the
 * operator selects there go to the import window, to be checked before anything is saved. The page itself is a native view that the
 * main process lays exactly over the empty box below (see main/lyricsBrowser.ts).
 */
export function LyricsPanel({ room }: { room: number }) {
  const L = useLyrics(), { page } = L, engine = SEARCH_ENGINES.find((e) => e.id === L.engine)!
  // Too narrow for both: the page takes the slide area; the song list on the left stays.
  const tight = room > 0 && room < LYRICS_W.min + 300, wide = L.size === 'wide' || tight
  const box = useRef<HTMLInputElement>(null)
  useEffect(() => { if (L.size !== 'folded' && !useLyrics.getState().asked) box.current?.focus() }, [L.size])
  if (L.size === 'folded') {
    return (
      <aside aria-label="Online lyrics" data-lyrics-panel="folded" className="flex w-11 shrink-0 flex-col items-center gap-2 border-l border-line bg-panel py-2">
        <Icon label="Show online lyrics" onClick={() => useLyrics.setState({ size: 'side' })}><PanelRightOpen size={16} aria-hidden /></Icon>
        <button type="button" onClick={() => useLyrics.setState({ size: 'side' })} className="flex items-center gap-2 text-xs font-semibold text-muted hover:text-ink" style={{ writingMode: 'vertical-rl' }}><Globe size={14} aria-hidden /> Find lyrics</button>
      </aside>
    )
  }
  const step = !page.ready ? 0 : isResultsPage(page.url) ? 1 : 2
  const width = Math.min(L.width, Math.max(LYRICS_W.min, room - 300))
  const selected = (): void => { void window.api.lyrics.selection().then((t) => L.bring(t, 'page')) }
  const copied = (): void => { void window.api.lyrics.copied().then((t) => L.bring(t, 'copied')) }
  const quiet = 'flex items-center justify-center gap-1.5 rounded-lg border border-line bg-raised px-3 py-2 text-xs text-ink hover:border-muted disabled:opacity-45'
  return (
    <aside aria-label="Online lyrics" data-lyrics-panel={wide ? 'wide' : 'side'} className={`relative flex min-h-0 min-w-0 flex-col border-l border-line bg-panel ${wide ? 'flex-1' : 'shrink-0'}`} style={wide ? undefined : { width: `var(--lyrics-w, ${width}px)` }}>
      {!wide && <ResizeHandle side="left" cssVar="--lyrics-w" width={width} min={LYRICS_W.min} max={Math.min(LYRICS_W.max, Math.max(LYRICS_W.min, room - 300))} label="Width of online lyrics"
        onDone={(w) => { L.keep({ width: w }); document.querySelector<HTMLElement>('[data-shell]')?.style.removeProperty('--lyrics-w') }} onReset={() => L.keep({ width: LYRICS_W.usual })} />}
      <div className="flex items-center gap-1 px-3 pb-1 pt-2">
        <Globe size={16} aria-hidden className="shrink-0" style={{ color: 'var(--ic-blue)' }} />
        <h2 className="min-w-0 flex-1 truncate pl-1 text-sm font-semibold text-ink">Find lyrics</h2>
        {!tight && <Icon label={wide ? 'Make it smaller' : 'Make it larger'} onClick={() => useLyrics.setState({ size: wide ? 'side' : 'wide' })}>{wide ? <Minimize2 size={15} aria-hidden /> : <Maximize2 size={15} aria-hidden />}</Icon>}
        <Icon label="Fold to the side" onClick={() => useLyrics.setState({ size: 'folded' })}><PanelRightClose size={16} aria-hidden /></Icon>
        <Icon label="Close online lyrics" onClick={L.close}><X size={16} aria-hidden /></Icon>
      </div>
      <ol aria-label="Steps" data-lyrics-steps className="flex items-center gap-1.5 px-3 pb-2 text-[11px] text-muted">
        {['Search', 'Open a result', 'Import and check'].map((t, i) => <li key={t} aria-current={step === i ? 'step' : undefined} className="flex min-w-0 items-center gap-1.5 aria-[current]:font-semibold aria-[current]:text-ink">
          {i > 0 && <span aria-hidden className="h-px w-3 shrink-0 bg-line" />}
          <span className={`grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full text-[10px] font-semibold ${step === i ? 'bg-preview text-onaccent' : 'border border-line'}`}>{step > i ? <Check size={11} aria-label="done" /> : i + 1}</span><span className="truncate">{t}</span>
        </li>)}
      </ol>
      <form role="search" className="flex gap-1.5 px-3 pb-2" onSubmit={(e) => { e.preventDefault(); L.search() }}>
        <input ref={box} type="search" aria-label="Search online for lyrics" placeholder="Title, artist or a few words" value={L.query} maxLength={MAX_QUERY} onChange={(e) => useLyrics.setState({ query: e.target.value })} className="min-w-0 flex-1 rounded-lg border border-line bg-base px-3 py-2 text-sm text-ink" />
        <select aria-label="Search with" title="Search with" value={L.engine} onChange={(e) => { const id = e.target.value; if (!isSearchEngine(id)) return; if (L.asked) L.search(L.query || L.asked, id); else L.keep({ engine: id }) }} className="w-[92px] rounded-lg border border-line bg-base px-2 text-xs text-ink">{SEARCH_ENGINES.map((e) => <option key={e.id} value={e.id}>{e.label}</option>)}</select>
        <button type="submit" className="flex items-center gap-1.5 rounded-lg bg-preview px-3 text-xs font-semibold text-onaccent"><Search size={14} aria-hidden /> Search</button>
      </form>
      {(page.url || page.loading) && <div className="flex items-center gap-0.5 border-t border-line px-2 py-1">
        <Icon label="Back" disabled={!page.canBack} onClick={() => void window.api.lyrics.go('back')}><ArrowLeft size={16} aria-hidden /></Icon>
        <Icon label="Forward" disabled={!page.canForward} onClick={() => void window.api.lyrics.go('forward')}><ArrowRight size={16} aria-hidden /></Icon>
        {page.loading ? <Icon label="Stop loading" onClick={() => void window.api.lyrics.go('stop')}><X size={16} aria-hidden /></Icon> : <Icon label="Reload the page" onClick={() => void window.api.lyrics.go('reload')}><RotateCw size={14} aria-hidden /></Icon>}
        <span data-lyrics-site className="min-w-0 flex-1 truncate px-2 text-xs text-muted" title={page.title}>{page.loading && !page.url ? `Opening ${engine.label}…` : <><b className="font-semibold text-ink">{hostOf(page.url)}</b>{page.title ? ` — ${page.title}` : ''}</>}</span>
        <button type="button" data-lyrics-ads aria-pressed={L.ads} aria-label="Hide advertisements" title={L.ads ? 'Advertisements are hidden. Press to show them, if this page needs them.' : 'Advertisements are shown. Press to hide them.'} onClick={() => L.keep({ ads: !L.ads })} className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg hover:bg-raised ${L.ads ? 'text-ok' : 'text-muted'}`}>{L.ads ? <ShieldCheck size={16} aria-hidden /> : <ShieldOff size={16} aria-hidden />}</button>
        <Icon label="Open in your own browser" disabled={!page.url} onClick={() => void window.api.lyrics.outside()}><ExternalLink size={15} aria-hidden /></Icon>
      </div>}
      <div className="relative h-0.5 shrink-0 overflow-hidden bg-line">{page.loading && <span role="progressbar" aria-label="Loading the page" className="lyrics-loading absolute inset-y-0 w-1/3 bg-preview" />}</div>
      <PageBox show={page.ready && !page.problem}>
        {page.problem ? (
          <div role="alert" className="m-auto flex max-w-[340px] flex-col items-center gap-3 p-6 text-center text-sm text-ink">
            {page.problem.offline ? <WifiOff size={30} aria-hidden className="text-warn" /> : <TriangleAlert size={30} aria-hidden className="text-warn" />}
            <p>{page.problem.text}</p>
            <p className="text-xs text-muted">Your songs and the live screens are not affected.</p>
            <div className="flex flex-wrap justify-center gap-2">
              <button type="button" className="rounded-lg bg-preview px-4 py-2 text-xs font-semibold text-onaccent" onClick={() => void window.api.lyrics.go('reload')}>Try again</button>
              {!page.problem.offline && <button type="button" className={quiet} onClick={() => void window.api.lyrics.outside()}>Open in your own browser</button>}
            </div>
          </div>
        ) : page.loading ? <p className="m-auto text-sm text-muted">Opening {page.url ? hostOf(page.url) : engine.label}…</p>
          : <div className="m-auto flex max-w-[330px] flex-col items-center gap-3 p-6 text-center text-sm text-muted">
            <span className="grid h-14 w-14 place-items-center rounded-2xl border border-line bg-panel"><Globe size={26} aria-hidden style={{ color: 'var(--ic-blue)' }} /></span>
            <p className="font-semibold text-ink">Which song are you looking for?</p>
            <p>Type its title, the artist, or a line you remember, and press Search.</p>
            <button type="button" className="text-xs underline hover:text-ink" onClick={L.byHand}>Or type or paste the words yourself</button>
          </div>}
      </PageBox>
      <div className="flex flex-col gap-2 border-t border-line p-3">
        {L.say && <p role="status" className={`rounded-lg border px-3 py-2 text-xs ${L.say.bad ? 'border-warn bg-warn/15 text-warn' : 'border-line text-ok'}`}>{L.say.text}</p>}
        {L.work === 'wait' && isResultsPage(page.url) ? (
          <div role="status" data-import-waiting className="flex items-center gap-3 rounded-xl border border-preview bg-raised px-3 py-2.5 text-xs text-ink">
            <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-preview" /><span className="flex-1"><b>Now press the result you want.</b> LeurCast opens it and shows you the words to check.</span>
            <button type="button" className={quiet} onClick={L.stopWaiting}>Cancel</button>
          </div>
        ) : (
          <button type="button" data-import-this-song disabled={!page.ready || !!L.work} onClick={L.importSong} className="flex items-center justify-center gap-2 rounded-xl bg-preview px-4 py-3 text-sm font-semibold text-onaccent"><Download size={16} aria-hidden /> {L.work && page.ready ? 'Looking for the words…' : 'Import this song'}</button>
        )}
        <label className="flex items-center gap-2 text-xs text-muted"><input type="checkbox" data-lyrics-auto checked={L.auto} onChange={(e) => L.keep({ auto: e.target.checked })} /> Import as soon as I open a result, words and chords. You check it before it is saved.</label>
        <div className="flex flex-wrap gap-2">
          <button type="button" data-use-selection disabled={!page.ready} onClick={selected} className={`${quiet} min-w-[130px] flex-1`} title="Only the words you dragged over on the page"><TextSelect size={14} aria-hidden /> Use selected text</button>
          <button type="button" data-use-copied onClick={copied} className={`${quiet} min-w-[130px] flex-1`} title="The words you copied, here or in another program"><ClipboardPaste size={14} aria-hidden /> Paste copied text</button>
        </div>
      </div>
    </aside>
  )
}

/** The empty box the web page is laid over. It is watched, so the page moves with it and makes way for anything LeurCast shows on top. */
function PageBox({ show, children }: { show: boolean; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const [still, setStill] = useState<string | null>(null)
  useLayoutEffect(() => {
    const el = box.current!
    let last = '', alive = true
    const free = (r: DOMRect): boolean => {
      if (r.width < 40 || r.height < 40 || document.querySelector('[data-shell][data-resizing]')) return false
      for (const fx of [0.02, 0.25, 0.5, 0.75, 0.98]) for (const fy of [0.02, 0.25, 0.5, 0.75, 0.98]) {
        const top = document.elementFromPoint(r.left + r.width * fx, r.top + r.height * fy)
        if (top && !el.contains(top)) return false
      }
      return true
    }
    const look = (): void => {
      const r = el.getBoundingClientRect(), on = show && free(r)
      const dark = document.documentElement.dataset.scheme !== 'light'
      const now = on ? [r.x, r.y, r.width, r.height, dark].map(String).join() : 'away'
      if (now === last) return
      const first = last === ''
      last = now
      if (on) { void window.api.lyrics.place({ x: r.x, y: r.y, width: r.width, height: r.height }, dark).then(() => { if (alive && last === now) setStill(null) }); return }
      if (!first || !show) void window.api.lyrics.place(null, dark).then((p) => { if (alive && last === 'away' && show) setStill(p) })
    }
    const soon = (): void => { requestAnimationFrame(() => { if (alive) look() }) }
    const ro = new ResizeObserver(look)
    ro.observe(el)
    const t = setInterval(look, 150)
    for (const k of ['pointerdown', 'click', 'keydown', 'resize'] as const) window.addEventListener(k, soon, true)
    look()
    return () => {
      alive = false; ro.disconnect(); clearInterval(t)
      for (const k of ['pointerdown', 'click', 'keydown', 'resize'] as const) window.removeEventListener(k, soon, true)
      void window.api.lyrics.place(null, document.documentElement.dataset.scheme !== 'light')
    }
  }, [show])
  return (
    <div ref={box} data-lyrics-page={show ? 'page' : 'empty'} className="relative flex min-h-0 flex-1 overflow-hidden bg-base">
      {show ? still && <img src={still} alt="" className="absolute left-0 top-0 h-full w-full object-cover object-left-top" /> : children}
    </div>
  )
}
