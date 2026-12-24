/**
 * Round 68: the speed and quality check. It draws the heavy parts of LeurCast on this computer for a few seconds each, at the
 * audience screen's size, and measures how smoothly they run (frames a second, dropped video frames, stalls). Then it says,
 * in plain words, what this computer handles well and what to change, each with a button where a setting can help.
 */

export type SpeedTestId = 'slides' | 'scene' | 'liveFull' | 'liveLight' | 'video'
export type SpeedStatus = 'good' | 'ok' | 'slow' | 'skipped'

export interface SpeedTest { id: SpeedTestId; label: string; what: string; target: number }
/** In the order they run. `target` is the frame rate that counts as perfectly smooth for that test. */
export const SPEED_TESTS: SpeedTest[] = [
  { id: 'slides', label: 'Slides on a moving background', what: 'Words over a motion loop, the most common thing on screen.', target: 60 },
  { id: 'scene', label: 'Animated countdown (drawn scene)', what: 'The Christmas countdown: many moving shapes, snow and glow.', target: 60 },
  { id: 'liveFull', label: 'Premium live countdown, Full', what: 'Nebula Swirl drawn fresh every frame with every spark.', target: 60 },
  { id: 'liveLight', label: 'Premium live countdown, Lighter', what: 'The same at 30 frames a second with fewer sparks.', target: 30 },
  { id: 'video', label: 'Video playback', what: 'A video from your media library at full size.', target: 60 }
]

export interface SpeedResult {
  id: SpeedTestId
  fps: number | null // frames a second actually drawn (null when skipped)
  worstMs?: number // the longest gap between two frames, in milliseconds (a stall the eye sees as a jerk)
  droppedPct?: number // video only: frames the computer had to skip
  status: SpeedStatus
  note?: string // why it was skipped, or what was played
  assetId?: number // Round 84: video only: the library video that was played (so the advice can make it smooth)
  /** Round 161, video only: who decoded this file, as the browser engine answers for its codec and size. */
  decode?: { by: 'graphics' | 'processor' | 'unknown'; codec: string; width: number; height: number; fps: number | null; tenBit: boolean }
  /** Round 161, video only: the audience screen was playing a video during the test (the check then competes with it). */
  alsoPlaying?: string
}

/**
 * Round 161: the MIME type the browser engine is asked about for a codec ffmpeg names (h264, hevc, vp9, av1). Profiles match what
 * such files usually are; 10-bit asks for the 10-bit profile, which graphics cards decode less often.
 */
export function decodeQueryType(codec: string, tenBit: boolean): string | null {
  switch (codec) {
    case 'h264': return tenBit ? 'video/mp4; codecs="avc1.6E0028"' : 'video/mp4; codecs="avc1.640028"'
    case 'hevc': case 'h265': return tenBit ? 'video/mp4; codecs="hvc1.2.4.L120.90"' : 'video/mp4; codecs="hvc1.1.6.L120.90"'
    case 'vp9': return tenBit ? 'video/webm; codecs="vp09.02.40.10"' : 'video/webm; codecs="vp09.00.40.08"'
    case 'av1': return tenBit ? 'video/mp4; codecs="av01.0.08M.10"' : 'video/mp4; codecs="av01.0.08M.08"'
    default: return null
  }
}

const round1 = (n: number): number => Math.round(n * 10) / 10

/** Frames a second from frame times (ms between frames), leaving out a slow start. */
export function fpsOf(frameMs: number[]): number {
  const xs = frameMs.filter((x) => x > 0 && x < 1000)
  if (!xs.length) return 0
  return round1(1000 / (xs.reduce((a, b) => a + b, 0) / xs.length))
}

/** How a frame rate and the worst stall rate against the test's target. */
export function rateFps(fps: number, target: number, worstMs = 0): Exclude<SpeedStatus, 'skipped'> {
  const r = fps / target
  // A single freeze of more than a third of a second is seen by everyone, however good the average.
  if (r >= 0.83 && worstMs < 250) return 'good' // 50 of 60, 25 of 30
  if (r >= 0.5 && worstMs < 600) return 'ok' // 30 of 60, 15 of 30: smooth enough for most eyes
  return 'slow'
}

/** Video: rated by the frames the computer had to drop. */
export function rateVideo(droppedPct: number): Exclude<SpeedStatus, 'skipped'> {
  return droppedPct <= 2 ? 'good' : droppedPct <= 8 ? 'ok' : 'slow'
}

