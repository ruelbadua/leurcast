import { describe, expect, it } from 'vitest'
import { EventEmitter } from 'node:events'
import { readFileSync } from 'node:fs'
import { RecordController, type RecordDeps } from '../src/main/recordController'
import { StreamController, type CaptureHandle, type ChildLike, type DirectCaptureEvents } from '../src/main/streamController'
import { DEFAULT_RECORD, type RecordStatus } from '../src/shared/record'

/**
 * Round 170: an own-size recording next to the feed for OBS on a church PC. The feed's process held the camera, so the recording had
 * none and was drawn inside LeurCast, which left it with 10 pictures a second and disturbed the feed. It now goes on with the
 * program in a new file. Loop videos were also made during the feed.
 */
class FakeChild extends EventEmitter {
  ended = false; wrote: string[] = []; stderr = new EventEmitter(); killed = 0
  stdin = { write: (b: Uint8Array) => { this.wrote.push(Buffer.from(b).toString('latin1')); return true }, end: () => { this.ended = true }, once: () => {}, on: () => {} }
  kill() { this.killed++; return true }
  say(t: string) { this.stderr.emit('data', Buffer.from(t)) }
}
function rig(over: Partial<RecordDeps> = {}) {
  let now = 1_000_000
  const children: FakeChild[] = [], spawned: string[][] = [], statuses: RecordStatus[] = [], logs: string[] = []
  const drawings: { ev: DirectCaptureEvents; stopped: number; ended: number }[] = []
  const here: { stopped: number; frame: (f: Uint8Array) => void }[] = []
  const timers: { fn: () => void; ms: number; live: boolean }[] = []
  let ownEnded = 0
  let push: ((f: Uint8Array) => boolean) | null = null
  const d: RecordDeps = {
    settings: () => ({ ...DEFAULT_RECORD, source: 'own' }), audioDevice: () => 'Mixer', ffmpegPath: () => '', platform: 'win32', findFfmpeg: () => 'ffmpeg',
    folder: () => 'D', ensureFolder: () => {}, freeBytes: () => 50 * 1024 ** 3, exists: () => false, joinPath: (f, n) => `${f}/${n}`,
    spawn: (_c, a) => { const c = new FakeChild(); children.push(c); spawned.push(a); return c as unknown as ChildLike },
    startCapture: (_w, _h, _f, frame) => { const h = { stopped: 0, frame }; here.push(h); return { stop: () => { h.stopped++ } } },
    startDirectCapture: (_w, _h, _f, _s, ev): CaptureHandle => { const x = { ev, stopped: 0, ended: 0 }; drawings.push(x); return { stop: () => { x.stopped++ }, end: () => { x.ended++ } } },
    emit: (s) => statuses.push(s), now: () => now, log: (_l, m) => logs.push(m), ownEnded: () => { ownEnded++ },
    schedule: (fn, ms) => { const t = { fn, ms, live: true }; timers.push(t); return t }, cancel: (t) => { (t as { live: boolean }).live = false },
    pacer: (_n, write) => { push = write; return { push: () => {}, start() {}, pause() {}, stop() {}, running: true, sent: 0, skipped: 0 } as never },
    ...over
  }
  const fire = (ms: number) => timers.filter((t) => t.live && t.ms === ms).forEach((t) => { t.live = false; t.fn() })
  return { c: new RecordController(d), children, spawned, statuses, logs, drawings, here, fire, pass: (ms: number) => { now += ms }, ownEnded: () => ownEnded, write: (f: Uint8Array) => push!(f) }
}
const own = 'frame= 90 fps= 30 q=23.0 size=   2048KiB time=00:00:03.00 bitrate=5000.0kbits/s speed=1x\r'
const copy = 'size=     512KiB time=00:00:01.00 bitrate=2500.0kbits/s speed=1x\r'

