import { WorkPage } from './WorkPage'
import { useState } from 'react'
import { Hourglass, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { allTimers, countdownTimer, COUNTDOWN_PROP, COUNTDOWN_TIMER, DEFAULT_MESSAGE, DEFAULT_PROP, DEFAULT_TIMER, withScreen } from '@shared/overlays'
import { allLayouts, BUILTIN_LAYOUTS, SAMPLE_FEED, STAGE_KIND_LABELS, AUTO_TIMER_LABEL, PLAN_TIMER, PLAN_TIMER_LABEL } from '@shared/stage'
import type { MessageDef, PropDef, StageElement, StageElementKind, StageLayout, TimerDef } from '@shared/types'
import { Stage as ScaledStage } from '../components/OutputView'
import { OverlayLayer, timerText, useNow } from '../components/OverlayLayer'
import { StageSurface } from '../stage/StageView'
import { useMedia } from './mediaStore'
import { useOverlays } from './overlayStore'
import { useOperator } from './store'
import { usePresentations } from './presentationStore'
import { ScheduleTab } from './Scheduler'
import { ScreenPanel } from './ScreenPanel'
import { useEditedLayout } from './stageNow'
import { StageAutoFields } from './StageEditor'
import { openExtrasEditor, openOutput2Editor } from './openEditors'
import { useShowView, type TimersTab } from './showView'
import { RangeInput } from './RangeInput'
import { confirmAsk } from './confirm'
import { TimerButtons } from './TimerButtons'
import { StreamingWorkspace } from './StreamingWorkspace'

const field = 'rounded-sm border border-line bg-base px-2 py-1.5 text-sm text-ink'
const btn = 'flex items-center justify-center gap-1.5 rounded-sm border border-line bg-raised px-2.5 py-2 text-xs hover:border-muted disabled:opacity-45'
const uid = (p: string) => `${p}-${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`

type Tab = TimersTab
const TABS: { id: Tab; label: string; blurb: string }[] = [
  { id: 'countdown', label: 'Countdown', blurb: 'A full-screen countdown for before the service, and the countdown items in a service.' },
  { id: 'timers', label: 'Timers', blurb: 'Count down or up for a sermon, a song or a break, and show them on the stage display or as props.' },
  { id: 'messages', label: 'Messages', blurb: 'Lines of text shown over the slides on the audience screen, like “Parents of child 12, please come to the nursery”.' },
  { id: 'props', label: 'Props', blurb: 'Things that sit over everything: a logo, a lower third, a clock or a timer.' },
  { id: 'schedule', label: 'Schedule', blurb: 'Actions that happen by themselves at set times: the countdown, the announcement loop, going live, music.' }
]

/** `mark`: what Help's "Show me" points at. */
function EditorCard({ title, blurb, action, onOpen, mark }: { title: string; blurb: string; action: string; onOpen: () => void; mark?: string }) {
  return (
    <div data-help={mark} className="flex items-center gap-4 rounded-xl border border-line bg-panel p-4">
      <div className="min-w-0 flex-1"><h3 className="text-sm font-semibold text-ink">{title}</h3><p className="text-xs text-muted">{blurb}</p></div>
      <button data-open-editor className="shrink-0 rounded-lg bg-preview px-4 py-2 text-sm font-semibold text-onaccent" onClick={onOpen}>{action}</button>
    </div>
  )
}

/** Countdown, Audience display and Stage display each open here as their own workspace (chosen from the module bar). */
export function ShowSetupBody() {
  const view = useShowView((s) => s.view)
  const setDialog = useOperator((s) => s.setDialog)
  const tab = useShowView((s) => s.tab)
  const setTab = useShowView((s) => s.setTab)
  // Round 232: the tabs stay in place; only what is under them scrolls.
  if (view === 'overlays' || view === 'countdown') return (
    <WorkPage label="Timers, messages and props" floating={false} top={tab} head={<>
      <div role="tablist" aria-label="Timers, messages and props" className="flex gap-1 border-b border-line">
        {TABS.map((t) => (
          <button key={t.id} role="tab" data-part={`timers-tab-${t.id}`} aria-selected={tab === t.id} onClick={() => setTab(t.id)}
            className={`px-4 py-2 text-sm ${tab === t.id ? 'border-b-2 border-preview font-semibold text-ink' : 'text-muted hover:text-ink'}`}>{t.label}</button>
        ))}
      </div>
      <p className="text-xs text-muted">{TABS.find((t) => t.id === tab)?.blurb} Show and hide them here or with the Timers button beside Black screen.</p>
    </>}>
      <div className="flex flex-col gap-3">
        {tab === 'countdown' && <EditorCard mark="countdown-screen" title="Countdown screen" blurb="Choose how it counts, what it says, its look and where it shows, then send it live. A countdown can also be a service item (Add › Countdown)." action="Open the countdown editor" onOpen={() => setDialog('editCountdown')} />}
        {tab === 'timers' && <TimersTab />}
        {tab === 'messages' && <MessagesTab />}
        {tab === 'props' && <PropsTab />}
        {tab === 'schedule' && <ScheduleTab />}
      </div>
    </WorkPage>
  )
  return (
    <section aria-label={view === 'audience' ? 'Audience layout' : view === 'streaming' ? 'Streaming layout' : 'Stage layout'} className="flex flex-col gap-3">
      {view === 'audience' && (
        <>
          <ScreenPanel kind="audience" />
          <EditorCard mark="audience-layout-editor" title="Audience layout editor" blurb="Arrange the audience screen: where the lyrics go, where the song credit goes, and where the logo and props sit. Drag on a preview, like the stage editor." action="Edit the audience layout" onOpen={() => setDialog('editAudience')} />
          <EditorCard mark="slide-designer" title="Slide designer" blurb="Design slides from ready designs, shapes, icons, pictures and the live camera, animate every object on a timeline, and send them live or into a service at once." action="Open the slide designer" onOpen={() => setDialog('designSlide')} />
          <EditorCard title="Timers, messages and props" blurb="Messages over the slides, props such as a logo or lower third, and timers." action="Open timers and messages" onOpen={() => { useShowView.getState().setView('overlays'); useShowView.getState().setTab('messages') }} />
          <h3 className="mt-2 text-[11px] font-semibold uppercase tracking-wide text-muted">Second Screen</h3>
          <ScreenPanel kind="output2" variant="compact" />
          <EditorCard title="Second Screen editor" blurb="Another projector or TV: the same picture, slides only, big words for the back of the room, or fill and key for a vision mixer. Pick the look and its display." action="Edit the second screen" onOpen={() => void openOutput2Editor()} />
          <h3 className="mt-2 text-[11px] font-semibold uppercase tracking-wide text-muted">Extra Outputs</h3>
          <EditorCard mark="extra-outputs" title="LED side walls and more screens" blurb="Up to four more outputs, each with its own shape, text position and background. Part of LeurCast Pro." action="Set up extra outputs" onOpen={() => void openExtrasEditor()} />
        </>
      )}
      {view === 'streaming' && <StreamingWorkspace />}
      {view === 'stage' && (<><ScreenPanel kind="stage" /><EditorCard mark="stage-layout-editor" title="Stage layout editor" blurb="Arrange what your band or speaker sees, send them a message only the stage can read, and keep quick messages ready." action="Edit the stage layout" onOpen={() => setDialog('editStage')} /><StageTab /></>)}
    </section>
  )
}

export function ShowSetupProperties() {
  const view = useShowView((s) => s.view)
  if (view === 'streaming') return (
    <aside className="border-l border-line bg-panel p-4 text-sm text-muted" aria-label="Help">
      <h2 className="mb-2 text-sm font-semibold text-ink">The stream’s own layout</h2>
      <p className="mb-2"><b className="text-ink">Camera on the stream</b>: pick a preset, arrange it and press Apply. “Equal” shows the slides and the camera at the same size, in their own shape, on a background you choose.</p>
      <p className="mb-2"><b className="text-ink">Stream layouts</b> put the whole program in a box over a background, with a logo, words and the time.</p>
      <p className="mb-2"><b className="text-ink">Scenes</b> play videos, announcements and a countdown before the service; each step can have its own transition.</p>
      <p>None of this changes the audience screen or the stage display.</p>
    </aside>
  )
  return (
    <aside className="border-l border-line bg-panel p-4 text-sm text-muted" aria-label="Help">
      <h2 className="mb-2 text-sm font-semibold text-ink">Timers, messages, props and the stage</h2>
      <p className="mb-2"><b className="text-ink">Timers</b> count down to a time or for a set length. Show them on the stage display or as a prop.</p>
      <p className="mb-2"><b className="text-ink">Messages</b> appear over the slides on the audience screen, on the stage display, or both, until you hide them.</p>
      <p className="mb-2"><b className="text-ink">Props</b> are logos, text, clocks and timers placed over the slides. They stay put when slides change.</p>
      <p>Use the strip above the playback controls to switch them on and off during a service. Black screen covers all overlays on the audience screen.</p>
    </aside>
  )
}

// ---------------------------------------------------------------- timers
function TimersTab() {
  const { settings, saveSetting } = useOperator()
  const state = useOverlays((s) => s.state)
  const now = useNow(500)
  const list = settings.timers
  const cmd = useOverlays((s) => s.cmd)
  const setDialog = useOperator((s) => s.setDialog)
  const save = (next: TimerDef[]) => void saveSetting('timers', next)
  const patch = (id: string, p: Partial<TimerDef>) => save(list.map((t) => (t.id === id ? { ...t, ...p } : t)))
  const cd = settings.countdown
  const cdTimer = countdownTimer(cd)
  const setCd = (p: Partial<typeof cd>) => void saveSetting('countdown', { ...cd, ...p })
  const controls = (t: TimerDef) => <TimerButtons timer={t} />
  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-muted">Create timers here, then start them here or from the strip above the playback controls. A “to time” timer (for example 9:30) needs no starting: it shows how long until then and stops at zero. Six hours later it counts to the next day. Every timer can be shown as a prop or on the stage display.</p>
      {/* The Countdown screen's own timer: the same one the Countdown editor sets, so a change in either place is a change in both. */}
      <div className="flex flex-wrap items-end gap-3 rounded-sm border border-preview/50 bg-preview/5 p-3 text-xs text-muted" aria-label="Countdown screen timer">
        <span className="flex w-44 flex-col gap-1"><span className="flex items-center gap-1.5 font-semibold text-ink"><Hourglass size={13} aria-hidden className="text-preview" /> Countdown screen</span><span>Also set in the Countdown editor</span></span>
        <label className="flex flex-col gap-1">Kind
          <select value={cd.mode} className={field} onChange={(e) => setCd({ mode: e.target.value as typeof cd.mode })}>
            <option value="duration">Countdown</option><option value="toTime">Count down to a time</option><option value="clock">Clock</option>
          </select>
        </label>
        {cd.mode === 'duration' && (
          <>
            <label className="flex flex-col gap-1">Minutes<input type="number" min={0} max={1439} defaultValue={Math.floor(cd.durationSec / 60)} key={`cm${cd.durationSec}`} className={`${field} w-20`}
              onBlur={(e) => setCd({ durationSec: Math.max(1, Math.min(86399, Number(e.target.value) * 60 + (cd.durationSec % 60))) })} /></label>
            <label className="flex flex-col gap-1">Seconds<input type="number" min={0} max={59} defaultValue={cd.durationSec % 60} key={`cs${cd.durationSec}`} className={`${field} w-20`}
              onBlur={(e) => setCd({ durationSec: Math.max(1, Math.floor(cd.durationSec / 60) * 60 + Math.min(59, Number(e.target.value))) })} /></label>
            <label className="flex flex-col gap-1">At zero
              <select value={cd.overrun} className={field} onChange={(e) => setCd({ overrun: e.target.value as typeof cd.overrun })}><option value="stop">Stay at 0:00</option><option value="continue">Keep counting below zero</option></select>
            </label>
          </>
        )}
        {cd.mode === 'toTime' && <label className="flex flex-col gap-1">Counts down to<input type="time" value={cd.toTime} className={field} onChange={(e) => e.target.value && setCd({ toTime: e.target.value })} /></label>}
        <span className="ml-auto text-[15px] font-semibold tabular-nums text-ink" aria-label="Current value">{timerText(countdownTimer(withScreen(settings, state).countdown), state, now)}</span>
        {controls(cdTimer)}
        <button className={btn} onClick={() => { const on = state.props.includes(COUNTDOWN_PROP); void cmd({ type: on ? 'hideProp' : 'showProp', id: COUNTDOWN_PROP }); if (!on) useOperator.getState().ensureAudience() }}>{state.props.includes(COUNTDOWN_PROP) ? 'Hide the countdown screen' : 'Show the countdown screen'}</button>
        <button className={btn} onClick={() => setDialog('editCountdown')}>Countdown editor…</button>
      </div>
      {list.filter((t) => t.id !== COUNTDOWN_TIMER).map((t) => (
        <div key={t.id} className="flex flex-wrap items-end gap-3 rounded-sm border border-line bg-panel p-3 text-xs text-muted">
          <label className="flex flex-col gap-1">Name<input key={`${t.id}:${t.name}`} defaultValue={t.name} maxLength={60} className={`${field} w-44`} onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== t.name) patch(t.id, { name: v }) }} /></label>
          <label className="flex flex-col gap-1">Kind
            <select value={t.kind} className={field} onChange={(e) => patch(t.id, { kind: e.target.value as TimerDef['kind'] })}>
              <option value="countdown">Countdown</option><option value="countup">Count up</option><option value="toTime">Count down to a time</option><option value="clock">Clock</option>
            </select>
          </label>
          {t.kind === 'countdown' && (
            <>
              <label className="flex flex-col gap-1">Minutes<input type="number" min={0} max={1440} defaultValue={Math.floor(t.durationSec / 60)} key={`m${t.durationSec}`} className={`${field} w-20`}
                onBlur={(e) => patch(t.id, { durationSec: Math.max(1, Number(e.target.value) * 60 + (t.durationSec % 60)) })} /></label>
              <label className="flex flex-col gap-1">Seconds<input type="number" min={0} max={59} defaultValue={t.durationSec % 60} key={`s${t.durationSec}`} className={`${field} w-20`}
                onBlur={(e) => patch(t.id, { durationSec: Math.max(1, Math.floor(t.durationSec / 60) * 60 + Math.min(59, Number(e.target.value))) })} /></label>
              <label className="flex flex-col gap-1">At zero
                <select value={t.overrun} className={field} onChange={(e) => patch(t.id, { overrun: e.target.value as TimerDef['overrun'] })}><option value="stop">Stay at 0:00</option><option value="continue">Keep counting below zero</option></select>
              </label>
            </>
          )}
          {t.kind === 'toTime' && <label className="flex flex-col gap-1">Counts down to<input type="time" value={t.toTime} className={field} onChange={(e) => e.target.value && patch(t.id, { toTime: e.target.value })} /></label>}
          <span className="ml-auto text-[15px] font-semibold tabular-nums text-ink" aria-label="Current value">{timerText(t, state, now)}</span>
          {controls(t)}
          <button className={`${btn} hover:border-live`} aria-label={`Delete ${t.name}`} onClick={async () => {
            const used = settings.props.filter((p) => p.timerId === t.id).length + settings.stageLayouts.filter((l) => l.elements.some((e) => e.timerId === t.id)).length
            if (await confirmAsk(used ? `“${t.name}” is used by ${used} prop or layout${used === 1 ? '' : 's'}. Delete it anyway?` : `Delete the timer “${t.name}”?`)) save(list.filter((x) => x.id !== t.id))
          }}><Trash2 size={14} /></button>
        </div>
      ))}
      {list.length === 0 && <p className="text-sm text-muted">No other timers yet.</p>}
      <div className="flex gap-2">
        <button className={`${btn} border-preview text-preview`} disabled={list.length >= 30} onClick={() => save([...list, { id: uid('timer'), name: `Timer ${list.length + 1}`, ...DEFAULT_TIMER }])}><Plus size={14} /> Add countdown</button>
        <button className={btn} disabled={list.length >= 30} onClick={() => save([...list, { id: uid('timer'), name: 'Service starts in', ...DEFAULT_TIMER, kind: 'toTime', toTime: '09:30' }])}><Plus size={14} /> Add countdown to a time</button>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- messages
