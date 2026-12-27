import { useEffect, useState } from 'react'
import { CheckCircle2, Circle, CircleDot, Clapperboard, Link2, Plus, RefreshCw, XCircle } from 'lucide-react'
import { DEFAULT_OBS, isObsHost, isObsSourceName, OBS_ACTIONS, type ObsAction, type ObsCommand, type ObsSettings, type ObsState } from '@shared/obs'
import { btn, field } from './controlUi'
import { useOperator } from './store'
import { toast } from './Toasts'

/** The OBS link as the operator window sees it, kept fresh by the main process. */
export function useObsState(): ObsState | null {
  const [st, setSt] = useState<ObsState | null>(null)
  useEffect(() => {
    let alive = true
    void window.api.obs?.state().then((s) => { if (alive) setSt(s) }).catch(() => undefined)
    const off = window.api.obs?.onState((s) => setSt(s))
    return () => { alive = false; off?.() }
  }, [])
  return st
}

const say = (e: unknown): string => ((e as Error).message ?? '').replace(/^Error invoking remote method '[^']+': (Error: )?/, '') || 'Something went wrong.'

/**
 * Round 59: OBS control, to match vMix. Over obs-websocket (built into OBS 28 and later) LeurCast switches scenes, uses Studio Mode's
 * preview and transition, turns its own Browser source on or off in the scene on program (or adds it there), and starts OBS's stream
 * and recording. The same buttons are on the phone remote, in macros and in the Control API.
 */
