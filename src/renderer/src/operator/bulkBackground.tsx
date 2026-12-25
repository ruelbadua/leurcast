import { useEffect, useState } from 'react'
import { create } from 'zustand'
import { ImageIcon } from 'lucide-react'
import type { BackgroundMedia, SongFull, SongInput } from '@shared/types'
import { BackgroundPicker } from './BackgroundPicker'
import { Modal } from './Panels'
import { useOperator } from './store'
import { ownBackgroundSlides } from '@shared/songBackground'

/** Round 166: an extra choice under the picker (a tick box), such as "also on the slides that have their own background". */
interface Extra { label: string; on: boolean; note?: string }
interface Ask { title: string; what: string; initial: BackgroundMedia | null; extra?: Extra; resolve: (r: { media: BackgroundMedia | null; extra: boolean } | undefined) => void }
const useAsk = create<{ ask: Ask | null }>(() => ({ ask: null }))

/**
 * Asks for one background (a picture, a video or a motion loop, with how much to darken it) for several things at once.
 * Resolves the background, null for "no background", or undefined when cancelled.
 */
export function askBackground(o: { title: string; what: string; initial?: BackgroundMedia | null }): Promise<BackgroundMedia | null | undefined> {
  return askBackgroundWith(o).then((r) => (r ? r.media : undefined))
}

/** The same, with an extra tick box; resolves the background and whether the box was ticked. */
export function askBackgroundWith(o: { title: string; what: string; initial?: BackgroundMedia | null; extra?: Extra }): Promise<{ media: BackgroundMedia | null; extra: boolean } | undefined> {
  return new Promise((resolve) => {
    useAsk.getState().ask?.resolve(undefined)
    useAsk.setState({ ask: { title: o.title, what: o.what, initial: o.initial ?? null, extra: o.extra, resolve } })
  })
}

export function BulkBackgroundHost() {
  const ask = useAsk((s) => s.ask)
  const [media, setMedia] = useState<BackgroundMedia | null>(null)
  const [extra, setExtra] = useState(false)
  useEffect(() => { if (ask) { setMedia(ask.initial); setExtra(ask.extra?.on ?? false) } }, [ask])
  if (!ask) return null
  const done = (v: BackgroundMedia | null | undefined) => { useAsk.setState({ ask: null }); ask.resolve(v === undefined ? undefined : { media: v, extra }) }
  return (
    <Modal title={ask.title} width={560} onClose={() => done(undefined)}>
      <div className="flex flex-col gap-4">
        <p className="flex items-start gap-2 text-sm text-muted"><ImageIcon size={16} aria-hidden className="mt-0.5 shrink-0 text-preview" /><span>{ask.what}</span></p>
        <BackgroundPicker value={media} onChange={setMedia} />
        {ask.extra && (
          <label className="flex items-start gap-2 rounded-lg border border-line bg-base/40 p-2.5 text-sm text-ink">
            <input type="checkbox" data-bg-all-slides className="mt-0.5" checked={extra} onChange={(e) => setExtra(e.target.checked)} />
            <span>{ask.extra.label}{ask.extra.note && <span className="mt-0.5 block text-xs text-muted">{ask.extra.note}</span>}</span>
          </label>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <button className="mr-auto rounded-lg border border-line bg-raised px-3 py-2 text-xs text-ink hover:border-muted" onClick={() => done(null)} title="Take the background away again">Remove background</button>
          <button className="rounded-lg border border-line bg-raised px-3 py-2 text-xs text-ink hover:border-muted" onClick={() => done(undefined)}>Cancel</button>
          <button className="rounded-lg bg-preview px-4 py-2 text-xs font-semibold text-onaccent disabled:opacity-45" disabled={!media} onClick={() => done(media)}>Apply</button>
        </div>
      </div>
    </Modal>
  )
}

/** A saved song as what saving needs (everything but its id and dates). */
const inputOf = (s: SongFull): SongInput => {
  const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = s as SongFull & Record<string, unknown>
  return rest as unknown as SongInput
}

/**
 * Gives several songs in the library the same background (Songs › the selected bar › Background…).
 * Round 166: a slide with its own background covers the song's, so on a song whose slides all have one (the song editor's
 * "All slides…", or an import) Apply changed nothing that could be seen, and the button looked dead. The dialog now says how many
 * slides have their own background and offers to put this one on them too (ticked when every slide has one); it starts on the
 * song's current background; and the open song's waiting edits are saved first, so they cannot overwrite the new background.
 */
export async function setSongsBackground(ids: number[]): Promise<void> {
  const s = useOperator.getState()
  await s.saveSongNow()
  const songs: SongFull[] = []
  for (const id of ids) { try { const f = await window.api.songs.get(id); if (f) songs.push(f) } catch { /* left out; reported below if it cannot be saved */ } }
  if (songs.length === 0) { s.setNotice('Those songs could not be read. Try again, or open the song and use Background in its editor.'); return }
  const { own, total } = ownBackgroundSlides(songs)
  const many = songs.length > 1
  const extra = own > 0 ? {
    label: own === total ? `Also on ${own === 1 ? 'its slide' : `all ${own} slides`} (${many ? 'every slide has' : own === 1 ? 'it has' : 'they all have'} a background of ${own === 1 ? 'its' : 'their'} own)` : `Also on the ${own} of ${total} slides that have a background of their own`,
    note: own === total ? 'Without this the change would not show: a slide’s own background covers the song’s.' : 'Leave it off to keep those slides’ own pictures.',
    on: own === total
  } : undefined
  const r = await askBackgroundWith({
    title: `Background for ${songs.length} song${many ? 's' : ''}${many ? '' : `: ${songs[0].title}`}`,
    what: 'Every slide of these songs shows this background, wherever the songs are used.' + (own > 0 ? '' : ' A slide that gets its own picture later keeps it.'),
    initial: many ? null : songs[0].backgroundMedia,
    extra
  })
  if (r === undefined) return
  const { media: m, extra: all } = r
  let done = 0, cleared = 0
  for (const full of songs) {
    try {
      const input = inputOf(full)
      if (all) input.sections = input.sections.map((sec) => ({ ...sec, slides: sec.slides.map((sl) => { if (sl.media === undefined || sl.media === null) return sl; cleared++; return { ...sl, media: null } }) }))
      await window.api.songs.save(full.id, { ...input, backgroundMedia: m })
      done++
    } catch (e) { s.setNotice(`Could not change “${full.title}”: ${(e as Error).message}`) }
  }
  await s.loadSongs()
  const open = useOperator.getState().song
  if (open && ids.includes(open.id)) await useOperator.getState().openSong(open.id)
  if (!done) return
  const songsTxt = `${done} song${done === 1 ? '' : 's'}`
  const kept = all ? 0 : own
  s.showInfo((m ? `Background set on ${songsTxt}` : `Background removed from ${songsTxt}`) + (cleared ? `, also on ${cleared} slide${cleared === 1 ? '' : 's'}` : '') + (kept ? `; ${kept} slide${kept === 1 ? '' : 's'} keep${kept === 1 ? 's' : ''} ${kept === 1 ? 'its' : 'their'} own` : ''))
}

/** Gives several service items the same background, for this service only. */
export async function setItemsBackgroundAsk(ids: number[]): Promise<void> {
  const m = await askBackground({ title: `Background for ${ids.length} item${ids.length === 1 ? '' : 's'}`, what: 'Every slide of the picked songs, Scripture, presentations and text slides shows this background in this service. The songs and presentations in your library are not changed.' })
  if (m === undefined) return
  await useOperator.getState().setItemsBackground(ids, m)
}
