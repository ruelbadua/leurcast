import { useEffect, useMemo, useRef, useState } from 'react'
import { create } from 'zustand'
import { AlarmClock, Clock3, Flag, Keyboard, ListOrdered, Play, RotateCcw, Timer } from 'lucide-react'
import { currentClock, driftSec, driftText, EMPTY_CLOCK, rehearsalText, endService, expectedEnd, fmtClockDuration, fmtMinutes, itemLive, itemOnAir, itemPlan, serviceElapsedMs, spentOn, totalPlannedSec, type ItemPlan, type ServiceClockState } from '@shared/serviceTiming'
import { countdownLeadMs, countdownStartedAt, serviceStartsAt, startStep } from '@shared/serviceStart'
import { COUNTDOWN_PROP, COUNTDOWN_TIMER } from '@shared/overlays'
import { useOverlays } from './overlayStore'
import { normalizeCombo, RESERVED_KEYS, resolveBindings } from '@shared/shortcuts'
import type { MediaState, OverlayCommand, PlaylistItem } from '@shared/types'
import { videoOnAir } from '@shared/mediaReducer'
import { useMedia } from './mediaStore'
import { useOperator } from './store'
import { NextScheduled } from './Scheduler'

/**
 * The service clock, kept per service and remembered on this computer (so a restart in the middle of the service does not lose it).
 * It starts with the first item sent live, or with Start; every item's time on screen is added up as it goes.
 */
interface Clock {
  byPlaylist: Record<string, ServiceClockState>
  live: (playlistId: number, itemId: number) => void
  start: (playlistId: number, at?: number) => void
  end: (playlistId: number) => void
  resume: (playlistId: number) => void
  reset: (playlistId: number) => void
}
const KEY = 'shepherd.serviceClock'
const load = (): Record<string, ServiceClockState> => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, ServiceClockState> } catch { return {} } }
const save = (v: Record<string, ServiceClockState>): void => { try { localStorage.setItem(KEY, JSON.stringify(v)) } catch { /* the clock still runs */ } }
const clockStore = (first: Record<string, ServiceClockState>, save: (v: Record<string, ServiceClockState>) => void) => create<Clock>((set, get) => {
  const put = (pid: number, c: ServiceClockState | null) => {
    const all = { ...get().byPlaylist }
    if (c) all[pid] = c; else delete all[pid]
    save(all); set({ byPlaylist: all })
  }
  return {
    byPlaylist: first,
    // A clock from another day, or from a service that ended more than three minutes ago, does not carry over (round 40).
    live: (pid, itemId) => {
      const cur = get().byPlaylist[pid]
      const next = itemLive(currentClock(cur, Date.now()), itemId, Date.now())
      if (next !== cur) put(pid, next)
    },
    start: (pid, at) => put(pid, { ...EMPTY_CLOCK, startedAt: at ?? Date.now() }),
    end: (pid) => { const cur = get().byPlaylist[pid]; if (cur) { const next = endService(cur, Date.now()); if (next !== cur) put(pid, next) } },
    resume: (pid) => { const cur = get().byPlaylist[pid]; if (cur?.endedAt) put(pid, { ...cur, endedAt: null }) },
    reset: (pid) => put(pid, null)
  }
})
export const useServiceClock = clockStore(load(), save)
/** Round 224: the clock of a rehearsal. It is another one, so practising never touches the service's; it starts from zero each time. */
export const useRehearsalClock = clockStore({}, () => {})
const clockNow = (): typeof useServiceClock => (useOperator.getState().live.rehearsal ? useRehearsalClock : useServiceClock)

/** The service clock of the open service, as it is now (nothing carried over from an earlier service). */
export function openServiceClock(now = Date.now()): ServiceClockState {
  const p = useOperator.getState().playlist
  return p ? currentClock(useServiceClock.getState().byPlaylist[p.id], now) : EMPTY_CLOCK
}

/** End Live ends the service: its time stands still, and the next service starts from zero. */
export function endServiceClock(): void {
  const p = useOperator.getState().playlist
  if (p) clockNow().getState().end(p.id)
}

const DONE_KEY = 'shepherd.serviceStartDone'
const loadDone = (): Record<string, { countdown: boolean; clock: boolean }> => { try { return JSON.parse(localStorage.getItem(DONE_KEY) ?? '{}') } catch { return {} } }
const saveDone = (v: Record<string, { countdown: boolean; clock: boolean }>) => { try { localStorage.setItem(DONE_KEY, JSON.stringify(v)) } catch { /* runs again at most */ } }

