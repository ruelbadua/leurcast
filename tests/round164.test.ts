// Round 164: loop videos for own designs, long loops and the operator's monitors; a microphone that stops mid-stream (backup
// input, return when plugged back in); listening to an input before choosing it; the video's sound while no audience screen is open.
import { describe, expect, it } from 'vitest'
import { EventEmitter } from 'node:events'
import { mkdtempSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readFileSync } from 'node:fs'
import { StreamController, type ChildLike, type StreamDeps } from '../src/main/streamController'
import { DEFAULT_STREAM, inputTestArgs, isStreamSettings, parseInputPeak, soundDeviceFailed, type StreamStatus } from '../src/shared/stream'
import { LOOP_VIDEO_FILE, LOOP_VIDEO_MAX_SEC, designVideoPlan, designVideoSig, loopVideoFile, loopVideoPhase, loopVideoSmallArgs, svgLoopPeriod } from '../src/shared/loopVideo'
import type { MotionDesign } from '../src/shared/motionDesigns'
import { InputTester } from '../src/main/inputTest'

const src = (p: string): string => readFileSync(p, 'utf8')
const loop = (dur: string): string => `<svg viewBox="0 0 1920 1080"><circle fill="#ff0000" r="5"><animate attributeName="r" values="5;9;5" dur="${dur}" repeatCount="indefinite"/></circle></svg>`
const design = (o: Partial<MotionDesign>): MotionDesign => ({ id: 'u-abcd1', name: 'Mine', mood: 'calm', base: 'svg-test', speed: 100, hue: 0, saturation: 100, brightness: 100, mirror: false, ...o } as MotionDesign)

describe('loop videos: own designs and long loops (A2, A3)', () => {
  it('long built-in loops up to 4 minutes get a video; longer ones stay drawn', () => {
    expect(LOOP_VIDEO_MAX_SEC).toBe(240)
    expect(svgLoopPeriod(loop('120s'))).toBe(120)
    expect(svgLoopPeriod(loop('160s'))).toBe(160)
    expect(svgLoopPeriod(loop('240s'))).toBe(240)
    expect(svgLoopPeriod(loop('300s'))).toBeNull()
  })
  it('a plain faster design plays the built-in video faster; colours or a look get their own video; slower ones need whole frames', () => {
    const base = loop('4s')
    expect(designVideoPlan(design({}), base)).toEqual({ kind: 'base', rate: 1 })
    expect(designVideoPlan(design({ speed: 200 }), base)).toMatchObject({ kind: 'make', rate: 1 }) // 4 s at double speed = 2 s: exact
    expect(designVideoPlan(design({ speed: 150 }), base)).toEqual({ kind: 'base', rate: 1.5 }) // 2.667 s is no whole number of frames
    expect(designVideoPlan(design({ speed: 130 }), loop('1s'))).toEqual({ kind: 'base', rate: 1.3 }) // 1/1.3 s is no whole number of frames
    const hue = designVideoPlan(design({ hue: 40 }), base)
    expect(hue).toMatchObject({ kind: 'make', rate: 1 })
    expect(hue && hue.kind === 'make' && hue.filter).toMatch(/hue-rotate\(40deg\)/)
    const recol = designVideoPlan(design({ colors: { '#ff0000': '#00ff00' } }), base)
    expect(recol && recol.kind === 'make' && recol.svg).toContain('#00ff00')
    expect(designVideoPlan(design({ speed: 70 }), loop('1s'))).toBeNull() // 1/0.7 s: not whole frames, and slowing a video down would show frames twice
  })
  it('the signature changes with anything drawn into the video, not with mirror or zoom (added on top)', () => {
    const a = designVideoSig(design({}))
    expect(designVideoSig(design({ mirror: true }))).toBe(a)
    expect(designVideoSig(design({ hue: 10 }))).not.toBe(a)
    expect(designVideoSig(design({ speed: 200 }))).not.toBe(a)
    expect(designVideoSig(design({ colors: { '#AA0000': '#aa0000' } }))).toBe(a) // a colour swapped for itself is no change
  })
  it('file names for built-ins, designs and the small copies', () => {
    expect(loopVideoFile('u-abcd1', '0123456789abcdef', true)).toBe('u-abcd1.0123456789ab.small.mp4')
    expect(LOOP_VIDEO_FILE.test('u-abcd1.0123456789ab.small.mp4')).toBe(true)
    expect(LOOP_VIDEO_FILE.test('svg-x.0123456789ab.mp4')).toBe(true)
    expect(LOOP_VIDEO_FILE.test('../u-abcd1.0123456789ab.mp4')).toBe(false)
    expect(loopVideoSmallArgs('in.mp4', 'out.mp4').join(' ')).toContain('scale=512:288')
  })
  it('the video takes over at the same point of the loop (A1)', () => {
    expect(loopVideoPhase(25, 1, 20)).toBe(5)
    expect(loopVideoPhase(10, 1.5, 20)).toBe(15)
    expect(loopVideoPhase(3, 1, 0)).toBe(0)
  })
})

