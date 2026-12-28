import { useState } from 'react'
import { Hourglass, Target } from 'lucide-react'
import { DEFAULT_COUNTDOWN_CUE, cueText, describeCue, isCountdownCue, type CountdownCue } from '@shared/countdownItem'
import { Modal } from './Panels'
import { useOperator } from './store'
import { useOverlays } from './overlayStore'
import { useNow } from '../components/OverlayLayer'
import { CountdownView } from '../components/CountdownView'
import { Stage } from '../components/OutputView'
import { applyCue } from '@shared/countdownItem'
import { clockText, msUntilTime, TIME_HOLD_MS } from '@shared/overlays'

const field = 'rounded-lg border border-line bg-base px-2 py-1.5 text-sm text-ink'
const PRESETS = [60, 180, 300, 600, 900, 1800]

/** Round 219: says why a countdown to a time that has just passed stands at zero, for whoever prepares the next day's service. */
export function TimePassed({ toTime }: { toTime: string }) {
  const now = useNow(1000), left = msUntilTime(toTime, now)
  if (left > 0) return null
  return <span className="text-xs text-muted" data-time-passed>{clockText(now + left)} has passed, so the countdown is at zero. From {clockText(now + left + TIME_HOLD_MS)} it counts to the next day.</span>
}

/** The timing of a countdown item: a length, or a time of day to count down to, and an optional caption. */
export function CueFields({ cue, onChange }: { cue: CountdownCue; onChange: (c: CountdownCue) => void }) {
  const set = (p: Partial<CountdownCue>) => onChange({ ...cue, ...p })
  const min = Math.floor(cue.durationSec / 60), sec = cue.durationSec % 60
  return (
    <div className="flex flex-col gap-3 text-xs text-muted">
      <div role="radiogroup" aria-label="Countdown timing" className="grid grid-cols-2 gap-1 rounded-xl bg-base p-1">
        {([['duration', 'For a length of time', Hourglass], ['toTime', 'Until a time of day', Target]] as const).map(([id, label, Icon]) => (
          <button key={id} role="radio" aria-checked={cue.mode === id} onClick={() => set({ mode: id })}
            className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm ${cue.mode === id ? 'bg-preview font-semibold text-onaccent' : 'text-muted hover:text-ink'}`}><Icon size={15} aria-hidden /> {label}</button>
        ))}
      </div>
      {cue.mode === 'duration' ? (
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <input type="number" aria-label="Countdown minutes" min={0} max={1439} value={min} className={`${field} w-20 text-center`}
              onChange={(e) => set({ durationSec: Math.max(1, Math.min(86399, (Number(e.target.value) || 0) * 60 + sec)) })} /> min
            <input type="number" aria-label="Countdown seconds" min={0} max={59} value={sec} className={`${field} w-20 text-center`}
              onChange={(e) => set({ durationSec: Math.max(1, Math.min(86399, min * 60 + Math.min(59, Number(e.target.value) || 0))) })} /> sec
          </div>
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((p) => <button key={p} aria-pressed={cue.durationSec === p} onClick={() => set({ durationSec: p })} className={`rounded-lg px-2.5 py-1 text-xs ${cue.durationSec === p ? 'bg-preview font-semibold text-onaccent' : 'bg-raised text-muted hover:text-ink'}`}>{p / 60} min</button>)}
          </div>
        </div>
      ) : (
        <label className="flex items-center gap-2">Count down to
          <input type="time" aria-label="Countdown target time" value={cue.toTime} className={field} onChange={(e) => { if (/^\d\d:\d\d$/.test(e.target.value)) set({ toTime: e.target.value }) }} />
        </label>
      )}
      {cue.mode === 'toTime' && (
        <TimePassed toTime={cue.toTime} />
      )}
      <label className="flex flex-col gap-1">Caption (empty keeps the countdown’s own)
        <input value={cue.caption} maxLength={120} placeholder="The service starts in" aria-label="Countdown caption" className={field} onChange={(e) => set({ caption: e.target.value })} />
      </label>
    </div>
  )
}

/** Add content > Countdown: a countdown as an item in the open service. */
export function AddCountdownDialog() {
  const { setDialog, addCountdownItem, settings } = useOperator()
  const cd = settings.countdown
  const [cue, setCue] = useState<CountdownCue>({ ...DEFAULT_COUNTDOWN_CUE, mode: cd.mode === 'toTime' ? 'toTime' : 'duration', durationSec: cd.durationSec, toTime: cd.toTime })
  const ok = isCountdownCue(cue)
  return (
    <Modal title="Add a countdown to the service" width={480}>
      <div className="flex flex-col gap-4">
        <CueFields cue={cue} onChange={setCue} />
        <p className="text-xs text-muted">Going live with this item starts the countdown on the screens. It starts with the countdown’s current look and keeps its own from then on: Edit on it changes this countdown only. The next slide of the service takes it away.</p>
        <div className="flex justify-end gap-2">
          <button className="rounded-lg border border-line bg-raised px-3 py-2 text-xs hover:border-muted" onClick={() => setDialog(null)}>Cancel</button>
          <button disabled={!ok} className="rounded-lg bg-preview px-4 py-2 text-xs font-semibold text-onaccent disabled:opacity-45" onClick={() => { void addCountdownItem(cue); setDialog(null) }}>Add {describeCue(cue).toLowerCase()}</button>
        </div>
      </div>
    </Modal>
  )
}

/** The details of a countdown item in the service: change its timing (this service only). */
export function CountdownItemDetails({ itemId, cue, title, background }: { itemId: number; cue: CountdownCue; title: string; background: string }) {
  const updateItemNow = useOperator((s) => s.updateItemNow)
  const ownCaption = useOperator((s) => s.settings.countdown.caption)
  const save = (c: CountdownCue) => { if (isCountdownCue(c)) void updateItemNow(itemId, { slide: { title, text: cueText(c, ownCaption), background, countdown: c } }) }
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-line bg-base p-3">
      <h4 className="flex items-center gap-2 text-sm font-semibold text-ink"><Hourglass size={15} aria-hidden /> {describeCue(cue)}</h4>
      <CueFields cue={cue} onChange={save} />
    </div>
  )
}

/**
 * Round 101: a countdown item's slide card shows the real countdown (the look made in the Countdown editor, with this item's time
 * and caption), standing still at its starting time, instead of a plain text slide.
 */
export function CountdownCard({ cue, w, h }: { cue: CountdownCue; w: number; h: number }) {
  const screen = useOperator((s) => s.settings.countdown)
  const designs = useOperator((s) => s.settings.countdownDesigns)
  const overlay = useOverlays((s) => s.state)
  const now = useNow(cue.mode === 'toTime' ? 1000 : 60_000)
  const cd = applyCue(screen, cue)
  const frozen = cue.mode === 'duration' ? cue.durationSec * 1000 : Math.max(0, msUntilTime(cue.toTime, now)) || undefined // passed: the card shows the end text, as the screen would
  return <Stage w={w} h={h}><CountdownView cd={cd} overlay={overlay} now={now} w={w} h={h} still frozenMs={frozen} designs={designs} /></Stage>
}
