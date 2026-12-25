import { describe, expect, it } from 'vitest'
import { EventEmitter } from 'node:events'
import { readFileSync } from 'node:fs'
import { RecordController, type RecordDeps } from '../src/main/recordController'
import type { CaptureHandle, ChildLike, DirectCaptureEvents } from '../src/main/streamController'
import { DEFAULT_RECORD, KeepUpWatch, buildRecordArgs, savedFileProblem, slowerFps, type RecordStatus } from '../src/shared/record'
import { captureArg, parseCaptureArg } from '../src/shared/captureLink'

/**
 * Round 168: a church PC saved 319.6 s of a 662.2 s recording with its own size. The recording is drawn by its own process now, its
 * picture is lined up with its sound, a computer that cannot keep up records fewer pictures, and a short file is reported.
 */
class FakeChild extends EventEmitter {
  ended = false; wrote: string[] = []; stderr = new EventEmitter(); killed: string[] = []
  stdin = { write: (b: Uint8Array) => { this.wrote.push(Buffer.from(b).toString('latin1')); return true }, end: () => { this.ended = true }, once: () => {}, on: () => {} }
  kill(sig?: NodeJS.Signals) { this.killed.push(sig ?? 'SIGTERM'); return true }
  frames(n: number) { this.stderr.emit('data', Buffer.from(`frame= ${n} fps= 30 q=23.0 size=   2048KiB time=00:00:02.00 bitrate=5000.0kbits/s speed=1x\r`)) }
}
interface Drawing { fps: number; ev: DirectCaptureEvents; stopped: number; ended: number; timelines: number[] }
function rig(over: Partial<RecordDeps> = {}) {
  let now = 1_000_000
  let origin: number | null = null
  const children: FakeChild[] = []; const spawned: string[][] = []; const statuses: RecordStatus[] = []; const notices: string[] = []; const logs: string[] = []
  const drawings: Drawing[] = []; const here: { fps: number; stopped: number }[] = []
  const timers: { fn: () => void; ms: number; live: boolean }[] = []
  const d: RecordDeps = {
    settings: () => ({ ...DEFAULT_RECORD, source: 'own', width: 1920, height: 1080, fps: 30 }), audioDevice: () => 'Mixer', ffmpegPath: () => '', platform: 'win32', findFfmpeg: () => 'ffmpeg',
    folder: () => 'D:\\Rec', ensureFolder: () => {}, freeBytes: () => 50 * 1024 ** 3, exists: () => false, joinPath: (f, n) => `${f}\\${n}`,
    spawn: (_c, a) => { const c = new FakeChild(); children.push(c); spawned.push(a); return c as unknown as ChildLike },
    startCapture: (_w, _h, fps) => { const h = { fps, stopped: 0 }; here.push(h); return { stop: () => { h.stopped++ } } },
    startDirectCapture: (_w, _h, fps, _s, ev): CaptureHandle => { const x: Drawing = { fps, ev, stopped: 0, ended: 0, timelines: [] }; drawings.push(x); return { stop: () => { x.stopped++ }, end: () => { x.ended++ }, timeline: (o) => { x.timelines.push(o) } } },
    appAudio: { port: () => 4000, push: () => {}, origin: (since) => (origin !== null && origin >= since - 500 ? origin : null) },
    emit: (s) => statuses.push(s), now: () => now, notice: (t) => notices.push(t), log: (_l, m) => logs.push(m),
    schedule: (fn, ms) => { const t = { fn, ms, live: true }; timers.push(t); return t }, cancel: (t) => { (t as { live: boolean }).live = false },
    pacer: () => ({ push: () => {}, start() {}, pause() {}, stop() {}, running: true, sent: 0, skipped: 0 }) as never,
    ...over
  }
  const fire = (ms: number) => timers.filter((t) => t.live && t.ms === ms).forEach((t) => { t.live = false; t.fn() })
  return { c: new RecordController(d), children, spawned, statuses, notices, logs, drawings, here, fire, pass: (ms: number) => { now += ms }, setOrigin: (o: number | null) => { origin = o }, at: () => now }
}
const inputs = (a: string[]) => a.flatMap((x, i) => (a[i - 1] === '-i' ? [x] : []))

