import { useEffect, useState } from 'react'
import { Smartphone, X } from 'lucide-react'
import { phonesBlockedHere, type NetCheckReport } from '@shared/netcheck'
import { useOperator } from './store'
import { ConnectionCheck } from './ConnectionCheck'

/**
 * Round 86: on Windows, while the phone remote (or the web pages for OBS and tablets) is on, LeurCast checks by itself whether
 * phones can get in, and if not, says so here with the fix. Round 87: the check covers more than LeurCast's own firewall rule: an
 * organisation policy that ignores local rules, "Block all incoming connections", and LeurCast's server itself (see
 * shared/netcheck.ts). Off Windows the firewall parts are not checked. The card stays out of the way (bottom corner, not a dialog)
 * and, closed, it does not come back until LeurCast starts again.
 */
export function FirewallNotice() {
  const on = useOperator((s) => s.settings.network.remoteEnabled || s.settings.network.outputEnabled)
  const [report, setReport] = useState<NetCheckReport | null>(null)
  const [closed, setClosed] = useState(false)
  useEffect(() => {
    if (!on || closed) { setReport(null); return }
    let gone = false
    // A moment after the server starts (or after it was turned on), then every two minutes: a laptop that moves to another
    // Wi-Fi can land on a network type that is not allowed.
    const ask = (): void => { void window.api.network?.check?.().then((r) => { if (!gone) setReport(phonesBlockedHere(r) ? r : null) }, () => undefined) }
    const first = setTimeout(ask, 3000)
    const again = setInterval(ask, 120_000)
    return () => { gone = true; clearTimeout(first); clearInterval(again) }
  }, [on, closed])
  if (!report) return null
  return (
    <aside role="alert" aria-label="Phones cannot reach LeurCast" data-firewall-notice
      className="pop-in fixed bottom-24 right-4 z-45 flex max-h-[70vh] w-[420px] max-w-[calc(100vw-32px)] flex-col gap-2 overflow-y-auto rounded-2xl border border-warn bg-panel p-3 text-sm text-ink shadow-pop">
      <div className="flex items-center gap-2 font-semibold"><Smartphone size={16} aria-hidden className="text-warn" />
        <span className="flex-1">Phones cannot reach LeurCast yet</span>
        <button aria-label="Close" title="Not now (Remote still shows this)" className="rounded-sm p-1 text-muted hover:bg-raised hover:text-ink" onClick={() => setClosed(true)}><X size={14} /></button>
      </div>
      <ConnectionCheck initial={report} onFixed={() => setTimeout(() => setReport(null), 2500)} />
    </aside>
  )
}
