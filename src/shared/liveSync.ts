import { TARGET_MS } from './appAudio'

/**
 * Round 178: lip sync of the camera and the microphone, in the stream, the program feed for OBS and vMix, and recordings.
 *
 * Everything LeurCast sends is placed on one timeline, by the moment (this computer's clock) it happened. Two things were not:
 *  1. The microphone. ffmpeg opens it first and waits for its first piece of sound (50 ms, or 500 ms with a driver that keeps its own
 *     size) before it connects to LeurCast's own sound, and then counts both from 0. The microphone was that much too late, so the
 *     picture was ahead of it (measured with LeurCast's own ffmpeg commands: 48 ms and 500 ms), different for each device and start.
 *  2. The picture followed how much of LeurCast's own sound was waiting (0-300 ms, always moving), which the microphone does not go
 *     through: picture and microphone moved against each other during a stream.
 * Now LeurCast's sound begins, on the timeline, when the microphone's did (micLead); the picture's place no longer moves with the
 * waiting sound (SOUND_WAIT_MS); and the microphone waits exactly that long as well (micWait).
 */
export const PAGE_WAIT_MS = 20 // the stream page's sound tap (WORKLET_SOUND_DELAY_MS)
/** How long LeurCast's own sound takes from the page to its place on the timeline: what the buffer is kept at, and the page's tap. */
export const SOUND_WAIT_MS = TARGET_MS + PAGE_WAIT_MS

export const MIN_MIC_DELAY_MS = -200 // the microphone can only be moved earlier by what it waits anyway
/** The microphone's wait (adelay) for a manual setting of `ms` (+ later, - earlier). `page`: LeurCast's own sound is in the mix. */
export const micWait = (ms: number, page: boolean): number => Math.max(0, Math.round((page ? SOUND_WAIT_MS : 0) + ms))

export interface MicLead { leadMs: number; how: 'clock' | 'block' }
const USUAL_BLOCK = 50 // audioInputArgs asks for 50 ms pieces
const DRIVER_BLOCK = 500 // DirectShow's usual size, when the driver refuses
/**
 * How long before `connected` the microphone's first sample was heard, from what ffmpeg printed about it ("Input #1, dshow, from …
 * start: 12345.678"). PulseAudio stamps the sound with the time of day; DirectShow with the system clock Windows counts from its start
 * (`tick`, process.hrtime). A stamp that is not on either clock, or that says less than one piece of sound (some drivers do not stamp
 * their first piece, and ffmpeg then takes the moment it arrived), counts as one piece. null: the microphone is not open yet.
 */
export function micLead(log: string, connected: { wallMs: number; tickMs: number }): MicLead | null {
  const m = /Input #\d+, (dshow|pulse|avfoundation|alsa),[\s\S]*?start: (-?[\d.]+)/.exec(log)
  if (!m) return null
  const block = m[1] === 'dshow' ? (/unable to set audio buffer size/i.test(log) ? DRIVER_BLOCK : USUAL_BLOCK) : 0
  const at = Number(m[2]) * 1000
  for (const now of [connected.wallMs, connected.tickMs]) {
    const d = now - at
    if (d >= -20 && d < 3000) return { leadMs: Math.round(Math.max(block, d, 0)), how: 'clock' }
  }
  return { leadMs: block || USUAL_BLOCK, how: 'block' }
}

/** What the stream page says about its camera, every few seconds: `LCCAM {"on":1,"ms":84,"fps":30}`. */
export const CAM_NOTE = 'LCCAM '
export interface CameraNote { on: boolean; ms: number; fps: number }
export function parseCameraNote(line: string): CameraNote | null {
  if (!line.startsWith(CAM_NOTE)) return null
  try {
    const o = JSON.parse(line.slice(CAM_NOTE.length)) as Record<string, unknown>
    const ms = Number(o.ms), fps = Number(o.fps)
    return Number.isFinite(ms) && Number.isFinite(fps) && ms >= 0 && ms <= 2000 && fps >= 0 && fps <= 240 ? { on: o.on === 1, ms, fps } : null
  } catch { return null }
}

export const MAX_CAMERA_MS = 500
/**
 * The camera's delay: how long after it happened a picture is on the stream page. The page measures from the camera's picture arriving
 * at the computer to it being shown; the time inside the camera (exposing and sending one picture) cannot be measured from here and
 * is taken as one picture. The figure is a middle of several readings and only moves for a real change (over 15 ms), slowly
 * (40 ms a second, 100 when it is far off), so the picture never jumps. While no camera is shown there is nothing to match and it goes back to 0.
 */
export class CameraDelay {
  private seen: number[] = []
  private target = 0
  private cur = 0
  private at = -1
  measured: { ms: number; fps: number } | null = null
  feed(n: CameraNote): void {
    if (!n.on) { this.seen = []; this.target = 0; this.measured = null; return }
    this.seen.push(n.ms + (n.fps > 0 ? Math.min(100, 1000 / n.fps) : 33))
    if (this.seen.length > 5) this.seen.shift()
    const s = [...this.seen].sort((a, b) => a - b), mid = Math.min(MAX_CAMERA_MS, s[s.length >> 1])
    this.measured = { ms: Math.round(mid), fps: n.fps }
    if (Math.abs(mid - this.target) > 15) this.target = Math.round(mid)
  }
  /** What the picture is moved by now. */
  value(now: number): number {
    const dt = this.at < 0 ? Infinity : Math.max(0, now - this.at)
    this.at = now
    const step = dt * (Math.abs(this.target - this.cur) > 60 ? 0.1 : 0.04)
    this.cur += Math.max(-step, Math.min(step, this.target - this.cur)) || 0
    return Math.round(this.cur)
  }
  reset(): void { this.at = -1; this.cur = 0; this.seen = []; this.target = 0; this.measured = null }
}

/** For the Lip sync panel, the log and the report. */
export interface LiveSyncStatus {
  /** Automatic correction is on. */
  auto: boolean
  running: 'stream' | 'recording' | null
  camera: { ms: number; fps: number } | null
  /** What the picture is moved by at this moment. */
  appliedMs: number
  mic: MicLead | null
  /** The manual setting (+ microphone later). */
  manualMs: number
  /** The last check of a playing video on the stream itself: + the picture ahead. */
  video: { ms: number; at: number } | null
}
