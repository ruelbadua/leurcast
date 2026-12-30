import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const src = (f: string) => readFileSync(`src/renderer/src/operator/${f}.tsx`, 'utf8')

describe('Round 230: two rows above the slides, and only the slides scroll', () => {
  it('services, presentations and songs use the page with a fixed head', () => {
    for (const f of ['PlaylistBody', 'PresentationViews', 'SongEditor']) expect(src(f)).toMatch(/<WorkPage label="[^"]+" top=/)
    const page = src('WorkPage')
    expect(page).toMatch(/shrink-0[^"]*" data-work-head/)
    expect(page).toMatch(/data-work-scroll className=\{`[^`]*overflow-y-auto/)
    expect(page).toContain("card.matches(':hover')") // the second click of a double-click lands on the same card
  })
  it('the open item stands in the header and Background… is one of the tools', () => {
    const s = src('PlaylistBody')
    expect(s.match(/data-open-item/g)).toHaveLength(1)
    const tools = s.slice(s.indexOf('function ItemViewTools'), s.indexOf('function ItemSlides'))
    expect(tools).toContain('<BackgroundButton')
    expect(s.slice(s.indexOf('function ItemSlides'), s.indexOf('const norm'))).not.toMatch(/<h3|data-slides-bg/)
  })
  it('with little room the view becomes a menu and the key keeps − and + in its list', () => {
    expect(src('SlideCollection')).toContain('if (fit >= 5) return')
    expect(src('PlaylistBody')).toContain('{small && <div')
    expect(src('AddContentBar')).toContain('useFit(rowRef, trailing ? 7 : 1)')
  })
})
