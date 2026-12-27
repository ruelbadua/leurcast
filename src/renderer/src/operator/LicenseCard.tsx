import { useState } from 'react'
import { BadgeCheck, Check, Copy, ExternalLink, FileUp, Globe, Heart, KeyRound, Mail, ShoppingCart, Trash2 } from 'lucide-react'
import { FEATURES, PLAN_NAMES, isActivationKey, type Feature, type LicenseState, type PaidPlan } from '@shared/license'
import { CONTACT_EMAIL, PRICES, usd, type MailVia } from '@shared/contact'
import { FREE_ITEMS } from '@shared/plans'
import { Card, Page, Row } from './settingsUi'
import { confirmAsk } from './confirm'
import { useLicense } from './licenseStore'
import { useOperator } from './store'
import { SupportDialog } from './SupportDialog'

const field = 'rounded-lg border border-line bg-base p-2 text-sm text-ink'
const btn = 'flex items-center gap-1.5 rounded-lg border border-line bg-raised px-3 py-2 text-sm text-ink transition-colors hover:border-muted disabled:opacity-45'
const primaryBtn = 'flex items-center gap-1.5 rounded-lg bg-preview px-3.5 py-2 text-sm font-semibold text-onaccent transition hover:brightness-110 disabled:opacity-45'

/** A small "Pro" or "Studio" mark beside things a plan unlocks. */
export function ProMark({ tier = 'pro' }: { tier?: PaidPlan }) {
  return <span className="ml-1 inline-flex shrink-0 items-center rounded-full px-1.5 text-[10px] font-semibold leading-4" style={{ background: 'color-mix(in srgb, var(--ic-yellow) 22%, transparent)', color: 'color-mix(in srgb, var(--ic-yellow) 45%, rgb(var(--c-ink)))' }}>{tier === 'studio' ? 'Studio' : 'Pro'}</span>
}

/** What each plan adds, for the comparison under the Licence card. */
const FREE_LIST = FREE_ITEMS.map((i) => i.title)
const tierList = (t: PaidPlan): Feature[] => (Object.keys(FEATURES) as Feature[]).filter((f) => FEATURES[f].tier === t)

const tone = (s: LicenseState): string =>
  s.status === 'licensed' ? 'var(--ic-green)' : s.status === 'trial' || s.status === 'grace' ? 'var(--ic-yellow)' : s.status === 'free' ? 'var(--ic-blue)' : 'var(--ic-red, #ef4444)'

/** Round 50: Settings › Licence, its own page. */
export function LicensePage() {
  return (
    <Page title="Licence" blurb="Your plan on this computer, how to get and activate Pro or Studio, and what each plan includes.">
      <LicenseCard />
    </Page>
  )
}

