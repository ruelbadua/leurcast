import { useState } from 'react'
import { AlertTriangle, CheckCircle2, Info, Search, XCircle } from 'lucide-react'
import type { Finding, FixId, NetCheckReport } from '@shared/netcheck'
import { btn, field } from './controlUi'

const FIX_LABEL: Record<FixId, string> = {
  firewall: 'Let phones through Windows Firewall',
  inboundRules: 'Let allowed apps through again',
  private: 'This is our own Wi-Fi: mark it private'
}

/** The sentence from the main process, without Electron's "Error invoking remote method …" in front. */
export const plainError = (e: unknown): string => String((e as Error)?.message ?? e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')

const Icon = ({ level }: { level: Finding['level'] }) =>
  level === 'bad' ? <XCircle size={14} className="mt-0.5 shrink-0 text-warn" aria-hidden />
    : level === 'warn' ? <AlertTriangle size={14} className="mt-0.5 shrink-0 text-warn" aria-hidden />
      : level === 'ok' ? <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-ok" aria-hidden />
        : <Info size={14} className="mt-0.5 shrink-0 text-muted" aria-hidden />

/**
 * Round 87: Remote › Phone cannot connect? Checks this computer (LeurCast's server, its networks, VPNs, Windows Firewall as it
 * applies now, organisation policy, other security programs) and, with the phone's address, the way to the phone. Each problem it
 * can fix from here has a button; Windows asks for an administrator's permission first.
 */
export function ConnectionCheck({ initial = null, onFixed }: { initial?: NetCheckReport | null; onFixed?: () => void }) {
  const [r, setR] = useState<NetCheckReport | null>(initial)
  const [phone, setPhone] = useState(initial?.raw.phone?.ip ?? '')
  const [busy, setBusy] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const run = async (): Promise<void> => {
    setBusy('check'); setMsg(null)
    try { setR(await window.api.network.check(phone.trim())) } catch (e) { setMsg(plainError(e)) } finally { setBusy(null) }
  }
  const fix = async (id: FixId): Promise<void> => {
    setBusy(id); setMsg(null)
    try {
      const n = await window.api.network.fix(id); setR(n)
      const left = n.findings.some((f) => f.level === 'bad')
      setMsg(left ? 'Changed. Something else still stands in the way (see the list).' : 'Done. Try the phone again.')
      if (!left) onFixed?.()
    } catch (e) { setMsg(plainError(e)) } finally { setBusy(null) }
  }
  return (
    <div data-connection-check className="flex flex-col gap-2 rounded-sm border border-line p-2 text-xs">
      <p className="text-muted">Phone cannot connect? Type the phone’s address (on the phone: Wi-Fi › this network › IP address) and check. LeurCast tests this computer and the way to the phone.</p>
      <div className="flex flex-wrap items-center gap-2">
        <input aria-label="Phone’s address" data-phone-ip className={`${field} w-40`} placeholder="192.168.1.23" inputMode="decimal" value={phone}
          onChange={(e) => setPhone(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void run() }} />
        <button className={btn} disabled={busy !== null} onClick={() => void run()} data-run-check><Search size={14} aria-hidden /> {busy === 'check' ? 'Checking…' : 'Check the connection'}</button>
      </div>
      {r && (
        <ul className="flex flex-col gap-1.5" data-findings>
          {r.findings.map((f) => (
            <li key={f.id} data-finding={f.id} data-level={f.level} className={`flex items-start gap-1.5 ${f.level === 'bad' || f.level === 'warn' ? 'text-ink' : 'text-muted'}`}>
              <Icon level={f.level} />
              <span className="flex-1">{f.text}
                {f.fix && r.raw.platform === 'win32' && <><br /><button className={`${btn} mt-1`} disabled={busy !== null} data-fix={f.fix} onClick={() => void fix(f.fix as FixId)}>{busy === f.fix ? 'Waiting for Windows…' : FIX_LABEL[f.fix]}</button></>}
              </span>
            </li>
          ))}
        </ul>
      )}
      {msg && <p role="status" className="text-ink">{msg}</p>}
    </div>
  )
}
