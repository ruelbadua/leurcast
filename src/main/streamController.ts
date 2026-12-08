import {
  FramePacer, ProgressBlocks, encoderBlock, senderBlock, buildEncoderArgs, buildSenderArgs, initialStream, isActive, parseProgress, parseSenderProgress, reduceStream, redactKey, backoffMs, congestionBitrate,
  type Platform, type StreamEvent, type StreamSettings, type StreamStatus, isSrt, isValidIngestUrl, STALL_MS, classifyFailure
} from '@shared/stream'
import { createServer, type Server, type Socket } from 'node:net'
import { PcmPump } from '@shared/appAudio'
import { LevelWatch, gainOf, mixOf, parseMeter, type StreamMix } from '@shared/streamMix'
import { TsRelay, type RelaySink } from '@shared/tsRelay'

export interface ChildLike {
  stdin: { write(chunk: Uint8Array): boolean; end(): void; once(event: 'drain', cb: () => void): unknown; on(event: 'error', cb: () => void): unknown; writableLength?: number }
  stdout?: { on(event: 'data', cb: (chunk: Buffer) => void): unknown }
  stderr: { on(event: 'data', cb: (chunk: Buffer) => void): unknown }
  on(event: 'exit', cb: (code: number | null) => void): unknown
  on(event: 'error', cb: (e: Error) => void): unknown
  kill(signal?: NodeJS.Signals): boolean
}
/** `refresh`: draw the picture again now (after a restart, so the encoder gets a frame even on a still slide). */
export interface CaptureHandle { stop(): void; refresh?(): void }

export interface StreamDeps {
  settings(): StreamSettings
  key(): string
  /** The extra destinations that are switched on, each with its key ('' when it has none). */
  extras?(): { id: string; label: string; url: string; key: string }[]
  platform: Platform
  /** Returns the ffmpeg to run, or null when none can be found. */
  findFfmpeg(configured: string): string | null
  spawn(command: string, args: string[]): ChildLike
  /** Starts drawing the live output as raw BGRA frames of the given size. */
  startCapture(width: number, height: number, fps: number, onFrame: (frame: Uint8Array) => void, onAudio?: (samples: Float32Array) => void): CaptureHandle
  /** Put CueDeck's own sound (from the page that draws the stream) into the stream, through a local port. */
  appAudio?: boolean
  emit(s: StreamStatus): void
  now?: () => number
  schedule?: (fn: () => void, ms: number) => unknown // returns a handle that cancel understands
  cancel?: (handle: unknown) => void
  log?: (level: 'info' | 'warn' | 'error', message: string) => void
  pacer?: (fps: number, write: (f: Uint8Array) => boolean) => FramePacer
  /** Looks up a host name before a sender connects; rejects when it cannot be found (the internet or DNS is down for a moment). */
  /** Resolves `host` (rejects when it cannot be found). The IPv4 address, when there is one, lets classic RTMP avoid IPv6. */
  lookup?: (host: string) => Promise<string | void>
}

/** True when the address already contains the key (rtmp://host/app/KEY), so no separate key is needed. */
export function addressHasKey(url: string): boolean {
  const m = /^rtmps?:\/\/[^/]+((?:\/[^/?]+)+)/i.exec(url)
  return !!m && m[1].split('/').filter(Boolean).length >= 2
}

const GRACE_MS = 3000
const TAIL = 4000
/** A sender with no progress for this long is restarted (a connection can hang without an error). */
const SENDER_STALL_MS = 15_000
/** A new encoder that takes pictures but gives nothing for this long is stuck from the start (round 43). */
const START_MS = 10_000
/**
 * Congestion, the OBS way: a sender more than HIGH seconds behind skips video (the sound goes on) until it is back under LOW
 * seconds and the next keyframe comes. It is never disconnected for being slow; only a backlog of HARD_CAP bytes (a connection
 * that has stopped taking anything) ends it.
 */
const HIGH_SEC = 1.5
const LOW_SEC = 0.5
const HARD_CAP = 64 * 1024 * 1024
/** Seconds between bitrate changes, and how far back the skipped frames are counted. */
const BITRATE_SETTLE_MS = 10_000
const DROP_WINDOW_MS = 10_000

/** One destination: its own ffmpeg that copies the encoded stream to the service, reconnected on its own. */
interface Sender {
  main: boolean
  label: string
  url: string
  key: string
  child: ChildLike | null
  sink: RelaySink | null
  tail: string
  up: boolean // has sent progress since it (re)connected
  timer: unknown // the reconnect wait
  watchdog: unknown
  token: number
  attempt: number // extra destinations only (the main one is counted in the status)
  warned: boolean
  last: { at: number; sizeKb: number } | null // the previous progress report, to measure what actually went out
  congested: boolean // its own queue is too long
  lagging: boolean // what it has sent trails what it was given (its connection cannot keep up)
  base: { fed: number; out: number } | null // stream time given and sent when it started reporting
  dropped: number // video frames skipped for this connection
  quiet: boolean // ended on purpose (a new bitrate): reconnect at once, without reporting a drop
  blocks?: ProgressBlocks // its -progress output being read
  movedAt?: number // when its pipe was last seen emptying (data moving)
  line?: string // the part of its last stderr line that has not ended yet (pipes cut text anywhere)
  fedAt?: number // when the relay last handed it data
  fedBytes?: number // bytes handed to it since it started
  reports?: number // progress reports read since it started
}

