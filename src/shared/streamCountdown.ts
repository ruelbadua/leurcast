import { countdownBackground } from './countdownFx'
import { isMotionId } from './motionLoops'
import { COUNTDOWN_PROP, countdownTimer, runtimeOf, timerValue } from './overlays'
import { streamDesignFor, type StreamDesign } from './streamDesign'
import type { MotionDesign } from './motionDesigns'
import type { CountdownScreen, OverlayState, TimerRuntime } from './types'
import { findCustomDesign, type CustomCountdownDesign } from './countdownCustom'
import { USER_ID } from './motionDesigns'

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
  /** Round 146: a countdown with a design: drawn by the app's own countdown code in a frame on the page (see StreamCountdownDesign). */
  design?: StreamCountdownDesign
  /**
   * Round 147: the camera behind the countdown (its plain look). The stream page opens it with its own camera code (found by name, as
   * the stream's camera scene is) and draws the countdown over it; until it plays, and on pages that never open a camera (OBS's
   * audience page, phones), the countdown's background colour shows.
   */
  camera?: StreamCountdownCamera
}

export interface StreamCountdownCamera { deviceId: string; deviceLabel: string; width: number; height: number; fps: number; mirror: boolean }

/**
 * Round 146: what the stream page's countdown frame (/stream-countdown, the app's own CountdownView built for the web server) needs
 * to draw a countdown that uses a design exactly as the projector does: the countdown screen, the design of your own when it is one,
 * the motion designs that design uses, and the timer (its runtime and main's clock when this was made, so the frame keeps time).
 */
export interface StreamCountdownDesign {
  cd: CountdownScreen
  custom: CustomCountdownDesign | null
  motionDesigns: MotionDesign[]
  timerId: string
  rt: TimerRuntime
  /** Main's clock (ms) when this was made. */
  at: number
}

export interface CountdownDesignOptions {
  /** Settings.countdownDesigns: the designs made in the Countdown designer. */
  designs?: readonly CustomCountdownDesign[]
  /** Whether the web server can serve the countdown frame (false in a development run without a build). */
  frame?: boolean
  /** Round 147: the camera settings, for the size and rate a camera behind the countdown is opened at (as the projector does). */
  camera?: { width: number; height: number; fps: number } | null
}

/** The countdown's design for the frame, or null for the plain look (no design, a deleted one, or no frame to draw it). */
export function streamCountdownDesign(cd: CountdownScreen, overlay: OverlayState, now: number, motionDesigns: readonly MotionDesign[] | undefined, o: CountdownDesignOptions): StreamCountdownDesign | null {
  if (!cd.design || !o.frame) return null
  const custom = findCustomDesign(o.designs, cd.design) ?? null
  if (!custom && cd.design.startsWith('custom:')) return null
  const def = countdownTimer(cd)
  const want = new Set<string>()
  if (custom?.background.kind === 'motion' && custom.background.motion && USER_ID.test(custom.background.motion)) want.add(custom.background.motion)
  return {
    // A design draws its own background; the camera behind a countdown belongs to the plain look (as on the projector).
    cd: { ...cd, bgCamera: null },
    custom,
    motionDesigns: (motionDesigns ?? []).filter((d) => want.has(d.id)),
    timerId: def.id,
    rt: runtimeOf(overlay, def.id),
    at: now
  }
}

/** Whether the audience screen shows the countdown now (the stream follows it while it follows the audience). */
export const countdownOnAudience = (overlay: OverlayState, cd: CountdownScreen): boolean => overlay.props.includes(COUNTDOWN_PROP) && cd.showOn !== 'stage'

/**
 * Why the stream shows something else than the projector, or null. Round 147: the camera behind the countdown is drawn on the stream
 * too, so it no longer needs a word here (a design, on the projector as on the stream, draws its own background instead).
 */
export function countdownFallback(cd: CountdownScreen, designDrawn = false): string | null {
  if (cd.design && !designDrawn) return 'The countdown\'s design is drawn on the projector only; the stream shows the countdown in its plain look, with its colours and words.'
  return null
}

/** Round 147: the camera behind the countdown as the stream page opens it (only for the plain look; a design has its own background). */
export function streamCountdownCamera(cd: CountdownScreen, size?: { width: number; height: number; fps: number } | null): StreamCountdownCamera | null {
  const c = cd.bgCamera
  if (!c || cd.design) return null
  return { deviceId: c.deviceId, deviceLabel: c.deviceLabel, width: size?.width ?? 1280, height: size?.height ?? 720, fps: size?.fps ?? 30, mirror: !!c.mirror }
}

export function browserCountdown(cd: CountdownScreen, overlay: OverlayState, now: number, motionDesigns?: MotionDesign[], clockText?: string, opts: CountdownDesignOptions = {}): BrowserCountdown {
  const design = streamCountdownDesign(cd, overlay, now, motionDesigns, opts)
  const def = countdownTimer(cd)
  const rt = runtimeOf(overlay, def.id)
  const v = timerValue(def, rt, now)
  const motion = !cd.bgCamera && cd.bgMotion && isMotionId(cd.bgMotion) ? cd.bgMotion : null
  const md = motion ? streamDesignFor(motion, motionDesigns) : null
  const asset = !cd.bgCamera && !motion && cd.bgAssetId !== null ? cd.bgAssetId : null
  const camera = design ? null : streamCountdownCamera(cd, opts.camera)
  return {
    mode: cd.mode,
    ms: Math.round(v.ms),
    running: cd.mode === 'toTime' || (cd.mode === 'duration' && rt.status === 'running'),
    started: cd.mode === 'toTime' || rt.status !== 'stopped',
    stopAtZero: cd.mode === 'toTime' || cd.overrun === 'stop',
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
    dim: motion || asset !== null || camera ? cd.bgDim : 0,
    fallback: countdownFallback(cd, !!design),
    ...(camera ? { camera } : {}),
    ...(design ? { design } : {})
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
