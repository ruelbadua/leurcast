import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { RoomFollower, VideoSoundReader, VS_RATE, clockAt, cleanClock, clockScript, SETTLE_MS, type VideoClock } from '../src/shared/videoClock'

const tone = (startSec: number, sec: number): Float32Array => {
  // A recognisable signal: sample value = file time (seconds) / 1000 on both channels, so a read shows which moment it took.
  const n = Math.round(sec * VS_RATE), a = new Float32Array(n * 2)
  for (let i = 0; i < n; i++) { const v = (startSec + i / VS_RATE) / 1000; a[2 * i] = v; a[2 * i + 1] = v }
  return a
}

describe('round 132: the stream video clock', () => {
  it('moves on while playing, stands still when paused, wraps when looping', () => {
    const c: VideoClock = { id: 1, p: 10, w: 1000, on: true, loop: false, dur: 60 }
    expect(clockAt(c, 3000)).toBeCloseTo(12, 6)
    expect(clockAt({ ...c, on: false }, 9000)).toBe(10)
    expect(clockAt({ ...c, loop: true }, 1000 + 55_000)).toBeCloseTo(5, 6)
    expect(clockAt(c, 1000 + 99_000)).toBe(60)
  })

  it('follows the room: starts, settles to the room early on, then lets small drift go', () => {
    const f = new RoomFollower()
    const t0 = 100_000
    const c0 = f.update({ assetId: 7, playing: true, loop: false, positionMs: 0, seekToken: 1, at: t0 }, 200, t0)!
    expect(c0).toMatchObject({ id: 7, p: 0, w: t0, on: true })
    // The audience screen really started 0.4 s late: while settling the clock follows it.
    const c1 = f.update({ assetId: 7, playing: true, loop: false, positionMs: 600, seekToken: 1, at: t0 + 1000 }, 200, t0 + 1000)
    expect(c1).not.toBeNull()
    expect(clockAt(c1!, t0 + 1000)).toBeCloseTo(0.6, 6)
    // Later, 0.3 s or even 4 s of drift are let go (a jump mid-song is heard)...
    expect(f.update({ assetId: 7, playing: true, loop: false, positionMs: 20_000 - 300, seekToken: 1, at: t0 + 20_400 }, 200, t0 + 20_400)).toBeNull()
    expect(f.update({ assetId: 7, playing: true, loop: false, positionMs: 30_000 - 4000, seekToken: 1, at: t0 + 30_400 }, 200, t0 + 30_400)).toBeNull()
    // ...but more than 5 s is followed, and a seek, pause or new video always.
    expect(f.update({ assetId: 7, playing: true, loop: false, positionMs: 40_000 - 6000, seekToken: 1, at: t0 + 40_400 }, 200, t0 + 40_400)).not.toBeNull()
    const s = f.update({ assetId: 7, playing: true, loop: false, positionMs: 90_000, seekToken: 2, at: t0 + 41_000 }, 200, t0 + 41_000)!
    expect(s.p).toBe(90)
    const p = f.update({ assetId: 7, playing: false, loop: false, positionMs: 91_000, seekToken: 2, at: t0 + 42_000 }, 200, t0 + 42_000)!
    expect(p.on).toBe(false)
    expect(SETTLE_MS).toBeGreaterThan(1000)
  })

  it('reads the decoded sound at exactly the moment the clock gives, also across pieces and after a trim', () => {
    const r = new VideoSoundReader()
    r.restart(30)
    r.push(tone(30, 3)); r.push(tone(33, 3))
    const out = new Float32Array(960 * 2)
    // 20 ms of stream sound for the moments 31.000 s .. 31.020 s (after a 5 ms fade-in).
    r.read(out, 960, (i) => 31 + i / VS_RATE, 1)
    expect(out[2 * 900]).toBeCloseTo((31 + 900 / VS_RATE) / 1000, 7)
    r.trim(40) // nothing to forget yet (only 6 s kept)
    expect(r.bufStart).toBe(30)
  })

  it('evens out a small change of the clock and jumps for a big one (with a fade, no click)', () => {
    const r = new VideoSoundReader()
    r.restart(0); r.push(tone(0, 20))
    const n = VS_RATE / 10, out = new Float32Array(n * 2)
    let t = 5
    r.read(out, n, (i) => t + i / VS_RATE, 1); t += 0.1
    // The clock moves 30 ms: no jump, the reader closes the gap slowly (0.5% faster).
    const before = r.position
    out.fill(0); r.read(out, n, (i) => t + 0.03 + i / VS_RATE, 1)
    expect(r.position - before).toBeGreaterThan(0.1)
    expect(r.position - before).toBeLessThan(0.1 + 0.001)
    // A seek of 10 s: read from the new place.
    out.fill(0); r.read(out, n, (i) => 15 + i / VS_RATE, 1)
    expect(out[2 * (n - 1)]).toBeCloseTo((15 + (n - 1 - 240) / VS_RATE) / 1000, 3)
    let maxStep = 0
    for (let i = 1; i < n; i++) maxStep = Math.max(maxStep, Math.abs(out[2 * i] - out[2 * i - 2]))
    expect(maxStep).toBeLessThan(0.0002) // a fade, not a step
  })

  it('is silent with no video moment, and counts sound not decoded yet', () => {
    const r = new VideoSoundReader()
    r.restart(10)
    const out = new Float32Array(480 * 2)
    r.read(out, 480, () => null, 1)
    expect(out.every((x) => x === 0)).toBe(true)
    r.read(out, 480, (i) => 10 + i / VS_RATE, 1)
    expect(r.starved).toBe(480)
    expect(r.needsRestart(5)).toBe(true)
    expect(r.needsRestart(10.5)).toBe(false)
    expect(r.needsRestart(30)).toBe(true)
  })

  it('passes only clean numbers into the stream page', () => {
    expect(cleanClock({ id: 3, p: 1.5, w: 99, on: true, loop: 'yes', dur: 10 })).toEqual({ id: 3, p: 1.5, w: 99, on: true, loop: false, dur: 10 })
    expect(cleanClock({ id: '3);alert(1', p: 1, w: 1, dur: 1 })).toBeNull()
    expect(clockScript(null)).toBe('window.__lcVideoClock&&window.__lcVideoClock(null)')
  })
})