/**
 * Round 40: the open service's start time drives the countdown and the clock. In the countdown's lead time (its own length, or five
 * minutes for a countdown to a time or a clock) the countdown starts by itself and shows, timed to reach zero at the start; at the
 * start the service clock starts (if a Go Live has not started it already). Each happens once per service and start time.
 */
export function useServiceStart(): void {
  const ready = useOperator((s) => s.ready)
  useEffect(() => {
    if (!ready) return
    const tick = () => {
      const op = useOperator.getState()
      const p = op.playlist
      if (!p || op.settings.autoCountdown === false) return
      const now = Date.now()
      const startsAt = serviceStartsAt(p.serviceDate, op.settings.serviceStarts?.[p.id], now)
      if (startsAt === null) return
      const key = `${p.id}@${startsAt}`
      const doneAll = loadDone()
      const done = doneAll[key] ?? { countdown: false, clock: false }
      const clock = openServiceClock(now)
      const step = startStep(startsAt, countdownLeadMs(op.settings.countdown), now, done, clock.startedAt !== null && !clock.endedAt)
      if (!step) return
      // Remember first, so a slow command is never run twice; only the last few starts are kept.
      const keep = Object.fromEntries(Object.entries({ ...doneAll, [key]: { ...done, [step]: true } }).slice(-20))
      saveDone(keep)
      if (step === 'countdown') {
        const c = op.settings.countdown
        const run = async () => {
          if (c.mode === 'toTime' && c.toTime !== op.settings.serviceStarts[p.id]) await op.saveSetting('countdown', { ...c, toTime: op.settings.serviceStarts[p.id] })
          const cmd = (x: OverlayCommand) => useOverlays.getState().cmd(x, true) // also when the operator is still rehearsing
          await cmd({ type: 'timerReset', id: COUNTDOWN_TIMER })
          const at = countdownStartedAt(startsAt, c)
          await cmd(at === undefined ? { type: 'timerStart', id: COUNTDOWN_TIMER } : { type: 'timerStart', id: COUNTDOWN_TIMER, startedAt: at })
          await cmd({ type: 'showProp', id: COUNTDOWN_PROP }) // shown on the audience screen, the stage or both, as set in the Countdown window
          if (c.showOn !== 'stage') useOperator.getState().ensureAudience()
        }
        run().then(() => useOperator.getState().showInfo(`The countdown started by itself: “${p.name}” starts at ${op.settings.serviceStarts[p.id]}.`))
          .catch((e: Error) => useOperator.getState().setNotice(`The countdown could not start by itself: ${e.message}`))
      } else {
        useServiceClock.getState().start(p.id, startsAt)
      }
    }
    tick()
    const t = setInterval(tick, 5_000)
    return () => clearInterval(t)
  }, [ready])
}

/** Sends the open service's clock to the phones (and stage), whenever it changes. */
export function useServiceClockPublish(): void {
  const p = useOperator((s) => s.playlist)
  const starts = useOperator((s) => s.settings.serviceStarts)
  const clocks = useServiceClock((s) => s.byPlaylist)
  const liveId = useOperator((s) => s.live.current?.id ?? null)
  const rehearsal = useOperator((s) => s.live.rehearsal)
  const stageToo = useOperator((s) => s.live.stageToo === true), practised = useRehearsalClock((s) => s.byPlaylist)
  const videoId = useMedia((s) => videoIdOf(s.playback))
  useEffect(() => {
    const send = () => {
      const now = Date.now()
      const own = p ? currentClock(clocks[p.id], now) : EMPTY_CLOCK
      // Round 227: phones and the desk show the rehearsal's clock when the stage follows it, or when the service has no time running.
      const practising = p !== null && rehearsal && (stageToo || own.startedAt === null || !!own.endedAt)
      const c = practising ? currentClock(practised[p.id], now) : own
      const plan = rehearsal && !practising ? undefined : planOnAir()
      const title = practising ? p.items.find((i) => i.id === c.currentId)?.title : planOf?.item.title
      void window.api.remote?.setService?.({ name: p?.name ?? '', startsAt: p ? serviceStartsAt(p.serviceDate, starts?.[p.id], now) : null, startedAt: c.startedAt, endedAt: c.endedAt ?? null, item: plan && title ? { ...plan, title: title.slice(0, 200) } : null, ...(practising ? { rehearsal: true as const } : {}) })?.catch(() => {})
    }
    send()
    const t = setInterval(send, 60_000) // the day can change under an idle clock
    return () => clearInterval(t)
  }, [p, starts, clocks, liveId, rehearsal, stageToo, practised, videoId])
}

