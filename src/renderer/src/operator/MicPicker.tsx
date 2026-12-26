import { useEffect, useState } from 'react'
import { create } from 'zustand'
import { Mic, MicOff, RefreshCw } from 'lucide-react'
import { micView, sameInputs, type AudioInput } from '@shared/micInput'
import { recordsProgram } from '@shared/record'
import { micSilentText } from '@shared/micWatch'
import { useOperator } from './store'
import { useControl } from './controlStore'
import { btn, field } from './controlUi'

/**
 * Round 163: the microphone / sound input picker, on the main screen (the Mic button beside Black screen), in Settings › Audio and
 * in the streaming settings. All three change the one setting the encoder uses (stream.audioDevice; see shared/micInput.ts), so
 * what is chosen in one place shows in the others and on the technician desk.
 *
 * The list is ffmpeg's own (what the encoder can open), asked from the main process. It is listed again when Windows / Chromium
 * says a device was plugged in or out (devicechange), when the picker opens, and with the refresh button. Nothing here opens a
 * microphone, so the picker costs nothing while no stream or recording runs.
 */
interface MicStore { silent: { device: string; sec: number; before?: true } | null; inputs: AudioInput[]; listed: boolean; loading: boolean; refresh: (fresh: boolean) => Promise<void> }
export const useMicInputs = create<MicStore>((set, get) => ({
  silent: null, inputs: [], listed: false, loading: false,
  refresh: async (fresh) => {
    if (get().loading) return
    set({ loading: true })
    try {
      const inputs = await window.api.stream.audioInputs(fresh)
      set((s) => ({ listed: true, inputs: sameInputs(s.inputs, inputs) ? s.inputs : inputs }))
    } catch { set({ listed: true }) } finally { set({ loading: false }) }
  }
}))

let watching = false
/** Lists the inputs again (once, a moment later) whenever a sound device is plugged in or out; tells the operator when an input chosen while live could not be opened. */
function watchDevices(): void {
  if (watching) return
  watching = true
  window.api.stream.onMicRejected?.(({ device, back }) => {
    const label = (id: string): string => useMicInputs.getState().inputs.find((i) => i.id === id)?.label ?? id
    useOperator.getState().setNotice(`The microphone “${label(device)}” could not be opened, so ${back ? `“${label(back)}” is used again` : 'no microphone is used'}. The stream and recording did not stop.`)
    void useMicInputs.getState().refresh(true)
  })
  // Round 164: the microphone stopped during the stream or recording (unplugged), and when it came back.
  window.api.stream.onMicLost?.(({ device, using, back }) => {
    const label = (id: string): string => useMicInputs.getState().inputs.find((i) => i.id === id)?.label ?? id
    useOperator.getState().setNotice(back
      ? `The microphone “${label(device)}” is back and is used again.`
      : `The microphone “${label(device)}” stopped (unplugged?), so ${using ? `the backup “${label(using)}”` : 'no microphone'} is used for now. The stream and recording did not stop.`)
    void useMicInputs.getState().refresh(true)
  })
  // Round 171: nothing is heard from the microphone. The message goes away; the mark on the Mic button stays until it is heard.
  window.api.stream.onMicSilent?.(({ device, silent, sec, heard, before }) => {
    const label = useMicInputs.getState().inputs.find((i) => i.id === device)?.label ?? device
    useMicInputs.setState({ silent: silent ? { device, sec, before } : null })
    if (silent) useOperator.getState().setNotice(micSilentText(label, sec, before))
    else if (heard) useOperator.getState().showInfo(`The microphone “${label}” is heard again.`)
  })
  if (!navigator.mediaDevices?.addEventListener) return
  let t: ReturnType<typeof setTimeout> | null = null
  navigator.mediaDevices.addEventListener('devicechange', () => {
    if (t) clearTimeout(t)
    t = setTimeout(() => { t = null; void useMicInputs.getState().refresh(true) }, 1500) // drivers take a moment to settle
  })
}

