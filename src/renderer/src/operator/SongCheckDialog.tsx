import { useCallback, useEffect, useState } from 'react'
import { ArrowRight, Check, ChevronRight, RotateCcw } from 'lucide-react'
import { faultsText, type SongCheckResult } from '@shared/songCheck'
import { confirmAsk } from './confirm'
import { Modal } from './Panels'
import { useOperator } from './store'

const s = (n: number): string => (n === 1 ? '1 song' : `${n} songs`)
const pre = 'min-w-0 flex-1 whitespace-pre-wrap rounded-lg border border-line bg-base px-2.5 py-2 font-mono text-xs [overflow-wrap:anywhere]'

/** The open song is saved before and read again after, so the check and the editor never work on different words. */
async function reload(): Promise<void> {
  const o = useOperator.getState(), id = o.song?.id
  await o.loadSongs()
  if (id) await useOperator.getState().openSong(id)
}

/** Round 184: chords and repeat notes that stand on the slides as if they were sung, in every song of the library. */
export function SongCheckDialog() {
  const { setDialog, saveSongNow } = useOperator()
  const [r, setR] = useState<SongCheckResult | null>(null), [off, setOff] = useState<Set<number>>(new Set()), [open, setOpen] = useState<number | null>(null)
  const [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null), [said, setSaid] = useState<string | null>(null)
  const look = useCallback(async () => {
    try { await saveSongNow(); const x = await window.api.songs.check(); setR(x); setOpen(x.items.length === 1 ? x.items[0].id : null) } catch (e) { setError(`The songs could not be read: ${(e as Error).message}`) }
  }, [saveSongNow])
  useEffect(() => { void look() }, [look])
  const items = r?.items ?? [], picked = items.filter((i) => !off.has(i.id))
  const run = async (what: () => Promise<string>): Promise<void> => {
    setBusy(true); setError(null)
    try { await saveSongNow(); const t = await what(); await reload(); setSaid(t); await look() } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }
  const left = (l: string[], why: string): string => (l.length ? ` ${l.slice(0, 3).map((t) => `“${t}”`).join(', ')}${l.length > 3 ? ` and ${l.length - 3} more` : ''} ${why}` : '')
  const fix = async (): Promise<void> => {
    if (!(await confirmAsk(`${s(picked.length)} will be corrected as shown. Until you close LeurCast, “Put them back” brings the songs back as they were.`, { title: 'Correct these songs?', ok: `Correct ${s(picked.length)}` }))) return
    await run(async () => { const x = await window.api.songs.fix(picked.map(({ id, updatedAt }) => ({ id, updatedAt }))); return `${s(x.fixed)} corrected.${left(x.skipped, 'changed meanwhile and stayed as they are.')}` })
  }
  const back = (): Promise<void> => run(async () => { const x = await window.api.songs.unfix(); return `${s(x.fixed)} put back.${left(x.skipped, 'were edited since and keep that work.')}` })
  return (
    <Modal title="Check songs" onClose={() => { if (!busy) setDialog(null) }} width={760}>
      <div data-song-check className="flex min-h-0 flex-col gap-3 text-sm">
        <p className="text-xs text-muted">Looks for lines the audience would read as words: chords above the words, “(Repeat Chorus)”, and parts whose words are missing. Chords stay in the song for the stage screen. Nothing changes until you press Correct.</p>
        {said && <p role="status" className="rounded-xl border border-line bg-raised px-3 py-2 text-xs">{said}</p>}
        {error && <p role="alert" className="rounded-xl border border-warn bg-warn/15 px-3 py-2 text-xs text-warn">{error}</p>}
        {!r && !error && <p role="status" className="py-6 text-center text-xs text-muted">Reading your songs…</p>}
        {r && !items.length && <p className="flex items-center justify-center gap-2 py-6 text-xs text-muted"><Check size={16} aria-hidden style={{ color: 'var(--ic-green)' }} /> {r.songs ? `Nothing to correct in ${s(r.songs)}.` : 'There are no songs yet.'}</p>}
        {items.length > 0 && <>
          <label className="flex items-center gap-2 text-xs text-muted">
            <input type="checkbox" checked={picked.length === items.length} ref={(el) => { if (el) el.indeterminate = picked.length > 0 && picked.length < items.length }} onChange={() => setOff(picked.length === items.length ? new Set(items.map((i) => i.id)) : new Set())} />
            {s(items.length)} of {r!.songs} to look at
          </label>
          <ul className="flex min-h-0 max-h-[52vh] flex-col gap-1.5 overflow-auto pr-1">
            {items.map((i) => (
              <li key={i.id} data-check-song={i.id} className="rounded-xl border border-line bg-panel">
                <div className="flex items-center gap-2 px-2.5 py-2">
                  <input type="checkbox" aria-label={`Correct ${i.title}`} checked={!off.has(i.id)} onChange={() => setOff((o) => { const n = new Set(o); if (!n.delete(i.id)) n.add(i.id); return n })} />
                  <button type="button" aria-expanded={open === i.id} onClick={() => setOpen(open === i.id ? null : i.id)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                    <span className="min-w-0 flex-1"><span className="block truncate">{i.title}</span><span className="block text-xs text-muted">{faultsText(i.faults)}</span></span>
                    <ChevronRight size={15} aria-hidden className={`shrink-0 text-muted transition-transform ${open === i.id ? 'rotate-90' : ''}`} />
                  </button>
                </div>
                {open === i.id && <div className="flex flex-col gap-2 border-t border-line px-2.5 py-2">
                  {i.rough && <p className="text-xs text-warn">The spaces between some chords were lost, so they stand near the start of their line. Look at them in the chord editor afterwards.</p>}
                  {i.changes.map((c, k) => (
                    <div key={k} className="flex flex-col gap-1"><span className="text-xs text-muted">{c.label}</span>
                      <div className="flex items-stretch gap-2"><p className={`${pre} text-muted`} aria-label="Now">{c.before || '(empty slide)'}</p><ArrowRight size={14} aria-hidden className="shrink-0 self-center text-muted" /><p className={pre} aria-label="Afterwards">{c.after || '(the chords move to the next slide)'}</p></div>
                    </div>
                  ))}
                </div>}
              </li>
            ))}
          </ul>
        </>}
        <div className="flex flex-wrap items-center gap-2">
          {!!r?.undo && <button type="button" data-check-undo disabled={busy} onClick={() => void back()} className="flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-xs hover:border-preview disabled:opacity-50"><RotateCcw size={13} aria-hidden /> Put them back ({s(r.undo)})</button>}
          <span className="flex-1" />
          <button type="button" disabled={busy} onClick={() => setDialog(null)} className="rounded-lg border border-line px-3 py-2 text-xs">Close</button>
          {items.length > 0 && <button type="button" data-check-fix disabled={busy || !picked.length} onClick={() => void fix()} className="rounded-lg bg-preview px-3 py-2 text-xs font-semibold text-onaccent disabled:opacity-50">Correct {s(picked.length)}</button>}
        </div>
      </div>
    </Modal>
  )
}
