import { describe, expect, it } from 'vitest'
import { LiveEngine } from '../src/main/liveEngine'
import { DEFAULT_FORMAT } from '../src/shared/format'
import { allTables } from '../src/shared/i18n'
import { EMPTY_CLOCK, endService, itemLive, rehearsalText } from '../src/shared/serviceTiming'
import type { LiveState, Slide } from '../src/shared/types'

const slide = (id: string): Slide => ({ id, text: id, background: '#112233', format: DEFAULT_FORMAT })
/** An engine with what the audience and the stage were sent; the stage takes nothing older than it has, as its window does. */
const setup = (): { e: LiveEngine; audience: string[]; stage: string[] } => {
  const e = new LiveEngine(), audience: string[] = [], stage: string[] = []
  let rev = -1
  e.subscribe((s) => audience.push(s.current?.id ?? 'none'))
  e.subscribeStage((s: LiveState) => { if (s.revision < rev) return; rev = s.revision; stage.push(s.current?.id ?? 'none') })
  e.dispatch({ type: 'goLive', slide: slide('a') })
  return { e, audience, stage }
}

describe('Round 224: the stage display in a rehearsal', () => {
  it('stays as it is, unless it is asked to follow', () => {
    const { e, audience, stage } = setup()
    e.setRehearsal(true)
    e.dispatch({ type: 'goLive', slide: slide('b') })
    expect(e.stage().current?.id).toBe('a')
    expect(audience).toEqual(['a']); expect(stage).toEqual(['a'])
  })
  it('follows from the moment it is asked to, and the audience never does', () => {
    const { e, audience, stage } = setup()
    e.setRehearsal(true)
    e.dispatch({ type: 'goLive', slide: slide('b') })
    e.setRehearsal(true, true)
    e.dispatch({ type: 'goLive', slide: slide('c') })
    expect(stage).toEqual(['a', 'b', 'c']); expect(e.stage().current?.id).toBe('c')
    expect(audience).toEqual(['a']); expect(e.output().current?.id).toBe('a'); expect(e.output().rehearsal).toBe(false)
  })
  it('gets the audience’s slide back when it stops following, and again when the rehearsal ends', () => {
    const { e, stage } = setup()
    e.setRehearsal(true, true)
    e.dispatch({ type: 'goLive', slide: slide('b') })
    e.setRehearsal(true, false)
    expect(stage.at(-1)).toBe('a')
    e.dispatch({ type: 'goLive', slide: slide('c') }); expect(stage.at(-1)).toBe('a')
    e.setRehearsal(true, true); expect(stage.at(-1)).toBe('c')
    e.setRehearsal(false); expect(stage.at(-1)).toBe('a')
    e.dispatch({ type: 'goLive', slide: slide('d') }); expect(stage.at(-1)).toBe('d')
  })
  it('starts each rehearsal held', () => {
    const { e } = setup()
    e.setRehearsal(true, true); e.setRehearsal(false); e.setRehearsal(true)
    e.dispatch({ type: 'goLive', slide: slide('b') })
    expect(e.stage().current?.id).toBe('a')
  })
})

describe('Round 224: what a rehearsal took', () => {
  it('is said beside the plan, and not for a short try', () => {
    const c = endService(itemLive(EMPTY_CLOCK, 1, 1000), 1000 + 42 * 60_000)
    expect(rehearsalText(c, 45 * 60)).toBe('The rehearsal took 42 min. The plan is 45 min.')
    expect(rehearsalText(c, 0)).toBe('The rehearsal took 42 min.')
    expect(rehearsalText(endService(itemLive(EMPTY_CLOCK, 1, 1000), 31_000), 60)).toBe('')
    expect(rehearsalText(undefined, 60)).toBe('')
  })
})

it('Round 224: the bar never says in any language that the stage is held while it follows', () => {
  for (const [lang, t] of Object.entries(allTables())) { expect(t['banner.rehearsalStage'], lang).toBeTruthy(); expect(t['banner.rehearsalStage'], lang).not.toBe(t['banner.rehearsal']) }
})
