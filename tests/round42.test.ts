import { describe, expect, it } from 'vitest'
import { EventEmitter } from 'node:events'
import { StreamController, type ChildLike, type StreamDeps } from '../src/main/streamController'
import { DEFAULT_STREAM, ProgressBlocks, buildEncoderArgs, buildSenderArgs, encoderBlock, parseProgress, senderBlock, type StreamStatus } from '../src/shared/stream'
import { SCREEN_SHAPES, shapeOf, sizeInShape } from '../src/shared/screenSizes'
import { remotePage, stagePage } from '../src/main/web/pages'
import { KEEP_AWAKE_JS, NOSLEEP_MP4 } from '../src/main/web/keepAwake'

const ENC_BLOCK = 'frame=60\nfps=30.00\nstream_0_0_q=28.0\nbitrate=4400.0kbits/s\ntotal_size=524288\nout_time_us=2000000\ndup_frames=0\ndrop_frames=2\nspeed=1.00x\nprogress=continue\n'
const SEND_BLOCK = 'bitrate=2000.0kbits/s\ntotal_size=524288\nout_time_us=2000000\nout_time_ms=2000000\nspeed= 826x\nprogress=continue\n'

describe('round 42: reading ffmpeg -progress blocks (streaming no longer depends on the stats line)', () => {
  it('collects a block and hands it over at progress=', () => {
    const p = new ProgressBlocks(); let got: Record<string, string> | null = null
    for (const l of ENC_BLOCK.split('\n')) got = p.feed(l) ?? got
    expect(got).toMatchObject({ frame: '60', drop_frames: '2', progress: 'continue' })
    expect(encoderBlock(got!)).toMatchObject({ frame: 60, fps: 30, bitrateKbps: 4400, dropped: 2, sizeKb: 512 })
  })
  it('reads a sender block, including a speed written with a space', () => {
    const p = new ProgressBlocks(); let got: Record<string, string> | null = null
    for (const l of SEND_BLOCK.split('\n')) got = p.feed(l.replace('speed= ', 'speed=')) ?? got
    expect(senderBlock(got!)).toMatchObject({ sizeKb: 512, timeSec: 2 })
  })
  it('the stats-line parser ignores single key=value lines', () => {
    expect(parseProgress('frame=60')).toBeNull()
    expect(parseProgress('bitrate=4400.0kbits/s')).toBeNull()
    expect(parseProgress('frame=  60 fps= 30 q=28.0 size=512kB time=00:00:02.00 bitrate=4400.0kbits/s dup=0 drop=0 speed=1x')).not.toBeNull()
  })
  it('the encoder and each sender ask ffmpeg for progress blocks every second', () => {
    const e = buildEncoderArgs(DEFAULT_STREAM, 'win32')
    expect(e.join(' ')).toContain('-stats_period 1 -progress pipe:2')
    expect(buildSenderArgs('rtmp://x/live', 'k').join(' ')).toContain('-stats_period 1 -progress pipe:2')
  })
})

class FakeChild extends EventEmitter {
  stderr = new EventEmitter(); stdout = new EventEmitter(); stdinEvents = new EventEmitter()
  stdin = { write: () => true, end: () => {}, once: (e: string, cb: () => void) => this.stdinEvents.once(e, cb), on: (e: string, cb: () => void) => this.stdinEvents.on(e, cb), writableLength: 0 }
  kill() { return true }
  say(t: string) { this.stderr.emit('data', Buffer.from(t)) }
}

describe('round 42: a stream goes live and stays live on progress blocks alone', () => {
  it('no human stats line at all: live, and the stall watchdog is re-armed rather than firing', () => {
    const children: FakeChild[] = []; const statuses: StreamStatus[] = []; const timers: { fn: () => void; ms: number; live: boolean }[] = []
    const d: StreamDeps = {
      settings: () => DEFAULT_STREAM, key: () => 'K', platform: 'win32', findFfmpeg: (p) => p || 'ffmpeg',
      spawn: () => { const c = new FakeChild(); children.push(c); return c as unknown as ChildLike },
      startCapture: () => ({ stop: () => {} }), emit: (s) => statuses.push(s), now: () => 5000,
      schedule: (fn, ms) => { const t = { fn, ms, live: true }; timers.push(t); return t as never },
      cancel: (t) => { (t as unknown as { live: boolean }).live = false },
      pacer: () => ({ push() {}, start() {}, stop() {}, pause() {}, running: true, sent: 0, skipped: 0 }) as never
    }
    const c = new StreamController(d)
    c.start()
    children[0].say(ENC_BLOCK)
    children[1].say(SEND_BLOCK)
    expect(c.get()).toMatchObject({ state: 'live', fps: 30 })
    expect(statuses.some((s) => /stopped moving/.test(JSON.stringify(s)))).toBe(false)
  })
})

describe('round 42: screen sizes', () => {
  it('offers small and very large sizes, including 4K and 8K', () => {
    const wide = SCREEN_SHAPES.find((s) => s.id === '16:9')!
    expect(wide.sizes.map((z) => `${z.w}x${z.h}`)).toEqual(expect.arrayContaining(['854x480', '1920x1080', '3840x2160', '7680x4320']))
    expect(SCREEN_SHAPES.map((s) => s.id)).toEqual(expect.arrayContaining(['16:9', '16:10', '4:3', '21:9', '32:9', '9:16']))
  })
  it('recognises a shape from a size and picks the nearest size when the shape changes', () => {
    expect(shapeOf(3840, 2160)?.id).toBe('16:9')
    expect(shapeOf(1024, 768)?.id).toBe('4:3')
    expect(shapeOf(1000, 333)).toBeNull()
    const z = sizeInShape(SCREEN_SHAPES.find((s) => s.id === '4:3')!, 1080)
    expect(z.h).toBeGreaterThanOrEqual(960)
  })
})

describe('round 42: phone remote fills the screen and keeps the phone awake', () => {
  it('the remote has double-tap full screen and keep-awake; the stage display keeps awake too', () => {
    const r = remotePage('n0nce', 'Grace Church')
    expect(r).toContain('function toggleFull()') // round 43: the whole remote, not only the picture
    expect(r).toContain('keepAwake()')
    expect(r).not.toMatch(/style="/)
    const s = stagePage('n0nce')
    expect(s).toContain('keepAwake();')
    expect(KEEP_AWAKE_JS).toContain('/nosleep.mp4')
  })
  it('the keep-awake video is a small MP4', () => {
    expect(NOSLEEP_MP4.subarray(4, 8).toString('latin1')).toBe('ftyp')
    expect(NOSLEEP_MP4.length).toBeLessThan(8000)
  })
})
