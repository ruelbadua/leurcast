import { describe, expect, it } from 'vitest'
import { EventEmitter } from 'node:events'
import { RecordController, type RecordDeps } from '../src/main/recordController'
import type { ChildLike } from '../src/main/streamController'
import { DEFAULT_RECORD, buildCopyRecordArgs, type RecordStatus } from '../src/shared/record'
import { TsRelay } from '../src/shared/tsRelay'

class FakeChild extends EventEmitter {
  ended = false; killed: string[] = []; stdinEvents = new EventEmitter(); stderr = new EventEmitter()
  stdin = { write: () => true, end: () => { this.ended = true }, once: (e: string, cb: () => void) => this.stdinEvents.once(e, cb), on: (e: string, cb: () => void) => this.stdinEvents.on(e, cb) }
  kill(sig?: NodeJS.Signals) { this.killed.push(sig ?? 'SIGTERM'); return true }
  say(t: string) { this.stderr.emit('data', Buffer.from(t)) }
  die(code = 0) { this.emit('exit', code) }
}

function make(over: Partial<RecordDeps> = {}) {
  const children: FakeChild[] = []; const spawned: string[][] = []; const statuses: RecordStatus[] = []
  const timers: { fn: () => void; ms: number; live: boolean }[] = []
  const cap = { starts: 0, stops: 0 }; const existing = new Set<string>()
  const d: RecordDeps = {
    settings: () => DEFAULT_RECORD, audioDevice: () => 'Mixer', ffmpegPath: () => '', platform: 'win32', findFfmpeg: () => 'ffmpeg',
    folder: () => 'D:\\Rec', ensureFolder: () => {}, freeBytes: () => 50 * 1024 ** 3, exists: (p) => existing.has(p), joinPath: (f, n) => `${f}\\${n}`,
    spawn: (_c, a) => { const c = new FakeChild(); children.push(c); spawned.push(a); return c as unknown as ChildLike },
    startCapture: () => { cap.starts++; return { stop: () => { cap.stops++ } } },
    emit: (s) => statuses.push(s), now: () => new Date(2026, 10, 8, 9, 5).getTime(),
    schedule: (fn, ms) => { const t = { fn, ms, live: true }; timers.push(t); return t }, cancel: (t) => { (t as { live: boolean }).live = false },
    pacer: () => ({ push() {}, start() {}, stop() {}, running: true, sent: 0, skipped: 0 }) as never, ...over
  }
  const fire = () => timers.filter((t) => t.live).forEach((t) => { t.live = false; t.fn() })
  return { c: new RecordController(d), children, spawned, statuses, cap, timers, fire, existing }
}


describe('Round 122: the backup recording saves the stream itself', () => {
  it('copies the encoded stream into the file: no second drawing, no second encoder, no sound port', () => {
    const got: Uint8Array[] = []
    let write: ((c: Uint8Array) => void) | null = null
    let untapped = 0
    const h = make()
    h.children.length = 0
    h.c.start({ fromStream: (w) => { write = w; return () => { untapped++ } } })
    expect(h.spawned[0]).toEqual(buildCopyRecordArgs('D:\\Rec\\LeurCast-2026-11-08-0905.mkv'))
    expect(h.spawned[0]).toContain('copy')
    expect(h.spawned[0].join(' ')).not.toMatch(/rawvideo|libx264|h264_qsv|tcp:/)
    expect(h.cap.starts).toBe(0)
    const child = h.children[0]
    child.stdin.write = ((c: Uint8Array) => { got.push(c); return true }) as never
    write!(new Uint8Array([0x47, 1, 2]))
    expect(got).toHaveLength(1)
    // A real `-c copy` ffmpeg 6.1 prints no frame count; its first line has a negative time.
    child.say('size=       0kB time=-00:00:00.04 bitrate=  -0.0kbits/s speed=N/A    \r')
    expect(h.c.get().state).toBe('starting')
    child.say('size=       1kB time=00:00:01.05 bitrate=   7.7kbits/s speed=2.02x    \r')
    expect(h.c.get().state).toBe('recording')
    h.c.stop()
    expect(untapped).toBe(1)
    expect(child.ended).toBe(true)
    write!(new Uint8Array([0x47]))
    child.die(0)
    expect(h.c.get().state).toBe('idle')
    expect(untapped).toBe(1)
  })
  it('falls back to its own drawing and encoder when there is no stream to read', () => {
    const h = make()
    h.c.start({ fromStream: () => null })
    expect(h.spawned).toHaveLength(2)
    expect(h.spawned[1].join(' ')).toMatch(/rawvideo/)
    expect(h.children[0].killed).toEqual(['SIGKILL'])
    expect(h.cap.starts).toBe(1)
  })
  it('leaves data out instead of filling memory when the drive cannot keep up', () => {
    let write: ((c: Uint8Array) => void) | null = null
    const logs: string[] = []
    const h = make({ log: (_l, m) => logs.push(m) })
    h.c.start({ fromStream: (w) => { write = w; return () => {} } })
    let n = 0
    const stdin = h.children[0].stdin as unknown as { write: () => boolean; writableLength: number }
    stdin.writableLength = 65 * 1024 * 1024
    stdin.write = () => { n++; return true }
    write!(new Uint8Array(188)); write!(new Uint8Array(188))
    expect(n).toBe(0)
    expect(logs.filter((m) => /not keeping up/.test(m))).toHaveLength(1)
  })
  it('a reader of the relay joins at a keyframe with the table of contents, like a sender', () => {
    const r = new TsRelay()
    const out: Uint8Array[] = []
    r.add({ write: (c) => out.push(c) })
    r.push(new Uint8Array(188 * 2).fill(0).map((_, i) => (i % 188 === 0 ? 0x47 : 0)))
    expect(out.length).toBe(0) // no keyframe yet, and not 3 s yet
  })
})
