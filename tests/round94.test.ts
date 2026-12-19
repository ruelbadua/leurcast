import { describe, expect, it } from 'vitest'
import { spawn, spawnSync } from 'node:child_process'
import { createServer, type Server, type Socket } from 'node:net'
import { DEFAULT_STREAM, FrameClock, audioInputArgs, buildEncoderArgs } from '../src/shared/stream'

const HAS = spawnSync('ffmpeg', ['-version']).status === 0
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** The user's log (Windows, Intel graphics encoder, a microphone): painted 150, sent 149, repeats 121, maxLateMs 2200. */
describe('round 94: the video clock follows the encoder that really reads', () => {
  const rig = (accept: (count: number) => boolean, opts: { prefill?: number; stuckMs?: number } = {}) => {
    let now = 0
    let tick: (() => void) | null = null
    const sent: number[] = []
    const c = new FrameClock(30, (f) => { if (!accept(sent.length)) return false; sent.push(f[0]); return true }, () => now,
      (fn) => { tick = fn; return 1 as never }, () => {}, 5, opts.prefill ?? 3, opts.stuckMs ?? 3000)
    const paintEvery = 1000 / 30
    let nextPaint = 0
    let pic = 0
    const run = (ms: number) => {
      const end = now + ms
      while (now < end) {
        now += 1
        if (now >= nextPaint) { c.push(new Uint8Array([++pic % 256])); nextPaint += paintEvery }
        if (now % 11 === 0) tick?.()
      }
    }
    c.push(new Uint8Array([0]))
    return { c, sent, run, start: () => c.start(), pic: () => pic }
  }
  const uniqueShare = (xs: number[]) => xs.filter((x, i) => i === 0 || x !== xs[i - 1]).length / xs.length

  it('an encoder still opening its sound device for 2.2 s: no debt, every frame afterwards a new picture', () => {
    let open = false
    const r = rig((n) => n < 3 || open) // the connection holds 3 frames; the encoder reads none while it opens
    r.start()
    r.run(2200)
    expect(r.sent).toHaveLength(3)
    open = true
    const from = r.sent.length
    r.run(5000)
    const after = r.sent.slice(from + 4)
    expect(after.length).toBeGreaterThan(140)
    expect(uniqueShare(after)).toBeGreaterThan(0.95)
    expect(r.c.resynced).toBeGreaterThan(55)
    expect(r.c.takeStats().maxLateMs).toBeLessThan(300)
  })
  it('the same with the round 93 clock: the 2.2 s were repaid with copies, about 1 frame in 5 a new picture', () => {
    let open = false
    // ffmpeg 7+ reads an input only while it is not ahead of the others: the pictures go in step with the live sound
    let budget = 0
    const r = rig((n) => n < 3 || (open && budget-- > 0), { prefill: Infinity, stuckMs: Infinity })
    r.start()
    r.run(2200)
    open = true
    const from = r.sent.length
    for (let i = 0; i < 10; i++) { budget += 15; r.run(500) } // the sound arrives in 0.5 s pieces: 15 frames each
    expect(uniqueShare(r.sent.slice(from))).toBeLessThan(0.3)
  })
  it('the same encoder (ffmpeg 7+, in step with sound in 0.5 s pieces) with this clock: new pictures', () => {
    let open = false
    let budget = 0
    const r = rig((n) => n < 3 || (open && budget-- > 0))
    r.start()
    r.run(2200)
    open = true
    const from = r.sent.length
    for (let i = 0; i < 10; i++) { budget += 15; r.run(500) }
    expect(uniqueShare(r.sent.slice(from))).toBeGreaterThan(0.9)
  })
  it('an encoder frozen for 2.5 s at a time (Windows starving it) keeps its backlog and gets every frame afterwards (round 92)', () => {
    let open = true
    const r = rig(() => open)
    r.start()
    r.run(1000)
    for (let i = 0; i < 4; i++) { open = false; r.run(2500); open = true; r.run(400) }
    expect(r.c.resynced).toBe(0)
    expect(r.c.lost).toBe(0)
  })
  it('a picture is turned into bytes only when the encoder can take it', () => {
    let open = true
    let made = 0
    let now = 0
    let tick: (() => void) | null = null
    const c = new FrameClock(30, () => true, () => now, (fn) => { tick = fn; return 1 as never }, () => {}, 5, 3, 3000, 6, () => open)
    c.push(() => { made++; return new Uint8Array([0]) }); c.start()
    open = false
    for (let i = 1; i <= 30; i++) { now = i * 11; c.push(() => { made++; return new Uint8Array([i]) }); tick!() }
    expect(made).toBe(1)
    expect(c.skipped).toBeGreaterThan(20)
  })
  it('Windows microphone sound comes in 50 ms pieces', () => {
    expect(audioInputArgs('Microphone (USB)', 'win32').join(' ')).toContain('-audio_buffer_size 50 -f dshow -i audio=Microphone (USB)')
    expect(audioInputArgs('x', 'linux').join(' ')).not.toContain('audio_buffer_size')
  })
  it('a backlog that never clears for 3 s is dropped, not repaid; a short hold-up is still repaid in full', () => {
    let budget = 0
    const r = rig(() => budget-- > 0)
    r.start()
    budget = 3; r.run(10) // the first frames, then the encoder reads only as fast as real time, 1.5 s behind
    r.run(1500)
    for (let i = 0; i < 20; i++) { budget += 15; r.run(500) }
    expect(r.c.resynced).toBeGreaterThan(30)
    const tail = r.sent.slice(-60)
    expect(uniqueShare(tail)).toBeGreaterThan(0.9)
  })
})