describe('round 170: an own-size recording goes on with the program', () => {
  it('the first file ends only when the new one has its first picture, and the timer goes on', () => {
    const h = rig(); h.c.start()
    h.drawings[0].ev.ready('tcp://127.0.0.1:5001')
    h.children[0].say(own); h.pass(3000)
    const began = h.c.get().startedAt, first = h.c.get().file
    let feed: ((c: Uint8Array) => void) | null = null, left = 0
    expect(h.c.follow((w) => { feed = w; return () => { left++ } })).toBe(true)
    expect(h.spawned[1]).toContain('mpegts')
    expect(h.c.get().file).not.toBe(first)
    expect(h.c.get().startedAt).toBe(began)
    expect(h.drawings[0].ended).toBe(0)
    feed!(Buffer.from('ts'))
    expect(h.children[1].wrote).toEqual(['ts'])
    h.children[1].say(copy)
    expect(h.drawings[0].ended).toBe(1)
    expect(h.ownEnded()).toBe(0)
    h.children[0].emit('exit', 0)
    expect(h.drawings[0].stopped).toBe(1)
    expect(h.ownEnded()).toBe(1)
    expect(h.c.get().state).toBe('recording')
    h.c.stop()
    expect(left).toBe(1)
    expect(h.children[1].ended).toBe(true)
    h.children[1].emit('exit', 0)
    expect(h.c.get().state).toBe('idle')
  })
  it('drawn by LeurCast itself, its pictures stay in the first file until then', () => {
    const h = rig({ startDirectCapture: undefined }); h.c.start()
    h.children[0].say(own)
    h.c.follow(() => () => {})
    h.write(Buffer.from('pic'))
    expect(h.children[0].wrote).toEqual(['pic'])
    expect(h.children[1].wrote).toEqual([])
    h.fire(6000) // no picture from the program: it does not wait longer than this
    expect(h.children[0].ended).toBe(true)
    expect(h.here[0].stopped).toBe(1)
  })
  it('Stop during the change ends both files', () => {
    const h = rig(); h.c.start(); h.drawings[0].ev.ready('tcp://x'); h.children[0].say(own)
    h.c.follow(() => () => {}); h.c.stop()
    expect(h.drawings[0].ended).toBe(1)
    expect(h.children[1].ended).toBe(true)
  })
  it('a recording that falls behind asks for the program first, and only then draws fewer pictures', () => {
    for (const there of [true, false]) {
      const why: string[] = []
      const h = rig({ programInstead: (w) => { why.push(w); return there } }); h.c.start(); h.drawings[0].ev.ready('tcp://x')
      h.drawings[0].ev.pace!(5000, 0); h.drawings[0].ev.pace!(5200, 0)
      expect(why).toEqual(['slow'])
      expect(h.drawings).toHaveLength(there ? 1 : 2)
    }
  })
  it('does nothing without an own-size recording, or when the program cannot be read', () => {
    const h = rig()
    expect(h.c.follow(() => () => {})).toBe(false)
    h.c.start(); h.drawings[0].ev.ready('tcp://x'); h.children[0].say(own)
    const file = h.c.get().file
    expect(h.c.follow(() => null)).toBe(false)
    expect(h.c.get()).toMatchObject({ state: 'recording', file })
    expect(h.c.opensDevice()).toBe(true)
  })
})

describe('round 170: wiring', () => {
  const src = readFileSync('src/main/index.ts', 'utf8')
  it('no loop video or preview copy is made while only OBS or vMix reads the feed', () => {
    expect(src).toMatch(/previewsBusy = \(\) => \{[\s\S]{0,400}streamController\.programRunning/)
    expect(Object.getOwnPropertyDescriptor(StreamController.prototype, 'programRunning')?.get).toBeTypeOf('function')
  })
  it('a camera held by the stream or by the recording moves the recording to the program, from every page', () => {
    expect(src.match(/programInstead\('camera'\)/g)).toHaveLength(3)
    expect(src).toMatch(/programRunning && sceneUsesCamera\(settings\.get\('camera'\)\.stream\)/)
  })
})
