import { useEffect, useMemo, useState } from 'react'
import { CheckCircle2, CircleHelp, Cpu, MemoryStick, MonitorCog, RefreshCw, Sparkles, TriangleAlert, XCircle } from 'lucide-react'
import { profileEffects } from '@shared/performance'
import { parseSpeedRun } from '@shared/speedCheck'
import { PROFILE_TEXT, assess, bottlenecks, matchingProfile, profileChanges, profileSettings, speedSummary, streamAfter, type DecoderInfo, type GpuSample, type Level, type SystemInfo, type SystemProfileId, type Tier } from '@shared/systemInfo'
import { usePerf } from './perfStore'
import { Card } from './settingsUi'
import { useOperator } from './store'
import { useControl } from './controlStore'
import { confirmAsk } from './confirm'
import { biggestNote, type ProcBreakdown } from '@shared/processBreakdown'
import { loopReportLine, type LoopReport } from '@shared/loopReport'
import { svgMotion } from '@shared/motionDesigns'

/**
 * Round 154: Settings › Performance › System information: what this computer is, how it suits each part of the work, what is
 * holding it back right now, and the four profiles with "Recommended for this computer". Applying a profile shows what changes
 * first, is refused while the stream or a recording runs, and never touches the cameras.
 */

const NA = <span className="text-muted">Not available</span>
const gb = (mb: number | null | undefined): string => (mb ? `${(mb / 1024).toFixed(mb >= 10240 ? 0 : 1)} GB` : '')

const DECODERS: { codec: string; label: string; type: string }[] = [
  { codec: 'h264', label: 'H.264', type: 'video/mp4; codecs="avc1.640028"' },
  { codec: 'hevc', label: 'HEVC (H.265)', type: 'video/mp4; codecs="hvc1.1.6.L120.90"' },
  { codec: 'vp9', label: 'VP9', type: 'video/webm; codecs="vp09.00.40.08"' },
  { codec: 'av1', label: 'AV1', type: 'video/mp4; codecs="av01.0.08M.08"' }
]

/** Asks the browser engine how it would play 1080p30 of each codec; "power efficient" means the graphics card decodes it. */
async function detectDecoders(): Promise<DecoderInfo[]> {
  const mc = navigator.mediaCapabilities
  if (!mc?.decodingInfo) return []
  return Promise.all(DECODERS.map(async (d) => {
    try {
      const r = await mc.decodingInfo({ type: 'file', video: { contentType: d.type, width: 1920, height: 1080, bitrate: 8_000_000, framerate: 30 } })
      return { codec: d.codec, label: d.label, supported: r.supported, smooth: r.smooth, hardware: r.powerEfficient }
    } catch { return { codec: d.codec, label: d.label, supported: false, smooth: false, hardware: false } }
  }))
}

function LevelIcon({ level }: { level: Level }) {
  if (level === 'good') return <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-ok" aria-label="Good" />
  if (level === 'warn') return <TriangleAlert size={15} className="mt-0.5 shrink-0 text-warn" aria-label="Caution" />
  if (level === 'bad') return <XCircle size={15} className="mt-0.5 shrink-0 text-live" aria-label="Problem" />
  return <CircleHelp size={15} className="mt-0.5 shrink-0 text-muted" aria-label="Not measured" />
}

function Meter({ label, pct, text }: { label: string; pct: number | null; text: string }) {
  const tone = pct === null ? 'bg-line' : pct >= 85 ? 'bg-live' : pct >= 65 ? 'bg-warn' : 'bg-ok'
  return (
    <div className="flex flex-col gap-1 rounded-lg border border-line bg-panel p-2.5" data-sys-meter={label}>
      <div className="flex items-baseline justify-between gap-2 text-xs"><span className="font-semibold text-ink">{label}</span><span className="tabular-nums text-muted">{text}</span></div>
      <div className="h-1.5 overflow-hidden rounded-full bg-raised"><div className={`h-full rounded-full ${tone}`} style={{ width: `${pct === null ? 0 : Math.min(100, pct)}%` }} /></div>
    </div>
  )
}

