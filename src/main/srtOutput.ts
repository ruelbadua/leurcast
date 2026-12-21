import { createSocket } from 'node:dgram'
import { FeedBehind } from './webServer'
import type { RelaySink } from '../shared/tsRelay'
import type { SrtStatus } from '../shared/remote'

/**
 * Round 138: the program over SRT, for OBS (Media Source) and vMix (SRT input) on this or another computer. LeurCast is the SRT
 * listener: OBS or vMix calls it (mode=caller). A copy-only ffmpeg reads the encoded program (the same bytes as the HTTP feed, the
 * stream and the recording; nothing is drawn or encoded again) and sends it over SRT, which, unlike HTTP, recovers lost packets
 * within its latency.
 *
 * How a caller is let in (ffmpeg 6.1 behaviour, checked here with /usr/bin/ffmpeg):
 * - An ffmpeg SRT listener first reads and probes its input, and only then listens. A listener started ahead of time and left
 *   waiting held the program from before the wait, then went on from much later: the caller got that jump in its timestamps, and
 *   its sound came out away from the picture (measured here: 0.19 to 1 s, different every time).
 * - So until a caller knocks, LeurCast itself holds the UDP port (the "doorbell"). The first packet of a caller's handshake rings
 *   it: the port is handed to a fresh ffmpeg, which gets the program from its last keyframe at once (TsRelay keeps it), probes it in
 *   a fraction of a second and listens; the caller's next handshake attempt (it retries for about 3 s) connects. From then on the
 *   program reaches it without a break, picture and sound together.
 * - When the caller goes, ffmpeg ends and the doorbell listens again. While SRT is on, the program keeps running (so a caller is
 *   answered at once).
 */

export interface SrtConfig { port: number; latencyMs: number; passphrase: string }
interface ChildLike {
  stdin: { write(c: Uint8Array): boolean; end(): void; writableLength?: number; on(e: 'error', f: (e: Error) => void): void }
  stderr: { on(e: 'data', f: (c: Buffer) => void): void }
  on(e: 'exit', f: (code: number | null) => void): void
  on(e: 'error', f: (e: Error) => void): void
  kill(sig?: string): void
}
type Joined = () => void
/** Holds the UDP port until a caller knocks: `knock` on its first packet, `fail` when the port cannot be had. Returns how to let go. */
export type Doorbell = (port: number, knock: () => void, fail: (message: string) => void) => () => void
export interface SrtDeps {
  /** The SRT settings while SRT is on (and the web pages for OBS and vMix are on), else null. */
  config(): SrtConfig | null
  findFfmpeg(): string | null
  spawn(cmd: string, args: string[]): ChildLike
  /** Reads the program. `now`: start at once from the last keyframe (needs keepGop). */
  feedTap(sink: RelaySink, end: () => void, who: string, http: false, now: boolean): Joined | string
  /** The program keeps what it sent since its last keyframe (on while SRT is on). */
  keepGop(on: boolean): void
  doorbell?: Doorbell
  log?(level: 'info' | 'warn' | 'error', message: string): void
  schedule?(fn: () => void, ms: number): unknown
  cancel?(t: unknown): void
  now?(): number
}

/** A caller this far behind has stopped taking anything: it is let go. */
const HARD_CAP = 32 * 1024 * 1024
/** A knock that does not become a connection in this long (a wrong passphrase, a stray packet): the doorbell listens again. */
export const SRT_CONNECT_MS = 10_000
const AGAIN_MS = 300
const RETRY_MS = 5000

/** The real doorbell: a UDP socket on the port, on every network address. */
export const udpDoorbell: Doorbell = (port, knock, fail) => {
  const sock = createSocket({ type: 'udp4', reuseAddr: false })
  let open = true
  const close = (): void => { if (open) { open = false; try { sock.close() } catch { /* closed */ } } }
  sock.on('message', () => { if (!open) return; close(); knock() })
  sock.on('error', (e: NodeJS.ErrnoException) => { if (!open) return; close(); fail(e.code === 'EADDRINUSE' ? `UDP port ${port} is in use by another program. Choose another SRT port.` : `UDP port ${port} cannot be used (${e.message}).`) })
  sock.bind(port, '0.0.0.0')
  return close
}

/** The ffmpeg arguments for an SRT listener that sends the program (MPEG-TS from pipe:0) as it is. */
export function buildSrtArgs(c: SrtConfig): string[] {
  const q = [`mode=listener`, `latency=${Math.round(c.latencyMs * 1000)}`, `pkt_size=1316`]
  if (c.passphrase) q.push(`passphrase=${encodeURIComponent(c.passphrase)}`, 'pbkeylen=16')
  return [
    '-hide_banner', '-loglevel', 'info', '-nostats',
    // A short look at the program before listening (it is there at once, from the last keyframe): the caller is waiting.
    '-analyzeduration', '500000', '-probesize', '1000000',
    '-f', 'mpegts', '-i', 'pipe:0',
    '-map', '0', '-c', 'copy', '-f', 'mpegts',
    `srt://0.0.0.0:${c.port}?${q.join('&')}`
  ]
}

