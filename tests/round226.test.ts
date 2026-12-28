import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { hasWords } from '../src/renderer/src/operator/TextFit'

describe('Round 226: long slides in the service order', () => {
  it('looks at slides with words, not at countdown, video and sound items', () => {
    expect(hasWords({ id: 'a', text: 'x' } as never)).toBe(true)
    expect(hasWords({ id: 'a', text: 'x', countdown: {} } as never)).toBe(false)
    expect(hasWords({ id: 'a', text: 'x', action: { asset: { id: 1 } } } as never)).toBe(false)
  })
  it('the Flow list of the phone and the desk count them per item', () => {
    for (const f of ['pages', 'deskPage']) expect(readFileSync(`src/main/web/${f}.ts`, 'utf8')).toContain("if(sl.tooLong)o.long++")
  })
})
