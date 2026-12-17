import { useEffect, useState } from 'react'
import { AlertTriangle, FolderSearch, Link2 } from 'lucide-react'
import type { MissingMedia } from '@shared/types'
import { Modal } from './Panels'
import { useMedia } from './mediaStore'

const btn = 'flex items-center justify-center gap-1.5 rounded-sm border border-line bg-raised px-2.5 py-1.5 text-xs hover:border-muted disabled:opacity-45'
const clean = (e: unknown): string => (e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')

/**
 * Round 112: every media file a playlist or presentation uses, found anywhere in it: picture and video backgrounds, picture objects,
 * shape fills, video and audio files, background music, countdown looks. Keys that name a library file end in "assetId"; a file
 * that plays (video, audio) is { id, kind: 'video' | 'audio' } under `playback` or `asset`.
 */
export function usedAssetIds(value: unknown, out: Set<number> = new Set(), depth = 0): Set<number> {
  if (depth > 12 || value === null || typeof value !== 'object') return out
  if (Array.isArray(value)) { for (const v of value) usedAssetIds(v, out, depth + 1); return out }
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (/assetId$/i.test(k) && typeof v === 'number' && Number.isInteger(v) && v > 0) out.add(v)
    else if ((k === 'playback' || k === 'asset') && v && typeof v === 'object' && typeof (v as { id?: unknown }).id === 'number' && ['video', 'audio'].includes(String((v as { kind?: unknown }).kind))) out.add((v as { id: number }).id)
    else usedAssetIds(v, out, depth + 1)
  }
  return out
}

/** A strip above a playlist or presentation when files it uses are missing from disk, with a way to find them again. */
export function MissingMediaBanner({ ids, where, checkKey }: { ids: ReadonlySet<number>; where: string; checkKey: string }) {
  const missing = useMedia((s) => s.missing)
  const [open, setOpen] = useState(false)
  // Looked at again each time a playlist or presentation is opened (a USB stick may have gone since the app started).
  useEffect(() => { void useMedia.getState().checkMissing(false) }, [checkKey])
  // And when the window comes back to the front: files are usually moved or a drive unplugged in another app.
  useEffect(() => {
    const again = (): void => { void useMedia.getState().checkMissing(false) }
    window.addEventListener('focus', again)
    return () => window.removeEventListener('focus', again)
  }, [])
  const here = missing.filter((id) => ids.has(id))
  if (here.length === 0) return null
  return (
    <>
      <div role="alert" data-missing-banner className="flex flex-wrap items-center gap-2 rounded-lg border border-live/60 bg-live/10 px-3 py-2 text-sm text-ink">
        <AlertTriangle size={16} className="shrink-0 text-live" aria-hidden />
        <span className="min-w-0 flex-1">{here.length} media file{here.length === 1 ? '' : 's'} used in this {where} {here.length === 1 ? 'is' : 'are'} missing. {here.length === 1 ? 'It shows' : 'They show'} as blank or silent until found again.</span>
        <button className={`${btn} border-live/60`} onClick={() => setOpen(true)} data-missing-find><FolderSearch size={14} aria-hidden /> Find missing files…</button>
      </div>
      {open && <MissingMediaDialog ids={here} onClose={() => setOpen(false)} />}
    </>
  )
}

/** Each missing file, where it came from, and Relink (it is back at that place) or Locate… (choose where it is now). */
export function MissingMediaDialog({ ids, onClose }: { ids?: number[]; onClose: () => void }) {
  const [rows, setRows] = useState<MissingMedia[] | null>(null)
  const [busy, setBusy] = useState<number | 'all' | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const refresh = async (): Promise<void> => {
    const all = await window.api.media.missingDetails()
    setRows(ids ? all.filter((r) => ids.includes(r.id)) : all)
    await useMedia.getState().checkMissing(false)
  }
  useEffect(() => { void refresh().catch((e) => setMsg({ ok: false, text: clean(e) })) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const after = async (id: number): Promise<void> => {
    await useMedia.getState().load()
    await useMedia.getState().reprobe(id)
    await refresh()
  }
  const relink = async (r: MissingMedia): Promise<boolean> => {
    try { await window.api.media.relinkFromSource(r.id); await after(r.id); return true } catch (e) { setMsg({ ok: false, text: `${r.name}: ${clean(e)}` }); return false }
  }
  const locate = async (r: MissingMedia): Promise<void> => {
    setBusy(r.id); setMsg(null)
    try { const a = await window.api.media.replace(r.id); if (a) { await after(r.id); setMsg({ ok: true, text: `Found “${r.name}”. Everything that uses it works again.` }) } } catch (e) { setMsg({ ok: false, text: clean(e) }) } finally { setBusy(null) }
  }
  const found = rows?.filter((r) => r.sourceFound) ?? []
  return (
    <Modal title="Missing media files" width={640} onClose={onClose}>
      <div className="flex flex-col gap-3 text-xs text-muted" data-missing-dialog>
        <p>These files are used by your services or presentations but are no longer in the media folder. Relink takes the file again from the place it was first brought in from; Locate… lets you choose where it is now. Everything that uses the file follows.</p>
        {msg && <p role={msg.ok ? 'status' : 'alert'} className={msg.ok ? 'text-ok' : 'text-live'}>{msg.text}</p>}
        {rows === null ? <p>Checking…</p> : rows.length === 0 ? <p className="py-6 text-center text-ok">All files are in place.</p> : (
          <ul className="flex max-h-[360px] flex-col gap-1.5 overflow-auto">
            {rows.map((r) => (
              <li key={r.id} className="flex items-center gap-2 rounded-md border border-line bg-panel px-2.5 py-2" data-missing-row={r.id}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-ink">{r.name}</span>
                  <span className="block truncate" title={r.sourcePath ?? undefined}>{r.sourcePath ? `${r.sourceFound ? 'Found at' : 'Not at'} ${r.sourcePath}` : 'Where it came from is not known'}</span>
                </span>
                {r.sourceFound && <button className={`${btn} border-preview text-preview`} disabled={busy !== null} data-relink onClick={async () => { setBusy(r.id); setMsg(null); if (await relink(r)) setMsg({ ok: true, text: `Relinked “${r.name}”.` }); setBusy(null) }}><Link2 size={13} aria-hidden /> Relink</button>}
                <button className={btn} disabled={busy !== null} data-locate onClick={() => void locate(r)}><FolderSearch size={13} aria-hidden /> Locate…</button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex items-center justify-end gap-2">
          {found.length > 1 && <button className={`${btn} border-preview text-preview`} disabled={busy !== null} onClick={async () => {
            setBusy('all'); setMsg(null)
            let n = 0
            for (const r of found) if (await relink(r)) n++
            setBusy(null); if (n) setMsg({ ok: n === found.length, text: `Relinked ${n} of ${found.length} files.` })
          }}><Link2 size={13} aria-hidden /> Relink all {found.length} found</button>}
          <button className={btn} onClick={onClose}>Close</button>
        </div>
      </div>
    </Modal>
  )
}
