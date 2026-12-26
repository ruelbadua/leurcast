import { describe, expect, it } from 'vitest'
import { GapWatch, parseGapNote } from '../src/shared/pictureGap'
import { MicWatch, micSilentText } from '../src/shared/micWatch'
import { outputPage } from '../src/main/web/pages'

/** Paints every `step` ms from `a` to `b` (both included). */
const paints = (w: GapWatch, a: number, b: number, step = 66): void => { for (let t = a; t <= b; t += step) w.paint(t) }

describe('Round 177: why the stream picture stood still', () => {
  it('says how long, what changed and what blocked it', () => {
    const w = new GapWatch()
    w.note({ mv: true }, 900); paints(w, 1000, 3970) // last paint at 3970
    w.note({ mv: true, what: 'a slide with a picture', copy: 700, all: 740 }, 4800)
    w.note({ busy: 800 }, 4850)
    w.paint(4910)
    w.note({ img: [6000, 4000], ms: 230 }, 5300)
    expect(w.due(5500)).toBeNull() // notes of the same moment may still come
    const l = w.due(6200)!
    expect(l).toContain('stood still for 0.94 s'); expect(l).toContain('a slide with a picture (prepared in 740 ms, of which the copy of the old picture 700 ms)')
    expect(l).toContain('6000x4000, loaded in 230 ms'); expect(l).toContain('blocked it for 800 ms')
    expect(w.due(7300)).toBeNull()
  })
  it('a still slide is no fault, also when a camera comes on after it', () => {
    const w = new GapWatch()
    w.note({ mv: false, what: 'a slide' }, 900); paints(w, 1000, 1500)
    w.note({ mv: true, what: 'a slide' }, 6000); w.paint(6010)
    expect(w.due(9000)).toBeNull()
  })
  it('says so when the page was not the reason, and at most every 10 seconds', () => {
    const w = new GapWatch()
    w.note({ mv: true }, 0); w.paint(1000); w.paint(1700)
    expect(w.due(3000)).toMatch(/No change on the page.*no long work of its own/)
    w.paint(1760); w.paint(2600); expect(w.due(5000)).toBeNull()
  })
  it('takes only its own notes', () => {
    expect(parseGapNote('LCCHG {"mv":true,"what":"a slide","copy":1.4,"all":9}')).toMatchObject({ mv: true, what: 'a slide', copy: 1, all: 9 })
    expect(parseGapNote('LCCHG {"what":"<b>X"}')?.what).toBeUndefined()
    for (const t of ['LCSYNC {}', 'LCCHG x', 'LCCHG null', 'LCCHG []']) expect(parseGapNote(t)).toBeNull()
  })
  it('the page script is valid', () => {
    const js = /<script nonce="n">([\s\S]*)<\/script>/.exec(outputPage('n'))?.[1] ?? ''
    expect(js).toContain('noteChange(o,pnT0,pnT1'); expect(() => new Function(js)).not.toThrow()
  })
})

describe('Round 177: a microphone heard before and then silent', () => {
  it('points at noise suppression', () => {
    const w = new MicWatch()
    for (let t = 0; t < 1000; t += 50) w.feed('Mic', -20, t)
    const out = []; for (let t = 1000; t < 200_000; t += 50) out.push(...w.feed('Mic', -97, t))
    expect(out).toMatchObject([{ silent: true, sec: 180, before: true }])
    expect(micSilentText('Mic', 180, true)).toContain('Audio enhancements'); expect(micSilentText('Mic', 30)).not.toContain('enhancements')
  })
})