describe('round 168: a recording with its own size is drawn by its own process', () => {
  it('ffmpeg starts when the drawing process is ready, and reads the pictures from it', () => {
    const h = rig()
    h.c.start()
    expect(h.children).toHaveLength(0)
    h.drawings[0].ev.ready('tcp://127.0.0.1:5001')
    expect(inputs(h.spawned[0])).toEqual(['audio=Mixer', 'tcp://127.0.0.1:4000', 'tcp://127.0.0.1:5001'])
    expect(h.here).toHaveLength(0)
  })
  it('LeurCast draws it itself when that process ends early or is not ready in 15 s', () => {
    for (const how of ['gone', 'late'] as const) {
      const h = rig(); h.c.start()
      if (how === 'gone') h.drawings[0].ev.gone('it ended'); else h.fire(15_000)
      expect(h.children).toHaveLength(1)
      expect(inputs(h.spawned[0]).at(-1)).toBe('pipe:0')
      expect(h.here).toHaveLength(1)
      expect(h.drawings[0].stopped).toBe(1)
    }
  })
  it('goes on in a new part drawn by LeurCast when the process ends during the recording', () => {
    const h = rig(); h.c.start(); h.drawings[0].ev.ready('tcp://127.0.0.1:5001'); h.children[0].frames(30)
    h.drawings[0].ev.gone('it ended')
    expect(h.children).toHaveLength(2)
    expect(inputs(h.spawned[1]).at(-1)).toBe('pipe:0')
    h.children[0].emit('exit', 0)
    expect(h.statuses.at(-1)?.state).not.toBe('error')
  })
  it('stop ends the picture so the waiting pictures are recorded; ffmpeg is told to quit only after 8 s', () => {
    const h = rig(); h.c.start(); h.drawings[0].ev.ready('tcp://127.0.0.1:5001'); h.children[0].frames(30)
    h.c.stop()
    expect(h.drawings[0].ended).toBe(1)
    expect(h.children[0].wrote).toEqual([])
    h.fire(8_000)
    expect(h.children[0].wrote).toEqual(['q'])
  })
  it('stop before the drawing process is ready starts nothing', () => {
    const h = rig(); h.c.start(); h.c.stop()
    h.drawings[0].ev.ready('tcp://127.0.0.1:5001')
    expect(h.children).toHaveLength(0)
    expect(h.drawings[0].stopped).toBe(1)
    expect(h.c.get().state).toBe('idle')
  })
  it('its command-line value says it is for a recording; the stream\'s is unchanged', () => {
    const o = { port: 5000, token: 'abcdefghijklmnopqrst', width: 1920, height: 1080, fps: 30, sound: true }
    expect(captureArg(o)).toBe('--leurcast-capture=5000:abcdefghijklmnopqrst:1920:1080:30:1')
    expect(parseCaptureArg([captureArg(o)])).toEqual(o)
    expect(parseCaptureArg([captureArg({ ...o, recording: true })])).toEqual({ ...o, recording: true })
  })
})

describe('round 168: the camera stays shared with the audience screen', () => {
  it('is drawn inside LeurCast, as before, while the audience screen shows the camera too', () => {
    const h = rig({ sharesCamera: () => true }); h.c.start()
    expect(h.drawings).toHaveLength(0)
    expect(h.here).toHaveLength(1)
    expect(inputs(h.spawned[0]).at(-1)).toBe('pipe:0')
  })
  it('goes over to that when the audience screen takes the camera during the recording, once', () => {
    const h = rig(); h.c.start(); h.drawings[0].ev.ready('tcp://127.0.0.1:5001'); h.children[0].frames(30)
    h.c.shareCamera(); h.c.shareCamera()
    expect(h.children).toHaveLength(2)
    expect(inputs(h.spawned[1]).at(-1)).toBe('pipe:0')
    expect(h.drawings[0].stopped).toBe(1) // the camera is free at once
  })
  it('also while the drawing process is still starting', () => {
    const h = rig(); h.c.start(); h.c.shareCamera()
    expect(h.children).toHaveLength(1)
    expect(h.drawings[0].stopped).toBe(1)
    expect(inputs(h.spawned[0]).at(-1)).toBe('pipe:0')
  })
})

