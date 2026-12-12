import { describe, expect, it } from 'vitest'
import { EventEmitter } from 'node:events'
import { StreamController, type ChildLike, type StreamDeps } from '../src/main/streamController'
import { DEFAULT_STREAM, FrameClock, buildEncoderArgs, encoderProbeArgs, fasterX264, hardwareEncoders, isStreamSettings, type StreamSettings } from '../src/shared/stream'

class FakeChild extends EventEmitter {
  stderr = new EventEmitter()
  stdout = new EventEmitter()
  stdin = { write: () => true, end: () => {}, once: () => {}, on: () => {} }
  killed = 0
  kill() { this.killed++; return true }
  say(t: string) { this.stderr.emit('data', Buffer.from(t)) }
}
function make(o: { cfg?: Partial<StreamSettings>; works?: string[] } = {}) {
  const children: { c: FakeChild; args: string[] }[] = []
  const timers: { fn: () => void; ms: number; live: boolean }[] = []
  const probes: string[] = []
  const logs: string[] = []
  let now = 5000
  const d: StreamDeps = {
    settings: () => ({ ...DEFAULT_STREAM, ...o.cfg }), key: () => 'SECRET123', platform: 'win32', findFfmpeg: (p) => p || 'ffmpeg',
    spawn: (_c, args) => { const c = new FakeChild(); children.push({ c, args }); return c as unknown as ChildLike },
    startCapture: () => ({ stop() {} }), emit: () => {}, now: () => now,
    schedule: (fn, ms) => { const t = { fn, ms, live: true }; timers.push(t); return t as never },
    cancel: (t) => { (t as unknown as { live: boolean }).live = false },
    pacer: () => ({ push() {}, start() {}, stop() {}, pause() {}, running: true, sent: 0, skipped: 0 }) as never,
    log: (_l, m) => { logs.push(m) },
    ...(o.works ? { probeEncoder: async (_f: string, args: string[]) => { const e = args[args.indexOf('-c:v') + 1]; probes.push(e); return o.works!.includes(e) } } : {})
  }
  const c = new StreamController(d)
  const encoders = () => children.filter((x) => x.args.includes('pipe:1'))
  const codec = (a: string[]) => a[a.indexOf('-c:v') + 1]
  const preset = (a: string[]) => a[a.indexOf('-preset') + 1]
  const live = () => {
    children[0].c.say('frame=  60 fps= 30 q=28.0 size=512kB time=00:00:02.00 bitrate=4400.0kbits/s dup=0 drop=0 speed=1x\r')
    children[1].c.say('size=     512kB time=00:00:02.00 bitrate=2000.0kbits/s speed=1x\r')
  }
  const flush = () => new Promise((r) => setTimeout(r, 0))
  return { c, children, encoders, codec, preset, probes, logs, live, flush, tick: (ms: number) => { now += ms } }
}

describe('round 93: "Automatic" encoder (a graphics-card encoder that really works here, as OBS does)', () => {
  it('is the default for new set-ups and a valid setting', () => {
    expect(DEFAULT_STREAM.encoder).toBe('auto')
    expect(isStreamSettings(DEFAULT_STREAM)).toBe(true)
    expect(hardwareEncoders('win32')).toEqual(['h264_nvenc', 'h264_qsv', 'h264_amf'])
    expect(hardwareEncoders('darwin')).toEqual([])
    expect(encoderProbeArgs('h264_qsv').join(' ')).toMatch(/-f lavfi -i color=c=black:s=640x360:r=30 -t 0\.3 .*-c:v h264_qsv .*-f null -$/)
  })
  it('tries NVIDIA, then Intel, then AMD, and streams with the first that encodes; a second start does not test again', async () => {
    const h = make({ works: ['h264_qsv', 'h264_amf'] })
    h.c.start()
    expect(h.encoders()).toHaveLength(0) // waits for the test encode
    await h.flush(); await h.flush(); await h.flush()
    expect(h.probes).toEqual(['h264_nvenc', 'h264_qsv'])
    expect(h.codec(h.encoders()[0].args)).toBe('h264_qsv')
    expect(h.logs.some((l) => /Automatic encoder: h264_qsv/.test(l))).toBe(true)
    h.c.stop(); for (const x of h.children) x.c.emit('exit', 0)
    h.c.start()
    expect(h.codec(h.encoders().at(-1)!.args)).toBe('h264_qsv')
    expect(h.probes).toHaveLength(2)
  })
  it('with no working graphics-card encoder it streams with software x264', async () => {
    const h = make({ works: [] })
    h.c.start()
    await h.flush(); await h.flush(); await h.flush(); await h.flush()
    expect(h.codec(h.encoders()[0].args)).toBe('libx264')
  })
  it('a graphics-card encoder that passed the test but fails in the stream is replaced by x264, not a stopped stream', async () => {
    const h = make({ works: ['h264_nvenc'] })
    h.c.start()
    await h.flush(); await h.flush()
    const first = h.encoders()[0]
    expect(h.codec(first.args)).toBe('h264_nvenc')
    first.c.say('[h264_nvenc @ 0] OpenEncodeSessionEx failed: out of memory\nError while opening encoder\n')
    first.c.emit('exit', 1)
    expect(h.c.get().state).toBe('starting')
    expect(h.codec(h.encoders().at(-1)!.args)).toBe('libx264')
  })
  it('a chosen encoder is used as it is, untested', () => {
    const h = make({ cfg: { encoder: 'h264_nvenc' }, works: [] })
    h.c.start()
    expect(h.probes).toEqual([])
    expect(h.codec(h.encoders()[0].args)).toBe('h264_nvenc')
  })
})

