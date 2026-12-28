import { describe, expect, it } from 'vitest'
import { HELP_TOPICS, TOUR_STEPS } from '../src/shared/help'
import { findHelp } from '../src/shared/helpCenter'

const searchHelp = (t: typeof HELP_TOPICS, q: string) => findHelp(t, q).topics

describe('help search', () => {
  it('finds nothing for an empty search (the Help Center shows its groups)', () => {
    expect(searchHelp(HELP_TOPICS, '')).toEqual([])
    expect(searchHelp(HELP_TOPICS, '   ')).toEqual([])
  })
  it('finds a topic by a word in its title, keywords or text, best match first', () => {
    expect(searchHelp(HELP_TOPICS, 'rehearsal')[0].id).toBe('rehearsal')
    expect(searchHelp(HELP_TOPICS, 'nashville')[0].id).toBe('chords')
    expect(searchHelp(HELP_TOPICS, 'backup').map((t) => t.id)).toContain('backup')
    expect(searchHelp(HELP_TOPICS, 'zoom')[0].id).toBe('zoom')
    expect(searchHelp(HELP_TOPICS, 'watermark')[0].id).toBe('logo')
    expect(searchHelp(HELP_TOPICS, 'pexels')[0].id).toBe('stock')
    expect(searchHelp(HELP_TOPICS, 'pdf')[0].id).toBe('import-slides')
    expect(searchHelp(HELP_TOPICS, 'tamil')[0].id).toBe('language')
  })
  it('puts topics with every word first, ignores case, and returns nothing for gibberish', () => {
    expect(searchHelp(HELP_TOPICS, 'PHONE zoom').map((t) => t.id)).toContain('zoom')
    expect(findHelp(HELP_TOPICS, 'rehearsal chords').close).toBe(true)
    expect(searchHelp(HELP_TOPICS, 'qqqzzz')).toEqual([])
  })
  it('has unique topic ids and a tour that ends on help', () => {
    expect(new Set(HELP_TOPICS.map((t) => t.id)).size).toBe(HELP_TOPICS.length)
    expect(HELP_TOPICS.every((t) => t.body.length > 0 && t.title)).toBe(true)
    expect(TOUR_STEPS[0].target).toBeUndefined()
    expect(TOUR_STEPS[TOUR_STEPS.length - 1].id).toBe('help')
    expect(new Set(TOUR_STEPS.map((s) => s.id)).size).toBe(TOUR_STEPS.length)
  })
})
