import { create } from 'zustand'
import { cleanLyrics, isSearchEngine, NO_PAGE, titleFrom, type LyricsPage, type SearchEngine } from '@shared/lyricsSearch'
import { useOperator } from './store'

/** Round 181: the online lyrics panel in Songs. `side`: beside the songs, `wide`: over the whole slide area, `folded`: a slim strip. */
export type PanelSize = 'side' | 'wide' | 'folded'
export const LYRICS_W = { min: 340, usual: 480, max: 1100 }
/** Words brought in from a page or the clipboard, waiting in the New song window. Nothing is saved until the operator says so. */
export interface SongDraft { title: string; author: string; lyrics: string; from: string }

const KEY = 'leurcast.lyricsPanel'
const saved = (): { width: number; engine: SearchEngine } => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as { width?: unknown; engine?: unknown }
    return { width: typeof v.width === 'number' && v.width >= LYRICS_W.min && v.width <= LYRICS_W.max ? v.width : LYRICS_W.usual, engine: isSearchEngine(v.engine) ? v.engine : 'google' }
  } catch { return { width: LYRICS_W.usual, engine: 'google' } }
}
let wired = false
/** Heard from the first time the panel opens, also while another page of LeurCast is in front. */
function wire(): void {
  if (wired) return
  wired = true
  window.api.lyrics.onPage((page) => { if (useLyrics.getState().open) useLyrics.setState({ page }) })
  window.api.lyrics.onPicked((t) => useLyrics.getState().bring(t, 'page'))
}
interface LyricsUi {
  open: boolean; size: PanelSize; width: number; engine: SearchEngine; query: string
  /** What the shown results are for: a title to start the new song from. */
  asked: string
  page: LyricsPage
  say: { text: string; bad: boolean } | null
  draft: SongDraft | null
  keep: (p: Partial<{ width: number; engine: SearchEngine }>) => void
  /** Opens the panel; with words, it searches for them at once. */
  show: (query?: string) => void
  search: (query?: string, engine?: SearchEngine) => void
  close: () => void
  /** Selected or copied words become a draft in the New song window. */
  bring: (raw: string, from: 'page' | 'copied') => void
}
export const useLyrics = create<LyricsUi>((set, get) => ({
  open: false, size: 'side', ...saved(), query: '', asked: '', page: NO_PAGE, say: null, draft: null,
  keep: (p) => { set(p); try { localStorage.setItem(KEY, JSON.stringify({ width: get().width, engine: get().engine })) } catch { /* not remembered */ } },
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
    set({ query: q, asked: q, say: null, page: { ...get().page, loading: true, problem: null } })
    void window.api.lyrics.search(engine, q)
  },
  close: () => { set({ open: false, size: 'side', page: NO_PAGE, asked: '', say: null }); void window.api.lyrics.close() },
  bring: (raw, from) => {
    const c = cleanLyrics(raw)
    if (!c.text) { set({ say: { text: from === 'page' ? 'No words are selected on the page. Drag over the lyrics first. If the page does not let you select them, open it in your own browser or try another result.' : 'Nothing with words has been copied yet. Copy the lyrics first.', bad: true } }); return }
    set({ say: null, draft: { title: titleFrom(get().asked), author: c.author, lyrics: c.text, from: from === 'page' ? get().page.url : '' } })
    useOperator.getState().setDialog('newSong')
  }
}))