export function result(id: SpeedTestId, frameMs: number[], extra: { droppedPct?: number; note?: string; fps?: number; assetId?: number } = {}): SpeedResult {
  const test = SPEED_TESTS.find((t) => t.id === id)!
  const fps = extra.fps ?? fpsOf(frameMs)
  const worstMs = frameMs.length ? Math.round(Math.max(...frameMs.filter((x) => x < 5000))) : 0
  let status = rateFps(fps, test.target, worstMs)
  if (extra.droppedPct !== undefined) {
    const v = rateVideo(extra.droppedPct)
    status = v === 'slow' || status === 'slow' ? 'slow' : v === 'ok' || status === 'ok' ? 'ok' : 'good'
  }
  return { id, fps, worstMs, ...(extra.droppedPct !== undefined ? { droppedPct: round1(extra.droppedPct) } : {}), status, ...(extra.note ? { note: extra.note } : {}), ...(extra.assetId !== undefined ? { assetId: extra.assetId } : {}) }
}

export const skipped = (id: SpeedTestId, note: string): SpeedResult => ({ id, fps: null, status: 'skipped', note })

/** One word for the whole computer: the worst of the tests that ran. */
export function overall(results: SpeedResult[]): Exclude<SpeedStatus, 'skipped'> | null {
  const ran = results.filter((r) => r.status !== 'skipped')
  if (!ran.length) return null
  return ran.some((r) => r.status === 'slow') ? 'slow' : ran.some((r) => r.status === 'ok') ? 'ok' : 'good'
}

export type SpeedAction =
  | { kind: 'liveCountdowns'; value: 'auto' | 'full' | 'light' }
  | { kind: 'profile'; profile: 'quality' | 'balanced' | 'saver' }
  | { kind: 'gpu'; on: true }
  | { kind: 'output'; width: number; height: number }
  | { kind: 'smoothVideo'; id: number } // Round 84: a 1080p H.264 copy of the video that dropped frames
export interface SpeedAdvice { id: string; level: 'good' | 'tip' | 'warn'; title: string; detail: string; action?: { label: string; do: SpeedAction } }

export interface SpeedContext { liveCountdowns: 'auto' | 'full' | 'light'; livePreviews: boolean; gpuEnabled: boolean; gpuAccelerated: boolean; outputWidth: number; outputHeight: number; devMode?: boolean }

/** What the results mean for this computer, most important first. */
export function speedAdvice(results: SpeedResult[], c: SpeedContext): SpeedAdvice[] {
  const by = (id: SpeedTestId): SpeedResult | undefined => results.find((r) => r.id === id)
  const st = (id: SpeedTestId): SpeedStatus => by(id)?.status ?? 'skipped'
  const out: SpeedAdvice[] = []
  const big = c.outputWidth * c.outputHeight > 1920 * 1080
  if (!c.gpuEnabled || !c.gpuAccelerated) {
    const slowAny = results.some((r) => r.status === 'slow' || r.status === 'ok')
    if (slowAny) out.push({
      id: 'gpu', level: 'warn', title: c.gpuEnabled ? 'The graphics card is not helping' : 'The graphics card is switched off',
      detail: c.gpuEnabled ? 'Everything is drawn by the processor. Update the graphics driver from the computer maker’s website, then run the check again.' : 'Turn it on (Use the graphics card, below) and restart LeurCast, then run the check again; it is usually much smoother.',
      ...(c.gpuEnabled ? {} : { action: { label: 'Use the graphics card', do: { kind: 'gpu', on: true } as SpeedAction } })
    })
  }
  if (st('slides') === 'slow') out.push({ id: 'slides', level: 'warn', title: 'Even ordinary slides stutter', detail: `Words over a moving background reached only ${by('slides')?.fps ?? 0} frames a second. Use still or video backgrounds instead of motion loops during the service${big ? ', and a 1920 × 1080 output' : ''}, and close other programs.`, ...(big ? { action: { label: 'Use 1920 × 1080', do: { kind: 'output', width: 1920, height: 1080 } as SpeedAction } } : {}) })
  const full = st('liveFull'), light = st('liveLight')
  if (full === 'good') out.push({ id: 'live', level: 'good', title: 'Premium live countdowns run smoothly in Full', detail: 'Automatic is right for this computer: it stays in Full.', ...(c.liveCountdowns === 'light' ? { action: { label: 'Use Automatic', do: { kind: 'liveCountdowns', value: 'auto' } as SpeedAction } } : {}) })
  else if (full !== 'skipped' && (light === 'good' || light === 'ok')) out.push({ id: 'live', level: 'tip', title: 'Use Lighter for premium live countdowns', detail: `Full reached ${by('liveFull')?.fps ?? 0} frames a second here; Lighter runs smoothly at ${by('liveLight')?.fps ?? 0}. Automatic would switch by itself after a few seconds, Lighter starts that way.`, ...(c.liveCountdowns !== 'light' ? { action: { label: 'Use Lighter', do: { kind: 'liveCountdowns', value: 'light' } as SpeedAction } } : {}) })
  else if (light === 'slow') out.push({ id: 'live', level: 'warn', title: 'Avoid the premium live countdowns on this computer', detail: 'Even Lighter stutters. The photo designs and the drawn scenes (or a plain countdown) look good and cost far less.' })
  if (st('scene') === 'slow') out.push({ id: 'scene', level: 'tip', title: 'Animated countdown scenes are heavy here', detail: `The Christmas scene reached ${by('scene')?.fps ?? 0} frames a second. Prefer the Modern designs or the photo designs, and keep previews still while it runs.`, ...(c.livePreviews ? { action: { label: 'Use the Light profile', do: { kind: 'profile', profile: 'saver' } as SpeedAction } } : {}) })
  const v = by('video')
  const smooth = v?.assetId !== undefined ? { action: { label: 'Make this video play smoothly', do: { kind: 'smoothVideo', id: v.assetId } as SpeedAction } } : {}
  // Round 161: the two causes the result itself can name: the processor decoding the file, and a second video at the same time.
  if (v?.decode?.by === 'processor' && v.status !== 'good') {
    const d = v.decode, what = `${d.codec.toUpperCase()}${d.tenBit ? ' 10-bit' : ''} ${d.width} × ${d.height}${d.fps ? ` at ${Math.round(d.fps)} fps` : ''}`
    out.push({ id: 'decode', level: 'warn', title: 'This video is decoded by the processor, not the graphics card', detail: `The file is ${what}; this computer’s graphics card (or its driver) does not decode that, so the processor has to, which is what makes it stutter. A 1080p H.264 copy is decoded by almost every graphics card${c.gpuAccelerated ? '' : ' (once the graphics card helps, see above)'}.`, ...smooth })
  }
  if (v?.alsoPlaying && v.status !== 'good') out.push({ id: 'busy', level: 'tip', title: 'A video was playing on the audience screen during the test', detail: `“${v.alsoPlaying}” was playing at the same time, so the test video shared the computer with it (and with its copies on the stage display and the Live monitor). Run the check again with nothing playing for a fair number.` })
  if (v && v.status === 'slow') out.push({ id: 'video', level: 'warn', title: 'Videos drop frames', detail: `${v.droppedPct ?? 0}% of the frames were skipped. Use MP4 (H.264) videos no bigger than the screen (1920 × 1080), which the graphics card plays easily. The button makes a 1080p H.264 copy of this video in its place (everything that uses it keeps working); then run the check again.`, ...(v.decode?.by === 'processor' ? {} : smooth) })
  else if (v && v.status === 'ok') out.push({ id: 'video', level: 'tip', title: 'Videos play, with a few dropped frames', detail: 'Fine for most videos. For the smoothest playback, use MP4 (H.264) at 1920 × 1080 or smaller.' })
  // Round 84: the development version (npm run dev) checks every change as it runs and is much slower than the installed app.
  if (c.devMode) out.unshift({ id: 'dev', level: 'warn', title: 'This is the development version (npm run dev)', detail: 'It runs slower than the installed LeurCast, so videos and animations stutter more here. Use the installed app (or npm run build and the built app) for services, and run the check there.' })
  if (!out.some((a) => a.level !== 'good') && overall(results) === 'good') out.push({ id: 'all', level: 'good', title: 'This computer handles everything smoothly', detail: 'Best quality suits it: every preview can play, and every design runs at full quality.' })
  return out
}