/**
 * Round 162: what each LeurCast window and process uses now, so a Task Manager total ("LeurCast (16) 1.7 GB") can be split by window.
 * Read every two seconds, only while this page is open.
 */
export function ProcessBreakdownCard() {
  const [b, setB] = useState<ProcBreakdown | null>(null)
  useEffect(() => {
    let alive = true
    const tick = () => void window.api.perf.processes().then((x) => { if (alive) setB(x) }).catch(() => undefined)
    tick()
    const t = setInterval(tick, 2000)
    return () => { alive = false; clearInterval(t) }
  }, [])
  const note = b ? biggestNote(b) : null
  const max = b ? Math.max(1, ...b.rows.map((r) => r.memMB)) : 1
  return (
    <Card title="What each window uses">
      <div className="flex flex-col gap-2" data-sys-processes>
        {!b ? <p className="text-sm text-muted">Measuring…</p> : (
          <>
            <table className="w-full table-fixed text-sm">
              <thead><tr className="text-left text-xs text-muted"><th className="w-[58%] pb-1 font-medium">Window or part</th><th className="pb-1 text-right font-medium">Processor</th><th className="pb-1 text-right font-medium">Memory</th></tr></thead>
              <tbody>
                {b.rows.map((r) => (
                  <tr key={r.role} data-proc-role={r.role} className="border-t border-line/60">
                    <td className="truncate py-1 pr-2 text-ink" title={r.label}>{r.label}</td>
                    <td className="py-1 text-right tabular-nums text-ink">{b.note ? '…' : `${r.cpu.toFixed(1)}%`}</td>
                    <td className="py-1 text-right tabular-nums text-ink"><span className="mr-2 inline-block h-1.5 w-12 overflow-hidden rounded bg-line align-middle"><span className="block h-full bg-preview" style={{ width: `${Math.round((100 * r.memMB) / max)}%` }} /></span>{r.memMB >= 1024 ? `${(r.memMB / 1024).toFixed(2)} GB` : `${r.memMB} MB`}</td>
                  </tr>
                ))}
                <tr className="border-t border-line font-semibold"><td className="py-1 text-ink">LeurCast in all</td><td className="py-1 text-right tabular-nums text-ink">{b.note ? '…' : `${b.totalCpu.toFixed(1)}%`}</td><td className="py-1 text-right tabular-nums text-ink">{(b.totalMemMB / 1024).toFixed(2)} GB</td></tr>
              </tbody>
            </table>
            {b.jobs.length > 0 && <p className="text-xs text-ink" data-sys-jobs>Also running (listed apart in Task Manager): {b.jobs.join('; ')}.</p>}
            {note && <p className="text-xs text-ink" data-sys-biggest>{note}</p>}
            <p className="text-[11px] text-muted">Processor is the share of the whole computer, as Task Manager shows it. Phones, tablets and the technician desk run on their own devices and use almost nothing here. Closed windows use nothing.</p>
          </>
        )}
      </div>
    </Card>
  )
}

/**
 * Round 167: whether the moving picture on the stream (and an own-size recording, drawn by the same window) plays its made video
 * (the graphics chip decodes it) or is drawn by the processor 30 times a second. Asked every 3 s while this page is open.
 */
