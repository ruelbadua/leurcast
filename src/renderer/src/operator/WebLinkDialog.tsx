import { useState } from 'react'
import { create } from 'zustand'
import { Globe, Link2 } from 'lucide-react'
import type { Slide } from '@shared/types'
import { normalizeWebUrl, relinkWebSlide, webLabel } from '@shared/web'
import { Modal } from './Panels'
import { computePlayable, useOperator } from './store'
import { usePresentations } from './presentationStore'

/** Which web slide "Edit link" is changing. */
export const useWebLinkTarget = create<{ slide: Slide | null }>(() => ({ slide: null }))

/** Opens "Edit link" for a web slide (from its card menu or the web preview). */
export function openWebLink(slide: Slide): void {
  useWebLinkTarget.setState({ slide })
  useOperator.getState().setDialog('editWebLink')
}

export const webAddressOf = (slide: Slide | null | undefined): string | null => slide?.elements?.find((e) => e.kind === 'web')?.text ?? null

/**
 * Saves a new address on a web slide wherever it lives: the open presentation (one step to undo), or the presentation behind
 * a service item (saved, then the service reloads). When that slide is on screen now, the new page goes live straight away.
 */
export async function saveWebLink(slide: Slide, url: string): Promise<void> {
  const op = useOperator.getState()
  const wasLive = op.live.current?.id === slide.id && !op.live.black
  if (op.mode === 'playlists' && op.playlist) {
    const cut = slide.id.indexOf(':')
    const itemId = Number(slide.id.slice(0, cut))
    const slideKey = slide.id.slice(cut + 1)
    const item = op.playlist.items.find((i) => i.id === itemId)
    if (!item || item.type !== 'presentation' || item.refId === null) throw new Error('This slide is not from a presentation, so its address cannot be changed here.')
    const pres = await window.api.presentations.get(item.refId)
    if (!pres) throw new Error('This presentation no longer exists.')
    if (pres.builtin) throw new Error('Built-in templates are read only. Duplicate it to change the address.')
    const next = relinkWebSlide(pres, slideKey, url)
    if (next === pres) return
    const { id, builtin: _b, createdAt: _c, updatedAt: _u, ...input } = next
    await window.api.presentations.save(id, input)
    if (usePresentations.getState().pres?.id === id) await usePresentations.getState().open(id)
    await useOperator.getState().reloadPlaylist()
  } else {
    const P = usePresentations.getState()
    if (!P.pres || !P.pres.slides.some((s) => s.id === slide.id)) throw new Error('Open the presentation this slide belongs to first.')
    if (P.pres.builtin) throw new Error('Built-in templates are read only. Duplicate it to change the address.')
    P.relinkWeb(slide.id, url)
  }
  if (wasLive) {
    const s = useOperator.getState()
    const fresh = computePlayable(s.mode, s.slides, s.song, s.playlist, s.extraSlides).find((x) => x.id === slide.id)
    if (fresh) s.goLiveSlide(fresh)
  }
}

export function WebLinkDialog() {
  const slide = useWebLinkTarget((t) => t.slide)
  const setDialog = useOperator((s) => s.setDialog)
  const current = webAddressOf(slide) ?? ''
  const [text, setText] = useState(current)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const url = normalizeWebUrl(text)
  const field = 'w-full rounded-lg border border-line bg-base px-3 py-2 text-sm text-ink'
  const submit = async () => {
    if (!slide || !url) { setError('Use a full https address, like https://example.com/page.'); return }
    setBusy(true)
    try { await saveWebLink(slide, url); setDialog(null) } catch (e) { setError((e as Error).message); setBusy(false) }
  }
  return (
    <Modal title="Edit link" width={520}>
      <div className="flex flex-col gap-3 text-xs text-muted" data-web-link>
        <p className="flex items-center gap-1.5"><Globe size={14} aria-hidden className="text-preview" /> Now: <b className="truncate text-ink" title={current}>{current ? webLabel(current) : '—'}</b></p>
        <label className="flex flex-col gap-1">New web address (https)
          <input autoFocus value={text} spellCheck={false} maxLength={500} aria-label="New web address" className={field}
            onFocus={(e) => e.currentTarget.select()} onChange={(e) => { setText(e.target.value); setError(null) }} onKeyDown={(e) => { if (e.key === 'Enter') void submit() }} />
        </label>
        <p>YouTube, Vimeo, Canva, Google Slides, Figma and Loom share links are turned into their player view. If this slide is on screen now, the new page goes live at once.</p>
        {error && <p role="alert" className="text-live">{error}</p>}
        <div className="flex justify-end gap-2">
          <button className="rounded-lg border border-line bg-raised px-3 py-2 text-sm text-ink hover:border-muted" onClick={() => setDialog(null)}>Cancel</button>
          <button disabled={busy || !url || url === current} className="flex items-center gap-1.5 rounded-lg bg-preview px-4 py-2 text-sm font-semibold text-onaccent disabled:opacity-45" onClick={() => void submit()}><Link2 size={14} aria-hidden /> {busy ? 'Saving…' : 'Save link'}</button>
        </div>
      </div>
    </Modal>
  )
}
