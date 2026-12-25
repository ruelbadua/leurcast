/**
 * Round 167: which moving pictures LeurCast's own stream window shows, and whether each plays its made video or is drawn. The
 * stream page sends `LCLOOP {"v":[ids],"d":[ids]}` through its status line when that changes and every 10 s; the System page
 * shows it ("Loop on stream: video / drawn").
 */
export interface LoopReport { video: string[]; drawn: string[] }

const LOOP_ID = /^(svg-[a-z0-9-]{1,60}|u-[a-z0-9]{4,24})$/
const ids = (x: unknown): string[] | null => (Array.isArray(x) && x.length <= 8 && x.every((i) => typeof i === 'string' && LOOP_ID.test(i)) ? [...(x as string[])] : null)

/** The report in a status line, or null when the line is not one (or is not well formed). */
export function parseLoopReport(line: string): LoopReport | null {
  if (!line.startsWith('LCLOOP ') || line.length > 1200) return null
  let j: unknown
  try { j = JSON.parse(line.slice(7)) } catch { return null }
  if (!j || typeof j !== 'object') return null
  const v = ids((j as { v?: unknown }).v), d = ids((j as { d?: unknown }).d)
  return v && d ? { video: v, drawn: d } : null
}

/** The page reports every 10 s; a report older than this means the stream window is gone (stream and recording stopped). */
export const LOOP_REPORT_STALE_MS = 25_000

/** The newest report, kept in LeurCast's main process. */
export class LoopReportStore {
  private last: { r: LoopReport; at: number } | null = null
  constructor(private readonly now: () => number = Date.now) {}
  /** Takes a status line; true when it was a loop report (it is then not a line for the log). */
  take(line: string): boolean {
    if (!line.startsWith('LCLOOP ')) return false
    const r = parseLoopReport(line)
    if (r) this.last = { r, at: this.now() }
    return true
  }
  /** The current state, or null when no stream window has reported lately. */
  get(): LoopReport | null {
    return this.last && this.now() - this.last.at <= LOOP_REPORT_STALE_MS ? this.last.r : null
  }
}

/** One line for the System page: what the stream window does with its moving pictures now. `name` gives a loop's name. */
export function loopReportLine(r: LoopReport | null, name: (id: string) => string = (id) => id): { state: 'none' | 'video' | 'drawn' | 'mixed' | 'off'; text: string } {
  if (!r) return { state: 'off', text: 'No stream or recording is running' }
  if (!r.video.length && !r.drawn.length) return { state: 'none', text: 'No moving picture on the stream' }
  const list = (a: string[]): string => a.map(name).join(', ')
  if (!r.drawn.length) return { state: 'video', text: `Video: ${list(r.video)}` }
  if (!r.video.length) return { state: 'drawn', text: `Drawn: ${list(r.drawn)}` }
  return { state: 'mixed', text: `Video: ${list(r.video)} · Drawn: ${list(r.drawn)}` }
}