/** The video on the audience screen (music is none). */
const videoIdOf = (m: MediaState): number | null => (videoOnAir(m) ? m.asset?.id ?? null : null)

/**
 * Follows what goes live: the service item it belongs to is timed. Round 204: a video item too (it puts no slide up), and an item that
 * is on screen already when the clock is started by hand.
 */
export function useServiceClockTracking(): void {
  const liveId = useOperator((s) => s.live.current?.id ?? null)
  const rehearsal = useOperator((s) => s.live.rehearsal)
  const p = useOperator((s) => s.playlist)
  const videoId = useMedia((s) => videoIdOf(s.playback))
  const isWaiting = (s: Clock): boolean => { const c = p ? s.byPlaylist[p.id] : undefined; return !!c && c.startedAt !== null && !c.endedAt && c.currentId === null }
  const waiting = useServiceClock(isWaiting), practiceWaiting = useRehearsalClock(isWaiting)
  const pid = p?.id ?? null
  const was = useRef<{ liveId: string | null; videoId: number | null }>({ liveId: null, videoId: null })
  const left = useRef(false) // a rehearsal has just ended
  useEffect(() => {
    const before = was.current
    if (rehearsal) { left.current = true; return }
    was.current = { liveId, videoId }
    const open = useOperator.getState().playlist, back = left.current
    left.current = false
    if (!open) return
    const clock = openServiceClock()
    // End Live takes the video down a moment before the slide under it: that is not the service going on.
    const cameUp = (liveId !== null && liveId !== before.liveId) || (videoId !== null && videoId !== before.videoId)
    if ((clock.endedAt || back) && !cameUp) return
    const item = itemOnAir(open.items, liveId, videoId, clock.currentId)
    if (item) useServiceClock.getState().live(open.id, item.id)
  }, [liveId, videoId, rehearsal, waiting, pid])

  // Round 224: a rehearsal's own clock. It starts with the first item practised (what was on screen before does not count), and knows
  // a video or countdown item from what was pressed, because neither plays while rehearsing.
  const cue = useOperator((s) => s.cue)
  const practised = useRef<{ liveId: string | null; cue: typeof cue } | null>(null)
  useEffect(() => {
    if (!rehearsal) {
      if (practised.current) endRehearsal()
      practised.current = null
      return
    }
    if (!practised.current) { practised.current = { liveId, cue }; useRehearsalClock.setState({ byPlaylist: {} }); return }
    const before = practised.current
    practised.current = { liveId, cue }
    const open = useOperator.getState().playlist
    if (!open) return
    const clock = currentClock(useRehearsalClock.getState().byPlaylist[open.id], Date.now())
    const cameUp = (liveId !== null && liveId !== before.liveId) || (cue !== null && cue !== before.cue)
    if (!cameUp && (clock.startedAt === null || clock.endedAt)) return
    const item = (cue && open.items.find((i) => i.slides.some((x) => x.id === cue.slide.id))) || itemOnAir(open.items, liveId, null, clock.currentId)
    if (item) useRehearsalClock.getState().live(open.id, item.id)
  }, [liveId, cue, rehearsal, practiceWaiting, pid])
}

/** Leaving a rehearsal: how long it took, beside the plan. */
function endRehearsal(): void {
  const { playlist, showInfo } = useOperator.getState()
  if (!playlist) return
  useRehearsalClock.getState().end(playlist.id)
  const text = rehearsalText(useRehearsalClock.getState().byPlaylist[playlist.id], totalPlannedSec(playlist.items.map((i) => ({ id: i.id, plannedSec: i.plannedSec ?? null }))))
  if (text) showInfo(text)
}

