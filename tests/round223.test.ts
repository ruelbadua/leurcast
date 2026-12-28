import type { BrowserWindow } from 'electron'
import { describe, expect, it } from 'vitest'
import { pageHasKeys } from '../src/main/webControl'
import { WebTurner } from '../src/main/webTurn'

const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
/** A deck of `pages` pages; `sig` what stands on a page, `pic` its picture. */
const deck = (pages: number, o: { sig?: (p: number) => string; pic?: (p: number) => number; settled?: boolean } = {}) => {
  const s = { p: 1, wins: [{}] as BrowserWindow[] }
  const t = new WebTurner(() => s.wins, async (dir) => { s.p = Math.max(1, Math.min(pages, s.p + dir)); return { ok: true } },
    { look: async () => ({ sig: (o.sig ?? ((p) => `p${p}`))(s.p), at: null, loading: false }), picture: async () => new Uint8Array(400).fill((o.pic ?? ((p) => p * 20))(s.p)) })
  t.reset(o.settled === false ? Date.now() : Date.now() - 60_000)
  return { s, t }
}
/** Presses that do not wait for the watching of the one before, as a person in a hurry does. */
const quick = async (t: WebTurner, dirs: (1 | -1)[]): Promise<string> => {
  const all: Promise<{ result: string }>[] = []
  for (const d of dirs) { all.push(t.turn(d)); await wait(50) }
  return (await all[all.length - 1]).result
}

describe('Round 223: Next pressed quickly in a web slide show', () => {
  it('goes on from the last page at once', async () => {
    const { s, t } = deck(3)
    expect(await quick(t, [1, 1, 1])).toBe('end')
    expect(s.p).toBe(3)
  })
  it('the same backwards, after turning round', async () => {
    const { t } = deck(3)
    expect(await quick(t, [1, 1, -1, -1, -1])).toBe('end')
  })
  it('does not leave a page that has more', async () => {
    const { t } = deck(9)
    expect(await quick(t, [1, 1, 1, 1])).toBe('turned')
  })
  it('a page that never turned still gets the doubt, also when it is pressed quickly', async () => {
    const { t } = deck(1)
    expect(await quick(t, [1, 1])).toBe('maybe')
  })
  it('a picture that changes by itself is no proof', async () => {
    let n = 0
    const { t } = deck(1, { sig: () => 'one', pic: () => (n < 3 ? ++n * 40 : 200) })
    expect(await quick(t, [1, 1])).not.toBe('end')
  })
  it('while the page is still loading nothing is learned, and another slide starts afresh', async () => {
    const early = deck(2, { settled: false })
    expect(await quick(early.t, [1, 1])).toBe('turned')
    const { s, t } = deck(2)
    void t.turn(1); await wait(50)
    t.reset(Date.now() - 60_000); s.p = 2
    expect((await t.turn(1)).result).toBe('maybe')
  })
})

describe('Round 223: a key waits until the page has the keyboard', () => {
  type Wc = Parameters<typeof pageHasKeys>[0]
  const main = {}
  const wc = (answer: () => Promise<unknown>, o: { focused?: boolean; on?: () => boolean } = {}): Wc => {
    const f = { executeJavaScript: answer }
    return { mainFrame: main, get focusedFrame() { return (o.on ?? (() => true))() ? f : main }, isFocused: () => o.focused !== false } as unknown as Wc
  }
  const took = async (w: Wc): Promise<number> => { const t = Date.now(); await pageHasKeys(w, 150); return Date.now() - t }
  it('goes on as soon as the page says yes', async () => {
    let n = 0
    expect(await took(wc(async () => ++n >= 3))).toBeLessThan(100)
    expect(n).toBe(3)
  })
  it('waits for the browser to give it the keys, and one answer is enough in a window without the focus', async () => {
    let asked = 0, looks = 0
    await took(wc(async () => { asked++; return false }, { focused: false, on: () => ++looks > 3 }))
    expect([asked, looks]).toEqual([1, 4])
  })
  it('never waits long: a page that hangs, says no or is gone', async () => {
    for (const a of [() => new Promise(() => {}), async () => false, async () => { throw new Error('gone') }]) { const ms = await took(wc(a)); expect(ms).toBeGreaterThanOrEqual(140); expect(ms).toBeLessThan(400) }
  })
})
