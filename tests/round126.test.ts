import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PcmPump } from '../src/shared/appAudio'

// Round 126: the handover buffer's health goes into the log (Stream health), with no change in how the sound is handled.
describe('Round 126: stream sound health in the log', () => {
  const chunk = (frames: number) => new Float32Array(frames * 2).fill(0.1)

  it('reports how much sound waited, and resets the range after each report', () => {
    let t = 0
    const p = new PcmPump(() => t, () => 0)
    p.push(chunk(48 * 300)) // 300 ms
    p.pull() // starts the clock
    t = 50; p.pull()
    const s = p.stats()
    expect(s.lowMs).toBeGreaterThan(150)
    expect(s.highMs).toBeLessThanOrEqual(300)
    expect(s.lowMs).toBeLessThanOrEqual(s.highMs)
    expect(s.underruns).toBe(0)
    expect(s.drops).toBe(0)
    expect(s.speed).toBeGreaterThan(0.99)
    expect(s.speed).toBeLessThan(1.01)
    // Nothing pulled since: the range is just what waits now.
    const again = p.stats()
    expect(again.lowMs).toBe(again.highMs)
  })

  it('counts running dry and dropped sound', () => {
    let t = 0
    const p = new PcmPump(() => t, () => 0)
    p.push(chunk(48 * 300)); p.pull()
    t = 1000; p.pull() // a second due, only 300 ms there: runs dry
    expect(p.stats().underruns).toBe(1)
    p.push(chunk(48_000 * 3)) // far too much at once: skipped ahead
    expect(p.stats().drops).toBeGreaterThanOrEqual(1)
  })

  it('writes the numbers on the Stream health line and counts re-lining of the picture', () => {
    const src = readFileSync(join(__dirname, '../src/main/streamController.ts'), 'utf8')
    expect(src).toContain('LeurCast sound: waiting')
    expect(src).toMatch(/this\.relined\+\+/)
    expect(src).toContain('${this.soundDiag()}')
  })

  it('logs the sample rate the stream page sound runs at', () => {
    const src = readFileSync(join(__dirname, '../src/main/web/pages.ts'), 'utf8')
    expect(src).toContain("audio worklet, '+actx.sampleRate+' Hz")
  })
})