/** The chosen input and what it is doing, for the Mic button and its tooltip. */
export function useMic() {
  const st = useOperator((s) => s.settings.stream)
  const rec = useOperator((s) => s.settings.recording)
  const stream = useControl((s) => s.stream)
  const record = useControl((s) => s.record)
  const { inputs, listed, silent } = useMicInputs()
  useEffect(() => { watchDevices(); if (!useMicInputs.getState().listed) void useMicInputs.getState().refresh(false) }, [])
  const view = micView({ device: st.audioDevice, inputs, listed, streamState: stream.state, recordState: record.state, recordOwnEncoder: !recordsProgram(rec) })
  return { device: st.audioDevice, view, level: stream.level ?? null, silent }
}

export function MicPicker({ heading = true }: { heading?: boolean }) {
  const st = useOperator((s) => s.settings.stream)
  const save = useOperator((s) => s.saveSetting)
  const { inputs, listed, loading, refresh } = useMicInputs()
  const { device, view, level, silent } = useMic()
  const [typed, setTyped] = useState(device)
  useEffect(() => setTyped(device), [device])
  useEffect(() => { void refresh(true) }, [refresh]) // opening the picker looks again
  const choose = (id: string): void => { if (id !== device) void save('stream', { ...st, audioDevice: id }) }
  const pct = level === null ? 0 : Math.max(0, Math.min(100, ((level + 60) / 60) * 100))
  const noList = listed && inputs.length === 0
  return (
    <div className="flex flex-col gap-2 text-sm" data-mic-picker>
      {heading && (
        <div className="flex items-center gap-2">
          {device ? <Mic size={16} className="text-ok" aria-hidden /> : <MicOff size={16} className="text-muted" aria-hidden />}
          <span className="min-w-0 flex-1 truncate font-medium text-ink" data-mic-current title={device || undefined}>{device ? view.label : 'No microphone chosen'}</span>
          <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] ${view.use !== 'none' ? 'bg-live/15 text-live' : 'bg-raised text-muted'}`} data-mic-use={view.use}>
            {view.use === 'stream' ? 'In use: stream' : view.use === 'recording' ? 'In use: recording' : 'Not in use'}
          </span>
        </div>
      )}
      <div className="flex items-center gap-2">
        {noList
          ? <input aria-label="Sound input name" className={`${field} min-w-0 flex-1`} value={typed} placeholder="Type the input's name (this computer gives no list)"
              onChange={(e) => setTyped(e.target.value)} onBlur={() => choose(typed.trim())} onKeyDown={(e) => { if (e.key === 'Enter') choose(typed.trim()) }} />
          : <select aria-label="Microphone or sound input" className={`${field} min-w-0 flex-1`} value={device} onChange={(e) => choose(e.target.value)} data-mic-select>
              <option value="">No microphone (the stream sends silence)</option>
              {device && view.found === false && <option value={device}>{view.label} (not plugged in)</option>}
              {!listed && device && <option value={device}>{view.label}</option>}
              {inputs.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
            </select>}
        <button className={btn} onClick={() => void refresh(true)} disabled={loading} title="Look for microphones and sound inputs again" aria-label="Refresh the list of microphones" data-mic-refresh>
          <RefreshCw size={14} className={loading ? 'motion-safe:animate-spin' : ''} />
        </button>
      </div>
      {view.found === false && <p className="text-xs text-warn" data-mic-missing>“{view.label}” is not plugged in right now. Plug it in (the list updates by itself) or choose another input.</p>}
      {silent && <p className="text-xs text-warn" data-mic-silent>{micSilentText(inputs.find((i) => i.id === silent.device)?.label ?? silent.device, silent.sec, silent.before)}</p>}
      {view.use === 'stream' && device && (
        <div className="flex items-center gap-2 text-xs text-muted" title="The loudest moment of the last half second in the stream's sound">
          <span className="w-16 shrink-0">Stream sound</span>
          <div className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-raised"><div className={`h-full ${level !== null && level > -3 ? 'bg-live' : level !== null && level > -12 ? 'bg-warn' : 'bg-ok'}`} style={{ width: `${pct}%` }} data-mic-level /></div>
        </div>
      )}
      <p className="text-xs text-muted" data-mic-note>{view.note}</p>
      {!noList && listed && <MicExtras device={device} inputs={inputs} inUse={view.use !== 'none'} onUse={choose} />}
    </div>
  )
}

/**
 * Round 164: a backup input the stream and recording use by themselves when the chosen one stops (unplugged, switched off), and
 * "Listen" to hear how loud any input is before choosing it. Listening never touches the stream or a recording.
 */
function MicExtras({ device, inputs, inUse, onUse }: { device: string; inputs: AudioInput[]; inUse: boolean; onUse: (id: string) => void }) {
  const st = useOperator((s) => s.settings.stream)
  const save = useOperator((s) => s.saveSetting)
  const backup = st.backupAudioDevice ?? ''
  // While the stream or a recording runs, the input in use is not opened a second time (some drivers allow only one user).
  const testable = inputs.filter((i) => !(inUse && i.id === device))
  const [test, setTest] = useState('')
  const [run, setRun] = useState<{ device: string; db: number | null; done: boolean; message?: string } | null>(null)
  const label = (id: string): string => inputs.find((i) => i.id === id)?.label ?? id
  useEffect(() => {
    const off = window.api.stream.onInputLevel?.((n) => setRun((r) => (r && r.device === n.device ? { device: n.device, db: n.done ? r.db : n.db, done: !!n.done, message: n.message } : r)))
    return () => { off?.(); void window.api.stream.stopTestInput?.() }
  }, [])
  const listen = async (): Promise<void> => {
    const id = test || testable[0]?.id
    if (!id) return
    setTest(id)
    setRun({ device: id, db: null, done: false })
    const r = await window.api.stream.testInput(id)
    if (!r.ok) setRun({ device: id, db: null, done: true, message: r.message })
  }
  const db = run?.db ?? null
  const pct = db === null || !Number.isFinite(db) ? 0 : Math.max(0, Math.min(100, ((db + 60) / 60) * 100))
  return (
    <details className="rounded-md border border-line px-2 py-1 text-xs" data-mic-extras>
      <summary className="cursor-pointer select-none text-muted">Backup microphone and listening test</summary>
      <div className="mt-2 flex flex-col gap-2">
        <label className="flex items-center gap-2">
          <span className="w-24 shrink-0 text-muted">If it stops</span>
          <select aria-label="Backup microphone" className={`${field} min-w-0 flex-1`} value={backup} data-mic-backup
            onChange={(e) => void save('stream', { ...st, backupAudioDevice: e.target.value || undefined })}>
            <option value="">No backup (the stream goes on without a microphone)</option>
            {backup && !inputs.some((i) => i.id === backup) && <option value={backup}>{backup} (not plugged in)</option>}
            {inputs.filter((i) => i.id !== device).map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
          </select>
        </label>
        <p className="text-muted">When the microphone above stops during a stream or recording (unplugged, switched off), LeurCast switches to the backup by itself, without stopping, and back again when it is plugged in.</p>
        <div className="flex items-center gap-2">
          <span className="w-24 shrink-0 text-muted">Listen to</span>
          <select aria-label="Input to listen to" className={`${field} min-w-0 flex-1`} value={test || testable[0]?.id || ''} onChange={(e) => setTest(e.target.value)} data-mic-test-select>
            {testable.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
          </select>
          <button className={btn} onClick={() => void listen()} disabled={!testable.length || (!!run && !run.done)} data-mic-test>{run && !run.done ? 'Listening…' : 'Listen'}</button>
        </div>
        {run && (
          <div className="flex flex-col gap-1" data-mic-test-result>
            <div className="flex items-center gap-2">
              <span className="w-24 shrink-0 truncate text-muted" title={label(run.device)}>{label(run.device)}</span>
              <div className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-raised"><div className={`h-full ${db !== null && db > -3 ? 'bg-live' : db !== null && db > -12 ? 'bg-warn' : 'bg-ok'}`} style={{ width: `${pct}%` }} data-mic-test-level /></div>
              <span className="w-14 shrink-0 text-right tabular-nums text-muted" data-mic-test-db>{db === null ? '' : Number.isFinite(db) ? `${Math.round(db)} dB` : 'silent'}</span>
            </div>
            {run.message && <p className="text-warn" data-mic-test-message>{run.message}</p>}
            {run.done && !run.message && run.device !== device && <button className={`${btn} self-start`} onClick={() => onUse(run.device)} data-mic-test-use>Use “{label(run.device)}”</button>}
          </div>
        )}
        <p className="text-muted">Listening takes a few seconds and does not change what the stream or recording uses.</p>
      </div>
    </details>
  )
}
