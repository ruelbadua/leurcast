import { MicLevel } from './micWatch'

/**
 * Round 175: how loud video sound, music and camera sound go into the stream (after their level and mute in the mixer), for the
 * technician desk. The page that draws the stream sends `LCLEVEL video,music,camera` (whole dBFS, -99 for silence) through its
 * status line a few times a second; the video's sound that LeurCast adds itself is measured where it is added. Only read, never changed.
 */
export interface SourceLevels { video: number | null; music: number | null; camera: number | null }
export const NO_LEVELS: SourceLevels = { video: null, music: null, camera: null }

export function parseLevels(line: string): [number, number, number] | null {
  const m = /^LCLEVEL (-?\d{1,3}),(-?\d{1,3}),(-?\d{1,3})$/.exec(line)
  if (!m) return null
  const v = [Number(m[1]), Number(m[2]), Number(m[3])]
  return v.every((x) => x >= -99 && x <= 40) ? (v as [number, number, number]) : null
}

/** A peak (0..1) in whole dBFS, -99 for silence. */
export const dbOf = (peak: number): number => (peak > 0.00002 ? Math.max(-99, Math.round(20 * Math.log10(peak))) : -99)

export class SourceLevelStore {
  private v = new MicLevel(); private m = new MicLevel(); private c = new MicLevel()
  constructor(private readonly now: () => number = Date.now) {}
  /** Takes a status line; true when it was a level report (it is then not a line for the log). */
  take(line: string): boolean {
    if (!line.startsWith('LCLEVEL ')) return false
    const l = parseLevels(line)
    if (l) { const t = this.now(); this.v.feed(l[0], t); this.m.feed(l[1], t); this.c.feed(l[2], t) }
    return true
  }
  /** The video sound LeurCast put into the stream itself, as a peak (0..1). */
  video(peak: number): void { this.v.feed(dbOf(peak), this.now()) }
  /** The levels now; null for all of them while nothing runs. */
  read(running: boolean): SourceLevels {
    if (!running) return NO_LEVELS
    const t = this.now()
    return { video: this.v.read(t) ?? -99, music: this.m.read(t) ?? -99, camera: this.c.read(t) ?? -99 }
  }
}