/**
 * Streaming the way OBS does it: one encoder runs for the whole service and never waits for the network; each destination has
 * its own small sender process. When the internet drops, only the sender ends; a new one connects as soon as it can and joins
 * the running encoder at the next keyframe (at most two seconds), so the picture, the audio clock and the bitrate carry on.
 */
export class StreamController {
  private status: StreamStatus = initialStream
  private encoder: ChildLike | null = null
  private senders: Sender[] = []
  private relay = new TsRelay()
  private capture: CaptureHandle | null = null
  private pacer: FramePacer | null = null
  private encRetry: unknown = null
  private encWatchdog: unknown = null
  private killTimer: unknown = null
  private stopping = false
  private encTail = ''
  private needDrain = false
  private cfg: StreamSettings | null = null
  private ffmpeg = ''
  private key = ''
  private extras: { label: string; url: string; key: string }[] = []
  private kbps = 0 // the bitrate in use (lowered by itself when the upload cannot keep up)
  private window: { at: number; frames: number; dropped: number; sizeKb: number }[] = [] // the main connection's recent frames and skips
  private lastDropAt = 0
  private lastChange = 0
  private encEpoch = -1 // when the first encoder of this stream started (later ones continue its timeline)
  private audioServer: Server | null = null
  private audioPort: number | null = null
  private audioSocket: Socket | null = null
  private pump = new PcmPump()
  private pumpTimer: ReturnType<typeof setInterval> | null = null
  private restarting = false
  private reconnectAfterRestart = false // a new bitrate: the connections start afresh too, so the service gets a clean start
  private enc: { frame: number; fps: number; dropped: number } = { frame: 0, fps: 0, dropped: 0 } // the encoder's own progress
  // Round 43: what has moved at each stage, so a stop says where the stream stopped, and a stage that is only waiting for the one
  // before it is not blamed (a sender with nothing to send is not "stalled").
  private framesIn = 0 // pictures the page painted
  private framesOut = 0 // pictures written to the encoder
  private encBytes = 0 // encoded bytes out of the encoder
  private encLine = ''
  private firstFrameTimer: unknown = null
  private encStartTimer: unknown = null
  private noDevice = false // the audio device held the encoder up: it is left out for the rest of this stream
  // Round 55: the level meter (what viewers hear) and a quick encoder restart when the audio device's level changes while live.
  private meter = new LevelWatch()
  private meterShownAt = 0
  private mixTimer: unknown = null

  constructor(private d: StreamDeps) {}

  get(): StreamStatus { return this.status }

  private later(fn: () => void, ms: number): unknown { return this.d.schedule ? this.d.schedule(fn, ms) : setTimeout(fn, ms) }
  private cancelTimer(t: unknown): void { if (t) { if (this.d.cancel) this.d.cancel(t); else clearTimeout(t as never) } }

  private set(e: StreamEvent): void {
    const next = reduceStream(this.status, e)
    if (next !== this.status) { this.status = next; this.d.emit(next) }
  }

  /** Starts streaming. Problems are reported in the status (and thrown as Error) so the operator sees why nothing happened. */
  start(): void {
    if (isActive(this.status)) return
    const cfg = this.d.settings()
    const key = this.d.key()
    const extras = this.d.extras?.() ?? []
    const problem = this.check(cfg, key, extras)
    if (problem) { this.set({ type: 'fail', message: problem }); throw new Error(problem) }
    const ffmpeg = this.d.findFfmpeg(cfg.ffmpegPath)
    if (!ffmpeg) {
      const m = 'ffmpeg was not found. Install it (or place ffmpeg.exe next to CueDeck) and choose its location in the streaming settings.'
      this.set({ type: 'fail', message: m }); throw new Error(m)
    }
    this.cfg = cfg
    this.ffmpeg = ffmpeg
    this.key = key
    this.extras = extras
    this.stopping = false
    this.kbps = cfg.videoKbps
    this.window = []
    this.lastDropAt = this.now()
    this.lastChange = this.now()
    this.encEpoch = -1
    this.set({ type: 'start' })
    this.senders = [{ label: 'Main', url: cfg.url, key }, ...extras].map((x, i) => ({
      main: i === 0, label: x.label, url: x.url, key: x.key, child: null, sink: null, tail: '', up: false, timer: null, watchdog: null, token: 0, attempt: 0, warned: false, last: null, congested: false, lagging: false, base: null, dropped: 0, quiet: false
    }))
    this.pacer = (this.d.pacer ?? ((fps, write) => new FramePacer(fps, write)))(cfg.fps, (f) => this.writeFrame(f))
    const wantSound = this.d.appAudio === true // levels and mutes are applied in the page, so they can change while live
    this.framesIn = 0; this.framesOut = 0; this.encBytes = 0; this.noDevice = false
    this.capture = this.d.startCapture(cfg.width, cfg.height, cfg.fps, (f) => { this.framesIn++; this.pacer?.push(f) }, wantSound ? (a) => this.pump.push(a) : undefined)
    this.watchFirstFrame(cfg.width, cfg.height)
    const go = () => {
      if (!isActive(this.status) || this.stopping) return
      this.startEncoder()
      for (const s of this.senders) this.connect(s)
    }
    if (wantSound) this.openAudio(go); else go()
  }

