import { useT } from './useT'
import { FoldButton } from './SidebarFold'
import { useMemo, useState, type MouseEvent } from 'react'
import { Globe, Image as ImageIcon, ListChecks, Music, Pencil, Plus, RotateCcw, Trash2, X } from 'lucide-react'
import { confirmAsk } from './confirm'
import { allTags, hasTag, tagList } from '@shared/songTags'
import { tagHue } from './SongTags'
import { setSongsBackground } from './bulkBackground'
import { useLyrics } from './lyricsStore'
import { useRowsInView } from './rowsInView'
import { useOperator } from './store'

/**
 * The song library. Click opens a song; Ctrl+Click picks several and Shift+Click a run of them, to give them one background.
 */
export function SongList() {
  const tr = useT()
  const { songs, songQuery, setSongQuery, trash, setTrash, song, openSong, setDialog, deleteSongsById, restoreSongById, purgeSongById, deletedSongs } = useOperator()
  const edit = (id: number) => void openSong(id).then(() => setDialog('songStudio'))
  const remove = async (ids: number[]) => {
    const one = songs.find((s) => s.id === ids[0])
    const what = ids.length === 1 ? (one ? `“${one.title}”` : 'this song') : `${ids.length} songs`
    if (await confirmAsk(`Move ${what} to Deleted songs? Services that use ${ids.length === 1 ? 'it' : 'them'} keep working, and you can bring ${ids.length === 1 ? 'it' : 'them'} back from Deleted.`)) {
      await deleteSongsById(ids); setPicked([])
    }
  }
  const erase = async (ids: number[]) => {
    const n = `${ids.length} songs`
    if (await confirmAsk(`Delete ${n} permanently? They are erased and cannot be restored.`, { title: 'Delete permanently', ok: `Delete ${n} permanently`, danger: true })) { await deletedSongs('purge', ids); setPicked([]) }
  }
  const online = useLyrics((s) => s.open), findOnline = useLyrics((s) => s.show), closeOnline = useLyrics((s) => s.close), typed = songQuery.trim()
  const iconBtn = 'grid h-7 w-7 place-items-center rounded-md text-muted transition hover:bg-base hover:text-ink focus-visible:opacity-100'
  const [picked, setPicked] = useState<number[]>([])
  const [anchor, setAnchor] = useState<number | null>(null)
  const [tag, setTag] = useState('')
  const tags = useMemo(() => allTags(songs).map((name) => ({ name, n: songs.filter((x) => hasTag(x.tags, name)).length })), [songs])
  const shown = useMemo(() => (tag ? songs.filter((s) => hasTag(s.tags, tag)) : songs), [songs, tag])
  const view = useRowsInView(shown, (s) => (tagList(s.tags).length ? 70 : 48))
  const isPicked = useMemo(() => new Set(picked), [picked])
  const sel = picked.length ? picked : song && songs.some((x) => x.id === song.id) ? [song.id] : []
  const click = (e: MouseEvent, id: number) => {
    if (e.shiftKey && anchor !== null) {
      const i = shown.findIndex((s) => s.id === anchor), j = shown.findIndex((s) => s.id === id)
      if (i >= 0 && j >= 0) { setPicked(shown.slice(Math.min(i, j), Math.max(i, j) + 1).map((s) => s.id)); return }
    }
    if (e.ctrlKey || e.metaKey) {
      // The open song counts as picked when the first Ctrl+Click adds another.
      setPicked((p) => { const base = p.length === 0 && song && song.id !== id ? [song.id] : p; return base.includes(id) ? base.filter((x) => x !== id) : [...base, id] })
      setAnchor(id); return
    }
    setPicked([]); setAnchor(id)
    void openSong(id)
  }
  return (
    <section aria-label="Songs" className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-col gap-2 p-2">
        <div className="flex items-center gap-1.5">
          <FoldButton className="-ml-0.5" />
          <input id="song-search" type="search" value={songQuery} onChange={(e) => setSongQuery(e.target.value)}
            placeholder={tr('ui.searchSongs')} aria-label="Search songs"
            className="min-w-0 flex-1 rounded-sm border border-line bg-base px-2 py-1.5 text-sm text-ink" />
        </div>
        {!trash && <button type="button" data-online-lyrics aria-pressed={online} onClick={() => (online && !typed ? closeOnline() : findOnline(typed || undefined))} title="Look up the words of a song on the web and bring them in"
          className={`flex min-w-0 items-center justify-center gap-1.5 rounded-sm border px-2 py-1.5 text-xs font-semibold ${online ? 'border-preview text-ink' : 'border-line text-ink hover:border-preview'}`}>
          <Globe size={14} aria-hidden className="shrink-0" style={{ color: 'var(--ic-blue)' }} /> <span className="truncate">{typed ? `Search online for “${typed}”` : tr('ui.findLyrics')}</span>
        </button>}
        {tags.length > 0 && (
          <select aria-label="Show songs with the tag" value={tag} onChange={(e) => setTag(e.target.value)} className="rounded-sm border border-line bg-base px-2 py-1.5 text-xs text-ink">
            <option value="">Every tag ({songs.length})</option>
            {tags.map((t) => <option key={t.name} value={t.name}>{t.name} ({t.n})</option>)}
          </select>
        )}
        <div className="flex gap-2">
          <button data-part="new-song" onClick={() => setDialog('newSong')} className="flex flex-1 items-center justify-center gap-1.5 rounded-sm bg-preview px-2 py-1.5 text-xs font-semibold text-onaccent">
            <Plus size={14} className="shrink-0" /> <span className="truncate">{tr('ui.newSong')}</span>
          </button>
          <button onClick={() => { setPicked([]); setTrash(!trash) }} aria-pressed={trash} title="Show deleted songs"
            className={`flex items-center gap-1.5 rounded-sm border px-2 py-1.5 text-xs ${trash ? 'border-warn text-warn' : 'border-line text-muted hover:text-ink'}`}>
            <Trash2 size={14} className="shrink-0" /> {tr('ui.deleted')}
          </button>
          {!trash && <button type="button" data-check-songs onClick={() => setDialog('checkSongs')} aria-label="Check songs" title="Check songs: find chords and “repeat” notes that the audience would see as words"
            className="flex items-center rounded-sm border border-line px-2 py-1.5 text-muted hover:text-ink"><ListChecks size={14} aria-hidden /></button>}
        </div>
      </div>
      <ul ref={view.ref} onScroll={view.onScroll} className="min-h-0 flex-1 overflow-auto px-2 pb-2" aria-multiselectable>
        {view.before > 0 && <li aria-hidden style={{ height: view.before }} />}
        {view.rows.map((s, i) => {
          const on = isPicked.has(s.id), height = view.height(s)
          return (
            <li key={s.id} data-help="song-row" className={`group relative ${height ? 'overflow-hidden' : ''}`} style={{ height }} aria-setsize={shown.length} aria-posinset={view.first + i + 1}>
              <button onClick={(e) => click(e, s.id)} onDoubleClick={() => void openSong(s.id).then(() => setDialog('songStudio'))} aria-current={song?.id === s.id} aria-selected={on}
                title="Click to open · double-click for the song editor · Ctrl+Click to pick several · Shift+Click to pick a run"
                className={`flex w-full items-start gap-2 rounded-sm py-1.5 pl-2 pr-16 text-left ${on ? 'bg-preview/15 ring-1 ring-inset ring-preview/60' : song?.id === s.id ? 'bg-raised' : 'hover:bg-raised/60'}`}>
                <Music size={15} aria-hidden className="mt-0.5 shrink-0" style={{ color: 'var(--ic-green)' }} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm">{s.title}</span>
                  <span className="block truncate text-xs text-muted">{s.author || 'No author'} · {s.slideCount} slide{s.slideCount === 1 ? '' : 's'}</span>
                  {tagList(s.tags).length > 0 && (
                    <span className="mt-1 flex flex-wrap gap-1">{tagList(s.tags).slice(0, 3).map((t) => <span key={t} className={`rounded-full px-1.5 text-[10px] font-semibold ${tagHue(t)}`}>{t}</span>)}</span>
                  )}
                </span>
              </button>
              <span className={`absolute right-1 top-1 flex items-center gap-0.5 rounded-md bg-panel/90 shadow-xs transition-opacity ${song?.id === s.id ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'}`}>
                {trash ? (<>
                  <button className={iconBtn} aria-label={`Restore ${s.title}`} title="Restore this song" onClick={() => void restoreSongById(s.id)}><RotateCcw size={14} aria-hidden /></button>
                  <button className={`${iconBtn} hover:text-live`} data-purge aria-label={`Delete ${s.title} permanently`} title="Delete permanently (cannot be undone)" onClick={async () => {
                    if (await confirmAsk(`Delete “${s.title}” permanently? It is erased and cannot be restored.`, { title: 'Delete permanently', ok: 'Delete permanently', danger: true })) void purgeSongById(s.id)
                  }}><Trash2 size={14} aria-hidden /></button>
                </>) : (
                  <>
                    <button className={iconBtn} aria-label={`Edit ${s.title}`} title="Edit this song (the song editor)" onClick={() => edit(s.id)}><Pencil size={14} aria-hidden /></button>
                    <button className={`${iconBtn} hover:text-live`} aria-label={`Delete ${s.title}`} title="Delete this song (moves it to Deleted songs)" onClick={() => void remove([s.id])}><Trash2 size={14} aria-hidden /></button>
                  </>
                )}
              </span>
            </li>
          )
        })}
        {view.after > 0 && <li aria-hidden style={{ height: view.after }} />}
        {tag && shown.length === 0 && songs.length > 0 && <li className="px-2 py-3 text-xs text-muted">No song has the tag “{tag}”.</li>}
        {songs.length === 0 && (
          <li className="px-2 py-3 text-xs text-muted">
            {songQuery ? `No ${trash ? 'deleted ' : ''}songs match “${songQuery}”.`
              : trash ? 'No deleted songs.' : 'No songs yet. Choose New song and paste your lyrics.'}
          </li>
        )}
      </ul>
      {/* Round 42: the bar also shows for ONE song (the open one), so Delete and Background… are there without Ctrl+Click. */}
      {trash && songs.length > 0 && (
        <div role="toolbar" aria-label="Deleted songs" data-deleted-actions className="mx-2 mb-2 flex flex-wrap items-center gap-2 rounded-lg border border-line bg-panel p-2 text-xs shadow-pop">
          <span className="min-w-0 truncate text-muted">{picked.length ? `${picked.length} selected` : `${shown.length} deleted`}</span>
          {picked.length === 0 ? <button className="ml-auto rounded-md border border-line px-2.5 py-1 text-ink hover:border-muted" onClick={() => setPicked(shown.map((s) => s.id))}>Select all</button> : <>
            <button className="ml-auto flex items-center gap-1 rounded-md bg-preview px-2.5 py-1 font-semibold text-onaccent" onClick={() => void deletedSongs('restore', picked).then(() => setPicked([]))}><RotateCcw size={12} aria-hidden /> Restore</button>
            <button className="flex items-center gap-1 rounded-md border border-line px-2 py-1 text-live hover:border-live" onClick={() => void erase(picked)}><Trash2 size={12} aria-hidden /> Delete permanently</button>
            <button aria-label="Clear picks" className="rounded-md px-1.5 py-1 text-muted hover:text-ink" onClick={() => setPicked([])}><X size={13} /></button>
          </>}
        </div>
      )}
      {sel.length > 0 && !trash && (
        <div role="toolbar" aria-label="Selected songs" data-song-actions className="mx-2 mb-2 flex flex-wrap items-center gap-2 rounded-lg border border-line bg-panel p-2 text-xs shadow-pop">
          <span className="min-w-0 truncate text-muted">{sel.length === 1 ? `1 selected${picked.length ? '' : `: ${song?.title ?? ''}`}` : `${sel.length} selected`}</span>
          <button className="ml-auto flex items-center gap-1 rounded-md bg-preview px-2.5 py-1 font-semibold text-onaccent" onClick={() => void setSongsBackground(sel).then(() => setPicked([]))}><ImageIcon size={12} aria-hidden /> Background…</button>
          <button className="flex items-center gap-1 rounded-md border border-line px-2 py-1 text-live hover:border-live" data-song-delete onClick={() => void remove(sel)}><Trash2 size={12} aria-hidden /> Delete</button>
          {picked.length > 0 && <button aria-label="Clear picks" className="rounded-md px-1.5 py-1 text-muted hover:text-ink" onClick={() => setPicked([])}><X size={13} /></button>}
        </div>
      )}
    </section>
  )
}