describe('round 132: the stream page and LeurCast', () => {
  const page = readFileSync(join(__dirname, '../src/main/web/pages.ts'), 'utf8')
  const ctl = readFileSync(join(__dirname, '../src/main/streamController.ts'), 'utf8')
  const net = readFileSync(join(__dirname, '../src/main/network.ts'), 'utf8')
  const idx = readFileSync(join(__dirname, '../src/main/index.ts'), 'utf8')
  it('the stream\'s own drawing process plays no video sound and follows LeurCast\'s clock', () => {
    expect(page).toContain("var VSND=q.get('vsnd')==='1'")
    expect(page).toContain('if(VSND){fgVid.addEventListener')
    expect(page).toContain('else if(window.leurcastCapture&&soundOn()){')
    expect(page).toContain('window.__lcVideoClock=function(c)')
    expect(page).toContain('var pn=performance.now();fgShown={w:Date.now()-(pn-(md.expectedDisplayTime||now))') // round 134: one reading of the clock
    expect(net).toContain("pageVideoSound ? '' : '&vsnd=1'")
    expect(idx).toContain('startCaptureProcess(network.internalOutputUrl(false)')
  })
  it('LeurCast adds the video sound by the same clock, on the stream timeline', () => {
    expect(ctl).toContain('const w = origin - this.pump.skippedMs + this.picOffsetMs + this.lip.ms + ((f0 + i) * 1000) / VS_RATE')
    expect(ctl).toContain('if (pcm.length) pcm = this.addVideoSound(pcm)')
    expect(ctl).toContain('this.makesVideoSound && this.direct && !this.directFailed')
  })
})
