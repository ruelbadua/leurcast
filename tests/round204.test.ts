import { describe, expect, it } from 'vitest'
import { DEFAULT_TIMER, initialOverlay, reduceOverlay, COUNTDOWN_TIMER } from '../src/shared/overlays'
import { itemLive, itemOnAir, itemPlan, planLeftMs, EMPTY_CLOCK, endService } from '../src/shared/serviceTiming'
import { BUILTIN_LAYOUTS, EMPTY_FEED, PLAN_TIMER, stageTimerText } from '../src/shared/stage'
import { buildStagePayload } from '../src/shared/stagePayload'
import { parseStageFeed } from '../src/shared/validate'
import type { StageElement, TimerDef } from '../src/shared/types'

const T0 = new Date(2026, 11, 27, 16, 57, 39).getTime()
const main: TimerDef = { id: COUNTDOWN_TIMER, name: 'Countdown screen', ...DEFAULT_TIMER }
const clock: TimerDef = { id: 'c1', name: 'Clock', ...DEFAULT_TIMER, kind: 'clock' }
const down: TimerDef = { id: 'd1', name: 'Sermon', ...DEFAULT_TIMER, kind: 'countdown', durationSec: 300, overrun: 'stop' }
const framed = BUILTIN_LAYOUTS.find((l) => l.id === 'builtin:framed')!
const box = framed.elements.find((e) => e.kind === 'timer')!
const plan = { totalMs: 600_000, spentMs: 0, since: T0 }
const say = (e: StageElement, p: typeof plan | undefined, timers: TimerDef[], now = T0, o = initialOverlay): string => stageTimerText(e, p, timers, o, now)

describe('round 204: TIME REMAINING follows the planned time', () => {
  it('counts the item on screen down, also when the first timer is a clock (the church’s case)', () => {
    expect(say(box, plan, [main, clock])).toBe('10:00')
    expect(say(box, plan, [main, clock], T0 + 90_000)).toBe('8:30')
    expect(say(box, plan, [main, clock], T0 + 630_000)).toBe('-0:30')
    const p = buildStagePayload({ ...EMPTY_FEED, hasLive: true, plan }, framed, initialOverlay, [main, clock], T0 + 90_000)
    expect(p.items.find((i) => i.kind === 'timer')?.text).toBe('8:30')
  })
  it('without a plan: the first timer, but no clock under TIME REMAINING', () => {
    expect(say(box, undefined, [main, down])).toBe('5:00')
    expect(say(box, undefined, [main, clock])).toBe('')
    expect(say({ ...box, frame: false }, undefined, [main, clock])).toMatch(/:39/)
    expect(say({ ...box, caption: 'Time' }, undefined, [main, clock])).toMatch(/:39/)
  })
  it('a chosen timer, or one started by hand, keeps the box', () => {
    expect(say({ ...box, timerId: 'd1' }, plan, [main, clock, down])).toBe('5:00')
    expect(say({ ...box, timerId: 'gone' }, plan, [main, clock])).toBe('10:00')
    const on = reduceOverlay(initialOverlay, { type: 'timerStart', id: 'd1' }, T0)
    expect(say(box, plan, [main, down], T0 + 60_000, on)).toBe('4:00')
    expect(say(box, plan, [main, down], T0 + 400_000, on)).toBe('3:20') // it has run out: the plan again
    const cd = reduceOverlay(initialOverlay, { type: 'timerStart', id: COUNTDOWN_TIMER }, T0 - 1000)
    expect(say(box, plan, [main], T0, cd)).toBe('10:00') // the countdown before the service does not hold the box
  })
  it('planned time only', () => {
    expect(say({ ...box, timerId: PLAN_TIMER }, plan, [main, down])).toBe('10:00')
    expect(say({ ...box, timerId: PLAN_TIMER }, undefined, [main, down])).toBe('')
  })
})

describe('the clock behind it', () => {
  const items = [{ id: 1, type: 'presentation', refId: 5, plannedSec: 600 }, { id: 2, type: 'media', refId: 9, plannedSec: 60 }, { id: 3, type: 'song', refId: 9, plannedSec: null }, { id: 4, type: 'media', refId: 9, plannedSec: 60 }]
  it('finds the item on screen: a video before the slide under it', () => {
    expect(itemOnAir(items, '1:s3', null, null)?.id).toBe(1)
    expect(itemOnAir(items, '1:s3', 9, 1)?.id).toBe(2)
    expect(itemOnAir(items, '3:a', 9, 3)?.id).toBe(4)
    expect(itemOnAir(items, null, 9, 4)?.id).toBe(4)
    expect(itemOnAir(items, null, null, 1)).toBeUndefined()
    expect(itemOnAir(items, '12:a', null, null)).toBeUndefined()
  })
  it('goes on where it was when the item comes back', () => {
    let c = itemLive(EMPTY_CLOCK, 1, T0)
    c = itemLive(c, 3, T0 + 60_000)
    expect(itemPlan(items[2], c)).toBeUndefined()
    c = itemLive(c, 1, T0 + 200_000)
    const p = itemPlan(items[0], c)!
    expect(planLeftMs(p, T0 + 200_000)).toBe(540_000)
    expect(planLeftMs(itemPlan(items[0], endService(c, T0 + 210_000))!, T0 + 999_000)).toBe(530_000) // ended: it stands still
    expect(planLeftMs(itemPlan(items[0], EMPTY_CLOCK)!, T0)).toBe(600_000)
  })
  it('passes the check of the stage feed, and nothing else does', () => {
    expect(parseStageFeed({ ...EMPTY_FEED, plan })?.plan).toEqual(plan)
    for (const bad of [null, 5, { ...plan, totalMs: 'x' }, { ...plan, since: NaN }, { ...plan, spentMs: -1 }]) expect(parseStageFeed({ ...EMPTY_FEED, plan: bad })).toBeNull()
  })
})