  private now(): number { return (this.d.now ?? Date.now)() }

  /**
   * The hidden page that draws the stream must paint at least once, or the encoder has no picture and nothing at all goes out.
   * If it has not painted shortly after the start, it is asked to paint again, and the encoder gets a black picture meanwhile, so
   * the stream starts (and the page's own picture follows as soon as it paints).
   */
  private watchFirstFrame(w: number, h: number, tries = 0): void {
    this.cancelTimer(this.firstFrameTimer)
    this.firstFrameTimer = this.later(() => {
      this.firstFrameTimer = null
      if (!isActive(this.status) || this.stopping || this.framesIn > 0) return
      if (tries === 0) {
        this.d.log?.('warn', 'The stream page has not drawn a picture yet; sending black until it does')
        const black = new Uint8Array(w * h * 4)
        for (let i = 3; i < black.length; i += 4) black[i] = 255
        this.pacer?.push(black)
      }
      this.capture?.refresh?.()
      if (tries < 10) this.watchFirstFrame(w, h, tries + 1)
    }, tries === 0 ? 1500 : 2000)
  }

  /**
   * CueDeck's own sound goes to the encoder through a local port (ffmpeg connects to it). A steady pump sends it at real-time pace,
   * silence included, so the encoder never waits for sound. If the port cannot be opened, the stream goes on without it.
   */
  private openAudio(then: () => void): void {
    const server = createServer((sock) => {
      this.audioSocket?.destroy()
      this.audioSocket = sock
      this.pump = new PcmPump()
      sock.on('error', () => { /* the encoder closed it */ })
      sock.on('close', () => { if (this.audioSocket === sock) this.audioSocket = null })
    })
    server.on('error', (e) => { this.d.log?.('warn', `CueDeck's own sound could not be added to the stream: ${e.message}`); this.audioServer = null; this.audioPort = null; then() })
    server.listen(0, '127.0.0.1', () => {
      this.audioServer = server
      this.audioPort = (server.address() as { port: number }).port
      this.pumpTimer = setInterval(() => {
        const sock = this.audioSocket
        const pcm = this.pump.pull()
        if (sock && pcm.length && !sock.destroyed && sock.writableLength < 1_000_000) sock.write(pcm)
      }, 20)
      then()
    })
  }

  private closeAudio(): void {
    if (this.pumpTimer) clearInterval(this.pumpTimer)
    this.pumpTimer = null
    this.audioSocket?.destroy(); this.audioSocket = null
    this.audioServer?.close(); this.audioServer = null; this.audioPort = null
  }

  private check(cfg: StreamSettings, key: string, extras: { label: string; url: string; key: string }[]): string | null {
    if (!isValidIngestUrl(cfg.url)) return 'Enter the streaming address (it starts with rtmp://, rtmps:// or srt://) in the streaming settings.'
    if (!key && !addressHasKey(cfg.url) && !isSrt(cfg.url)) return 'Enter the stream key in the streaming settings.'
    for (const x of extras) {
      const name = x.label || 'An extra destination'
      if (!isValidIngestUrl(x.url)) return `${name}: enter its address (rtmp://, rtmps:// or srt://host:port), or switch it off.`
      if (!x.key && !addressHasKey(x.url) && !isSrt(x.url)) return `${name}: enter its stream key, or switch it off.`
    }
    return null
  }

  private redact(text: string): string {
    return [this.key, ...this.extras.map((x) => x.key)].reduce((t, k) => redactKey(t, k), text)
  }

  // ---------- the encoder

  private startEncoder(): void {
    const cfg = { ...this.cfg!, videoKbps: this.kbps || this.cfg!.videoKbps, ...(this.noDevice ? { audioDevice: '' } : {}) }
    this.encTail = ''
    this.encBlocks = new ProgressBlocks()
    this.needDrain = false
    this.relay = new TsRelay(() => this.now())
    this.encLine = ''
    for (const s of this.senders) if (s.sink) this.relay.add(s.sink) // connected senders rejoin at the new stream's first keyframe
    let child: ChildLike
    try {
      const t = this.now()
      if (this.encEpoch < 0) this.encEpoch = t
      child = this.d.spawn(this.ffmpeg, buildEncoderArgs(cfg, this.d.platform, { appAudioPort: this.audioPort, tsOffsetSec: (t - this.encEpoch) / 1000 }))
    } catch (e) {
      this.fatal(`ffmpeg could not be started: ${this.redact(e instanceof Error ? e.message : String(e))}`)
      return
    }
    this.encoder = child
    child.stdin.on('error', () => { /* the exit handler reports the real reason */ })
    child.stdout?.on('data', (chunk) => { if (this.encoder !== child) return; this.encBytes += chunk.length; this.relay.push(chunk); this.encAlive(child) })
    child.stderr.on('data', (chunk) => this.onEncoderStderr(child, chunk.toString('utf8')))
    child.on('error', (e) => { this.encTail += `\n${e.message}`; this.onEncoderExit(child, null) })
    child.on('exit', (code) => this.onEncoderExit(child, code))
    this.pacer?.start()
    this.capture?.refresh?.()
    this.armEncoderWatchdog(child)
    this.watchEncoderStart(child)
    this.d.log?.('info', `Streaming started (${cfg.width}x${cfg.height} @ ${cfg.fps} fps, ${cfg.videoKbps} kbps, ${this.senders.length} destination${this.senders.length === 1 ? '' : 's'})`)
  }

