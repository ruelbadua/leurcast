import { designFilter, retime, swapColors, type MotionDesign } from './motionDesigns'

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
/** The longest period made into a video. Round 164: 240 s (was 60), so Light Pillars, Light Tunnel (120 s), Galaxy Vortex (160 s)
 * and Neural Network (240 s) have one too; a minute of these soft loops is about 6 MB. */
export const LOOP_VIDEO_MAX_SEC = 240
/** Round 164: the small copy the operator window's monitors play (a monitor is a few hundred pixels wide). */
export const LOOP_VIDEO_SMALL_W = 512
export const LOOP_VIDEO_SMALL_H = 288
/** Changes when the way the videos are made changes, so old files are made again. */
export const LOOP_VIDEO_VERSION = 2 // Round 167: 2, the videos made before started with a dark frame (they are made again)

/**
 * A file name for a loop's video: the loop's id (a built-in loop, or since Round 164 an own design) and a short hash of its SVG
 * text and the settings above; `.small` is the operator's copy.
 */
export const LOOP_VIDEO_FILE = /^(svg-[a-z0-9-]{1,60}|u-[a-z0-9]{4,24})\.([0-9a-f]{12})(\.small)?\.mp4$/
export const loopVideoFile = (id: string, hash: string, small = false): string => `${id}.${hash.slice(0, 12)}${small ? '.small' : ''}.mp4`
export const loopVideoHashInput = (svg: string, filter = ''): string => `${LOOP_VIDEO_VERSION}|${LOOP_VIDEO_W}x${LOOP_VIDEO_H}@${LOOP_VIDEO_FPS}|${filter ? `filter:${filter}|` : ''}${svg}`

/** What a window is told about a made video: the files, and how fast to play it (an own design that is a faster built-in loop). */
export interface LoopVideoEntry { file: string; small?: string; rate: number; sig?: string }

const gcd = (a: number, b: number): number => { while (b) [a, b] = [b, a % b]; return a }

/** A duration attribute in seconds ("20s", "1.25s", "500ms", "13.333333333333334s"), or null. */
export function parseDur(v: string): number | null {
  const m = /^\s*([0-9]*\.?[0-9]+)\s*(ms|s|min|h)?\s*$/.exec(v)
  if (!m) return null
  const n = Number(m[1]) * (m[2] === 'ms' ? 0.001 : m[2] === 'min' ? 60 : m[2] === 'h' ? 3600 : 1)
  return Number.isFinite(n) && n > 0 ? n : null
}

/** Splits a CSS list at its top-level commas (not those inside cubic-bezier(…) or steps(…)). */
function splitTop(v: string): string[] {
  const out: string[] = []
  let depth = 0, cur = ''
  for (const ch of v) {
    if (ch === '(') depth++
    else if (ch === ')') depth = Math.max(0, depth - 1)
    if (ch === ',' && depth === 0) { out.push(cur); cur = '' } else cur += ch
  }
  out.push(cur)
  return out.map((x) => x.trim()).filter(Boolean)
}

/**
 * Round 167: how long each CSS animation in the SVG takes to come back to where it started: [] when there are none, null when
 * one cannot be worked out. Only the `animation:` shorthand is read, and each animation must repeat for ever and start at once
 * (no delay, or a negative one, which only moves where it starts); `alternate` comes back after two runs. Longhand properties
 * other than the timing function (`animation-duration:` …) are not read, so a file that uses them stays drawn.
 */
