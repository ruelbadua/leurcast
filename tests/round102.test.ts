import { describe, expect, it } from 'vitest'
import { applyCue, splitCountdownPatch, type CountdownCue } from '../src/shared/countdownItem'
import { frameProblem } from '../src/main/frameHeaders'

const cue: CountdownCue = { mode: 'duration', durationSec: 300, toTime: '10:00', caption: 'Starting soon' }

describe('Round 102: the Countdown editor changes the countdown item it was opened from', () => {
  it('sends timing and caption to the item and the look to the shared countdown', () => {
    const r = splitCountdownPatch(cue, { durationSec: 600, color: '#ff0000' } as never)
    expect(r.cue).toEqual({ ...cue, durationSec: 600 })
    expect(r.rest).toEqual({ color: '#ff0000' })
  })
  it('a template minute button (mode + length) and the caption', () => {
    expect(splitCountdownPatch(cue, { mode: 'duration', durationSec: 180 }).cue).toEqual({ ...cue, durationSec: 180 })
    expect(splitCountdownPatch(cue, { caption: 'Service begins in' }).cue?.caption).toBe('Service begins in')
    expect(splitCountdownPatch(cue, { mode: 'toTime', toTime: '09:30' }).cue).toEqual({ ...cue, mode: 'toTime', toTime: '09:30' })
  })
  it('look-only changes leave the item alone; the clock mode is not an item mode', () => {
    expect(splitCountdownPatch(cue, { design: 'x' } as never).cue).toBeNull()
    expect(splitCountdownPatch(cue, { mode: 'clock' }).cue).toEqual(cue)
  })
  it('keeps lengths and captions in range', () => {
    expect(splitCountdownPatch(cue, { durationSec: 999999 }).cue?.durationSec).toBe(86399)
    expect(splitCountdownPatch(cue, { caption: 'x'.repeat(300) }).cue?.caption.length).toBe(120)
    expect(splitCountdownPatch(cue, { toTime: '25:99' }).cue).toBeNull()
  })
  it('the editor shows the item as the screen would', () => {
    const screen = { mode: 'clock', durationSec: 60, toTime: '08:00', caption: 'Own', color: '#fff' }
    expect(applyCue(screen, { ...cue, durationSec: 600 })).toMatchObject({ mode: 'duration', durationSec: 600, caption: 'Starting soon', color: '#fff' })
  })
})

describe('Round 102: a web page that does not load says why', () => {
  it('names the site and a reason', () => {
    expect(frameProblem(-105, 'ERR_NAME_NOT_RESOLVED', 'https://www.youtube.com/embed/abc', false)).toMatch(/^youtube\.com did not load: this computer cannot reach it/)
    expect(frameProblem(-27, 'ERR_BLOCKED_BY_RESPONSE', 'https://example.com/', false)).toMatch(/refused/)
    expect(frameProblem(-202, 'ERR_CERT_AUTHORITY_INVALID', 'https://example.com/', false)).toMatch(/certificate/)
  })
  it('says nothing for the window itself, a replaced load or a non-https page', () => {
    expect(frameProblem(-105, 'x', 'https://a.example/', true)).toBeNull()
    expect(frameProblem(-3, 'ERR_ABORTED', 'https://a.example/', false)).toBeNull()
    expect(frameProblem(-6, 'ERR_FILE_NOT_FOUND', 'file:///x', false)).toBeNull()
  })
})