  private writeFrame(frame: Uint8Array): boolean {
    const c = this.encoder
    if (!c || this.needDrain) return false
    if (!c.stdin.write(frame)) { this.needDrain = true; c.stdin.once('drain', () => { this.needDrain = false }) }
    this.framesOut++
    return true
  }

  private encBlocks = new ProgressBlocks()
  private onEncoderStderr(child: ChildLike, text: string): void {
    if (this.encoder !== child) { this.encTail = (this.encTail + this.redact(text)).slice(-TAIL); return }
    const { lines, rest } = splitLines(this.encLine + text)
    this.encLine = rest
    this.encTail = (this.encTail + this.redact(keepLines(lines))).slice(-TAIL) // -progress lines are not worth keeping
    for (const line of lines) {
      const db = parseMeter(line)
      if (db !== null) { this.onMeter(db); continue }
      const b = this.encBlocks.feed(line)
      const p = b ? encoderBlock(b) : parseProgress(line)
      if (p) { this.enc = { frame: p.frame, fps: p.fps, dropped: p.dropped }; this.armEncoderWatchdog(child) }
    }
  }

  /** A level reading (ten a second): shown about four times a second, and a long silence is reported while live. */
  private onMeter(db: number): void {
    const t = this.now()
    const r = this.meter.feed(db, t)
    const mix = this.cfg ? mixOf(this.cfg) : null
    // Silence is only worth a warning when the room sound is meant to go out (an audio device, not muted, still in use).
    const roomExpected = !!this.cfg?.audioDevice && !this.noDevice && !!mix && !mix.mic.muted
    if (r.warn && roomExpected && this.status.state === 'live') {
      const m = `The stream has had no sound for ${this.meter.silentSec(t)} seconds. Check that “${this.cfg!.audioDevice}” is turned up at the sound desk, and the microphone level in the stream mixer.`
      this.d.log?.('warn', 'The stream has been silent for a while')
      this.set({ type: 'warn', message: m })
    }
    if (r.back && roomExpected) this.d.log?.('info', 'Sound is reaching the stream again')
    if (t - this.meterShownAt >= 250) { this.meterShownAt = t; this.showLevel() }
  }

  private showLevel(): void {
    const level = this.meter.peak
    const silentSec = this.meter.silentSec(this.now())
    if (this.status.level === level && (this.status.silentSec ?? 0) === silentSec) return
    this.status = { ...this.status, level, silentSec }
    this.d.emit(this.status)
  }

  /**
   * The mix changed in the settings. The video and music levels are applied by the page that draws the stream (at once); the audio
   * device's level is part of the encoder's command line, so the encoder restarts on the same timeline (the connections stay up).
   * Several changes in a row (a slider being dragged) make one restart.
   */
  mixChanged(mix: StreamMix): void {
    if (!isActive(this.status) || this.stopping || !this.cfg) return
    const before = gainOf(mixOf(this.cfg).mic)
    this.cfg = { ...this.cfg, mix }
    if (gainOf(mix.mic) === before || !this.cfg.audioDevice || this.noDevice) return
    this.cancelTimer(this.mixTimer)
    this.mixTimer = this.later(() => {
      this.mixTimer = null
      if (!isActive(this.status) || this.stopping || !this.encoder || this.restarting) return
      this.d.log?.('info', `The audio device's stream level changed to ${mix.mic.muted ? 'off' : `${mix.mic.db} dB`}; restarting the encoder`)
      this.restarting = true
      try { this.encoder.kill('SIGKILL') } catch { this.restarting = false }
    }, 700)
  }

  /** Encoded data coming out proves the encoder is alive whatever its log says (re-armed at most twice a second). */
  private encAliveAt = 0
  private encAlive(child: ChildLike): void {
    const t = this.now()
    if (t - this.encAliveAt < 500) return
    this.encAliveAt = t
    this.armEncoderWatchdog(child)
  }

  /** The encoder stopped reporting progress: something is stuck in it, so it is started again. */
  private armEncoderWatchdog(child: ChildLike): void {
    this.cancelTimer(this.encWatchdog)
    const seen = this.offered()
    this.encWatchdog = this.later(() => {
      this.encWatchdog = null
      if (this.encoder !== child || this.stopping) return
      this.encoderStalled(child, this.offered() === seen, STALL_MS)
    }, STALL_MS)
  }

