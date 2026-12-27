import { useEffect, useState } from 'react'
import { Laptop, ShieldCheck, Trash2 } from 'lucide-react'
import type { DeskPairRequest } from '@shared/desk'
import type { NetworkInfo, NetworkSettings } from '@shared/remote'
import { roleOf } from '@shared/remoteUsers'
import { btn } from './controlUi'
import { confirmAsk } from './confirm'
import { CopyRow, QrImage } from './StreamViews'

/**
 * Round 154: the technician desk on the operator's side: the question when a computer asks to connect (it stays on screen until
 * answered, so a pairing is never allowed by accident), and the desk's card in Phone, OBS and vMix.
 */
export function DeskPairPrompt() {
  const [asks, setAsks] = useState<DeskPairRequest[]>([])
  useEffect(() => {
    const api = window.api?.network
    if (!api?.deskAsks) return
    void api.deskAsks().then(setAsks).catch(() => undefined)
    return api.onDeskAsks((w) => setAsks(w))
  }, [])
  if (asks.length === 0) return null
  const answer = (id: string, allow: boolean) => { void window.api.network.deskAnswer(id, allow).then(() => setAsks((a) => a.filter((x) => x.id !== id))) }
  return (
    <div className="pointer-events-none fixed right-4 top-16 z-[70] flex w-[380px] flex-col gap-2" data-desk-asks>
      {asks.map((a) => (
        <div key={a.id} role="alertdialog" aria-label="A computer asks to use the technician desk" className="pointer-events-auto rounded-xl border border-warn/60 bg-panel p-3 shadow-2xl">
          <div className="flex items-center gap-2 text-sm font-semibold text-ink"><Laptop size={16} className="text-warn" aria-hidden /> Technician desk: allow this computer?</div>
          <dl className="mt-2 grid grid-cols-[84px_1fr] gap-x-2 gap-y-0.5 text-xs">
            <dt className="text-muted">Computer</dt><dd className="truncate text-ink" data-desk-ask-name>{a.name}</dd>
            <dt className="text-muted">Signed in as</dt><dd className="truncate text-ink">{a.person || '…'}</dd>
            <dt className="text-muted">Address</dt><dd className="text-ink">{a.address}</dd>
          </dl>
          <p className="mt-2 text-xs text-muted">It will run what that person’s access allows (stream, cameras, sound, media) from its web browser. Allow it only if you know who is asking.</p>
          <div className="mt-2 flex justify-end gap-2">
            <button className={btn} onClick={() => answer(a.id, false)}>Don’t allow</button>
            <button className="rounded-lg bg-preview px-3 py-1.5 text-xs font-semibold text-onaccent" onClick={() => answer(a.id, true)} data-desk-allow>Allow</button>
          </div>
        </div>
      ))}
    </div>
  )
}

export function DeskCard({ net, info, set }: { net: NetworkSettings; info: NetworkInfo | null; set: (p: Partial<NetworkSettings>) => void }) {
  const devices = net.deskDevices ?? []
  const on = net.remoteEnabled && net.deskEnabled === true
  const person = (who: string | null) => (who === null ? 'Main PIN (full access)' : (() => { const u = (net.users ?? []).find((x) => x.id === who); return u ? `${u.name} · ${roleOf(u.role).label}` : 'A person no longer on the list' })())
  return (
    <section className="flex flex-col gap-2 rounded-sm border border-line p-3" data-desk-card>
      <h3 className="flex items-center gap-1.5 text-xs font-semibold text-ink"><Laptop size={14} aria-hidden /> Technician desk (another computer)</h3>
      <p className="text-xs text-muted">An off-stage technician runs the stream, cameras, sound and media from a laptop or desktop on the same network (wired or Wi-Fi), in its web browser. Nothing to install there. Slides, Bible and chat are there too, only for people whose access includes them.</p>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={on} disabled={!net.remoteEnabled} data-desk-enabled onChange={(e) => set({ deskEnabled: e.target.checked })} />
        <span>Turn on the technician desk<br /><span className="text-xs text-muted">{net.remoteEnabled ? 'Off signs every desk out at once. The phone remote is not affected.' : 'Turn on the phone remote first: the desk uses its sign-in (the PIN or a person’s access code).'}</span></span></label>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={net.deskApproval !== false} disabled={!on} data-desk-approval onChange={(e) => set({ deskApproval: e.target.checked })} />
        <span>Ask me before a new computer connects (recommended)<br /><span className="text-xs text-muted">The first time a computer signs in, you allow it here. After that it connects by itself until you remove it.</span></span></label>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={net.deskPictures !== false} disabled={!net.remoteEnabled} data-desk-pictures onChange={(e) => set({ deskPictures: e.target.checked })} />
        <span>Show the cameras’ live pictures on the desk and the phone remote<br /><span className="text-xs text-muted">Small pictures, about five a second, to pick a camera by what it sees. The cameras are opened only while someone looks at them, and the stream comes first. Turn this off if this computer is busy.</span></span></label>
      {on && info && (info.deskUrls?.length ?? 0) > 0 && (
        <div className="flex items-start gap-4">
          <QrImage text={info.deskUrls![0]} />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <p className="text-xs text-muted">On the technician’s computer, open this address in Chrome, Edge or Firefox, name the computer, and sign in with the PIN or their access code. Give the technician a person with the right role (Technical Head includes the stream; Off-Stage Media Technician does not).</p>
            {info.deskUrls!.map((u, i) => <CopyRow key={u} label={i === 0 ? 'Address' : 'Or'} url={u} />)}
            <p className="text-xs text-muted" data-desk-clients>{info.deskClients ?? 0} desk{(info.deskClients ?? 0) === 1 ? '' : 's'} connected now</p>
          </div>
        </div>
      )}
      {devices.length > 0 && (
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-ink"><ShieldCheck size={13} aria-hidden /> Allowed computers</div>
          <ul className="flex flex-col gap-1" data-desk-devices>
            {devices.map((d) => (
              <li key={d.id} className="flex items-center gap-2 rounded-lg border border-line bg-panel px-2 py-1.5 text-xs">
                <Laptop size={13} className="text-muted" aria-hidden /><span className="min-w-0 flex-1 truncate text-ink">{d.name}</span>
                <span className="truncate text-muted">{person(d.who)}</span><span className="text-muted">{new Date(d.addedAt).toLocaleDateString()}</span>
                <button className={btn} aria-label={`Remove ${d.name}`} onClick={async () => { if (await confirmAsk(`Remove “${d.name}”? It is signed out now and must be allowed again to connect.`)) await window.api.network.deskRemove(d.id) }}><Trash2 size={13} /> Remove</button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