// ffmpeg 6.1 (the one here) reads the picture input ahead of the sound, so it does not show the user's problem (ffmpeg 7+ does);
// this checks that the new clock costs nothing with a real encoder and late, live sound.
describe.skipIf(!HAS)('round 94: real ffmpeg, live sound that starts 2 s late and arrives in 0.5 s pieces (like a Windows microphone)', () => {
  const W = 160, H = 90
  const listen = (onConn: (s: Socket) => void) => new Promise<{ srv: Server; port: number }>((res) => {
    const srv = createServer(onConn)
    srv.listen(0, '127.0.0.1', () => res({ srv, port: (srv.address() as { port: number }).port }))
  })
  const run = async (clockOpts: { prefill?: number; stuckMs?: number }) => {
    let sock: Socket | null = null
    let pic = 0
    const clock = new FrameClock(30, (f) => {
      if (!sock || sock.destroyed || sock.writableLength >= f.length * 6) return false
      sock.write(f); return true
    }, undefined, undefined, undefined, 5, clockOpts.prefill ?? 6, clockOpts.stuckMs ?? 3000)
    const picture = (i: number) => Buffer.alloc(W * H * 4, 16 + (i % 30) * 7)
    clock.push(picture(0))
    const painter = setInterval(() => clock.push(picture(++pic)), 1000 / 30)
    const v = await listen((s) => { sock = s; s.on('error', () => {}); clock.pause(); clock.start() })
    let feeder: ReturnType<typeof setInterval> | null = null
    const a = await listen((s) => {
      s.on('error', () => {})
      // the sound device takes 2 s to open, then delivers live sound in 0.5 s pieces
      setTimeout(() => { s.write(Buffer.alloc(192000)); feeder = setInterval(() => { if (!s.destroyed) s.write(Buffer.alloc(192000)) }, 500) }, 2000) // 0.5 s of 48 kHz stereo f32 (Round 123)
    })
    const cfg = { ...DEFAULT_STREAM, width: W, height: H, fps: 30, videoKbps: 400, encoder: 'libx264' as const, audioDevice: '' }
    const args = buildEncoderArgs(cfg, 'linux', { videoInput: `tcp://127.0.0.1:${v.port}`, appAudioPort: a.port, meter: false })
      .map((x) => (x === 'pipe:1' ? '-' : x)).map((x) => (x === 'mpegts' ? 'nut' : x)).filter((x, i, all) => x !== '-muxdelay' && all[i - 1] !== '-muxdelay' && x !== '-muxpreload' && all[i - 1] !== '-muxpreload')
    const p = spawn('ffmpeg', args, { stdio: ['ignore', 'pipe', 'pipe'] })
    const chunks: Buffer[] = []
    p.stdout.on('data', (d: Buffer) => chunks.push(d))
    p.stderr.on('data', () => {})
    await sleep(9000)
    const gone = new Promise((res) => p.on('exit', res))
    p.kill('SIGINT')
    await gone
    clearInterval(painter); if (feeder) clearInterval(feeder); clock.stop()
    v.srv.close(); a.srv.close()
    // the centre pixel's brightness of every frame in the stream
    const dec = spawnSync('ffmpeg', ['-loglevel', 'error', '-i', '-', '-map', '0:v', '-vf', 'crop=2:2', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { input: Buffer.concat(chunks), maxBuffer: 64 << 20 })
    const y = [...dec.stdout].filter((_, i) => i % 4 === 0)
    const steady = y.slice(Math.max(0, y.length - 150)) // the last 5 s
    let changes = 0
    for (let i = 1; i < steady.length; i++) if (Math.abs(steady[i] - steady[i - 1]) > 3) changes++
    return { frames: y.length, uniquePerSec: changes / (steady.length / 30), stats: clock.takeStats() }
  }
  it('every frame of the stream is a new picture (about 30 a second)', async () => {
    const now = await run({})
    expect(now.frames).toBeGreaterThan(150)
    expect(now.uniquePerSec).toBeGreaterThan(25)
  }, 30_000)
})