  /**
   * The encoder gave nothing for a while. Which stage stopped decides what is said and done: no pictures reached it (the hidden page
   * stopped drawing: it is asked to draw again), or pictures went in and nothing came out. In that case an audio device is the usual
   * cause (a device that sends no sound holds the whole encoder up), so the encoder starts again without it and the operator is told.
   */
  private encoderStalled(child: ChildLike, noPicture: boolean, ms: number): void {
    const device = this.cfg?.audioDevice ?? ''
    const dropDevice = !noPicture && !!device && !this.noDevice
    if (dropDevice) this.noDevice = true
    const m = noPicture
      ? 'The picture for the stream stopped (the hidden page that draws it sent nothing), so CueDeck restarted the encoder. Your internet connection is not the cause.'
      : dropDevice
        ? `The audio device “${device}” sent no sound, which held the stream up, so the stream goes on without it (CueDeck's own sound still goes out). Check the device in the streaming settings. Your internet connection is not the cause.`
        : 'CueDeck\'s video encoder stopped producing the stream, so CueDeck restarted it. Your internet connection is not the cause.'
    this.d.log?.('warn', `No output from the encoder for ${Math.round(ms / 1000)} s; restarting it${dropDevice ? ' without the audio device' : ''}. ${this.diag()}`)
    this.encTail += noPicture ? '\nCUEDECK_NOPICTURE' : '\nCUEDECK_ENCODER_STALLED'
    this.set({ type: 'warn', message: m })
    if (noPicture) this.capture?.refresh?.()
    try { child.kill('SIGKILL') } catch { /* already gone */ }
  }

  /** A new encoder must give its first bytes soon: one that takes pictures and gives nothing is stuck from the start. */
  private watchEncoderStart(child: ChildLike): void {
    const bytes = this.encBytes, frames = this.offered()
    this.cancelTimer(this.encStartTimer)
    this.encStartTimer = this.later(() => {
      this.encStartTimer = null
      if (this.encoder !== child || this.stopping || this.encBytes !== bytes) return
      if (this.offered() - frames < 5) return // no pictures yet: the first-picture watch handles that
      this.cancelTimer(this.encWatchdog); this.encWatchdog = null
      this.encoderStalled(child, false, START_MS)
    }, START_MS)
  }

  private onEncoderExit(child: ChildLike, code: number | null): void {
    if (this.encoder !== child) return
    if (this.encLine) { this.encTail = (this.encTail + this.redact(this.encLine)).slice(-TAIL); this.encLine = '' }
    this.cancelTimer(this.encWatchdog); this.encWatchdog = null
    this.encoder = null
    this.pacer?.pause() // keeps the last picture for the restart
    if (this.stopping) { this.maybeFinished(); return }
    if (this.restarting) {
      this.restarting = false
      this.d.log?.('info', `Restarting the encoder at ${this.kbps} kbps`)
      this.meter.reset()
      if (this.reconnectAfterRestart) {
        // Fresh connections with the new stream's settings: some services (YouTube among them) reset a connection whose picture
        // settings change in the middle. The senders end quietly and connect again at once; this is not counted as a drop.
        this.reconnectAfterRestart = false
        this.encEpoch = -1
        for (const x of this.senders) if (x.child) { x.quiet = true; const c = x.child; try { c.stdin.end() } catch { /* closed */ } try { c.kill('SIGTERM') } catch { /* gone */ } }
      }
      this.startEncoder(); return
    }
    const f = classifyFailure(this.encTail)
    this.d.log?.('warn', `Encoder exited (code ${code ?? 'none'}): ${this.encTail.trim().split(/\r?\n/).slice(-3).join(' | ')}`)
    if (f.fatal) { this.set({ type: 'exit', stderr: this.encTail, stopping: false }); this.teardown(); return }
    // An encoder that ends for no clear reason is started again after a moment; the senders stay connected and wait for it.
    this.encRetry = this.later(() => { this.encRetry = null; if (isActive(this.status) && !this.stopping) this.startEncoder() }, 1000)
  }

  // ---------- the senders

