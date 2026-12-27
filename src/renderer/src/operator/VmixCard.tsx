import { useEffect, useState } from 'react'
import { CheckCircle2, Circle, CircleDot, Link2, Plus, RefreshCw, XCircle } from 'lucide-react'
import { DEFAULT_VMIX, isVmixHost, isVmixInputName, VMIX_ACTIONS, type VmixAction, type VmixSettings, type VmixState } from '@shared/vmix'
import { btn, field } from './controlUi'
import { useOperator } from './store'
import { toast } from './Toasts'

/** The vMix link as the operator window sees it, kept fresh by the main process. */
export function useVmixState(): VmixState | null {
  const [st, setSt] = useState<VmixState | null>(null)
  useEffect(() => {
    let alive = true
    void window.api.vmix?.state().then((s) => { if (alive) setSt(s) }).catch(() => undefined)
    const off = window.api.vmix?.onState((s) => setSt(s))
    return () => { alive = false; off?.() }
  }, [])
  return st
}

const say = (e: unknown): string => ((e as Error).message ?? '').replace(/^Error invoking remote method '[^']+': (Error: )?/, '') || 'Something went wrong.'

/**
 * Round 58: vMix next to OBS. OBS takes LeurCast as a Browser source only; vMix can also be driven: LeurCast adds itself as a
 * Web Browser input, puts it on an overlay channel or on air, cuts and fades, and starts vMix's stream and recording. The same
 * buttons are on the phone remote and in the Control API.
 */
