import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, ListPlus, Presentation } from 'lucide-react'
import type { NewItem, PlaylistSummary, PresentationSummary, PresSlide } from '@shared/types'
import { FloatingMenu, MenuDivider, MenuIcon, MenuLabel, menuItem, type MenuAnchor } from './FloatingMenu'
import { usePresentations } from './presentationStore'
import { useOperator } from './store'

/** What a right-clicked thing becomes: an item in a playlist, and a slide (made fresh each time) in a presentation. */
export interface AddToTarget { name: string; item: NewItem; slide: () => PresSlide }

/** Adds to any playlist, open or not; the open one is reloaded so the new item shows at once. */
export async function addToPlaylist(playlistId: number, t: AddToTarget, playlistName: string): Promise<void> {
  const op = useOperator.getState()
  try {
    await window.api.playlists.addItem(playlistId, t.item)
    if (op.playlist?.id === playlistId) await op.reloadPlaylist()
    op.showInfo(`“${t.name}” added to ${playlistName}`)
  } catch (e) { op.setNotice(`Could not add “${t.name}”: ${(e as Error).message}`) }
}

/** Adds a slide at the end of any presentation; the open one goes through its editor (undo, autosave). */
export async function addToPresentation(presentationId: number, t: AddToTarget, title: string): Promise<void> {
  const op = useOperator.getState()
  const P = usePresentations.getState()
  try {
    if (P.pres?.id === presentationId) {
      if (P.pres.builtin) { op.setNotice('Built-in templates are read only. Duplicate it first.'); return }
      P.addSlides([t.slide()])
    } else {
      const p = await window.api.presentations.get(presentationId)
      if (!p) { op.setNotice('That presentation no longer exists.'); return }
      if (p.builtin) { op.setNotice('Built-in templates are read only. Duplicate it first.'); return }
      const { id, builtin: _b, createdAt: _c, updatedAt: _u, ...input } = p
      await window.api.presentations.save(id, { ...input, slides: [...input.slides, t.slide()] })
    }
    op.showInfo(`“${t.name}” added to ${title}`)
  } catch (e) { op.setNotice(`Could not add “${t.name}”: ${(e as Error).message}`) }
}

/**
 * Round 45: the right-click menu of a motion loop or a media file: add it to the open playlist or presentation in one click, or pick
 * any other playlist or presentation from a list. `extra`: the thing's own items (Preview, Customise, Rename…), shown first.
 */
export function AddToMenu({ anchor, target, onClose, extra }: { anchor: MenuAnchor; target: AddToTarget; onClose: () => void; extra?: React.ReactNode }) {
  const [view, setView] = useState<'main' | 'playlists' | 'presentations'>('main')
  const [playlists, setPlaylists] = useState<PlaylistSummary[] | null>(null)
  const [pres, setPres] = useState<PresentationSummary[] | null>(null)
  const openList = useOperator((s) => s.playlist)
  const openPres = usePresentations((s) => s.pres)
  useEffect(() => {
    if (view === 'playlists' && !playlists) void window.api.playlists.list(false).then(setPlaylists).catch(() => setPlaylists([]))
    if (view === 'presentations' && !pres) void window.api.presentations.list({ query: '', templates: false, trashed: false }).then((l) => setPres(l.filter((p) => !p.builtin))).catch(() => setPres([]))
  }, [view]) // eslint-disable-line react-hooks/exhaustive-deps
  const done = (f: () => Promise<void>) => { onClose(); void f() }
  const back = <button role="menuitem" className={menuItem} onClick={() => setView('main')}><MenuIcon><ChevronLeft size={15} aria-hidden /></MenuIcon> Back</button>
  return (
    <FloatingMenu anchor={anchor} onClose={onClose} label={target.name} width={260}>
      <div data-add-to-menu={view}>
        {view === 'main' && <>
          {extra}{extra && <MenuDivider />}
          <MenuLabel>Add “{target.name}”</MenuLabel>
          {openList && <button role="menuitem" className={menuItem} data-add-open-playlist onClick={() => done(() => addToPlaylist(openList.id, target, openList.name))}>
            <MenuIcon><ListPlus size={15} aria-hidden /></MenuIcon><span className="min-w-0 flex-1 truncate">To this playlist: <b>{openList.name}</b></span></button>}
          {openPres && !openPres.builtin && <button role="menuitem" className={menuItem} data-add-open-presentation onClick={() => done(() => addToPresentation(openPres.id, target, openPres.title))}>
            <MenuIcon><Presentation size={15} aria-hidden /></MenuIcon><span className="min-w-0 flex-1 truncate">To this presentation: <b>{openPres.title}</b></span></button>}
          <button role="menuitem" className={menuItem} data-add-to-playlist onClick={() => setView('playlists')}><MenuIcon><ListPlus size={15} aria-hidden /></MenuIcon><span className="flex-1">Add to a playlist</span><ChevronRight size={14} aria-hidden className="text-muted" /></button>
          <button role="menuitem" className={menuItem} data-add-to-presentation onClick={() => setView('presentations')}><MenuIcon><Presentation size={15} aria-hidden /></MenuIcon><span className="flex-1">Add to a presentation</span><ChevronRight size={14} aria-hidden className="text-muted" /></button>
        </>}
        {view === 'playlists' && <>
          {back}<MenuLabel>Playlists</MenuLabel>
          <div className="flex max-h-72 flex-col gap-0.5 overflow-y-auto">
            {playlists === null ? <p className="px-2.5 py-2 text-xs text-muted">Loading…</p> : playlists.length === 0 ? <p className="px-2.5 py-2 text-xs text-muted">No playlists yet.</p>
              : playlists.map((p) => <button key={p.id} role="menuitem" className={menuItem} data-playlist-choice={p.id} onClick={() => done(() => addToPlaylist(p.id, target, p.name))}><span className="min-w-0 flex-1 truncate">{p.name}</span><span className="text-xs text-muted">{p.itemCount}</span></button>)}
          </div>
        </>}
        {view === 'presentations' && <>
          {back}<MenuLabel>Presentations</MenuLabel>
          <div className="flex max-h-72 flex-col gap-0.5 overflow-y-auto">
            {pres === null ? <p className="px-2.5 py-2 text-xs text-muted">Loading…</p> : pres.length === 0 ? <p className="px-2.5 py-2 text-xs text-muted">No presentations yet.</p>
              : pres.map((p) => <button key={p.id} role="menuitem" className={menuItem} data-presentation-choice={p.id} onClick={() => done(() => addToPresentation(p.id, target, p.title))}><span className="min-w-0 flex-1 truncate">{p.title}</span><span className="text-xs text-muted">{p.slideCount}</span></button>)}
          </div>
        </>}
      </div>
    </FloatingMenu>
  )
}
