import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { FrameClock } from '../src/shared/stream'
import { SETTLE_GAP } from '../src/shared/videoClock'

/** A page painting every 33.3 ms and an encoder that takes frames only when `open()` says so. */
function run(open: (t: number) => boolean, ms: number): { offsets: number[] } {
  let now = 0
  const box: { tick: (() => void) | null } = { tick: null }
  const c = new FrameClock(30, () => open(now), () => now, (fn) => { box.tick = fn; return 1 as never }, () => { box.tick = null })
  c.start()
  c.align(0)
  const offsets: number[] = []
  let nextPaint = 0
  for (now = 0; now <= ms; now += 4) {
    if (now >= nextPaint) { c.push(new Uint8Array(4)); nextPaint += 1000 / 30 }
    box.tick?.()
    if (now % 1000 === 0 && now > 0) { const o = c.pictureOffset(); if (o !== null) offsets.push(o) }
  }
  return { offsets }
}

describe('round 133: how late the pictures go out (FrameClock.pictureOffset)', () => {
  it('is about zero (within a frame) when the encoder takes every frame on time', () => {
    const { offsets } = run(() => true, 6000)
    for (const o of offsets) { expect(o).toBeLessThanOrEqual(5); expect(o).toBeGreaterThan(-40) } // the 4 ms tick
  })
  it('shows the delay when the encoder holds frames back (each goes out late with a newer picture)', () => {
    // The encoder takes nothing for the first 0.44 s, then every frame at once as it is due (a fixed 0.44 s behind).
    let taken = 0
    const { offsets } = run((t) => { if (t < 440 || taken >= Math.floor((t - 440) / (1000 / 30)) + 1) return false; taken++; return true }, 6000)
    const late = offsets.slice(2)
    for (const o of late) { expect(o).toBeGreaterThan(380); expect(o).toBeLessThan(480) }
  })
})

describe('round 133: LeurCast uses it', () => {
  const ctl = readFileSync(join(__dirname, '../src/main/streamController.ts'), 'utf8')
  const helper = readFileSync(join(__dirname, '../src/main/captureHelper.ts'), 'utf8')
  const proc = readFileSync(join(__dirname, '../src/main/captureProcess.ts'), 'utf8')
  const idx = readFileSync(join(__dirname, '../src/main/index.ts'), 'utf8')
  it('the drawing process reports it, and the video sound is placed by it', () => {
    expect(helper).toContain("send('P', b)")
    expect(proc).toContain("type === 'P' && body.length === 8) ev.pictureOffset?.(body.readDoubleLE(0))")
    expect(ctl).toContain('const w = origin - this.pump.skippedMs + this.picOffsetMs + this.lip.ms + ((f0 + i) * 1000) / VS_RATE')
  })
  it('the stream clock runs only once the audience screen really plays', () => {
    expect(idx).toContain("playing: m.playing && st.status === 'playing'")
    expect(SETTLE_GAP).toBe(0.25)
  })
})

describe('round 134: the audio device no longer sets the timing of LeurCast\'s sound', () => {
  it('LeurCast\'s sound leads the mix; the device\'s clock is evened out on its own branch', async () => {
    const { audioPlan, DEVICE_CLOCK_FILTER } = await import('../src/shared/streamMix')
    const f = audioPlan({ device: true, page: true, micGain: 1 }).filter!
    expect(f).toContain(`aformat=channel_layouts=stereo,${DEVICE_CLOCK_FILTER}[mic];[2:a][mic]amix=inputs=2:duration=first`)
    expect(f.indexOf(DEVICE_CLOCK_FILTER)).toBeLessThan(f.indexOf('amix'))
  })
  it('reports when the browser expects each picture on screen, and parses it', async () => {
    const { parsePictureReport } = await import('../src/shared/avSync')
    expect(parsePictureReport('LCSYNC {"w":5,"p":1.5,"id":2,"k":0,"e":28}')).toEqual({ w: 5, p: 1.5, id: 2, k: 0, e: 28 })
    expect(parsePictureReport('LCSYNC {"w":5,"p":1.5,"id":2,"k":0}')).toEqual({ w: 5, p: 1.5, id: 2, k: 0 })
  })
})
