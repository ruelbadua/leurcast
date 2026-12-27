import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { clipQuick, MAX_QUICK_TEXT, parseQuickRequest } from '../src/shared/chat'
import { isRemoteServiceInput } from '../src/shared/serviceStart'

const read = (f: string): string => readFileSync(join(__dirname, '../src', f), 'utf8')

describe('round 205: messages to the screens', () => {
  it('every chat message has the screen buttons, whoever wrote it, and so has the typing box', () => {
    const s = read('renderer/src/operator/ChatBar.tsx')
    expect(s).toContain('<ScreenButtons text={m.text} />')
    expect(s).not.toContain("m.from === 'phone' &&")
    expect(s).toContain("targets={['audience', 'stage', 'both']}")
  })
  it('cuts a long one so that it fits, and shows that it was cut', () => {
    expect(clipQuick('  5 minutes na lang po ')).toBe('5 minutes na lang po')
    const long = clipQuick('word '.repeat(60))
    expect(long.length).toBeLessThanOrEqual(MAX_QUICK_TEXT)
    expect(long.endsWith('…')).toBe(true)
    expect(parseQuickRequest({ text: long, target: 'stage' })?.text).toBe(long)
  })
})

describe('the planned time left on phones', () => {
  const base = { name: 'Sunday', startsAt: null, startedAt: 5, endedAt: null }
  const item = { title: 'Sermon', totalMs: 600_000, spentMs: 0, since: 5 }
  it('is accepted when it is whole', () => {
    expect(isRemoteServiceInput({ ...base, item })).toBe(true)
    expect(isRemoteServiceInput({ ...base, item: { ...item, since: null } })).toBe(true)
    expect(isRemoteServiceInput({ ...base, item: null })).toBe(true)
    for (const bad of [5, { ...item, title: 7 }, { ...item, totalMs: null }, { ...item, spentMs: 'x' }, { ...item, since: -1 }]) expect(isRemoteServiceInput({ ...base, item: bad })).toBe(false)
  })
})
