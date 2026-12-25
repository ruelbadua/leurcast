/**
 * Round 172: where OBS loses frames, for LeurCast's log. OBS counts them in three places, and each has its own cause:
 *  - network: frames the stream's connection could not take in time (GetStreamStatus);
 *  - encoder: frames the encoder had no time for (GetStats, "skipped frames due to encoding lag");
 *  - graphics: frames OBS itself drew too late (GetStats, "frames missed due to rendering lag").
 * The first is counted per stream, the other two since OBS started, so only what was added while watching counts.
 */
export interface ObsCounts {
  streaming: boolean
  recording: boolean
  network: number; networkTotal: number
  encoder: number; encoderTotal: number
  graphics: number; graphicsTotal: number
  cpu: number // percent, of OBS alone
  fps: number
}
const n = (x: unknown): number => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : 0)

/** OBS's answers to GetStats and GetStreamStatus as counts (anything missing or odd is 0). */
export function readObsCounts(stats: Record<string, unknown>, stream: Record<string, unknown>, recording: boolean): ObsCounts {
  return {
    streaming: stream.outputActive === true, recording,
    network: n(stream.outputSkippedFrames), networkTotal: n(stream.outputTotalFrames),
    encoder: n(stats.outputSkippedFrames), encoderTotal: n(stats.outputTotalFrames),
    graphics: n(stats.renderSkippedFrames), graphicsTotal: n(stats.renderTotalFrames),
    cpu: n(stats.cpuUsage), fps: n(stats.activeFps)
  }
}

const KEYS = ['network', 'networkTotal', 'encoder', 'encoderTotal', 'graphics', 'graphicsTotal'] as const
type Sums = Record<(typeof KEYS)[number], number>
const zero = (): Sums => ({ network: 0, networkTotal: 0, encoder: 0, encoderTotal: 0, graphics: 0, graphicsTotal: 0 })
const pct = (a: number, b: number): string => (b > 0 ? `${((a / b) * 100).toFixed(1)}%` : '0.0%')
const part = (name: string, a: number, b: number): string => `${name} ${a} of ${b} (${pct(a, b)})`
const line = (s: Sums): string => [part('network', s.network, s.networkTotal), part('encoder', s.encoder, s.encoderTotal), part('graphics', s.graphics, s.graphicsTotal)].join(', ')

const ADVICE = {
  network: "mostly the network: the connection from OBS's computer to the streaming service",
  encoder: "mostly the encoder: OBS's computer could not encode in time (its processor or graphics card is busy, or the encoder preset is too heavy)",
  graphics: "mostly the graphics: OBS drew its picture too late (its graphics card is busy)"
}
/** The place most frames were lost, in words ('' when none were). */
export function obsDropCause(s: Pick<Sums, 'network' | 'encoder' | 'graphics'>): string {
  const top = (['network', 'encoder', 'graphics'] as const).reduce((a, b) => (s[b] > s[a] ? b : a))
  return s[top] > 0 ? ADVICE[top] : ''
}

export const OBS_DROPS_EVERY_MS = 60_000

/** Fed with OBS's counts every few seconds; returns the lines for the log (at most one a minute, only when frames were lost, and one at the end). */
export class ObsDropWatch {
  private last: ObsCounts | null = null
  private minute = zero()
  private all = zero()
  private since = 0
  private started = 0

  add(c: ObsCounts, now: number): string[] {
    const on = c.streaming || c.recording
    const prev = this.last
    if (!prev) {
      if (!on) return []
      this.last = c; this.minute = zero(); this.all = zero(); this.since = this.started = now
      return []
    }
    for (const k of KEYS) {
      // A counter that went back started again (a new stream, OBS restarted): what it shows now is new.
      const d = c[k] >= prev[k] ? c[k] - prev[k] : c[k]
      this.minute[k] += d; this.all[k] += d
    }
    this.last = c
    const out: string[] = []
    if (!on) { out.push(...this.end(now)); return out }
    if (now - this.since >= OBS_DROPS_EVERY_MS) {
      const cause = obsDropCause(this.minute)
      if (cause) out.push(`OBS lost frames, last ${Math.round((now - this.since) / 1000)} s: ${line(this.minute)}; ${cause}. OBS uses ${Math.round(c.cpu)}% of its computer's processor, ${Math.round(c.fps)} pictures a second`)
      this.minute = zero(); this.since = now
    }
    return out
  }

  /** The stream and recording ended, or OBS went away: the whole time in one line. */
  end(now: number): string[] {
    if (!this.last) return []
    this.last = null
    const s = Math.round((now - this.started) / 1000)
    const cause = obsDropCause(this.all)
    return [`OBS stream or recording ended after ${Math.floor(s / 60)} min ${s % 60} s: ${cause ? `lost frames: ${line(this.all)}; ${cause}` : `no lost frames (${this.all.graphicsTotal} drawn)`}`]
  }
}
