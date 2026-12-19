import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { FrameClock } from '../src/shared/stream'

// Round 127: the page's paints and the stream's clock are two 30 fps clocks out of step. With Windows-like timing (paints
// jittering around the tick, the timer firing in ~16 ms steps) two paints often land between ticks: the first was lost and the
// next tick repeated the one before. keepOne sends both.
function run(keepOne: boolean, seed = 7): { sent: number[]; repeats: number; kept: number; maxLag: number } {
  let now = 0
  let tick = null as (() => void) | null
  const sent: number[] = []
  const pushedAt = new Map<number, number>()
  let maxLag = 0
  const c = new FrameClock(30, (f) => { const id = f[0] | (f[1] << 8); sent.push(id); maxLag = Math.max(maxLag, now - (pushedAt.get(id) ?? now)); return true }, () => now,
    (fn) => { tick = fn; return 1 as never }, () => { tick = null })
  c.keepOne = keepOne
  let r = seed
  const rnd = (): number => { r = (r * 1103515245 + 12345) & 0x7fffffff; return r / 0x7fffffff }
  // A 30 fps page whose paints arrive with up to ±12 ms of jitter, ticks every ~15.6 ms (Windows' default timer step).
  const paints: number[] = []
  for (let i = 0; i < 300; i++) paints.push(i * (1000 / 30) + (rnd() - 0.5) * 24 + 5)
  paints.sort((a, b) => a - b)
  let p = 0
  let id = 1
  c.start()
  for (now = 0; now < 300 * (1000 / 30); now += 15.6) {
    while (p < paints.length && paints[p] <= now) {
      const n = id++; pushedAt.set(n, paints[p]); const f = new Uint8Array([n & 255, n >> 8]); c.push(f); p++
    }
    tick?.()
  }
  return { sent, repeats: c.repeats, kept: c.kept, maxLag }
}

describe('Round 127: no picture lost when two paints land between two ticks', () => {
  it('loses pictures without keepOne (the old behaviour, kept for the other users of the clock)', () => {
    const old = run(false)
    const distinct = new Set(old.sent).size
    expect(old.repeats).toBeGreaterThan(10)
    expect(distinct).toBeLessThan(290)
  })

  it('sends every picture, in order, at most about one frame later, with keepOne', () => {
    const now = run(true)
    const distinct = [...new Set(now.sent)]
    expect(distinct.length).toBeGreaterThanOrEqual(295) // of 300 paints (the last may not have had its turn yet)
    for (let i = 1; i < distinct.length; i++) expect(distinct[i]).toBeGreaterThan(distinct[i - 1])
    expect(now.kept).toBeGreaterThan(10)
    expect(now.repeats).toBeLessThan(run(false).repeats)
    expect(now.maxLag).toBeLessThan(2 * (1000 / 30) + 16)
  })

  it('a page painting faster than the stream still drops in-between pictures and does not fall behind', () => {
    let now = 0
    let tick = null as (() => void) | null
    const sent: number[] = []
    const c = new FrameClock(30, (f) => { sent.push(f[0] | (f[1] << 8)); return true }, () => now, (fn) => { tick = fn; return 1 as never }, () => { tick = null })
    c.keepOne = true
    c.start()
    let id = 1
    for (now = 0; now < 2000; now += 1) {
      if (now % 16 === 0) { const n = id++; c.push(new Uint8Array([n & 255, n >> 8])) } // ~60 paints a second
      if (now % 11 === 0) tick?.()
    }
    const last = sent[sent.length - 1]
    expect(id - 1 - last).toBeLessThanOrEqual(3) // never more than one or two pictures behind the newest
    expect(sent.length).toBeGreaterThan(55)
  })

  it('is switched on for the stream drawing process only, and logged', () => {
    const src = readFileSync(join(__dirname, '../src/main/captureHelper.ts'), 'utf8')
    expect(src).toContain('pacer.keepOne = true')
    expect(src).toContain("kept: d('kept')")
  })
})
