import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { CheckCircle2, Gauge, Lightbulb, Play, TriangleAlert, X } from 'lucide-react'
import { MIN_FRAMES, SPEED_TESTS, decodeQueryType, measureFrames, overall, parseSpeedRun, result, skipped, speedAdvice, type SpeedAction, type SpeedResult, type SpeedRun, type SpeedTestId } from '@shared/speedCheck'
import { CountdownDesignView } from '../components/CountdownDesign'
import { mediaUrl, SlideFrame } from '../components/OutputView'
import { setLiveCountdownQuality } from '../components/liveCountdowns/engine'
import type { MediaAsset } from '@shared/types'
import { useMedia } from './mediaStore'
import { usePerf } from './perfStore'
import { applyProfile } from './SettingsPages'
import { Card } from './settingsUi'
import { useOperator } from './store'

const WARMUP_MS = 1200
const MEASURE_MS = 3500
const STORE = 'shepherd.speedCheck'

const loadRun = (): SpeedRun | null => { try { return parseSpeedRun(JSON.parse(localStorage.getItem(STORE) ?? 'null')) } catch { return null } }
const saveRun = (r: SpeedRun): void => { try { localStorage.setItem(STORE, JSON.stringify(r)) } catch { /* not kept */ } }

const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

/** The test stage: the audience screen's size, scaled down to fit the window (the browser still draws it at full size). */
function Stage({ w, h, children }: { w: number; h: number; children: ReactNode }) {
  const s = Math.min((window.innerWidth - 64) / w, (window.innerHeight - 200) / h, 1)
  return (
    <div style={{ width: w * s, height: h * s, overflow: 'hidden', borderRadius: 8 }}>
      <div style={{ width: w, height: h, transform: `scale(${s})`, transformOrigin: '0 0', position: 'relative', background: '#000' }} data-speed-stage>{children}</div>
    </div>
  )
}

function TestScene({ id, w, h, videoId, secLeft }: { id: SpeedTestId; w: number; h: number; videoId: number | null; secLeft: number }) {
  if (id === 'slides') {
    return <SlideFrame text={'Amazing grace, how sweet the sound\nThat saved a wretch like me'} background="#101828" w={w} h={h} still={false} play motion
      media={{ assetId: 0, kind: 'motion', motion: 'cuedeck', dim: 25, fit: 'cover' }} />
  }
  if (id === 'scene' || id === 'liveFull' || id === 'liveLight') {
    return <div style={{ position: 'absolute', inset: 0 }}><CountdownDesignView id={id === 'scene' ? 'christmas' : 'live-nebula'} lengthSec={300} secLeft={secLeft} elapsedSec={300 - secLeft} running /></div>
  }
  return videoId ? <video src={mediaUrl('asset', videoId)} muted autoPlay loop playsInline data-speed-video style={{ width: '100%', height: '100%', objectFit: 'contain', background: '#000' }} /> : null
}

/** Round 161: whether the graphics card decodes this library video, for its real codec, bit depth, size and frame rate. */
async function videoDecoder(id: number): Promise<SpeedResult['decode']> {
  const r = await window.api.media.videoInfo(id).catch(() => null)
  if (!r) return undefined
  const { codec, width, height, fps, tenBit } = r.info
  const type = decodeQueryType(codec, tenBit)
  let by: 'graphics' | 'processor' | 'unknown' = 'unknown'
  if (type && navigator.mediaCapabilities?.decodingInfo) {
    try {
      const d = await navigator.mediaCapabilities.decodingInfo({ type: 'file', video: { contentType: type, width, height, bitrate: 8_000_000, framerate: fps ?? 30 } })
      by = d.supported ? (d.powerEfficient ? 'graphics' : 'processor') : 'unknown'
    } catch { /* unknown */ }
  }
  return { by, codec, width, height, fps, tenBit }
}

