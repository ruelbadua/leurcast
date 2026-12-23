import { useEffect, useMemo, useState } from 'react'
import { RemoteUsersCard } from './RemoteUsers'
import { clampDb, levelText, MIX_MAX_DB, MIX_MIN_DB, mixOf, type MixSource } from '@shared/streamMix'
import { Mic, Music, Film, Video, VolumeX } from 'lucide-react'
import { AlertTriangle, CheckCircle2, QrCode, Circle, Copy, FolderOpen, Info, Radio, RefreshCw, Smartphone, Square, XCircle } from 'lucide-react'
import { encodeQr, qrSvgPath } from '@shared/qr'
import { overall, type CheckItem } from '@shared/selfCheck'
import { isRecording, megabytesPerMinute, QUALITY_LABEL, recordsProgram, type RecordQuality, type RecordSettings } from '@shared/record'
import { isActive, isValidStreamKey, MAX_EXTRA_DESTINATIONS, MAX_MIC_DELAY_MS, micDelayOf, QUALITY_PRESETS, STREAM_PRESETS, YOUTUBE_CLASSIC, YOUTUBE_SECURE, streamHealth, type StreamDestination, type StreamPresetId, type StreamSettings, type StreamEncoder, type VideoEncoder } from '@shared/stream'
import { btn, field } from './controlUi'
import { describeSchedule, isStreamSchedules, MAX_SCHEDULES, nextStart, type StreamSchedule } from '@shared/streamSchedule'
import { DEFAULT_VIEWER_CHAT, isViewerChatSettings, type ViewerChatSettings } from '@shared/viewerChat'
import { useControl } from './controlStore'
import { useOperator } from './store'
import { phoneQuickSeconds, DEFAULT_SRT_PORT, DEFAULT_SRT_LATENCY_MS, type NetworkInfo, type NetworkSettings } from '@shared/remote'
import { firewallMessage, type FirewallReport } from '@shared/firewall'
import { QUICK_DURATIONS } from '@shared/chat'
import { confirmAsk } from './confirm'
import { CONTROL_EXAMPLES, type ControlInfo } from '@shared/controlApi'
import { requireFeature, useCan } from './licenseStore'
import { ProMark } from './LicenseCard'
import { VmixCard } from './VmixCard'
import { ConnectionCheck, plainError } from './ConnectionCheck'
import { ObsCard } from './ObsCard'
import { DeskCard } from './DeskViews'

/** A text box that saves when you leave it (so half-typed addresses are never rejected as you type). */
function DraftInput({ value, onCommit, label, placeholder, type = 'text', className = field }: { value: string; onCommit: (v: string) => void; label: string; placeholder?: string; type?: string; className?: string }) {
  const [draft, setDraft] = useState(value)
  useEffect(() => setDraft(value), [value])
  return (
    <input aria-label={label} type={type} value={draft} placeholder={placeholder} className={className} autoComplete="off" spellCheck={false}
      onChange={(e) => setDraft(e.target.value)} onBlur={() => { if (draft !== value) onCommit(draft) }} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />
  )
}

const STATE_TEXT: Record<string, string> = { idle: 'Not streaming', starting: 'Starting…', live: 'Live', reconnecting: 'Reconnecting…', stopping: 'Stopping…', error: 'Stopped: problem' }
const RESOLUTIONS: [number, number][] = [[854, 480], [1280, 720], [1920, 1080]]
const ENCODERS: [VideoEncoder, string][] = [['libx264', 'Software (works everywhere, uses more CPU)'], ['h264_nvenc', 'NVIDIA graphics card (NVENC)'], ['h264_qsv', 'Intel graphics (Quick Sync)'], ['h264_amf', 'AMD graphics (AMF)']]
// Round 93: the stream also offers “Automatic” (a graphics-card encoder that really works here, else software), as OBS does.
const STREAM_ENCODERS: [StreamEncoder, string][] = [['auto', 'Automatic: graphics card if it works here (recommended)'], ...ENCODERS]

