import { describe, expect, it } from 'vitest'
import { PLACES } from '../src/shared/helpCenter'
import { HELP_TOPICS } from '../src/shared/help'
import { plainStep } from '../src/shared/liveNav'
import { afterRehearsal, COUNTDOWN_PROP } from '../src/shared/overlays'
import { workCardPlace } from '../src/shared/tourPlace'
import { needsRehearsal, parseTutorial, tutorialOf, tutorialProblems, TUTORIALS } from '../src/shared/tutorials'
import type { OverlayState } from '../src/shared/types'

describe('Round 212: guided tutorials', () => {
  it('every tutorial names parts, checks and articles that exist', () => {
    expect(TUTORIALS.flatMap((t) => tutorialProblems(t, (id) => id in PLACES || id.startsWith('editor:'), (id) => HELP_TOPICS.some((x) => x.id === id)))).toEqual([])
    expect(new Set(TUTORIALS.map((t) => t.id)).size).toBe(TUTORIALS.length)
  })
  it('says what is wrong in a text', () => {
    const t = parseTutorial('# T\nid: x\nabout: a\nminutes: 2\ntopics: nope\n\n## One\npoint: no-such-part\ndone: no-such-check\n\nWords.\n')
    expect(tutorialProblems(t, () => true, () => false).join(' ')).toMatch(/no-such-part[\s\S]*no-such-check|no-such-check[\s\S]*no-such-part/)
  })
  it('reads the same with Windows line ends', () => {
    const raw = '# T\nid: x\nabout: a\nminutes: 2\n\nHello.\n\n## One\npoint: next\ndone: live-moved\nhint: Look.\n\nWords.\n\n| [Verse 1]\n| a\n'
    expect(parseTutorial(raw.replace(/\n/g, '\r\n'))).toEqual(parseTutorial(raw))
    expect(parseTutorial(raw).steps[0]).toMatchObject({ title: 'One', point: 'next', hint: 'Look.', done: { t: 'check', id: 'live-moved' } })
    expect(parseTutorial(raw).steps[0].blocks.at(-1)).toMatchObject({ t: 'copy', text: '[Verse 1]\na' })
  })
  it('everything that goes live is practised between turning Rehearsal on and off', () => {
    for (const t of TUTORIALS.filter((x) => x.steps.some((s) => s.done?.t === 'check' && ['live-on', 'verse-live', 'message-on', 'countdown-on', 'black-on'].includes(s.done.id)))) {
      expect(t.rehearsal, t.id).toBe(true)
      const at = (id: string): number => t.steps.findIndex((s) => s.done?.t === 'check' && s.done.id === id)
      expect(at('rehearsal-on'), t.id).toBeGreaterThanOrEqual(0)
      expect(at('rehearsal-off'), t.id).toBe(t.steps.length - 1)
      expect(needsRehearsal(t, at('rehearsal-on')), t.id).toBe(false)
      expect(needsRehearsal(t, at('rehearsal-on') + 1), t.id).toBe(true)
      expect(needsRehearsal(t, t.steps.length - 1), t.id).toBe(false)
    }
    expect(needsRehearsal(tutorialOf('first-song')!, 3)).toBe(false)
  })
})

describe('Round 212: the end of Rehearsal', () => {
  const o = (keys: string[], props: string[]): OverlayState => ({ messages: keys.map((key) => ({ key })), props }) as unknown as OverlayState
  it('takes down what was put up while practising and leaves what was there', () => {
    expect(afterRehearsal(o(['a'], ['logo']), o(['a', 'b'], ['logo', 'x', COUNTDOWN_PROP]), false)).toEqual([{ type: 'hideMessage', id: 'b' }, { type: 'hideProp', id: 'x' }, { type: 'hideProp', id: COUNTDOWN_PROP }])
  })
  it('brings back a prop that was taken down, and keeps the countdown of the service', () => {
    expect(afterRehearsal(o([], ['logo']), o([], [COUNTDOWN_PROP]), true)).toEqual([{ type: 'showProp', id: 'logo' }])
    expect(afterRehearsal(o(['a'], ['logo']), o(['a'], ['logo']), false)).toEqual([])
  })
})

describe('Round 212: Space and own keys for Next and Previous', () => {
  it('move the slides, but not in a list, a menu or a text', () => {
    for (const k of [' ', 'n']) { expect(plainStep(k, { kind: 'other' })).toBe(true); for (const kind of ['arrows', 'text', 'multiline', 'capture'] as const) expect(plainStep(k, { kind })).toBe(false) }
    for (const k of ['PageDown', 'ArrowRight']) expect(plainStep(k, { kind: 'other' })).toBe(false) // decided by clickerAction
  })
})

describe('Round 212: where the card goes', () => {
  const hit = (a: { left: number; top: number; width: number; height: number }, b: typeof a): boolean => a.left < b.left + b.width && b.left < a.left + a.width && a.top < b.top + b.height && b.top < a.top + a.height
  it('beside the part, and beside the window the part is in when there is room', () => {
    for (const box of [{ left: 20, top: 700, width: 90, height: 40 }, { left: 8, top: 60, width: 90, height: 30 }, { left: 1280, top: 10, width: 60, height: 30 }]) {
      const p = workCardPlace(box, null, 340, 200, 1366, 768)
      expect(hit({ ...p, width: 340, height: 200 }, box)).toBe(false)
      expect(p.left >= 8 && p.top >= 8 && p.left + 340 <= 1358 && p.top + 200 <= 760).toBe(true)
    }
    const dialog = { left: 363, top: 143, width: 640, height: 480 }
    expect(hit({ ...workCardPlace({ left: 384, top: 304, width: 600, height: 212 }, dialog, 340, 380, 1366, 768), width: 340, height: 380 }, dialog)).toBe(false)
  })
})
