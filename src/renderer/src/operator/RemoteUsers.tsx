import { useState } from 'react'
import { Eye, EyeOff, QrCode, RefreshCw, Trash2, UserPlus } from 'lucide-react'
import { MAX_REMOTE_USERS, REMOTE_PERMISSIONS, REMOTE_ROLES, accessLink, newAccessCode, newRemoteUser, roleOf, type RemotePermission, type RemoteRole, type RemoteUser } from '@shared/remoteUsers'
import { useOperator } from './store'
import { confirmAsk } from './confirm'
import { QrImage } from './StreamViews'

const btn = 'flex items-center gap-1.5 rounded-sm border border-line bg-raised px-2.5 py-1.5 text-xs text-ink hover:border-muted disabled:opacity-45'
const field = 'rounded-sm border border-line bg-base px-2 py-1.5 text-sm text-ink'
/** A random number 0 ≤ n < 1 from the browser's secure random source (access codes must not be guessable). */
const secureRand = (): number => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32

/**
 * People who use the phone remote, each with their own access code and QR code, and only the controls their job needs.
 * Roles fill in the permissions; ticking a permission by hand makes the person "Custom". The server checks every request
 * against these permissions, so a hidden button cannot be pressed some other way.
 */
export function RemoteUsersCard({ remoteUrl }: { remoteUrl: string | null }) {
  const net = useOperator((s) => s.settings.network)
  const save = useOperator((s) => s.saveSetting)
  const setNotice = useOperator((s) => s.setNotice)
  const users = net.users ?? []
  const [name, setName] = useState('')
  const [role, setRole] = useState<RemoteRole>('media-tech')
  const [shown, setShown] = useState<string | null>(null) // whose code is visible
  const [qr, setQr] = useState<string | null>(null) // whose QR is open
  const taken = (except?: string) => [net.pin, ...users.filter((u) => u.id !== except).map((u) => u.code)]
  const write = (next: RemoteUser[]) => { void save('network', { ...net, users: next }).catch((e: Error) => setNotice(e.message)) }
  const patch = (id: string, p: Partial<RemoteUser>) => write(users.map((u) => (u.id === id ? { ...u, ...p } : u)))
  const add = (as: RemoteRole = role) => {
    const u = newRemoteUser(name, as, taken(), secureRand)
    write([...users, u]); setName(''); setQr(u.id)
  }
  const togglePerm = (u: RemoteUser, p: RemotePermission) => {
    const perms = u.permissions.includes(p) ? u.permissions.filter((x) => x !== p) : [...u.permissions, p]
    const same = REMOTE_ROLES.find((r) => r.id !== 'custom' && r.permissions.length === perms.length && r.permissions.every((x) => perms.includes(x)))
    patch(u.id, { permissions: perms, role: same ? same.id : 'custom' })
  }
  return (
    <section className="flex flex-col gap-3 rounded-sm border border-line p-3" data-remote-users>
      <div>
        <h3 className="text-xs font-semibold text-ink">People and permissions</h3>
        <p className="text-xs text-muted">Give each person their own access code (or QR code) and only the controls their job needs. The PIN above still gives full access, for your own phone.</p>
      </div>
      {users.map((u) => (
        <div key={u.id} className={`flex flex-col gap-2 rounded-lg border p-2.5 ${u.enabled ? 'border-line bg-raised/40' : 'border-line/60 opacity-70'}`} data-remote-user={u.name}>
          <div className="flex flex-wrap items-center gap-2">
            <input aria-label="Name" defaultValue={u.name} maxLength={40} className={`${field} w-40`} onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== u.name) patch(u.id, { name: v }) }} />
            <select aria-label={`Role of ${u.name}`} className={field} value={u.role} onChange={(e) => { const r = e.target.value as RemoteRole; patch(u.id, r === 'custom' ? { role: r } : { role: r, permissions: [...roleOf(r).permissions] }) }}>
              {REMOTE_ROLES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
            </select>
            <label className="flex items-center gap-1.5 text-xs text-muted"><input type="checkbox" checked={u.enabled} onChange={(e) => patch(u.id, { enabled: e.target.checked })} /> Allowed in</label>
            <span className="ml-auto flex items-center gap-1.5 text-xs text-muted">Code
              <code className="rounded-sm bg-base px-2 py-1 text-sm tracking-widest text-ink" data-code>{shown === u.id ? u.code : '••••••'}</code>
              <button className={btn} aria-label={shown === u.id ? 'Hide the code' : 'Show the code'} onClick={() => setShown(shown === u.id ? null : u.id)}>{shown === u.id ? <EyeOff size={13} /> : <Eye size={13} />}</button>
              <button className={btn} title="Make a new code; this person's phone signs out" onClick={async () => { if (await confirmAsk(`Make a new code for ${u.name}? Their phone will have to sign in again.`)) patch(u.id, { code: newAccessCode(taken(u.id), secureRand) }) }}><RefreshCw size={13} aria-hidden /> New code</button>
              <button className={btn} aria-pressed={qr === u.id} disabled={!remoteUrl} title={remoteUrl ? 'Show the QR code that signs this person in' : 'Turn on the phone remote first'} onClick={() => setQr(qr === u.id ? null : u.id)}><QrCode size={13} aria-hidden /> QR</button>
              <button className={btn} aria-label={`Remove ${u.name}`} onClick={async () => { if (await confirmAsk(`Remove ${u.name}? Their phone signs out and the code stops working.`)) write(users.filter((x) => x.id !== u.id)) }}><Trash2 size={13} aria-hidden /></button>
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={`What ${u.name} may do`}>
            {REMOTE_PERMISSIONS.map((p) => {
              const on = u.permissions.includes(p.id)
              return <button key={p.id} aria-pressed={on} title={p.hint} onClick={() => togglePerm(u, p.id)}
                className={`rounded-full border px-2.5 py-1 text-xs ${on ? 'border-preview bg-preview/15 text-ink' : 'border-line text-muted hover:border-muted'}`}>{on ? '✓ ' : ''}{p.label}</button>
            })}
          </div>
          <p className="text-xs text-muted">{roleOf(u.role).hint} Everyone sees what is on screen and what comes next.</p>
          {qr === u.id && remoteUrl && (
            <div className="flex items-start gap-3" data-user-qr>
              <QrImage text={accessLink(remoteUrl, u.code)} />
              <p className="text-xs text-muted">{u.name} points the phone’s camera at this code: the remote opens and signs in as {u.name} by itself. Or they open <b className="text-ink">{remoteUrl}</b> and type the code <b className="text-ink">{shown === u.id ? u.code : '••••••'}</b>. Works in Safari on iPhone and iPad.{u.role === 'presenter' && <> The phone opens on <b className="text-ink">Stage</b>: the clock, timers, what is on screen and what comes next, their notes, and big Previous / Next buttons (a Bluetooth clicker paired with the phone works too).</>}</p>
            </div>
          )}
        </div>
      ))}
      {users.length < MAX_REMOTE_USERS ? (
        <div className="flex flex-wrap items-center gap-2">
          <input aria-label="New person's name" placeholder="Name (e.g. Sam)" maxLength={40} value={name} className={`${field} w-40`} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add() }} />
          <select aria-label="New person's role" className={field} value={role} onChange={(e) => setRole(e.target.value as RemoteRole)}>
            {REMOTE_ROLES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
          </select>
          <button className={btn} onClick={() => add()}><UserPlus size={14} aria-hidden /> Add person</button>
          {/* One tap for a pastor, presider or guest speaker: their QR code opens the phone on the Stage view with a clicker. */}
          <button className={btn} data-add-presenter onClick={() => add('presenter')} title="A QR code for a pastor, presider or guest speaker: the stage display (now, next, notes, timers, clock) and a clicker on their phone"><QrCode size={14} aria-hidden /> Presenter QR</button>
        </div>
      ) : <p className="text-xs text-muted">Up to {MAX_REMOTE_USERS} people.</p>}
    </section>
  )
}
