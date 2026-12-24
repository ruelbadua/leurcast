import { useEffect, useRef } from 'react'
import { Gauge } from 'lucide-react'
import { profileEffects, suggestedProfile } from '@shared/performance'
import { governorStep, initialGov, levelEffects, LEVEL_TEXT } from '@shared/perfGovernor'
import { useMedia } from './mediaStore'
import { usePerf } from './perfStore'
import { openSettingsAt } from './SettingsDialog'
import { useOperator } from './store'

/**
 * The performance engine at work: applies "reduce window animations" to the operator window, and in Auto runs the governor
 * (Round 162): it lightens the operator window one step when the computer stays overloaded and gives it back, one step at a
 * time, when the computer has stayed calm. It changes only what it can give back, remembers what it changed, and leaves alone a
 * setting the operator changed themselves. The audience screens, the stream and recordings are never touched. On a first run
 * in Auto, a slower computer starts with still previews.
 */
const GOV_KEY = 'shepherd.govChanged'
type Changed = { livePreviews?: boolean; reduceMotion?: boolean }
const readChanged = (): Changed => { try { return JSON.parse(localStorage.getItem(GOV_KEY) || '{}') as Changed } catch { return {} } }
const writeChanged = (c: Changed): void => { try { if (c.livePreviews || c.reduceMotion) localStorage.setItem(GOV_KEY, JSON.stringify(c)); else localStorage.removeItem(GOV_KEY) } catch { /* private mode */ } }

export function usePerformanceEngine(): void {
  const perf = useOperator((s) => s.settings.performance)
  const ready = useOperator((s) => s.ready)
  useEffect(() => {
    if (perf?.reduceMotion) document.documentElement.setAttribute('data-reduce-motion', '')
    else document.documentElement.removeAttribute('data-reduce-motion')
  }, [perf?.reduceMotion])
  const watching = ready && perf?.profile === 'auto' && perf.autoAdapt
  const use = usePerf((s) => s.use)
  useEffect(() => (watching ? use() : undefined), [watching, use])
  const samples = usePerf((s) => s.samples)
  const hardware = usePerf((s) => s.hardware)
  // when the live picture last changed: the governor waits a few seconds after it, so it never acts during a transition
  const liveRev = useOperator((s) => s.live.revision)
  const liveAt = useRef(0)
  useEffect(() => { liveAt.current = Date.now() }, [liveRev])
  const userKept = useRef<Changed>({})
  const lastAt = useRef(0)
  useEffect(() => {
    const last = samples[samples.length - 1]
    if (!watching || !last || last.at === lastAt.current) return
    lastAt.current = last.at
    const s = useOperator.getState()
    const pb = useMedia.getState().playback
    const playingVideo = pb.asset?.kind === 'video' && pb.status === 'playing' && !pb.detached
    const g = usePerf.getState()
    const next = governorStep(g.gov, {
      at: last.at, cpu: last.systemCpu, memPct: last.memTotalMB > 0 ? (100 * last.memUsedMB) / last.memTotalMB : 0,
      dropRate: playingVideo && typeof pb.dropRate === 'number' ? pb.dropRate : null, liveChangedAt: liveAt.current
    })
    g.setGov(next)
    // a setting the governor turned off and the operator turned back on is theirs: it is not touched again this session
    const changed = readChanged()
    if (changed.livePreviews && s.settings.livePreviews !== false) { userKept.current.livePreviews = true; delete changed.livePreviews; writeChanged(changed) }
    if (changed.reduceMotion && !s.settings.performance?.reduceMotion) { userKept.current.reduceMotion = true; delete changed.reduceMotion; writeChanged(changed) }
    if (next.level === g.gov.level) return
    const eff = levelEffects(next.level)
    const c = readChanged()
    if (eff.stillPreviews && s.settings.livePreviews !== false && !userKept.current.livePreviews) { c.livePreviews = true; void s.saveSetting('livePreviews', false) }
    if (!eff.stillPreviews && c.livePreviews) { delete c.livePreviews; void s.saveSetting('livePreviews', true) }
    const pf = s.settings.performance
    if (pf) {
      if (eff.noWindowAnimations && !pf.reduceMotion && !userKept.current.reduceMotion) { c.reduceMotion = true; void s.saveSetting('performance', { ...pf, reduceMotion: true }) }
      if (!eff.noWindowAnimations && c.reduceMotion) { delete c.reduceMotion; void s.saveSetting('performance', { ...pf, reduceMotion: false }) }
    }
    writeChanged(c)
    s.showInfo(next.level > g.gov.level
      ? `The computer is very busy, so the operator window is lighter for now (${LEVEL_TEXT[next.level].replace(/^Lighter: /, '')}). The audience screens are unchanged. It goes back by itself when the computer is calm.`
      : `The computer is calm again, so the operator window is back to ${next.level === 0 ? 'how you set it' : 'one step lighter'}.`)
  }, [samples, watching])
  // Auto adapting switched off while lighter: give back what the governor changed.
  useEffect(() => {
    if (!ready || watching) return
    const c = readChanged()
    if (!c.livePreviews && !c.reduceMotion) return
    const s = useOperator.getState()
    if (c.livePreviews) void s.saveSetting('livePreviews', true)
    if (c.reduceMotion && s.settings.performance) void s.saveSetting('performance', { ...s.settings.performance, reduceMotion: false })
    writeChanged({})
    usePerf.getState().setGov(initialGov())
  }, [ready, watching])
  // First run in Auto: set the previews to suit this computer once.
  useEffect(() => {
    if (!ready || !hardware || perf?.profile !== 'auto') return
    let done = false
    try { done = localStorage.getItem('shepherd.autoProfileApplied') === '1'; localStorage.setItem('shepherd.autoProfileApplied', '1') } catch { done = true }
    if (done) return
    const eff = profileEffects(suggestedProfile(hardware))
    const s = useOperator.getState()
    if ((s.settings.livePreviews !== false) !== eff.livePreviews) void s.saveSetting('livePreviews', eff.livePreviews)
  }, [ready, hardware, perf?.profile])
}

/** A small reading in the top bar (Settings > Performance > Meter in the top bar). Click it for the Performance page. */
export function PerfMeter() {
  const use = usePerf((s) => s.use)
  useEffect(() => use(), [use])
  const last = usePerf((s) => s.samples[s.samples.length - 1])
  const cpu = Math.round(last?.systemCpu ?? 0), mem = last ? Math.round((100 * last.memUsedMB) / last.memTotalMB) : 0
  const tone = (v: number) => (v >= 85 ? 'text-live' : v >= 65 ? 'text-warn' : 'text-ok')
  return (
    <button onClick={() => openSettingsAt('performance')} title={`Processor ${cpu}% · memory ${mem}% · this app ${Math.round(last?.appCpu ?? 0)}%. Click for Performance.`}
      aria-label={`Performance: processor ${cpu} percent, memory ${mem} percent`} className="flex h-8 shrink-0 items-center gap-2 rounded-full border border-line px-2.5 text-[11px] font-semibold tabular-nums text-muted hover:border-muted">
      <Gauge size={14} aria-hidden /><span className={tone(cpu)}>CPU {cpu}%</span><span className={tone(mem)}>RAM {mem}%</span>
    </button>
  )
}