/** Runs the five tests one after another over the whole window, then hands back the results. */
function Runner({ onDone, onCancel }: { onDone: (r: SpeedResult[]) => void; onCancel: () => void }) {
  const w = useOperator((s) => s.settings.outputWidth), h = useOperator((s) => s.settings.outputHeight)
  const quality = useOperator((s) => s.settings.liveCountdowns ?? 'auto')
  const [video, setVideo] = useState<MediaAsset | null>(null)
  const [step, setStep] = useState(0)
  const [secLeft, setSecLeft] = useState(300)
  const stop = useRef({ stop: false })
  useEffect(() => { const t = setInterval(() => setSecLeft((s) => (s > 1 ? s - 1 : 300)), 1000); return () => clearInterval(t) }, [])
  useEffect(() => {
    // A fresh stop flag for each run (a flag left set by an earlier run, or React running this twice, ended the run silently).
    const signal = { stop: false }
    stop.current = signal
    void (async () => {
      const out: SpeedResult[] = []
      // The library as it is now (a file added a moment ago counts): the biggest video is the fair test.
      await useMedia.getState().load().catch(() => undefined)
      const video = useMedia.getState().library.filter((a) => a.type === 'video' && !a.deleted)
        .sort((a, b) => (b.width ?? 0) * (b.height ?? 0) - (a.width ?? 0) * (a.height ?? 0))[0] ?? null
      setVideo(video)
      for (let i = 0; i < SPEED_TESTS.length && !signal.stop; i++) {
        const t = SPEED_TESTS[i]
        if (t.id === 'video' && !video) { out.push(skipped('video', 'No video in the media library to play.')); continue }
        // Round 161: who decodes this file here (its real codec and size from ffmpeg, then the browser engine's answer), and
        // whether the audience screen plays a video meanwhile; both are told with the result, so a slow number has its cause.
        const decode = t.id === 'video' && video ? await videoDecoder(video.id) : undefined
        const pb = useMedia.getState().playback
        const alsoPlaying = t.id === 'video' && pb?.asset?.kind === 'video' && pb.playing ? pb.asset.title : undefined
        setLiveCountdownQuality(t.id === 'liveLight' ? 'light' : 'full')
        setStep(i)
        await wait(WARMUP_MS)
        const canvas = (): HTMLCanvasElement | null => document.querySelector('[data-speed-stage] canvas')
        const vid = (): HTMLVideoElement | null => document.querySelector('[data-speed-video]')
        const q0 = vid()?.getVideoPlaybackQuality?.()
        const fpsReads: number[] = []
        const reader = setInterval(() => { const f = Number(canvas()?.dataset.fps); if (f > 0) fpsReads.push(f) }, 500)
        const frames = await measureFrames(MEASURE_MS, signal)
        clearInterval(reader)
        if (signal.stop) break
        if (frames.length < MIN_FRAMES) { out.push(skipped(t.id, 'The window was not drawing (minimised or covered by another window), so this could not be measured.')); continue }
        if (t.id === 'liveFull' || t.id === 'liveLight') {
          // The live designs report what they actually drew (Lighter draws every other frame on purpose).
          const fps = fpsReads.length ? Math.round((fpsReads.reduce((a, b) => a + b, 0) / fpsReads.length) * 10) / 10 : undefined
          out.push(result(t.id, frames, fps !== undefined ? { fps } : {}))
        } else if (t.id === 'video') {
          const q1 = vid()?.getVideoPlaybackQuality?.()
          const total = (q1?.totalVideoFrames ?? 0) - (q0?.totalVideoFrames ?? 0)
          const dropped = (q1?.droppedVideoFrames ?? 0) - (q0?.droppedVideoFrames ?? 0)
          if (total <= 0) out.push(skipped('video', `“${video!.name}” did not play here.`))
          else out.push({ ...result('video', frames, { droppedPct: (100 * dropped) / total, note: `${video!.name}${video!.width ? ` (${video!.width} × ${video!.height})` : ''}`, assetId: video!.id }), ...(decode ? { decode } : {}), ...(alsoPlaying ? { alsoPlaying } : {}) })
        } else out.push(result(t.id, frames))
      }
      setLiveCountdownQuality(quality as 'auto')
      if (!signal.stop) onDone(out)
    })()
    return () => { signal.stop = true; setLiveCountdownQuality(quality as 'auto') }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const t = SPEED_TESTS[step]
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Speed and quality check" data-speed-running={t.id}
      className="fixed inset-0 z-[200] flex flex-col items-center justify-center gap-4 bg-black/95 p-8 text-sm text-white">
      <div className="flex w-full max-w-3xl items-center gap-3">
        <Gauge size={18} aria-hidden />
        <div className="min-w-0 flex-1"><b>Test {step + 1} of {SPEED_TESTS.length}: {t.label}</b><div className="text-xs text-white/60">{t.what} Drawn at {w} × {h}, the audience screen’s size.</div></div>
        <button className="flex items-center gap-1.5 rounded-lg border border-white/30 px-3 py-1.5 text-xs hover:border-white" onClick={() => { stop.current.stop = true; onCancel() }}><X size={13} aria-hidden /> Stop</button>
      </div>
      <Stage w={w} h={h}><TestScene key={t.id} id={t.id} w={w} h={h} videoId={video?.id ?? null} secLeft={secLeft} /></Stage>
      <div className="h-1.5 w-full max-w-3xl overflow-hidden rounded-full bg-white/15"><div className="h-full rounded-full bg-preview transition-[width] duration-500" style={{ width: `${(100 * step) / SPEED_TESTS.length}%` }} /></div>
      <p className="text-xs text-white/60">About {Math.round((SPEED_TESTS.length * (WARMUP_MS + MEASURE_MS)) / 1000)} seconds. Nothing is sent to the audience screen.</p>
    </div>,
    document.body
  )
}

const TONE = { good: 'text-ok', ok: 'text-warn', slow: 'text-live', skipped: 'text-muted' } as const
const WORD = { good: 'Smooth', ok: 'Acceptable', slow: 'Slow', skipped: 'Not tested' } as const

/** Settings › Performance › Speed and quality check. */
export function SpeedCheckCard() {
  const { settings, saveSetting } = useOperator()
  const hw = usePerf((s) => s.hardware)
  const refreshHardware = usePerf((s) => s.refreshHardware)
  const [run, setRun] = useState<SpeedRun | null>(loadRun)
  const [running, setRunning] = useState(false)
  const [done, setDone] = useState<string | null>(null)
  const advice = run ? speedAdvice(run.results, {
    liveCountdowns: settings.liveCountdowns ?? 'auto', livePreviews: settings.livePreviews !== false, gpuEnabled: hw?.gpuEnabled ?? true,
    gpuAccelerated: hw?.gpuAccelerated ?? true, outputWidth: settings.outputWidth, outputHeight: settings.outputHeight, devMode: hw?.devMode === true
  }) : []
  const act = async (a: SpeedAction, label: string): Promise<void> => {
    if (a.kind === 'liveCountdowns') await saveSetting('liveCountdowns', a.value)
    if (a.kind === 'profile') await applyProfile(a.profile)
    if (a.kind === 'gpu') { await window.api.perf.setGpu(true); await refreshHardware() }
    if (a.kind === 'output') { await saveSetting('outputWidth', a.width); await saveSetting('outputHeight', a.height) }
    if (a.kind === 'smoothVideo') {
      setDone('Making the video smooth… (this can take a few minutes; the progress shows at the bottom of the window)')
      try {
        const r = await window.api.media.smooth(a.id)
        await useMedia.getState().load().catch(() => undefined)
        setDone(r.changed ? `“${r.asset.name}” is now a 1080p H.264 MP4 (it was: ${r.reasons.join(', ')}). Run the check again.` : `“${r.asset.name}” is already an easy video (H.264, 1920 × 1080 or smaller). If it still drops frames, turn on the graphics card and update its driver.`)
      } catch (e) { setDone((e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')) }
      return
    }
    setDone(`${label}: done.${a.kind === 'gpu' ? ' Restart LeurCast for it to take effect.' : ''}`)
  }
  const verdict = run ? overall(run.results) : null
  return (
    <Card title="Speed and quality check">
      <p>What it is for: it measures whether this computer can draw LeurCast smoothly at the projector’s size, and tells you which settings to change if not (each piece of advice has a button that changes it for you). It does not change anything by itself.</p>
      <p>It draws the heavy parts of LeurCast on this computer for a few seconds each (slides on a moving background, an animated countdown, a premium live countdown in Full and in Lighter, and a video from your library), at the audience screen’s size, and measures how smoothly they run. Run it on the computer that drives the projector, with the projector connected, before the first service and after changing the computer or its graphics driver.</p>
      <div className="flex flex-wrap items-center gap-2">
        <button className="flex items-center gap-1.5 rounded-lg bg-preview px-3 py-1.5 text-xs font-semibold text-onaccent disabled:opacity-50" disabled={running} onClick={() => { setDone(null); setRunning(true) }} data-speed-run>
          <Play size={13} aria-hidden /> {run ? 'Run the check again' : 'Run the check'} (about 25 seconds)
        </button>
        {run && <span data-speed-when>Last run {new Date(run.at).toLocaleString()} at {run.width} × {run.height}{verdict ? ` · ${verdict === 'good' ? 'smooth' : verdict === 'ok' ? 'acceptable' : 'some parts slow'}` : ''}</span>}
      </div>
      {run && (
        <table className="w-full text-left text-xs" data-speed-results>
          <thead><tr className="text-muted"><th className="py-1 font-medium">Test</th><th className="font-medium">Frames a second</th><th className="font-medium">Longest pause</th><th className="font-medium">Result</th></tr></thead>
          <tbody>
            {SPEED_TESTS.map((t) => {
              const r = run.results.find((x) => x.id === t.id)
              return (
                <tr key={t.id} className="border-t border-line" data-speed-row={t.id} data-status={r?.status ?? 'skipped'}>
                  <td className="py-1.5 pr-2 text-ink">{t.label}{r?.note && <span className="block text-[11px] text-muted">{r.note}</span>}{r?.decode && <span className="block text-[11px] text-muted" data-speed-decode={r.decode.by}>{r.decode.codec.toUpperCase()}{r.decode.tenBit ? ' 10-bit' : ''}{r.decode.fps ? `, ${Math.round(r.decode.fps)} fps` : ''}: {r.decode.by === 'graphics' ? 'decoded by the graphics card' : r.decode.by === 'processor' ? 'decoded by the processor' : 'decoder not known'}</span>}</td>
                  <td className="tabular-nums">{r?.fps != null ? `${r.fps} of ${t.target}` : '–'}{r?.droppedPct !== undefined ? ` · ${r.droppedPct}% dropped` : ''}</td>
                  <td className="tabular-nums">{r?.worstMs ? `${r.worstMs} ms` : '–'}</td>
                  <td className={`font-semibold ${TONE[r?.status ?? 'skipped']}`}>{WORD[r?.status ?? 'skipped']}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
      {advice.length > 0 && (
        <ul className="flex flex-col gap-2" data-speed-advice>
          {advice.map((r) => (
            <li key={r.id} data-advice={r.id} className={`flex items-start gap-3 rounded-lg border p-3 ${r.level === 'warn' ? 'border-warn/50 bg-warn/10' : r.level === 'good' ? 'border-ok/40 bg-ok/10' : 'border-line bg-panel'}`}>
              {r.level === 'warn' ? <TriangleAlert size={16} className="mt-0.5 shrink-0 text-warn" aria-hidden /> : r.level === 'good' ? <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-ok" aria-hidden /> : <Lightbulb size={16} className="mt-0.5 shrink-0 text-preview" aria-hidden />}
              <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-ink">{r.title}</span><span className="block">{r.detail}</span></span>
              {r.action && <button onClick={() => void act(r.action!.do, r.action!.label)} className="shrink-0 rounded-lg bg-preview px-3 py-1.5 text-xs font-semibold text-onaccent">{r.action.label}</button>}
            </li>
          ))}
        </ul>
      )}
      {done && <p className="text-ok" role="status" data-speed-done>{done}</p>}
      <p>The audience screen is its own window, drawn by the same graphics card, so what is smooth here is smooth there. A projector computer that also streams works harder: run the check while a stream is going to see that too.</p>
      {running && <Runner onCancel={() => { setRunning(false); setDone('Check stopped. Nothing was changed.') }} onDone={(results) => {
        const r: SpeedRun = { at: Date.now(), results, width: settings.outputWidth, height: settings.outputHeight }
        saveRun(r); setRun(r); setRunning(false)
        const v = overall(results)
        setDone(`Check finished: ${v === 'good' ? 'everything ran smoothly' : v === 'ok' ? 'acceptable, see the advice below' : v === 'slow' ? 'some parts are slow on this computer, see the advice below' : 'nothing could be measured'}.`)
        // The results are below the button: bring them into view, so it is clear the check ran.
        setTimeout(() => document.querySelector('[data-speed-results]')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50)
      }} />}
    </Card>
  )
}
