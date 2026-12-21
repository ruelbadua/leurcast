import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { VideoSoundReader, VS_RATE } from '@shared/videoClock'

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
    if (c) { try { c.stdout.removeAllListeners('data'); c.kill() } catch { /* gone */ } }
  }

  stop(): void { this.kill() }
}