let planOf: { playlistId: number; item: PlaylistItem } | null = null
/** Round 204: the planned time of the item on screen, for the stage. It stays while another service is opened to look at. */
export function planOnAir(): ItemPlan | undefined {
  const { live, playlist } = useOperator.getState()
  if (live.rehearsal) {
    const c = playlist ? currentClock(useRehearsalClock.getState().byPlaylist[playlist.id], Date.now()) : EMPTY_CLOCK, item = playlist?.items.find((i) => i.id === c.currentId)
    return itemPlan(item && { id: item.id, plannedSec: item.plannedSec ?? null }, c)
  }
  const liveId = live.current?.id ?? null, videoId = videoIdOf(useMedia.getState().playback)
  const clocks = useServiceClock.getState().byPlaylist, now = Date.now()
  const found = playlist ? itemOnAir(playlist.items, liveId, videoId, currentClock(clocks[playlist.id], now).currentId) : undefined
  if (playlist && found) planOf = { playlistId: playlist.id, item: found }
  else if (!planOf || planOf.playlistId === playlist?.id || !itemOnAir([planOf.item], liveId, videoId, null)) planOf = null
  return planOf ? itemPlan({ id: planOf.item.id, plannedSec: planOf.item.plannedSec ?? null }, currentClock(clocks[planOf.playlistId], now)) : undefined
}

function useNow(ms = 1000): number {
  const [now, setNow] = useState(Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(t) }, [ms])
  return now
}
const time = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

/**
 * The right column's service clock: the time of day, how long the service has run, ahead or behind the plan, the item on screen
 * against its planned time (it turns amber near the end and red when over), and when the service should end.
 */
export function ServiceClockPanel() {
  const p = useOperator((s) => s.playlist)
  const rehearsal = useOperator((s) => s.live.rehearsal)
  const real = useServiceClock((s) => s.byPlaylist), practised = useRehearsalClock((s) => s.byPlaylist)
  const clocks = rehearsal ? practised : real
  const { start, reset, resume } = (rehearsal ? useRehearsalClock : useServiceClock).getState()
  const now = useNow()
  if (!p) return null
  const service = rehearsal ? serviceElapsedMs(currentClock(real[p.id], now), now) : null, serviceRuns = rehearsal && !!real[p.id]?.startedAt && !real[p.id]?.endedAt
  const c = currentClock(clocks[p.id], now)
  const ended = !!c.endedAt
  const items = p.items.map((i) => ({ id: i.id, plannedSec: i.plannedSec ?? null }))
  const planned = totalPlannedSec(items)
  const drift = driftSec(items, c, now)
  const end = expectedEnd(items, c, now)
  const cur = c.currentId !== null ? p.items.find((i) => i.id === c.currentId) ?? null : null
  const spent = cur ? spentOn(c, cur.id, now) : 0
  const target = cur?.plannedSec ? cur.plannedSec * 1000 : 0
  const ratio = target ? spent / target : 0
  const tone = !target ? 'text-ink' : ratio >= 1 ? 'text-live' : ratio >= 0.85 ? 'text-warn' : 'text-ok'
  const bar = !target ? 'bg-muted' : ratio >= 1 ? 'bg-live' : ratio >= 0.85 ? 'bg-warn' : 'bg-ok'
  const driftTone = drift === null ? '' : drift > 120 ? 'bg-live/15 text-live' : drift > 30 ? 'bg-warn/15 text-warn' : 'bg-ok/15 text-ok'
  return (
    <section aria-label="Service clock" data-rehearsal-clock={rehearsal || undefined} className="flex flex-col gap-2 border-b border-line px-3 py-2.5">
      <div className="flex items-center gap-3">
        <div className="flex items-baseline gap-1.5"><Clock3 size={14} aria-hidden className="self-center text-muted" /><span className="text-lg font-bold tabular-nums text-ink">{time(now)}</span></div>
        <div className="ml-auto flex items-center gap-1.5">
          {c.startedAt
            ? <span data-service-elapsed className={`flex items-center gap-1 text-sm font-semibold tabular-nums ${ended ? 'text-muted' : 'text-ink'}`} title={ended ? 'The service ended (End Live). The next Go Live starts a new service clock.' : 'Time since the service started'}>{ended ? <Flag size={13} aria-hidden /> : <Timer size={14} aria-hidden className="text-muted" />}{ended ? 'Ended · ' : ''}{fmtClockDuration(serviceElapsedMs(c, now) ?? 0)}</span>
            : <button onClick={() => start(p.id)} className="flex items-center gap-1 rounded-lg border border-line px-2 py-1 text-xs text-ink hover:border-muted" title="Start the service clock now (it also starts by itself with the first Go Live)"><Play size={12} aria-hidden /> Start</button>}
          {ended && <button onClick={() => resume(p.id)} className="rounded-md px-1.5 py-0.5 text-[11px] text-muted underline hover:text-ink" title="Carry on with the same service clock (End Live was a mistake)">Resume</button>}
          {c.startedAt && <button onClick={() => reset(p.id)} aria-label="Reset the service clock" title="Reset the service clock" className="grid h-6 w-6 place-items-center rounded-md text-muted hover:bg-raised hover:text-ink"><RotateCcw size={13} /></button>}
        </div>
      </div>
      {rehearsal && <p className="text-[11px] font-semibold text-warn">Rehearsal time. {serviceRuns && service !== null ? `The service clock goes on: ${fmtClockDuration(service)}.` : 'The service clock is not touched.'}</p>}
      {drift !== null && <div className={`self-start rounded-full px-2 py-0.5 text-[11px] font-semibold ${driftTone}`}>{driftText(drift)}</div>}
      {cur && (
        <div className="flex flex-col gap-1">
          <div className="flex items-baseline gap-2 text-xs">
            <span className="min-w-0 flex-1 truncate text-muted">{cur.title}</span>
            <span className={`shrink-0 font-semibold tabular-nums ${tone}`}>{fmtClockDuration(spent)}{target ? ` / ${fmtClockDuration(target)}` : ''}</span>
          </div>
          {target > 0 && <div className="h-1.5 overflow-hidden rounded-full bg-raised"><div className={`h-full rounded-full transition-[width] duration-700 ${bar}`} style={{ width: `${Math.min(100, ratio * 100)}%` }} /></div>}
          {target > 0 && ratio >= 1 && <span role="status" className="text-[11px] font-semibold text-live">{fmtMinutes(Math.max(60, (spent - target) / 1000))} over</span>}
        </div>
      )}
      <StartLine playlistId={p.id} serviceDate={p.serviceDate} now={now} />
      <NextScheduled />
      <div className="flex items-center gap-2 text-[11px] text-muted">
        <ListOrdered size={12} aria-hidden />
        {planned ? <span>Planned {fmtMinutes(planned)}{end ? ` · ends about ${time(end)}` : ''}</span> : <span>Set planned minutes per item (details on the right) to see ahead / behind.</span>}
      </div>
    </section>
  )
}

