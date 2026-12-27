import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseQuickRequest, quickMessage } from '@shared/chat'
import { placeAt, placeSlides, stepSlide } from '@shared/songOps'
import type { SongSection } from '@shared/types'
import type { RemoteState } from '@shared/remote'
import { WebServer } from '../src/main/webServer'

const slide = (id: string): SongSection['slides'][number] => ({ id, body: id }) as SongSection['slides'][number]
const secs = [
  { id: 'v', kind: 'verse', label: 'Verse', slides: [slide('v1'), slide('v2')] },
  { id: 'c', kind: 'chorus', label: 'Chorus', slides: [slide('c1'), slide('c2')] },
  { id: 'b', kind: 'bridge', label: 'Bridge', slides: [slide('b1')] }
] as unknown as SongSection[]
const shape = (s: SongSection[]): string => s.map((x) => `${x.id}:${x.slides.map((y) => y.id).join(',')}`).join(' ')

describe('Round 209: several slides in the song editor', () => {
  it('go together, in the song’s order', () => {
    const to = placeAt(secs, ['v1', 'c2'], 5, true)!
    expect(to).toEqual({ sectionId: 'b', beforeId: null })
    expect(shape(placeSlides(secs, ['v1', 'c2'], to.sectionId, to.beforeId))).toBe('v:v2 c:c1 b:b1,v1,c2')
  })
  it('let go on themselves they stay, also over the border of a section', () => {
    expect(placeAt(secs, ['v2', 'c1'], 2, true)).toBeNull()
    expect(placeAt(secs, ['v2', 'c1'], 2, false)).toBeNull()
  })
  it('slides that stand apart are gathered where they are let go', () => {
    expect(placeAt(secs, ['v1', 'c1'], 0, false)).toEqual({ sectionId: 'v', beforeId: 'v1' })
  })
  it('the arrow keys move them all', () => {
    expect(stepSlide(secs, ['c1', 'c2'], -1)).toEqual({ sectionId: 'v', beforeId: null })
    expect(stepSlide(secs, ['v1', 'v2'], 1)).toEqual({ sectionId: 'c', beforeId: 'c1' })
    expect(stepSlide(secs, [], 1)).toBeNull()
  })
})

describe('Round 209: messages from a phone or the technician desk', () => {
  it('large and flashing are for the stage, never for the audience alone or a full screen', () => {
    expect(parseQuickRequest({ text: 'a', target: 'stage', look: 'flash' })?.look).toBe('flash')
    expect(parseQuickRequest({ text: 'a', target: 'both', look: 'big' })?.look).toBe('big')
    expect(parseQuickRequest({ text: 'a', target: 'audience', look: 'big' })?.look).toBeUndefined()
    expect(parseQuickRequest({ text: 'a', target: 'stage', look: 'big', full: true })?.look).toBeUndefined()
    for (const look of ['normal', 'huge', 7, null, undefined]) expect(parseQuickRequest({ text: 'a', target: 'stage', look })).not.toHaveProperty('look')
  })
  it('the message carries it', () => {
    const m = (look?: 'big' | 'flash') => quickMessage({ text: 'a', target: 'stage', seconds: 5, position: 'lower', look }, 1)
    expect(m('flash').attention).toBe('flash')
    expect(m()).not.toHaveProperty('attention')
  })
  it('the ready-made messages go only to those who may announce', () => {
    const quick: RemoteState['quick'] = { allowed: true, seconds: 20, ready: ['Wrap up'] }
    const may = { who: 1, perms: ['announce'] } as never, not = { who: 1, perms: [] } as never
    const w = WebServer as unknown as { can(a: unknown, p: string): boolean }, can = w.can
    try {
      w.can = (a) => a === may
      expect(WebServer.quickFor(quick, may)).toEqual(quick)
      expect(WebServer.quickFor(quick, not)).toEqual({ allowed: false, seconds: 20 })
    } finally { w.can = can }
  })
})

describe('Round 209: icon colours', () => {
  it('every icon a colour rule names exists', () => {
    const css = readFileSync('src/renderer/src/index.css', 'utf8'), dir = 'node_modules/lucide-react/dist/esm/icons/'
    const files = new Set(readdirSync(dir).filter((f) => f.endsWith('.mjs')).map((f) => f.slice(0, -4)))
    const named = [...new Set([...css.matchAll(/svg\.lucide-([a-z0-9-]+)/g)].map((m) => m[1]))]
    expect(named.length).toBeGreaterThan(50)
    expect(named.filter((n) => !files.has(n))).toEqual([])
  })
})
