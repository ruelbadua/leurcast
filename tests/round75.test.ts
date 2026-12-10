import { describe, expect, it } from 'vitest'
import { readFileSync } from 'fs'
import { QUICK_HIDE_AFTER, QUICK_LOWER_ID, quickLowerThird } from '../src/renderer/src/operator/QuickShow'
import { activeMessages, initialOverlay, nextExpiry, reduceOverlay } from '../src/shared/overlays'
import { isMessageDef } from '../src/shared/validate'

const T0 = 5_000_000

describe('Round 75: the Quick show lower third can hide itself', () => {
  it('stays until hidden by default, and keeps the chosen time otherwise (0 to an hour)', () => {
    expect(quickLowerThird('Hi', '#000').autoHideSec).toBe(0)
    expect(quickLowerThird('Hi', '#000', 100, false, 30).autoHideSec).toBe(30)
    expect(quickLowerThird('Hi', '#000', 100, false, 99_999).autoHideSec).toBe(3600)
    expect(quickLowerThird('Hi', '#000', 100, false, -5).autoHideSec).toBe(0)
    expect(QUICK_HIDE_AFTER.map((h) => h.sec)).toEqual([0, 10, 20, 30, 60, 120, 300])
  })
  it('is still a valid message, and leaves the screen at its time (Round 74 expiry)', () => {
    const m = quickLowerThird('Offering after the sermon', '#101828', 100, false, 20)
    expect(isMessageDef(m)).toBe(true)
    const s = reduceOverlay(initialOverlay, { type: 'showMessage', message: m }, T0)
    expect(nextExpiry(s)).toBe(T0 + 20_000)
    expect(activeMessages(s, T0 + 19_000).map((x) => x.key)).toEqual([QUICK_LOWER_ID])
    expect(activeMessages(s, T0 + 20_000)).toHaveLength(0)
    // Showing it again starts the time again.
    const again = reduceOverlay(s, { type: 'showMessage', message: m }, T0 + 15_000)
    expect(nextExpiry(again)).toBe(T0 + 35_000)
  })
  it('the panel offers the choice for the lower third and remembers it while the app is open', () => {
    const src = readFileSync('src/renderer/src/operator/QuickShow.tsx', 'utf8')
    expect(src).toContain('data-quick-hide-after')
    expect(src).toContain('const lower = quickLowerThird(text, bg, size, scroll, hideSec)')
    expect(src).toContain('hideAfterMemory = v')
  })
})

describe('Round 75: Take it down outside a service brings back the slide that was live', () => {
  it('the operator remembers the slide before a phone full screen and puts it back', () => {
    const op = readFileSync('src/renderer/src/operator/Operator.tsx', 'utf8')
    expect(op).toContain("function rememberBeforeQuick(cur: Slide | null | undefined): void { if (cur && !cur.id.startsWith('quick-')) beforePhoneQuick = cur }")
    expect(op).toContain('rememberBeforeQuick(s.live.current); s.goLiveSlide(quickTextSlide(c.text')
    expect(op).toContain('if (s.returnTo) void returnToFlow(); else if (before) s.goLiveSlide(before); else s.cmd({ type: \'clearAll\' })')
  })
})