export function StreamLoopLine() {
  const designs = useOperator((s) => s.settings.motionDesigns)
  const [r, setR] = useState<LoopReport | null>(null)
  const [asked, setAsked] = useState(false)
  useEffect(() => {
    let alive = true
    const tick = () => void window.api.perf.streamLoops().then((x) => { if (alive) { setR(x); setAsked(true) } }).catch(() => setAsked(true))
    tick()
    const t = setInterval(tick, 3000)
    return () => { alive = false; clearInterval(t) }
  }, [])
  const name = (id: string): string => svgMotion(id)?.name ?? designs?.find((d) => d.id === id)?.name ?? 'own design'
  const line = loopReportLine(r, name)
  const level: Level | null = line.state === 'video' ? 'good' : line.state === 'drawn' || line.state === 'mixed' ? 'warn' : null
  return (
    <div className="mt-3 flex items-start gap-2 rounded-lg border border-line bg-panel p-2.5 text-sm" data-sys-stream-loop={asked ? line.state : 'asking'}>
      {level ? <LevelIcon level={level} /> : <MonitorCog size={15} className="mt-0.5 shrink-0 text-muted" aria-hidden />}
      <span><span className="block font-semibold text-ink">Loop on stream: <span data-sys-stream-loop-text>{asked ? line.text : '…'}</span></span>
        <span className="block text-xs text-muted">{line.state === 'video' ? 'Played from its made video: the graphics chip decodes it, the processor stays free for the encoder.'
          : line.state === 'drawn' || line.state === 'mixed' ? 'Drawn by the processor: its video is not made yet (made only while nothing is live) or it cannot have one (own colours or speed set on a slide).'
            : 'Shown while the stream or an own-size recording runs.'}</span></span>
    </div>
  )
}