function MessagesTab() {
  const { settings, saveSetting } = useOperator()
  const { state, cmd } = useOverlays()
  const now = useNow(500)
  const list = settings.messages
  const save = (next: MessageDef[]) => void saveSetting('messages', next)
  const patch = (id: string, p: Partial<MessageDef>) => save(list.map((m) => (m.id === id ? { ...m, ...p } : m)))
  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-muted">A message shows over the slides on the audience screen, on the stage display, or both. Show and hide them from the strip above the playback controls, or here to test.</p>
      {list.map((m) => {
        const on = state.messages.some((x) => x.key === m.id && (x.hideAt === null || now < x.hideAt))
        return (
          <div key={m.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 rounded-sm border border-line bg-panel p-3 text-xs text-muted">
            <div className="flex flex-col gap-2">
              <div className="flex gap-2">
                <label className="flex w-48 flex-col gap-1">Name<input key={`${m.id}:${m.name}`} defaultValue={m.name} maxLength={60} className={field} onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== m.name) patch(m.id, { name: v }) }} /></label>
                <label className="flex flex-col gap-1">Shown on
                  <select value={m.target} className={field} onChange={(e) => patch(m.id, { target: e.target.value as MessageDef['target'] })}><option value="audience">Audience screen</option><option value="stage">Stage display</option><option value="both">Both</option></select>
                </label>
                <label className="flex flex-col gap-1">Position (audience)
                  <select value={m.position} className={field} onChange={(e) => patch(m.id, { position: e.target.value as MessageDef['position'] })}><option value="lower">Lower third</option><option value="top">Top</option><option value="center">Middle</option></select>
                </label>
              </div>
              <label className="flex flex-col gap-1">Text<textarea key={`${m.id}:t`} defaultValue={m.text} rows={2} maxLength={500} className={`${field} resize-none`} onBlur={(e) => { if (e.target.value !== m.text) patch(m.id, { text: e.target.value }) }} /></label>
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-1.5">Hide after (seconds, 0 = stay)<input type="number" min={0} max={3600} defaultValue={m.autoHideSec} key={`a${m.autoHideSec}`} className={`${field} w-20`} onBlur={(e) => patch(m.id, { autoHideSec: Math.min(3600, Math.max(0, Number(e.target.value))) })} /></label>
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={m.scroll} onChange={(e) => patch(m.id, { scroll: e.target.checked })} /> Scrolling text</label>
                <label className="flex items-center gap-1.5">Size {m.fontScale}%<RangeInput min={60} max={200} step={10} value={m.fontScale} onChange={(e) => patch(m.id, { fontScale: Number(e.target.value) })} /></label>
                <label className="flex items-center gap-1.5">Text<input type="color" value={m.color} onChange={(e) => patch(m.id, { color: e.target.value })} className="h-7 w-10 rounded-sm border border-line bg-base" /></label>
                <label className="flex items-center gap-1.5">Bar<input type="color" value={m.background} onChange={(e) => patch(m.id, { background: e.target.value })} className="h-7 w-10 rounded-sm border border-line bg-base" /></label>
                <label className="flex items-center gap-1.5">Bar opacity {m.opacity}%<RangeInput min={0} max={100} step={5} value={m.opacity} onChange={(e) => patch(m.id, { opacity: Number(e.target.value) })} /></label>
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <button className={`${btn} ${on ? 'border-live text-live' : 'border-preview text-preview'}`} onClick={() => void cmd(on ? { type: 'hideMessage', id: m.id } : { type: 'showMessage', message: m })}>{on ? 'Hide' : 'Show now'}</button>
              <button className={`${btn} hover:border-live`} aria-label={`Delete ${m.name}`} onClick={async () => { if (await confirmAsk(`Delete the message “${m.name}”?`)) { void cmd({ type: 'hideMessage', id: m.id }); save(list.filter((x) => x.id !== m.id)) } }}><Trash2 size={14} /> Delete</button>
            </div>
          </div>
        )
      })}
      {list.length === 0 && <p className="text-sm text-muted">No messages yet. Good ones to start with: “Please silence your phones”, “Nursery: parents please come to the foyer”.</p>}
      <div className="flex gap-2">
        <button className={`${btn} border-preview text-preview`} disabled={list.length >= 50} onClick={() => save([...list, { id: uid('msg'), name: `Message ${list.length + 1}`, text: 'Please silence your phones', ...DEFAULT_MESSAGE }])}><Plus size={14} /> Add message</button>
        <button className={btn} disabled={list.length >= 50} onClick={() => save([...list, { id: uid('msg'), name: 'Stage: slow down', text: 'Slow down', ...DEFAULT_MESSAGE, target: 'stage', autoHideSec: 15 }])}><Plus size={14} /> Add a stage message</button>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- props
