import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { RoomFollower, VideoSoundReader, VS_RATE, clockAt, type RoomVideo, type VideoClock } from '@shared/videoClock'

/**
 * Round 132: the sound of the video playing in the room, decoded by ffmpeg for the stream (see shared/videoClock.ts). One decoder
 * runs at a time, from the place the stream needs; it decodes ahead (up to AHEAD_SEC) and waits while that much is ready.
 */
const AHEAD_SEC = 20

export type DecoderSpawn = (cmd: string, args: string[]) => ChildProcessWithoutNullStreams

export class VideoSoundTrack {
  readonly reader = new VideoSoundReader()
  private child: ChildProcessWithoutNullStreams | null = null
  private rest = Buffer.alloc(0)
  private paused = false
  /** Times the decoder was started (the first time and after each jump), for the log. */
  starts = 0
  failed = ''

  constructor(private ffmpeg: string, readonly file: string, readonly id: number, private spawnIt: DecoderSpawn = (c, a) => spawn(c, a, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }) as unknown as ChildProcessWithoutNullStreams) {}

  /** Before reading at `sec`: starts the decoder there when it is not decoding around it, and lets it decode ahead. */
  prepare(sec: number): void {
    const r = this.reader
    if (!this.child && !r.ended && r.bufEnd === r.bufStart) this.start(sec)
    else if (r.needsRestart(sec)) this.start(sec)
    r.trim(sec)
    const ahead = r.bufEnd - sec
    if (this.child && this.paused && ahead < AHEAD_SEC * 0.75) { this.paused = false; this.child.stdout.resume() }
  }

  private start(sec: number): void {
    this.kill()
    const at = Math.max(0, sec)
    this.reader.restart(at)
    this.rest = Buffer.alloc(0)
    this.starts++
    const args = ['-hide_banner', '-nostdin', '-v', 'error', '-ss', at.toFixed(3), '-i', this.file, '-vn', '-sn', '-dn', '-ac', '2', '-ar', String(VS_RATE), '-f', 'f32le', 'pipe:1']
    let c: ChildProcessWithoutNullStreams
    try { c = this.spawnIt(this.ffmpeg, args) } catch (e) { this.failed = (e as Error).message; this.reader.ended = true; return }
    this.child = c
    let err = ''
    c.stderr?.on('data', (b: Buffer) => { if (err.length < 400) err += b.toString() })
    c.stdout.on('data', (b: Buffer) => {
      if (this.child !== c) return
      const all = this.rest.length ? Buffer.concat([this.rest, b]) : b
      const n = Math.floor(all.length / 8) * 8 // whole stereo frames
      if (n > 0) {
        const f = new Float32Array(n / 4)
        for (let i = 0; i < f.length; i++) f[i] = all.readFloatLE(i * 4)
        this.reader.push(f)
      }
      this.rest = Buffer.from(all.subarray(n))
      if (this.reader.bufEnd - Math.max(this.reader.position, this.reader.bufStart) > AHEAD_SEC) { this.paused = true; c.stdout.pause() }
    })
    c.on('error', (e) => { if (this.child === c) { this.failed = e.message; this.reader.ended = true; this.child = null } })
    c.on('close', (code) => {
      if (this.child !== c) return
      this.child = null
      this.reader.ended = true
      if (code !== 0 && code !== null) this.failed = err.trim().split('\n').pop() || `ffmpeg ended with code ${code}`
    })
  }

  private kill(): void {
    const c = this.child
    this.child = null
    this.paused = false
    // Round 174: ended by force. A decoder that is well ahead is stopped in the middle of writing to its pipe, which nobody reads any
    // more: a plain request to stop (SIGTERM, on Mac and Linux) is then never looked at, and one ffmpeg stayed behind for every video.
    if (c) { try { c.stdout.removeAllListeners('data'); c.stdout.destroy?.(); c.kill('SIGKILL') } catch { /* gone */ } }
  }

  stop(): void { this.kill() }
}

const SETTLE_PART_MS = 4000

export interface ClockedSoundDeps {
  ffmpeg(): string | null
  /** The file of a video in the library, or null. */
  videoFile(id: number): string | null
  gain?(): number
  /** Round 175: as StreamDeps.videoPeak. */
  peak?(peak: number): void
  /** Tells the recording's own output page which moment of the video its picture shows. */
  tell(c: VideoClock | null): void
  now?: () => number
  log?(message: string): void
  spawnIt?: DecoderSpawn
}