  /** Looks the destination up first: a name that cannot be found is waited for here, instead of starting ffmpeg to fail at once. */
  private connect(s: Sender): void {
    const token = ++s.token
    const host = /^[a-z]+:\/\/([^/:?#]+)/i.exec(s.url)?.[1] ?? ''
    if (!this.d.lookup || !host || /^[\d.]+$|^\[/.test(host)) { this.spawnSender(s); return }
    this.d.lookup(host).then((ipv4) => {
      if (token === s.token && !this.stopping && isActive(this.status) && !s.child) this.spawnSender(s, typeof ipv4 === 'string' ? ipv4 : undefined)
    }, (e: Error) => {
      if (token !== s.token || this.stopping || !isActive(this.status)) return
      this.d.log?.('warn', `Could not look up ${host}: ${e.message}`)
      this.senderDown(s, `CUEDECK_DNS ${host}: ${e.message}`)
    })
  }

  private spawnSender(s: Sender, ipv4?: string): void {
    s.tail = ''
    s.up = false
    s.last = null
    s.base = null; s.lagging = false; s.congested = false
    s.blocks = new ProgressBlocks(); s.movedAt = 0; s.line = ''; s.fedAt = this.now(); s.fedBytes = 0; s.reports = 0
    let child: ChildLike
    try {
      child = this.d.spawn(this.ffmpeg, buildSenderArgs(s.url, s.key, this.kbps + (this.cfg?.audioKbps ?? 128), this.cfg?.ipv4 !== false ? ipv4 : undefined))
    } catch (e) {
      this.fatal(`ffmpeg could not be started: ${this.redact(e instanceof Error ? e.message : String(e))}`)
      return
    }
    s.child = child
    const rate = ((this.kbps + (this.cfg?.audioKbps ?? 128)) * 1000) / 8 // bytes a second
    const sink: RelaySink = {
      write: (chunk) => {
        if (s.child !== child) return
        if ((child.stdin.writableLength ?? 0) > HARD_CAP) {
          this.d.log?.('warn', `${s.main ? 'The stream' : s.label}: the connection stopped taking data; reconnecting`)
          s.tail += '\nCUEDECK_BEHIND'
          try { child.kill('SIGKILL') } catch { /* gone */ }
          return
        }
        child.stdin.write(chunk)
        s.fedAt = this.now(); s.fedBytes = (s.fedBytes ?? 0) + chunk.length
        // The pipe into ffmpeg emptying means ffmpeg is taking the data and sending it on: alive, whatever its log says.
        if ((child.stdin.writableLength ?? 0) < rate) { const t = this.now(); if (t - (s.movedAt ?? 0) > 1000) { s.movedAt = t; this.armSenderWatchdog(s, child) } }
      },
      congested: () => {
        const behind = (child.stdin.writableLength ?? 0) / rate
        if (!s.congested && behind > HIGH_SEC) s.congested = true
        else if (s.congested && behind < LOW_SEC) s.congested = false
        return s.congested || s.lagging
      },
      dropped: (n) => { s.dropped += n; if (s.main) this.lastDropAt = this.now() }
    }
    s.sink = sink
    this.relay.add(sink)
    child.stdin.on('error', () => { /* the exit handler reports the real reason */ })
    child.stderr.on('data', (chunk) => this.onSenderStderr(s, child, chunk.toString('utf8')))
    child.on('error', (e) => { s.tail += `\n${e.message}`; this.onSenderExit(s, child) })
    child.on('exit', () => this.onSenderExit(s, child))
    this.armSenderWatchdog(s, child)
    this.capture?.refresh?.()
  }

  private onSenderStderr(s: Sender, child: ChildLike, text: string): void {
    if (s.child !== child) return
    const { lines, rest } = splitLines((s.line ?? '') + text)
    s.line = rest
    s.tail = (s.tail + this.redact(keepLines(lines))).slice(-TAIL)
    for (const line of lines) {
      const b = s.blocks?.feed(line) ?? null
      const sp = b ? senderBlock(b) : parseSenderProgress(line)
      if (!sp) continue
      s.reports = (s.reports ?? 0) + 1
      this.armSenderWatchdog(s, child)
      // What really went out since the last report (ffmpeg's own figure is an average since the sender started).
      const now = (this.d.now ?? Date.now)()
      const kbps = s.last && now > s.last.at ? Math.max(0, (sp.sizeKb - s.last.sizeKb) * 8 * 1000 / (now - s.last.at)) : 0
      const first = !s.last
      s.last = { at: now, sizeKb: sp.sizeKb }
      // How far behind this connection is: stream time handed to it minus stream time it has sent. Both are the stream's own
      // timestamps, so a computer that encodes a little slower than real time is never mistaken for a slow internet.
      const fed = s.sink ? this.relay.fedSeconds(s.sink) : 0
      if (!s.base) s.base = { fed, out: sp.timeSec }
      const lag = (fed - s.base.fed) - (sp.timeSec - s.base.out)
      if (lag < 0) s.base = { fed, out: sp.timeSec }
      if (!s.lagging && lag > HIGH_SEC) s.lagging = true
      else if (s.lagging && lag < LOW_SEC) s.lagging = false
      if (!s.up) {
        s.up = true
        if (s.attempt > 0 || !s.main) this.d.log?.('info', `${s.main ? 'The stream' : s.label} is connected${s.attempt ? ' again' : ''}`)
        s.attempt = 0; s.warned = false
      }
      if (s.main) {
        const p = { frame: this.enc.frame, fps: this.enc.fps, dropped: this.enc.dropped + s.dropped, bitrateKbps: first ? this.kbps : Math.round(kbps * 10) / 10, speed: sp.speed, sizeKb: sp.sizeKb }
        this.set({ type: 'progress', progress: p, now })
        this.window = [...this.window, { at: now, frames: this.enc.frame, dropped: s.dropped, sizeKb: sp.sizeKb }].filter((w) => now - w.at <= DROP_WINDOW_MS + 2500)
        this.dynamicBitrate(now)
      }
    }
  }

  private armSenderWatchdog(s: Sender, child: ChildLike): void {
    this.cancelTimer(s.watchdog)
    s.watchdog = this.later(() => {
      s.watchdog = null
      if (s.child !== child || this.stopping) return
      // Nothing was handed to this connection for a while: it is waiting for the encoder, not stuck itself. Reconnecting it would
      // change nothing (round 43: this was reported as "the connection stopped moving" and reconnected again and again).
      if (this.now() - (s.fedAt ?? 0) >= SENDER_STALL_MS - 1000) {
        this.d.log?.('warn', `${s.main ? 'The stream' : s.label}: nothing to send for ${SENDER_STALL_MS / 1000} s (waiting for the encoder). ${this.diag()}`)
        this.armSenderWatchdog(s, child)
        return
      }
      this.d.log?.('warn', `${s.main ? 'The stream' : s.label}: no data moved for ${SENDER_STALL_MS / 1000} s; reconnecting. Given ${Math.round((s.fedBytes ?? 0) / 1024)} KB, ${s.reports ?? 0} reports, ${Math.round((child.stdin.writableLength ?? 0) / 1024)} KB waiting. ${this.diag()}`)
      s.tail += '\nCUEDECK_STALLED'
      try { child.kill('SIGKILL') } catch { /* already gone */ }
    }, SENDER_STALL_MS)
  }

  private onSenderExit(s: Sender, child: ChildLike): void {
    if (s.child !== child) return
    if (s.line) { s.tail = (s.tail + this.redact(s.line)).slice(-TAIL); s.line = '' }
    s.child = null
    this.cancelTimer(s.watchdog); s.watchdog = null
    if (s.sink) { this.relay.remove(s.sink); s.sink = null }
    if (this.stopping) { this.maybeFinished(); return }
    if (s.quiet) { s.quiet = false; this.connect(s); return }
    this.senderDown(s, s.tail)
  }

  /** A sender ended (or could not look up its address): report it and connect again after a moment. */
  private senderDown(s: Sender, tail: string): void {
    if (s.main) {
      this.d.log?.('warn', `The connection dropped: ${tail.trim().split(/\r?\n/).slice(-3).join(' | ')}`)
      this.set({ type: 'exit', stderr: tail, stopping: false })
      if (this.status.state === 'reconnecting' && this.status.retryInMs !== null) {
        s.timer = this.later(() => { s.timer = null; if (this.status.state === 'reconnecting' && !this.stopping) this.connect(s) }, this.status.retryInMs)
      } else {
        this.endAll() // refused (a wrong key) or gave up: stop everything
      }
      return
    }
    // An extra destination never stops the main stream; it keeps trying on its own.
    const f = classifyFailure(tail)
    if (!s.warned) { s.warned = true; this.set({ type: 'warn', message: `${s.label || 'An extra destination'} stopped receiving the stream: ${f.message}${f.fatal ? '' : ' CueDeck keeps trying.'} The others carry on.` }) }
    if (f.fatal) return
    s.attempt++
    s.timer = this.later(() => { s.timer = null; if (isActive(this.status) && !this.stopping) this.connect(s) }, backoffMs(s.attempt))
  }

  /** Share of video frames skipped for the network over the last ten seconds (0..1). */
  private dropRatio(): number {
    const w = this.window
    if (w.length < 2) return 0
    const a = w[0], b = w[w.length - 1]
    const frames = Math.max(0, b.frames - a.frames), dropped = Math.max(0, b.dropped - a.dropped)
    return frames + dropped > 0 ? dropped / Math.max(frames, dropped) : 0
  }

  /**
   * Dynamic bitrate, as OBS does it: a connection that keeps skipping frames gets a lower bitrate (the encoder restarts on the
   * same timeline; the connections stay up and carry on at the next keyframe), and after two quiet minutes it steps back up.
   */
  private dynamicBitrate(now: number): void {
    if (this.status.state !== 'live' || this.cfg?.dynamicBitrate !== true || this.restarting || !this.encoder) return
    if (now - this.lastChange < BITRATE_SETTLE_MS || now - (this.window[0]?.at ?? now) < DROP_WINDOW_MS - 2500) return
    const ratio = this.dropRatio()
    const w = this.window, a = w[0], b = w[w.length - 1]
    const carried = b.at > a.at ? ((b.sizeKb - a.sizeKb) * 8 * 1000) / (b.at - a.at) : 0 // what really went out, kbps
    const next = congestionBitrate(this.kbps, this.cfg!.videoKbps, ratio, (now - this.lastDropAt) / 1000, carried, this.cfg!.audioKbps)
    if (next === null) return
    const down = next < this.kbps
    const m = down
      ? `The internet carried only about ${Math.round(carried)} kbps of ${this.kbps} (${Math.round(ratio * 100)}% of frames were skipped; the sound carried on), so CueDeck lowered the quality to ${next} kbps.`
      : `The internet has been steady for two minutes, so CueDeck raised the quality to ${next} kbps.`
    this.d.log?.(down ? 'warn' : 'info', m)
    this.kbps = next
    this.lastChange = now
    this.window = []
    this.set({ type: 'warn', message: m })
    this.restarting = true
    this.reconnectAfterRestart = true
    try { this.encoder.kill('SIGKILL') } catch { this.restarting = false; this.reconnectAfterRestart = false }
  }

  // ---------- stopping

  /** Stops streaming: the encoder finishes, the senders send what they have and close the connection, then everything ends. */
  stop(): void {
    if (!isActive(this.status)) { if (this.status.state === 'error') this.set({ type: 'stop' }); return }
    this.stopping = true
    this.set({ type: 'stop' })
    this.cancelTimer(this.encRetry); this.encRetry = null
    this.cancelTimer(this.encWatchdog); this.encWatchdog = null
    for (const s of this.senders) { s.token++; this.cancelTimer(s.timer); s.timer = null; this.cancelTimer(s.watchdog); s.watchdog = null }
    this.pacer?.stop()
    const children = [this.encoder, ...this.senders.map((s) => s.child)].filter((c): c is ChildLike => !!c)
    if (children.length === 0) { this.maybeFinished(); return }
    if (this.encoder) { try { this.encoder.stdin.end() } catch { /* closed */ } try { this.encoder.kill('SIGTERM') } catch { /* gone */ } }
    // The senders end once the encoder's last bytes are through; they are told to finish too, and forced after the grace period.
    for (const s of this.senders) if (s.child) { const c = s.child; try { c.stdin.end() } catch { /* closed */ } }
    this.killTimer = this.later(() => { this.killTimer = null; for (const c of children) { try { c.kill('SIGKILL') } catch { /* gone */ } } }, GRACE_MS)
  }

  private maybeFinished(): void {
    if (!this.stopping || this.encoder || this.senders.some((s) => s.child)) return
    this.cancelTimer(this.killTimer); this.killTimer = null
    this.d.log?.('info', 'Streaming stopped')
    this.set({ type: 'exit', stderr: '', stopping: true })
    this.teardown()
  }

  /** The main destination refused the stream, or reconnecting gave up: end the encoder and every sender. */
  private endAll(): void {
    this.stopping = true
    const children = [this.encoder, ...this.senders.map((s) => s.child)].filter((c): c is ChildLike => !!c)
    this.encoder = null
    for (const s of this.senders) { s.child = null; s.token++ }
    for (const c of children) { try { c.kill('SIGKILL') } catch { /* gone */ } }
    this.teardown()
  }

  private fatal(message: string): void {
    this.endAll()
    this.set({ type: 'fail', message })
  }

  /** Pictures offered to the encoder, taken or not (a stuck encoder stops taking them, but they are still there to take). */
  private offered(): number { return this.framesOut + (this.pacer?.skipped ?? 0) }

  /** One line for the log: what moved at each stage. */
  private diag(): string {
    return `Page pictures ${this.framesIn}, to encoder ${this.framesOut} (skipped ${this.pacer?.skipped ?? 0}), encoded ${Math.round(this.encBytes / 1024)} KB, keyframes ${this.relay.keyframes}.`
  }

  private teardown(): void {
    this.cancelTimer(this.mixTimer); this.mixTimer = null
    this.meter.reset()
    if (this.status.level !== undefined) { this.status = { ...this.status, level: undefined, silentSec: undefined }; this.d.emit(this.status) }
    this.cancelTimer(this.firstFrameTimer); this.firstFrameTimer = null
    this.cancelTimer(this.encStartTimer); this.encStartTimer = null
    this.closeAudio()
    this.cancelTimer(this.encWatchdog); this.encWatchdog = null
    this.cancelTimer(this.encRetry); this.encRetry = null
    this.cancelTimer(this.killTimer); this.killTimer = null
    for (const s of this.senders) { this.cancelTimer(s.timer); this.cancelTimer(s.watchdog); s.timer = null; s.watchdog = null }
    this.capture?.stop(); this.capture = null
    this.pacer?.stop(); this.pacer = null
    this.relay = new TsRelay()
    this.senders = []
    this.key = ''
    this.extras = []
    this.stopping = false
  }

  /** Something outside the encoder needs the operator's attention while live (YouTube ended the broadcast, for example). */
  notice(message: string): void { if (isActive(this.status)) this.set({ type: 'warn', message }) }

  dispose(): void { try { this.stop() } catch { /* shutting down */ } }
}

/** Whole lines from text that pipes deliver in arbitrary pieces; the unfinished end is kept for the next piece. */
export function splitLines(text: string): { lines: string[]; rest: string } {
  const parts = text.split(/\r\n|\r|\n/)
  const rest = parts.pop() ?? ''
  return { lines: parts.filter((l) => l.length > 0), rest: rest.length > 4000 ? rest.slice(-4000) : rest }
}
/** The lines worth keeping for a support request: not the -progress key=value lines. */
function keepLines(lines: string[]): string {
  const kept = lines.filter((l) => !/^[a-z_0-9]+=\S*$/.test(l.trim()))
  return kept.length ? kept.join('\n') + '\n' : ''
}
