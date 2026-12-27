import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { DEFAULT_READY, isReadyList, MAX_READY, quickMessage, readyList } from '../src/shared/chat'
import { ATTENTION_BOX, BUILTIN_LAYOUTS, stageMessages } from '../src/shared/stage'
import { buildStagePayload } from '../src/shared/stagePayload'
import { initialOverlay } from '../src/shared/overlays'
import { DEFAULT_SETTINGS, isMessageDef, validateSetting } from '../src/shared/validate'
import type { MessageDef, OverlayState, StageFeed } from '../src/shared/types'

const read = (f: string): string => readFileSync(join(__dirname, '../src', f), 'utf8')
const def = (text: string, p: Partial<MessageDef> = {}): MessageDef => ({ ...quickMessage({ text, target: 'stage', seconds: 20, position: 'lower' }, 1000), ...p })
const shown = (...d: MessageDef[]): OverlayState => ({ ...initialOverlay, messages: d.map((m) => ({ key: m.id, def: m, shownAt: 1000, hideAt: null })) })
const feed = { title: '', section: '', current: 'Words', next: '', nextSection: '', position: '', hasLive: true, black: false, frozen: false } as unknown as StageFeed

describe('round 206: ready-made messages', () => {
  it('reads one message a line, without empty lines and repeats', () => {
    expect(readyList('5 minutes na lang po\n\n  Please wrap up  \r\nPlease wrap up\n')).toEqual(['5 minutes na lang po', 'Please wrap up'])
    expect(readyList(Array.from({ length: 50 }, (_, i) => `m${i}`).join('\n'))).toHaveLength(MAX_READY)
    expect(isReadyList(readyList('word '.repeat(100)))).toBe(true)
  })
  it('is a setting with a useful start, and wrong values are refused', () => {
    expect(DEFAULT_SETTINGS.readyMessages).toEqual([...DEFAULT_READY])
    expect(validateSetting('readyMessages', []).ok).toBe(true)
    for (const bad of [null, 'x', [''], [5], ['a', 'a'], ['x'.repeat(201)], Array.from({ length: MAX_READY + 1 }, (_, i) => `m${i}`)]) expect(validateSetting('readyMessages', bad).ok).toBe(false)
  })
})

describe('a stage message that must be noticed', () => {
  it('is kept apart from the ordinary ones, and an audience message never reaches the stage', () => {
    const m = stageMessages(shown(def('a'), def('b', { attention: 'big' }), def('c', { target: 'audience', attention: 'flash' })).messages)
    expect([m.normal.map((x) => x.def.text), m.large.map((x) => x.def.text), m.flash]).toEqual([['a'], ['b'], false])
    expect(stageMessages(shown(def('b', { attention: 'flash' })).messages).flash).toBe(true)
  })
  it('lies over every built-in layout on the tablets, and the layout is untouched without one', () => {
    for (const l of BUILTIN_LAYOUTS) {
      const p = buildStagePayload(feed, l, shown(def('Please wrap up', { attention: 'flash' })), [], 2000)
      expect(p.items[p.items.length - 1]).toMatchObject({ id: ATTENTION_BOX.id, text: 'Please wrap up', over: 'flash', scroll: false })
      const plain = buildStagePayload(feed, l, shown(def('Hello')), [], 2000)
      expect(plain.items.some((i) => i.over)).toBe(false)
      expect(plain.items.filter((i) => i.kind === 'message').every((i) => i.text === 'Hello')).toBe(true)
    }
  })
  it('accepts only the two looks', () => {
    expect(isMessageDef(def('a', { attention: 'flash' }))).toBe(true)
    expect(isMessageDef(def('a', { attention: 'strobe' as 'flash' }))).toBe(false)
  })
  it('flashes once a second and never hides its words; a screen that asks for less motion does not flash', () => {
    const css = read('renderer/src/index.css'), page = read('main/web/pages.ts')
    expect(css).toMatch(/stage-flash 1s linear infinite/)
    expect(page).toMatch(/\.flash\{animation:flash 1s linear infinite\}/)
    expect(css).toContain('@media (prefers-reduced-motion: reduce) { .stage-flash')
    expect(page).toContain('@media (prefers-reduced-motion:reduce){.flash')
    for (const k of [/@keyframes stage-flash \{[^\n]*/.exec(css)![0], /@keyframes flash\{[^\n]*/.exec(page)![0]]) expect(k).not.toMatch(/opacity|visibility|display/)
  })
})
