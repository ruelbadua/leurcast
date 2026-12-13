import { useEffect, useState } from 'react'
import { FolderOpen, Trash2 } from 'lucide-react'
import type { FontFile } from '@shared/fonts'
import { Modal } from './Panels'
import { confirmAsk } from './confirm'

type Pick = { token: string; fileName: string; size: number; guess: { family: string; weight: number; style: 'normal' | 'italic' }; from?: 'file' | 'name'; faces?: Face[] }
type Face = { index: number; family: string; weight: number; style: 'normal' | 'italic'; fullName?: string }
const WEIGHTS: [number, string][] = [[100, 'Thin'], [200, 'Extra light'], [300, 'Light'], [400, 'Regular'], [500, 'Medium'], [600, 'Semibold'], [700, 'Bold'], [800, 'Extra bold'], [900, 'Black']]

/**
 * Round 64: adds a font file of the operator's own (TTF, OTF, WOFF or WOFF2) to LeurCast's font library, so it can be used on every
 * screen without installing it. The tick says its licence allows sharing: only then does it travel inside exported countdown
 * designs. Lists the fonts added this way, each with a way to remove it.
 */
export function AddFontDialog({ onClose, onAdded }: { onClose: () => void; onAdded?: (family: string) => void }) {
  const [pick, setPick] = useState<Pick | null>(null)
  const [family, setFamily] = useState('')
  const [weight, setWeight] = useState(400)
  const [italic, setItalic] = useState(false)
  const [share, setShare] = useState(false)
  const [ticked, setTicked] = useState<number[]>([]) // Round 67: the fonts ticked in a collection
  const [done, setDone] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [own, setOwn] = useState<FontFile[]>([])
  useEffect(() => {
    const apply = (l: FontFile[] | null | undefined) => setOwn((l ?? []).filter((f) => f.own))
    void window.api.fonts?.list().then(apply).catch(() => undefined)
    return window.api.fonts?.onChanged(apply)
  }, [])
  const choose = async () => {
    setError(null)
    try {
      const p = await window.api.fonts.pickOwn()
      if (!p) return
      setPick(p); setFamily(p.guess.family); setWeight(p.guess.weight); setItalic(p.guess.style === 'italic'); setShare(false)
      setTicked(p.faces?.length ? [p.faces[0].index] : []); setDone(null)
    } catch (e) { setError((e as Error).message) }
  }
  /** Follows the one ticked font with the name, weight and style fields (they can still be changed before adding). */
  const tick = (i: number, on: boolean) => {
    const next = on ? [...new Set([...ticked, i])].sort((a, b) => a - b) : ticked.filter((x) => x !== i)
    setTicked(next)
    const f = next.length === 1 ? pick?.faces?.find((x) => x.index === next[0]) : null
    if (f) { setFamily(f.family); setWeight(f.weight); setItalic(f.style === 'italic') }
  }
  const add = async () => {
    if (!pick) return
    setBusy(true); setError(null); setDone(null)
    const clean = (e: unknown): string => (e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
    try {
      if (pick.faces?.length && ticked.length > 1) {
        // Several fonts out of one collection: each keeps the name, weight and style written in the file.
        const added: string[] = []; const failed: string[] = []
        for (const i of ticked) {
          const face = pick.faces.find((x) => x.index === i)
          if (!face) continue
          const name = face.fullName || `${face.family} ${face.weight}`
          try { await window.api.fonts.addOwn(pick.token, { family: face.family, weight: face.weight, style: face.style, share, index: i }); added.push(name) } catch (e) { failed.push(`${name}: ${clean(e)}`) }
        }
        if (failed.length) setError(failed.join(' · '))
        if (added.length) { setDone(`Added ${added.length} font${added.length === 1 ? '' : 's'}: ${added.join(', ')}.`); onAdded?.(pick.faces.find((x) => x.index === ticked[0])?.family ?? '') }
        if (!failed.length) setPick(null)
        return
      }
      const index = pick.faces?.length ? ticked[0] : undefined
      const f = await window.api.fonts.addOwn(pick.token, { family, weight, style: italic ? 'italic' : 'normal', share, ...(index !== undefined ? { index } : {}) })
      setPick(null)
      onAdded?.(f.family)
    } catch (e) { setError(clean(e)) } finally { setBusy(false) }
  }
  const field = 'rounded-lg border border-line bg-base px-2.5 py-1.5 text-sm text-ink'
  const multi = !!pick?.faces?.length && ticked.length > 1
  return (
    <Modal title="Add a font file" width={480} onClose={onClose}>
      <div className="flex flex-col gap-3 text-sm" data-add-font>
        <p className="text-xs text-muted">A font file of your own (TTF, OTF, WOFF or WOFF2, up to 5 MB, or any of the fonts in a TTC or OTC collection) is kept by LeurCast and shown on every screen, the stage display and the stream page, without installing it on this computer. Add one file per weight and style.</p>
        {!pick && <button className="flex items-center gap-2 self-start rounded-lg bg-preview px-3 py-2 text-sm font-semibold text-onaccent" onClick={() => void choose()}><FolderOpen size={14} aria-hidden /> Choose a font file…</button>}
        {pick && (
          <div className="flex flex-col gap-2 rounded-xl border border-line bg-raised p-3">
            <span className="truncate text-xs text-muted" title={pick.fileName}>{pick.fileName} · {Math.max(1, Math.round(pick.size / 1024))} KB</span>
            <span className="text-xs text-muted" data-font-from={pick.from ?? 'name'}>{pick.from === 'file' ? 'The name, weight and style below were read from the font file itself.' : 'Guessed from the file name: check the name, weight and style below.'}</span>
            {pick.faces && pick.faces.length > 0 && (
              <fieldset className="flex flex-col gap-1 text-xs text-muted" data-font-collection>
                <legend className="mb-1 flex w-full items-center gap-2">This file holds {pick.faces.length} fonts: tick the ones to add
                  <button type="button" className="ml-auto rounded border border-line px-1.5 py-0.5 text-[11px] text-ink hover:border-muted" data-font-tick-all
                    onClick={() => { const all = pick.faces!.map((f) => f.index); setTicked(ticked.length === all.length ? [all[0]] : all) }}>{ticked.length === pick.faces.length ? 'Only the first' : 'Tick all'}</button>
                </legend>
                <div className="flex max-h-40 flex-col gap-0.5 overflow-auto rounded-lg border border-line bg-base p-1.5">
                  {pick.faces.map((f) => (
                    <label key={f.index} className="flex items-center gap-2 rounded px-1 py-0.5 text-ink hover:bg-raised">
                      <input type="checkbox" checked={ticked.includes(f.index)} onChange={(e) => tick(f.index, e.target.checked)} data-font-face={f.index} aria-label={f.fullName || f.family} />
                      <span className="min-w-0 flex-1 truncate">{f.fullName || f.family}</span>
                      <span className="text-[11px] text-muted">{WEIGHTS.find(([w]) => w === f.weight)?.[1] ?? f.weight}{f.style === 'italic' ? ' italic' : ''}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
            {multi ? <p className="text-xs text-muted" data-font-multi>{ticked.length} fonts ticked: each keeps the name, weight and style written in the file.</p> : <>
            <label className="flex flex-col gap-1 text-xs text-muted">Font name (as it appears in the font list)
              <input className={field} value={family} maxLength={80} onChange={(e) => setFamily(e.target.value)} aria-label="Font name" />
            </label>
            <div className="flex flex-wrap items-end gap-3">
              <label className="flex flex-col gap-1 text-xs text-muted">Weight
                <select className={field} value={weight} onChange={(e) => setWeight(Number(e.target.value))} aria-label="Font weight">
                  {WEIGHTS.map(([w, n]) => <option key={w} value={w}>{n} ({w})</option>)}
                </select>
              </label>
              <label className="flex items-center gap-2 pb-2 text-xs text-ink"><input type="checkbox" checked={italic} onChange={(e) => setItalic(e.target.checked)} aria-label="Italic" /> Italic</label>
            </div>
            </>}
            <label className="flex items-start gap-2 text-xs text-ink" data-font-licence>
              <input type="checkbox" className="mt-0.5" checked={share} onChange={(e) => setShare(e.target.checked)} aria-label="Its licence allows sharing" />
              <span>Its licence allows sharing it with others (for example the SIL Open Font License). <span className="text-muted">Only then does it go inside countdown designs you export; otherwise it stays on this computer and the other computer needs it installed.</span></span>
            </label>
            <div className="flex gap-2">
              <button disabled={busy || (multi ? false : !family.trim()) || (!!pick.faces?.length && ticked.length === 0)} data-font-add className="rounded-lg bg-preview px-3 py-1.5 text-sm font-semibold text-onaccent disabled:opacity-50" onClick={() => void add()}>{busy ? 'Adding…' : multi ? `Add ${ticked.length} fonts` : 'Add font'}</button>
              <button className="rounded-lg border border-line px-3 py-1.5 text-sm text-ink hover:border-muted" onClick={() => setPick(null)}>Cancel</button>
            </div>
          </div>
        )}
        {error && <p role="alert" className="text-xs text-warn">{error}</p>}
        {done && <p className="text-xs text-ok" data-font-done>{done}</p>}
        {own.length > 0 && (
          <div className="flex flex-col gap-1" data-own-fonts>
            <h3 className="text-[11px] font-semibold uppercase tracking-wide text-muted">Your font files</h3>
            {own.map((f) => (
              <div key={f.file} className="flex items-center gap-2 rounded-lg bg-raised px-2.5 py-1.5">
                <span className="min-w-0 flex-1 truncate text-[15px]" style={{ fontFamily: `"${f.family}"`, fontWeight: f.weight, fontStyle: f.style }}>{f.family}</span>
                <span className="text-[11px] text-muted">{WEIGHTS.find(([w]) => w === f.weight)?.[1] ?? f.weight}{f.style === 'italic' ? ' italic' : ''} · {f.share ? 'shared in exports' : 'this computer only'}</span>
                <button aria-label={`Remove ${f.family}`} title="Remove" className="rounded p-1 text-muted hover:text-warn"
                  onClick={async () => { if (await confirmAsk(`Remove the font “${f.family}”? Text using it falls back to a standard font.`)) void window.api.fonts.removeOwn(f.file) }}><Trash2 size={13} /></button>
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  )
}
