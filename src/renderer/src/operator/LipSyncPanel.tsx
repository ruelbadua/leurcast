import { useEffect, useState } from 'react'
import { AudioLines, FileVideo } from 'lucide-react'
import { MAX_MIC_DELAY_MS, micDelayOf, type StreamSettings } from '@shared/stream'
import { MIN_MIC_DELAY_MS, type LiveSyncStatus } from '@shared/liveSync'
import { IN_SYNC_MS, type LipVerdict } from '@shared/lipLag'

type Result = { file: string; name: string; seconds: number } & LipVerdict
const btn = 'flex shrink-0 items-center gap-1.5 rounded-sm border border-line px-2 py-1 text-xs text-ink hover:bg-raised disabled:opacity-40'
const Row = ({ k, children, name }: { k: string; children: React.ReactNode; name?: string }): React.JSX.Element =>
  <div className="flex gap-2 text-xs"><span className="w-49 shrink-0 text-muted">{k}</span><span className="min-w-0 flex-1 text-ink" data-sync={name}>{children}</span></div>
const message = (e: unknown): string => (e instanceof Error ? e.message : String(e)).replace(/^Error invoking remote method '[^']*': (Error: )?/, '')

/** Round 178: lip sync: what LeurCast measures and corrects while it streams or records, a setting by hand, and a check of a video file. */
export function LipSyncPanel({ st, update }: { st: StreamSettings; update: (p: Partial<StreamSettings>) => void }): React.JSX.Element {
  const [s, setS] = useState<LiveSyncStatus | null>(null)
  const [job, setJob] = useState<{ file: string; done: number; faceSec: number } | null>(null)
  const [res, setRes] = useState<Result | null>(null)
  const [note, setNote] = useState('')
  useEffect(() => {
    let on = true
    const ask = (): void => { void window.api.sync.status().then((x) => { if (on) setS(x) }) }
    ask()
    const t = setInterval(ask, 2000), off = window.api.sync.onProgress((p) => setJob((j) => (j ? p : j)))
    return () => { on = false; clearInterval(t); off() }
  }, [])
  const manual = micDelayOf(st), auto = st.autoSync !== false
  const setManual = (ms: number): void => update({ micDelayMs: Math.max(MIN_MIC_DELAY_MS, Math.min(MAX_MIC_DELAY_MS, Math.round(ms / 10) * 10)) })
  const check = async (last: boolean): Promise<void> => {
    setNote(''); setRes(null); setJob({ file: '', done: 0, faceSec: 0 })
    try { setRes(await window.api.sync.check(last)) } catch (e) { setNote(message(e)) } finally { setJob(null) }
  }
  const fix = async (): Promise<void> => { try { setNote(`Saved beside the original as “${await window.api.sync.fix()}”. The original is unchanged.`) } catch (e) { setNote(message(e)) } }
  const inSync = !!res && res.found && Math.abs(res.ms) <= IN_SYNC_MS
  return (
    <fieldset className="flex flex-col gap-2 rounded-sm border border-line p-3" data-lip-sync>
      <legend className="px-1 text-xs text-muted">Lip sync (stream, OBS and vMix feed, recordings)</legend>
      <label className="flex items-center gap-2 text-xs text-ink" title="LeurCast measures how late the camera's picture arrives and places the picture that much earlier, so it meets the voice. It keeps measuring and follows changes slowly, without a jump. The time inside the camera itself is estimated.">
        <input type="checkbox" checked={auto} onChange={(e) => update({ autoSync: e.target.checked })} /> Correct the camera’s delay automatically
      </label>
      <Row k="Status" name="state">{!s?.running ? 'Measured while a stream, the feed for OBS and vMix, or a recording runs' : s.camera ? (auto ? (Math.abs(s.appliedMs - Math.min(500, s.camera.ms)) <= 20 ? 'Camera corrected' : 'Correcting the camera…') : 'Camera measured, not corrected') : 'No camera shown'}</Row>
      {s?.running && <>
        <Row k="Camera’s delay" name="camera">{s.camera ? `${s.camera.ms} ms (${Math.round(s.camera.fps)} pictures a second)` : '—'}</Row>
        <Row k="Correction in use" name="applied">{`${s.appliedMs} ms`}</Row>
        <Row k="Microphone’s start" name="mic">{s.mic ? `${s.mic.leadMs} ms, corrected${s.mic.how === 'block' ? ' (estimated)' : ''}` : 'No microphone'}</Row>
        <Row k="Playing video" name="video">{s.video ? `Picture ${Math.abs(s.video.ms)} ms ${s.video.ms >= 0 ? 'ahead of' : 'behind'} its sound at the last check` : 'Checked while a video with sound plays'}</Row>
      </>}
      <div className={`flex flex-wrap items-center gap-2 ${!st.audioDevice ? 'opacity-50' : ''}`} data-mic-delay
        title="By hand, on top of the automatic correction: to the right the microphone is heard later, to the left earlier. Voice before the lips: move right. Lips before the voice: move left. Changing it while live restarts the encoder (about a second).">
        <span className="w-49 shrink-0 text-xs text-ink">Microphone, by hand</span>
        <input type="range" className="min-w-0 flex-1" min={MIN_MIC_DELAY_MS} max={MAX_MIC_DELAY_MS} step={10} value={manual} disabled={!st.audioDevice} aria-label="Microphone delay in milliseconds"
          onChange={(e) => setManual(Number(e.target.value))} onDoubleClick={() => setManual(0)} />
        <span className="w-14 shrink-0 text-right text-xs tabular-nums text-muted" data-mic-delay-value>{manual > 0 ? '+' : ''}{manual} ms</span>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-line pt-2">
        <button type="button" className={btn} disabled={!!job} onClick={() => void check(true)}><AudioLines size={13} /> Check the last recording</button>
        <button type="button" className={btn} disabled={!!job} onClick={() => void check(false)}><FileVideo size={13} /> Check a video file…</button>
        {job && <><span className="text-xs text-muted" role="status" data-sync="progress">{job.file ? `${Math.round(job.done * 100)}% · ${job.faceSec} s of a speaking face seen` : 'Starting…'}</span><button type="button" className={btn} onClick={() => void window.api.sync.cancel()}>Stop</button></>}
      </div>
      {!job && !res && <p className="text-xs text-muted">Compares the lips with the voice in a video of someone speaking. It needs at least 40 seconds with the speaker’s face visible, better 90.</p>}
      {res && <div className="flex flex-col gap-2 rounded-sm bg-raised p-2 text-xs" data-sync="result">
        <b className="truncate text-ink" title={res.file}>{res.name}</b>
        {res.found
          ? <span className={inSync ? 'text-ok' : 'text-warn'}>{inSync ? `In sync (${Math.abs(res.ms)} ms apart, too little to notice).` : `The picture is ${Math.abs(res.ms)} ms ${res.ms > 0 ? 'ahead of' : 'behind'} the sound.`} {res.sure ? `Sure, from ${res.faceSec} s of a speaking face; exact to about 30 ms.` : `Likely, from only ${res.faceSec} s of a speaking face. Look at the copy before you use it.`}</span>
          : <span className="text-muted">{res.why === 'no-face' ? 'No face could be followed in this video.' : res.why === 'too-little' ? `Only ${res.faceSec} s with a speaking face: too little to tell (40 s are needed).` : `No clear answer from ${res.faceSec} s of a face. This happens with music, a voice that is not the person shown, or several people speaking.`}</span>}
        {res.found && !inSync && <div className="flex flex-wrap gap-2">
          <button type="button" className={btn} onClick={() => void fix()}>Save a corrected copy</button>
          {!!st.audioDevice && <button type="button" className={btn} title="Only for a recording LeurCast made with this camera and microphone and the present settings." onClick={() => { setManual(manual - res.ms); setNote(`The microphone is now moved by ${Math.max(MIN_MIC_DELAY_MS, Math.min(MAX_MIC_DELAY_MS, manual - res.ms))} ms for the next streams and recordings.`) }}>Use for the microphone from now on</button>}
        </div>}
      </div>}
      {note && <p className="text-xs text-ink" role="status" data-sync="note">{note}</p>}
    </fieldset>
  )
}