export function ObsCard({ outputOn, turnOnOutput }: { outputOn: boolean; turnOnOutput: () => void }) {
  const saved = useOperator((s) => s.settings.obs) ?? DEFAULT_OBS
  const save = useOperator((s) => s.saveSetting)
  const allowStream = useOperator((s) => s.settings.network.allowStream)
  const st = useObsState()
  const [draft, setDraft] = useState<ObsSettings>(saved)
  const [pw, setPw] = useState('')
  const [pwInfo, setPwInfo] = useState<{ hasPassword: boolean; canBeStored: boolean } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [test, setTest] = useState<{ ok: boolean; text: string } | null>(null)
  useEffect(() => setDraft(saved), [saved])
  useEffect(() => { void window.api.obs?.passwordInfo().then(setPwInfo).catch(() => undefined) }, [])

  const valid = isObsHost(draft.host) && Number.isInteger(draft.port) && draft.port >= 1 && draft.port <= 65535 && isObsSourceName(draft.sourceName)
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved)
  const put = (p: Partial<ObsSettings>): void => setDraft((d) => ({ ...d, ...p }))
  const commit = async (p: Partial<ObsSettings> = {}): Promise<void> => {
    const next = { ...draft, ...p }
    if (!isObsHost(next.host) || !isObsSourceName(next.sourceName) || !(next.port >= 1 && next.port <= 65535)) return
    await save('obs', next)
  }

  const act = async (id: string, f: () => Promise<unknown>): Promise<void> => {
    setBusy(id)
    try { await f() } catch (e) { toast(say(e), 'warn') } finally { setBusy(null) }
  }
  const run = (c: ObsCommand): Promise<void> => act(c.action + (c.scene ?? ''), () => window.api.obs.run(c))
  const runTest = (): Promise<void> => act('test', async () => {
    setTest(null)
    try {
      const r = await window.api.obs.check(draft, pw || undefined)
      setTest({ ok: true, text: `Connected to OBS ${r.version} · ${r.scenes} scene${r.scenes === 1 ? '' : 's'}` })
    } catch (e) { setTest({ ok: false, text: say(e) }) }
  })
  const savePassword = (): Promise<void> => act('pw', async () => { setPwInfo(await window.api.obs.setPassword(pw || null)); setPw(''); toast(pw ? 'OBS password saved' : 'OBS password removed', 'ok') })

  const on = saved.enabled
  const connected = !!st?.connected
  const label = (a: ObsAction): string => OBS_ACTIONS.find((x) => x.id === a)!.label
  const hint = (a: ObsAction): string => OBS_ACTIONS.find((x) => x.id === a)!.hint
  const addSource = (): void => {
    if (!st?.sourceExists && !outputOn) { turnOnOutput(); toast('Turned on the web pages for OBS and vMix. Try again in a moment.', 'info'); return }
    void act('add', () => window.api.obs.addSource())
  }

  return (
    <section className="flex flex-col gap-3 rounded-sm border border-line p-3" data-obs-card>
      <label className="flex items-start gap-2">
        <input type="checkbox" className="mt-1" checked={on} onChange={(e) => void commit({ enabled: e.target.checked })} data-obs-enable />
        <span><span className="font-semibold text-ink">OBS control</span><br />
          <span className="text-xs text-muted">Links LeurCast to OBS over OBS’s WebSocket server (OBS 28 or later): switch scenes, show or hide LeurCast’s source over the camera, transition in Studio Mode and start OBS’s stream and recording, from here, the phone remote, macros and the Control API.</span></span>
      </label>

      {on && (
        <div className="flex flex-wrap items-center gap-2 rounded-sm bg-base px-2 py-1.5 text-xs" role="status" data-obs-status>
          {connected ? <CheckCircle2 size={14} className="text-ok" aria-hidden /> : st?.error ? <XCircle size={14} className="text-warn" aria-hidden /> : <RefreshCw size={14} className="animate-spin text-muted" aria-hidden />}
          <span className="text-ink">{connected ? `Connected to OBS ${st!.version}` : st?.error ? 'Not connected' : 'Connecting…'}</span>
          {connected && <>
            <span className="text-muted">· Program: <b className="text-ink">{st!.program || '—'}</b></span>
            {st!.studioMode && <span className="text-muted">· Preview: <b className="text-ink">{st!.preview || '—'}</b></span>}
            {st!.streaming && <span className="rounded-sm bg-live px-1.5 text-[10px] font-semibold uppercase text-white">Streaming</span>}
            {st!.recording && <span className="rounded-sm bg-live px-1.5 text-[10px] font-semibold uppercase text-white">Recording</span>}
            {st!.studioMode && <span className="rounded-sm bg-raised px-1.5 text-[10px] font-semibold uppercase text-ink">Studio Mode</span>}
          </>}
          {!connected && st?.error && <span className="w-full text-warn">{st.error}</span>}
        </div>
      )}

      <fieldset className="grid grid-cols-1 gap-2 text-xs text-muted sm:grid-cols-2" disabled={busy !== null && busy !== 'test'}>
        <label className="flex flex-col gap-1">OBS computer
          <input className={field} value={draft.host} placeholder="127.0.0.1" aria-invalid={!isObsHost(draft.host)} onChange={(e) => put({ host: e.target.value.trim() })} onBlur={() => void commit()} data-obs-host />
          <span>127.0.0.1 when OBS runs on this computer, else its IP address.</span>
        </label>
        <label className="flex flex-col gap-1">WebSocket port
          <input className={field} inputMode="numeric" value={String(draft.port)} onChange={(e) => put({ port: Number(e.target.value.replace(/\D/g, '')) || 0 })} onBlur={() => void commit()} data-obs-port />
          <span>OBS › Tools › WebSocket Server Settings (4455 unless changed).</span>
        </label>
        <div className="flex flex-col gap-1">Server password
          <div className="flex gap-1">
            <input className={`${field} min-w-0 flex-1`} type="password" value={pw} autoComplete="new-password" placeholder={pwInfo?.hasPassword ? 'Saved (type to replace)' : 'None'} onChange={(e) => setPw(e.target.value)} aria-label="OBS password" data-obs-password />
            <button type="button" className={btn} onClick={() => void savePassword()} disabled={!pw && !pwInfo?.hasPassword} data-obs-password-save>{pw ? 'Save' : 'Remove'}</button>
          </div>
          <span>{pwInfo && !pwInfo.canBeStored ? 'Kept until LeurCast closes (this computer has no protected key store).' : 'In OBS: Show Connect Info. Kept encrypted on this computer.'}</span>
        </div>
        <label className="flex flex-col gap-1">LeurCast’s source name in OBS
          <input className={field} value={draft.sourceName} aria-invalid={!isObsSourceName(draft.sourceName)} onChange={(e) => put({ sourceName: e.target.value })} onBlur={() => void commit()} />
        </label>
      </fieldset>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={btn} disabled={!valid || busy !== null} onClick={() => void runTest()} data-obs-test><Link2 size={13} aria-hidden /> Test connection</button>
        {dirty && <button type="button" className={btn} disabled={!valid} onClick={() => void commit()}>Save changes</button>}
        {on && <button type="button" className={btn} disabled={!connected || busy !== null || !!st?.inScene || !st?.program} onClick={addSource}
          title={st?.inScene ? `LeurCast is in the scene “${st.program}”` : st?.sourceExists ? 'Adds the LeurCast source you already have in OBS to the scene on program' : 'Adds LeurCast’s output page to the scene on program as a Browser source'} data-obs-add>
          <Plus size={13} aria-hidden /> {st?.inScene ? `LeurCast is in “${st.program}”` : 'Add LeurCast to this scene'}</button>}
        {test && <span className={`text-xs ${test.ok ? 'text-ok' : 'text-warn'}`} role="status" data-obs-test-result>{test.text}</span>}
      </div>

      {on && (
        <div className="flex flex-col gap-2" data-obs-actions>
          <div className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">LeurCast in OBS</span>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" className={`${btn} ${st?.sourceOn ? 'border-preview text-preview' : ''}`} aria-pressed={!!st?.sourceOn} disabled={!connected || busy !== null || !st?.inScene} title={st?.inScene ? hint('sourceToggle') : 'Add LeurCast to this scene first'} onClick={() => void run({ action: 'sourceToggle' })} data-obs-action="sourceToggle">
                {st?.sourceOn ? <CircleDot size={13} aria-hidden /> : <Circle size={13} aria-hidden />} {label('sourceToggle')}</button>
              {st?.studioMode && <button type="button" className={btn} disabled={!connected || busy !== null} title={hint('transition')} onClick={() => void run({ action: 'transition' })} data-obs-action="transition"><Circle size={13} aria-hidden /> {label('transition')}</button>}
            </div>
          </div>
          {connected && st!.scenes.length > 0 && (
            <div className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">{st!.studioMode ? 'Scenes (click: preview · double-click: program)' : 'Scenes'}</span>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="OBS scenes">
                {st!.scenes.map((name) => {
                  // Never disabled while an earlier request runs: the second click of a double-click must arrive.
                  const live = st!.program === name, pre = st!.studioMode && st!.preview === name
                  return (
                    <button key={name} type="button" disabled={!connected} aria-pressed={live}
                      className={`${btn} ${live ? 'border-live text-live' : pre ? 'border-ok text-ok' : ''}`}
                      title={st!.studioMode ? `Click: put “${name}” in preview. Double-click: put it on program.` : `Put “${name}” on program`}
                      onClick={() => void run({ action: st!.studioMode ? 'previewScene' : 'programScene', scene: name })}
                      onDoubleClick={() => { if (st!.studioMode) void run({ action: 'programScene', scene: name }) }} data-obs-scene={name}>
                      <Clapperboard size={13} aria-hidden /> {name}{live ? ' · on air' : pre ? ' · preview' : ''}</button>
                  )
                })}
              </div>
            </div>
          )}
          <div className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">OBS stream and recording</span>
            <div className="flex flex-wrap gap-1.5">
              {([st?.streaming ? 'stopStreaming' : 'startStreaming', st?.recording ? 'stopRecording' : 'startRecording'] as ObsAction[]).map((id) => (
                <button key={id} type="button" className={`${btn} ${id.startsWith('stop') ? 'border-preview text-preview' : ''}`} disabled={!connected || busy !== null} title={hint(id)} onClick={() => void run({ action: id })} data-obs-action={id}>
                  {id.startsWith('stop') ? <CircleDot size={13} aria-hidden /> : <Circle size={13} aria-hidden />} {label(id)}</button>
              ))}
            </div>
          </div>
          <p className="text-xs text-muted">Phones with the Camera permission get these buttons too; OBS’s stream and recording also need {allowStream ? '' : 'the '}“Let the phone remote … start and stop the live stream” switch{allowStream ? ' (on)' : ' above'}. Control API: <code className="text-ink">do/obs/source-toggle</code>, <code className="text-ink">do/obs/scene/&lt;name&gt;</code>, <code className="text-ink">do/obs/transition</code>…</p>
        </div>
      )}
    </section>
  )
}