export function SystemInfoSection() {
  const { settings, saveSetting } = useOperator()
  const stream = useControl((c) => c.stream)
  const record = useControl((c) => c.record)
  const { samples } = usePerf()
  const [info, setInfo] = useState<SystemInfo | null>(null)
  const [busy, setBusy] = useState(false)
  const [gpu, setGpu] = useState<GpuSample | null>(null)
  const [gpuTried, setGpuTried] = useState(false)
  const [decoders, setDecoders] = useState<DecoderInfo[] | null>(null)
  const [picked, setPicked] = useState<SystemProfileId>('recommended')
  const [applied, setApplied] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    void window.api.perf.system().then((i) => { if (alive) setInfo(i) })
    void detectDecoders().then((d) => { if (alive) setDecoders(d) })
    // Graphics-card use: only while this page is open, every 5 seconds, one reading at a time.
    const tick = () => void window.api.perf.gpu().then((g) => { if (alive) { setGpu(g); setGpuTried(true) } }).catch(() => setGpuTried(true))
    tick()
    const t = setInterval(tick, 5000)
    return () => { alive = false; clearInterval(t) }
  }, [])

  const speedRun = useMemo(() => { try { return parseSpeedRun(JSON.parse(localStorage.getItem('shepherd.speedCheck') ?? 'null')) } catch { return null } }, [info])
  const live = stream.state === 'live' || stream.state === 'reconnecting' || stream.state === 'starting'
  const recording = record.state === 'recording' || record.state === 'starting'
  const measured = {
    speed: speedSummary(speedRun), twoCameras: settings.twoCameraCheck?.verdict ?? null, samples, gpu,
    stream: live ? { live: true, speed: stream.speed, fps: stream.fps, targetFps: settings.stream.fps, dropped: stream.dropped, bitrateKbps: stream.bitrateKbps, targetKbps: settings.stream.videoKbps } : null,
    h264Hardware: decoders ? decoders.find((d) => d.codec === 'h264')?.hardware ?? null : null
  }
  const a = info ? assess(info, measured) : null
  const cur = { perf: settings.livePreviews !== false ? 'quality' : settings.performance.reduceMotion ? 'saver' : 'balanced', width: settings.stream.width, height: settings.stream.height, fps: settings.stream.fps, videoKbps: settings.stream.videoKbps, encoder: settings.stream.encoder }
  const tierOf = (id: SystemProfileId): Tier => (id === 'recommended' ? a?.tier ?? 'balanced' : id)
  const plan = info ? profileSettings(tierOf(picked), info) : null
  const changes = plan ? profileChanges(plan, cur) : []
  const now = info ? matchingProfile(info, cur) : null
  const issues = info ? bottlenecks(info, measured, Date.now(), settings.stream.encoder) : []
  const last = samples[samples.length - 1]

  const apply = async () => {
    if (!plan) return
    if (live || recording) { setApplied('Not changed: stop the stream and the recording first. The stream size changes only between services.'); return }
    if (!changes.length) { setApplied('Already set: nothing to change.'); return }
    if (!(await confirmAsk(`Apply “${PROFILE_TEXT[picked].name}”?\n\n${changes.map((c) => `• ${c}`).join('\n')}\n\nCameras, screens, destinations and keys are not changed. You can change any of these by hand afterwards.`))) return
    const eff = profileEffects(plan.perf)
    await saveSetting('performance', { ...settings.performance, profile: plan.perf, reduceMotion: eff.reduceMotion })
    await saveSetting('livePreviews', eff.livePreviews)
    await saveSetting('stream', streamAfter(settings.stream, plan))
    setApplied(`Applied “${PROFILE_TEXT[picked].name}”.${plan.stream.videoKbps > settings.stream.videoKbps ? ` Check that the internet upload carries about ${Math.round(plan.stream.videoKbps * 1.3 / 100) / 10} Mbps (Settings › Streaming › Check the connection).` : ''}`)
  }

  const refresh = async () => { setBusy(true); try { setInfo(await window.api.perf.system(true)) } finally { setBusy(false) } }
  const activeGpu = info?.gpus.find((g) => g.active) ?? null

  return (
    <>
      <Card title="Recommended for this computer">
        <div data-sys-recommend className="flex flex-col gap-3">
          {!a ? <p className="text-sm text-muted">Detecting this computer… (a few seconds; the graphics-card encoders are tested one at a time)</p> : (
            <>
              <div className={`flex items-start gap-2 rounded-lg border p-3 ${a.overall.level === 'good' ? 'border-ok/40 bg-ok/10' : a.overall.level === 'bad' ? 'border-live/40 bg-live/10' : 'border-warn/50 bg-warn/10'}`}>
                <LevelIcon level={a.overall.level} />
                <span className="text-sm"><span className="block font-semibold text-ink" data-sys-overall>{a.overall.text}</span><span className="block text-xs text-muted">Recommended here: <b className="text-ink">{PROFILE_TEXT[a.tier === 'high' ? 'high' : a.tier].name}</b>. Based on {a.reason}</span>
                  {a.needsSpeedCheck && <span className="mt-1 block text-xs text-preview">Run the speed check above: if it confirms this computer, High Performance becomes the recommendation.</span>}</span>
              </div>
              <div role="radiogroup" aria-label="System profile" className="grid grid-cols-2 gap-2">
                {(['recommended', 'high', 'balanced', 'saver'] as SystemProfileId[]).map((id) => {
                  const t = tierOf(id), ps = info ? profileSettings(t, info) : null
                  const isNow = id !== 'recommended' && now === id
                  return (
                    <button key={id} role="radio" aria-checked={picked === id} onClick={() => { setPicked(id); setApplied(null) }} data-sys-profile={id}
                      className={`flex flex-col gap-1 rounded-xl border px-3 py-2.5 text-left ${picked === id ? 'border-preview bg-preview/10' : 'border-line bg-raised hover:border-muted'}`}>
                      <span className="flex items-center gap-1 text-sm font-semibold text-ink">{id === 'recommended' && <Sparkles size={13} className="text-preview" aria-hidden />}{PROFILE_TEXT[id].name}</span>
                      <span className="text-[11px] text-muted">{PROFILE_TEXT[id].blurb}</span>
                      {ps && <span className="mt-auto text-[11px] tabular-nums text-ink">Stream {ps.stream.width}×{ps.stream.height} {ps.stream.fps} fps · {ps.stream.videoKbps / 1000} Mbps · {ps.stream.encoder === 'libx264' ? 'processor' : 'graphics card'}{id === 'recommended' ? ` (= ${PROFILE_TEXT[t].name})` : ''}</span>}
                      {isNow && <span className="text-[11px] font-semibold text-ok">In use now</span>}
                    </button>
                  )
                })}
              </div>
              <div className="flex flex-col gap-1 rounded-lg border border-line bg-panel p-3 text-xs" data-sys-changes>
                <span className="font-semibold text-ink">{changes.length ? 'Applying it changes:' : 'Your settings already match this profile.'}</span>
                {changes.map((c) => <span key={c}>• {c}</span>)}
                <span className="text-muted">Never changed: the cameras and the two-camera setup, the screens, stream destinations and keys. The audience screen always keeps full quality.</span>
              </div>
              <div className="flex items-center gap-3">
                <button onClick={() => void apply()} disabled={live || recording} data-sys-apply className="rounded-lg bg-preview px-4 py-2 text-sm font-semibold text-onaccent disabled:opacity-50">{picked === 'recommended' ? 'Apply recommended for this computer' : `Apply ${PROFILE_TEXT[picked].name}`}</button>
                {(live || recording) && <span className="text-xs text-warn">Not while the stream or a recording runs.</span>}
                {applied && <span className="text-xs text-ink" data-sys-applied>{applied}</span>}
              </div>
            </>
          )}
        </div>
      </Card>

      <Card title="What slows it down right now">
        <ul className="flex flex-col gap-2" data-sys-bottlenecks>
          {issues.map((b, i) => (
            <li key={`${b.id}${i}`} className={`flex items-start gap-2 rounded-lg border p-2.5 text-sm ${b.level === 'bad' ? 'border-live/40 bg-live/10' : 'border-warn/50 bg-warn/10'}`}>
              <LevelIcon level={b.level} /><span><span className="block font-semibold text-ink">{b.title}</span><span className="block text-xs">{b.fix}</span></span>
            </li>
          ))}
          {info && !issues.length && <li className="flex items-center gap-2 text-sm text-ink"><CheckCircle2 size={15} className="text-ok" aria-hidden /> Nothing: the processor, memory{gpu ? ', graphics card' : ''}{live ? ' and stream' : ''} have room to spare.</li>}
        </ul>
        <StreamLoopLine />
        {a && (
          <ul className="mt-3 grid grid-cols-2 gap-2" data-sys-suitability>
            {a.suitability.map((x) => (
              <li key={x.id} className="flex items-start gap-2 rounded-lg border border-line bg-panel p-2.5 text-sm"><LevelIcon level={x.level} /><span><span className="block font-semibold text-ink">{x.label}</span><span className="block text-xs">{x.detail}</span></span></li>
            ))}
          </ul>
        )}
      </Card>

      <ProcessBreakdownCard />

      <Card title="System information">
        <div className="flex flex-col gap-3" data-sys-info>
          <div className="grid grid-cols-2 gap-2">
            <Meter label="Processor" pct={last?.systemCpu ?? null} text={last ? `${Math.round(last.systemCpu)}% (LeurCast ${Math.round(last.appCpu)}%)` : '…'} />
            <Meter label="Memory" pct={last ? (100 * last.memUsedMB) / last.memTotalMB : null} text={last ? `${(last.memUsedMB / 1024).toFixed(1)} of ${(last.memTotalMB / 1024).toFixed(0)} GB` : '…'} />
            <Meter label="Graphics card" pct={gpu?.util ?? null} text={gpu?.util != null ? `${gpu.util}%` : gpuTried ? 'Not available' : '…'} />
            <Meter label="Graphics memory" pct={gpu?.vramUsedMB != null && gpu.vramTotalMB ? (100 * gpu.vramUsedMB) / gpu.vramTotalMB : null} text={gpu?.vramUsedMB != null ? `${gb(gpu.vramUsedMB)}${gpu.vramTotalMB ? ` of ${gb(gpu.vramTotalMB)}` : ''}` : gpuTried ? 'Not available' : '…'} />
          </div>
          {gpuTried && !gpu && <p className="text-[11px] text-muted">Graphics-card use is read from Windows’ performance counters or NVIDIA’s tool; this system reports neither, so it is shown as not available rather than guessed.</p>}
          {!info ? <p className="text-sm text-muted">Detecting…</p> : (
            <dl className="grid grid-cols-[150px_1fr] gap-x-3 gap-y-1.5 text-sm">
              <dt className="flex items-center gap-1.5 text-muted"><Cpu size={13} aria-hidden /> Processor</dt>
              <dd className="text-ink" data-sys-cpu>{info.cpu.model} · {info.cpu.cores ? `${info.cpu.cores} cores, ` : ''}{info.cpu.threads} threads{info.cpu.mhz ? ` · ${(info.cpu.mhz / 1000).toFixed(2)} GHz` : ''}</dd>
              <dt className="flex items-center gap-1.5 text-muted"><MemoryStick size={13} aria-hidden /> Memory</dt><dd className="text-ink">{gb(info.memory.totalMB)}</dd>
              <dt className="flex items-center gap-1.5 text-muted"><MonitorCog size={13} aria-hidden /> Graphics</dt>
              <dd className="flex flex-col gap-0.5 text-ink" data-sys-gpus>
                {info.gpus.length ? info.gpus.map((g) => (
                  <span key={g.name}>{g.name}{g.integrated === true ? ' (integrated)' : g.integrated === false ? ' (separate card)' : ''}{g.active ? ' · draws LeurCast' : ''} · memory {g.vramMB ? gb(g.vramMB) : <span className="text-muted">not reported</span>} · driver {g.driverVersion ?? <span className="text-muted">not reported</span>}{g.driverDate ? ` (${g.driverDate})` : ''}</span>
                )) : NA}
              </dd>
              <dt className="text-muted">Acceleration</dt>
              <dd className="text-ink" data-sys-accel>{!info.acceleration.enabled ? 'Switched off in LeurCast' : /^enabled/.test(info.acceleration.compositing) ? 'On (windows drawn by the graphics card)' : `Not working (${info.acceleration.compositing})`} · video decoding {info.acceleration.videoDecode.replace(/_/g, ' ')}</dd>
              <dt className="text-muted">Video decoding</dt>
              <dd className="text-ink" data-sys-decoders>{decoders === null ? '…' : decoders.length === 0 ? NA : decoders.map((d) => `${d.label}: ${!d.supported ? 'not supported' : d.hardware ? 'graphics card' : 'processor'}`).join(' · ')}</dd>
              <dt className="text-muted">Stream encoders</dt>
              <dd className="text-ink" data-sys-encoders>{!info.encoders.ffmpeg ? <span className="text-muted">Not tested: ffmpeg is not installed (Streaming tab › Advanced)</span> : <>Processor (x264) always{info.encoders.working.length ? ` · graphics card: ${info.encoders.working.join(', ')} (tested, works)` : ' · no graphics-card encoder worked here'}{info.encoders.failed.length ? ` · tried and failed: ${info.encoders.failed.join(', ')}` : ''}</>}{stream.state === 'live' && <> · in use now: <b>{settings.stream.encoder}</b></>}</dd>
              <dt className="text-muted">Displays</dt>
              <dd className="text-ink" data-sys-displays>{info.displays.length ? info.displays.map((d, i) => <span key={i} className="mr-3 inline-block">{d.label}: {d.width}×{d.height}{d.hz ? ` at ${d.hz} Hz` : ''}{d.scale !== 1 ? ` (scale ${Math.round(d.scale * 100)}%)` : ''}{d.primary ? ' · main' : ''}</span>) : NA}</dd>
              <dt className="text-muted">System</dt><dd className="text-ink" data-sys-os>{info.os.name} · {info.os.version} · {info.os.arch}</dd>
              <dt className="text-muted">Graphics in use</dt><dd className="text-ink">{activeGpu?.name ?? NA}</dd>
            </dl>
          )}
          <div className="flex items-center gap-3 text-xs text-muted">
            <button onClick={() => void refresh()} disabled={busy} className="flex items-center gap-1.5 rounded-lg border border-line bg-raised px-2.5 py-1 text-xs text-ink disabled:opacity-50" data-sys-refresh><RefreshCw size={12} className={busy ? 'animate-spin' : ''} aria-hidden /> Detect again</button>
            <span>{info ? `Detected ${new Date(info.collectedAt).toLocaleTimeString()}. Detect again after installing a graphics driver or ffmpeg.` : ''}</span>
          </div>
        </div>
      </Card>
    </>
  )
}