/** "Starts 10:00 · countdown by itself at 9:55", with the switch for the automatic countdown (round 40). */
function StartLine({ playlistId, serviceDate, now }: { playlistId: number; serviceDate: string | null; now: number }) {
  const time = useOperator((s) => s.settings.serviceStarts?.[playlistId])
  const auto = useOperator((s) => s.settings.autoCountdown !== false)
  const countdown = useOperator((s) => s.settings.countdown)
  const saveSetting = useOperator((s) => s.saveSetting)
  if (!time) return null
  const at = serviceStartsAt(serviceDate, time, now)
  const lead = at !== null ? new Date(at - countdownLeadMs(countdown)).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : null
  return (
    <div data-service-start-line className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted">
      <AlarmClock size={12} aria-hidden />
      <span>Starts {time}{at === null ? ' (on its date)' : at > now ? ` · in ${fmtClockDuration(at - now)}` : ''}</span>
      <label className="ml-auto flex items-center gap-1" title="Start the countdown by itself so it reaches zero at the start time, and start the service clock at it">
        <input type="checkbox" checked={auto} onChange={(e) => void saveSetting('autoCountdown', e.target.checked)} />
        Countdown{auto && lead && at !== null && at > now ? ` at ${lead}` : ' by itself'}
      </label>
    </div>
  )
}

/** Keys that cannot be item or slide hotkeys: the app's own shortcuts and the reserved keys. */
export function takenKeys(shortcuts: Record<string, string[]>): Set<string> {
  const b = resolveBindings(shortcuts)
  return new Set([...Object.values(b).flat(), ...RESERVED_KEYS])
}

