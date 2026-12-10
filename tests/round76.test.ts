import { describe, expect, it } from 'vitest'
import { readFileSync } from 'fs'
import { FOLLOW_JUMP_GAP_MS, followDrift, followStep } from '../src/shared/mediaFollow'
import { DEFAULT_NETWORK, isNetworkSettings, phoneQuickSeconds } from '../src/shared/remote'
import { timeLeftLabel } from '../src/renderer/src/operator/QuickShow'

const base = { durationSec: 600, loop: false, busy: false, now: 100_000, lastJumpAt: 0 }

describe('Round 76: the stage display and second screen follow the video gently', () => {
  it('plays at normal speed when close, a little faster or slower when a bit off', () => {
    expect(followStep({ ...base, curSec: 10.1, wantSec: 10 })).toEqual({ rate: 1 })
    expect(followStep({ ...base, curSec: 10, wantSec: 10.6 })).toEqual({ rate: 1.05 })
    expect(followStep({ ...base, curSec: 10.6, wantSec: 10 })).toEqual({ rate: 0.95 })
    expect(followStep({ ...base, curSec: 10, wantSec: 12 })).toEqual({ rate: 1.1 })
  })
  it('jumps only when far off, and at most once every 10 seconds', () => {
    expect(followStep({ ...base, curSec: 10, wantSec: 15 })).toEqual({ rate: 1, seekTo: 15 })
    const soon = followStep({ ...base, curSec: 10, wantSec: 15, lastJumpAt: base.now - 2000 })
    expect(soon.seekTo).toBeUndefined()
    expect(soon.rate).toBe(1.1)
    expect(followStep({ ...base, curSec: 10, wantSec: 15, lastJumpAt: base.now - FOLLOW_JUMP_GAP_MS }).seekTo).toBe(15)
  })
  it('never jumps again while it is still busy with the last jump (the old freeze)', () => {
    expect(followStep({ ...base, curSec: 3, wantSec: 9, busy: true })).toEqual({ rate: 1 })
  })
  it('a looping video is compared the short way round the loop', () => {
    expect(followDrift(29.9, 0.1, 30, true)).toBeCloseTo(-0.2)
    expect(followDrift(0.1, 29.9, 30, true)).toBeCloseTo(0.2)
    expect(followDrift(29.9, 0.1, 30, false)).toBeCloseTo(29.8)
    expect(followStep({ ...base, durationSec: 30, loop: true, curSec: 29.95, wantSec: 0.05 })).toEqual({ rate: 1 })
  })
  it('the follower uses it, and no longer jumps at every half second', () => {
    const src = readFileSync('src/renderer/src/audience/Audience.tsx', 'utf8')
    expect(src).toMatch(/followStep\(\{/)
    expect(src).toMatch(/busy: el\.seeking \|\| el\.readyState < 2/)
    expect(src).not.toMatch(/> 500\) el\.currentTime/)
  })
})

describe('Round 76: the operator chooses how long a phone announcement stays', () => {
  it('is 20 seconds unless chosen, and only the offered times are kept', () => {
    expect(phoneQuickSeconds(DEFAULT_NETWORK)).toBe(20)
    expect(phoneQuickSeconds({ quickSeconds: 60 })).toBe(60)
    expect(phoneQuickSeconds({ quickSeconds: 999 })).toBe(20)
    expect(isNetworkSettings({ ...DEFAULT_NETWORK, quickSeconds: 30 })).toBe(true)
    expect(isNetworkSettings({ ...DEFAULT_NETWORK, quickSeconds: 45 })).toBe(false)
    expect(isNetworkSettings(DEFAULT_NETWORK)).toBe(true)
  })
  it('the server uses the operator time, the phone shows it, and the operator can set it', () => {
    expect(readFileSync('src/main/webServer.ts', 'utf8')).toMatch(/if \(!q\.full\) q\.seconds = phoneAskedSeconds\(q\.seconds, net\)/) // Round 77: the phone may pick shorter
    const page = readFileSync('src/main/web/pages.ts', 'utf8')
    expect(page).toMatch(/seconds:quickSecs/)
    expect(page).toMatch(/id=\\?"qSecs\\?"/)
    expect(readFileSync('src/renderer/src/operator/StreamViews.tsx', 'utf8')).toMatch(/data-phone-quick-seconds/)
  })
})

describe('Round 76: Hide lower third shows the time left', () => {
  it('counts down in seconds, then minutes and seconds; nothing when it stays', () => {
    expect(timeLeftLabel(null, 0)).toBe('')
    expect(timeLeftLabel(10_000, 1_500)).toBe('9 s')
    expect(timeLeftLabel(10_000, 20_000)).toBe('0 s')
    expect(timeLeftLabel(125_000, 0)).toBe('2:05')
  })
})
