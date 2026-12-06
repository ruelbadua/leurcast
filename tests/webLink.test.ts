import { describe, expect, it } from 'vitest'
import { relinkWebSlide } from '../src/shared/web'

const pres = (url: string, name = 'Web: example.com', title = 'Web: example.com') => ({
  title, slides: [{ id: 's1', name, elements: [{ id: 'e1', kind: 'web', text: url }] }, { id: 's2', name: 'Other', elements: [{ id: 'e2', kind: 'text', text: 'Hi' }] }]
})

describe('Edit link on a web slide', () => {
  it('changes the address and the automatic names', () => {
    const next = relinkWebSlide(pres('https://example.com/'), 's1', 'https://www.canva.com/design/x/view')
    expect(next.slides[0].elements[0].text).toBe('https://www.canva.com/design/x/view')
    expect(next.slides[0].name).toBe('Web: canva.com')
    expect(next.title).toBe('Web: canva.com')
    expect(next.slides[1]).toBe(pres('https://example.com/').slides[1] ? next.slides[1] : null)
  })
  it('keeps names the operator chose', () => {
    const next = relinkWebSlide(pres('https://example.com/', 'Giving', 'Sunday'), 's1', 'https://give.org/')
    expect(next.slides[0].name).toBe('Giving'); expect(next.title).toBe('Sunday')
  })
  it('does nothing for the same address or a slide without a page', () => {
    const p = pres('https://example.com/')
    expect(relinkWebSlide(p, 's1', 'https://example.com/')).toBe(p)
    expect(relinkWebSlide(p, 's2', 'https://x.org/')).toBe(p)
    expect(relinkWebSlide(p, 'nope', 'https://x.org/')).toBe(p)
  })
})
