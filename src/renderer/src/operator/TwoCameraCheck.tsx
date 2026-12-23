import { useEffect, useRef, useState } from 'react'
import { Gauge } from 'lucide-react'
import type { CameraSettings, CameraSource } from '@shared/camera'
import { twoCameraSummary, twoCameraVerdict, type TwoCameraCheck } from '@shared/twoCamera'
import { openCamera } from '../lib/camera'
import { btn, field } from './controlUi'
import { useOperator } from './store'

const ONE_MS = 6000
const TWO_MS = 10000
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
const avg = (a: number[]): number => (a.length ? Math.round((a.reduce((x, y) => x + y, 0) / a.length) * 10) / 10 : 0)

/** Pictures a second a <video> showed over `ms` (each new picture is counted as it is painted). */
function countFps(v: HTMLVideoElement, ms: number): Promise<number> {
  return new Promise((resolve) => {
    let n = 0
    let on = true
    const started = performance.now()
    const rv = (v as unknown as { requestVideoFrameCallback?: (cb: () => void) => number }).requestVideoFrameCallback
    const rvfc = typeof rv === 'function' ? rv.bind(v) : null
    if (rvfc) {
      const tick = (): void => { if (!on) return; n++; rvfc(tick) }
      rvfc(tick)
    }
    const q0 = v.getVideoPlaybackQuality?.().totalVideoFrames ?? 0
    setTimeout(() => {
      on = false
      const secs = (performance.now() - started) / 1000
      const frames = rvfc ? n : (v.getVideoPlaybackQuality?.().totalVideoFrames ?? 0) - q0
      resolve(Math.round((frames / secs) * 10) / 10)
    }, ms)
  })
}

/** LeurCast's and the computer's processor use while `during` runs, sampled every 1.5 s (the first sample only starts the count). */
async function cpuWhile<T>(during: Promise<T>): Promise<{ app: number; sys: number; value: T }> {
  const apps: number[] = [], syss: number[] = []
  let done = false
  void window.api.perf.sample().catch(() => null)
  const loop = (async () => {
    while (!done) {
      await sleep(1500)
      if (done) break
      const s = await window.api.perf.sample().catch(() => null)
      if (s) { apps.push(s.appCpu); syss.push(s.systemCpu) }
    }
  })()
  const value = await during
  done = true
  await loop
  return { app: avg(apps), sys: avg(syss), value }
}

/**
 * Round 152: Settings › Camera › Two cameras at once. Opens the first named camera alone, then both, and measures the pictures each
 * delivers and the processor use. "Equal" offers a second camera only once this has run here and did not fail.
 */
export function TwoCameraCheckBox({ cam }: { cam: CameraSettings }) {
  const sources = cam.sources ?? []
  const last = useOperator((s) => s.settings.twoCameraCheck)
  const save = useOperator((s) => s.saveSetting)
  const [a, setA] = useState(sources[0]?.id ?? '')
  const [b, setB] = useState(sources[1]?.id ?? '')
  const [phase, setPhase] = useState<'idle' | 'one' | 'two' | 'error'>('idle')
  const [err, setErr] = useState('')
  const v1 = useRef<HTMLVideoElement>(null)
  const v2 = useRef<HTMLVideoElement>(null)
  const streams = useRef<MediaStream[]>([])
  const stopAll = (): void => { streams.current.forEach((s) => s.getTracks().forEach((t) => t.stop())); streams.current = [] }
  useEffect(() => stopAll, [])
  if (sources.length < 2) return null
  const srcA = sources.find((s) => s.id === a), srcB = sources.find((s) => s.id === b)
  const same = !!srcA && !!srcB && (srcA.id === srcB.id || (srcA.deviceLabel !== '' && srcA.deviceLabel === srcB.deviceLabel) || (srcA.deviceId !== '' && srcA.deviceId === srcB.deviceId))
  const open = async (s: CameraSource, v: HTMLVideoElement): Promise<void> => {
    const st = await openCamera({ deviceId: s.deviceId, deviceLabel: s.deviceLabel, width: cam.width, height: cam.height, fps: cam.fps })
    streams.current.push(st)
    v.srcObject = st
    await v.play().catch(() => {})
  }
  const run = async (): Promise<void> => {
    if (!srcA || !srcB || same || !v1.current || !v2.current) return
    setErr('')
    try {
      setPhase('one')
      await open(srcA, v1.current)
      await sleep(1000) // let the camera settle
      const one = await cpuWhile(countFps(v1.current, ONE_MS))
      setPhase('two')
      await open(srcB, v2.current)
      await sleep(1000)
      const two = await cpuWhile(Promise.all([countFps(v1.current, TWO_MS), countFps(v2.current, TWO_MS)]))
      const m = { asked: cam.fps, fps1: two.value[0], fps2: two.value[1], sysTwo: Math.round(two.sys), fpsOne: one.value }
      const result: TwoCameraCheck = {
        at: Date.now(), cameras: [srcA.name, srcB.name], asked: cam.fps, fpsOne: one.value, fps1: m.fps1, fps2: m.fps2,
        cpuOne: Math.round(one.app), cpuTwo: Math.round(two.app), sysTwo: m.sysTwo, verdict: twoCameraVerdict(m)
      }
      await save('twoCameraCheck', result)
      setPhase('idle')
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e)); setPhase('error')
    } finally {
      stopAll()
      if (v1.current) v1.current.srcObject = null
      if (v2.current) v2.current.srcObject = null
    }
  }
  const busy = phase === 'one' || phase === 'two'
  const tone = last?.verdict === 'ok' ? 'text-ok' : last?.verdict === 'warn' ? 'text-warn' : 'text-live'
  return (
    <section className="flex flex-col gap-2 rounded-sm border border-line p-3" aria-label="Two cameras at once" data-two-camera-check>
      <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted"><Gauge size={13} aria-hidden /> Two cameras at once</h3>
      <p className="text-xs text-muted">Before the stream or the projector shows two cameras side by side (camera layout Equal), check that this computer keeps both smooth. It opens the first camera alone for {ONE_MS / 1000} s, then both for {TWO_MS / 1000} s, and measures the pictures each one sends and the processor use. Run it on the church computer, with the cameras you will use, ideally with the stream running.</p>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <select className={field} aria-label="First camera" value={a} disabled={busy} onChange={(e) => setA(e.target.value)}>{sources.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
        <span className="text-muted">and</span>
        <select className={field} aria-label="Second camera" value={b} disabled={busy} onChange={(e) => setB(e.target.value)}>{sources.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
        <button className={btn} disabled={busy || same || !srcA || !srcB} onClick={() => void run()} data-two-camera-run>{busy ? (phase === 'one' ? 'Measuring one camera…' : 'Measuring both cameras…') : 'Run the check'}</button>
      </div>
      {same && <p className="text-xs text-warn">Pick two different cameras.</p>}
      <div className={`grid grid-cols-2 gap-2 ${busy ? '' : 'hidden'}`}>
        <video ref={v1} muted playsInline className="aspect-video w-full rounded-sm bg-black object-cover" aria-label="First camera" />
        <video ref={v2} muted playsInline className="aspect-video w-full rounded-sm bg-black object-cover" aria-label="Second camera" />
      </div>
      {phase === 'error' && <p role="alert" className="text-xs text-warn">The check stopped: {err}</p>}
      {last && <p className={`text-xs ${tone}`} data-two-camera-result={last.verdict}>{twoCameraSummary(last)}</p>}
      {!last && <p className="text-xs text-muted">Not checked on this computer yet: Equal shows the slides and one camera until it is.</p>}
    </section>
  )
}
