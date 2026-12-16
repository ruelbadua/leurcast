import { useEffect, useState } from 'react'
import { Circle, Clock3, Play, Plus, Square, Trash2 } from 'lucide-react'
import { can } from '@shared/license'
import { MAX_TIMELINE_CUES, formatCueTime, itemOfSlide, parseCueTime, sortCues, timelineKey, timelineLength, type TimelineCue } from '@shared/timeline'
import { useOperator } from './store'
import { useLicense, requireFeature } from './licenseStore'
import { installTimeline, useTimeline } from './timelineStore'

const btn = 'flex items-center gap-1 rounded-sm border border-line bg-raised px-2 py-1 text-xs text-ink hover:border-muted disabled:opacity-45'
const field = 'rounded-sm border border-line bg-base px-1.5 py-1 text-xs text-ink'

/**
 * Round 56: the timeline of the selected service item. Record it by going live on the item's first slide and pressing Next with
 * the music, or type the times. Each cue moves to the next slide or runs a macro (lights, camera, props…).
 */
export function TimelineControl() {
  useEffect(() => installTimeline(), [])
  const mode = useOperator((s) => s.mode)
  const selectedId = useOperator((s) => s.selectedId)
  const timelines = useOperator((s) => s.settings.timelines)
  const macros = useOperator((s) => s.settings.macros)
  const save = useOperator((s) => s.saveSetting)
  const running = useTimeline((s) => s.running)
  const recording = useTimeline((s) => s.recording)
  const now = useTimeline((s) => s.now)
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<Record<number, string>>({})
  const itemId = mode === 'playlists' && selectedId ? itemOfSlide(selectedId) : null
  if (itemId === null) return null
  const key = timelineKey(itemId)
  const cues = timelines?.[key] ?? []
  const commit = (next: TimelineCue[]) => {
    const all = { ...(timelines ?? {}) }
    if (next.length) all[key] = sortCues(next); else delete all[key]
    void save('timelines', all)
  }
  const mine = running?.itemId === itemId
  const rec = recording?.itemId === itemId ? recording : null
  const elapsed = mine && running ? now - running.startedAt : rec?.startedAt != null ? now - rec.startedAt : 0
  const gate = async (fn: () => void) => { if (await requireFeature('automation')) fn() }

  return (
    <div className="mt-3 flex flex-col gap-2 border-t border-line pt-3 text-xs text-muted" data-timeline>
      <div className="flex items-center gap-2">
        <Clock3 size={14} aria-hidden />
        <button className="text-left text-ink hover:underline" aria-expanded={open} onClick={() => setOpen(!open)}>
          Timeline{cues.length ? `: ${cues.length} cue${cues.length === 1 ? '' : 's'}, ${formatCueTime(timelineLength(cues))}` : ' (none)'}
        </button>
        <span className="flex-1" />
        {mine && <span className="tabular-nums text-ok" data-timeline-running>{formatCueTime(elapsed)}</span>}
        {rec && <span className="tabular-nums text-live" data-timeline-recording>{rec.startedAt === null ? 'Go live on the first slide…' : `● ${formatCueTime(elapsed)} · ${rec.cues.length}`}</span>}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {!rec && !mine && <button className={btn} disabled={cues.length === 0} title="Start it now (it also starts by itself when the item's first slide goes live)" onClick={() => void gate(() => useTimeline.getState().play(itemId))}><Play size={12} aria-hidden /> Play</button>}
        {mine && <button className={btn} onClick={() => useTimeline.getState().stop()} data-timeline-stop><Square size={12} aria-hidden /> Stop</button>}
        {!rec && <button className={btn} title="Go live on the item's first slide, then press Next with the music; each change is kept at its time" onClick={() => void gate(() => { useTimeline.getState().record(itemId); setOpen(true) })} data-timeline-record><Circle size={12} aria-hidden className="text-live" /> Record timing</button>}
        {rec && <>
          <button className={btn} onClick={() => void useTimeline.getState().finishRecording(true)} data-timeline-save><Square size={12} aria-hidden /> Stop and save</button>
          <button className={btn} onClick={() => void useTimeline.getState().finishRecording(false)}>Cancel</button>
        </>}
      </div>
      {open && (
        <div className="flex flex-col gap-1" data-timeline-cues>
          {cues.length === 0 && <p>No cues yet. Record the timing, or add cues and type their times (minutes:seconds.tenths after the first slide).</p>}
          {cues.map((c, i) => (
            <div key={i} className={`flex items-center gap-1.5 ${mine && running && running.next === i ? 'text-ok' : ''}`} data-timeline-cue={i}>
              <input className={`${field} w-16 tabular-nums`} aria-label={`Time of cue ${i + 1}`} value={draft[i] ?? formatCueTime(c.atMs)} onChange={(e) => setDraft({ ...draft, [i]: e.target.value })}
                onBlur={() => { const v = draft[i]; if (v === undefined) return; const ms = parseCueTime(v); setDraft(({ [i]: _, ...rest }) => rest); if (ms !== null) commit(cues.map((x, j) => (j === i ? { ...x, atMs: ms } : x))) }}
                onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />
              <select className={`${field} min-w-0 flex-1`} aria-label={`What cue ${i + 1} does`} value={c.do === 'next' ? 'next' : `macro:${c.macroId}`}
                onChange={(e) => { const v = e.target.value; commit(cues.map((x, j) => (j === i ? (v === 'next' ? { atMs: x.atMs, do: 'next' } : { atMs: x.atMs, do: 'macro', macroId: v.slice(6) }) : x))) }}>
                <option value="next">Next slide</option>
                {macros.length > 0 && <optgroup label="Run a macro">{macros.map((m) => <option key={m.id} value={`macro:${m.id}`}>{m.name}</option>)}</optgroup>}
                {c.do === 'macro' && !macros.some((m) => m.id === c.macroId) && <option value={`macro:${c.macroId}`}>(deleted macro)</option>}
              </select>
              <button aria-label={`Remove cue ${i + 1}`} className="rounded-sm p-1 hover:text-live" onClick={() => commit(cues.filter((_, j) => j !== i))}><Trash2 size={13} /></button>
            </div>
          ))}
          <div className="flex gap-1.5">
            <button className={btn} disabled={cues.length >= MAX_TIMELINE_CUES} onClick={() => commit([...cues, { atMs: timelineLength(cues) + 5000, do: 'next' }])}><Plus size={12} aria-hidden /> Add a cue</button>
            {cues.length > 0 && <button className={btn} onClick={() => commit([])}>Clear</button>}
          </div>
          {!can(useLicense.getState().state, 'automation') && <p className="text-warn">Timelines run with LeurCast Studio.</p>}
        </div>
      )}
    </div>
  )
}