/** Records one key press as a hotkey (letters, digits, F-keys, with Shift / Alt / Ctrl). */
export function HotkeyInput({ value, onChange, label, taken }: { value: string | null; onChange: (k: string | null) => void; label: string; taken: Set<string> }) {
  const [listening, setListening] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <button type="button" aria-label={label} onClick={() => { setListening(true); setError(null) }} onBlur={() => setListening(false)}
          onKeyDown={(e) => {
            if (!listening) return
            e.preventDefault(); e.stopPropagation()
            if (e.key === 'Escape') { setListening(false); return }
            if (e.key === 'Backspace' || e.key === 'Delete') { onChange(null); setListening(false); setError(null); return }
            if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return
            const k = normalizeCombo([e.ctrlKey || e.metaKey ? 'Ctrl' : '', e.altKey ? 'Alt' : '', e.shiftKey ? 'Shift' : '', e.key.length === 1 ? e.key.toUpperCase() : e.key].filter(Boolean).join('+'))
            if (!k) { setError('Use a letter, a digit or F1–F12, with Shift, Alt or Ctrl if you like.'); return }
            if (taken.has(k)) { setError(`${k} is already a shortcut of the app. Try another key, or add Shift or Alt.`); return }
            onChange(k); setListening(false); setError(null)
          }}
          className={`flex h-8 min-w-[110px] items-center justify-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold ${listening ? 'border-preview bg-preview/10 text-preview' : 'border-line bg-base text-ink hover:border-muted'}`}>
          <Keyboard size={13} aria-hidden />{listening ? 'Press a key…' : value ?? 'Set a key'}
        </button>
        {value && !listening && <button type="button" onClick={() => onChange(null)} className="text-xs text-muted underline hover:text-ink">Remove</button>}
      </div>
      {error && <span role="alert" className="text-[11px] text-warn">{error}</span>}
    </div>
  )
}

/** Planned time, hotkey and (for songs) arrangement of a service item: in the item's details on the right. */
export function ItemTimingFields({ item }: { item: PlaylistItem }) {
  const patchItem = useOperator((s) => s.patchItem)
  const shortcuts = useOperator((s) => s.settings.shortcuts)
  const taken = useMemo(() => takenKeys(shortcuts), [shortcuts])
  const [min, setMin] = useState(item.plannedSec ? String(Math.round(item.plannedSec / 6) / 10) : '')
  useEffect(() => setMin(item.plannedSec ? String(Math.round(item.plannedSec / 6) / 10) : ''), [item.id, item.plannedSec])
  const commit = () => { const v = Number(min.replace(',', '.')); const sec = min.trim() === '' || !(v > 0) ? null : Math.min(360 * 60, Math.round(v * 60)); if (sec !== (item.plannedSec ?? null)) patchItem(item.id, { plannedSec: sec }) }
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-line bg-base/40 p-3">
      <label className="flex items-center justify-between gap-2 text-xs text-muted"><span className="flex items-center gap-1.5"><AlarmClock size={13} aria-hidden /> Planned time</span>
        <span className="flex items-center gap-1.5"><input value={min} inputMode="decimal" aria-label="Planned minutes" placeholder="–" onChange={(e) => setMin(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
          className="h-8 w-16 rounded-lg border border-line bg-base px-2 text-right text-sm tabular-nums text-ink" /> min</span>
      </label>
      <div className="flex items-center justify-between gap-2 text-xs text-muted"><span className="flex items-center gap-1.5"><Keyboard size={13} aria-hidden /> Hotkey</span>
        <HotkeyInput value={item.hotkey ?? null} taken={taken} label="Hotkey for this item" onChange={(k) => patchItem(item.id, { hotkey: k })} />
      </div>
      {item.hotkey && <p className="text-[11px] text-muted">Press {item.hotkey} anywhere (not while typing) to put this item’s first slide on screen.</p>}
      {item.type === 'song' && !item.missing && (
        <label className="flex items-center justify-between gap-2 text-xs text-muted">Arrangement
          <select value={item.arrangement?.id ?? ''} onChange={(e) => patchItem(item.id, { arrangement: e.target.value || null })} className="h-8 max-w-[170px] rounded-lg border border-line bg-base px-2 text-xs text-ink">
            <option value="">As written</option>
            {(item.arrangements ?? []).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </label>
      )}
      {item.type === 'song' && !item.missing && !(item.arrangements ?? []).length && <p className="text-[11px] text-muted">Make arrangements in Songs (Arrangement above the slides), then choose one here.</p>}
      {item.arrangement && <p className="font-mono text-[11px] text-muted">{item.arrangement.short}</p>}
    </div>
  )
}
