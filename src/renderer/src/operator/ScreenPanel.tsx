import { useEffect, useState } from 'react'
import { Grid3x3, Maximize2, Minimize2, Monitor, MonitorSmartphone, Pencil, Power, RefreshCw, ScanEye, Settings2, Tv } from 'lucide-react'
import { cleanScreenName, DEFAULT_SCREEN_NAMES, isScreenName, MAX_SCREEN_NAME, SCREEN_ROLES, screenName, type ScreenRole } from '@shared/screenNames'
import { openSettingsAt } from './SettingsDialog'
import { useOperator } from './store'
import { toast } from './Toasts'

const field = 'min-w-0 rounded-lg border border-line bg-base px-2.5 py-1.5 text-sm text-ink'
const btn = 'inline-flex items-center gap-1.5 rounded-lg border border-line bg-raised px-3 py-1.5 text-sm text-ink hover:border-muted disabled:opacity-50'
const ICONS: Record<ScreenRole, typeof Monitor> = { audience: Monitor, stage: Tv, output2: MonitorSmartphone }

/** Round 58: the screen's own name, edited in place. Empty means the role ("Audience Display"). */
export function ScreenNameField({ role, className = '' }: { role: ScreenRole; className?: string }) {
  const names = useOperator((s) => s.settings.screenNames) ?? DEFAULT_SCREEN_NAMES
  const save = useOperator((s) => s.saveSetting)
  const [draft, setDraft] = useState(names[role])
  const [editing, setEditing] = useState(false)
  useEffect(() => { if (!editing) setDraft(names[role]) }, [names, role, editing])
  const commit = (): void => {
    setEditing(false)
    const v = cleanScreenName(draft).trim()
    if (v === names[role] || !isScreenName(v)) { setDraft(names[role]); return }
    void save('screenNames', { ...names, [role]: v })
  }
  const shown = screenName(names, role)
  return editing ? (
    <input autoFocus className={`${field} w-56 text-[16px] font-semibold ${className}`} value={draft} maxLength={MAX_SCREEN_NAME} placeholder={SCREEN_ROLES[role].role}
      aria-label={`Name of the ${SCREEN_ROLES[role].role}`} onChange={(e) => setDraft(cleanScreenName(e.target.value))} onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') { setDraft(names[role]); setEditing(false) } }} data-screen-name-input={role} />
  ) : (
    <button type="button" className={`group inline-flex min-w-0 items-center gap-1.5 rounded-md text-left text-[16px] font-semibold text-ink hover:text-preview ${className}`} onClick={() => setEditing(true)}
      title="Rename this screen (for example “Main projector” or “Lobby TV”)" data-screen-name={role}>
      <span className="truncate">{shown}</span><Pencil size={13} className="shrink-0 text-muted opacity-60 group-hover:opacity-100" aria-hidden />
    </button>
  )
}

/**
 * Opens, closes, names and places one of the three screens. Round 58: one header for the Audience Display, the Stage Display and the
 * Second Screen: the screen's own name (click to rename), what it is, where it shows, and Identify, which flashes the name on it.
 */