function useSecondTick(on: boolean): number {
  const [now, setNow] = useState(Date.now())
  useEffect(() => { if (!on) return; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [on])
  return now
}
const clock = (ms: number): string => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` }


const CHECK_ICON = {
  ok: <CheckCircle2 size={16} className="text-ok" />, warn: <AlertTriangle size={16} className="text-warn" />,
  fail: <XCircle size={16} className="text-live" />, info: <Info size={16} className="text-muted" />
}

/** Tests what this computer can really do (encoder, speed, sound, folders, network) and gives a report to copy. */
function SystemCheck() {
  const [running, setRunning] = useState(false)
  const [result, setResult] = useState<{ items: CheckItem[]; report: string } | null>(null)
  const [copied, setCopied] = useState(false)
  const setNotice = useOperator((s) => s.setNotice)
  const run = (): void => {
    setRunning(true)
    window.api.selfCheck.run().then(setResult).catch((e: Error) => setNotice(e.message)).finally(() => setRunning(false))
  }
  return (
    <section className="flex flex-col gap-3 rounded-sm border border-line p-3" aria-label="System check">
      <div className="flex items-center gap-3">
        <div className="flex min-w-0 flex-1 flex-col">
          <b className="text-ink">System check</b>
          <span className="text-xs text-muted">Tests this computer for streaming and recording: the encoder, how fast it can encode, sound, folders and the network. Takes about 15 seconds. Run it once before your first service, and again after changing settings.</span>
        </div>
        <button className={btn} disabled={running} onClick={run}><RefreshCw size={14} className={running ? 'animate-spin' : ''} /> {running ? 'Checking…' : result ? 'Run again' : 'Run the check'}</button>
      </div>
      {result && (
        <>
          <p className={`text-sm font-semibold ${overall(result.items) === 'fail' ? 'text-ok' : overall(result.items) === 'warn' ? 'text-warn' : 'text-ok'}`} role="status">
            {overall(result.items) === 'ok' ? 'Everything checked out.' : overall(result.items) === 'warn' ? 'It should work, but see the notes below.' : 'Something needs fixing before you go live.'}
          </p>
          <ul className="flex flex-col gap-1.5">
            {result.items.map((i, n) => (
              <li key={`${i.id}-${n}`} className="flex items-start gap-2 text-sm">
                <span className="mt-0.5">{CHECK_ICON[i.status]}</span>
                <span className="min-w-0"><b className="text-ink">{i.label}</b><br /><span className="text-xs text-muted">{i.detail}</span></span>
              </li>
            ))}
          </ul>
          <button className={`${btn} self-start`} onClick={() => { void navigator.clipboard.writeText(result.report).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500) }) }}><Copy size={14} /> {copied ? 'Copied' : 'Copy report'}</button>
        </>
      )}
    </section>
  )
}

function RecordCard() {
  const rec = useOperator((s) => s.settings.recording)
  const save = useOperator((s) => s.saveSetting)
  const status = useControl((s) => s.record)
  const defaultFolder = useControl((s) => s.defaultRecordFolder)
  const { recordStart, recordStop, recordReveal, chooseRecordFolder } = useControl.getState()
  const active = isRecording(status)
  const now = useSecondTick(status.state === 'recording')
  const update = (p: Partial<RecordSettings>): void => { void save('recording', { ...rec, ...p }) }
  const mb = status.sizeKb / 1024
  const stream = useOperator((s) => s.settings.stream)
  const program = recordsProgram(rec)
  // Round 138: the program's size comes from the streaming bitrates (kilobits a second → megabytes a minute).
  const perMin = program ? Math.round(((stream.videoKbps + stream.audioKbps) * 60) / 8 / 1024) : megabytesPerMinute(rec)
  const backupAllowed = useCan('streamBackup')
  return (
    <section className={`flex flex-col gap-3 rounded-sm border p-3 ${status.state === 'recording' ? 'border-live' : status.state === 'error' ? 'border-warn' : 'border-line'}`} aria-label="Recording">
      <div className="flex flex-wrap items-center gap-3" role="status" aria-live="polite">
        <Circle size={16} className={status.state === 'recording' ? 'fill-live text-live' : 'text-muted'} />
        <div className="flex min-w-0 flex-1 flex-col">
          <b className="text-ink">{status.state === 'recording' ? 'Recording' : status.state === 'starting' ? 'Starting…' : status.state === 'stopping' ? 'Finishing the file…' : status.state === 'error' ? 'Recording stopped: problem' : 'Not recording'}</b>
          {status.state === 'recording' && status.startedAt && <span className="text-xs text-muted">{clock(now - status.startedAt)} · {mb >= 1024 ? `${(mb / 1024).toFixed(2)} GB` : `${Math.round(mb)} MB`}</span>}
          {status.message && <span className="text-xs text-warn">{status.message}</span>}
          {!active && status.file && status.state !== 'error' && <span className="truncate text-xs text-muted" title={status.file}>Last recording: {status.file}</span>}
        </div>
        {status.file && !active && <button className={btn} onClick={() => void recordReveal()}><FolderOpen size={14} /> Show file</button>}
        {!active
          ? <button className={btn} onClick={() => void recordStart()}><Circle size={14} className="fill-live text-live" /> Start recording</button>
          : <button className={btn} disabled={status.state === 'stopping'} onClick={async () => { if (await confirmAsk('Stop recording? The file will be finished and saved.')) void recordStop() }}><Square size={14} /> Stop recording</button>}
      </div>
      <fieldset disabled={active} className="flex flex-col gap-1 text-sm" data-record-source>
        <label className="flex items-start gap-2"><input type="radio" className="mt-1" name="record-source" checked={program} onChange={() => update({ source: 'program' })} />
          <span><span className="text-ink">The program</span> <span className="text-xs text-muted">(recommended) Exactly what the stream and the feed for OBS and vMix carry: the same picture, sound and lip sync, at the streaming settings' size and quality ({stream.height}p, {stream.fps} fps). Works with no stream and while OBS or vMix reads the feed, and adds almost no work for the computer.</span></span></label>
        <label className="flex items-start gap-2"><input type="radio" className="mt-1" name="record-source" checked={!program} onChange={() => update({ source: 'own' })} />
          <span><span className="text-ink">Its own size and quality</span> <span className="text-xs text-muted">Drawn and encoded a second time, so it can be sharper than the stream. This doubles the work for the computer while the stream or the feed runs.</span></span></label>
      </fieldset>
      <fieldset disabled={active} className="grid grid-cols-4 gap-3">
        <div className="col-span-4 flex flex-col gap-1 text-xs text-muted">
          <span>Save to</span>
          <div className="flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded-sm bg-base px-2 py-1.5 text-ink" title={rec.folder || defaultFolder}>{rec.folder || defaultFolder || 'Videos / LeurCast Recordings'}</code>
            <button className={btn} onClick={() => { void chooseRecordFolder().then((f) => { if (f) update({ folder: f }) }) }}>Choose folder…</button>
            {rec.folder && <button className={btn} onClick={() => update({ folder: '' })}>Use default</button>}
          </div>
        </div>
        {!program && <><label className="flex flex-col gap-1 text-xs text-muted">Size
          <select className={field} value={`${rec.width}x${rec.height}`} onChange={(e) => { const [w, h] = e.target.value.split('x').map(Number); update({ width: w, height: h }) }}>
            {RESOLUTIONS.map(([w, h]) => <option key={w} value={`${w}x${h}`}>{h}p</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted">Frames per second
          <select className={field} value={rec.fps} onChange={(e) => update({ fps: Number(e.target.value) })}>{[24, 25, 30, 60].map((f) => <option key={f} value={f}>{f}</option>)}</select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted">Quality
          <select className={field} value={rec.quality} onChange={(e) => update({ quality: e.target.value as RecordQuality })}>{(Object.keys(QUALITY_LABEL) as RecordQuality[]).map((q) => <option key={q} value={q}>{QUALITY_LABEL[q]}</option>)}</select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted">Encoder
          <select className={field} value={rec.encoder} onChange={(e) => update({ encoder: e.target.value as VideoEncoder })}>{ENCODERS.map(([v, l]) => <option key={v} value={v}>{l.split(' (')[0]}</option>)}</select>
        </label></>}
      </fieldset>
      <p className="text-xs text-muted">About {perMin} MB per minute (roughly {Math.round((perMin * 90) / 1024 * 10) / 10} GB for a 90-minute service), saved as .mkv.</p>
      <label className="flex items-start gap-2 text-sm" data-stream-backup>
        <input type="checkbox" className="mt-1" checked={rec.withStream === true} onChange={async (e) => { const want = e.target.checked; if (want && !(await requireFeature('streamBackup'))) return; update({ withStream: want }) }} />
        <span><span className="inline-flex items-center text-ink">Record a backup whenever the stream is on<ProMark tier="studio" /></span><br />
          <span className="text-xs text-muted">If the stream service loses part of the service, you still have the whole thing on this computer. It starts with the stream and stops when the stream ends; a recording you started yourself is left alone. It saves exactly what the stream sends (the stream's picture size and quality), so it adds almost no work for the computer.{rec.withStream && !backupAllowed ? ' Your plan does not include this, so it will not start.' : ''}</span></span>
      </label>
    </section>
  )
}

/** One line of the "ready to stream?" list. */
function Ready({ ok, warn, label, hint }: { ok: boolean; warn?: boolean; label: string; hint: string }) {
  return (
    <li className="flex items-start gap-2">
      <span className="mt-0.5">{ok ? (warn ? CHECK_ICON.warn : CHECK_ICON.ok) : CHECK_ICON.fail}</span>
      <span className="min-w-0"><b className="text-ink">{label}</b> <span className="text-xs text-muted">{hint}</span></span>
    </li>
  )
}

/** The stream at a glance: state, time, health, why it stopped or dropped, and the one big button. */
function StreamStatusCard({ st }: { st: StreamSettings }) {
  const stream = useControl((s) => s.stream)
  const { streamStart, streamStop } = useControl.getState()
  const active = isActive(stream)
  const now = useSecondTick(active)
  const [copied, setCopied] = useState(false)
  const health = streamHealth(stream, st.fps, st.videoKbps)
  const places = 1 + (st.extras ?? []).filter((d) => d.enabled && d.url).length
  const tone = stream.state === 'live' ? (health?.level === 'bad' ? 'border-live' : health?.level === 'busy' ? 'border-warn' : 'border-ok') : stream.state === 'reconnecting' ? 'border-warn' : stream.state === 'error' ? 'border-live' : 'border-line'
  const title = stream.state === 'reconnecting' ? `Reconnecting… (try ${stream.attempt})` : STATE_TEXT[stream.state]
  return (
    <section aria-label="Stream status" className={`flex flex-col gap-3 rounded-xl border-2 bg-raised/30 p-4 ${tone}`}>
      <div className="flex flex-wrap items-center gap-3" role="status" aria-live="polite">
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${stream.state === 'live' ? 'bg-live/15 text-live' : stream.state === 'reconnecting' ? 'bg-warn/15 text-warn' : 'bg-base text-muted'}`}>
          <Radio size={20} className={stream.state === 'live' ? 'animate-pulse' : ''} aria-hidden />
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <b className="text-base text-ink" data-stream-state={stream.state}>{title}</b>
          {stream.state === 'live' && stream.startedAt && (
            <span className="text-xs text-muted">{clock(now - stream.startedAt)} · {Math.round(stream.fps)} fps · {Math.round(stream.bitrateKbps)} kbps{stream.dropped > 0 ? ` · ${stream.dropped} frames dropped` : ''} · {places > 1 ? `${places} places` : STREAM_PRESETS.find((p) => p.id === st.preset)?.label}</span>
          )}
          {stream.state === 'idle' && <span className="text-xs text-muted">{STREAM_PRESETS.find((p) => p.id === st.preset)?.label} · {st.height}p · {st.audioDevice ? 'with sound' : 'no sound chosen'}</span>}
        </div>
        {!active
          ? <button className="flex items-center gap-2 rounded-xl bg-live px-5 py-2.5 text-sm font-bold text-white shadow-card hover:brightness-110" onClick={() => void streamStart()}><Radio size={16} aria-hidden /> {stream.state === 'error' ? 'Try again' : 'Start streaming'}</button>
          : <button className={btn} disabled={stream.state === 'stopping'} onClick={async () => { if (await confirmAsk('Stop the live stream? Viewers will see it end.')) void streamStop() }}><Square size={14} /> Stop streaming</button>}
      </div>
      {health && health.level !== 'good' && <p className={`rounded-lg px-3 py-2 text-xs ${health.level === 'bad' ? 'bg-live/10 text-live' : 'bg-warn/10 text-warn'}`}><AlertTriangle size={13} className="mr-1 inline" aria-hidden />{health.text}</p>}
      {health?.level === 'good' && <p className="text-xs text-ok"><CheckCircle2 size={13} className="mr-1 inline" aria-hidden />Healthy: the picture and sound are going out at full speed.</p>}
      {stream.state === 'reconnecting' && (
        <p className="rounded-lg bg-warn/10 px-3 py-2 text-xs text-warn">{stream.message} LeurCast keeps trying by itself for about ten minutes; you do not need to press anything. Viewers see the stream pause and then carry on.</p>
      )}
      {stream.state === 'live' && stream.recovered && (
        <p className="text-xs text-muted">The connection dropped {stream.recovered.times === 1 ? 'once' : `${stream.recovered.times} times`} and came back by itself (last at {new Date(stream.recovered.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}: {stream.recovered.message.replace(/\.$/, '').toLowerCase()}).</p>
      )}
      {stream.state === 'error' && stream.message && <p className="rounded-lg bg-live/10 px-3 py-2 text-sm text-live">{stream.message}</p>}
      {stream.warning && <p className="text-xs text-warn">{stream.warning}</p>}
      {stream.detail && (stream.state === 'error' || stream.state === 'reconnecting') && (
        <details className="text-xs text-muted">
          <summary className="cursor-pointer">What the encoder said</summary>
          <pre className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap rounded-sm bg-base p-2 text-[11px] text-ink">{stream.detail}</pre>
          <button className={`${btn} mt-1`} onClick={() => { void navigator.clipboard.writeText(`${stream.message ?? ''}\n${stream.detail ?? ''}`).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500) }) }}><Copy size={14} /> {copied ? 'Copied' : 'Copy for a support request'}</button>
        </details>
      )}
    </section>
  )
}

/** Looks the streaming address up and opens a connection to it (for YouTube, both addresses), and says which works. */
function ConnectionTest() {
  const [busy, setBusy] = useState(false)
  const [res, setRes] = useState<{ label: string; host: string; port: number; dnsMs: number | null; address: string | null; connectMs: number | null; error: string | null }[] | null>(null)
  const run = () => { setBusy(true); void window.api.stream.testConnection().then(setRes).catch((e: Error) => setRes([{ label: 'Test', host: '', port: 0, dnsMs: null, address: null, connectMs: null, error: e.message }])).finally(() => setBusy(false)) }
  return (
    <div className="flex flex-col gap-1.5" aria-label="Connection test">
      <button className={`${btn} self-start`} disabled={busy} onClick={run}><RefreshCw size={14} className={busy ? 'animate-spin' : ''} /> {busy ? 'Testing…' : 'Test connection'}</button>
      {res && res.map((r) => (
        <p key={r.label} className={`flex items-start gap-1.5 text-xs ${r.error ? 'text-ok' : 'text-ok'}`} data-connection-result>
          {r.error ? <XCircle size={14} className="mt-0.5 shrink-0" /> : <CheckCircle2 size={14} className="mt-0.5 shrink-0" />}
          <span><b>{r.label}</b>: {r.error ?? `reachable (${r.host} → ${r.address}, look-up ${r.dnsMs} ms, connect ${r.connectMs ?? '–'} ms)`}</span>
        </p>
      ))}
    </div>
  )
}

