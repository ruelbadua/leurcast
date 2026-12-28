import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { HELP_TOPICS } from '../src/shared/help'
import { findHelp, groupOf, HELP_GROUPS, namesOf, PLACES, relatedTo, SCREEN_IDS, screenIdOf, spotOf, topicIdsFor, wordDistance } from '../src/shared/helpCenter'
import { pointerCardPlace } from '../src/shared/tourPlace'
import { en } from '../src/shared/i18n/en'

const ids = new Set(HELP_TOPICS.map((t) => t.id))
const first = (q: string): string | undefined => findHelp(HELP_TOPICS, q).topics[0]?.id
const top = (q: string, n = 5): string[] => findHelp(HELP_TOPICS, q).topics.slice(0, n).map((t) => t.id)

describe('round 210: groups, places and screens', () => {
  it('every topic is in exactly one group, and every group entry is a topic', () => {
    const all = HELP_GROUPS.flatMap((g) => Object.keys(g.topics))
    expect(all.filter((id) => !ids.has(id))).toEqual([])
    expect([...ids].filter((id) => !all.includes(id))).toEqual([])
    expect(new Set(all).size).toBe(all.length)
  })
  it('only the four topics about no particular place have no "Show me"', () => {
    expect([...ids].filter((id) => !spotOf(id)).sort()).toEqual(['confirmations', 'renamed', 'saved-keys', 'smoke-test'])
    for (const id of ids) { const s = spotOf(id); if (s) expect(PLACES[s.place], id).toBeTruthy() }
  })
  it('every screen has its own topics, all of them real', () => {
    for (const s of SCREEN_IDS) {
      expect(topicIdsFor(s).length, s).toBeGreaterThan(0)
      expect(topicIdsFor(s).filter((id) => !ids.has(id)), s).toEqual([])
      expect(namesOf(s).length, s).toBeGreaterThan(0)
    }
  })
  it('knows the screen in front', () => {
    const base = { mode: 'songs', view: 'overlays', timersTab: 'props', controlTab: 'stream', announcements: false }
    expect(screenIdOf(base)).toBe('songs')
    expect(screenIdOf({ ...base, mode: 'show' })).toBe('overlays:props')
    expect(screenIdOf({ ...base, mode: 'show', view: 'stage' })).toBe('stage')
    expect(screenIdOf({ ...base, mode: 'control' })).toBe('control:stream')
    expect(screenIdOf({ ...base, mode: 'presentations', announcements: true })).toBe('announcements')
    expect(screenIdOf({ ...base, mode: 'media', motion: true })).toBe('media:motion')
    expect(screenIdOf({ ...base, settingsPage: 'audio' })).toBe('settings:audio')
    expect(screenIdOf({ ...base, editor: 'songStudio' })).toBe('editor:song')
  })
  it('names places with keys the app has', () => {
    for (const names of Object.values(PLACES)) for (const n of names) if ('key' in n) expect((en as Record<string, string>)[n.key], n.key).toBeTruthy()
  })
  it('every data-help mark it points at is in the source', () => {
    const dir = join(__dirname, '../src/renderer/src/operator')
    const src = readdirSync(dir).filter((f) => f.endsWith('.tsx')).map((f) => readFileSync(join(dir, f), 'utf8')).join('\n')
    const marks = new Set(HELP_GROUPS.flatMap((g) => Object.values(g.topics)).flatMap((s) => s?.at ?? []).flatMap((s) => [...s.matchAll(/data-help="([a-z-]+)"/g)].map((m) => m[1])))
    expect(marks.size).toBeGreaterThan(15)
    for (const m of marks) expect(src.includes(`data-help="${m}"`) || src.includes(`mark="${m}"`) || m.endsWith('-tab'), m).toBe(true)
  })
})

describe('round 210: search', () => {
  it('forgives spelling, and says what it searched for', () => {
    expect(findHelp(HELP_TOPICS, 'contdown').corrected).toBe('countdown')
    expect(top('contdown')).toContain('countdown-templates')
    expect(top('rehersal')).toContain('rehearsal')
    expect(top('bakcup')).toContain('backup')
    expect(top('trasition')).toContain('transitions')
    expect(findHelp(HELP_TOPICS, 'chords').corrected).toBeUndefined()
  })
  it('understands a question in plain words', () => {
    expect(top('how do I put a song on the screen')).toContain('first-service')
    expect(top('where is the backup')).toContain('backup')
  })
  it('understands Tagalog and mixed words', () => {
    expect(top('paano maglagay ng kanta')).toEqual(top('maglagay song'))
    expect(first('kopya')).toMatch(/backup/)
    expect(top('bibliya')).toContain('bible')
    expect(top('walang tunog sa stream')).toEqual(expect.arrayContaining(['stream-sound']))
    expect(top('wika')).toContain('language')
    expect(top('orasan', 12)).toContain('service-timing')
    expect(top('mikropono')).toEqual(expect.arrayContaining(['desk-microphone']))
    expect(top('burahin ang kanta', 8)).toContain('song-edit-delete')
    expect(top('ilaw')).toContain('lighting-dmx')
  })
  it('finds nothing in gibberish and leaves short words alone', () => {
    expect(findHelp(HELP_TOPICS, 'qqqzzz')).toEqual({ topics: [] })
    expect(findHelp(HELP_TOPICS, 'xqz').corrected).toBeUndefined()
  })
  it('counts missing, extra, wrong and swapped letters', () => {
    expect([wordDistance('song', 'song'), wordDistance('sogn', 'song'), wordDistance('sng', 'song'), wordDistance('songs', 'song'), wordDistance('abcd', 'wxyz')]).toEqual([0, 1, 1, 1, 3])
  })
  it('is quick enough to run on every key', () => {
    findHelp(HELP_TOPICS, 'song')
    const t0 = performance.now()
    for (let i = 0; i < 20; i++) findHelp(HELP_TOPICS, 'contdown bakground trasition')
    expect((performance.now() - t0) / 20).toBeLessThan(60)
  })
  it('related topics: up to four, never itself', () => {
    for (const t of HELP_TOPICS) { const r = relatedTo(HELP_TOPICS, t.id); expect(r.length).toBeLessThanOrEqual(4); expect(r.some((x) => x.id === t.id)).toBe(false) }
    expect(relatedTo(HELP_TOPICS, 'countdown-templates').some((t) => groupOf(t.id)?.id === 'timers')).toBe(true)
  })
})

it('round 210: the card never covers the top of a large part, nor leaves the window', () => {
  const big = { left: 330, top: 100, width: 640, height: 545 }, at = pointerCardPlace(big, 320, 120, 1100, 680)
  expect(at).toEqual({ left: 636, top: 511 })
  expect(pointerCardPlace({ left: 260, top: 180, width: 36, height: 34 }, 320, 120, 1100, 680).top).toBeGreaterThan(214)
  const all = pointerCardPlace({ left: 4, top: 4, width: 1092, height: 672 }, 320, 120, 1100, 680)
  expect(all.left + 320).toBeLessThanOrEqual(1100); expect(all.top + 120).toBeLessThanOrEqual(680)
})

it('round 210: help names the menus as they are now', () => {
  const all = HELP_TOPICS.flatMap((t) => t.body).join('\n')
  expect(all).not.toMatch(/Settings > /)
  expect(all).not.toMatch(/Round \d/)
  expect(all).not.toMatch(/library on the left|Displays & Output/)
})
