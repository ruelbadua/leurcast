import { activeMessages } from '@shared/overlays'
import { clipQuick, QUICK_DURATIONS, type QuickTarget } from '@shared/chat'
import { useNow } from '../components/OverlayLayer'
import { useOverlays } from './overlayStore'
import { useOperator } from './store'

const chip = 'rounded-sm border px-2 py-0.5 text-xs whitespace-nowrap'
const LABEL: Record<QuickTarget, string> = { audience: 'To audience', stage: 'To stage', both: 'To both' }
const TITLE: Record<QuickTarget, string> = { audience: 'Show this over the audience screen', stage: 'Show this on the stage display', both: 'Show this on the audience screen and the stage display' }

/**
 * Round 205: puts words from a chat, or typed by the operator, on a screen. The same buttons for the phones' messages, the operator's
 * own and the viewers'. It says so when the screen is closed or a rehearsal keeps the message from the audience.
 */
export function ScreenButtons({ text, targets = ['audience', 'stage'], onSent }: { text: string; targets?: readonly QuickTarget[]; onSent?: () => void }) {
  const quick = useOverlays((s) => s.quick)
  const seconds = useOverlays((s) => s.quickSeconds)
  const show = (target: QuickTarget): void => {
    void quick({ text: clipQuick(text), target, seconds })
    const s = useOperator.getState(), said: string[] = []
    if (target !== 'stage') { if (s.live.rehearsal) said.push('A rehearsal is on: the audience does not see the message.'); else if (!s.audience.open) said.push('The audience screen is closed.') }
    if (target !== 'audience' && !s.stage.open) said.push('The stage display is closed. Stage tablets show the message.')
    if (said.length) s.showInfo(said.join(' '))
    onSent?.()
  }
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
