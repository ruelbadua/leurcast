import { createServer, type Server, type Socket } from 'node:net'
import { PcmPump } from '@shared/appAudio'
import { PAGE_SOUND_DELAY_MS, WORKLET_PIECE, WORKLET_SOUND_DELAY_MS } from './streamController'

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
  port: number | null = null

  /** Opens the port (once); resolves with it, or null when it could not be opened (the recording then goes on without it). */
  open(log?: (m: string) => void): Promise<number | null> {
    if (this.server) return Promise.resolve(this.port)
    return new Promise((done) => {
      const server = createServer((sock) => {
        this.sock?.destroy()
        this.sock = sock
        this.pump = new PcmPump() // a new connection is a new recording: start its clock afresh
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
          const pcm = this.pump.pull()
          if (pcm.length && sock.writableLength < 1_000_000) sock.write(pcm)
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
    return !this.sock || start < 0 || start < since ? null : start + this.pump.skippedMs - this.pump.bufferedMs - this.pageDelayMs
  }

  close(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    this.sock?.destroy(); this.sock = null
    try { this.server?.close() } catch { /* closed */ }
    this.server = null; this.port = null
  }
}
