import { countdownBackground } from './countdownFx'
import { isMotionId } from './motionLoops'
import { COUNTDOWN_PROP, countdownTimer, runtimeOf, timerValue } from './overlays'
import { streamDesignFor, type StreamDesign } from './streamDesign'
import type { MotionDesign } from './motionDesigns'
import type { CountdownScreen, OverlayState } from './types'

/**
 * Round 145: the countdown screen as LeurCast's web pages draw it: the stream page (the stream, the feed for OBS and vMix and the
 * recording) and the audience page for OBS. Until now only the app's own windows drew it, so a countdown on the projector was
 * missing from the stream.
 *
 * The page draws the plain look: the background (colour, blend, picture, video or motion loop, darkened), the caption, the big
 * time with its movement and ring, and the end words. A countdown that uses a design (built-in, premium or one of your own) or a
 * camera behind it is drawn in this plain look with its own colours on the stream (`fallback` says so to the operator).
 *
 * The time: `ms` is what was left when this was made; the page counts on from when it arrived (`running`), so the seconds turn
 * over on time between the updates, which come once a second.
 */
export interface BrowserCountdown {
  mode: CountdownScreen['mode']
  /** Time left (ms) when this was made. A clock shows `clock` instead. */
  ms: number
  running: boolean
  /** The countdown has been started (an ended one shows `endText` once it reaches zero, if it stops there). */
  started: boolean
  stopAtZero: boolean
  durationSec: number
  clock: string
  caption: string
  endText: string
  color: string
  font: string
  bold: boolean
  shadow: boolean
  captionScale: number
  timeScale: number
  anim: NonNullable<CountdownScreen['animation']>
  finalAlert: boolean
  /** CSS background (a colour or a blend). */
  bg: string
  animateBlend: boolean
  assetId: number | null
  assetKind: 'image' | 'video' | null
  motion: string | null
  motionDesign?: StreamDesign
  dim: number
  /** Why the stream shows the plain look instead of what the projector shows (null: it shows the same). */
  fallback: string | null
}

/** Whether the audience screen shows the countdown now (the stream follows it while it follows the audience). */
export const countdownOnAudience = (overlay: OverlayState, cd: CountdownScreen): boolean => overlay.props.includes(COUNTDOWN_PROP) && cd.showOn !== 'stage'

export function countdownFallback(cd: CountdownScreen): string | null {
  if (cd.design) return 'The countdown\'s design is drawn on the projector only; the stream shows the countdown in its plain look, with its colours and words.'
  if (cd.bgCamera) return 'The camera behind the countdown shows on the projector only; the stream shows the countdown on its background colour.'
  return null
}

export function browserCountdown(cd: CountdownScreen, overlay: OverlayState, now: number, motionDesigns?: MotionDesign[], clockText?: string): BrowserCountdown {
  const def = countdownTimer(cd)
  const rt = runtimeOf(overlay, def.id)
  const v = timerValue(def, rt, now)
  const motion = !cd.bgCamera && cd.bgMotion && isMotionId(cd.bgMotion) ? cd.bgMotion : null
  const md = motion ? streamDesignFor(motion, motionDesigns) : null
  const asset = !cd.bgCamera && !motion && cd.bgAssetId !== null ? cd.bgAssetId : null
  return {
    mode: cd.mode,
    ms: Math.round(v.ms),
    running: cd.mode === 'toTime' || (cd.mode === 'duration' && rt.status === 'running'),
    started: rt.status !== 'stopped',
    stopAtZero: cd.overrun === 'stop',
    durationSec: cd.durationSec,
    clock: cd.mode === 'clock' ? clockText ?? new Date(now).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '',
    caption: cd.caption.slice(0, 300),
    endText: cd.endText.slice(0, 300),
    color: cd.color,
    font: cd.fontFamily.replace(/["\\<>]/g, '').slice(0, 100),
    bold: cd.bold,
    shadow: cd.shadow,
    captionScale: cd.captionScale,
    timeScale: cd.timeScale,
    anim: cd.animation ?? 'none',
    finalAlert: !!cd.finalAlert,
    bg: cd.bgColor2 ? countdownBackground(cd) : cd.bgColor,
    animateBlend: !!(cd.bgColor2 && cd.bgGradient?.animate && !motion && asset === null),
    assetId: asset,
    assetKind: asset === null ? null : cd.bgKind ?? null,
    motion,
    ...(md ? { motionDesign: md } : {}),
    dim: motion || asset !== null ? cd.bgDim : 0,
    fallback: countdownFallback(cd)
  }
}

/**
 * The words the page shows, worked out the same way as the app's countdown screen (CountdownView): countdowns round up, so 0:00
 * shows only at the end; past zero a countdown that goes on shows "-0:12".
 */
export function countdownText(c: Pick<BrowserCountdown, 'mode' | 'clock'>, ms: number): string {
  if (c.mode === 'clock') return c.clock
  const neg = ms < 0
  const total = Math.ceil(Math.abs(ms) / 1000)
  const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60
  const body = h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`
  return neg && total > 0 ? `-${body}` : body
}