describe('the loop video maker plans designs, aliases and small copies', () => {
  it('plans short built-ins first, then designs, then long loops; removes a changed design’s old file', async () => {
    const { LoopVideos } = await import('../src/main/loopVideos')
    const dir = mkdtempSync(join(tmpdir(), 'lv164-'))
    let designs: MotionDesign[] = [design({ id: 'u-hue01', base: 'svg-a', hue: 30 }), design({ id: 'u-fast1', base: 'svg-a', speed: 130 })]
    const lv = new LoopVideos({ dir, ffmpeg: () => null, busy: () => true, designs: () => designs,
      loops: async () => [{ id: 'svg-long', svg: loop('120s') }, { id: 'svg-a', svg: loop('1s') }], draw: async () => true })
    await lv.start()
    expect(lv.planned().map((j) => j.key)).toEqual(['svg-a', 'u-hue01', 'svg-long'])
    const hueFile = lv.planned()[1].file
    // pretend everything was made
    for (const j of lv.planned()) { writeFileSync(join(dir, j.file), 'x'); writeFileSync(join(dir, j.file.replace(/\.mp4$/, '.small.mp4')), 'x') }
    await lv.refresh()
    const list = lv.list()
    expect(list['svg-a']).toMatchObject({ rate: 1, small: expect.stringMatching(/\.small\.mp4$/) })
    expect(list['u-fast1']).toMatchObject({ file: list['svg-a'].file, rate: 1.3 }) // an alias: the built-in video, played faster
    expect(list['u-hue01'].sig).toBe(designVideoSig(designs[0]))
    designs = [design({ id: 'u-hue01', base: 'svg-a', hue: 60 })]
    await lv.refresh()
    expect(readdirSync(dir)).not.toContain(hueFile)
    expect(lv.list()['u-hue01']).toBeUndefined() // the new look is made later; until then it stays drawn
    expect(lv.list()['u-fast1']).toBeUndefined()
    lv.stop()
  })
  it('the windows: full video on screens, the small copy on the operator’s monitors, the drawing until it fades in', () => {
    const v = src('src/renderer/src/components/MotionDesignView.tsx')
    expect(v).toContain('const file = onScreen ? e.file : e.small')
    expect(v).toMatch(/phase/)
    expect(src('src/main/index.ts')).toMatch(/key === 'motionDesigns'\) void loopVideos\.refresh\(\)/)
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

describe('a microphone that stops during the stream (B1)', () => {
  function make(o: { device?: string; backup?: string; listed?: string[] } = {}) {
    const children: FakeChild[] = []
    const spawned: string[][] = []
    const statuses: StreamStatus[] = []
    const lost: [string, string, boolean][] = []
    const timers: { fn: () => void; ms: number; live: boolean }[] = []
    let now = 5000
    const listed = { ids: o.listed ?? [] }
    const cfg = { ...DEFAULT_STREAM, audioDevice: o.device ?? 'Pulpit', ...(o.backup ? { backupAudioDevice: o.backup } : {}) }
    const d: StreamDeps = {
      settings: () => cfg, key: () => 'K', platform: 'win32', findFfmpeg: () => 'ffmpeg',
      spawn: (_c, args) => { const c = new FakeChild(); children.push(c); spawned.push(args); return c as unknown as ChildLike },
      startCapture: () => ({ stop: () => {} }),
      emit: (s) => statuses.push(s), now: () => now,
      schedule: (fn, ms) => { const t = { fn, ms, live: true }; timers.push(t); return t as never },
      cancel: (t) => { (t as unknown as { live: boolean }).live = false },
      pacer: () => ({ push() {}, start() {}, stop() {}, pause() {}, running: true, sent: 0, skipped: 0 }) as never,
      deviceLost: (dev, using, back) => lost.push([dev, using, back]),
      listDevices: async () => listed.ids
    }
    const c = new StreamController(d)
    return {
      c, children, spawned, statuses, lost, listed, timers,
      tick: (ms: number) => { now += ms },
      fire: (ms: number) => timers.filter((t) => t.live && t.ms === ms).forEach((t) => { t.live = false; t.fn() })
    }
  }
  type H = ReturnType<typeof make>
  const encoders = (h: H) => h.spawned.filter((a) => a.includes('pipe:1'))
  const encChildren = (h: H) => h.children.filter((_, i) => h.spawned[i].includes('pipe:1'))
  const deviceOf = (args: string[]) => args.find((a) => a.startsWith('audio=')) ?? 'none'
  const running = (child: FakeChild) => { child.say('frame=  60 fps= 30 q=28.0 size=512kB time=00:00:02.00 bitrate=4400.0kbits/s dup=0 drop=0 speed=1x\r'); child.data() }
  const goLive = (h: H) => {
    h.c.start()
    running(h.children[0])
    h.children[1].say('size=     512kB time=00:00:02.00 bitrate=2000.0kbits/s speed=1x\r')
    expect(h.c.get().state).toBe('live')
  }
  const unplug = (h: H) => {
    const enc = encChildren(h).at(-1)!
    enc.say('[dshow @ 0x1] Error during demuxing: I/O error\naudio=Pulpit: I/O error\n')
    enc.emit('exit', 1)
  }
  const flush = () => new Promise((r) => setTimeout(r, 0))

  it('goes on with the backup input instead of ending the stream, and says so', () => {
    const h = make({ backup: 'Choir' })
    goLive(h)
    unplug(h)
    expect(deviceOf(encoders(h).at(-1)!)).toBe('audio=Choir')
    expect(h.c.get().state).not.toBe('error')
    expect(h.c.get().warning).toMatch(/stopped .*backup microphone “Choir”.*did not stop/)
    expect(h.lost).toEqual([['Pulpit', 'Choir', false]])
    expect(h.children[1].killed).toEqual([]) // the connection to the viewers stays
  })
  it('with no backup it goes on without a microphone (LeurCast’s own sound still goes out)', () => {
    const h = make()
    goLive(h)
    unplug(h)
    expect(deviceOf(encoders(h).at(-1)!)).toBe('none')
    expect(encoders(h).at(-1)!.join(' ')).toContain('anullsrc')
    expect(h.c.get().state).not.toBe('error')
  })
  it('uses the microphone again by itself once it is plugged back in', async () => {
    const h = make({ backup: 'Choir' })
    goLive(h)
    unplug(h)
    running(encChildren(h).at(-1)!)
    h.fire(5000); await flush() // not listed yet: looks again later
    expect(encChildren(h).at(-1)!.killed).toEqual([])
    h.listed.ids = ['Choir', 'Pulpit']
    h.fire(5000); await flush()
    expect(encChildren(h).at(-1)!.killed).toEqual(['SIGKILL'])
    encChildren(h).at(-1)!.emit('exit', null)
    expect(deviceOf(encoders(h).at(-1)!)).toBe('audio=Pulpit')
    h.tick(1000)
    running(encChildren(h).at(-1)!)
    expect(h.lost.at(-1)).toEqual(['Pulpit', 'Pulpit', true])
    expect(h.c.get().warning).toMatch(/is back/)
  })
  it('listed again but still not opening: back to the backup, and it keeps watching', async () => {
    const h = make({ backup: 'Choir', listed: ['Pulpit'] })
    goLive(h)
    unplug(h)
    running(encChildren(h).at(-1)!)
    h.fire(5000); await flush()
    encChildren(h).at(-1)!.emit('exit', null)
    expect(deviceOf(encoders(h).at(-1)!)).toBe('audio=Pulpit')
    const again = encChildren(h).at(-1)!
    again.say('Could not find audio only device with name [Pulpit]\n')
    again.emit('exit', 1)
    expect(deviceOf(encoders(h).at(-1)!)).toBe('audio=Choir')
    expect(h.c.get().state).not.toBe('error')
    expect(h.timers.some((t) => t.live && t.ms === 15_000)).toBe(true)
  })
  it('a wrong input at the start still ends the start with the message (nothing was working yet)', () => {
    const h = make({ backup: 'Choir' })
    h.c.start()
    const enc = h.children[0]
    enc.say('Could not find audio only device with name [Pulpit]\n')
    enc.emit('exit', 1)
    expect(h.lost).toEqual([])
  })
  it('the settings echo of the lost input does not try it again; another choice ends the watch', () => {
    const h = make({ backup: 'Choir' })
    goLive(h)
    unplug(h)
    const n = encoders(h).length
    h.c.deviceChanged('Pulpit') // the setting still names it (any other stream setting saved)
    h.fire(400)
    expect(encoders(h).length).toBe(n)
    h.c.deviceChanged('Lectern')
    h.fire(400)
    encChildren(h).at(-1)!.emit('exit', null)
    expect(deviceOf(encoders(h).at(-1)!)).toBe('audio=Lectern')
    expect(h.timers.filter((t) => t.live && t.ms === 5000)).toHaveLength(0)
  })
  it('the backup setting is checked like the input itself', () => {
    expect(isStreamSettings({ ...DEFAULT_STREAM, backupAudioDevice: 'Choir' })).toBe(true)
    expect(isStreamSettings({ ...DEFAULT_STREAM, backupAudioDevice: 'a"b' })).toBe(false)
    expect(soundDeviceFailed('Error opening input files: Input/output error')).toBe(true)
    expect(soundDeviceFailed('Connection refused')).toBe(false)
  })
})

describe('listening to an input before choosing it (B2)', () => {
  it('reads the loudness lines ffmpeg prints', () => {
    expect(parseInputPeak('[Parsed_ametadata_3 @ 0x1] lavfi.astats.Overall.Peak_level=-24.082135')).toBeCloseTo(-24.08, 2)
    expect(parseInputPeak('lavfi.astats.Overall.Peak_level=-inf')).toBe(-Infinity)
    expect(parseInputPeak('frame=1')).toBeUndefined()
    const a = inputTestArgs(['-f', 'dshow', '-i', 'audio=Choir'], 8)
    expect(a).toContain('-t'); expect(a.at(-1)).toBe('-'); expect(a.join(' ')).toContain('astats=metadata=1')
  })
  it('sends levels, ends by itself, and says when the input could not be opened; one test at a time', async () => {
    const kids: FakeChild[] = []
    const sent: { device: string; db: number | null; done?: boolean; message?: string }[] = []
    let t = 0
    const it = new InputTester({ ffmpeg: () => 'ffmpeg', platform: 'win32', send: (n) => sent.push(n), now: () => (t += 200),
      spawnFn: (() => { const k = new FakeChild(); kids.push(k); return k }) as never })
    expect(it.start('Choir').ok).toBe(true)
    kids[0].say('lavfi.astats.Overall.Peak_level=-12.5\nlavfi.astats.Overall.Peak_level=-6\n')
    kids[0].emit('close', 0)
    expect(sent).toEqual([{ device: 'Choir', db: -12.5 }, { device: 'Choir', db: -6 }, { device: 'Choir', db: null, done: true }])
    it.start('Gone')
    it.start('Choir') // the first one is stopped
    expect(kids[1].killed).toEqual(['SIGKILL'])
    kids[1].emit('close', null) // its end says nothing (a newer test runs)
    kids[2].say('Error opening input files: Input/output error\n')
    kids[2].emit('close', 251)
    expect(sent.at(-1)).toMatchObject({ device: 'Choir', done: true, message: expect.stringMatching(/could not be opened/) })
    expect(new InputTester({ ffmpeg: () => null, platform: 'linux', send: () => {} }).start('x').ok).toBe(false)
  })
})

describe('video sound while no audience screen is open (C)', () => {
  it('the operator window plays the sound only while LeurCast keeps the time, on the videos’ output, silenced by Black', () => {
    const s = src('src/renderer/src/operator/StandInSound.tsx')
    expect(s).toContain('const asset = pb.detached ? pb.asset : null')
    expect(s).toContain("soundSink(out, asset.kind === 'audio' ? 'audio' : 'video')")
    expect(s).toContain("muted={pb.muted || (black && asset.kind === 'video')}")
    expect(s).toMatch(/<audio /)
    expect(src('src/renderer/src/operator/Operator.tsx')).toContain('<StandInSound />')
  })
})