/** Round 47: the Licence card (Settings › Licence). The plan on this computer, how to activate one, and what each plan includes. */
export function LicenseCard() {
  const st = useLicense((s) => s.state)
  const setNotice = useOperator((s) => s.setNotice)
  const showInfo = useOperator((s) => s.showInfo)
  const churchName = useOperator((s) => s.settings.churchName)
  const [name, setName] = useState(churchName || '')
  const [request, setRequest] = useState('')
  const [paste, setPaste] = useState('')
  const [released, setReleased] = useState<{ code: string; online: boolean } | null>(null)
  const [actKey, setActKey] = useState('')
  const [busy, setBusy] = useState(false)
  const l = st.license
  const active = st.status === 'licensed' || st.status === 'grace'
  const copy = (text: string, what: string) => { void navigator.clipboard.writeText(text).then(() => showInfo(`${what} copied`), () => setNotice('Could not copy; select the text and copy it instead.')) }
  const run = async (p: Promise<LicenseState | null>, ok: string) => {
    setBusy(true)
    try { const s = await p; if (s) { useLicense.getState().set(s); setPaste(''); showInfo(ok) } } catch (e) { setNotice((e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')) } finally { setBusy(false) }
  }
  const [plan, setPlan] = useState<PaidPlan>('pro')
  const [support, setSupport] = useState(false)
  const makeRequest = async () => { try { const c = await window.api.license.requestCode(name.trim()); setRequest(c); copy(c, 'Request code') } catch (e) { setNotice((e as Error).message) } }
  /** Opens LeurCast's website, where Pro and Studio licences are bought. */
  const getLicence = async () => { try { await window.api.about.contact({ kind: 'site', site: 'buy' }) } catch { setNotice('Could not open leurcast.badua.uk. Open it in your browser instead.') } }
  /** Opens the order e-mail with the plan, price and request code filled in (the code is made first if needed). */
  const order = async (via: MailVia) => {
    try {
      const code = request || await window.api.license.requestCode(name.trim())
      setRequest(code)
      await window.api.about.contact({ kind: 'order', plan, via, requestCode: code, name })
      showInfo(via === 'gmail' ? 'Gmail opened with your order' : 'Your mail app opened with your order')
    } catch { setNotice(`Could not open ${via === 'gmail' ? 'Gmail' : 'a mail app'}. Send the request code to ${CONTACT_EMAIL} instead.`) }
  }
  const remove = async () => {
    if (!(await confirmAsk(`Remove the ${l ? PLAN_NAMES[l.plan] : ''} licence from this computer? LeurCast goes back to Free here. You get a release code to send, so the licence can be used on another computer.`, { title: 'Remove licence', ok: 'Remove licence', danger: true }))) return
    try { const r = await window.api.license.remove(); useLicense.getState().set(r.state); setReleased(r.code ? { code: r.code, online: r.releasedOnline } : null) } catch (e) { setNotice((e as Error).message) }
  }

  return (
    <Card title="Plan and activation" anchor="licence">
      <div className="flex flex-wrap items-start gap-3 rounded-lg border border-line bg-raised/40 p-3" data-license-status={st.status}>
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full" style={{ background: `color-mix(in srgb, ${tone(st)} 18%, transparent)`, color: tone(st) }}>{active ? <BadgeCheck size={18} aria-hidden /> : <KeyRound size={18} aria-hidden />}</span>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-ink" data-license-plan>{st.status === 'trial' ? `${PLAN_NAMES.trial} · ${st.daysLeft} day${st.daysLeft === 1 ? '' : 's'} left` : active && l ? PLAN_NAMES[l.plan] : PLAN_NAMES.free}</div>
          <p className="mt-0.5">{st.message}</p>
          {active && l && <p className="mt-1">Licence {l.lid} · {l.seats} computer{l.seats === 1 ? '' : 's'} · covers {l.major}.x{l.expiresAt ? ` · until ${l.expiresAt.slice(0, 10)}` : ' · no end date'}</p>}
        </div>
        {!(active && l?.plan === 'studio') && (
          <button className={`${primaryBtn} self-center`} onClick={() => void getLicence()} data-license-get title="leurcast.badua.uk">
            <ShoppingCart size={14} aria-hidden /> {active && l?.plan === 'pro' ? 'Get a Studio licence' : 'Get Pro or Studio licence'} <ExternalLink size={12} aria-hidden />
          </button>
        )}
      </div>

      <Row label="Hardware ID" hint={`This computer's code. A licence is made for it; nothing personal is in it.${st.keyId ? ` Licences for this copy of LeurCast are signed with key ${st.keyId}.` : ''}`}>
        <div className="flex items-center gap-1.5"><code className="rounded-sm bg-base px-2 py-1.5 font-mono text-sm text-ink" data-hardware-id data-key-id={st.keyId}>{st.device || '…'}</code>
          <button className={btn} disabled={!st.device} onClick={() => copy(st.device, 'Hardware ID')} aria-label="Copy the Hardware ID"><Copy size={14} aria-hidden /></button></div>
      </Row>

      {active ? (
        <div className="flex flex-wrap gap-2">
          <button className={btn} disabled={busy} onClick={() => void run(window.api.license.openFile(), 'Licence updated')}><FileUp size={14} aria-hidden /> Load a new licence file…</button>
          <button className={`${btn} hover:border-live hover:text-live`} onClick={() => void remove()}><Trash2 size={14} aria-hidden /> Remove from this computer</button>
        </div>
      ) : (
        <>
        {st.online && (
          <div className="flex flex-col gap-1.5 rounded-lg border border-preview/50 bg-preview/5 p-3" data-license-online>
            <b className="text-sm text-ink">Have an activation key? Activate online</b>
            <span>Type the key from your receipt. LeurCast sends only the key and this computer’s Hardware ID, and the licence arrives at once.</span>
            <div className="flex flex-wrap items-center gap-1.5">
              <input aria-label="Activation key" placeholder="CDKEY-XXXXX-XXXXX-XXXXX-XXXXX" maxLength={60} spellCheck={false} value={actKey} onChange={(e) => setActKey(e.target.value)} className={`${field} w-80 font-mono`} data-license-key
                onKeyDown={(e) => { if (e.key === 'Enter' && isActivationKey(actKey)) void run(window.api.license.activateOnline(actKey), 'Licence activated') }} />
              <button className={primaryBtn} disabled={busy || !isActivationKey(actKey)} onClick={() => void run(window.api.license.activateOnline(actKey), 'Licence activated')} data-license-activate-online><Globe size={14} aria-hidden /> {busy ? 'Activating…' : 'Activate online'}</button>
            </div>
            <span className="text-xs">No key, or no internet on this computer? Use the steps below instead.</span>
          </div>
        )}
        <ol className="flex flex-col gap-3" aria-label="Activate a licence">
          <li className="flex flex-col gap-1.5">
            <b className="text-sm text-ink">1. Make your request code</b>
            <div className="flex flex-wrap items-center gap-1.5">
              <input aria-label="Licensed to" placeholder="Church or your name" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} className={`${field} w-56`} />
              <button className={btn} onClick={() => void makeRequest()} data-license-request><Copy size={14} aria-hidden /> Copy request code</button>
            </div>
            {request && <textarea readOnly aria-label="Request code" value={request} rows={2} className={`${field} font-mono text-xs`} onFocus={(e) => e.currentTarget.select()} />}
          </li>
          <li className="flex flex-col gap-1.5">
            <b className="text-sm text-ink">2. Choose a plan and send your order</b>
            <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Plan to order">
              {(['pro', 'studio'] as const).map((p) => (
                <button key={p} role="radio" aria-checked={plan === p} onClick={() => setPlan(p)} data-license-plan-pick={p}
                  className={`flex flex-col items-start gap-0.5 rounded-lg border p-3 text-left transition-colors ${plan === p ? 'border-preview bg-preview/10' : 'border-line bg-raised/40 hover:border-muted'}`}>
                  <span className="flex w-full items-center justify-between gap-2"><b className="text-sm text-ink">{PLAN_NAMES[p]}</b>
                    <span className="rounded-full px-1.5 text-[10px] font-semibold leading-4" style={{ background: 'color-mix(in srgb, var(--ic-green) 20%, transparent)', color: 'color-mix(in srgb, var(--ic-green) 45%, rgb(var(--c-ink)))' }}>Save {usd(PRICES[p].regular - PRICES[p].sale)}</span></span>
                  <span className="flex items-baseline gap-1.5"><span className="text-xl font-semibold text-ink" data-price={p}>{usd(PRICES[p].sale)}</span><s className="text-xs">{usd(PRICES[p].regular)}</s><span className="text-xs">one-time</span></span>
                  <span className="text-xs">{p === 'pro' ? 'Second screen, LED side walls and extra outputs, websites and YouTube, stock media, built-in motion loops, background music, more countdowns and Bibles, Planning Center' : 'Everything in Pro, plus automation, premium designs, built-in streaming, PTZ cameras and Stream Deck'}</span>
                </button>
              ))}
            </div>
            <span>Order on <button className="font-semibold text-preview hover:underline" onClick={() => void getLicence()}>leurcast.badua.uk</button>, or by e-mail: the e-mail has the plan and your request code filled in. Payment details come in the reply; your licence follows once paid. LeurCast itself does not need internet for this.</span>
            <div className="flex flex-wrap items-center gap-2">
              <button className={primaryBtn} onClick={() => void order('app')} data-license-order><Mail size={14} aria-hidden /> Order by e-mail</button>
              <button className={btn} onClick={() => void order('gmail')} data-license-order-gmail><Mail size={14} aria-hidden /> Order with Gmail</button>
              <button className={btn} onClick={() => copy(CONTACT_EMAIL, 'E-mail address')} title="Copy the address"><Copy size={14} aria-hidden /> {CONTACT_EMAIL}</button>
            </div>
          </li>
          <li className="flex flex-col gap-1.5">
            <b className="text-sm text-ink">3. Paste the licence you receive, or load its file</b>
            <textarea aria-label="Licence" placeholder="CDLIC1.…" value={paste} onChange={(e) => setPaste(e.target.value)} rows={3} className={`${field} font-mono text-xs`} data-license-paste />
            <div className="flex flex-wrap gap-2">
              <button className={primaryBtn} disabled={busy || !paste.trim()} onClick={() => void run(window.api.license.install(paste), 'Licence activated')} data-license-activate><BadgeCheck size={14} aria-hidden /> Activate</button>
              <button className={btn} disabled={busy} onClick={() => void run(window.api.license.openFile(), 'Licence activated')}><FileUp size={14} aria-hidden /> Load licence file…</button>
            </div>
          </li>
        </ol>
        </>
      )}

      {released && (
        <div className="flex flex-col gap-1.5 rounded-lg border border-line bg-raised/40 p-3" role="status">
          <b className="text-sm text-ink" data-license-released={released.online ? 'online' : 'code'}>{released.online ? 'Licence removed and its seat given back' : 'Licence removed. Release code'}</b>
          <span>{released.online ? 'Activate the other computer with the same activation key. Keep this release code in case the seller asks for it.' : 'Send this with a request code from the new computer, so the licence is moved there.'}</span>
          <div className="flex items-center gap-1.5"><code className="min-w-0 flex-1 truncate rounded-sm bg-base px-2 py-1.5 font-mono text-xs text-ink">{released.code}</code><button className={btn} onClick={() => copy(released.code, 'Release code')}><Copy size={14} aria-hidden /> Copy</button></div>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-3" aria-label="What each plan includes">
        {([['free', 'Free', FREE_LIST], ['pro', 'Pro adds', tierList('pro').map((f) => FEATURES[f].label)], ['studio', 'Studio adds to Pro', tierList('studio').map((f) => FEATURES[f].label)]] as const).map(([id, title, items]) => {
          const mine = id === 'free' ? !active && st.status !== 'trial' : id === 'pro' ? active && l?.plan === 'pro' : (active && l?.plan === 'studio') || st.status === 'trial'
          return (
            <div key={id} className={`flex flex-col gap-1.5 rounded-lg border p-3 ${mine ? 'border-preview bg-preview/10' : 'border-line bg-raised/40'}`}>
              <b className="text-sm text-ink">{title}{mine && <span className="ml-1.5 text-xs font-normal text-preview">· this computer</span>}</b>
              <ul className="flex flex-col gap-1">{items.map((i) => <li key={i} className="flex gap-1.5"><Check size={13} aria-hidden className="mt-0.5 shrink-0 text-preview" />{i}</li>)}</ul>
            </div>
          )
        })}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="min-w-0 flex-1">Your songs, services and media are never locked: on any plan you can open, change, export and back them up. When a trial or licence ends, nothing is deleted.</span>
        <button className={btn} onClick={() => setSupport(true)} data-support-open><Heart size={14} aria-hidden className="text-live" /> Support this project</button>
      </div>
      {support && <SupportDialog onClose={() => setSupport(false)} />}
    </Card>
  )
}