export function ScreenPanel({ kind, variant = 'full' }: { kind: ScreenRole; variant?: 'full' | 'compact' | 'placement' }) {
  const { settings, saveSetting, displays, refreshDisplays, audience, stage, output2, toggleAudience, toggleStage, toggleOutput2, setAudienceFullscreen, setStageFullscreen, setOutput2Fullscreen, live, cmd } = useOperator()
  const st = kind === 'audience' ? audience : kind === 'stage' ? stage : output2
  const toggle = kind === 'audience' ? toggleAudience : kind === 'stage' ? toggleStage : toggleOutput2
  const setFull = kind === 'audience' ? setAudienceFullscreen : kind === 'stage' ? setStageFullscreen : setOutput2Fullscreen
  const displayId = kind === 'audience' ? settings.audienceDisplayId : kind === 'stage' ? settings.stageDisplayId : settings.output2.displayId
  const setDisplay = (v: number | null): void => {
    if (kind === 'output2') void saveSetting('output2', { ...settings.output2, displayId: v })
    else void saveSetting(kind === 'audience' ? 'audienceDisplayId' : 'stageDisplayId', v)
  }
  const role = SCREEN_ROLES[kind]
  const Icon = ICONS[kind]
  const name = screenName(settings.screenNames, kind)
  const identify = async (): Promise<void> => {
    const shown = await window.api.screens.identify(kind).catch(() => [] as string[])
    toast(shown.length ? `“${name}” is showing its name for 5 seconds` : `Open the ${role.role} first, then Identify shows its name on it`, shown.length ? 'ok' : 'info')
  }
  const status = st.open ? (st.mode === 'fullscreen' ? `Full screen on ${st.displayLabel ?? 'a display'}` : 'Open in a window') : 'Closed'
  return (
    <section aria-label={variant === 'placement' ? `Where ${name} shows` : name} className="flex flex-col gap-3 rounded-xl border border-line bg-panel p-4" data-screen-panel={kind}>
      {variant === 'placement' && <h3 className="text-[11px] font-semibold uppercase tracking-wide text-muted">Where it shows</h3>}
      {variant !== 'placement' && <div className="flex flex-wrap items-center gap-3">
        <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${st.open ? (st.warning ? 'bg-warn/15 text-warn' : 'bg-ok/15 text-ok') : 'bg-raised text-muted'}`}><Icon size={20} aria-hidden /></span>
        <div className="flex min-w-0 flex-1 flex-col">
          <ScreenNameField role={kind} />
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
            <span className="rounded-full border border-line px-2 py-px font-medium uppercase tracking-wide text-[10px]">{role.role}</span>
            <span role="status" className="inline-flex items-center gap-1"><span className={`h-1.5 w-1.5 rounded-full ${st.open ? (st.warning ? 'bg-warn' : 'bg-ok') : 'bg-muted/50'}`} />{status}</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button aria-pressed={st.open} onClick={() => void toggle()} className={`${btn} ${st.open ? 'border-ok text-ok' : ''}`}><Power size={14} aria-hidden />{st.open ? 'Close' : 'Open'}</button>
          <button className={btn} onClick={() => void identify()} title="Shows this screen’s name on it for 5 seconds" data-identify={kind}><ScanEye size={14} aria-hidden /> Identify</button>
        </div>
      </div>}
      {variant !== 'compact' && (
        <div className={`flex flex-wrap items-end gap-2 ${variant === 'full' ? 'border-t border-line pt-3' : ''}`}>
          <label className="flex min-w-0 flex-[1_1_200px] flex-col gap-1 text-xs text-muted">Show it on
            <select className={`${field} w-full min-w-0`} value={displayId ?? ''} onChange={(e) => setDisplay(e.target.value === '' ? null : Number(e.target.value))}>
              <option value="">Automatic</option>
              {displays.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
            </select>
          </label>
          <button className={btn} onClick={() => void refreshDisplays()} title="Look for displays again"><RefreshCw size={14} aria-hidden /> Refresh</button>
          {st.open && displays.length > 1 && <button className={btn} onClick={() => void setFull(st.mode !== 'fullscreen')}>{st.mode === 'fullscreen' ? <><Minimize2 size={14} aria-hidden /> Move to a window</> : <><Maximize2 size={14} aria-hidden /> Go full screen</>}</button>}
          {kind === 'audience' && (
            <button aria-pressed={live.testPattern} className={`${btn} ${live.testPattern ? 'border-warn text-warn' : ''}`} onClick={() => cmd({ type: 'testPattern' })}><Grid3x3 size={14} aria-hidden />{live.testPattern ? 'Hide test pattern' : 'Test pattern'}</button>
          )}
          <button className={btn} onClick={() => openSettingsAt('displays')}><Settings2 size={14} aria-hidden /> Display settings…</button>
        </div>
      )}
      {st.warning && <p role="alert" className="text-xs text-warn">{st.warning}</p>}
    </section>
  )
}

/** Round 58: Settings › Displays: the three names in one place, and Identify for every open screen at once. */
export function ScreenNamesEditor() {
  const names = useOperator((s) => s.settings.screenNames) ?? DEFAULT_SCREEN_NAMES
  const save = useOperator((s) => s.saveSetting)
  const [draft, setDraft] = useState(names)
  useEffect(() => setDraft(names), [names])
  const commit = (role: ScreenRole): void => {
    const v = cleanScreenName(draft[role]).trim()
    if (v !== names[role] && isScreenName(v)) void save('screenNames', { ...names, [role]: v })
  }
  return (
    <div className="flex flex-col gap-2" data-screen-names>
      {(Object.keys(SCREEN_ROLES) as ScreenRole[]).map((r) => {
        const Icon = ICONS[r]
        return (
          <label key={r} className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2 gap-y-0.5 sm:grid-cols-[auto_9rem_minmax(0,1fr)]">
            <Icon size={16} className="text-muted" aria-hidden />
            <span className="text-sm font-medium text-ink">{SCREEN_ROLES[r].role}</span>
            <input className={`${field} col-span-2 sm:col-span-1`} value={draft[r]} maxLength={MAX_SCREEN_NAME} placeholder={`e.g. ${r === 'audience' ? 'Main projector' : r === 'stage' ? 'Band monitor' : 'Lobby TV'}`}
              aria-label={`Name of the ${SCREEN_ROLES[r].role}`} onChange={(e) => setDraft({ ...draft, [r]: cleanScreenName(e.target.value) })} onBlur={() => commit(r)} onKeyDown={(e) => { if (e.key === 'Enter') commit(r) }} />
          </label>
        )
      })}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={btn} onClick={async () => { const shown = await window.api.screens.identify('all').catch(() => [] as string[]); toast(shown.length ? 'Each open screen shows its name for 5 seconds' : 'No screen is open yet', shown.length ? 'ok' : 'info') }}><ScanEye size={14} aria-hidden /> Identify open screens</button>
        <span className="text-xs text-muted">Names show in the editors, on the top bar and on the screen itself for a few seconds when it opens.</span>
      </div>
    </div>
  )
}

/** Round 58: the line under an editor's title: the screen's own name (click to rename), what it is, and whether it is open. */
export function ScreenEditorSubtitle({ kind }: { kind: ScreenRole }) {
  const st = useOperator((s) => (kind === 'audience' ? s.audience : kind === 'stage' ? s.stage : s.output2))
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5" data-editor-screen={kind}>
      <ScreenNameField role={kind} className="!text-sm" />
      <span className="rounded-full border border-line px-2 py-px text-[10px] font-medium uppercase tracking-wide">{SCREEN_ROLES[kind].role}</span>
      <span className="inline-flex items-center gap-1"><span className={`h-1.5 w-1.5 rounded-full ${st.open ? (st.warning ? 'bg-warn' : 'bg-ok') : 'bg-muted/50'}`} />{st.open ? (st.mode === 'fullscreen' ? `On ${st.displayLabel ?? 'a display'}` : 'In a window') : 'Closed'}</span>
      <span className="hidden text-muted/80 md:inline">Changes are saved as you make them</span>
    </span>
  )
}

/** Round 58: Open/Close and Identify at the right of an editor's header. */
export function ScreenEditorActions({ kind }: { kind: ScreenRole }) {
  const { audience, stage, output2, toggleAudience, toggleStage, toggleOutput2, settings } = useOperator()
  const st = kind === 'audience' ? audience : kind === 'stage' ? stage : output2
  const toggle = kind === 'audience' ? toggleAudience : kind === 'stage' ? toggleStage : toggleOutput2
  const name = screenName(settings.screenNames, kind)
  return (
    <>
      <button className={`${btn} hidden sm:inline-flex`} onClick={async () => { const shown = await window.api.screens.identify(kind).catch(() => [] as string[]); toast(shown.length ? `“${name}” is showing its name for 5 seconds` : `Open the ${SCREEN_ROLES[kind].role} first`, shown.length ? 'ok' : 'info') }} title="Shows this screen’s name on it for 5 seconds" data-identify={kind}><ScanEye size={14} aria-hidden /> Identify</button>
      <button aria-pressed={st.open} className={`${btn} ${st.open ? 'border-ok text-ok' : ''}`} onClick={() => void toggle()} title={st.open ? `Close ${name}` : `Open ${name}`}><Power size={14} aria-hidden /><span className="hidden sm:inline">{st.open ? 'Close screen' : 'Open screen'}</span></button>
    </>
  )
}