export function cssAnimationDurations(svg: string): number[] | null {
  if (!/@keyframes|animation[a-z-]*\s*:/i.test(svg)) return []
  if (/animation-(?!timing-function)[a-z-]+\s*:/i.test(svg)) return null
  const out: number[] = []
  const decl = /(?:^|[;{\s"'])animation\s*:\s*([^;}"']+)/gi
  let m: RegExpExecArray | null
  while ((m = decl.exec(svg))) {
    for (const one of splitTop(m[1])) {
      if (/^none$/i.test(one)) continue
      const words = one.replace(/\([^)]*\)/g, '()').split(/\s+/).filter(Boolean)
      const times = words.map((w) => /^(-?[0-9]*\.?[0-9]+)(ms|s)$/i.exec(w)).filter((x): x is RegExpExecArray => !!x).map((x) => Number(x[1]) * (x[2].toLowerCase() === 'ms' ? 0.001 : 1))
      if (!times.length || !(times[0] > 0)) return null
      if (times.length > 1 && times[1] > 0) return null // waits before it starts: not a loop from the beginning
      if (!words.some((w) => /^infinite$/i.test(w))) return null
      out.push(words.some((w) => /^alternate(-reverse)?$/i.test(w)) ? times[0] * 2 : times[0])
    }
  }
  // Keyframes that nothing runs are harmless; animations written some other way are not read.
  return out
}

/**
 * The period in seconds after which every animation in the SVG is back where it started, or null when there is none to find
 * (an animation that does not repeat for ever, a start tied to an event, CSS written in a way not read here, or a period over
 * `max`). Round 167: plain CSS animations count as well (Event Motion), see cssAnimationDurations.
 * Durations are counted in thirds of a millisecond, so 13.333… s and 6.666… s (thirds of a second) come out exact.
 */
export function svgLoopPeriod(svg: string, max = LOOP_VIDEO_MAX_SEC): number | null {
  const css = cssAnimationDurations(svg)
  if (css === null) return null
  const tags = svg.match(/<(animate|animateTransform|animateMotion|animateColor|set)\b[^>]*>/g) ?? []
  if (!tags.length && !css.length) return null
  let lcm = 1
  for (const sec of css) {
    const units = Math.round(sec * 3000)
    if (units <= 0 || Math.abs(units - sec * 3000) > 0.02) return null
    lcm = (lcm / gcd(lcm, units)) * units
    if (lcm / 3000 > max) return null
  }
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

/** ffmpeg arguments for the operator's small copy, made from the finished full-size video (a few seconds of work). */
export function loopVideoSmallArgs(input: string, out: string): string[] {
  return [
    '-hide_banner', '-loglevel', 'error', '-y', '-i', input,
    '-an', '-vf', `scale=${LOOP_VIDEO_SMALL_W}:${LOOP_VIDEO_SMALL_H}:flags=area`, '-c:v', 'libx264', '-threads', '1', '-preset', 'medium', '-crf', '22',
    '-pix_fmt', 'yuv420p', '-g', String(LOOP_VIDEO_FPS), '-keyint_min', String(LOOP_VIDEO_FPS), '-movflags', '+faststart', '-f', 'mp4', out
  ]
}

type DesignLook = Pick<MotionDesign, 'base' | 'colors' | 'speed' | 'hue' | 'saturation' | 'brightness'>

/**
 * Round 164: what an own design built on a built-in loop looks like in its video, so a window can tell whether a made video still
 * matches the design (an edited design is not played from its old video). Mirror, zoom and the extra layer are not in it: the
 * windows add those on top of the video, as they do on top of the drawing.
 */
export function designVideoSig(d: DesignLook): string {
  const colors = Object.entries(d.colors ?? {}).filter(([a, b]) => a.toLowerCase() !== b.toLowerCase()).map(([a, b]) => `${a.toLowerCase()}>${b.toLowerCase()}`).sort().join(',')
  return `${d.base}|${d.speed}|${designFilter(d)}|${colors}`
}

/**
 * Round 164: how an own design built on a built-in SVG loop gets a video.
 *  - `base`: nothing new to make; the built-in loop's own video plays at `rate` (a faster design without other changes).
 *  - `make`: an own video is made from `svg` with `filter` drawn in, played at `rate`.
 *  - null: it stays drawn as before (a slower design whose timing does not come out in whole frames, or a period over 4 minutes).
 * Slowing a video down would show each frame twice or more, so a slower design is only made at its own speed; a faster one may
 * play a video made at normal speed faster, which loses nothing.
 */
export type DesignVideoPlan = { kind: 'base'; rate: number } | { kind: 'make'; svg: string; filter: string; rate: number }
export function designVideoPlan(d: DesignLook, baseSvg: string): DesignVideoPlan | null {
  if (svgLoopPeriod(baseSvg) === null && d.speed === 100) return null
  const filter = designFilter(d)
  const recoloured = swapColors(baseSvg, d.colors)
  const plain = recoloured === baseSvg && !filter
  if (d.speed === 100) return plain ? { kind: 'base', rate: 1 } : (svgLoopPeriod(recoloured) !== null ? { kind: 'make', svg: recoloured, filter, rate: 1 } : null)
  const exact = retime(recoloured, d.speed)
  if (svgLoopPeriod(exact) !== null) return { kind: 'make', svg: exact, filter, rate: 1 }
  if (d.speed > 100 && svgLoopPeriod(recoloured) !== null) return plain ? { kind: 'base', rate: d.speed / 100 } : { kind: 'make', svg: recoloured, filter, rate: d.speed / 100 }
  return null
}

/** Where a loop's video is at `elapsedSec` after the loop started (so a video can take over from the drawing at the same place). */
export const loopVideoPhase = (elapsedSec: number, rate: number, duration: number): number => (duration > 0 ? ((elapsedSec * rate) % duration + duration) % duration : 0)