function PropsTab() {
  const { settings, saveSetting } = useOperator()
  const { state, cmd } = useOverlays()
  const library = useMedia((s) => s.library)
  const openPicker = useMedia((s) => s.openPicker)
  const now = useNow(500)
  const list = settings.props
  const { outputWidth: w, outputHeight: h } = settings
  const save = (next: PropDef[]) => void saveSetting('props', next)
  const patch = (id: string, p: Partial<PropDef>) => save(list.map((x) => (x.id === id ? { ...x, ...p } : x)))
  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-muted">Props sit over the slides until you hide them: a church logo in a corner, a “LIVE” bug, a countdown or a clock. They do not change when slides change, and Black screen covers them.</p>
      {list.map((p) => {
        const asset = p.assetId ? library.find((a) => a.id === p.assetId) : undefined
        const on = state.props.includes(p.id)
        return (
          <div key={p.id} className="flex flex-wrap gap-4 rounded-sm border border-line bg-panel p-3 text-xs text-muted">
            <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-2">
              <div className="flex flex-wrap gap-2">
                <label className="flex w-44 flex-col gap-1">Name<input key={`${p.id}:${p.name}`} defaultValue={p.name} maxLength={60} className={field} onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== p.name) patch(p.id, { name: v }) }} /></label>
                <label className="flex flex-col gap-1">Kind
                  <select value={p.kind} className={field} onChange={(e) => { const kind = e.target.value as PropDef['kind']; patch(p.id, { kind, ...(kind === 'timer' && !p.timerId ? { timerId: COUNTDOWN_TIMER } : {}) }) }}><option value="image">Picture (logo)</option><option value="text">Text</option><option value="timer">Timer</option><option value="lowerThird">Lower third</option><option value="scoreboard">Scoreboard</option><option value="clock">Clock</option><option value="slideshow">Announcement loop</option></select>
                </label>
                {(p.kind === 'timer' || (p.kind === 'scoreboard' && p.timerId)) && <span className="self-end"><TimerButtons timer={allTimers(settings).find((t) => t.id === p.timerId)} /></span>}
                {p.kind === 'timer' && (
                  <label className="flex flex-col gap-1">Timer
                    <select value={p.timerId ?? ''} className={field} onChange={(e) => patch(p.id, { timerId: e.target.value || null })}><option value="">Choose a timer…</option>{allTimers(settings).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
                  </label>
                )}
                {p.kind === 'image' && (
                  <div className="flex flex-col gap-1">Picture
                    <button className={btn} onClick={() => openPicker({ title: 'Choose a picture for this prop', types: ['image'], onPick: (a) => patch(p.id, { assetId: a.id }) })}>{asset ? asset.name : p.assetId ? 'File removed' : 'Choose…'}</button>
                  </div>
                )}
              </div>
              {p.kind === 'clock' && <label className="flex items-center gap-2"><input type="checkbox" checked={!!p.seconds} onChange={(e) => patch(p.id, { seconds: e.target.checked })} /> Show the seconds</label>}
              {p.kind === 'lowerThird' && (
                <div className="flex flex-wrap items-end gap-2">
                  <label className="flex min-w-[180px] flex-1 flex-col gap-1">Name (first line)<input key={`${p.id}:lt1:${p.text}`} defaultValue={p.text} maxLength={300} className={field} onBlur={(e) => { if (e.target.value !== p.text) patch(p.id, { text: e.target.value }) }} /></label>
                  <label className="flex min-w-[180px] flex-1 flex-col gap-1">Title (second line)<input key={`${p.id}:lt2:${p.text2 ?? ''}`} defaultValue={p.text2 ?? ''} maxLength={160} className={field} onBlur={(e) => { if (e.target.value !== (p.text2 ?? '')) patch(p.id, { text2: e.target.value }) }} /></label>
                  <label className="flex items-center gap-1.5">Accent<input type="color" value={p.accent ?? '#3aa6ff'} onChange={(e) => patch(p.id, { accent: e.target.value })} className="h-7 w-10 rounded-sm border border-line bg-base" /></label>
                </div>
              )}
              {p.kind === 'slideshow' && <SlideshowFields p={p} onPatch={(x) => patch(p.id, x)} />}
              {p.kind === 'scoreboard' && <ScoreboardFields p={p} timers={allTimers(settings)} onPatch={(x) => patch(p.id, x)} />}
              {p.kind === 'text' && <label className="flex flex-col gap-1">Text<textarea key={`${p.id}:t`} defaultValue={p.text} rows={2} maxLength={300} className={`${field} resize-none`} onBlur={(e) => { if (e.target.value !== p.text) patch(p.id, { text: e.target.value }) }} /></label>}
              <div className="grid grid-cols-4 gap-2">
                {(['x', 'y', 'w', 'h'] as const).map((k) => (
                  <label key={k} className="flex flex-col gap-1">{k === 'x' ? 'Left' : k === 'y' ? 'Top' : k === 'w' ? 'Width' : 'Height'} %
                    <input type="number" min={k === 'w' || k === 'h' ? 1 : 0} max={100} step={1} defaultValue={p[k]} key={`${k}${p[k]}`} className={field} onBlur={(e) => patch(p.id, { [k]: Math.min(100, Math.max(k === 'w' || k === 'h' ? 1 : 0, Number(e.target.value))) })} />
                  </label>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-1.5">Opacity {p.opacity}%<RangeInput min={10} max={100} step={5} value={p.opacity} onChange={(e) => patch(p.id, { opacity: Number(e.target.value) })} /></label>
                {p.kind !== 'image' && <label className="flex items-center gap-1.5">Size {p.fontScale}%<RangeInput min={40} max={400} step={10} value={p.fontScale} onChange={(e) => patch(p.id, { fontScale: Number(e.target.value) })} /></label>}
                {p.kind !== 'image' && <label className="flex items-center gap-1.5">Color<input type="color" value={p.color} onChange={(e) => patch(p.id, { color: e.target.value })} className="h-7 w-10 rounded-sm border border-line bg-base" /></label>}
                {p.kind !== 'slideshow' && (
                  <label className="flex items-center gap-1.5" title="Stream only: a logo, a LIVE badge or service details for the online viewers, the feed for OBS and vMix and the recording, never on the projector.">Show on
                    <select data-prop-target value={p.target ?? 'both'} className={field} onChange={(e) => patch(p.id, { target: e.target.value === 'both' ? undefined : (e.target.value as 'audience' | 'stream') })}>
                      <option value="both">Audience and stream</option>
                      <option value="audience">Audience screen only</option>
                      <option value="stream">Stream only</option>
                    </select>
                  </label>
                )}
              </div>
              <div className="flex gap-2">
                <button className={`${btn} ${on ? 'border-live text-live' : 'border-preview text-preview'}`} onClick={() => { void cmd({ type: 'toggleProp', id: p.id }); if (!on) useOperator.getState().ensureAudience() }}>{on ? 'Hide on screen' : 'Show on screen'}</button>
                <button className={`${btn} hover:border-live`} onClick={async () => { if (await confirmAsk(`Delete the prop “${p.name}”?`)) { void cmd({ type: 'hideProp', id: p.id }); save(list.filter((x) => x.id !== p.id)) } }}><Trash2 size={14} /> Delete</button>
              </div>
            </div>
            <div className="w-[260px] max-w-full shrink-0 self-start overflow-hidden rounded-sm border border-line">
              <ScaledStage w={w} h={h}>
                <div style={{ position: 'absolute', inset: 0, width: w, height: h, background: 'linear-gradient(135deg,#1b2a4a,#0b1020)' }} />
                <OverlayLayer overlay={state} settings={settings} w={w} h={h} now={now} previewProps={[p.id]} />
              </ScaledStage>
            </div>
          </div>
        )
      })}
      {list.length === 0 && <p className="text-sm text-muted">No props yet.</p>}
      <div className="flex flex-wrap gap-2">
        <button className={`${btn} border-preview text-preview`} disabled={list.length >= 30} onClick={() => save([...list, { id: uid('prop'), name: 'Church logo', ...DEFAULT_PROP, kind: 'image', x: 84, y: 4, w: 12, h: 16 }])}><Plus size={14} /> Add a logo</button>
        <button className={btn} disabled={list.length >= 30} onClick={() => save([...list, { id: uid('prop'), name: 'Countdown', ...DEFAULT_PROP, kind: 'timer', timerId: COUNTDOWN_TIMER, x: 30, y: 38, w: 40, h: 24, fontScale: 300 }])}><Plus size={14} /> Add a countdown</button>
        <button className={btn} disabled={list.length >= 30} onClick={() => save([...list, { id: uid('prop'), name: 'LIVE', ...DEFAULT_PROP, text: 'LIVE', x: 4, y: 4, w: 14, h: 10, fontScale: 80 }])}><Plus size={14} /> Add text</button>
        <button className={btn} disabled={list.length >= 30} onClick={() => save([...list, { id: uid('prop'), name: 'Clock', ...DEFAULT_PROP, kind: 'clock', x: 78, y: 90, w: 20, h: 8, fontScale: 60 }])}><Plus size={14} /> Add a clock</button>
        <button className={btn} disabled={list.length >= 30} onClick={() => save([...list, { id: uid('prop'), name: 'Speaker', ...DEFAULT_PROP, kind: 'lowerThird', text: 'Pastor John Smith', text2: 'Lead pastor', accent: '#3aa6ff', x: 5, y: 72, w: 60, h: 20, fontScale: 70 }])}><Plus size={14} /> Add a lower third</button>
        <button className={btn} disabled={list.length >= 30} onClick={() => save([...list, { id: uid('prop'), name: 'Announcements', ...DEFAULT_PROP, kind: 'slideshow', presentationId: usePresentations.getState().list.find((x) => x.category === 'announcements')?.id ?? usePresentations.getState().list[0]?.id, interval: 8, x: 0, y: 0, w: 100, h: 100, opacity: 100 }])}><Plus size={14} /> Add an announcement loop</button>
        <button className={btn} disabled={list.length >= 30} onClick={() => save([...list, { id: uid('prop'), name: 'Scoreboard', ...DEFAULT_PROP, kind: 'scoreboard', teams: [{ name: 'Home', score: 0, color: '#3aa6ff' }, { name: 'Away', score: 0, color: '#f43f5e' }], period: '1st', accent: '#facc15', x: 20, y: 3, w: 60, h: 14, fontScale: 70 }])}><Plus size={14} /> Add a scoreboard</button>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- stage
const KINDS = Object.keys(STAGE_KIND_LABELS) as StageElementKind[]

function StageTab() {
  const { settings, saveSetting, stage, toggleStage, setStageFullscreen, displays, refreshDisplays, audience } = useOperator()
  const state = useOverlays((s) => s.state)
  const now = useNow(500)
  const [addKind, setAddKind] = useState<StageElementKind>('next')
  const layouts = allLayouts(settings.stageLayouts)
  const { layout, pick } = useEditedLayout()
  const builtin = layout.id.startsWith('builtin:')
  const saveLayouts = (next: StageLayout[]) => void saveSetting('stageLayouts', next)
  const patchLayout = (p: Partial<StageLayout>) => saveLayouts(settings.stageLayouts.map((l) => (l.id === layout.id ? { ...l, ...p } : l)))
  const patchEl = (id: string, p: Partial<StageElement>) => patchLayout({ elements: layout.elements.map((e) => (e.id === id ? { ...e, ...p } : e)) })
  const duplicate = () => {
    const copy: StageLayout = { ...layout, id: uid('layout'), name: `${layout.name} copy`, elements: layout.elements.map((e) => ({ ...e, id: uid('e') })) }
    saveLayouts([...settings.stageLayouts, copy])
    pick(copy.id)
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3 rounded-sm border border-line bg-panel p-3 text-xs text-muted">
        <button className={`${btn} ${stage.open ? 'border-ok text-ok' : 'border-preview text-preview'}`} onClick={() => void toggleStage()}>{stage.open ? 'Close the stage screen' : 'Open the stage screen'}</button>
        {stage.open && displays.length > 1 && <button className={btn} onClick={() => void setStageFullscreen(stage.mode !== 'fullscreen')}>{stage.mode === 'fullscreen' ? 'Exit full screen' : 'Return to full screen'}</button>}
        <label className="flex flex-col gap-1">Stage display
          <select value={settings.stageDisplayId ?? ''} className={field} onChange={(e) => void saveSetting('stageDisplayId', e.target.value === '' ? null : Number(e.target.value))}>
            <option value="">Automatic (a display that is not the main or audience one)</option>
            {displays.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
          </select>
        </label>
        <button className={btn} onClick={() => void refreshDisplays()}>Refresh</button>
        <button className={btn} onClick={async () => {
          if (audience.open && audience.mode === 'fullscreen' && !await confirmAsk('This briefly shows a number on every screen, including the audience screen. Continue?')) return
          void window.api.displays.identify()
        }}>Identify displays</button>
        <span className="basis-full">{stage.open ? `Stage screen: ${stage.mode === 'fullscreen' ? stage.displayLabel : 'window on the main display'}.` : 'The stage screen is closed.'} With one extra display, the stage opens in a window instead. The stage never takes the audience’s display.</span>
        {stage.warning && <span role="alert" className="basis-full text-warn">{stage.warning}</span>}
      </div>

      {/* Side by side when there is room; the settings move under the preview when the middle column is narrow. */}
      <div className="flex flex-wrap gap-4">
        <div className="flex min-w-0 flex-[1_1_380px] flex-col gap-2">
          <h3 className="text-sm font-semibold">Preview <span className="text-xs font-normal text-muted">— sample lyrics; the real stage shows what is live</span></h3>
          <div className="aspect-video w-full overflow-hidden rounded-sm border border-line">
            <StageSurface feed={SAMPLE_FEED} layout={layout} overlay={state} settings={settings} now={now} />
          </div>
        </div>
        <div className="flex min-w-0 flex-[1_1_260px] flex-col gap-2 text-xs text-muted">
          <StageAutoFields />
          <label className="flex flex-col gap-1">Layout
            <select value={layout.id} className={field} onChange={(e) => pick(e.target.value)}>
              <optgroup label="Built in">{BUILTIN_LAYOUTS.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</optgroup>
              {settings.stageLayouts.length > 0 && <optgroup label="Yours">{settings.stageLayouts.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</optgroup>}
            </select>
          </label>
          <div className="flex gap-2">
            <button className={btn} disabled={layouts.length >= 40} onClick={duplicate}>Duplicate to edit</button>
            {!builtin && <button className={`${btn} hover:border-live`} onClick={async () => {
              if (await confirmAsk(`Delete the layout “${layout.name}”?`)) { saveLayouts(settings.stageLayouts.filter((l) => l.id !== layout.id)); pick(BUILTIN_LAYOUTS[0].id) }
            }}><Trash2 size={14} /> Delete</button>}
          </div>
          {builtin && <p>Built-in layouts cannot be changed. Choose Duplicate to edit a copy: you can then choose exactly what appears, where, and how big.</p>}
          {!builtin && (
            <>
              <label className="flex flex-col gap-1">Name<input key={layout.id} defaultValue={layout.name} maxLength={60} className={field} onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== layout.name) patchLayout({ name: v }) }} /></label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={layout.highContrast} onChange={(e) => patchLayout({ highContrast: e.target.checked })} /> High contrast (white on black, bold)</label>
              <label className="flex items-center justify-between">Background<input type="color" value={layout.background} onChange={(e) => patchLayout({ background: e.target.value })} className="h-7 w-12 rounded-sm border border-line bg-base" /></label>
            </>
          )}
        </div>
      </div>

      {!builtin && (
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold">What appears on the stage</h3>
          <ul className="flex flex-col gap-2">
            {layout.elements.map((e) => (
              <li key={e.id} className="flex flex-wrap items-end gap-3 rounded-sm border border-line bg-panel p-2 text-xs text-muted">
                <span className="w-44 text-sm font-semibold text-ink">{STAGE_KIND_LABELS[e.kind]}</span>
                <label className="flex flex-col gap-1">Size {e.fontScale}%<RangeInput min={30} max={400} step={10} value={e.fontScale} onChange={(e2) => patchEl(e.id, { fontScale: Number(e2.target.value) })} /></label>
                <label className="flex flex-col gap-1">Color<input type="color" value={e.color} onChange={(e2) => patchEl(e.id, { color: e2.target.value })} className="h-7 w-10 rounded-sm border border-line bg-base" /></label>
                <label className="flex flex-col gap-1">Align<select value={e.align} className={field} onChange={(e2) => patchEl(e.id, { align: e2.target.value as StageElement['align'] })}><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select></label>
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={e.bold} onChange={(e2) => patchEl(e.id, { bold: e2.target.checked })} /> Bold</label>
                {(e.kind === 'next' || e.kind === 'nextItem' || e.kind === 'notes') && <label className="flex items-center gap-1.5"><input type="checkbox" checked={e.showLabel} onChange={(e2) => patchEl(e.id, { showLabel: e2.target.checked })} /> {e.kind === 'notes' ? '“NOTES”' : '“NEXT”'} caption</label>}
                {e.kind === 'timer' && (
                  <label className="flex flex-col gap-1">Timer
                    <select value={e.timerId ?? ''} className={field} onChange={(e2) => patchEl(e.id, { timerId: e2.target.value || null })}><option value="">{AUTO_TIMER_LABEL}</option><option value={PLAN_TIMER}>{PLAN_TIMER_LABEL}</option>{allTimers(settings).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
                  </label>
                )}
                {(['x', 'y', 'w', 'h'] as const).map((k) => (
                  <label key={k} className="flex flex-col gap-1">{k === 'x' ? 'Left' : k === 'y' ? 'Top' : k === 'w' ? 'Width' : 'Height'} %
                    <input type="number" min={k === 'w' || k === 'h' ? 1 : 0} max={100} defaultValue={e[k]} key={`${e.id}${k}${e[k]}`} className={`${field} w-16`}
                      onBlur={(e2) => { const lim = k === 'x' || k === 'y' ? 100 - (k === 'x' ? e.w : e.h) : 100 - (k === 'w' ? e.x : e.y); patchEl(e.id, { [k]: Math.min(lim, Math.max(k === 'w' || k === 'h' ? 1 : 0, Number(e2.target.value))) }) }} />
                  </label>
                ))}
                <button className={`${btn} ml-auto hover:border-live`} aria-label={`Remove ${STAGE_KIND_LABELS[e.kind]}`} onClick={() => patchLayout({ elements: layout.elements.filter((x) => x.id !== e.id) })}><Trash2 size={14} /></button>
              </li>
            ))}
          </ul>
          <div className="flex items-center gap-2">
            <select aria-label="Item to add" value={addKind} className={field} onChange={(e) => setAddKind(e.target.value as StageElementKind)}>{KINDS.map((k) => <option key={k} value={k}>{STAGE_KIND_LABELS[k]}</option>)}</select>
            <button className={`${btn} border-preview text-preview`} disabled={layout.elements.length >= 30} onClick={() => patchLayout({ elements: [...layout.elements, { id: uid('e'), kind: addKind, x: 10, y: 10, w: 40, h: 14, fontScale: 80, color: '#ffffff', align: 'left', bold: false, timerId: null, showLabel: false }] })}><Plus size={14} /> Add to the stage</button>
          </div>
        </div>
      )}
    </div>
  )
}

/** A scoreboard's teams (name, colour, score with − and + buttons), its period and an optional game clock. */
export function ScoreboardFields({ p, timers, onPatch, compact = false }: { p: PropDef; timers: TimerDef[]; onPatch: (x: Partial<PropDef>) => void; compact?: boolean }) {
  const teams = p.teams ?? []
  const setTeam = (i: number, x: Partial<(typeof teams)[number]>) => onPatch({ teams: teams.map((t, k) => (k === i ? { ...t, ...x } : t)) })
  const score = (i: number, d: number) => setTeam(i, { score: Math.max(-999, Math.min(9999, teams[i].score + d)) })
  return (
    <div className="flex flex-col gap-2">
      {teams.map((t, i) => (
        <div key={i} className="flex flex-wrap items-center gap-2">
          {!compact && <input type="color" aria-label={`${t.name} colour`} value={t.color} onChange={(e) => setTeam(i, { color: e.target.value })} className="h-7 w-9 rounded-sm border border-line bg-base" />}
          {compact ? <span className="w-24 truncate font-semibold text-ink">{t.name}</span>
            : <input key={`${i}:${t.name}`} aria-label={`Team ${i + 1} name`} defaultValue={t.name} maxLength={40} className={`${field} w-32`} onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== t.name) setTeam(i, { name: v }) }} />}
          <button className={btn} aria-label={`${t.name}: one point less`} onClick={() => score(i, -1)}>−</button>
          <span className="w-10 text-center text-[15px] font-bold tabular-nums text-ink" aria-label={`${t.name} score`}>{t.score}</span>
          <button className={btn} aria-label={`${t.name}: one point more`} onClick={() => score(i, 1)}>+1</button>
          {!compact && <><button className={btn} onClick={() => score(i, 2)}>+2</button><button className={btn} onClick={() => score(i, 3)}>+3</button></>}
          {!compact && teams.length > 2 && <button className={btn} aria-label={`Remove ${t.name}`} onClick={() => onPatch({ teams: teams.filter((_, k) => k !== i) })}><Trash2 size={13} /></button>}
        </div>
      ))}
      {!compact && (
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1">Period<input key={`${p.id}:per:${p.period ?? ''}`} defaultValue={p.period ?? ''} maxLength={30} placeholder="1st, Q2, Round 3" className={`${field} w-32`} onBlur={(e) => { if (e.target.value !== (p.period ?? '')) onPatch({ period: e.target.value }) }} /></label>
          <label className="flex flex-col gap-1">Game clock
            <select value={p.timerId ?? ''} className={field} onChange={(e) => onPatch({ timerId: e.target.value || null })}><option value="">None</option>{timers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
          </label>
          <label className="flex items-center gap-1.5">Accent<input type="color" value={p.accent ?? '#facc15'} onChange={(e) => onPatch({ accent: e.target.value })} className="h-7 w-10 rounded-sm border border-line bg-base" /></label>
          {teams.length < 4 && <button className={btn} onClick={() => onPatch({ teams: [...teams, { name: `Team ${teams.length + 1}`, score: 0, color: '#22c55e' }] })}><Plus size={13} /> Team</button>}
          <button className={btn} onClick={() => onPatch({ teams: teams.map((t) => ({ ...t, score: 0 })) })}><RotateCcw size={13} /> Scores to 0</button>
        </div>
      )}
    </div>
  )
}

/**
 * An announcement loop: which presentation plays, and how long each slide stays. Show it like any prop (Props in the bar under the
 * slides, a macro or a phone); it keeps looping on its own layer while you use the slides.
 */
function SlideshowFields({ p, onPatch }: { p: PropDef; onPatch: (x: Partial<PropDef>) => void }) {
  const list = usePresentations((s) => s.list)
  return (
    <div className="flex flex-wrap items-end gap-2">
      <label className="flex min-w-[200px] flex-1 flex-col gap-1">Presentation
        <select value={p.presentationId ?? ''} onChange={(e) => onPatch({ presentationId: e.target.value ? Number(e.target.value) : undefined })} className={field}>
          <option value="">Choose a presentation…</option>
          {list.map((x) => <option key={x.id} value={x.id}>{x.title} ({x.slideCount} slide{x.slideCount === 1 ? '' : 's'})</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1">Seconds per slide
        <input type="number" min={3} max={600} value={p.interval ?? 8} onChange={(e) => onPatch({ interval: Math.max(3, Math.min(600, Math.round(Number(e.target.value) || 8))) })} className={`${field} w-24`} />
      </label>
      <p className="basis-full text-xs text-muted">Full screen by default: set the box above to put it in a corner or a strip. It fades from slide to slide and keeps looping until you hide it.</p>
    </div>
  )
}
