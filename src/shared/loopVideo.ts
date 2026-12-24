/**
 * Round 163: built-in SVG motion loops drawn once into a seamless video.
 *
 * A built-in loop is an SVG whose animations (SMIL) all repeat for ever. The screens drew it into a canvas 30 times a second on
 * the processor (Round 161 measured 15–25 % of one core per screen). A loop whose animations all fit into a short period is drawn
 * once, frame by frame, into an H.264 video of exactly that period; the screens then play the video in a loop, which the graphics
 * chip decodes. The last frame is the one just before the first, so the loop has no seam.
 *
 * Only plain built-in loops qualify: no own colours or speed (those change the drawing), no look (filter, mirror, zoom), a period
 * of at most a minute (a longer one makes a large file), and SMIL only (CSS animations are not driven by the SVG clock that the
 * frames are taken from).
 */

/** Frames per second of the made videos (the screens drew SVG loops at 30). */
export const LOOP_VIDEO_FPS = 30
/** Size of the made videos: the SVG loops are soft gradients and shapes, drawn on screens at half size before (Round 161). */
export const LOOP_VIDEO_W = 1280
export const LOOP_VIDEO_H = 720
/** The longest period made into a video. */
export const LOOP_VIDEO_MAX_SEC = 60
/** Changes when the way the videos are made changes, so old files are made again. */
export const LOOP_VIDEO_VERSION = 1

/** A file name for a loop's video: the loop's id and a short hash of its SVG text and the settings above. */
export const LOOP_VIDEO_FILE = /^(svg-[a-z0-9-]{1,60})\.([0-9a-f]{12})\.mp4$/
export const loopVideoFile = (id: string, hash: string): string => `${id}.${hash.slice(0, 12)}.mp4`
export const loopVideoHashInput = (svg: string): string => `${LOOP_VIDEO_VERSION}|${LOOP_VIDEO_W}x${LOOP_VIDEO_H}@${LOOP_VIDEO_FPS}|${svg}`

const gcd = (a: number, b: number): number => { while (b) [a, b] = [b, a % b]; return a }

/** A duration attribute in seconds ("20s", "1.25s", "500ms", "13.333333333333334s"), or null. */
export function parseDur(v: string): number | null {
  const m = /^\s*([0-9]*\.?[0-9]+)\s*(ms|s|min|h)?\s*$/.exec(v)
  if (!m) return null
  const n = Number(m[1]) * (m[2] === 'ms' ? 0.001 : m[2] === 'min' ? 60 : m[2] === 'h' ? 3600 : 1)
  return Number.isFinite(n) && n > 0 ? n : null
}

/**
 * The period in seconds after which every animation in the SVG is back where it started, or null when there is none to find
 * (CSS animations, an animation that does not repeat for ever, a start tied to an event, or a period over `max`).
 * Durations are counted in thirds of a millisecond, so 13.333… s and 6.666… s (thirds of a second) come out exact.
 */
export function svgLoopPeriod(svg: string, max = LOOP_VIDEO_MAX_SEC): number | null {
  if (/@keyframes|animation\s*:|animation-name\s*:/i.test(svg)) return null
  const tags = svg.match(/<(animate|animateTransform|animateMotion|animateColor|set)\b[^>]*>/g) ?? []
  if (!tags.length) return null
  let lcm = 1
  for (const t of tags) {
    if (/^<set\b/.test(t)) return null // a set happens once
    if (!/repeatCount="indefinite"/.test(t) || /repeatDur=/.test(t)) return null
    const begin = /\bbegin="([^"]*)"/.exec(t)?.[1]
    if (begin !== undefined && !/^\s*-?[0-9]*\.?[0-9]+(ms|s)?\s*$/.test(begin)) return null // tied to an event or a list
    const d = /\bdur="([^"]*)"/.exec(t)?.[1]
    const sec = d === undefined ? null : parseDur(d)
    if (sec === null) return null
    const units = Math.round(sec * 3000)
    if (units <= 0 || Math.abs(units - sec * 3000) > 0.02) return null // not a whole number of thirds of a millisecond
    lcm = (lcm / gcd(lcm, units)) * units
    if (lcm / 3000 > max) return null
  }
  const p = lcm / 3000
  // the video holds whole frames: the period has to be a whole number of them
  const frames = p * LOOP_VIDEO_FPS
  return Math.abs(frames - Math.round(frames)) < 1e-6 ? p : null
}

/** The times (seconds) of the frames of one period: 0, 1/30, … up to just before the period, which is frame 0 again. */
export const loopFrameTimes = (period: number, fps = LOOP_VIDEO_FPS): number[] => Array.from({ length: Math.round(period * fps) }, (_, k) => k / fps)

/** Whether a loop as shown can use its video: a plain built-in loop, with no own colours, speed or look. */
export function loopVideoUsable(o: { colors?: Record<string, string>; speed?: number; look?: { filter?: string; mirror?: boolean; zoomSec?: number } | null }): boolean {
  if (o.colors && Object.keys(o.colors).length) return false
  if ((o.speed ?? 100) !== 100) return false
  const l = o.look
  return !l || (!l.filter && !l.mirror && !l.zoomSec)
}

/** ffmpeg arguments: raw BGRA frames in, a small H.264 file out that loops (a key frame every second, the index at the front). */
export function loopVideoEncodeArgs(out: string, w = LOOP_VIDEO_W, h = LOOP_VIDEO_H, fps = LOOP_VIDEO_FPS): string[] {
  return [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'rawvideo', '-pix_fmt', 'bgra', '-s', `${w}x${h}`, '-r', String(fps), '-i', 'pipe:0',
    '-an', '-c:v', 'libx264', '-threads', '2', '-preset', 'slow', '-crf', '20', '-tune', 'animation', '-pix_fmt', 'yuv420p',
    '-g', String(fps), '-keyint_min', String(fps), '-movflags', '+faststart', '-f', 'mp4', out
  ]
}