/** The address OBS or vMix calls (mode=caller). latency is in microseconds there too (OBS passes the address to ffmpeg). */
export function srtCallerUrl(host: string, c: SrtConfig): string {
  const q = ['mode=caller', `latency=${Math.round(c.latencyMs * 1000)}`]
  if (c.passphrase) q.push(`passphrase=${encodeURIComponent(c.passphrase)}`)
  return `srt://${host}:${c.port}?${q.join('&')}`
}

const sameConfig = (a: SrtConfig | null, b: SrtConfig | null): boolean => !!a && !!b && a.port === b.port && a.latencyMs === b.latencyMs && a.passphrase === b.passphrase

export class SrtOutput {
  private cfg: SrtConfig | null = null
  private child: ChildLike | null = null
  private joined: Joined | null = null
  private ready: Joined | null = null // keeps the program running while SRT is on
  private bell: (() => void) | null = null
  private connected = false
  private timer: unknown = null
  private readyTimer: unknown = null
  private connectTimer: unknown = null
  private status: SrtStatus = { state: 'off' }
  private tail = ''
  private connectedAt = 0
  constructor(private d: SrtDeps) {}

  get(): SrtStatus { return this.status }
  private later(fn: () => void, ms: number): unknown { return this.d.schedule ? this.d.schedule(fn, ms) : setTimeout(fn, ms) }
  private cancel(t: unknown): void { if (t !== null) { if (this.d.cancel) this.d.cancel(t); else clearTimeout(t as never) } }
  private now(): number { return (this.d.now ?? Date.now)() }

  /** Follows the settings: starts, restarts (new port, latency or passphrase) or stops the SRT output. */
  apply(): void {
    const next = this.d.config()
    if (!next) {
      if (this.cfg) { this.d.log?.('info', 'SRT output turned off'); this.stopAll() }
      this.cfg = null
      this.status = { state: 'off' }
      return
    }
    if (sameConfig(next, this.cfg)) return
    const was = this.cfg
    if (was) this.stopAll()
    this.cfg = next
    this.status = { state: 'waiting' }
    this.d.log?.('info', `SRT output ${was ? 'settings changed' : 'turned on'}: listening on UDP port ${next.port} (latency ${next.latencyMs} ms${next.passphrase ? ', with a passphrase' : ''})`)
    this.d.keepGop(true)
    this.holdProgram()
    this.listen()
  }

  dispose(): void { if (this.cfg) this.stopAll(); this.cfg = null }

  private stopAll(): void {
    this.cancel(this.timer); this.timer = null
    this.cancel(this.readyTimer); this.readyTimer = null
    this.endCaller()
    this.bell?.(); this.bell = null
    const r = this.ready; this.ready = null; r?.()
    this.d.keepGop(false)
  }

  /** While SRT is on, the program runs, so a caller gets it at once. */
  private holdProgram(): void {
    if (!this.cfg || this.ready) return
    const r = this.d.feedTap({ write: () => {} }, () => {
      // The program stopped (new streaming settings, or it failed): it is started again shortly.
      if (this.ready !== r) return
      this.ready = null
      this.retryHold()
    }, 'the SRT output', false, false)
    if (typeof r === 'string') {
      this.status = { state: 'error', message: r }
      this.retryHold()
      return
    }
    this.ready = r
  }
  private retryHold(): void {
    this.cancel(this.readyTimer)
    this.readyTimer = this.later(() => {
      this.readyTimer = null
      this.holdProgram()
      if (this.ready && this.status.state === 'error' && this.bell) this.status = { state: 'waiting' }
    }, RETRY_MS)
  }

  /** The doorbell: LeurCast holds the port until a caller's first packet. */
  private listen(): void {
    const cfg = this.cfg
    if (!cfg || this.bell || this.child) return
    const ring = this.d.doorbell ?? udpDoorbell
    let done = false
    const bell = ring(cfg.port, () => {
      if (done) return
      done = true
      if (this.bell === bell) this.bell = null
      if (this.cfg === cfg) this.launch()
    }, (message) => {
      if (done) return
      done = true
      if (this.bell === bell) this.bell = null
      if (this.cfg !== cfg) return
      if (this.status.state !== 'error' || this.status.message !== message) this.d.log?.('warn', `SRT output: ${message}`)
      this.status = { state: 'error', message }
      this.again(RETRY_MS * 2)
    })
    if (!done) this.bell = bell
    if (!done && this.ready) this.status = { state: 'waiting' }
  }