export function VmixCard({ outputOn, turnOnOutput }: { outputOn: boolean; turnOnOutput: () => void }) {
  const saved = useOperator((s) => s.settings.vmix) ?? DEFAULT_VMIX
  const save = useOperator((s) => s.saveSetting)
  const allowStream = useOperator((s) => s.settings.network.allowStream)
  const st = useVmixState()
  const [draft, setDraft] = useState<VmixSettings>(saved)
  const [pw, setPw] = useState('')
  const [pwInfo, setPwInfo] = useState<{ hasPassword: boolean; canBeStored: boolean } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [test, setTest] = useState<{ ok: boolean; text: string } | null>(null)
  useEffect(() => setDraft(saved), [saved])
  useEffect(() => { void window.api.vmix?.passwordInfo().then(setPwInfo).catch(() => undefined) }, [])

  const valid = isVmixHost(draft.host) && Number.isInteger(draft.port) && draft.port >= 1 && draft.port <= 65535 && isVmixInputName(draft.inputName) && !/[:\s]/.test(draft.username)
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved)
  const put = (p: Partial<VmixSettings>): void => setDraft((d) => ({ ...d, ...p }))
  const commit = async (p: Partial<VmixSettings> = {}): Promise<void> => {
    const next = { ...draft, ...p }
    if (!isVmixHost(next.host) || !isVmixInputName(next.inputName)) return
    await save('vmix', next)
  }

  const act = async (id: string, f: () => Promise<unknown>): Promise<void> => {
    setBusy(id)
    try { await f() } catch (e) { toast(say(e), 'warn') } finally { setBusy(null) }
  }
  const run = (a: VmixAction): Promise<void> => act(a, () => window.api.vmix.run(a))
  const runTest = (): Promise<void> => act('test', async () => {
    setTest(null)
    try {
      const r = await window.api.vmix.check(draft, pw || undefined)
      setTest({ ok: true, text: `Connected to vMix ${r.version}${r.edition ? ` ${r.edition}` : ''} · ${r.inputs} input${r.inputs === 1 ? '' : 's'}` })
    } catch (e) { setTest({ ok: false, text: say(e) }) }
  })
  const savePassword = (): Promise<void> => act('pw', async () => { setPwInfo(await window.api.vmix.setPassword(pw || null)); setPw(''); toast(pw ? 'vMix password saved' : 'vMix password removed', 'ok') })

  const on = saved.enabled
  const connected = !!st?.connected
  const groups: { title: string; ids: VmixAction[] }[] = [
    { title: 'LeurCast in vMix', ids: ['overlayToggle', 'cueDeckToPreview', 'cueDeckToProgram'] },
    { title: 'Transitions', ids: ['cut', 'fade', 'fadeToBlack'] },
    { title: 'vMix stream and recording', ids: [st?.streaming ? 'stopStreaming' : 'startStreaming', st?.recording ? 'stopRecording' : 'startRecording'] }
  ]
  const lit = (a: VmixAction): boolean => (a === 'overlayToggle' && !!st?.overlayOn) || (a === 'cueDeckToProgram' && !!st?.onProgram) || (a === 'cueDeckToPreview' && !!st?.onPreview) || (a === 'fadeToBlack' && !!st?.fadeToBlack) || (a === 'stopStreaming') || (a === 'stopRecording')

  return (
    <section className="flex flex-col gap-3 rounded-sm border border-line p-3" data-vmix-card>
      <label className="flex items-start gap-2">
        <input type="checkbox" className="mt-1" checked={on} onChange={(e) => void commit({ enabled: e.target.checked })} data-vmix-enable />
        <span><span className="font-semibold text-ink">vMix control</span><br />
          <span className="text-xs text-muted">Links LeurCast to vMix over vMix’s Web API: add LeurCast as an input in one click, put the words over the camera, cut, fade and start vMix’s stream, from here, the phone remote, macros and the Control API.</span></span>
      </label>

      {on && (
        <div className="flex flex-wrap items-center gap-2 rounded-sm bg-base px-2 py-1.5 text-xs" role="status" data-vmix-status>
          {connected ? <CheckCircle2 size={14} className="text-ok" aria-hidden /> : st?.error ? <XCircle size={14} className="text-warn" aria-hidden /> : <RefreshCw size={14} className="animate-spin text-muted" aria-hidden />}
          <span className="text-ink">{connected ? `Connected to vMix ${st!.version}${st!.edition ? ` ${st!.edition}` : ''}` : st?.error ? 'Not connected' : 'Connecting…'}</span>
          {connected && <>
            <span className="text-muted">· Program: <b className="text-ink">{st!.program || '—'}</b></span>
            <span className="text-muted">· Preview: <b className="text-ink">{st!.previewTitle || '—'}</b></span>
            {st!.streaming && <span className="rounded-sm bg-live px-1.5 text-[10px] font-semibold uppercase text-white">Streaming</span>}
            {st!.recording && <span className="rounded-sm bg-live px-1.5 text-[10px] font-semibold uppercase text-white">Recording</span>}
            {st!.fadeToBlack && <span className="rounded-sm bg-raised px-1.5 text-[10px] font-semibold uppercase text-ink">Faded to black</span>}
          </>}
          {!connected && st?.error && <span className="w-full text-warn">{st.error}</span>}
        </div>
      )}

      <fieldset className="grid grid-cols-1 gap-2 text-xs text-muted sm:grid-cols-2" disabled={busy !== null && busy !== 'test'}>
        <label className="flex flex-col gap-1">vMix computer
          <input className={field} value={draft.host} placeholder="127.0.0.1" aria-invalid={!isVmixHost(draft.host)} onChange={(e) => put({ host: e.target.value.trim() })} onBlur={() => void commit()} data-vmix-host />
          <span>127.0.0.1 when vMix runs on this computer, else its IP address.</span>
        </label>
        <label className="flex flex-col gap-1">Web Controller port
          <input className={field} inputMode="numeric" value={String(draft.port)} onChange={(e) => put({ port: Number(e.target.value.replace(/\D/g, '')) || 0 })} onBlur={() => void commit()} data-vmix-port />
          <span>vMix › Settings › Web Controller (8088 unless changed).</span>
        </label>
        <label className="flex flex-col gap-1">User name (only if vMix asks)
          <input className={field} value={draft.username} autoComplete="off" onChange={(e) => put({ username: e.target.value.trim() })} onBlur={() => void commit()} />
        </label>
        <div className="flex flex-col gap-1">Password
          <div className="flex gap-1">
            <input className={`${field} min-w-0 flex-1`} type="password" value={pw} autoComplete="new-password" placeholder={pwInfo?.hasPassword ? 'Saved (type to replace)' : 'None'} onChange={(e) => setPw(e.target.value)} aria-label="vMix password" />
            <button type="button" className={btn} onClick={() => void savePassword()} disabled={!pw && !pwInfo?.hasPassword}>{pw ? 'Save' : 'Remove'}</button>
          </div>
          <span>{pwInfo && !pwInfo.canBeStored ? 'Kept until LeurCast closes (this computer has no protected key store).' : 'Kept encrypted on this computer.'}</span>
        </div>
        <label className="flex flex-col gap-1">LeurCast’s input name in vMix
          <input className={field} value={draft.inputName} aria-invalid={!isVmixInputName(draft.inputName)} onChange={(e) => put({ inputName: e.target.value })} onBlur={() => void commit()} />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1">Overlay channel
            <select className={field} value={draft.overlay} onChange={(e) => { const o = Number(e.target.value) as VmixSettings['overlay']; put({ overlay: o }); void commit({ overlay: o }) }}>
              {[1, 2, 3, 4].map((n) => <option key={n} value={n}>Overlay {n}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1">Fade length
            <select className={field} value={draft.transitionMs} onChange={(e) => { const t = Number(e.target.value); put({ transitionMs: t }); void commit({ transitionMs: t }) }}>
              {[250, 500, 1000, 2000, 3000].map((n) => <option key={n} value={n}>{n / 1000} s</option>)}
            </select>
          </label>
        </div>
      </fieldset>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={btn} disabled={!valid || busy !== null} onClick={() => void runTest()} data-vmix-test><Link2 size={13} aria-hidden /> Test connection</button>
        {dirty && <button type="button" className={btn} disabled={!valid} onClick={() => void commit()}>Save changes</button>}
        {on && <button type="button" className={btn} disabled={!connected || busy !== null || !!st?.input} onClick={() => { if (!outputOn) { turnOnOutput(); toast('Turned on the web pages for OBS and vMix. Try again in a moment.', 'info'); return } void act('add', () => window.api.vmix.addInput()) }} title={st?.input ? `LeurCast is input ${st.input.number} in vMix` : 'Adds LeurCast’s output page to vMix as a Web Browser input'} data-vmix-add>
          <Plus size={13} aria-hidden /> {st?.input ? `LeurCast is input ${st.input.number}` : 'Add LeurCast to vMix'}</button>}
        {test && <span className={`text-xs ${test.ok ? 'text-ok' : 'text-warn'}`} role="status" data-vmix-test-result>{test.text}</span>}
      </div>

      {on && (
        <div className="flex flex-col gap-2" data-vmix-actions>
          {groups.map((g) => (
            <div key={g.title} className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">{g.title}</span>
              <div className="flex flex-wrap gap-1.5">
                {g.ids.map((id) => {
                  const a = VMIX_ACTIONS.find((x) => x.id === id)!
                  const needs = a.needsInput && !st?.input
                  return (
                    <button key={id} type="button" className={`${btn} ${lit(id) ? 'border-preview text-preview' : ''}`} aria-pressed={lit(id)} disabled={!connected || busy !== null || needs} title={needs ? 'Add LeurCast to vMix first' : a.hint} onClick={() => void run(id)} data-vmix-action={id}>
                      {lit(id) ? <CircleDot size={13} aria-hidden /> : <Circle size={13} aria-hidden />} {a.label}
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
          <p className="text-xs text-muted">Phones with the Camera permission get these buttons too; vMix’s stream and recording also need {allowStream ? '' : 'the '}“Let the phone remote … start and stop the live stream” switch{allowStream ? ' (on)' : ' above'}. Control API: <code className="text-ink">do/vmix/overlay-toggle</code>, <code className="text-ink">do/vmix/cut</code>, <code className="text-ink">do/vmix/fade-to-black</code>…</p>
        </div>
      )}
    </section>
  )
}
