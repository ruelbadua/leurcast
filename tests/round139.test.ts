import { describe, expect, it } from 'vitest'
import { EventEmitter } from 'node:events'
import { createServer, type Socket } from 'node:net'
import { spawn, spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { FrameClock, buildEncoderArgs, DEFAULT_STREAM, type StreamSettings } from '../src/shared/stream'
import { StreamController, type ChildLike, type StreamDeps } from '../src/main/streamController'
import { lowPriority } from '../src/main/lipProbe'

const HAS = spawnSync('ffmpeg', ['-version']).status === 0

/** A clock on fake time whose encoder connection is "full" except when the test makes room, as ffmpeg taking the pictures late. */
function lateEncoder(forgive: boolean) {
  let t = 1000
  const timers: (() => void)[] = []
  let room = 0
  const written: Uint8Array[] = []
  const c = new FrameClock(30, (f) => { if (room <= 0) return false; room--; written.push(f); return true }, () => t,
    (fn) => { timers.push(fn); return 1 as never }, () => {}, 5, 3, 3000, 6, () => room > 0)
  c.forgive = forgive
  c.start()
  c.align(t)
  let n = 0
  // For `ms`: a new picture every frame; ticks every 11 ms; every 100 ms the encoder takes 3 frames, each only after its due time.
  const run = (ms: number): void => {
    const end = t + ms
    let nextPaint = t, nextTake = t + 100
    while (t < end) {
      t += 11
      if (t >= nextPaint) { c.push(new Uint8Array([n++ & 255])); nextPaint += 1000 / 30 }
      if (t >= nextTake) { room += 3; nextTake += 100 }
      c.tick()
    }
  }
  return { c, run, written, get now() { return t } }
}

describe('Round 139: the feed for OBS no longer turns a late encoder into repeated pictures', () => {
  it('off (the stream\'s own rule): a connection full at every due time stays full, and the clock keeps its timeline', () => {
    const h = lateEncoder(false)
    h.run(10_000)
    expect(h.c.shift).toBe(0)
    expect(h.c.resynced).toBe(0)
    expect(h.c.skipped).toBeGreaterThan(300)
  })

  it('on: the timeline moves later in steps of 0.2 s, is kept when lined up again, and is counted in the picture offset', () => {
    const h = lateEncoder(true)
    h.run(3500)
    expect(h.c.shift).toBeCloseTo(200, 0) // one step after a full window
    const s = h.c.shift
    h.c.pictureOffset()
    h.c.align(h.now - 5000) // LeurCast lines the picture up with its sound again (81 times in the user's log)
    h.c.tick()
    expect(h.c.shift).toBe(s) // kept: the backlog does not come back
    h.run(1000)
    const off = h.c.pictureOffset()
    expect(off).not.toBeNull()
    expect(off!).toBeGreaterThanOrEqual(s - 1) // the picture is that much newer than its place, and the video's sound follows it
    expect(h.c.resynced).toBeGreaterThan(0)
  })

  it('on, with an encoder that keeps up: nothing moves', () => {
    let t = 0
    const timers: (() => void)[] = []
    const c = new FrameClock(30, () => true, () => t, (fn) => { timers.push(fn); return 1 as never }, () => {}, 5, 3, 3000, 6, () => true)
    c.forgive = true
    c.start(); c.align(0)
    for (let i = 0; i < 1000; i++) { t += 11; if (i % 3 === 0) c.push(new Uint8Array([i & 255])); c.tick() }
    expect(c.shift).toBe(0)
    expect(c.skipped).toBe(0)
  })

  it.skipIf(!HAS)('with the real ffmpeg: the encoder\'s sound 2 s late (as in the user\'s log) no longer repeats pictures once the clock follows', async () => {
    const run = async (forgive: boolean, LAG = 2000): Promise<{ repeatedLate: number; frames: number; shift: number }> => {
      const W = 320, H = 180, FPS = 30, FB = W * H * 4, DEPTH = 24, SECS = 24
      let vs: Socket | null = null, as: Socket | null = null
      const clock = new FrameClock(FPS, (f) => { if (!vs || vs.writableLength >= FB * DEPTH) return false; vs.write(f); return true },
        undefined, undefined, undefined, 5, DEPTH, undefined, undefined, () => !!vs && vs.writableLength < FB * DEPTH)
      clock.keepOne = true
      clock.forgive = forgive
      const vsrv = createServer((s) => { vs = s; s.on('error', () => {}); clock.pause(); clock.start() })
      const asrv = createServer((s) => { as = s; s.on('error', () => {}) })
      await new Promise<void>((r) => vsrv.listen(0, '127.0.0.1', () => r()))
      await new Promise<void>((r) => asrv.listen(0, '127.0.0.1', () => r()))
      const cfg: StreamSettings = { ...DEFAULT_STREAM, width: W, height: H, fps: FPS, videoKbps: 500, audioDevice: '' }
      const args = buildEncoderArgs(cfg, 'linux', { appAudioPort: (asrv.address() as { port: number }).port, videoInput: `tcp://127.0.0.1:${(vsrv.address() as { port: number }).port}`, encoder: 'libx264', meter: false })
      args.splice(args.length - 1, 1, '-t', String(SECS), 'pipe:1')
      const ff = spawn('ffmpeg', args, { stdio: ['ignore', 'pipe', 'ignore'] })
      const out: Buffer[] = []
      ff.stdout.on('data', (b: Buffer) => out.push(b))
      let n = 0
      // each picture shows its number as 16 black or white bars, so no two pictures can encode alike
      const bars = (k: number): Uint8Array => { const f = new Uint8Array(FB); for (let x = 0; x < W; x++) { const v = (k >> Math.floor(x / (W / 16))) & 1 ? 255 : 0; for (let y = 0; y < H; y++) { const o = (y * W + x) * 4; f[o] = f[o + 1] = f[o + 2] = v; f[o + 3] = 255 } } return f }
      const paint = setInterval(() => { clock.push(bars(n++)) }, 1000 / FPS)
      // the sound: real time, but its timeline starts LAG ms after the picture's, as a late audio device made the encoder's sound
      let t0 = -1, sent = 0
      const pump = setInterval(() => {
        if (!as) return
        const t = performance.now()
        if (t0 < 0) { t0 = t; clock.align(t0) }
        if (t - t0 < LAG) return
        const due = Math.floor(((t - t0 - LAG) * 48000) / 1000) - sent
        if (due > 0) { as.write(Buffer.alloc(due * 8)); sent += due }
      }, 20)
      await new Promise((r) => ff.on('exit', r))
      clearInterval(paint); clearInterval(pump); clock.stop()
      ;(vs as Socket | null)?.destroy(); (as as Socket | null)?.destroy(); vsrv.close(); asrv.close()
      const md = spawnSync('ffmpeg', ['-v', 'error', '-f', 'mpegts', '-i', 'pipe:0', '-map', '0:v', '-f', 'framemd5', '-'], { input: Buffer.concat(out), maxBuffer: 1 << 26 })
        .stdout.toString().split('\n').filter((l) => /^0,/.test(l)).map((l) => l.split(',').pop()!.trim())
      const late = md.slice(-300) // the last 10 s
      let rep = 0
      for (let i = 1; i < late.length; i++) if (late[i] === late[i - 1]) rep++
      return { repeatedLate: rep / Math.max(1, late.length - 1), frames: md.length, shift: clock.shift }
    }
    const base = process.env.R139_BASE ? await run(true, 200) : null
    if (base) console.log('healthy (sound 0.2 s late):', base, 'off, 2 s late:', await run(false))
    const on = await run(true)
    console.log('real ffmpeg run, sound 2 s late, on:', on)
    expect(on.frames).toBeGreaterThan(600)
    expect(on.shift).toBeGreaterThan(0)
    expect(on.repeatedLate).toBeLessThan(0.2) // 0 alone, up to 6% with the whole suite running beside it; 76-82% before (R139_BASE=1 prints it)
  }, 90_000)
})

class FakeChild extends EventEmitter {
  stderr = new EventEmitter()
  stdout = new EventEmitter()
  stdin = { write: () => true, end: () => {}, once: () => {}, on: () => {}, writableLength: 0 }
  kill() { return true }
}

describe('Round 139: switched on only while the drawing is for the feed for OBS and vMix alone', () => {
  it('the feed alone: on; LeurCast\'s own stream starting while the feed runs: off; a new drawing process is told again', () => {
    const told: boolean[] = []
    let captures = 0
    const cfg: StreamSettings = { ...DEFAULT_STREAM, url: 'rtmp://live.example.com/app' }
    const logs: string[] = []
    const d: StreamDeps = {
      settings: () => cfg, key: () => 'SECRET123', platform: 'win32', findFfmpeg: () => 'ffmpeg',
      spawn: () => new FakeChild() as unknown as ChildLike,
      startCapture: () => { captures++; return { stop() {}, forgive: (on: boolean) => { told.push(on) } } }, emit: () => {}, now: () => 10_000,
      schedule: () => 1 as never, cancel: () => {},
      log: (_l, m) => logs.push(m),
      pacer: () => ({ push() {}, start() {}, stop() {}, pause() {}, running: true, sent: 0, skipped: 0 }) as never
    }
    const c = new StreamController(d)
    const tell = () => (c as unknown as { tellForgive(): void }).tellForgive()
    const leave = c.feedTap({ write: () => {} }, () => {}, 'the program at 127.0.0.1')
    expect(typeof leave).toBe('function')
    expect(captures).toBe(1)
    tell(); tell()
    expect(told).toEqual([true]) // once, not on every tick
    expect(logs.some((l) => l.includes('gives up pictures the encoder is too late to take'))).toBe(true)
    c.start()
    tell()
    expect(told).toEqual([true, false])
    c.stop()
    tell()
    expect(told[told.length - 1]).toBe(true)
  })
})

describe('Round 139: the lip sync check gives way on the OBS feed', () => {
  it('its decoders get the lowest priority (a real process here)', async () => {
    const calls: [number, number][] = []
    expect(lowPriority(1234, (p, v) => { calls.push([p, v]) })).toBe(true)
    expect(calls[0][0]).toBe(1234)
    expect(lowPriority(undefined)).toBe(false)
    if (process.platform === 'linux') {
      const p = spawn('sleep', ['5'])
      try {
        expect(lowPriority(p.pid)).toBe(true)
        const nice = Number(readFileSync(`/proc/${p.pid}/stat`, 'utf8').split(') ')[1].split(' ')[16])
        expect(nice).toBe(19)
      } finally { p.kill() }
    }
  })

  it('the source: only for the feed alone (the stream keeps its checks as they were)', () => {
    const src = readFileSync('src/main/streamController.ts', 'utf8')
    expect(src).toContain('p.measure(file, from, to, this.feedOn && !isActive(this.status))')
    expect(src).toMatch(/feedOnly && this\.lipFails >= 2\) \? 60_000 : 12_000/)
  })
})