export function StreamTab() {
  const st = useOperator((s) => s.settings.stream)
  const save = useOperator((s) => s.saveSetting)
  const stream = useControl((s) => s.stream)
  const keyInfo = useControl((s) => s.keyInfo)
  const ffmpeg = useControl((s) => s.ffmpeg)
  const devices = useControl((s) => s.devices)
  const { setStreamKey, refreshFfmpeg, refreshDevices } = useControl.getState()
  const setNotice = useOperator((s) => s.setNotice)
  const [key, setKey] = useState('')
  const active = isActive(stream)
  const update = (p: Partial<StreamSettings>): void => { void save('stream', { ...st, ...p }) }

  useEffect(() => { void refreshFfmpeg(); void refreshDevices() }, [st.ffmpegPath]) // eslint-disable-line react-hooks/exhaustive-deps
  const preset = STREAM_PRESETS.find((p) => p.id === st.preset)
  const quality = QUALITY_PRESETS.find((q) => q.width === st.width && q.height === st.height && q.fps === st.fps && q.videoKbps === st.videoKbps)
  const hasAddress = !!st.url
  const hasKey = keyInfo.hasKey || /^srt:/i.test(st.url) || /^rtmps?:\/\/[^/]+\/[^/]+\/[^/]+/.test(st.url)

  return (
    <div className="flex flex-col gap-4 text-sm">
      <StreamStatusCard st={st} />

      {!active && (
        <section aria-label="Ready to stream" className="flex flex-col gap-2 rounded-sm border border-line p-3">
          <b className="text-ink">Ready to stream?</b>
          <ul className="flex flex-col gap-1.5">
            <Ready ok={hasAddress} label="Where it goes" hint={hasAddress ? `${preset?.label ?? 'Service'} is set.` : 'Choose the service below.'} />
            <Ready ok={hasKey} label="Stream key" hint={hasKey ? 'Saved.' : 'Paste the key from your streaming service below.'} />
            <Ready ok warn={!st.audioDevice} label="Sound" hint={st.audioDevice ? `From “${st.audioDevice}”.` : 'No sound input is chosen, so viewers will hear nothing. Choose your mixer below.'} />
            <Ready ok={ffmpeg?.found !== false} label="Encoder" hint={ffmpeg === null ? 'Looking…' : ffmpeg.found ? 'ffmpeg is installed.' : 'ffmpeg is missing: see Advanced at the bottom.'} />
          </ul>
          <p className="text-xs text-muted">First time? Run the System check at the bottom.</p>
        </section>
      )}

      <fieldset disabled={active} className="flex flex-col gap-3 rounded-sm border border-line p-3">
        <legend className="px-1 text-xs text-muted">1. Where to stream {active ? '(stop streaming to change these)' : ''}</legend>
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-xs text-muted">Service
            <select className={field} value={st.preset} onChange={(e) => { const p = STREAM_PRESETS.find((x) => x.id === e.target.value); if (p) update({ preset: p.id as StreamPresetId, url: p.url }) }}>
              {STREAM_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted">Streaming address (rtmp://, rtmps:// or srt://)
            <DraftInput label="Streaming address" value={st.url} placeholder="rtmp://…" onCommit={(v) => update({ url: v.trim() })} />
          </label>
        </div>
        {preset && <p className="text-xs text-muted">{preset.hint.split('. ')[0]}.</p>}
        {st.preset === 'youtube' && (
          <label className="flex flex-col gap-1 text-xs text-muted">Connection
            <select aria-label="YouTube connection" className={field} value={st.url === YOUTUBE_CLASSIC ? 'classic' : 'secure'} onChange={(e) => update({ url: e.target.value === 'classic' ? YOUTUBE_CLASSIC : YOUTUBE_SECURE })}>
              <option value="secure">Secure, port 443 (recommended: passes most firewalls, like OBS)</option>
              <option value="classic">Classic, port 1935</option>
            </select>
          </label>
        )}
        <ConnectionTest />
        <div className="flex flex-col gap-1 text-xs text-muted">
          <label htmlFor="stream-key">Stream key</label>
          <div className="flex items-center gap-2">
            <input id="stream-key" type="password" autoComplete="off" spellCheck={false} value={key} placeholder={keyInfo.hasKey ? '••••••••  (a key is saved)' : 'Paste your stream key'} className={`${field} min-w-0 flex-1`} onChange={(e) => setKey(e.target.value)} />
            <button className={btn} disabled={key === ''} onClick={() => { const k = key.trim(); if (!isValidStreamKey(k)) { setNotice('A stream key cannot contain spaces or quotes.'); return } void setStreamKey(k); setKey('') }}>Save key</button>
            {keyInfo.hasKey && <button className={btn} onClick={() => void setStreamKey(null)}>Remove</button>}
          </div>
          <p>{keyInfo.hasKey ? (keyInfo.persistent ? 'The key is stored encrypted on this computer and is never shown again.' : 'This computer cannot protect the key, so it is kept only until you close LeurCast.') : 'Anyone with the key can stream to your channel, so keep it private.'}</p>
        </div>
      </fieldset>

      <fieldset disabled={active} className="flex flex-col gap-3 rounded-sm border border-line p-3">
        <legend className="px-1 text-xs text-muted">2. Sound for the stream</legend>
        <label className="flex flex-col gap-1 text-xs text-muted">Audio input (the mixer, or a virtual cable carrying the service sound)
          <div className="flex items-center gap-2">
            {devices.length > 0
              ? <select className={`${field} min-w-0 flex-1`} value={st.audioDevice} onChange={(e) => update({ audioDevice: e.target.value })}>
                <option value="">No audio (silent stream)</option>
                {st.audioDevice && !devices.includes(st.audioDevice) && <option value={st.audioDevice}>{st.audioDevice} (not found)</option>}
                {devices.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
              : <DraftInput label="Audio input name" value={st.audioDevice} placeholder="Leave empty for a silent stream" className={`${field} min-w-0 flex-1`} onCommit={(v) => update({ audioDevice: v.trim() })} />}
            <button className={btn} onClick={() => void refreshDevices()} title="Look for audio inputs again"><RefreshCw size={14} /></button>
          </div>
        </label>
        {st.audioDevice === '' && <p className="text-xs text-warn">No audio input is chosen, so people watching will hear nothing. Choose your mixer’s input to send the room sound.</p>}
        {st.audioDevice && !devices.includes(st.audioDevice) && devices.length > 0 && <p className="text-xs text-warn">“{st.audioDevice}” is not plugged in right now. The stream will not start until it is, or until you choose another input.</p>}
      </fieldset>

      <StreamMixer st={st} update={update} level={stream.level ?? null} silentSec={stream.silentSec ?? 0} live={active} />

      <fieldset disabled={active} className="flex flex-col gap-3 rounded-sm border border-line p-3">
        <legend className="px-1 text-xs text-muted">3. Quality</legend>
        <div role="radiogroup" aria-label="Stream quality" className="grid grid-cols-3 gap-2">
          {QUALITY_PRESETS.map((q) => (
            <button key={q.id} role="radio" aria-checked={quality?.id === q.id} onClick={() => update({ width: q.width, height: q.height, fps: q.fps, videoKbps: q.videoKbps })}
              className={`flex flex-col items-start rounded-lg border p-2.5 text-left ${quality?.id === q.id ? 'border-preview bg-preview/10' : 'border-line bg-raised hover:border-muted'}`}>
              <b className="text-sm text-ink">{q.label}</b><span className="text-xs text-muted">{q.hint}</span>
            </button>
          ))}
        </div>
        {!quality && <p className="text-xs text-muted">Custom: {st.height}p · {st.fps} fps · {st.videoKbps} kbps (set under Advanced).</p>}
        <label className="flex items-center gap-2 text-xs text-muted" title="When the internet is slow, frames are always skipped instead of the stream hanging up (the sound carries on). With this on, the quality also steps down to what gets through, reconnecting once, and steps back up after two steady minutes."><input type="checkbox" checked={st.dynamicBitrate === true} onChange={(e) => update({ dynamicBitrate: e.target.checked })} data-dynamic-bitrate /> Change the quality by itself to match the internet (off by default, as in OBS)</label>
        <label className="flex items-center gap-2 text-xs text-muted" title="Classic RTMP (port 1935) connects to the service’s IPv4 address. Many home and church networks have IPv6 that half works, which resets the connection now and then."><input type="checkbox" checked={st.ipv4 !== false} onChange={(e) => update({ ipv4: e.target.checked })} data-ipv4 /> Connect over IPv4 (steadier on most networks)</label>
        <p className="text-xs text-muted">Upload should be twice the setting. Less delay: Stream latency “Ultra-low” in YouTube Studio.</p>
        <details className="text-xs text-muted">
          <summary className="cursor-pointer">Advanced</summary>
          <div className="mt-2 grid grid-cols-4 gap-3">
            <label className="flex flex-col gap-1">Size
              <select className={field} value={`${st.width}x${st.height}`} onChange={(e) => { const [w, h] = e.target.value.split('x').map(Number); update({ width: w, height: h }) }}>
                {RESOLUTIONS.map(([w, h]) => <option key={w} value={`${w}x${h}`}>{h}p ({w}×{h})</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1">Frames per second
              <select className={field} value={st.fps} onChange={(e) => update({ fps: Number(e.target.value) })}>{[24, 25, 30, 60].map((f) => <option key={f} value={f}>{f}</option>)}</select>
            </label>
            <label className="flex flex-col gap-1">Video (kbps)
              <input type="number" min={300} max={20000} step={100} className={field} defaultValue={st.videoKbps} key={st.videoKbps}
                onBlur={(e) => { const v = Math.round(Number(e.target.value)); if (v !== st.videoKbps && Number.isFinite(v)) update({ videoKbps: v }) }} />
            </label>
            <label className="flex flex-col gap-1">Audio (kbps)
              <select className={field} value={st.audioKbps} onChange={(e) => update({ audioKbps: Number(e.target.value) })}>{[64, 96, 128, 192, 256].map((b) => <option key={b} value={b}>{b}</option>)}</select>
            </label>
            <label className="col-span-4 flex flex-col gap-1">Video encoder
              <select className={field} value={st.encoder} onChange={(e) => update({ encoder: e.target.value as StreamEncoder })}>{STREAM_ENCODERS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            </label>
            <div className="col-span-4 flex flex-col gap-1">
              <span>Encoder program (ffmpeg)</span>
              <p className={ffmpeg?.found === false ? 'text-warn' : ''}>
                {ffmpeg === null ? 'Looking for ffmpeg…' : ffmpeg.found ? `Found: ${ffmpeg.path}` : 'ffmpeg was not found. Streaming needs it: download a Windows build of ffmpeg (version 4.4 or newer), then put ffmpeg.exe next to LeurCast or enter its full path below.'}
              </p>
              <DraftInput label="ffmpeg location" value={st.ffmpegPath} placeholder="Leave empty to find it automatically" onCommit={(v) => update({ ffmpegPath: v.trim() })} />
            </div>
          </div>
        </details>
      </fieldset>

      <ExtraDestinations st={st} update={update} active={active} />
      <StreamScheduleBox />
      <ViewerChatSettingsBox />
      <RecordCard />
      <SystemCheck />
      <p className="text-xs text-muted">Test with a private stream first. LeurCast keeps the computer awake while live.</p>
    </div>
  )
}

const DAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']
const DAY_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

/** Streams that start (and stop) by themselves, every week or once. */
function StreamScheduleBox() {
  const list = useOperator((s) => s.settings.streamSchedule) ?? []
  const save = useOperator((s) => s.saveSetting)
  const tick = useSecondTick(true)
  const commit = (next: StreamSchedule[]) => { if (isStreamSchedules(next)) void save('streamSchedule', next) }
  const patch = (id: string, p: Partial<StreamSchedule>) => commit(list.map((s) => (s.id === id ? { ...s, ...p } : s)))
  const add = () => commit([...list, { id: `sch-${Date.now().toString(36)}`, name: list.length ? `Service ${list.length + 1}` : 'Weekly service', enabled: true, days: [0], date: '', start: '09:55', stopAfterMin: 90 }])
  const next = nextStart(list, tick)
  const inMin = next ? Math.round((next.at - tick) / 60000) : 0
  return (
    <fieldset className="flex flex-col gap-2 rounded-sm border border-line p-3" aria-label="Stream schedule">
      <legend className="px-1 text-xs text-muted">Start streaming by itself</legend>
      <p className="text-xs text-muted">LeurCast must be open (it can be minimised). {next ? <b className="text-ink">Next: “{next.schedule.name}” {new Date(next.at).toLocaleString([], { weekday: 'long', hour: 'numeric', minute: '2-digit' })}{inMin < 120 ? ` (in ${inMin} min)` : ''}.</b> : 'Nothing is scheduled.'}</p>
      {list.map((s) => (
        <div key={s.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-raised/40 p-2 text-xs text-muted">
          <input type="checkbox" aria-label={`Use ${s.name}`} checked={s.enabled} onChange={(e) => patch(s.id, { enabled: e.target.checked })} />
          <DraftInput label="Schedule name" value={s.name} className={`${field} w-36`} onCommit={(v) => patch(s.id, { name: v.trim().slice(0, 60) || 'Stream' })} />
          <span role="group" aria-label="Days" className="flex gap-0.5">
            {DAY_LETTERS.map((l, d) => (
              <button key={d} aria-pressed={s.days.includes(d)} title={DAY_FULL[d]} aria-label={DAY_FULL[d]}
                onClick={() => { const days = s.days.includes(d) ? s.days.filter((x) => x !== d) : [...s.days, d].sort(); patch(s.id, days.length ? { days } : { days, date: s.date || todayIso() }) }}
                className={`h-6 w-6 rounded-sm text-[11px] font-semibold ${s.days.includes(d) ? 'bg-preview text-onaccent' : 'border border-line bg-base'}`}>{l}</button>
            ))}
          </span>
          {s.days.length === 0 && <label className="flex items-center gap-1">on<input type="date" aria-label="Date" className={field} value={s.date} onChange={(e) => e.target.value && patch(s.id, { date: e.target.value })} /></label>}
          <label className="flex items-center gap-1">at<input type="time" aria-label="Start time" className={field} value={s.start} onChange={(e) => /^\d\d:\d\d$/.test(e.target.value) && patch(s.id, { start: e.target.value })} /></label>
          <label className="flex items-center gap-1">for
            <select aria-label="Length" className={field} value={s.stopAfterMin} onChange={(e) => patch(s.id, { stopAfterMin: Number(e.target.value) })}>
              <option value={0}>until stopped</option>{[30, 45, 60, 75, 90, 105, 120, 150, 180, 240].map((m) => <option key={m} value={m}>{m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`}</option>)}
            </select></label>
          <span className="ml-auto">{describeSchedule(s)}</span>
          <button className={btn} aria-label={`Remove ${s.name}`} onClick={() => commit(list.filter((x) => x.id !== s.id))}>Remove</button>
        </div>
      ))}
      {list.length < MAX_SCHEDULES && <button className={`${btn} self-start`} onClick={add}>+ Add a scheduled stream</button>}
    </fieldset>
  )
}

/** Reading the viewers' chat from YouTube and Twitch. */
function ViewerChatSettingsBox() {
  const vc = useOperator((s) => s.settings.viewerChat) ?? DEFAULT_VIEWER_CHAT
  const save = useOperator((s) => s.saveSetting)
  const setNotice = useOperator((s) => s.setNotice)
  const [key, setKey] = useState('')
  const [info, setInfo] = useState<{ hasKey: boolean; persistent: boolean }>({ hasKey: false, persistent: true })
  const [fbToken, setFbToken] = useState('')
  const [fbInfo, setFbInfo] = useState<{ hasKey: boolean; persistent: boolean }>({ hasKey: false, persistent: true })
  const [fbBusy, setFbBusy] = useState(false)
  const [tw, setTw] = useState({ id: '', secret: '' })
  const [twInfo, setTwInfo] = useState<{ hasKey: boolean; persistent: boolean }>({ hasKey: false, persistent: true })
  const [twBusy, setTwBusy] = useState(false)
  useEffect(() => { void window.api.viewerChat.twitchInfo().then((x) => x && setTwInfo(x)).catch(() => undefined) }, [])
  const saveTw = async (app: string | null) => {
    setTwBusy(true)
    try { setTwInfo(await window.api.viewerChat.setTwitchApp(app)); setTw({ id: '', secret: '' }); if (app) useOperator.getState().showInfo('Twitch app saved: the viewer count shows while the channel is live.') }
    catch (e) { setNotice((e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')) } finally { setTwBusy(false) }
  }
  useEffect(() => { void window.api.viewerChat.keyInfo().then((x) => x && setInfo(x)).catch(() => undefined) }, [])
  useEffect(() => { void window.api.viewerChat.facebookInfo().then((x) => x && setFbInfo(x)).catch(() => undefined) }, [])
  const saveFb = async (k: string | null) => {
    setFbBusy(true)
    try {
      const r = await window.api.viewerChat.setFacebookToken(k)
      setFbInfo(r); setFbToken('')
      if (r.page) useOperator.getState().showInfo(`Facebook token saved for ${r.page}.`)
    } catch (e) { setNotice((e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')) } finally { setFbBusy(false) }
  }
  const update = (p: Partial<ViewerChatSettings>) => { const next = { ...vc, ...p }; if (isViewerChatSettings(next)) void save('viewerChat', next); else setNotice('A Twitch channel name is 3 to 25 letters, numbers or underscores.') }
  const saveKey = async (k: string | null) => { try { setInfo(await window.api.viewerChat.setKey(k)); setKey('') } catch (e) { setNotice((e as Error).message) } }
  return (
    <fieldset className="flex flex-col gap-2 rounded-sm border border-line p-3" aria-label="Viewer chat settings">
      <legend className="px-1 text-xs text-muted">Viewer chat</legend>
      <label className="flex items-center gap-2 text-sm text-ink"><input type="checkbox" checked={vc.on} onChange={(e) => update({ on: e.target.checked })} /> Show the online chat to the operator <span className="text-xs text-muted">(read only, nothing is posted)</span></label>
      <div className="grid grid-cols-2 gap-3 text-xs text-muted">
        <label className="flex flex-col gap-1">YouTube channel or live address
          <DraftInput label="YouTube channel or live address" value={vc.youtube} placeholder="@yourchurch" onCommit={(v) => update({ youtube: v.trim() })} />
          <span className="text-[11px]">Your channel (@name) finds each new live stream by itself. A single stream’s address or a YouTube Studio link also works.</span></label>
        <label className="flex flex-col gap-1">Twitch channel
          <DraftInput label="Twitch channel" value={vc.twitch} placeholder="yourchurch" onCommit={(v) => update({ twitch: v.trim().replace(/^https?:\/\/(www\.)?twitch\.tv\//i, '').replace(/\/.*$/, '') })} /></label>
      </div>
      <div className="flex flex-col gap-1 text-xs text-muted">
        <span>YouTube API key (Google Cloud → YouTube Data API v3 → Credentials). The Twitch chat needs no key.</span>
        <div className="flex items-center gap-2">
          <input type="password" aria-label="YouTube API key" autoComplete="off" spellCheck={false} value={key} placeholder={info.hasKey ? '••••••••  (a key is saved)' : 'Paste the API key'} className={`${field} min-w-0 flex-1`} onChange={(e) => setKey(e.target.value)} />
          <button className={btn} disabled={!key.trim()} onClick={() => void saveKey(key.trim())}>Save key</button>
          {info.hasKey && <button className={btn} onClick={() => void saveKey(null)}>Remove</button>}
        </div>
        <span>About 4 hours of chat a day per key; the chat appears once the stream is live.</span>
      </div>
      <div className="flex flex-col gap-1 border-t border-line pt-2 text-xs text-muted" data-twitch-count>
        <span className="text-sm text-ink">Twitch viewer count <span className="text-xs text-muted">(optional; the chat itself needs nothing)</span></span>
        <span>Make an app at dev.twitch.tv › Your Console › Applications (any name, redirect http://localhost, category Broadcaster Suite), then paste its <b className="text-ink">Client ID</b> and a <b className="text-ink">Client Secret</b>.</span>
        <div className="flex flex-wrap items-center gap-2">
          <input aria-label="Twitch Client ID" autoComplete="off" spellCheck={false} value={tw.id} placeholder={twInfo.hasKey ? '(an app is saved)' : 'Client ID'} className={`${field} min-w-0 flex-1`} onChange={(e) => setTw({ ...tw, id: e.target.value.trim() })} />
          <input type="password" aria-label="Twitch Client Secret" autoComplete="off" spellCheck={false} value={tw.secret} placeholder="Client Secret" className={`${field} min-w-0 flex-1`} onChange={(e) => setTw({ ...tw, secret: e.target.value.trim() })} />
          <button className={btn} disabled={!tw.id || !tw.secret || twBusy} onClick={() => void saveTw(`${tw.id}:${tw.secret}`)}>{twBusy ? 'Checking…' : 'Save app'}</button>
          {twInfo.hasKey && <button className={btn} onClick={() => void saveTw(null)}>Remove</button>}
        </div>
      </div>
      <div className="flex flex-col gap-1 border-t border-line pt-2 text-xs text-muted" data-facebook-chat>
        <label className="flex items-center gap-2 text-sm text-ink"><input type="checkbox" checked={vc.facebook === true} onChange={(e) => update({ facebook: e.target.checked })} aria-label="Read the Facebook Page’s live comments" /> Facebook Page live comments</label>
        <span>A <b className="text-ink">Page access token</b> with the pages_read_engagement and pages_read_user_content permissions (Meta for Developers → Graph API Explorer → your Page). LeurCast finds the Page’s live video by itself.</span>
        <div className="flex items-center gap-2">
          <input type="password" aria-label="Facebook Page access token" autoComplete="off" spellCheck={false} value={fbToken} placeholder={fbInfo.hasKey ? '••••••••  (a token is saved)' : 'Paste the Page access token'} className={`${field} min-w-0 flex-1`} onChange={(e) => setFbToken(e.target.value)} />
          <button className={btn} disabled={!fbToken.trim() || fbBusy} onClick={() => void saveFb(fbToken.trim())}>{fbBusy ? 'Checking…' : 'Save token'}</button>
          {fbInfo.hasKey && <button className={btn} onClick={() => void saveFb(null)}>Remove</button>}
        </div>
      </div>
    </fieldset>
  )
}

/** Up to three more places for the same stream (YouTube and Facebook at once, an SRT receiver). Their keys are encrypted like the main key. */
function ExtraDestinations({ st, update, active }: { st: StreamSettings; update: (p: Partial<StreamSettings>) => void; active: boolean }) {
  const setNotice = useOperator((s) => s.setNotice)
  const extras = st.extras ?? []
  const [saved, setSaved] = useState<Record<string, boolean>>({})
  const [keys, setKeys] = useState<Record<string, string>>({})
  useEffect(() => { void window.api.stream.extraKeys().then((x) => setSaved(x ?? {})).catch(() => undefined) }, [])
  const patch = (id: string, p: Partial<StreamDestination>) => update({ extras: extras.map((d) => (d.id === id ? { ...d, ...p } : d)) })
  const add = () => {
    const id = ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8', 'a9'].find((x) => !extras.some((d) => d.id === x)) as string
    update({ extras: [...extras, { id, label: `Destination ${extras.length + 2}`, url: '', enabled: true }] })
  }
  const remove = async (d: StreamDestination) => {
    if (!(await confirmAsk(`Remove “${d.label || 'this destination'}” and its saved key?`))) return
    update({ extras: extras.filter((x) => x.id !== d.id) })
    setSaved(await window.api.stream.setExtraKey(d.id, null))
  }
  const saveKey = async (id: string, key: string | null) => {
    if (key !== null && !isValidStreamKey(key)) { setNotice('A stream key cannot contain spaces or quotes.'); return }
    try { setSaved(await window.api.stream.setExtraKey(id, key)); setKeys((k) => ({ ...k, [id]: '' })) } catch (e) { setNotice((e as Error).message) }
  }
  return (
    <fieldset disabled={active} className="flex flex-col gap-3 rounded-sm border border-line p-3" aria-label="More destinations">
      <legend className="px-1 text-xs text-muted">Also send to {active ? '(stop streaming to change these)' : ''}</legend>
      <p className="text-xs text-muted">Each destination needs its own upload bandwidth.</p>
      {extras.map((d) => (
        <div key={d.id} className="flex flex-col gap-2 rounded-lg border border-line bg-raised/40 p-2">
          <div className="flex items-center gap-2">
            <input type="checkbox" aria-label={`Send to ${d.label || 'this destination'}`} checked={d.enabled} onChange={(e) => patch(d.id, { enabled: e.target.checked })} />
            <DraftInput label="Destination name" value={d.label} placeholder="Facebook" className={`${field} w-40`} onCommit={(v) => patch(d.id, { label: v.trim().slice(0, 40) })} />
            <DraftInput label={`${d.label || 'Destination'} address`} value={d.url} placeholder="rtmps://… or srt://host:port" className={`${field} min-w-0 flex-1`} onCommit={(v) => patch(d.id, { url: v.trim() })} />
            <button className={btn} onClick={() => void remove(d)} aria-label={`Remove ${d.label || 'destination'}`}>Remove</button>
          </div>
          <div className="flex items-center gap-2 pl-6">
            <input type="password" autoComplete="off" spellCheck={false} aria-label={`${d.label || 'Destination'} stream key`} value={keys[d.id] ?? ''} placeholder={saved[d.id] ? '••••••••  (a key is saved)' : 'Stream key (or SRT stream id)'} className={`${field} min-w-0 flex-1`} onChange={(e) => setKeys((k) => ({ ...k, [d.id]: e.target.value }))} />
            <button className={btn} disabled={!keys[d.id]} onClick={() => void saveKey(d.id, keys[d.id] ?? '')}>Save key</button>
            {saved[d.id] && <button className={btn} onClick={() => void saveKey(d.id, null)}>Remove key</button>}
          </div>
        </div>
      ))}
      {extras.length < MAX_EXTRA_DESTINATIONS && <button className={`${btn} self-start`} onClick={add}>+ Add a destination</button>}
    </fieldset>
  )
}

// ---------------------------------------------------------------- Phone remote and browser sources

/** Scan with a phone's camera. Black on white with a quiet border, whatever the app's theme, because that is what scanners need. */
export function QrImage({ text }: { text: string }) {
  const qr = useMemo(() => { try { return encodeQr(text) } catch { return null } }, [text])
  if (!qr) return null
  const box = qr.size + 8
  return (
    <svg role="img" aria-label={`QR code for ${text}`} viewBox={`0 0 ${box} ${box}`} width={148} height={148} shapeRendering="crispEdges" className="shrink-0 rounded-sm">
      <rect width={box} height={box} fill="#ffffff" />
      <path d={qrSvgPath(qr, 4)} fill="#000000" />
    </svg>
  )
}

export function CopyRow({ label, url, note }: { label: string; url: string; note?: string }) {
  const [done, setDone] = useState(false)
  return (
    <div className="flex items-center gap-2">
      <span className="w-20 shrink-0 text-xs text-muted">{label}</span>
      <code className="min-w-0 flex-1 truncate rounded-sm bg-base px-2 py-1 text-xs text-ink" title={note ? `${url} · ${note}` : url}>{url}{note && <span className="ml-2 text-muted">{note}</span>}</code>
      <button className={btn} onClick={() => { void navigator.clipboard.writeText(url).then(() => { setDone(true); setTimeout(() => setDone(false), 1500) }) }}><Copy size={14} /> {done ? 'Copied' : 'Copy'}</button>
    </div>
  )
}

/**
 * Stage display on a tablet (round 41): one button shows a QR code; scanning it opens the stage display straight away.
 * The status line says whether the page is reachable and how many tablets are connected right now. The QR carries the
 * current output key, so after "New address key" old tablets are told their address expired and need the new code.
 */
function StageQrCard({ on, info, turnOn }: { on: boolean; info: NetworkInfo | null; turnOn: () => void }) {
  const [show, setShow] = useState(true)
  const url = info?.stageUrls[0] ?? null
  const n = info?.stageClients ?? 0
  const state: { tone: string; text: string } = !on ? { tone: 'text-muted', text: 'Off: turn on the web pages to give a tablet the stage display.' }
    : info?.error ? { tone: 'text-warn', text: 'Not reachable: ' + info.error }
    : !info?.running ? { tone: 'text-muted', text: 'Starting…' }
    : !url ? { tone: 'text-warn', text: 'This computer is not on a network, so a tablet cannot reach it.' }
    : n > 0 ? { tone: 'text-ok', text: `${n} tablet${n === 1 ? '' : 's'} connected` }
    : { tone: 'text-muted', text: 'Ready. Waiting for a tablet to scan the code.' }
  return (
    <section className="flex flex-col gap-2 rounded-sm border border-line p-3" data-stage-qr>
      <div className="flex items-center gap-2">
        <h3 className="text-xs font-semibold text-ink">Stage display on a tablet</h3>
        <span role="status" data-stage-status className={`ml-auto flex items-center gap-1.5 text-xs ${state.tone}`}>
          <span aria-hidden className={`inline-block h-2 w-2 rounded-full ${n > 0 && on ? 'bg-ok' : url && on ? 'bg-preview' : 'bg-muted'}`} />{state.text}</span>
      </div>
      {!on ? (
        <button className={`${btn} self-start`} onClick={turnOn} data-stage-on><QrCode size={14} aria-hidden /> Turn on and show the QR code</button>
      ) : url && (
        <>
          <button className={`${btn} self-start`} aria-pressed={show} onClick={() => setShow(!show)}><QrCode size={14} aria-hidden /> {show ? 'Hide QR code' : 'Stage display QR code'}</button>
          {show && (
            <div className="flex items-start gap-4">
              <QrImage text={url} />
              <ol className="list-decimal pl-5 text-xs text-muted">
                <li>Connect the tablet to the same Wi-Fi as this computer.</li>
                <li>Point the tablet’s camera at the code and open the link. The stage display opens straight away; no PIN is needed.</li>
                <li>Tap it once for full screen, and set the tablet’s screen not to turn off.</li>
                <li>A small badge on the tablet shows <b className="text-ink">Connected</b>; the count above goes up.</li>
              </ol>
            </div>
          )}
          {info!.stageUrls.map((u) => <CopyRow key={u} label="Open on tablet" url={u} />)}
          <p className="text-xs text-muted">It shows the same stage layout as the stage window: timers, the clock and stage messages. “New address key” under the OBS addresses also signs out every tablet; they then need this code again.</p>
        </>
      )}
    </section>
  )
}

/** Round 85: the adapter's name after an address, and a warning for virtual-machine and VPN adapters. */
function adapterNote(info: NetworkInfo, url: string): string | undefined {
  const a = info.adapters?.find((x) => url.includes(`//${x.address}:`))
  if (!a) return undefined
  return a.virtual ? `${a.adapter} · virtual or VPN, phones usually cannot use it` : a.adapter
}

/**
 * Round 85: Windows Firewall. On another computer the Wi-Fi is often a "public" network, and the question Windows asked the first
 * time allowed LeurCast on private networks only (or was closed, which blocks it): phones then cannot connect at all. This reads
 * LeurCast's firewall rules and fixes them with one click. Shows nothing away from Windows.
 */
export function FirewallCheck({ onFixed }: { onFixed?: () => void } = {}) {
  const [r, setR] = useState<FirewallReport | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const check = (fresh: boolean): void => { void window.api.network.firewall(fresh).then(setR, (e: Error) => setMsg(plainError(e))) }
  useEffect(() => { check(false) }, [])
  if (!r || !r.supported) return null
  const bad = r.status === 'blocked' || r.status === 'noRule'
  const allow = async (): Promise<void> => {
    setBusy(true); setMsg(null)
    try { const n = await window.api.network.allowFirewall(); setR(n); const fixed = n.status === 'ok' || n.status === 'off'; setMsg(fixed ? 'Done: phones can connect now.' : null); if (fixed) onFixed?.() } catch (e) { setMsg(plainError(e)) } finally { setBusy(false) }
  }
  return (
    <div data-firewall={r.status} className={`flex flex-col gap-1.5 rounded-sm border p-2 text-xs ${bad ? 'border-warn text-warn' : 'border-line text-muted'}`}>
      <p className="flex items-start gap-1.5">{bad ? <AlertTriangle size={14} className="mt-0.5 shrink-0" aria-hidden /> : <CheckCircle2 size={14} className="mt-0.5 shrink-0" aria-hidden />}<span>{firewallMessage(r)}</span></p>
      <div className="flex flex-wrap items-center gap-2">
        {bad && <button className={btn} disabled={busy} onClick={() => void allow()} data-allow-firewall>{busy ? 'Waiting for Windows…' : 'Let phones through Windows Firewall'}</button>}
        <button className={btn} disabled={busy} onClick={() => check(true)}><RefreshCw size={14} aria-hidden /> Check again</button>
      </div>
      {bad && <p className="text-muted">Windows asks for an administrator’s permission once. Another firewall or antivirus program (Norton, McAfee, Kaspersky…) has its own settings and must allow LeurCast there.</p>}
      {msg && <p role="status" className="text-ink">{msg}</p>}
    </div>
  )
}

export function NetworkTab() {
  const net = useOperator((s) => s.settings.network)
  const size = useOperator((s) => `${s.settings.outputWidth}×${s.settings.outputHeight}`)
  const save = useOperator((s) => s.saveSetting)
  const info = useControl((s) => s.network)
  const { refreshNetwork, regeneratePin, regenerateKey } = useControl.getState()
  const [showPin, setShowPin] = useState(false)
  useEffect(() => { void refreshNetwork(); const t = setInterval(() => void refreshNetwork(), 2000); return () => clearInterval(t) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const set = (p: Partial<typeof net>): void => { void save('network', { ...net, ...p }).then(() => setTimeout(() => void refreshNetwork(), 500)) }
  const anyOn = net.remoteEnabled || net.outputEnabled

  return (
    <div className="flex flex-col gap-4 text-sm">
      <fieldset className="flex flex-col gap-2 rounded-sm border border-line p-3">
        <legend className="px-1 text-xs text-muted">Turn on</legend>
        <label className="flex items-start gap-2"><input type="checkbox" className="mt-1" checked={net.remoteEnabled} onChange={(e) => set({ remoteEnabled: e.target.checked })} />
          <span>Phone and tablet remote<br /><span className="text-xs text-muted">Next, back, black, macros, timers, messages and audio from any device on this network. It asks for the PIN.</span></span></label>
        <label className="flex items-start gap-2"><input type="checkbox" className="mt-1" checked={net.outputEnabled} onChange={(e) => set({ outputEnabled: e.target.checked })} />
          <span>Web pages for OBS, vMix and stage tablets<br /><span className="text-xs text-muted">The live output, or just the words, as a web page for an OBS or vMix Browser Source, and the stage display for a tablet.</span></span></label>
        <label className="flex items-start gap-2"><input type="checkbox" className="mt-1" checked={net.allowStream} disabled={!net.remoteEnabled && net.controlApi !== true} onChange={(e) => set({ allowStream: e.target.checked })} />
          <span>Let the phone remote (and the Control API) start and stop the live stream and recordings<br /><span className="text-xs text-muted">Off by default, so a stray tap cannot put the service online.</span></span></label>
        <label className="flex items-start gap-2"><input type="checkbox" className="mt-1" checked={net.allowOverlay === true} disabled={!net.remoteEnabled} onChange={(e) => set({ allowOverlay: e.target.checked })} />
          <span>Let the phone remote show announcements on the screens<br /><span className="text-xs text-muted">Off by default. Chat to the operator is always on; this lets a phone also put a short message over the audience or stage screen.</span></span></label>
        <label className="ml-6 flex items-center gap-2 text-xs text-muted">Announcements from a phone stay for
          <select aria-label="How long a phone announcement stays" data-phone-quick-seconds className={field} value={phoneQuickSeconds(net)} disabled={!net.remoteEnabled || net.allowOverlay !== true} onChange={(e) => set({ quickSeconds: Number(e.target.value) })}>
            {QUICK_DURATIONS.map((n) => <option key={n} value={n}>{n >= 60 ? `${n / 60} minute${n === 60 ? '' : 's'}` : `${n} seconds`}</option>)}
          </select>
          (To audience and To stage; Full screen stays until the next slide)</label>
        <label className="flex items-center gap-2 text-xs text-muted">Port <DraftInput label="Port" value={String(net.port)} className={`${field} w-24`} onCommit={(v) => { const n = Number(v); if (Number.isInteger(n)) set({ port: n }) }} /> (1024–65535; change it only if something else uses {net.port})</label>
      </fieldset>

      {info?.error && <p role="alert" className="rounded-sm border border-warn p-2 text-xs text-warn">{info.error}</p>}
      {anyOn && info && !info.running && !info.error && <p className="text-xs text-muted">Starting…</p>}
      {anyOn && info?.running && info.addresses.length === 0 && <p className="text-xs text-warn">This computer does not seem to be on a network, so no other device can reach it.</p>}

      <button className={`${btn} self-start`} onClick={() => useOperator.getState().setDialog('remoteDesign')} title="Colours, sizes and sections of the phone remote, with a phone preview"><Smartphone size={14} aria-hidden /> Design the phone remote…</button>
      {net.remoteEnabled && info && info.remoteUrls.length > 0 && (
        <section className="flex flex-col gap-2 rounded-sm border border-line p-3">
          <h3 className="text-xs font-semibold text-ink">Phone remote</h3>
          <div className="flex items-start gap-4">
            <QrImage text={info.remoteUrls[0]} />
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <p className="text-xs text-muted">Point the phone’s camera at the code, or type the address. Then enter the PIN.</p>
              {info.remoteUrls.map((u, i) => <CopyRow key={u} label={i === 0 ? 'Address' : 'Or'} url={u} note={adapterNote(info, u)} />)}
              {info.remoteUrls.length > 1 && <p className="text-xs text-muted">The code uses the first address: the network this computer uses to reach its router. The others belong to other network adapters (virtual machines, VPNs); use one only if the phone is on that network.</p>}
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs text-muted">
            <span className="w-20">PIN</span>
            <code className="rounded-sm bg-base px-2 py-1 text-sm tracking-widest text-ink">{showPin ? net.pin : '••••••'}</code>
            <button className={btn} onClick={() => setShowPin(!showPin)}>{showPin ? 'Hide' : 'Show'}</button>
            <button className={btn} onClick={async () => { if (await confirmAsk('Make a new PIN? Every phone will have to sign in again.')) void regeneratePin() }}>New PIN</button>
            <span className="ml-auto">{info.sessions} signed in</span>
          </div>
          <FirewallCheck />
          <ConnectionCheck />
          <p className="text-xs text-muted">The phone must be on the same Wi-Fi as this computer, not on mobile data. Guest Wi-Fi networks often keep their devices apart, so phones on one cannot reach any computer; use the main network then. Anyone on that network who learns the address and PIN can run the screen, so use a network you trust.</p>
        </section>
      )}
      {info?.portNote && <p className="text-xs text-muted" data-port-note>{info.portNote}</p>}
      {net.remoteEnabled && <RemoteUsersCard remoteUrl={info?.remoteUrls[0] ?? null} />}

      <DeskCard net={net} info={info} set={set} />

      <StageQrCard on={net.outputEnabled} info={info} turnOn={() => set({ outputEnabled: true })} />

      {net.outputEnabled && info && (info.feedUrls?.length ?? 0) > 0 && <ProgramFeedCard info={info} net={net} set={set} />}

      {net.outputEnabled && info && info.outputUrls.length > 0 && <BrowserSourceCard info={info} size={size} regenerateKey={regenerateKey} />}

      <ObsCard outputOn={net.outputEnabled} turnOnOutput={() => set({ outputEnabled: true })} />

      <VmixCard outputOn={net.outputEnabled} turnOnOutput={() => set({ outputEnabled: true })} />

      <ControlApiCard on={net.controlApi === true} turn={(on) => set({ controlApi: on })} />
    </div>
  )
}

/**
 * Round 137: the program feed: LeurCast's own stream (camera, web pages, videos with their sound in sync, loops, transitions),
 * already drawn and encoded, for OBS or vMix to read as one source. Recommended over browser sources for the full production.
 */
function ProgramFeedCard({ info, net, set }: { info: NetworkInfo; net: NetworkSettings; set: (p: Partial<NetworkSettings>) => void }) {
  const [app, setApp] = useState<'obs' | 'vmix'>('obs')
  const st = useOperator((s) => s.settings.stream)
  const urls = info.feedUrls ?? []
  const readers = info.feedReaders ?? 0
  return (
    <section className="flex flex-col gap-2 rounded-sm border border-line p-3" data-program-feed>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-xs font-semibold text-ink">Program feed for OBS and vMix (recommended)</h3>
        <div className="ml-auto inline-flex rounded-sm border border-line p-0.5" role="tablist" aria-label="Steps for">
          {(['obs', 'vmix'] as const).map((a) => (
            <button key={a} type="button" role="tab" aria-selected={app === a} className={`rounded-sm px-2 py-0.5 text-xs ${app === a ? 'bg-accent text-white' : 'text-muted hover:text-ink'}`} onClick={() => setApp(a)} data-feed-app={a}>{a === 'obs' ? 'OBS' : 'vMix'}</button>
          ))}
        </div>
      </div>
      <p className="text-xs text-muted">Everything your stream shows, with its sound: the camera, web pages, videos with their sound in sync, motion loops and transitions. LeurCast draws and encodes it once; OBS or vMix only plays it, so nothing is drawn twice. It starts when a program connects and stops 20 seconds after the last one leaves. Several programs can read it at once.</p>
      {urls.map((u, i) => <CopyRow key={u} label={i === 0 ? 'This PC' : i === 1 ? 'Network' : 'Or'} url={u} />)}
      {app === 'obs' ? (
        <ol className="list-decimal pl-5 text-xs text-muted">
          <li>In OBS, under Sources, add a <b className="text-ink">Media Source</b>.</li>
          <li>Untick <b className="text-ink">Local File</b>, paste the address into <b className="text-ink">Input</b> and type <code>mpegts</code> in <b className="text-ink">Input Format</b>.</li>
          <li>Leave <b className="text-ink">Restart playback when source becomes active</b> off. Leave <b className="text-ink">Network Buffering</b> at OBS's 2 MB; raising it does not cure drops, which come from a busy computer (next step).</li>
          <li>If OBS's status bar shows <b className="text-ink">Encoding overloaded</b> or fewer frames than set (for example 18/30 fps), YouTube gets frozen and skipped pictures and the sound runs ahead. That is OBS's own encoder: in Settings › Output use the hardware encoder (NVIDIA NVENC, Intel QuickSync or AMD), set Settings › Video › Common FPS to the feed's {st.fps} and the output resolution no larger than the feed's, and remove any Display Capture or Window Capture of LeurCast (the feed already has everything).</li>
          <li>If the slides and videos look late next to a camera that OBS takes itself, that is the feed's delay (encoding and buffering, about 1–2 s): delay that camera in OBS (a Render Delay filter) rather than the feed. The feed's own picture and sound stay together; when the room sound comes into OBS separately, set its <b className="text-ink">Sync Offset</b> in Advanced Audio Properties to match.</li>
          <li>Use the <b className="text-ink">This PC</b> address when OBS runs here, the <b className="text-ink">Network</b> one from another computer.</li>
        </ol>
      ) : (
        <ol className="list-decimal pl-5 text-xs text-muted">
          <li>In vMix choose <b className="text-ink">Add Input › Stream / SRT</b>.</li>
          <li>Choose the stream type for a URL (not RTMP or SRT) and paste the address.</li>
          <li>Use the <b className="text-ink">This PC</b> address when vMix runs here, the <b className="text-ink">Network</b> one from another computer.</li>
        </ol>
      )}
      <p className="text-xs text-muted">Size, frame rate, bitrate, encoder and sound come from the streaming settings ({st.height}p, {st.fps} fps, {st.videoKbps} kbps). On a wired network 8000–12000 kbps at 1080p keeps it sharp after OBS or vMix encodes it again.{st.audioDevice ? ` The audio input “${st.audioDevice}” is mixed into the feed too: if OBS or vMix also takes the room sound, mute one of them or the microphone is heard twice.` : ''}</p>
      <SrtSection info={info} net={net} set={set} app={app} />
      <p className="text-xs text-muted" data-feed-readers>{readers === 0 ? 'Nothing is reading the feed now.' : `${readers} program${readers === 1 ? '' : 's'} reading the feed now.`}</p>
    </section>
  )
}

/**
 * Round 138: the program over SRT. LeurCast listens and OBS or vMix calls it; SRT resends lost packets within its latency, so it
 * suits Wi-Fi and a second computer better than the HTTP address. While it is on, LeurCast keeps the program running.
 */
function SrtSection({ info, net, set, app }: { info: NetworkInfo; net: NetworkSettings; set: (p: Partial<NetworkSettings>) => void; app: 'obs' | 'vmix' }) {
  const on = net.srtOn === true
  const port = net.srtPort ?? DEFAULT_SRT_PORT
  const latency = net.srtLatencyMs ?? DEFAULT_SRT_LATENCY_MS
  const st = info.srt
  const urls = info.srtUrls ?? []
  const pass = urls[0] ? decodeURIComponent((/passphrase=([^&]+)/.exec(urls[0]) ?? [])[1] ?? '') : ''
  return (
    <div className="flex flex-col gap-2 border-t border-line pt-2" data-srt>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1" checked={on} onChange={(e) => set({ srtOn: e.target.checked })} />
        <span><span className="text-ink">Also send it over SRT</span><br />
          <span className="text-xs text-muted">SRT resends what the network loses and never falls behind, so it is the better choice over Wi-Fi or from another computer. While it is on, LeurCast keeps the program running, ready for OBS or vMix to connect.</span></span>
      </label>
      {on && (
        <>
          <div className="flex flex-wrap items-end gap-3 text-xs text-muted">
            <label className="flex flex-col gap-1">UDP port
              <input type="number" min={1024} max={65535} className={`${field} w-24`} defaultValue={port} key={`p${port}`} onBlur={(e) => { const v = Number(e.target.value); if (Number.isInteger(v) && v >= 1024 && v <= 65535 && v !== port) set({ srtPort: v }) }} data-srt-port />
            </label>
            <label className="flex flex-col gap-1">Latency
              <select className={field} value={latency} onChange={(e) => set({ srtLatencyMs: Number(e.target.value) })} data-srt-latency>
                {[120, 200, 500, 1000, 2000].map((v) => <option key={v} value={v}>{v} ms{v === 200 ? ' (wired network)' : v === 500 ? ' (Wi-Fi)' : v === 2000 ? ' (over the internet)' : ''}</option>)}
              </select>
            </label>
            <span className="pb-1.5" data-srt-state>{!st || st.state === 'off' ? 'Off' : st.state === 'waiting' ? 'Waiting for OBS or vMix to connect' : st.state === 'connected' ? 'Connected: sending the program' : st.state === 'error' ? `Problem: ${st.message}` : ''}</span>
          </div>
          {urls.map((u, i) => <CopyRow key={u} label={i === 0 ? 'This PC' : i === 1 ? 'Network' : 'Or'} url={u} />)}
          {app === 'obs' ? (
            <ol className="list-decimal pl-5 text-xs text-muted">
              <li>In OBS, add a <b className="text-ink">Media Source</b>, untick <b className="text-ink">Local File</b> and paste an SRT address into <b className="text-ink">Input</b>. Type <code>mpegts</code> in <b className="text-ink">Input Format</b>.</li>
              <li>One program at a time can use the SRT address; others can use the HTTP addresses above at the same time.</li>
            </ol>
          ) : (
            <ol className="list-decimal pl-5 text-xs text-muted">
              <li>In vMix choose <b className="text-ink">Add Input › Stream / SRT</b> and the type <b className="text-ink">SRT (Caller)</b>.</li>
              <li>Hostname: this computer's address ({(info.addresses[0] ?? '127.0.0.1')}, or 127.0.0.1 on this PC). Port: {port}. Latency: {latency} ms. Passphrase: <code className="select-all">{pass}</code> (key length 16).</li>
            </ol>
          )}
          <p className="text-xs text-muted">The first time, Windows may ask whether ffmpeg may use the network: allow it on private networks, or OBS and vMix on other computers cannot connect. A new address key (below) changes the passphrase too.</p>
        </>
      )}
    </div>
  )
}

/** The browser-source addresses, with the steps for OBS or vMix (round 58: one switch for the two programs). */
function BrowserSourceCard({ info, size, regenerateKey }: { info: NetworkInfo; size: string; regenerateKey: () => Promise<void> | void }) {
  const [app, setApp] = useState<'obs' | 'vmix'>('obs')
  return (
    <section className="flex flex-col gap-2 rounded-sm border border-line p-3" data-browser-sources>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-xs font-semibold text-ink">Browser sources for OBS and vMix</h3>
        <div className="ml-auto inline-flex rounded-sm border border-line p-0.5" role="tablist" aria-label="Steps for">
          {(['obs', 'vmix'] as const).map((a) => (
            <button key={a} type="button" role="tab" aria-selected={app === a} className={`rounded-sm px-2 py-0.5 text-xs ${app === a ? 'bg-accent text-white' : 'text-muted hover:text-ink'}`} onClick={() => setApp(a)} data-source-app={a}>{a === 'obs' ? 'OBS' : 'vMix'}</button>
          ))}
        </div>
      </div>
      {info.outputUrls.map((u) => <CopyRow key={u} label="Stream picture" url={u} />)}
      {(info.audienceUrls ?? []).map((u) => <CopyRow key={u} label="Audience screen" url={u} />)}
      {info.lyricsUrls.map((u) => <CopyRow key={u} label="Lyrics only" url={u} />)}
      {app === 'obs' ? (
        <ol className="list-decimal pl-5 text-xs text-muted">
          <li>Quickest: turn on <b className="text-ink">OBS control</b> below and press <b className="text-ink">Add LeurCast to this scene</b>.</li>
          <li>By hand: in OBS, under Sources, add a <b className="text-ink">Browser</b> source and paste an address.</li>
          <li>Set its width and height to {size} to match the output.</li>
          <li><b className="text-ink">Stream picture</b> is what LeurCast's stream shows, with your camera layout. <b className="text-ink">Audience screen</b> is what the room sees: the same slides, videos, messages and props, without the camera. <b className="text-ink">Lyrics only</b> has a see-through background, for words over your camera. Add <code>&amp;pos=top</code>, <code>&amp;size=120</code> or remove <code>&amp;plate=1</code> to change it.</li>
          <li>Browser sources carry no sound. Bring the room sound into OBS from your mixer.</li>
        </ol>
      ) : (
        <ol className="list-decimal pl-5 text-xs text-muted">
          <li>Quickest: turn on <b className="text-ink">vMix control</b> below and press <b className="text-ink">Add LeurCast to vMix</b>.</li>
          <li>By hand: in vMix choose <b className="text-ink">Add Input › Web Browser</b>, paste an address and set the size to {size}.</li>
          <li>For words over the camera use <b className="text-ink">Lyrics only</b> on an overlay channel (the see-through background keys by itself).</li>
          <li>Web Browser inputs carry no sound here. Bring the room sound into vMix from your mixer.</li>
        </ol>
      )}
      <div className="flex items-center gap-2 text-xs text-muted">
        <span>{info.clients} connected</span>
        <button className={`${btn} ml-auto`} onClick={async () => { if (await confirmAsk('Make a new key? Browser sources and stage tablets using the old address stop working until they get the new one.')) void regenerateKey() }}>New address key</button>
      </div>
    </section>
  )
}

/**
 * Round 52 (Studio since Round 109): the Control API. A Stream Deck (through Bitfocus Companion, or any "open a web address" button), a hardware
 * panel or a script runs the show with a secret key: the same commands as the phone remote, nothing that changes the library.
 */
function ControlApiCard({ on, turn }: { on: boolean; turn: (on: boolean) => void }) {
  const allowed = useCan('controlApi')
  const [info, setInfo] = useState<ControlInfo | null>(null)
  const [showKey, setShowKey] = useState(false)
  const refresh = (): void => { void window.api.network.control?.().then(setInfo).catch(() => undefined) }
  useEffect(() => { refresh(); const t = setInterval(refresh, 3000); return () => clearInterval(t) }, [on]) // eslint-disable-line react-hooks/exhaustive-deps
  const base = info?.urls[0] ?? null
  const key = info?.key ?? ''
  return (
    <section className="flex flex-col gap-2 rounded-sm border border-line p-3" data-control-api>
      <label className="flex items-start gap-2">
        <input type="checkbox" className="mt-1" checked={on} onChange={async (e) => { const want = e.target.checked; if (want && !(await requireFeature('controlApi'))) return; turn(want) }} />
        <span><span className="inline-flex items-center font-semibold text-ink">Control API for Stream Deck and Companion<ProMark tier="studio" /></span><br />
          <span className="text-xs text-muted">Buttons on a Stream Deck (with Bitfocus Companion or a web-request button), a hardware panel or a script can run the show over this network with a secret key: next, back, black, macros, timers, props, stage layouts and more. They cannot change or delete anything.</span></span>
      </label>
      {on && !allowed && <p className="text-xs text-warn">Your plan does not include the Control API, so it is not running. See Settings › Licence.</p>}
      {on && allowed && info && (
        <>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
            <span className="w-20">Key</span>
            <code className="min-w-0 break-all rounded-sm bg-base px-2 py-1 text-ink">{showKey ? key || '(being created…)' : '•'.repeat(16)}</code>
            <button className={btn} onClick={() => setShowKey(!showKey)}>{showKey ? 'Hide' : 'Show'}</button>
            <button className={btn} disabled={!key} onClick={() => void navigator.clipboard.writeText(key)}><Copy size={13} aria-hidden /> Copy key</button>
            <button className={btn} onClick={async () => { if (await confirmAsk('Make a new key? Every Stream Deck button and script using the old key stops working until it gets the new one.')) setInfo(await window.api.network.regenerateControlKey()) }}>New key</button>
          </div>
          {base ? <CopyRow label="API address" url={base} /> : <p className="text-xs text-muted">Starting…</p>}
          {base && <p className="text-xs text-muted" data-control-live>Live buttons: <code className="text-ink">{base.replace(/^http/, 'ws')}ws</code> · {info.live ? `${info.live} connected now` : 'nothing connected'}</p>}
          <details className="text-xs text-muted">
            <summary className="cursor-pointer text-ink">How to set up a button</summary>
            <ol className="mt-1 list-decimal pl-5">
              <li>In Companion add the <b className="text-ink">LeurCast</b> connection (from <code>tools/companion-module</code>; buttons light up as things change), or a <b className="text-ink">Generic HTTP</b> connection, or a Stream Deck “Website”/“API request” action.</li>
              <li>Send the key in the header <code>Authorization: Bearer &lt;key&gt;</code> (or <code>X-LeurCast-Key</code>). A device that can only open a link may add <code>?key=&lt;key&gt;</code> instead.</li>
              <li>Point a button at one of these addresses after <code>{base ?? 'http://<this computer>:<port>/api/v1/'}</code>:</li>
            </ol>
            <table className="mt-1 w-full">
              <tbody>{CONTROL_EXAMPLES.map((x) => <tr key={x.path}><td className="py-0.5 pr-2"><code className="text-ink">do/{x.path}</code></td><td>{x.what}</td></tr>)}</tbody>
            </table>
            <p className="mt-1"><code className="text-ink">GET status</code> answers what is live, the stream and recording, and the ids of macros, timers, props and stage layouts, for button labels and colours. <code className="text-ink">POST command</code> takes the same JSON as the phone remote, e.g. <code>{'{"type":"black","state":"toggle"}'}</code>.</p>
            <p className="mt-1"><code className="text-ink">ws</code> (WebSocket) and <code className="text-ink">GET events</code> (server-sent events) send the status again the moment it changes, so buttons light up at once. On the WebSocket, send <code>{'{"type":"do","id":"1","path":"black/toggle"}'}</code> and the answer carries the same id.</p>
          </details>
          <p className="text-xs text-muted">Anyone on this network with the key can run the screens, so keep it like a password. Wrong keys are slowed down. Starting the stream or a recording also needs “Let the phone remote (and the Control API) start and stop…” above.</p>
        </>
      )}
    </section>
  )
}

const MIX_ROWS: { id: MixSource; label: string; hint: string; Icon: typeof Mic }[] = [
  { id: 'mic', label: 'Sound desk / microphone', hint: 'The audio input above. Changing it while live restarts the encoder (about a second; viewers stay connected).', Icon: Mic },
  { id: 'video', label: 'Video sound', hint: 'Videos played in LeurCast, straight into the stream.', Icon: Film },
  { id: 'music', label: 'Background music', hint: 'The audio playlist and audio files from the media bar. Off by default: check that your licence covers streaming recorded music.', Icon: Music },
  { id: 'camera', label: 'Camera sound', hint: 'The microphone built into the camera on the stream (found by itself), heard while the camera is shown. Off by default: the sound desk usually sounds better.', Icon: Video }
]

/** Round 55: level and mute for each sound going into the stream, and a meter of what viewers hear. Works while live. */
function StreamMixer({ st, update, level, silentSec, live }: { st: StreamSettings; update: (p: Partial<StreamSettings>) => void; level: number | null; silentSec: number; live: boolean }): React.JSX.Element {
  const mix = mixOf(st)
  const set = (id: MixSource, p: Partial<{ db: number; muted: boolean }>): void => {
    const next = { ...mix, [id]: { ...mix[id], ...p } }
    update({ mix: next, appAudio: !next.video.muted })
  }
  // The meter runs from -60 dB (empty) to 0 dB (full); green, then amber above -12, red above -3.
  const pct = level === null ? 0 : Math.max(0, Math.min(100, ((level + 60) / 60) * 100))
  const colour = level !== null && level > -3 ? 'bg-live' : level !== null && level > -12 ? 'bg-warn' : 'bg-ok'
  return (
    <div className="flex flex-col gap-2 rounded-sm border border-line p-3" data-stream-mixer>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-muted">Stream mixer (changes go out at once, also while live)</span>
      </div>
      {MIX_ROWS.map(({ id, label, hint, Icon }) => {
        const l = mix[id]
        const off = id === 'mic' && !st.audioDevice
        return (
          <div key={id} className={`flex items-center gap-2 ${off ? 'opacity-50' : ''}`} title={hint} data-mix={id}>
            <button type="button" className={`${btn} w-9 justify-center ${l.muted ? 'text-live' : ''}`} aria-pressed={l.muted} aria-label={`${l.muted ? 'Unmute' : 'Mute'} ${label}`} onClick={() => set(id, { muted: !l.muted })} disabled={off}>
              {l.muted ? <VolumeX size={14} /> : <Icon size={14} />}
            </button>
            <span className="w-40 shrink-0 truncate text-xs text-ink">{label}</span>
            <input type="range" className="min-w-0 flex-1" min={MIX_MIN_DB} max={MIX_MAX_DB} step={1} value={l.db} disabled={off || l.muted} aria-label={`${label} level`}
              onChange={(e) => set(id, { db: clampDb(Number(e.target.value)) })} onDoubleClick={() => set(id, { db: 0 })} />
            <span className="w-14 shrink-0 text-right text-xs tabular-nums text-muted" data-mix-level>{off ? 'No input' : levelText(l)}</span>
          </div>
        )
      })}
      {/* Round 141: the microphone's delay, so it meets the camera's picture (OBS calls it Sync Offset). */}
      <div className={`flex flex-wrap items-center gap-2 ${!st.audioDevice ? 'opacity-50' : ''}`} data-mic-delay
        title="A camera's picture reaches the stream later than the microphone's sound (a USB camera: typically 100-250 ms), so the voice comes before the lips move. Delay the microphone by that much. Test: clap once in front of the camera and watch the stream or recording; raise the delay while the clap is heard before the hands meet. Changing it while live restarts the encoder (about a second).">
        <span className="w-49 shrink-0 text-xs text-ink">Microphone delay (lip sync)</span>
        <input type="range" className="min-w-0 flex-1" min={0} max={MAX_MIC_DELAY_MS} step={10} value={micDelayOf(st)} disabled={!st.audioDevice} aria-label="Microphone delay in milliseconds"
          onChange={(e) => update({ micDelayMs: Math.max(0, Math.min(MAX_MIC_DELAY_MS, Math.round(Number(e.target.value) / 10) * 10)) })} onDoubleClick={() => update({ micDelayMs: 0 })} />
        <span className="w-14 shrink-0 text-right text-xs tabular-nums text-muted" data-mic-delay-value>{micDelayOf(st)} ms</span>
      </div>
      <div className="flex items-center gap-2" aria-label="What viewers hear" data-stream-meter>
        <span className="w-51 shrink-0 text-xs text-muted">What viewers hear</span>
        <div className="relative h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-raised" role="meter" aria-valuemin={-60} aria-valuemax={0} aria-valuenow={level ?? -60}>
          <div className={`h-full ${colour} transition-[width] duration-150`} style={{ width: `${pct}%` }} />
        </div>
        <span className="w-14 shrink-0 text-right text-xs tabular-nums text-muted">{!live || level === null ? '—' : level <= -99 ? 'Silent' : `${level} dB`}</span>
      </div>
      {live && silentSec >= 10 && <p className="text-xs text-warn">No sound has gone out for {silentSec} seconds.</p>}
      {!live && <p className="text-xs text-muted">The meter moves while streaming. Double-click a slider to set it back to 0 dB.</p>}
    </div>
  )
}
