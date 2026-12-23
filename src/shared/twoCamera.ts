/**
 * Round 152 (user: "Equal with two cameras: only after measuring CPU on the church PC, since it means running two cameras at
 * once"). The two-camera check (Settings › Camera) opens one named camera, then two at once, on this computer, and measures how
 * many pictures a second each camera really delivers and how busy the processor is. "Equal" can show a second camera only after
 * the check has run here and did not fail; the result is kept, with the date, so it can be read again and run again.
 */
export type TwoCameraVerdict = 'ok' | 'warn' | 'bad'
export interface TwoCameraCheck {
  at: number // when it ran (ms since 1970)
  cameras: string[] // the two camera names
  asked: number // the frame rate asked (Settings › Camera)
  fpsOne: number // pictures a second from the first camera alone
  fps1: number // with both open: the first camera
  fps2: number // with both open: the second camera
  cpuOne: number // LeurCast's processor use (% of the whole computer) with one camera
  cpuTwo: number // the same with both cameras
  sysTwo: number // the whole computer's processor use with both cameras
  verdict: TwoCameraVerdict
}

/**
 * Smooth: with both open, each camera keeps at least 85% of its full rate and the computer stays under 75% busy. Usable with care: at
 * least 60% and under 90%. Otherwise not recommended on this computer (the stream itself also needs the processor). The full rate is
 * the rate asked, or what the first camera delivers alone if that is lower (a camera that only does 25 a second is not slowed down
 * by the second one).
 */
export function twoCameraVerdict(m: { asked: number; fps1: number; fps2: number; sysTwo: number; fpsOne?: number }): TwoCameraVerdict {
  const asked = m.asked > 0 ? m.asked : 30
  const full = m.fpsOne && m.fpsOne > 0 ? Math.min(asked, m.fpsOne) : asked
  const low = Math.min(m.fps1, m.fps2) / full
  if (low >= 0.85 && m.sysTwo < 75) return 'ok'
  if (low >= 0.6 && m.sysTwo < 90) return 'warn'
  return 'bad'
}

const num = (v: unknown, lo: number, hi: number): boolean => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi
export function isTwoCameraCheck(x: unknown): x is TwoCameraCheck {
  if (typeof x !== 'object' || x === null) return false
  const c = x as Record<string, unknown>
  return num(c.at, 0, 1e15) && Array.isArray(c.cameras) && c.cameras.length === 2 && c.cameras.every((n) => typeof n === 'string' && n.length <= 40) &&
    num(c.asked, 1, 120) && num(c.fpsOne, 0, 240) && num(c.fps1, 0, 240) && num(c.fps2, 0, 240) && num(c.cpuOne, 0, 100) && num(c.cpuTwo, 0, 100) && num(c.sysTwo, 0, 100) &&
    (c.verdict === 'ok' || c.verdict === 'warn' || c.verdict === 'bad')
}

/** Whether "equal" may offer a second camera on this computer. */
export const twoCamerasAllowed = (c: TwoCameraCheck | null | undefined): boolean => !!c && c.verdict !== 'bad'

export function twoCameraSummary(c: TwoCameraCheck): string {
  const when = new Date(c.at).toLocaleDateString()
  const head = c.verdict === 'ok' ? 'Smooth on this computer' : c.verdict === 'warn' ? 'Usable with care on this computer' : 'Not recommended on this computer'
  return `${head} (checked ${when} with ${c.cameras.join(' and ')}): one camera ${c.fpsOne}/s; both open ${c.fps1}/s and ${c.fps2}/s of ${c.asked} asked; LeurCast used ${c.cpuOne}% of the processor with one camera and ${c.cpuTwo}% with two; the computer was ${c.sysTwo}% busy.`
}