  private again(ms: number): void {
    this.cancel(this.timer)
    this.timer = this.later(() => { this.timer = null; this.listen() }, ms)
  }

  /** Stops the caller's ffmpeg and its reading of the program. */
  private endCaller(): void {
    this.cancel(this.connectTimer); this.connectTimer = null
    const c = this.child
    this.child = null
    this.connected = false
    const j = this.joined
    this.joined = null
    j?.()
    if (c) { try { c.stdin.end() } catch { /* closed */ } try { c.kill('SIGKILL') } catch { /* gone */ } }
  }

  /** A caller knocked: a fresh ffmpeg gets the program from its last keyframe and listens on the port. */
  private launch(): void {
    const cfg = this.cfg
    if (!cfg) return
    const ffmpeg = this.d.findFfmpeg()
    if (!ffmpeg) { this.status = { state: 'error', message: 'ffmpeg was not found. Choose its location in the streaming settings.' }; this.again(RETRY_MS * 6); return }
    let child: ChildLike
    try { child = this.d.spawn(ffmpeg, buildSrtArgs(cfg)) } catch (e) {
      this.status = { state: 'error', message: `ffmpeg could not be started: ${e instanceof Error ? e.message : String(e)}` }
      this.again(RETRY_MS); return
    }
    this.child = child
    this.connected = false
    this.tail = ''
    const behind = new FeedBehind(() => this.now())
    const sink: RelaySink = {
      write: (chunk) => {
        if (this.child !== child) return
        if ((child.stdin.writableLength ?? 0) > HARD_CAP) { this.d.log?.('warn', 'SRT output: the caller stopped taking the program; it is let go'); try { child.kill('SIGKILL') } catch { /* gone */ } return }
        behind.sent(chunk.byteLength)
        child.stdin.write(chunk)
      },
      congested: () => this.child === child && this.connected && behind.update(child.stdin.writableLength ?? 0)
    }
    child.stdin.on('error', () => { /* the exit handler reports it */ })
    const joined = this.d.feedTap(sink, () => {
      if (this.child !== child) return
      this.endCaller()
      this.status = { state: 'waiting' }
      this.again(RETRY_MS)
    }, 'the SRT caller', false, true)
    if (typeof joined === 'string') {
      this.child = null
      try { child.kill('SIGKILL') } catch { /* gone */ }
      this.status = { state: 'error', message: joined }
      this.again(RETRY_MS)
      return
    }
    this.joined = joined
    this.status = { state: 'waiting' }
    this.connectTimer = this.later(() => {
      this.connectTimer = null
      if (this.child !== child || this.connected) return
      this.d.log?.('info', 'SRT output: a program knocked but did not connect (a wrong passphrase?); listening again')
      this.endCaller()
      this.again(AGAIN_MS)
    }, SRT_CONNECT_MS)
    child.stderr.on('data', (b) => {
      if (this.child !== child) return
      this.tail = (this.tail + b.toString('utf8')).slice(-2000)
      if (!this.connected && /Output #0/.test(this.tail)) {
        this.connected = true
        this.connectedAt = this.now()
        this.cancel(this.connectTimer); this.connectTimer = null
        this.status = { state: 'connected', since: this.connectedAt }
        this.d.log?.('info', 'SRT output: a program connected and receives the program')
      }
    })
    const exited = (code: number | null): void => {
      if (this.child !== child) return
      this.cancel(this.connectTimer); this.connectTimer = null
      this.child = null
      const j = this.joined; this.joined = null; j?.()
      const was = this.connected
      this.connected = false
      if (!this.cfg) return
      if (/Address already in use|Permission denied/i.test(this.tail) && !was) {
        const message = `UDP port ${this.cfg.port} is in use by another program. Choose another SRT port.`
        if (this.status.state !== 'error' || this.status.message !== message) this.d.log?.('warn', `SRT output: ${message}`)
        this.status = { state: 'error', message }
        this.again(RETRY_MS * 2)
        return
      }
      if (was) this.d.log?.('info', `SRT output: the program disconnected after ${Math.round((this.now() - this.connectedAt) / 1000)} s; listening again`)
      else if (code !== 0) this.d.log?.('warn', `SRT output: the listener stopped (code ${code ?? 'none'}): ${lastLine(this.tail)}; listening again`)
      this.status = { state: 'waiting' }
      this.again(AGAIN_MS)
    }
    child.on('error', (e) => { this.tail += `\n${e.message}`; exited(null) })
    child.on('exit', exited)
  }
}

function lastLine(t: string): string {
  const lines = t.split(/[\r\n]+/).map((l) => l.trim()).filter(Boolean)
  return (lines[lines.length - 1] ?? 'no message').replace(/passphrase=[^&\s']+/g, 'passphrase=…').slice(0, 200)
}
