import { describe, expect, it } from 'vitest'
import type { BrowserWindow } from 'electron'
import { DOUBT_MS, freshTurnMemory, judgeTurn, LOOK_SCRIPT, pageLook, pictureDiffers, type PageLook, type PictureChange, type TurnMemory } from '../src/shared/webTurn'
import { WebTurner } from '../src/main/webTurn'

const page = (sig: string, n?: number, of = 3): PageLook => ({ sig, at: n ? { n, of } : null, loading: false })
const known: TurnMemory = { turned: true, counter: false, sigMoves: true, doubt: null }
const judge = (before: PageLook, after: PageLook, picture: PictureChange, was = known, o: { dir?: 1 | -1; liveMs?: number; now?: number } = {}) => judgeTurn({ before, after, picture, dir: 1, liveMs: 60_000, now: 1000, ...o }, was)

describe('round 196: the end of a web slide show', () => {
  it('a page that turned is the page’s; one that stood still after it had turned before is its end', () => {
    expect(judge(page('a'), page('b'), 'changed').result).toBe('turned')
    expect(judge(page('c'), page('c'), 'same').result).toBe('end')
    expect(judge(page('a'), page('a'), 'same', known, { dir: -1 }).result).toBe('end')
    expect(judge(page('c'), page('c'), 'changed').result).toBe('turned') // an animation inside the page
  })
  it('a page that never turned (one page, or not loaded yet) asks once more, and is left alone while it comes up', () => {
    expect(judge(page('a'), page('a'), 'same', freshTurnMemory(), { liveMs: 800 })).toEqual({ result: 'turned', memory: freshTurnMemory() })
    const one = judge(page('a'), page('a'), 'same', freshTurnMemory()); expect(one.result).toBe('maybe')
    expect(judge(page('a'), page('a'), 'same', one.memory, { now: 3000 }).result).toBe('end')
    expect(judge(page('a'), page('a'), 'same', one.memory, { now: 1001 + DOUBT_MS }).result).toBe('maybe') // too long ago
    expect(judge(page('a'), page('a'), 'same', one.memory, { dir: -1 }).result).toBe('maybe') // the other way
    expect(judge(page('a'), { ...page('a'), loading: true }, 'same').result).toBe('turned')
    expect(judge(page(''), page('a'), 'changed', freshTurnMemory(), { liveMs: 900 }).memory.turned).toBe(false) // it was only appearing
  })
  it('a page that moves all the time: said first, then left', () => {
    const one = judge(page('c'), page('c'), 'moving'); expect(one.result).toBe('maybe'); expect(judge(page('c'), page('c'), 'moving', one.memory).result).toBe('end')
    const w = { ...known, sigMoves: false }, a = judge(page('c'), page('c'), 'moving', w), b = judge(page('c'), page('c'), 'moving', a.memory)
    expect([a.result, b.result, judge(page('c'), page('c'), 'moving', b.memory).result]).toEqual(['maybe', 'maybe', 'end'])
  })
  it('believes a counter once it has moved with a turn', () => {
    const m = judge(page('a', 1), page('b', 2), 'changed', freshTurnMemory()).memory; expect(m.counter).toBe(true)
    expect(judge(page('b', 2), page('b', 2), 'same', m).result).toBe('turned') // slow, but not the last page
    expect(judge(page('c', 3), page('c', 3), 'same', m).result).toBe('end'); expect(judge(page('c', 3), page('c', 3), 'moving', m).result).toBe('end')
    expect(judge(page('c', 3), page('a', 1), 'changed', m).result).toBe('end') // it started over
    expect(judge(page('c', 3), page('c2', 3), 'moving', m).result).toBe('turned'); expect(judge(page('c', 3), page('c', 3), 'changed', m).result).toBe('turned') // its last page still builds
    expect(judge(page('a', 1), page('a', 1), 'same', m, { dir: -1 }).result).toBe('end')
    expect(judge(page('c', 3), page('c', 3), 'moving', { ...m, counter: false, sigMoves: false }).result).toBe('maybe') // not proved yet: words like 3/3 in the page
  })
  it('puts the frames together; a counter counts only when there is one', () => {
    const f = (sig: string, ...at: [number, number][]) => ({ sig, at: at.map(([n, of]) => ({ n, of })), loading: false })
    expect(pageLook([f('u|Hello|2 / 9', [2, 9], [2, 9]), f('v')])).toEqual({ sig: 'u|Hello||v', at: { n: 2, of: 9 }, loading: false })
    expect(pageLook([f('u', [2, 9], [1, 3])]).at).toBeNull(); expect(pageLook([]).at).toBeNull()
    expect(() => new Function(`return ${LOOK_SCRIPT}`)).not.toThrow()
  })
  it('a stray pixel is not another picture', () => {
    const a = new Uint8Array(4000), b = Uint8Array.from(a); b[0] = 200; b[8] = 200
    expect(pictureDiffers(a, b)).toBe(false); for (let i = 0; i < 40; i++) b[i * 4] = 200
    expect(pictureDiffers(a, b)).toBe(true); expect(pictureDiffers(a, null)).toBe(true); expect(pictureDiffers(null, null)).toBe(false)
  })
})

describe('round 196: watching the page', () => {
  const deck = (pages: number) => {
    const s = { p: 1, keys: 0, wins: [{}] as BrowserWindow[], ok: true }
    const pic = (): Uint8Array => new Uint8Array(400).fill(s.p * 20)
    const t = new WebTurner(() => s.wins, async (dir) => { s.keys++; if (s.ok) s.p = Math.max(1, Math.min(pages, s.p + dir)); return s.ok && s.wins.length ? { ok: true } : { ok: false, message: 'Open the audience screen first.' } },
      { look: async () => page(`p${s.p}`), picture: async () => pic() })
    t.reset(Date.now() - 60_000)
    return { s, t }
  }
  it('turns, turns, and says the end; the key is always sent at once', async () => {
    const { s, t } = deck(3)
    expect((await t.turn(1)).result).toBe('turned'); expect((await t.turn(1)).result).toBe('turned'); expect((await t.turn(1)).result).toBe('end'); expect(s.keys).toBe(3)
    expect((await t.turn(-1)).result).toBe('turned')
  })
  it('quick presses are the page’s; only the last one is judged', async () => {
    const { t } = deck(2)
    await t.turn(1)
    expect((await Promise.all([t.turn(1), t.turn(1), t.turn(1)])).map((r) => r.result)).toEqual(['turned', 'turned', 'end'])
  })
  it('another slide went live meanwhile: nothing is decided', async () => {
    const { t } = deck(1), r = t.turn(1)
    setTimeout(() => t.reset(), 200); expect((await r).result).toBe('turned')
  })
  it('no audience screen: says why, and the next press goes on', async () => {
    const { s, t } = deck(3); await t.turn(1); s.wins = [] // just closed
    expect(await t.turn(1)).toEqual({ result: 'maybe', message: 'Open the audience screen first.' }); expect((await t.turn(1)).result).toBe('end')
  })
})
