// Round 163: the screen-name popup with the LeurCast logo, and the microphone / sound input picker with a live switch.
import { describe, expect, it } from 'vitest'
import { EventEmitter } from 'node:events'
import { readFileSync } from 'node:fs'
import { StreamController, type ChildLike, type StreamDeps } from '../src/main/streamController'
import { DEFAULT_STREAM, audioInputArgs, listPulseSourcesArgs, parsePulseSources, type StreamStatus } from '../src/shared/stream'
import { IDENTIFY_FADE_MS, IDENTIFY_MS } from '../src/shared/screenNames'
import { deviceLockOf } from '../src/shared/deskSound'
import { inputLabel, micView, sameInputs } from '../src/shared/micInput'
import { SCREEN_PARTS } from '../src/shared/uiPrefs'

const src = (p: string): string => readFileSync(p, 'utf8')

describe('screen name popup', () => {
  it('shows for 2.5 seconds and fades out by itself', () => {
    expect(IDENTIFY_MS).toBeGreaterThanOrEqual(2000)
    expect(IDENTIFY_MS).toBeLessThanOrEqual(3000)
    expect(IDENTIFY_FADE_MS).toBeLessThan(IDENTIFY_MS)
    const css = src('src/renderer/src/index.css')
    expect(css).toMatch(/@keyframes cd-identify-out/)
    expect(css).toMatch(/\.cd-identify-out \{ animation: cd-identify-out \.4s/)
  })
  it('uses the official horizontal logo on a dark card, on every screen', () => {
    const c = src('src/renderer/src/components/ScreenIdentify.tsx')
    expect(c).toContain("import logo from '../assets/brand/logo-mark-horizontal-on-dark.svg'")
    expect(c).toContain('data-screen-logo')
    expect(c).toMatch(/bg-\[#0b1220\]/) // dark backing: the on-dark logo stays readable over white slides too
    expect(c).not.toMatch(/>\s*LeurCast\s*</) // no plain-text brand name any more
    expect(src('src/renderer/src/audience/Audience.tsx')).toContain('<ScreenIdentify')
    expect(src('src/renderer/src/stage/StageWindow.tsx')).toContain('<ScreenIdentify')
  })
})

describe('sound inputs on each system', () => {
  it('reads PulseAudio sources (Linux) with their names', () => {
    const out = 'Auto-detected sources for pulse:\n* micA.monitor [Monitor of Pulpit_Mic] (none)\n  alsa_input.usb-Shure_MV7-00.mono-fallback [Shure MV7 Mono] (none)\n  micA.monitor [dup] (none)\n'
    expect(parsePulseSources(out)).toEqual([
      { id: 'micA.monitor', label: 'Monitor of Pulpit_Mic' },
      { id: 'alsa_input.usb-Shure_MV7-00.mono-fallback', label: 'Shure MV7 Mono' }
    ])
    expect(parsePulseSources('')).toEqual([])
    expect(parsePulseSources('Cannot list sources: Not implemented\n')).toEqual([])
    expect(listPulseSourcesArgs()).toEqual(['-hide_banner', '-sources', 'pulse'])
    expect(audioInputArgs('micA.monitor', 'linux')).toEqual(expect.arrayContaining(['pulse', 'micA.monitor']))
  })
  it('the main process lists inputs on Windows and Linux, and the picker asks through one memo', () => {
    const loc = src('src/main/ffmpegLocator.ts')
    expect(loc).toMatch(/export function listAudioInputs\(ffmpegPath: string\): Promise<AudioInput\[\]>/)
    expect(src('src/main/index.ts')).toContain('return p ? listAudioInputs(p) : []')
    const ipc = src('src/main/ipc.ts')
    expect(ipc).toMatch(/'stream:audioInputs', async \(e, fresh: unknown\) => \{\s+operatorOnly\(e\)\s+return network\.soundInputs\(fresh === true\)/)
  })
})

describe('what the picker says', () => {
  const inputs = [{ id: 'audio=Mic (USB)', label: 'Mic (USB)' }, { id: 'micB', label: 'Choir mic' }]
  it('shows the name, whether it is plugged in, and what uses it', () => {
    expect(inputLabel('micB', inputs)).toBe('Choir mic')
    expect(inputLabel('gone', inputs)).toBe('gone')
    expect(inputLabel('', inputs)).toBe('')
    const idle = micView({ device: 'micB', inputs, listed: true, streamState: 'idle', recordState: 'idle', recordOwnEncoder: false })
    expect(idle).toMatchObject({ label: 'Choir mic', found: true, use: 'none', waitsForNext: false })
    expect(micView({ device: 'gone', inputs, listed: true, streamState: 'idle', recordState: 'idle', recordOwnEncoder: false }).found).toBe(false)
    expect(micView({ device: 'gone', inputs: [], listed: true, streamState: 'idle', recordState: 'idle', recordOwnEncoder: false }).found).toBeNull() // no list here
    const live = micView({ device: 'micB', inputs, listed: true, streamState: 'live', recordState: 'recording', recordOwnEncoder: false })
    expect(live.use).toBe('stream')
    expect(live.note).toMatch(/used at once/)
    const own = micView({ device: 'micB', inputs, listed: true, streamState: 'idle', recordState: 'recording', recordOwnEncoder: true })
    // Round 165: a recording with its own size and quality switches too (a new part of its file)
    expect(own).toMatchObject({ use: 'recording', waitsForNext: false })
    expect(own.note).toMatch(/new part/)
  })
  it('a refresh that finds the same inputs changes nothing', () => {
    expect(sameInputs(inputs, inputs.map((x) => ({ ...x })))).toBe(true)
    expect(sameInputs(inputs, inputs.slice(1))).toBe(false)
  })
  it('the desk follows the same rule', () => {
    expect(deviceLockOf('live', 'recording')).toBeNull()
    expect(deviceLockOf('live', 'recording', true)).toBeNull() // Round 165: it switches in a new part
    expect(deviceLockOf('live', 'stopping', true)).toMatch(/being finished/)
    expect(deviceLockOf('idle', 'idle', true)).toBeNull()
  })
  it('the Mic button sits beside Black screen and can be hidden like the others', () => {
    expect(SCREEN_PARTS.find((p) => p.id === 'mic')?.group).toBe('Buttons beside Black screen')
    const ft = src('src/renderer/src/operator/FloatingTools.tsx')
    expect(ft).toContain("'camera', 'mic'] as const")
    expect(ft).toContain("{shown === 'mic' && <div className=\"px-4 py-2\"><MicPicker /></div>}")
    expect(src('src/renderer/src/operator/SettingsExtra.tsx')).toMatch(/<Card title="Microphone \/ sound input">[\s\S]{0,600}<MicPicker \/>/)
    // the streaming page's sound box is no longer locked while live
    expect(src('src/renderer/src/operator/StreamViews.tsx')).toMatch(/<fieldset className="flex flex-col gap-3 rounded-sm border border-line p-3" data-stream-sound>/)
  })
})

class FakeChild extends EventEmitter {
  killed: string[] = []
  stderr = new EventEmitter()
  stdout = new EventEmitter()
  stdin = { write: () => true, end: () => {}, once: () => {}, on: () => {} }
  kill(sig?: NodeJS.Signals) { this.killed.push(sig ?? 'SIGTERM'); return true }
  say(text: string) { this.stderr.emit('data', Buffer.from(text)) }
  data() { this.stdout.emit('data', Buffer.alloc(4096)) }
}

describe('stream controller: changing the sound input while live', () => {
  function make(device = 'Pulpit') {
    const children: FakeChild[] = []
    const spawned: string[][] = []
    const statuses: StreamStatus[] = []
    const rejected: [string, string][] = []
    const timers: { fn: () => void; ms: number; live: boolean }[] = []
    let now = 5000
    const cfg = { ...DEFAULT_STREAM, audioDevice: device }
    const d: StreamDeps = {
      settings: () => cfg, key: () => 'K', platform: 'win32', findFfmpeg: () => 'ffmpeg',
      spawn: (_c, args) => { const c = new FakeChild(); children.push(c); spawned.push(args); return c as unknown as ChildLike },
      startCapture: () => ({ stop: () => {} }),
      emit: (s) => statuses.push(s), now: () => now,
      schedule: (fn, ms) => { const t = { fn, ms, live: true }; timers.push(t); return t as never },
      cancel: (t) => { (t as unknown as { live: boolean }).live = false },
      pacer: () => ({ push() {}, start() {}, stop() {}, pause() {}, running: true, sent: 0, skipped: 0 }) as never,
      deviceRejected: (bad, back) => rejected.push([bad, back])
    }
    const c = new StreamController(d)
    return {
      c, children, spawned, statuses, rejected,
      tick: (ms: number) => { now += ms },
      fire: (ms: number) => timers.filter((t) => t.live && t.ms === ms).forEach((t) => { t.live = false; t.fn() })
    }
  }
  const encoders = (h: ReturnType<typeof make>) => h.spawned.filter((a) => a.includes('pipe:1'))
  const deviceOf = (args: string[]) => args.find((a) => a.startsWith('audio=')) ?? 'none'
  const goLive = (h: ReturnType<typeof make>) => {
    h.c.start()
    h.children[0].say('frame=  60 fps= 30 q=28.0 size=512kB time=00:00:02.00 bitrate=4400.0kbits/s dup=0 drop=0 speed=1x\r')
    h.children[1].say('size=     512kB time=00:00:02.00 bitrate=2000.0kbits/s speed=1x\r')
    expect(h.c.get().state).toBe('live')
  }

  it('restarts only the encoder, once, with the new input; the connection stays', () => {
    const h = make()
    goLive(h)
    expect(deviceOf(encoders(h)[0])).toBe('audio=Pulpit')
    h.c.deviceChanged('Choir')
    h.c.deviceChanged('Choir') // the same choice again does nothing more
    h.fire(400)
    expect(h.children[0].killed).toEqual(['SIGKILL'])
    expect(h.children[1].killed).toEqual([]) // viewers stay connected
    h.tick(1000)
    h.children[0].emit('exit', null)
    expect(encoders(h).length).toBe(2)
    expect(deviceOf(encoders(h)[1])).toBe('audio=Choir')
    expect(encoders(h)[1]).toContain('-output_ts_offset') // the same timeline: the recording tap keeps writing one file
    expect(h.c.get().state).toBe('live')
    expect(h.rejected).toEqual([])
  })
  it('an input that cannot be opened puts the previous one back instead of ending the stream', () => {
    const h = make()
    goLive(h)
    h.c.deviceChanged('Unplugged mic')
    h.fire(400)
    h.tick(1000)
    h.children[0].emit('exit', null)
    const bad = h.children.at(-1)!
    expect(deviceOf(encoders(h).at(-1)!)).toBe('audio=Unplugged mic')
    bad.say('[dshow @ 0x1] Could not find audio only device with name [Unplugged mic] among source devices of type audio.\naudio=Unplugged mic: I/O error\n')
    bad.emit('exit', 1)
    expect(deviceOf(encoders(h).at(-1)!)).toBe('audio=Pulpit')
    expect(h.rejected).toEqual([['Unplugged mic', 'Pulpit']])
    expect(h.c.get().state).not.toBe('error')
    expect(h.c.get().warning).toMatch(/could not be opened, so the stream went back to “Pulpit”. The stream did not stop/)
  })
  it('choosing no input while live sends silence; nothing happens while off air', () => {
    const h = make()
    h.c.deviceChanged('Choir') // not live: the next start reads the settings
    expect(h.spawned.length).toBe(0)
    goLive(h)
    h.c.deviceChanged('')
    h.fire(400)
    h.children[0].emit('exit', null)
    expect(deviceOf(encoders(h).at(-1)!)).toBe('none')
    expect(encoders(h).at(-1)!.join(' ')).toContain('anullsrc')
  })
})

describe('built-in motion loops as seamless videos', () => {
  it('finds the period of each built-in loop, and leaves out the long ones and CSS animation', async () => {
    const { readdirSync } = await import('node:fs')
    const { svgLoopPeriod } = await import('../src/shared/loopVideo')
    const got: Record<string, number | null> = {}
    for (const f of readdirSync('resources/motion').filter((x) => x.endsWith('.svg'))) got[f.replace(/\.svg$/, '')] = svgLoopPeriod(src(`resources/motion/${f}`))
    // Round 164 raised the longest period to 240 s; with the Round 163 limit of 60 s the same 16 loops of 20 s qualify
    const made = Object.entries(got).filter(([id]) => svgLoopPeriod(src(`resources/motion/${id}.svg`), 60) !== null)
    expect(made.length).toBe(16)
    for (const [, p] of made) expect(p).toBe(20)
    for (const id of ['svg-dark-galaxy-vortex', 'svg-dark-light-pillars', 'svg-dark-light-tunnel', 'svg-dark-neural-network', 'svg-event-motion', 'svg-worship-sunrise']) expect(svgLoopPeriod(src(`resources/motion/${id}.svg`), 60)).toBeNull()
    expect(svgLoopPeriod('<svg><animate dur="13.333333333333334s" repeatCount="indefinite"/><animate dur="6.666666666666667s" repeatCount="indefinite"/><animate dur="4s" repeatCount="indefinite"/></svg>')).toBe(40)
    expect(svgLoopPeriod('<svg><animate dur="1.25s" repeatCount="indefinite"/><animate dur="20s" begin="-3.5s" repeatCount="indefinite"/></svg>')).toBe(20)
    expect(svgLoopPeriod('<svg><animate dur="2s" repeatCount="3"/></svg>')).toBeNull()
    expect(svgLoopPeriod('<svg><animate dur="2s" begin="a.end" repeatCount="indefinite"/></svg>')).toBeNull()
    expect(svgLoopPeriod('<svg><animate dur="0.05s" repeatCount="indefinite"/></svg>')).toBeNull() // 1.5 frames: no whole number
  })
  it('frame times stop just before the period; file names and usability', async () => {
    const m = await import('../src/shared/loopVideo')
    const t = m.loopFrameTimes(20)
    expect(t.length).toBe(600)
    expect(t[0]).toBe(0)
    expect(t[599]).toBeCloseTo(20 - 1 / 30, 9)
    expect(m.loopVideoFile('svg-light-ribbon', 'abcdef0123456789')).toBe('svg-light-ribbon.abcdef012345.mp4')
    expect(m.LOOP_VIDEO_FILE.test('svg-light-ribbon.abcdef012345.mp4')).toBe(true)
    expect(m.LOOP_VIDEO_FILE.test('../x.abcdef012345.mp4')).toBe(false)
    expect(m.loopVideoUsable({})).toBe(true)
    expect(m.loopVideoUsable({ colors: { a: '#fff' } })).toBe(false)
    expect(m.loopVideoUsable({ speed: 80 })).toBe(false)
    expect(m.loopVideoUsable({ look: { filter: 'blur(2px)' } })).toBe(false)
    expect(m.loopVideoUsable({ look: { filter: '', mirror: false, zoomSec: 0 } })).toBe(true)
    const a = m.loopVideoEncodeArgs('/o.mp4')
    expect(a.slice(a.indexOf('-g'), a.indexOf('-g') + 2)).toEqual(['-g', '30'])
    expect(a.at(-1)).toBe('/o.mp4')
  })
})

describe('the loop video maker', () => {
  const svg = '<svg viewBox="0 0 1920 1080"><circle r="5"><animate attributeName="r" values="5;9;5" dur="2s" repeatCount="indefinite"/></circle></svg>'
  const fakeFfmpeg = (written: { n: number }) => ((_c: string, args: string[]) => {
    const out = args.at(-1)!
    const ch = new EventEmitter() as EventEmitter & { stdin: EventEmitter & { write: (b: Buffer) => boolean; end: () => void }; stderr: EventEmitter; pid?: number; kill: () => boolean }
    const stdin = new EventEmitter() as EventEmitter & { write: (b: Buffer) => boolean; end: () => void }
    stdin.write = (b) => { written.n += b.length; return true }
    stdin.end = () => { void import('node:fs').then((fs) => { fs.writeFileSync(out, 'mp4'); ch.emit('close', 0) }) }
    ch.stdin = stdin; ch.stderr = new EventEmitter(); ch.kill = () => { setTimeout(() => ch.emit('close', null), 1); return true }
    return ch
  }) as never
  it('draws one period, encodes it, and puts the file in place only when finished', async () => {
    const { mkdtempSync, readdirSync } = await import('node:fs')
    const { tmpdir } = await import('node:os')
    const { LoopVideos } = await import('../src/main/loopVideos')
    const { LOOP_VIDEO_W, LOOP_VIDEO_H } = await import('../src/shared/loopVideo')
    const dir = mkdtempSync(`${tmpdir()}/lv-`)
    const written = { n: 0 }
    let times: number[] = []
    const lv = new LoopVideos({ dir, ffmpeg: () => 'ffmpeg', busy: () => false, loops: async () => [{ id: 'svg-test', svg }], spawnFn: fakeFfmpeg(written),
      draw: async (_s, t, write) => { times = t; for (const _ of t) if (!(await write(Buffer.alloc(LOOP_VIDEO_W * LOOP_VIDEO_H * 4)))) return false; return true } })
    expect(await lv.make('ffmpeg', { key: 'svg-test', svg })).toBe(true)
    expect(times.length).toBe(60) // 2 s at 30 fps
    expect(written.n).toBe(60 * LOOP_VIDEO_W * LOOP_VIDEO_H * 4)
    // Round 164: the made file is listed once it is planned (tests/round164.test.ts); here only the file itself
    expect(readdirSync(dir).filter((f) => f.endsWith('.mp4'))).toHaveLength(1)
    expect(readdirSync(dir)[0]).toMatch(/^svg-test\.[0-9a-f]{12}\.mp4$/)
  })
  it('stops at once when the live service needs the computer, and leaves nothing half made', async () => {
    const { mkdtempSync, readdirSync } = await import('node:fs')
    const { tmpdir } = await import('node:os')
    const { LoopVideos } = await import('../src/main/loopVideos')
    const { LOOP_VIDEO_W, LOOP_VIDEO_H } = await import('../src/shared/loopVideo')
    const dir = mkdtempSync(`${tmpdir()}/lv-`)
    let frames = 0
    const lv = new LoopVideos({ dir, ffmpeg: () => 'ffmpeg', busy: () => frames >= 10, loops: async () => [], spawnFn: fakeFfmpeg({ n: 0 }),
      draw: async (_s, t, write) => { for (const _ of t) { frames++; if (!(await write(Buffer.alloc(LOOP_VIDEO_W * LOOP_VIDEO_H * 4)))) return false } return true } })
    expect(await lv.make('ffmpeg', { key: 'svg-test', svg })).toBe(false)
    expect(frames).toBe(10)
    expect(readdirSync(dir)).toEqual([])
    expect(lv.list()).toEqual({})
  })
  it('the screens use the video only for plain built-in loops, and the job waits while anything is live', () => {
    const view = src('src/renderer/src/components/MotionDesignView.tsx')
    // Round 164: the screens play the full-size video, the operator window the small copy; own designs only with a matching sig
    expect(view).toContain('let ON_SCREEN = /^(audience|stage|output2|extra)\\b/.test(ROUTE)')
    expect(view).toContain('const usable = !still && (design ? true : loopVideoUsable({ colors, speed, look }))')
    expect(view).toContain('const file = onScreen ? e.file : e.small')
    expect(src('src/main/index.ts')).toContain('return previewsBusy() || (!!lv.current && !lv.black)')
    expect(src('src/main/mediaProtocol.ts')).toMatch(/url\.host === 'loop-video'[\s\S]{0,200}LOOP_VIDEO_FILE\.test\(file\)/)
  })
})