/** The last check on this computer, kept in the window's own storage (per computer, never in exported settings). */
export interface SpeedRun { at: number; results: SpeedResult[]; width: number; height: number }
export function parseSpeedRun(x: unknown): SpeedRun | null {
  if (typeof x !== 'object' || x === null) return null
  const o = x as Record<string, unknown>
  if (typeof o.at !== 'number' || !Array.isArray(o.results) || typeof o.width !== 'number' || typeof o.height !== 'number') return null
  const ids = SPEED_TESTS.map((t) => t.id) as string[]
  const results = o.results.filter((r): r is SpeedResult => !!r && typeof r === 'object' && ids.includes((r as SpeedResult).id) && ['good', 'ok', 'slow', 'skipped'].includes((r as SpeedResult).status))
  return { at: o.at, results: results.map((r) => (typeof r.assetId === 'number' || r.assetId === undefined ? r : { ...r, assetId: undefined })), width: o.width, height: o.height }
}

/**
 * Frame times from requestAnimationFrame while `active`, after the warm-up. Round 79: it always ends on time, even when the
 * window draws nothing (minimised, covered, or the computer stalls): before, the check could wait for ever on test 1.
 */
export function measureFrames(ms: number, signal: { stop: boolean }): Promise<number[]> {
  return new Promise((done) => {
    const times: number[] = []
    let prev = 0, finished = false
    const end = performance.now() + ms
    const finish = (): void => { if (!finished) { finished = true; clearTimeout(guard); done(times) } }
    const guard = setTimeout(finish, ms + 750)
    const tick = (now: number): void => {
      if (finished) return
      if (prev) times.push(now - prev)
      prev = now
      if (now < end && !signal.stop) requestAnimationFrame(tick); else finish()
    }
    requestAnimationFrame(tick)
  })
}

/** Fewer frames than this in a 3.5-second test means the window was not drawing at all, not that the computer is slow. */
export const MIN_FRAMES = 8
