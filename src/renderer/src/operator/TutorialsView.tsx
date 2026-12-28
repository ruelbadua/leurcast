import { Check, GraduationCap, Play, RotateCcw } from 'lucide-react'
import { TUTORIALS } from '@shared/tutorials'
import { runTutorial } from './helpStore'
import { useOperator } from './store'
import { useTutorial, whyNotNow } from './tutorialStore'

/** Round 212: the tutorials in Help. `mayStart` is false over an editor, which a tutorial would close. */
export function TutorialsView({ mayStart }: { mayStart: boolean }) {
  const { done, now, left } = useTutorial()
  useOperator((s) => s.live) // looks again when something goes live or off
  const why = mayStart ? whyNotNow() : 'Close the editor to start a tutorial.'
  const n = TUTORIALS.filter((t) => done.includes(t.id)).length, next = TUTORIALS.find((t) => !done.includes(t.id))
  return (
    <div className="min-h-0 flex-1 overflow-auto pr-1" data-tutorials>
      <div className="mb-3 flex items-start gap-3 rounded-xl border border-preview/40 bg-preview/5 p-3">
        <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-preview/15"><GraduationCap size={18} className="text-preview" /></span>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-ink">Learn by doing</h3>
          <p className="text-xs text-muted">A card points at what to press, waits until you have done it, and goes on. It never presses anything for you. Live buttons are practised in Rehearsal: nothing reaches the screens.</p>
        </div>
        <span className="shrink-0 text-xs text-muted" role="status">{n} of {TUTORIALS.length} done</span>
      </div>
      {why && <p role="alert" className="mb-3 rounded-lg border border-warn/50 bg-warn/10 px-3 py-2 text-sm text-warn" data-tutorials-wait>{why}</p>}
      <ol className="grid grid-cols-1 gap-2 pb-1 sm:grid-cols-2">
        {TUTORIALS.map((t, i) => {
          const ok = done.includes(t.id), on = now?.t.id === t.id, at = left[t.id] ?? 0 // Round 221: the step where it was left
          return (
            <li key={t.id} className={`flex items-center gap-3 rounded-xl border bg-raised/40 p-3 ${t === next ? 'border-preview' : 'border-line'}`}>
              <span aria-hidden className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold ${ok ? 'bg-ok/20 text-ok' : 'bg-preview/15 text-ink'}`}>{ok ? <Check size={15} /> : i + 1}</span>
              <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-ink">{t.title}{ok && <span className="sr-only"> (done)</span>}</span><span className="block text-xs text-muted">{t.about}</span><span className="mt-0.5 block text-[11px] text-muted">About {t.minutes} minutes{t.rehearsal ? ' · in Rehearsal' : ''}{at > 0 && <b className="text-ink" data-tutorial-left={at}> · you were at step {at + 1} of {t.steps.length}</b>}</span></span>
              <span className="flex shrink-0 flex-col gap-1.5">
              {at > 0 && <button type="button" data-tutorial-goon={t.id} disabled={!!why} onClick={() => runTutorial(t.id, true)} aria-label={`Go on: ${t.title}`}
                className="flex items-center justify-center gap-1.5 rounded-lg bg-preview px-3 py-1.5 text-xs font-semibold text-onaccent disabled:opacity-45"><Play size={13} aria-hidden /> Go on</button>}
              <button type="button" data-tutorial-start={t.id} disabled={!!why} onClick={() => runTutorial(t.id)} aria-label={`${on || at ? 'Start again' : ok ? 'Do it again' : 'Start'}: ${t.title}`}
                className={`flex shrink-0 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-45 ${t === next && !at ? 'bg-preview text-onaccent' : 'border border-line bg-raised text-ink hover:border-muted'}`}>{ok || on || at ? <RotateCcw size={13} aria-hidden /> : <Play size={13} aria-hidden />}{ok || on || at ? 'Again' : 'Start'}</button>
              </span>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