describe('round 93: "Encoding overloaded" (software x264 slower than real time)', () => {
  // round 94: the rate is measured from the frames encoded (18 a second here), not ffmpeg's average "speed"
  const report = (frame: number, speed = '0.6') => `frame=${frame} fps= 18 q=28.0 size=900kB time=00:00:03.00 bitrate=4400.0kbits/s dup=0 drop=0 speed=${speed}x\r`
  it('after 10 s encoding 60% of the frames real time needs, the encoder restarts one speed step faster, on the same timeline, and the operator is told', () => {
    const h = make({ cfg: { encoder: 'libx264' } })
    h.c.start()
    h.live()
    expect(h.c.get().state).toBe('live')
    const enc = h.encoders()[0]
    expect(h.preset(enc.args)).toBe('veryfast')
    for (let i = 0; i <= 9; i++) { enc.c.say(report(100 + i * 18)); h.tick(1000) } // 9 s at 18 frames a second
    expect(enc.c.killed).toBe(0)
    enc.c.say(report(100 + 10 * 18))
    expect(enc.c.killed).toBe(1)
    expect(h.c.get().warning).toMatch(/Encoding overloaded.*60%.*superfast.*Automatic/)
    enc.c.emit('exit', null)
    const next = h.encoders().at(-1)!
    expect(h.preset(next.args)).toBe('superfast')
    expect(next.args.join(' ')).toMatch(/-output_ts_offset \d/) // same timeline for the connected senders
  })
  it('a computer that keeps up is left alone; a graphics-card encoder is never stepped down', () => {
    const ok = make({ cfg: { encoder: 'libx264' } })
    ok.c.start(); ok.live()
    // ffmpeg's average speed still low (a microphone that took 2 s to open) but 30 frames a second now: left alone
    for (let i = 0; i < 20; i++) { ok.encoders()[0].c.say(report(100 + i * 30, '0.8')); ok.tick(1000) }
    expect(ok.encoders()[0].c.killed).toBe(0)
    const hw = make({ cfg: { encoder: 'h264_nvenc' } })
    hw.c.start(); hw.live()
    for (let i = 0; i < 20; i++) { hw.encoders()[0].c.say(report(100 + i * 18)); hw.tick(1000) }
    expect(hw.encoders()[0].c.killed).toBe(0)
  })
  it('steps: veryfast → superfast → ultrafast, then nothing faster', () => {
    expect(fasterX264('veryfast')).toBe('superfast')
    expect(fasterX264('superfast')).toBe('ultrafast')
    expect(fasterX264('ultrafast')).toBeNull()
    expect(buildEncoderArgs(DEFAULT_STREAM, 'win32', { encoder: 'libx264', x264Preset: 'ultrafast' }).join(' ')).toContain('-c:v libx264 -preset ultrafast')
  })
})

describe('round 93: a painted picture is turned into bytes only when the video clock sends it', () => {
  it('three paints between two ticks: one conversion, and the newest picture goes out', () => {
    let now = 0
    let tick: (() => void) | null = null
    const sent: number[] = []
    const c = new FrameClock(30, (f) => { sent.push(f[0]); return true }, () => now, (fn) => { tick = fn; return 1 as never }, () => {})
    let made = 0
    const paint = (v: number) => () => { made++; return new Uint8Array([v]) }
    c.push(paint(1)); c.start()
    expect(made).toBe(1)
    c.push(paint(2)); c.push(paint(3)); c.push(paint(4))
    now = 34; tick!()
    expect(sent).toEqual([1, 4])
    expect(made).toBe(2)
    expect(c.converted).toBe(2)
    now = 67; tick!() // nothing new painted: the same bytes again, no conversion
    expect(sent).toEqual([1, 4, 4])
    expect(made).toBe(2)
  })
})
