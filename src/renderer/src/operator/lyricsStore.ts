import { create } from 'zustand'
import { joinChords } from '@shared/chordLines'
import type { ReadResult } from '@shared/lyricsImport'
import { cleanLyrics, isResultsPage, isSearchEngine, NO_PAGE, titleFrom, type LyricsPage, type SearchEngine } from '@shared/lyricsSearch'
import { useOperator } from './store'

/** Round 181: the online lyrics panel in Songs. `side`: beside the songs, `wide`: over the whole slide area, `folded`: a slim strip. */
export type PanelSize = 'side' | 'wide' | 'folded'
export const LYRICS_W = { min: 340, usual: 480, max: 1100 }
/** Words brought in from a page or the clipboard, waiting in the import window. Nothing is saved until the operator says so. */
export interface SongDraft { title: string; author: string; copyright: string; ccli: string; lyrics: string; from: string; doubts: string[] }

const KEY = 'leurcast.lyricsPanel'
interface Kept { width: number; engine: SearchEngine; ads: boolean; auto: boolean }
const saved = (): Kept => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as { width?: unknown; engine?: unknown; ads?: unknown; auto?: unknown }
    return { width: typeof v.width === 'number' && v.width >= LYRICS_W.min && v.width <= LYRICS_W.max ? v.width : LYRICS_W.usual, engine: isSearchEngine(v.engine) ? v.engine : 'google', ads: v.ads !== false, auto: v.auto !== false }
  } catch { return { width: LYRICS_W.usual, engine: 'google', ads: true, auto: true } }
}
let wired = false
/** Heard from the first time the panel opens, also while another page of LeurCast is in front. */
function wire(): void {
  if (wired) return
  wired = true
  void window.api.lyrics.options({ ads: useLyrics.getState().ads, auto: useLyrics.getState().auto })
  window.api.lyrics.onPage((page) => { if (useLyrics.getState().open) useLyrics.setState({ page }) })
  window.api.lyrics.onPicked((t) => useLyrics.getState().bring(t, 'page'))
  window.api.lyrics.onRead((r) => took(r))
  window.api.lyrics.onWaiting((on) => useLyrics.setState({ work: on ? 'wait' : null, say: null }))
}
/** What was found on the page goes to the import window; what was not found is said in the panel. */
function took(r: ReadResult): void {
  if (!useLyrics.getState().open) return
  if (!r.ok) { useLyrics.setState({ work: null, say: { text: r.why, bad: true } }); return }
  const s = r.song
  useLyrics.setState({ work: null, say: null, draft: { title: s.title || titleFrom(useLyrics.getState().asked), author: s.author, copyright: s.copyright, ccli: s.ccli, lyrics: s.text, from: s.url, doubts: s.doubts } })
  useOperator.getState().setDialog('importSong')
}
interface LyricsUi {
  /** "Import this song": waiting for a result to be opened, or reading the page. */
  work: 'wait' | 'read' | null
  /** Finds the song on the open page and shows it for checking; on the results it waits for the one that is opened next. */
  importSong: () => void
  stopWaiting: () => void
  /** An empty import window, to type or paste the words. */
  byHand: () => void
  open: boolean; size: PanelSize; width: number; engine: SearchEngine; query: string
  /** What the shown results are for: a title to start the new song from. */
  asked: string
  page: LyricsPage
  say: { text: string; bad: boolean } | null
  draft: SongDraft | null
  /** Round 190: advertisements left out (`ads`), and the song read as soon as a result is opened (`auto`). */
  ads: boolean; auto: boolean
  keep: (p: Partial<Kept>) => void
  /** Opens the panel; with words, it searches for them at once. */
  show: (query?: string) => void
  search: (query?: string, engine?: SearchEngine) => void
  close: () => void
  /** Selected or copied words become a draft in the import window. */
  bring: (raw: string, from: 'page' | 'copied') => void
}
export const useLyrics = create<LyricsUi>((set, get) => ({
  open: false, size: 'side', ...saved(), query: '', asked: '', page: NO_PAGE, say: null, draft: null, work: null,
  importSong: () => {
    const { page, work } = get()
    if (work === 'read' || !page.ready) return
    if (isResultsPage(page.url)) { set({ work: 'wait', say: null }); void window.api.lyrics.wait(true); return }
    set({ work: 'read', say: null })
    window.api.lyrics.read().then(took).catch(() => took({ ok: false, why: 'The page could not be read. Drag over the words and press “Use selected text”.' }))
  },
  stopWaiting: () => { set({ work: null }); void window.api.lyrics.wait(false) },
  byHand: () => {
    set({ say: null, draft: { title: titleFrom(get().asked), author: '', copyright: '', ccli: '', lyrics: '', from: '', doubts: [] } })
    useOperator.getState().setDialog('importSong')
  },
  keep: (p) => { set(p); try { localStorage.setItem(KEY, JSON.stringify({ width: get().width, engine: get().engine, ads: get().ads, auto: get().auto })) } catch { /* not remembered */ }
    if (p.ads !== undefined || p.auto !== undefined) void window.api.lyrics.options({ ads: get().ads, auto: get().auto })
  },
  show: (query) => {
    wire()
    const q = query?.trim()
    set({ open: true, size: get().size === 'folded' ? 'side' : get().size, say: null, ...(q ? { query: q } : {}) })
    if (q && (q !== get().asked || !get().page.url)) get().search(q)
  },
  search: (query = get().query, engine = get().engine) => {
    const q = query.trim()
    if (!q) { set({ say: { text: 'Type a title, an artist or a few words of the song first.', bad: true } }); return }
    if (engine !== get().engine) get().keep({ engine })
    set({ query: q, asked: q, say: null, work: null, page: { ...get().page, loading: true, problem: null } })
    void window.api.lyrics.search(engine, q)
  },
  close: () => { set({ open: false, size: 'side', page: NO_PAGE, asked: '', say: null, work: null }); void window.api.lyrics.close() },
  bring: (raw, from) => {
    const chords = joinChords(raw), c = cleanLyrics(chords.text)
    if (!c.text) { set({ say: { text: from === 'page' ? 'No words are selected on the page. Drag over the lyrics first. If the page does not let you select them, open it in your own browser or try another result.' : 'Nothing with words has been copied yet. Copy the lyrics first.', bad: true } }); return }
    set({ say: null, draft: { title: titleFrom(get().asked), author: c.author, copyright: c.copyright, ccli: c.ccli, lyrics: c.text, from: from === 'page' ? get().page.url : '', doubts: chords.rough ? ['The spaces that say where the chords belong are missing. Check them in the chord editor after importing.'] : [] } })
    useOperator.getState().setDialog('importSong')
  }
}))
