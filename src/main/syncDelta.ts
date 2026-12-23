/**
 * Round 157: lighter sync for phones and technician desks. Instead of the whole state four times a second, a page that asks for
 * it (`&d=1` on its event address) gets the whole state once when it connects and then only the top-level parts that changed
 * ("event: patch"). A part that is gone is sent as null. The whole state is still sent every minute, so a page can never drift.
 *
 * A desk's extras (stream health, the main computer's load) change all the time while streaming; when nothing else changed they
 * are sent at most once a second instead of four times.
 *
 * Pages that do not ask (a phone page left open from an older version) get the whole state as before.
 */

/** One part of the state: the text it is compared by, and the text that is sent (different only for the service clock). */
export interface Part { c: string; j: string }
export type Parts = Map<string, Part>

/** Every SSE client that asked for patches keeps what it was last sent, part by part. */
export interface DeltaMemo { sent: Map<string, string>; fullAt: number; deskAt: number }

export const FULL_EVERY_MS = 60_000
export const DESK_QUIET_MS = 1000

/** The parts of one object, in its own order, leaving out what JSON leaves out (undefined). */
export function partsOf(obj: Record<string, unknown>, cmp?: (key: string, value: unknown) => string | null): Parts {
  const out: Parts = new Map()
  for (const k of Object.keys(obj)) {
    const v = obj[k]
    if (v === undefined || typeof v === 'function') continue
    const j = JSON.stringify(v)
    const c = cmp?.(k, v) ?? j
    out.set(k, { c, j })
  }
  return out
}

/** The JSON object of the given parts, as JSON.stringify would write it. */
export function joinParts(...all: Parts[]): string {
  const items: string[] = []
  for (const parts of all) for (const [k, p] of parts) items.push(`${JSON.stringify(k)}:${p.j}`)
  return `{${items.join(',')}}`
}

/** A new memo for a client just sent the whole state. */
export function memoOf(now: number, ...all: Parts[]): DeltaMemo {
  const sent = new Map<string, string>()
  for (const parts of all) for (const [k, p] of parts) sent.set(k, p.c)
  return { sent, fullAt: now, deskAt: now }
}

/**
 * What to send a client now: null (nothing, or only the desk's extras again within a second), { full: true } (the whole state is
 * due) or { patch } (the JSON object of the parts that changed; a part that is gone is null). The memo is brought up to date
 * for whatever is returned.
 */
export function nextSend(memo: DeltaMemo, now: number, ...all: Parts[]): { full: true } | { patch: string } | null {
  const next = new Map<string, Part>()
  for (const parts of all) for (const [k, p] of parts) next.set(k, p)
  if (now - memo.fullAt >= FULL_EVERY_MS) {
    memo.sent = new Map([...next].map(([k, p]) => [k, p.c])); memo.fullAt = now; memo.deskAt = now
    return { full: true }
  }
  const changed: string[] = []
  for (const [k, p] of next) if (memo.sent.get(k) !== p.c) changed.push(k)
  for (const k of memo.sent.keys()) if (!next.has(k)) changed.push(k)
  if (changed.length === 0) return null
  if (changed.length === 1 && changed[0] === 'desk' && now - memo.deskAt < DESK_QUIET_MS) return null
  const items: string[] = []
  for (const k of changed) {
    const p = next.get(k)
    items.push(`${JSON.stringify(k)}:${p ? p.j : 'null'}`)
    if (p) memo.sent.set(k, p.c); else memo.sent.delete(k)
  }
  if (changed.includes('desk')) memo.deskAt = now
  return { patch: `{${items.join(',')}}` }
}
