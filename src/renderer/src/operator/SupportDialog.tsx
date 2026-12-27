import { Copy, Globe, Heart, KeyRound, Mail, QrCode } from 'lucide-react'
import { APP_DEVELOPER } from '@shared/appInfo'
import { CONTACT_EMAIL, PRICES, usd, type ContactRequest } from '@shared/contact'
import { Modal } from './Panels'
import { useOperator } from './store'
import { openSettingsAt } from './SettingsDialog'

const btn = 'flex items-center gap-1.5 rounded-lg border border-line bg-raised px-3 py-2 text-sm text-ink transition-colors hover:border-muted disabled:opacity-45'

/**
 * The developer's GCash QR code, bundled with the app: put the image at src/renderer/src/assets/gcash-qr.png (or .jpg/.webp)
 * and build. Until it is there, the dialog offers e-mail for the GCash details instead.
 */
const qrFiles = import.meta.glob('../assets/gcash-qr.{png,jpg,jpeg,webp}', { eager: true, import: 'default', query: '?url' }) as Record<string, string>
export const GCASH_QR: string | null = Object.values(qrFiles)[0] ?? null

/** Round 48/50: Support this project. A gift of any size by GCash, or by arrangement over e-mail, or buying Pro or Studio. */
export function SupportDialog({ onClose }: { onClose?: () => void } = {}) {
  const setDialog = useOperator((s) => s.setDialog)
  const close = onClose ?? (() => setDialog(null))
  const showInfo = useOperator((s) => s.showInfo)
  const setNotice = useOperator((s) => s.setNotice)
  const open = async (req: ContactRequest, what: string) => {
    try { await window.api.about.contact(req); showInfo(`${what} opened`) } catch { setNotice(`Could not open ${what}. You can write to ${CONTACT_EMAIL} instead.`) }
  }
  return (
    <Modal title="Support this project" width={540} onClose={close}>
      <div className="flex flex-col gap-4 text-sm text-muted">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full" style={{ background: 'color-mix(in srgb, var(--ic-red, #ef4444) 16%, transparent)', color: 'var(--ic-red, #ef4444)' }}><Heart size={20} aria-hidden /></span>
          <p>LeurCast is made by {APP_DEVELOPER}, and LeurCast Free stays free for every church. If it helps your services, a gift of any size keeps it growing: new features, fixes and updates.</p>
        </div>

        <div className="flex flex-wrap items-center gap-4 rounded-lg border border-line bg-raised/40 p-4" data-support-gcash>
          {GCASH_QR ? (
            <img src={GCASH_QR} alt="GCash / InstaPay QR code for supporting LeurCast" className="h-44 w-44 shrink-0 rounded-lg bg-white object-contain p-1.5" data-gcash-qr />
          ) : (
            <span className="grid h-44 w-44 shrink-0 place-items-center rounded-lg border border-dashed border-line text-center text-xs"><span><QrCode size={36} aria-hidden className="mx-auto mb-1.5" />GCash QR code<br />by e-mail</span></span>
          )}
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <b className="text-[16px] text-ink">Send a gift with GCash</b>
            {GCASH_QR ? (<>
              <ol className="flex list-decimal flex-col gap-1 pl-4">
                <li>Open GCash on your phone and tap <b className="text-ink">QR</b>.</li>
                <li>Scan this code.</li>
                <li>Enter any amount and send.</li>
              </ol>
              <p className="text-xs">It is an InstaPay QR code, so Maya and most bank apps can scan it too. Transfer fees may apply.</p>
            </>) : <p>Send an e-mail and you get the GCash details in the reply.</p>}
            <p>Outside the Philippines, or for a bank transfer? Send an e-mail for other ways.</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button className={btn} onClick={() => void open({ kind: 'support', via: 'app' }, 'Your mail app')}><Mail size={14} aria-hidden /> E-mail</button>
          <button className={btn} onClick={() => void open({ kind: 'support', via: 'gmail' }, 'Gmail')}><Mail size={14} aria-hidden /> Gmail</button>
          <button className={btn} onClick={() => { void navigator.clipboard.writeText(CONTACT_EMAIL).then(() => showInfo('E-mail address copied'), () => undefined) }}><Copy size={14} aria-hidden /> {CONTACT_EMAIL}</button>
          <button className={btn} onClick={() => void open({ kind: 'site', site: 'project' }, 'The LeurCast website')}><Globe size={14} aria-hidden /> leurcast.badua.uk</button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-raised/40 p-3">
          <span className="min-w-0 flex-1">Buying a licence supports the project too: Pro {usd(PRICES.pro.sale)}, Studio {usd(PRICES.studio.sale)}, one-time.</span>
          <button className={btn} onClick={() => { close(); openSettingsAt('license', 'licence') }}><KeyRound size={14} aria-hidden /> Licence options</button>
        </div>
      </div>
    </Modal>
  )
}
