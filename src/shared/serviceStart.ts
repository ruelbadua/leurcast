/**
 * Round 40: the service's start time. Each service (playlist) can have a "Starts at" time; on the service's date (or today, for a
 * service without a date) LeurCast starts the countdown by itself so it reaches zero exactly at the start, and starts the service
 * clock at that minute. The same numbers go to the phones, with the computer's clock, so every screen shows the same time.
 */
import type { ItemPlan } from './serviceTiming'
import type { CountdownScreen } from './types'

export const isHhmm = (v: unknown): v is string => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v)

/** Service id → "HH:MM". */
export type ServiceStarts = Record<string, string>
export const isServiceStarts = (v: unknown): v is ServiceStarts =>
  typeof v === 'object' && v !== null && !Array.isArray(v) && Object.keys(v).length <= 500 &&
  Object.entries(v as Record<string, unknown>).every(([k, t]) => /^\d{1,12}$/.test(k) && isHhmm(t))

const ymd = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** When the service starts (ms), or null: no start time, or the service is on another day. */
export function serviceStartsAt(serviceDate: string | null, time: string | undefined, now: number): number | null {
  if (!isHhmm(time)) return null
  const today = new Date(now)
  if (serviceDate && serviceDate !== ymd(today)) return null
  return new Date(today.getFullYear(), today.getMonth(), today.getDate(), Number(time.slice(0, 2)), Number(time.slice(3))).getTime()
}

/** How long before the start the countdown goes up: its own length for a countdown of so many minutes, otherwise five minutes. */
export const countdownLeadMs = (c: Pick<CountdownScreen, 'mode' | 'durationSec'>): number =>
  c.mode === 'duration' ? Math.max(10, c.durationSec) * 1000 : 5 * 60_000

export type StartStep = 'countdown' | 'clock' | null
/**
 * What to do now for a service that starts at `startsAt`: start the countdown (in the lead time before the start), start the
 * service clock (from the start for up to two hours after it), or nothing. `done` is what was already done for this start.
 */
export function startStep(startsAt: number | null, leadMs: number, now: number, done: { countdown: boolean; clock: boolean }, clockRunning: boolean): StartStep {
  if (startsAt === null) return null
  if (now >= startsAt - leadMs && now < startsAt - 1000) return done.countdown ? null : 'countdown'
  if (now >= startsAt && now < startsAt + 2 * 3600_000 && !done.clock && !clockRunning) return 'clock'
  return null
}

/** When to say the countdown was started, so a countdown of so many minutes started late still reaches zero at the start. */
export const countdownStartedAt = (startsAt: number, c: Pick<CountdownScreen, 'mode' | 'durationSec'>): number | undefined =>
  c.mode === 'duration' ? startsAt - c.durationSec * 1000 : undefined

/** The service clock as phones get it. Times are this computer's; `serverNow` lets a phone allow for its own clock being off. */
export interface RemoteService {
  name: string
  startsAt: number | null // the planned start today (ms), if set
  startedAt: number | null // when the service clock started
  endedAt: number | null // End Live: the time stands still
  /** Round 205: the item on screen and its planned time (null: none planned, or nothing on screen). */
  item?: (ItemPlan & { title: string }) | null
  rehearsal?: true // Round 227: the times are those of the rehearsal
  serverNow: number
}
export const NO_SERVICE: RemoteService = { name: '', startsAt: null, startedAt: null, endedAt: null, serverNow: 0 }

export function isRemoteServiceInput(v: unknown): v is Omit<RemoteService, 'serverNow'> {
  if (typeof v !== 'object' || v === null) return false
  const o = v as Record<string, unknown>
  const t = (x: unknown) => x === null || (typeof x === 'number' && Number.isFinite(x) && x >= 0)
  const i = o.item as Record<string, unknown> | null | undefined
  if (i !== undefined && i !== null && !(typeof i === 'object' && typeof i.title === 'string' && i.title.length <= 200 && i.totalMs !== null && t(i.totalMs) && i.spentMs !== null && t(i.spentMs) && t(i.since))) return false
  if (o.rehearsal !== undefined && o.rehearsal !== true) return false
  return typeof o.name === 'string' && o.name.length <= 200 && t(o.startsAt) && t(o.startedAt) && t(o.endedAt)
}

/** "1:05:09" since the start (standing still once ended), or "" before the service starts. */
export function elapsedText(s: Pick<RemoteService, 'startedAt' | 'endedAt'>, now: number): string {
  if (s.startedAt === null) return ''
  const t = Math.max(0, Math.floor(((s.endedAt ?? now) - s.startedAt) / 1000))
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = t % 60
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`
}
