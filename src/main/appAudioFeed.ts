import { createServer, type Server, type Socket } from 'node:net'
import { APP_AUDIO_RATE, PUMP_FRAME_BYTES, PcmPump, TARGET_MS } from '@shared/appAudio'
import { PAGE_SOUND_DELAY_MS, WORKLET_PIECE, WORKLET_SOUND_DELAY_MS } from './streamController'

// Round 169: how much sound may wait for a slow ffmpeg: 30 s (12 MB). It was 1 MB, 2.6 s: beyond that pieces were left out, and everything
// after them was in the file too early for good.
const MOST_WAITING = 30 * APP_AUDIO_RATE * PUMP_FRAME_BYTES

/**
 * Round 101: LeurCast's own sound for an ffmpeg that reads it from a local port (the recorder). ffmpeg connects to the port; a
 * steady pump then sends 48 kHz stereo s16le at real-time pace, silence included, so the recording never waits for sound.
 * (The stream has its own copy of this inside StreamController, with its timeline sharing.)
 */
export class AppAudioFeed {
  private server: Server | null = null
  private sock: Socket | null = null
  private pump = new PcmPump()
  private timer: ReturnType<typeof setInterval> | null = null
  /** Round 169: where the recorder lined this ffmpeg's sound up with the picture (null: not yet, see origin). */
  private lined: number | null = null
  /** Round 169: `mix` adds the playing video's sound (see ClockedVideoSound); `wallMs` is the moment the first sample belongs to, `first`: a new file begins. */
  constructor(private mix?: (pcm: Buffer, wallMs: number, first: boolean) => Buffer) {}
  port: number | null = null

  /** Opens the port (once); resolves with it, or null when it could not be opened (the recording then goes on without it). */
  open(log?: (m: string) => void): Promise<number | null> {
    if (this.server) return Promise.resolve(this.port)
    return new Promise((done) => {
      const server = createServer((sock) => {
        this.sock?.end() // Round 169: what waits for the part before still reaches it (destroying it left that out)
        this.sock = sock
        this.pump = new PcmPump() // a new connection is a new recording: start its clock afresh
        this.lined = null
        sock.on('error', () => { /* ffmpeg closed it */ })
        sock.on('close', () => { if (this.sock === sock) this.sock = null })
      })
      server.on('error', (e) => { log?.(`LeurCast's own sound could not be added to the recording: ${e.message}`); this.close(); done(null) })
      server.listen(0, '127.0.0.1', () => {
        this.server = server
        this.port = (server.address() as { port: number }).port
        this.timer = setInterval(() => {
          const sock = this.sock
          if (!sock || sock.destroyed) return
          let pcm = this.pump.pull()
          if (pcm.length && this.mix) {
            // The origin has a skipped gap in it, and so has sentFrames (round 149): it is counted once.
            const o = this.lined ?? this.origin(0)
            if (o !== null) pcm = this.mix(pcm, o - this.pump.skippedMs + ((this.pump.sentFrames - pcm.length / PUMP_FRAME_BYTES) * 1000) / APP_AUDIO_RATE, this.pump.sentFrames === pcm.length / PUMP_FRAME_BYTES)
          }
          if (pcm.length && sock.writableLength < MOST_WAITING) sock.write(pcm)
        }, 20)
        done(this.port)
      })
    })
  }

  private pageDelayMs = PAGE_SOUND_DELAY_MS
  push(samples: Float32Array): void {
    this.pageDelayMs = samples.length === WORKLET_PIECE * 2 ? WORKLET_SOUND_DELAY_MS : PAGE_SOUND_DELAY_MS
    if (this.sock) this.pump.push(samples)
  }

  /**
   * Round 168: the moment (Date.now) whose page picture belongs at the start of this ffmpeg's sound, as the stream works it out
   * (StreamController.shareTimeline); null until an ffmpeg that connected after `since` has had its first sound.
   */
  origin(since: number): number | null {
    const start = this.pump.startedAt
    return !this.sock || start < 0 || start < since ? null : start + this.pump.skippedMs - this.waitingMs - this.pageDelayMs
  }

  /** Round 169: the origin the recorder gave the picture's clock; the video's sound is placed by the same one. */
  lineUp(originMs: number): void { this.lined = originMs }

  /**
   * Round 169: how much sound waits here. A new file's buffer begins empty and is then kept at TARGET_MS: measured while it filled, the
   * origin moved for the first seconds of every part, and the picture with it. For the first two seconds it is taken as full.
   */
  private get waitingMs(): number { return this.pump.sentFrames < 2 * APP_AUDIO_RATE ? TARGET_MS : this.pump.bufferedMs }

  close(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    this.sock?.destroy(); this.sock = null
    try { this.server?.close() } catch { /* closed */ }
    this.server = null; this.port = null
  }
}
