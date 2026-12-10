import { useEffect, useState } from 'react'
import { Smartphone, X } from 'lucide-react'
import { firewallBlocksPhones } from '@shared/firewall'
import { useOperator } from './store'
import { FirewallCheck } from './StreamViews'

/**
 * Round 86: on Windows, while the phone remote (or the web pages for OBS and tablets) is on, CueDeck asks Windows Firewall itself
 * whether phones can get in, and if not, says so here with the one-click fix. Before, the answer was only inside Remote, so on a
 * new computer the phone just showed "cannot be reached" and nothing on the computer said why. Off Windows nothing is checked.
 * The card stays out of the way (bottom corner, not a dialog) and, closed, it does not come back until CueDeck starts again.
 */
export function FirewallNotice() {
  const on = useOperator((s) => s.settings.network.remoteEnabled || s.settings.network.outputEnabled)
  const [show, setShow] = useState(false)
  const [closed, setClosed] = useState(false)
  useEffect(() => {
    if (!on || closed) { setShow(false); return }
    let gone = false
    // A moment after the server starts (or after it was turned on), then every two minutes: a laptop that moves to another
    // Wi-Fi can land on a network type that is not allowed.
    const ask = (): void => { void window.api.network?.firewall?.(false).then((r) => { if (!gone) setShow(firewallBlocksPhones(r)) }, () => undefined) }
    const first = setTimeout(ask, 3000)
    const again = setInterval(ask, 120_000)
    return () => { gone = true; clearTimeout(first); clearInterval(again) }
  }, [on, closed])
  if (!show) return null
  return (
    <aside role="alert" aria-label="Phones cannot reach CueDeck" data-firewall-notice
      className="pop-in fixed bottom-24 right-4 z-45 flex w-[400px] max-w-[calc(100vw-32px)] flex-col gap-2 rounded-2xl border border-warn bg-panel p-3 text-sm text-ink shadow-pop">
      <div className="flex items-center gap-2 font-semibold"><Smartphone size={16} aria-hidden className="text-warn" />
        <span className="flex-1">Phones cannot reach CueDeck yet</span>
        <button aria-label="Close" title="Not now (Remote still shows this)" className="rounded-sm p-1 text-muted hover:bg-raised hover:text-ink" onClick={() => setClosed(true)}><X size={14} /></button>
      </div>
      <FirewallCheck onFixed={() => setTimeout(() => setShow(false), 2500)} />
    </aside>
  )
}
