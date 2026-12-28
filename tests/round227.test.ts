import { describe, expect, it } from 'vitest'
import { OverlayController } from '../src/main/overlayController'
import { COUNTDOWN_PROP, COUNTDOWN_TIMER, runtimeOf, withScreen } from '../src/shared/overlays'
import { isRemoteServiceInput } from '../src/shared/serviceStart'
import { DEFAULT_SETTINGS, parseOverlayCommand } from '../src/shared/validate'
import type { MessageDef } from '../src/shared/types'

const msg = (id: string, autoHideSec = 0): MessageDef => ({ id, name: id, text: id, target: 'audience', position: 'lower', autoHideSec, scroll: false, fontScale: 100, color: '#ffffff', background: '#000000', opacity: 70 })
const start = (): { c: OverlayController; sent: number[] } => {
  const sent: number[] = [], c = new OverlayController((s) => sent.push(s.revision))
  c.dispatch({ type: 'timerStart', id: COUNTDOWN_TIMER }, 1000); c.dispatch({ type: 'showProp', id: COUNTDOWN_PROP }); c.dispatch({ type: 'showMessage', message: msg('a') })
  return { c, sent }
}

describe('Round 227: overlays in a rehearsal', () => {
  it('the audience keeps the running countdown and its message, whatever is practised', () => {
    const { c } = start()
    c.practise(true)
    const screen = { ...DEFAULT_SETTINGS.countdown, durationSec: 60 }
    c.dispatch({ type: 'practiceScreen', screen }); c.dispatch({ type: 'timerReset', id: COUNTDOWN_TIMER }); c.dispatch({ type: 'hideAll' }); c.dispatch({ type: 'showMessage', message: msg('b') })
    const a = c.forAudience()
    expect([a.props, a.messages.map((m) => m.key), runtimeOf(a, COUNTDOWN_TIMER).startedAt, a.screen]).toEqual([[COUNTDOWN_PROP], ['a'], 1000, undefined])
    expect(a.revision).toBe(c.get().revision)
    expect(withScreen(DEFAULT_SETTINGS, c.get()).countdown.durationSec).toBe(60)
    c.practise(true) // ticking "Stage display too" is not another beginning
    c.practise(false)
    expect([c.get().props, c.get().messages.map((m) => m.key), runtimeOf(c.get(), COUNTDOWN_TIMER).startedAt, c.get().screen]).toEqual([[COUNTDOWN_PROP], ['a'], 1000, undefined])
    expect(c.forAudience()).toBe(c.get())
  })
  it('the countdown of the service starts for the audience too, and revisions only go up', () => {
    const { c, sent } = start()
    c.dispatch({ type: 'hideAll' }); c.practise(true)
    c.dispatch({ type: 'practiceScreen', screen: DEFAULT_SETTINGS.countdown })
    c.dispatch({ type: 'timerReset', id: COUNTDOWN_TIMER }, 5000, true); c.dispatch({ type: 'timerStart', id: COUNTDOWN_TIMER }, 5000, true); c.dispatch({ type: 'showProp', id: COUNTDOWN_PROP }, 5000, true)
    expect([c.forAudience().props, runtimeOf(c.forAudience(), COUNTDOWN_TIMER).startedAt, c.get().screen]).toEqual([[COUNTDOWN_PROP], 5000, undefined])
    c.practise(false)
    expect(c.get().props).toEqual([COUNTDOWN_PROP])
    expect(sent.every((r, i) => i === 0 || r > sent[i - 1])).toBe(true)
  })
  it('a message with a time leaves the audience at its time', async () => {
    const c = new OverlayController(() => {})
    c.dispatch({ type: 'showMessage', message: msg('t', 0.05) }); c.practise(true); c.dispatch({ type: 'hideAllMessages' })
    expect(c.forAudience().messages).toHaveLength(1)
    await new Promise((r) => setTimeout(r, 200))
    expect(c.forAudience().messages).toHaveLength(0)
  })
  it('checks what the operator window sends, and keeps a practised screen out of a service', () => {
    expect(parseOverlayCommand({ type: 'practiceScreen', screen: { mode: 'x' } })).toBeNull()
    expect(parseOverlayCommand({ type: 'practiceScreen', screen: DEFAULT_SETTINGS.countdown })).not.toBeNull()
    const c = new OverlayController(() => {})
    expect(c.dispatch({ type: 'practiceScreen', screen: DEFAULT_SETTINGS.countdown }).screen).toBeUndefined()
  })
  it('the clock says when it is of a rehearsal', () => {
    const v = { name: 'x', startsAt: null, startedAt: 1, endedAt: null }
    expect([isRemoteServiceInput({ ...v, rehearsal: true }), isRemoteServiceInput(v), isRemoteServiceInput({ ...v, rehearsal: 'yes' })]).toEqual([true, true, false])
  })
})
