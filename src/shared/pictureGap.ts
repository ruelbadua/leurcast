/**
 * Round 177: says in the log when the stream's moving picture stood still, and what the page was doing. A user's recording had the
 * camera still for 0.94 s just as a picture slide came on; "maxPaintGapMs 941" alone could not say which step took the time.
 *
 * The process that draws the stream tells it of every picture; the stream page sends short notes (GAP_NOTE) at a change of program.
 * It only counts while the page says something moves (a camera or a playing video): a still slide paints nothing, and that is right.
 */
export const GAP_NOTE = 'LCCHG '
export const GAP_MS = 500
/** Longer than this the page was still on purpose, or a larger fault has its own message. */
const GAP_MAX_MS = 15_000
/** The page's notes about the same moment arrive a little after the picture. */
const SETTLE_MS = 1_200
const EVERY_MS = 10_000

export interface GapNote { mv?: boolean; what?: string; copy?: number; all?: number; img?: [number, number]; ms?: number; busy?: number }

export function parseGapNote(t: string): GapNote | null {
  if (!t.startsWith(GAP_NOTE) || t.length > 400) return null
  try {
    const o = JSON.parse(t.slice(GAP_NOTE.length)) as Record<string, unknown> | null
    if (!o || typeof o !== 'object' || Array.isArray(o)) return null
    const n = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v) : undefined)
    const img = Array.isArray(o.img) && o.img.length === 2 && o.img.every((x) => n(x) !== undefined) ? (o.img.map((x) => n(x)) as [number, number]) : undefined
    return { mv: typeof o.mv === 'boolean' ? o.mv : undefined, what: typeof o.what === 'string' && /^[a-z ,]{1,60}$/.test(o.what) ? o.what : undefined, copy: n(o.copy), all: n(o.all), img, ms: n(o.ms), busy: n(o.busy) }
  } catch { return null }
}

export class GapWatch {
  private last = 0
  private moving = false
  private notes: { at: number; n: GapNote }[] = []
  private toldAt = -Infinity
  private gap: { from: number; to: number } | null = null

  note(n: GapNote, now: number): void {
    if (n.mv !== undefined) this.moving = n.mv
    this.notes = this.notes.filter((x) => now - x.at < 20_000).slice(-19)
    this.notes.push({ at: now, n })
  }

  /** A picture was painted. */
  paint(now: number): void {
    const was = this.last
    this.last = now
    if (!was || !this.moving || this.gap || now - was < GAP_MS || now - was > GAP_MAX_MS || now - this.toldAt < EVERY_MS) return
    // Nothing moved when the still stretch began (the note that said "moving" came at its end): not a gap.
    if (!this.movingAt(was)) return
    this.gap = { from: was, to: now }
  }
  private movingAt(t: number): boolean {
    let m: boolean | undefined
    for (const x of this.notes) if (x.n.mv !== undefined && x.at <= t) m = x.n.mv
    return m === true
  }

  /** Called about once a second: the line for the log, when there is one. */
  due(now: number): string | null {
    const g = this.gap
    if (!g || now - g.to < SETTLE_MS) return null
    this.gap = null; this.toldAt = now
    const near = this.notes.filter((x) => x.at >= g.from - 1_500 && x.at <= g.to + SETTLE_MS)
    const change = near.filter((x) => x.n.what).at(-1)?.n, img = near.filter((x) => x.n.img).at(-1)?.n
    const busy = Math.max(0, ...near.map((x) => x.n.busy ?? 0))
    const out = [`Stream picture stood still for ${((g.to - g.from) / 1000).toFixed(2)} s, ended ${((now - g.to) / 1000).toFixed(1)} s ago.`]
    out.push(change ? `Change on the page then: ${change.what} (prepared in ${change.all ?? 0} ms, of which the copy of the old picture ${change.copy ?? 0} ms).` : 'No change on the page then.')
    if (img?.img) out.push(`Picture ${img.img[0]}x${img.img[1]}, loaded in ${img.ms ?? 0} ms.`)
    out.push(busy > 0 ? `The page's own work blocked it for ${busy} ms.` : 'The page measured no long work of its own, so the camera or the graphics card is more likely.')
    return out.join(' ')
  }
}