describe('round 168: picture and sound of the recording start together', () => {
  it('opens the sound first and the picture last', () => {
    const rec = { ...DEFAULT_RECORD, source: 'own' as const }
    const both = buildRecordArgs(rec, 'Mixer', 'win32', 'x.mkv', { appAudioPort: 4000 })
    expect(both[both.indexOf('-map') + 1]).toBe('2:v:0')
    const one = buildRecordArgs(rec, '', 'win32', 'x.mkv', { appAudioPort: 4000 })
    expect(one[one.indexOf('-map') + 1]).toBe('1:v:0')
  })
  it('tells the drawing process when the sound began, and after its first 3 s only when that moved by more than 15 ms', () => {
    const h = rig(); h.c.start(); h.drawings[0].ev.ready('tcp://127.0.0.1:5001')
    expect(h.drawings[0].timelines).toEqual([])
    h.setOrigin(h.at() + 700); h.fire(50)
    expect(h.drawings[0].timelines).toEqual([h.at() + 700])
    const first = h.at() + 700
    h.fire(500) // Round 169: said again, the drawing process may have started its clock just after it was told
    expect(h.drawings[0].timelines).toEqual([first, first])
    h.pass(3_100); h.setOrigin(first + 5); h.fire(500); h.fire(500)
    expect(h.drawings[0].timelines).toHaveLength(2)
    h.setOrigin(first + 400); h.fire(500)
    expect(h.drawings[0].timelines).toHaveLength(3)
  })
})

describe('round 168: a computer that cannot keep up', () => {
  it('is noticed only when pictures stay late, never from a hold-up that is made up again', () => {
    const run = (w: [number, number][]) => { const k = new KeepUpWatch(); return w.map(([l, n]) => k.window(l, n)) }
    // Round 169: the church PC's own figures at 15:21:40, :45, :51 and :56 (healthy, yet Round 168 went down to 10 a second)
    expect(run([[1767, 0], [33, 0], [1133, 0], [0, 0]])).not.toContain(true)
    expect(run([[4900, 0], [3000, 0], [500, 0]])).not.toContain(true)
    expect(run([[2000, 0], [467, 0], [4300, 0], [4933, 12]])).toEqual([false, false, false, true])
  })
  it('goes from 30 to 15 to 10 pictures a second, never lower than 5', () => {
    expect([slowerFps(30, 30), slowerFps(30, 15), slowerFps(30, 10), slowerFps(60, 60), slowerFps(12, 6)]).toEqual([15, 10, null, 30, null])
  })
  it('records on with half the pictures; the old part ends only once the new one has its sound', () => {
    const h = rig(); h.c.start(); h.drawings[0].ev.ready('tcp://127.0.0.1:5001')
    h.children[0].frames(1); h.pass(10_000); h.children[0].frames(5) // ffmpeg's own count alone changes nothing
    expect(h.drawings).toHaveLength(1)
    h.drawings[0].ev.pace!(4300, 0); h.drawings[0].ev.pace!(4933, 12)
    expect(h.drawings).toHaveLength(2)
    expect(h.drawings[1].fps).toBe(15)
    expect(h.notices).toHaveLength(1)
    expect(h.children).toHaveLength(1)
    h.drawings[1].ev.ready('tcp://127.0.0.1:5002')
    const a = h.spawned[1]
    expect(a[a.indexOf('-framerate') + 1]).toBe('15')
    expect(a[a.indexOf('-r') + 1]).toBe('15')
    expect([h.drawings[0].ended, h.drawings[0].stopped]).toEqual([0, 0])
    h.setOrigin(h.at() + 100); h.fire(50)
    expect(h.drawings[0].ended).toBe(1)
    expect(h.drawings[1].timelines).toHaveLength(1)
  })
  it('a file much shorter than the recording is reported', () => {
    expect(savedFileProblem({ durationSec: 319.6, startSec: 0 }, 662.2)).toMatch(/could not keep up/)
    expect(savedFileProblem({ durationSec: 600.4, startSec: 0 }, 603.3)).toBeNull()
    expect(savedFileProblem({ durationSec: 853, startSec: 0 }, 858)).toBeNull()
    expect(savedFileProblem({ durationSec: 6, startSec: 0 }, 12)).toBeNull()
  })
})

describe('round 168: LeurCast\'s processor share', () => {
  it('is not divided by the number of cores a second time', () => {
    expect(readFileSync('src/main/perfMonitor.ts', 'utf8')).not.toMatch(/percentCPUUsage[^\n]*\/ cores/)
  })
})
