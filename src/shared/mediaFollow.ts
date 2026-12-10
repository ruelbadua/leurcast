import { heavyBySize } from './smoothVideo'
/**
 * Round 76: how a screen that only follows the room's video (the stage display, the second screen) keeps in step with the main
 * audience screen. It used to jump to the main screen's position whenever it was half a second off. On a slower computer (a big
 * 4K file, a long gap between key frames) every jump took longer than half a second to decode, so it was off again at once and
 * jumped again, two or three times a second: the stage picture stood still, and all that decoding starved the audience screen
 * too, so its video stuttered. Browser sources (the phone's picture, OBS) already followed gently and were fine.
 *
 * Now a follower evens out a small difference by playing a little faster or slower (it is always muted, so nobody hears it), and
 * only jumps when it is far off, at most once every 10 seconds, and never while it is still busy with the last jump.
 */
export const FOLLOW_NUDGE_SEC = 0.25 // under this, play at normal speed
export const FOLLOW_FAST_SEC = 1 // over this, nudge harder
export const FOLLOW_JUMP_SEC = 3 // over this, jump (at most once every FOLLOW_JUMP_GAP_MS)
export const FOLLOW_JUMP_GAP_MS = 10_000

export interface FollowStep { rate: number; seekTo?: number }

/** The difference (follower minus main, in seconds). For a looping video, the shorter way round the loop. */
export function followDrift(curSec: number, wantSec: number, durationSec: number, loop: boolean): number {
  let d = curSec - wantSec
  if (loop && durationSec > 0 && Math.abs(d) > durationSec / 2) d -= Math.sign(d) * durationSec
  return d
}

/**
 * What the follower does now. `busy`: it is seeking or has no picture yet, so it waits rather than jumping again.
 * `lastJumpAt` and `now` are in ms.
 */
export function followStep(o: { curSec: number; wantSec: number; durationSec: number; loop: boolean; busy: boolean; now: number; lastJumpAt: number }): FollowStep {
  if (o.busy) return { rate: 1 }
  const d = followDrift(o.curSec, o.wantSec, o.durationSec, o.loop)
  const off = Math.abs(d)
  if (off > FOLLOW_JUMP_SEC && o.now - o.lastJumpAt >= FOLLOW_JUMP_GAP_MS) return { rate: 1, seekTo: Math.max(0, o.wantSec) }
  if (off <= FOLLOW_NUDGE_SEC) return { rate: 1 }
  const step = off > FOLLOW_FAST_SEC ? 0.1 : 0.05
  return { rate: d > 0 ? 1 - step : 1 + step }
}

/**
 * Round 77: whether a screen that only shows the playing video for information (the stage display, the operator's Live monitor)
 * shows a still picture instead of decoding another copy. The audience screens always play it.
 */
export function videoCopyStill(setting: 'auto' | 'always' | 'still' | undefined, media: { heavy?: boolean } | null | undefined, asset?: { width?: number | null; height?: number | null } | null): boolean {
  if (setting === 'still') return true
  if (setting === 'always') return false
  // Round 84: a video bigger than 1920 × 1080 is already heavy for the audience screen: no second copy from the start.
  return !!media?.heavy || heavyBySize(asset)
}

/** "2:31 left" for a still picture of the playing video. */
export function timeLeftText(positionMs: number, durationMs: number): string {
  if (!(durationMs > 0)) return ''
  const s = Math.max(0, Math.ceil((durationMs - positionMs) / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} left`
}
