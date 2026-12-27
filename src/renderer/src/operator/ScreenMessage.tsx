import { useState } from 'react'
import { Pencil } from 'lucide-react'
import { activeMessages } from '@shared/overlays'
import { clipQuick, MAX_READY, QUICK_DURATIONS, readyList, type QuickLook, type QuickTarget } from '@shared/chat'
import { useNow } from '../components/OverlayLayer'
import { useOverlays } from './overlayStore'
import { useOperator } from './store'

const chip = 'rounded-sm border px-2 py-0.5 text-xs whitespace-nowrap'
const LABEL: Record<QuickTarget, string> = { audience: 'To audience', stage: 'To stage', both: 'To both' }
const TITLE: Record<QuickTarget, string> = { audience: 'Show this over the audience screen', stage: 'Show this on the stage display', both: 'Show this on the audience screen and the stage display' }

/** Shows a message on a screen, and says so when that screen is closed or a rehearsal keeps it from the audience. */
function showOn(text: string, target: QuickTarget): void {
  const o = useOverlays.getState()
  void o.quick({ text: clipQuick(text), target, seconds: o.quickSeconds, look: o.quickLook })
  const s = useOperator.getState(), said: string[] = []
  if (target !== 'stage') { if (s.live.rehearsal) said.push('A rehearsal is on: the audience does not see the message.'); else if (!s.audience.open) said.push('The audience screen is closed.') }
  if (target !== 'audience' && !s.stage.open) said.push('The stage display is closed. Stage tablets show the message.')
  if (said.length) s.showInfo(said.join(' '))
}

/**
 * Round 205: puts words from a chat, or typed by the operator, on a screen. The same buttons for the phones' messages, the operator's
 * own and the viewers'. It says so when the screen is closed or a rehearsal keeps the message from the audience.
 */
export function ScreenButtons({ text, targets = ['audience', 'stage'], onSent }: { text: string; targets?: readonly QuickTarget[]; onSent?: () => void }) {
  const show = (target: QuickTarget): void => { showOn(text, target); onSent?.() }
  return <>{targets.map((t) => <button key={t} type="button" data-screen={t} className={`${chip} border-line bg-raised hover:border-muted`} disabled={!text.trim()} title={TITLE[t]} onClick={() => show(t)}>{LABEL[t]}</button>)}</>
}

/** How long a message put on a screen stays (one choice for the chats and the Timers panel). */
export function StaysSelect({ label = 'Time on the screen' }: { label?: string }) {
  const seconds = useOverlays((s) => s.quickSeconds)
  return (
    <label className="flex items-center gap-1 whitespace-nowrap text-muted">Stays
      <select aria-label={label} value={seconds} onChange={(e) => useOverlays.setState({ quickSeconds: Number(e.target.value) })} className="rounded-sm border border-line bg-base px-1.5 py-1 text-ink">
        {QUICK_DURATIONS.map((d) => <option key={d} value={d}>{d} s</option>)}
        <option value={0}>until I hide it</option>
      </select>
    </label>
  )
}

/** Round 206: how a message looks on the stage (the audience always gets the ordinary strip). */
export function LookSelect() {
  const look = useOverlays((s) => s.quickLook)
  return (
    <label className="flex items-center gap-1 whitespace-nowrap text-muted">On stage
      <select aria-label="How it looks on the stage" title="Large and flashing cover the middle of the stage display and the stage tablets" value={look} onChange={(e) => useOverlays.setState({ quickLook: e.target.value as QuickLook })} className="rounded-sm border border-line bg-base px-1.5 py-1 text-ink">
        <option value="normal">normal</option>
        <option value="big">large</option>
        <option value="flash">large, flashing</option>
      </select>
    </label>
  )
}

/** Round 206: messages typed before the service; one click puts one on the chosen screen. */
export function ReadyMessages() {
  const list = useOperator((s) => s.settings.readyMessages)
  const [target, setTarget] = useState<QuickTarget>('stage')
  const [draft, setDraft] = useState<string | null>(null)
  if (draft !== null) {
    return (
      <div className="flex flex-col gap-1.5" data-ready-edit>
        <label className="flex flex-col gap-1 text-muted">Ready-made messages, one on each line (up to {MAX_READY})
          <textarea autoFocus rows={6} value={draft} onChange={(e) => setDraft(e.target.value)} className="rounded-sm border border-line bg-base px-2 py-1 text-sm text-ink" />
        </label>
        <div className="flex gap-1.5">
          <button type="button" className={`${chip} border-line bg-raised hover:border-muted`} onClick={() => { void useOperator.getState().saveSetting('readyMessages', readyList(draft)); setDraft(null) }}>Save messages</button>
          <button type="button" className={`${chip} border-line bg-raised hover:border-muted`} onClick={() => setDraft(null)}>Cancel</button>
        </div>
      </div>
    )
  }
  return (
    <div className="flex flex-wrap items-center gap-1.5" data-ready>
      <label className="flex items-center gap-1 whitespace-nowrap text-muted">Ready-made, one click to
        <select aria-label="Ready-made messages go to" value={target} onChange={(e) => setTarget(e.target.value as QuickTarget)} className="rounded-sm border border-line bg-base px-1.5 py-1 text-ink">
          <option value="stage">stage</option>
          <option value="audience">audience</option>
          <option value="both">both</option>
        </select>
      </label>
      {list.map((m) => <button key={m} type="button" className={`${chip} max-w-56 truncate border-line bg-raised hover:border-muted`} title={`${TITLE[target]}: ${m}`} onClick={() => showOn(m, target)}>{m}</button>)}
      <button type="button" className={`${chip} flex items-center gap-1 border-line text-muted hover:border-muted hover:text-ink`} onClick={() => setDraft(list.join('\n'))}><Pencil size={11} aria-hidden /> {list.length ? 'Edit' : 'Add messages'}</button>
    </div>
  )
}

/** The announcements on a screen now, each with its hide button. */
export function ShowingNow() {
  const state = useOverlays((s) => s.state)
  const cmd = useOverlays((s) => s.cmd)
  const on = activeMessages(state, useNow(500)).filter((m) => m.key.startsWith('quick-'))
  if (!on.length) return null
  return (
    <div className="flex flex-wrap gap-1.5" data-showing-now>
      {on.map((m) => (
        <button key={m.key} type="button" title="Hide this message now" className={`${chip} border-live bg-live/15 text-live`} onClick={() => void cmd({ type: 'hideMessage', id: m.key })}>
          ● {m.def.target === 'both' ? 'Both' : m.def.target === 'stage' ? 'Stage' : 'Audience'}: {m.def.text.length > 28 ? `${m.def.text.slice(0, 27)}…` : m.def.text} — hide
        </button>
      ))}
    </div>
  )
}