/**
 * Round 169: the video's sound for an own-size recording, made as the stream makes it since Round 132 (StreamController.addVideoSound):
 * the page's muted picture and the sound decoded from the file follow one clock. Until now such a recording still took the sound from the
 * page's browser player, which reached the stream 1.7-3 s after its picture on the user's Windows PC, by an amount that kept changing.
 * The stream's own copy is left untouched; this one serves the recording only.
 */
export class ClockedVideoSound {
  private follower = new RoomFollower()
  private clock: VideoClock | null = null
  private prev: VideoClock | null = null // the clock before the last change, for sound still due from before it
  private track: VideoSoundTrack | null = null
  private triedAt = 0
  private toldAt = 0
  private failLogged = ''
  private active = false
  private offsetMs = 0
  private offsetKnown = false
  private partAt = 0
  constructor(private d: ClockedSoundDeps) {}
  private now(): number { return (this.d.now ?? Date.now)() }

  /** The room's video, from its reports (several times a second), whether or not a recording runs. */
  room(m: RoomVideo | null, durSec: number): void {
    const had = this.follower.clock
    const c = this.follower.update(m, durSec, this.now())
    if (c) this.set(c)
    else if (had && !this.follower.clock) this.set(null)
  }
  private set(c: VideoClock | null): void {
    this.prev = this.clock
    this.clock = c
    if (!c || c.id !== this.track?.id) this.closeTrack()
    if (this.active) this.tellNow()
  }
  private closeTrack(): void { this.track?.stop(); this.track = null; this.triedAt = 0 }
  private tellNow(): void { this.toldAt = this.now(); this.d.tell(this.clock) }

  /** A recording begins (its pages are told the clock) or ends (nothing is decoded any more). */
  start(): void { this.active = true; this.offsetMs = 0; this.offsetKnown = false; this.tellNow() }
  stop(): void { this.active = false; this.closeTrack() }

  /** How much later than their place in the file the pictures go out: the video's sound is put that much later too (FrameClock.pictureOffset). */
  pictureOffset(ms: number): void {
    if (!Number.isFinite(ms)) return
    const m = Math.max(-500, Math.min(3000, ms))
    this.offsetMs = this.offsetKnown ? this.offsetMs + (m - this.offsetMs) * 0.3 : m
    this.offsetKnown = true
  }

  /** Adds the video's sound to `pcm` (f32le stereo); its first frame belongs with the picture of the wall-clock moment `wallMs`. */
  add(pcm: Buffer, wallMs: number, first = false): Buffer {
    if (!this.active) return pcm
    const t = this.now()
    if (first) { this.partAt = t; this.offsetMs = 0; this.offsetKnown = false } // a new file: its pictures begin on time again
    if (t - this.toldAt >= 2000) this.tellNow() // a page that (re)loaded meanwhile has it too
    const cur = this.clock, prev = this.prev
    if (!cur) return pcm
    if (!this.track && t - this.triedAt > 1000) {
      this.triedAt = t
      const file = this.d.videoFile(cur.id), ff = this.d.ffmpeg()
      if (file && ff) this.track = new VideoSoundTrack(ff, file, cur.id, this.d.spawnIt)
    }
    const tr = this.track
    if (!tr) return pcm
    const n = Math.floor(pcm.length / 8)
    const posAt = (i: number): number | null => {
      const w = wallMs + this.offsetMs + (i * 1000) / VS_RATE
      const c = w < cur.w && prev && prev.id === cur.id ? prev : cur
      return c.on ? clockAt(c, w) : null
    }
    const from = posAt(0)
    if (from !== null) {
      tr.prepare(from)
      // In a file's first seconds the sound goes straight to its place; afterwards small differences are evened out unheard (5 ms a second).
      const at = tr.reader.position
      if (t - this.partAt < SETTLE_PART_MS && at >= 0 && Math.abs(from - at) > 0.03) tr.reader.read(new Float32Array(2), 1, () => null, 0)
    }
    const out = new Float32Array(n * 2)
    for (let i = 0; i < out.length; i++) out[i] = pcm.readFloatLE(i * 4)
    tr.reader.read(out, n, posAt, this.d.gain?.() ?? 1)
    if (this.d.peak) {
      let peak = 0
      for (let i = 0; i < out.length; i++) { const a = Math.abs(out[i] - pcm.readFloatLE(i * 4)); if (a > peak) peak = a }
      this.d.peak(peak)
    }
    const res = Buffer.alloc(n * 8)
    for (let i = 0; i < out.length; i++) res.writeFloatLE(Math.max(-1, Math.min(1, out[i])), i * 4)
    if (tr.failed && this.failLogged !== tr.file) { this.failLogged = tr.file; this.d.log?.(`Recording: the video's sound could not be read from its file (${tr.failed})`) }
    return res
  }
}
