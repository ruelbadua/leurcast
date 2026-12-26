/**
 * Round 52: errors from LeurCast's own windows (operator, audience, second screen, stage) are written to the log file, so a
 * problem during a service can be found afterwards in Settings › Application › Diagnostics. Pure, so it can be tested.
 */

export type ErrorWindow = 'operator' | 'audience' | 'output2' | 'stage' | 'extra'
export const ERROR_WINDOWS: readonly ErrorWindow[] = ['operator', 'audience', 'output2', 'stage', 'extra']

export interface RendererErrorReport { where: string; message: string; stack?: string }

const clip = (s: string, n: number): string => (s.length > n ? `${s.slice(0, n)}…` : s)
// Control characters (other than tab) would break the one-line-per-entry log, and could be used to forge entries.
// eslint-disable-next-line no-control-regex
const oneLine = (s: string): string => s.replace(/[\u0000-\u0008\u000a-\u001f\u007f]+/g, ' ').trim()

/** A tidy log line for a report from a window, or null when the report is not one. Nothing is trusted from the page. */
export function rendererErrorLine(window: ErrorWindow, raw: unknown): string | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (typeof r.message !== 'string' || !r.message.trim()) return null
  const where = typeof r.where === 'string' && /^[a-z][a-z0-9 -]{0,39}$/i.test(r.where) ? r.where : 'page'
  const stack = typeof r.stack === 'string' ? oneLine(clip(r.stack, 1500)).replace(/\s{2,}/g, ' ') : ''
  return `Window ${window} (${where}): ${oneLine(clip(r.message, 500))}${stack ? ` | ${stack}` : ''}`
}

/** Allows a few reports a minute per window, so a fault that repeats every frame cannot flood the log. */
export class ReportLimiter {
  private seen = new Map<string, number[]>()
  constructor(private perMinute = 10) {}
  allow(key: string, now = Date.now()): boolean {
    const recent = (this.seen.get(key) ?? []).filter((t) => now - t < 60_000)
    const ok = recent.length < this.perMinute
    if (ok) recent.push(now)
    this.seen.set(key, recent)
    return ok
  }
}
