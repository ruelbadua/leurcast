import {
  FrameClock, type Pacer, type VideoEncoder, type X264Preset, concreteEncoder, encoderProbeArgs, fasterX264, hardwareEncoders, ProgressBlocks, encoderBlock, senderBlock, buildEncoderArgs, buildSenderArgs, micDelayOf, initialStream, isActive, parseProgress, parseSenderProgress, reduceStream, redactKey, backoffMs, congestionBitrate, soundDeviceFailed,
  type Platform, type StreamEvent, type StreamSettings, type StreamStatus, isSrt, isValidIngestUrl, STALL_MS, classifyFailure, noFpsMode
} from '@shared/stream'
import { createServer, type Server, type Socket } from 'node:net'
import { PcmPump, TARGET_MS } from '@shared/appAudio'
import { micLead, type MicLead } from '@shared/liveSync'
import type { PictureReport } from '@shared/avSync'
import { RoomFollower, clockAt, VS_RATE, type RoomVideo, type VideoClock } from '@shared/videoClock'
import { VideoSoundTrack } from './videoSound'
import { LipProbe } from './lipProbe'
import { LipFix } from '@shared/lipProbe'
import { LevelWatch, gainOf, mixOf, parseMeter, type StreamMix } from '@shared/streamMix'
import { MicLevel, MicWatch, parseMicLevel, type MicSilence } from '@shared/micWatch'
import { FreshStart, TsRelay, type RelaySink } from '@shared/tsRelay'
import type { WebControlCommand } from '@shared/webControl'

export interface ChildLike {
  stdin: { write(chunk: Uint8Array): boolean; end(): void; once(event: 'drain', cb: () => void): unknown; on(event: 'error', cb: () => void): unknown; writableLength?: number }
  stdout?: { on(event: 'data', cb: (chunk: Buffer) => void): unknown }
  stderr: { on(event: 'data', cb: (chunk: Buffer) => void): unknown }
  on(event: 'exit', cb: (code: number | null) => void): unknown
  on(event: 'error', cb: (e: Error) => void): unknown
  kill(signal?: NodeJS.Signals): boolean
}
/** `refresh`: draw the picture again now (after a restart, so the encoder gets a frame even on a still slide). */
/** Round 175: what the process that draws a stream or recording uses, with its own helpers. */
export interface HelperUsage { memMB: number; /** Processor time since it started, all cores together. */ cpuSec: number }

export interface CaptureHandle {
  stop(): void
  /** Round 168: ends the picture after the pictures already waiting (a recording finishing its file). */
  end?(): void
  refresh?(): void
  /**
   * Round 96: the wall-clock moment (Date.now) whose page picture belongs at the start of the stream's sound timeline: when the
   * sound pump started, less how long the page's sound waits in it. The drawing process times every frame from it, so a frame
   * that waits for the encoder (ffmpeg 7+ reads the picture in step with the sound) no longer falls behind the sound.
   */
  timeline?(originMs: number): void
  /** Round 97: a control of the live web page (next slide, scroll…) for the stream's own copy of it. */
  web?(c: WebControlCommand): void
  /** Round 132: the clock the stream page's video picture follows (the same one the video's sound is made by), or null. */
  videoClock?(c: VideoClock | null): void
  /** Round 175: a small JPEG of the picture drawn last (for the technician desk), or null. Made only when asked for. */
  picture?(): Promise<Buffer | null>
  /** Round 198: small pictures of the cameras the page has open (JSON, see shared/cameraWall.ts), or ''. */
  cameras?(): Promise<string>
  usage?(): Promise<HelperUsage | null>
}
/**
 * Round 90: what the stream's own drawing process reports. `ready` gives the address the encoder reads the pictures from;
 * `frames` the pictures painted and the pictures offered to the encoder so far; `gone` that the process ended or could not start.
 */
export interface DirectCaptureEvents { /** Round 169: every 5 s, how late the latest picture went to ffmpeg (ms) and how many were given up. */ pace?(lateMs: number, lost: number): void; ready(input: string): void; frames(painted: number, offered: number): void; audio?(samples: Float32Array): void; gone(why: string): void; /** Round 131: what the stream page's video picture showed when (round 132: checks the picture keeps to its clock). */ picture?(r: PictureReport): void; /** Round 133: how much later than their place on the timeline the pictures went out (ms, middle of the last second). */ pictureOffset?(ms: number): void }
/** Round 90: how long the drawing process may take to be ready before LeurCast draws the stream itself, as before. */
export const DIRECT_READY_MS = 15_000

export interface StreamDeps {
  settings(): StreamSettings
  /** Round 163: a sound device chosen while live could not be opened; the stream went back to `back` (the settings should too). */
  deviceRejected?(device: string, back: string): void
  /**
   * Round 164: the sound device in use stopped during the stream (unplugged, switched off). `using` is what the stream uses now
   * (the backup device, or '' for none); `back` is true when the device came back and is used again.
   */
  deviceLost?(device: string, using: string, back: boolean): void
  /** Round 178: how much earlier the picture is placed for the camera's own delay (ms, see shared/liveSync.ts). */
  cameraDelay?(): number
  /** Round 164: the sound devices that can be chosen now (their ids), to notice a stopped device coming back. */
  listDevices?(): Promise<string[]>
  key(): string
  /** The extra destinations that are switched on, each with its key ('' when it has none). */
  extras?(): { id: string; label: string; url: string; key: string }[]
  platform: Platform
  /** Returns the ffmpeg to run, or null when none can be found. */
  findFfmpeg(configured: string): string | null
  spawn(command: string, args: string[]): ChildLike
  /** Starts drawing the live output as raw BGRA frames of the given size. */
  startCapture(width: number, height: number, fps: number, onFrame: (frame: Uint8Array) => void, onAudio?: (samples: Float32Array) => void): CaptureHandle
  /**
   * Round 90: draws the stream in a separate, lower-priority process that hands the pictures straight to the encoder, so they
   * never pass through LeurCast's main process (which also feeds the audience screens their videos). Without it, or when it fails,
   * `startCapture` is used.
   */
  startDirectCapture?(width: number, height: number, fps: number, sound: boolean, ev: DirectCaptureEvents): CaptureHandle
  /** Round 93: runs a short test encode (encoderProbeArgs) and says whether it worked; without it 'auto' means software x264. */
  probeEncoder?: (ffmpeg: string, args: string[]) => Promise<boolean>
  /** Put LeurCast's own sound (from the page that draws the stream) into the stream, through a local port. */
  appAudio?: boolean
  /** Round 177: the feed for OBS and vMix (or a recording of it) has had no sound at all for a while; a stream to a service has its own status. */
  feedSilent?(text: string): void
  /** Round 171: no sound comes from the microphone, or it is heard again (see micWatch.ts). */
  micSilent?(e: MicSilence): void
  emit(s: StreamStatus): void
  now?: () => number
  schedule?: (fn: () => void, ms: number) => unknown // returns a handle that cancel understands
  cancel?: (handle: unknown) => void
  log?: (level: 'info' | 'warn' | 'error', message: string) => void
  /**
   * Round 132: the video file of media asset `id` (its sound is decoded for the stream), or null. Without it the stream page gives
   * the video's sound, as before.
   */
  videoFile?: (id: number) => string | null
  /** Round 132: the stream mixer's level for video sound (a multiplier, 0 when muted). */
  videoGain?: () => number
  /** Round 175: the loudest sample (0..1) of the video sound just added, for the desk's meter. */
  videoPeak?: (peak: number) => void
  pacer?: (fps: number, write: (f: Uint8Array) => boolean) => Pacer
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
/** Round 137: how long the program feed's pipeline keeps running after the last reader left (OBS reconnecting, a scene switch). */
export const FEED_LINGER_MS = 20_000
/** Round 138: how often, at most, the log says how many pictures a slow feed reader missed. */
export const FEED_DROP_LOG_MS = 10_000
const TAIL = 4000
/** A sender with no progress for this long is restarted (a connection can hang without an error). */
const SENDER_STALL_MS = 15_000
/** Round 88: a start still not on air after this long says why on the screen. */
export const START_SLOW_MS = 30_000
/**
 * Round 96: how late the stream page hands its sound over. It goes through a sound processor of 2048-sample blocks, and Chromium
 * hands each block over one block after it was played (2 × 2048 / 48 kHz = 85 ms). Measured here, the picture was 72–107 ms
 * ahead of its sound without this allowance.
 */
export const PAGE_SOUND_DELAY_MS = 85
/** Round 178: the system's own clock in ms (on Windows the one DirectShow stamps sound with). */
export const tickMs = (): number => Number(process.hrtime.bigint()) / 1e6
/** Round 123: the page's sound taken by its AudioWorklet, in pieces of this many samples (see pages.ts SOUND_TAP). */
export const WORKLET_PIECE = 1024
/**
 * Round 123: how late the worklet's sound reaches the stream, beyond what waits in the pump. Measured here with a flash-and-beep
 * video through a real stream: at 0 the sound comes 16–47 ms after its picture (20 ms more put it 30–68 ms after). Sound a little
 * after the picture is what people do not notice (up to about 125 ms; sound ahead is noticed from about 45 ms, ITU-R BT.1359),
 * so nothing more is taken off: with the old processor the sound was 10–65 ms AHEAD.
 */
export const WORKLET_SOUND_DELAY_MS = 20
// Round 128: in 8 more streams measured here (a flash-and-beep video, every flash checked) the sound still always came after its
// picture: 5–80 ms, about 40 ms on average, and the user noticed a slight delay. Like PAGE_SOUND_DELAY_MS (round 96: the picture
// was ahead of its sound, and a positive allowance fixed it), 20 ms now takes each picture 20 ms earlier, so it waits for its
// sound that much more. Round 123's one run with 20 ms (sound 30–68 ms after) lies within the 30 ms that runs differ by.
/** A new encoder that takes pictures but gives nothing for this long is stuck from the start (round 43). */
const START_MS = 10_000
/**
 * Congestion, the OBS way: a sender more than HIGH seconds behind skips video (the sound goes on) until it is back under LOW
 * seconds and the next keyframe comes. It is never disconnected for being slow; only a backlog of HARD_CAP bytes (a connection
 * that has stopped taking anything) ends it.
 */
const HIGH_SEC = 1.5
const LOW_SEC = 0.5
/** Round 92: how long a backlog must last before the connection counts as too slow (a burst from the encoder does not). */
const HELD_MS = 1000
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
  sentKbps?: number // round 206: measured over at least half a second
  last: { at: number; sizeKb: number } | null // the previous progress report, to measure what actually went out
  congested: boolean // its own queue is too long
  lagging: boolean // what it has sent trails what it was given (its connection cannot keep up)
  behindSince?: number // round 92: when its backlog first went over HIGH_SEC
  lagReports?: number // round 92: progress reports in a row that were behind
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
/**
 * Round 142: what to check when a program reading the feed could not keep up. On this computer (127.0.0.1) that is the computer
 * being busy (OBS's own "Encoding overloaded"); from another computer it is that computer or the network between (Wi-Fi above all).
 * Raising OBS's Network Buffering does not help either (Round 141).
 */
export function feedDropAdvice(who: string): string {
  return /\b127\.0\.0\.1\b|::1|this computer/.test(who)
    ? 'This computer was too busy for it for a moment: check OBS for "Encoding overloaded" (use its hardware encoder) and close what is not needed.'
    : 'Check that computer (OBS "Encoding overloaded") and the network between the two: a cable instead of Wi-Fi, or a lower bitrate in the streaming settings.'
}

export class StreamController {
  private status: StreamStatus = initialStream
  private encoder: ChildLike | null = null
  private senders: Sender[] = []
  private relay = new TsRelay()
  /** Round 122: other readers of the encoded stream (the backup recording), kept across encoder restarts. */
  private taps = new Set<RelaySink>()
  private capture: CaptureHandle | null = null
  private pacer: Pacer | null = null
  /** Round 93: the encoder really used ('auto' resolved), the x264 speed step, and how many encoder reports in a row were slow. */
  private encoderNow: VideoEncoder = 'libx264'
  /** Round 154: the video encoder the running stream uses (the technician desk shows it); null when not streaming. */
  get encoderInUse(): VideoEncoder | null { return this.running ? this.encoderNow : null }
  private x264Preset: X264Preset = 'veryfast'
  private slowReports = 0
  private ovAt = 0 // round 94: start of the window the encoder's own frame rate is measured over
  private ovFrame = 0
  private lastOverload = -Infinity
  private autoFound = new Map<string, VideoEncoder>() // per ffmpeg: the test encode is done once
  private encRetry: unknown = null
  // A stream stuck on "Starting…": the encoder failing at start with an error not in classifyFailure was started again every second
  // for ever, with nothing on the screen. Now it stops after a few failed starts with ffmpeg's own words, and a start that takes
  // too long says what it is waiting for.
  private encFails = 0
  private legacyVsync = false // Round 89: this ffmpeg is older than 5.1 (no -fps_mode)
  private startTimer: unknown = null
  private encWatchdog: unknown = null
  private killTimer: unknown = null
  private stopping = false
  private encTail = ''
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
  private enc: { frame: number; fps: number; dropped: number; dup?: number; speed?: number } = { frame: 0, fps: 0, dropped: 0 } // the encoder's own progress
  // Round 43: what has moved at each stage, so a stop says where the stream stopped, and a stage that is only waiting for the one
  // before it is not blamed (a sender with nothing to send is not "stalled").
  private framesIn = 0 // pictures the page painted
  // Round 90: the pictures come from the drawing process over a local port (`videoInput`) instead of through this process.
  private videoInput: string | null = null
  private direct = false
  private directOffered = 0
  private directFailed = false // the drawing process did not work on this computer: LeurCast draws the stream itself until restarted
  private readyTimer: unknown = null
  private framesOut = 0 // pictures written to the encoder
  private encBytes = 0 // encoded bytes out of the encoder
  private encLine = ''
  private firstFrameTimer: unknown = null
  private encStartTimer: unknown = null
  private noDevice = false // the audio device held the encoder up: it is left out for the rest of this stream
  private switchFrom: string | null = null // Round 163: the device before a live switch, until the encoder runs with the new one
  // Round 164: a sound device that stopped during this stream (the operator's choice); the stream uses the backup or none until
  // it is listed again and opens. `returnFrom` is set while it is being tried again (what to go back to if it still fails).
  private lostDevice: string | null = null
  private lostStalled = false // it held the encoder up instead of failing: not tried again by itself (it would hold it up again)
  private returnFrom: string | null = null
  private returnAtStart = 0
  private lostTimer: unknown = null
  private hadOutput = false // the encoder produced something in this stream, so a device failing now is one that stopped
  // Round 55: the level meter (what viewers hear) and a quick encoder restart when the audio device's level changes while live.
  private meter = new LevelWatch()
  private micNow = new MicLevel()
  /** Round 174: the microphone's own level now (null: nothing listens to it), for the technician desk. */
  micLevel(): number | null { return this.micNow.read(this.now()) }
  private micWatch = new MicWatch() // Round 171: the microphone alone, also while only the feed or a program recording runs
  private meterShownAt = 0
  private mixTimer: unknown = null

  // Round 137: the program feed for OBS and vMix (/feed/program.ts): the encoded stream read over HTTP. `feedOn` while it is being
  // read (or for FEED_LINGER_MS after the last reader left); the pipeline then runs even without a stream to a service.
  private feedOn = false
  private feedReaders = new Map<RelaySink, () => void>() // each reader, and how to end its connection
  private feedLinger: unknown = null

  constructor(private d: StreamDeps) {}

  get(): StreamStatus { return this.status }

  /** True while the pipeline runs: for a stream to a service, or for the program feed alone. */
  private get running(): boolean { return isActive(this.status) || this.feedOn }
  /** Round 170: the same for others: whether the program is being drawn and encoded now, for a stream, the feed for OBS, or both. */
  /** Round 175: a small JPEG of what the stream shows now; null when nothing runs. */
  picture(): Promise<Buffer | null> { return this.programRunning ? this.capture?.picture?.() ?? Promise.resolve(null) : Promise.resolve(null) }
  /** Round 178: something (OBS, vMix, a recording) is reading the feed now; without, the pipeline only waits FEED_LINGER_MS for the next. */
  get feedRead(): boolean { return this.feedReaders.size > 0 }
  get programRunning(): boolean { return this.running && !this.stopping }
  /** Round 137: how many programs (OBS, vMix…) read the program feed now. */
  /**
   * Round 138: the relay keeps the packets since the last keyframe, so a reader can start at once (feedTap with now = true). On
   * while the SRT output is on.
   */
  private keepGop = false
  setKeepGop(on: boolean): void { this.keepGop = on; this.relay.keepGop = on }
  /** Readers of the HTTP feed (programs such as OBS and vMix); the recording and the SRT output are not counted. */
  get feedReaderCount(): number { return this.httpReaders.size }
  private httpReaders = new Set<RelaySink>()

  private later(fn: () => void, ms: number): unknown { return this.d.schedule ? this.d.schedule(fn, ms) : setTimeout(fn, ms) }
  private cancelTimer(t: unknown): void { if (t) { if (this.d.cancel) this.d.cancel(t); else clearTimeout(t as never) } }

  private set(e: StreamEvent): void {
    // Round 137: while the pipeline runs only for the program feed, its problems go to the log, not to the stream's status (the
    // operator is not streaming); a start or stop of the stream itself always counts.
    if (this.feedOn && !isActive(this.status) && e.type !== 'start' && e.type !== 'stop') {
      if (e.type === 'warn' || e.type === 'fail') this.d.log?.('warn', `Feed for OBS and vMix: ${e.message}`)
      return
    }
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
      const m = 'ffmpeg was not found. Install it (or place ffmpeg.exe next to LeurCast) and choose its location in the streaming settings.'
      this.set({ type: 'fail', message: m }); throw new Error(m)
    }
    if (this.feedOn) { this.joinFeed(cfg, ffmpeg, key, extras); return }
    this.boot(cfg, ffmpeg, key, extras, true)
  }

  private makeSenders(cfg: StreamSettings, key: string, extras: { label: string; url: string; key: string }[]): Sender[] {
    return [{ label: 'Main', url: cfg.url, key }, ...extras].map((x, i) => ({
      main: i === 0, label: x.label, url: x.url, key: x.key, child: null, sink: null, tail: '', up: false, timer: null, watchdog: null, token: 0, attempt: 0, warned: false, last: null, congested: false, lagging: false, base: null, dropped: 0, quiet: false
    }))
  }

  /**
   * Starts the whole pipeline: the drawing, the sound and the encoder, and (`withDestinations`) a sender per destination. Round 137:
   * without destinations it runs for the program feed alone (OBS and vMix reading /feed/program.ts) and the stream status stays idle.
   */
  private boot(cfg: StreamSettings, ffmpeg: string, key: string, extras: { label: string; url: string; key: string }[], withDestinations: boolean): void {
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
    if (withDestinations) this.set({ type: 'start' })
    this.senders = withDestinations ? this.makeSenders(cfg, key, extras) : []
    this.pacer = (this.d.pacer ?? ((fps, write) => new FrameClock(fps, write)))(cfg.fps, (f) => this.writeFrame(f))
    const wantSound = this.d.appAudio === true // levels and mutes are applied in the page, so they can change while live
    this.framesIn = 0; this.framesOut = 0; this.encBytes = 0; this.noDevice = false; this.switchFrom = null; this.diagAt = 0
    this.lostDevice = null; this.lostStalled = false; this.returnFrom = null; this.hadOutput = false; this.cancelTimer(this.lostTimer); this.lostTimer = null
    // Everything that must be ready before the encoder starts: the sound port, the drawing process, and this function itself.
    let waiting = 1 + (wantSound ? 1 : 0)
    const ready = (): void => { if (--waiting === 0) go() }
    this.x264Preset = 'veryfast'; this.slowReports = 0; this.lastOverload = -Infinity; this.ovAt = 0
    this.encoderNow = concreteEncoder(cfg.encoder)
    if (cfg.encoder === 'auto') {
      // Tested once per ffmpeg (a second start is immediate); without a way to test, software.
      const known = this.autoFound.get(ffmpeg) ?? (this.d.probeEncoder ? undefined : 'libx264')
      if (known) this.encoderNow = known
      else { waiting++; void this.pickEncoder(ffmpeg).then((e) => { this.encoderNow = e; ready() }) }
    }
    if (this.d.startDirectCapture && !this.directFailed) { waiting++; this.startDirect(cfg, wantSound, ready) }
    else this.startOwnCapture(cfg, wantSound)
    this.watchFirstFrame(cfg.width, cfg.height)
    this.encFails = 0
    if (withDestinations) this.armStartTimer()
    const go = () => {
      if (!this.running || this.stopping) return
      this.startEncoder()
      for (const s of this.senders) this.connect(s)
    }
    if (wantSound) this.openAudio(ready)
    ready()
  }

  /** Round 88: a start still not on air after START_SLOW_MS says why on the screen. */
  private armStartTimer(): void {
    this.cancelTimer(this.startTimer)
    this.startTimer = this.later(() => {
      this.startTimer = null
      if (this.status.state !== 'starting' || this.stopping) return
      const main = this.senders[0]
      const why = this.encBytes === 0
        ? (this.framesIn === 0 ? 'no picture from LeurCast yet' : `the video encoder has produced nothing yet${this.lastLine(this.encTail)}`)
        : main && !main.up ? `the stream service has not accepted the connection yet${this.lastLine(main.tail)}` : 'waiting for the first data to go out'
      this.d.log?.('warn', `Still starting after ${START_SLOW_MS / 1000} s: ${why}. ${this.diag()}`)
      this.set({ type: 'warn', message: `Still not on air after ${START_SLOW_MS / 1000} seconds: ${why}. Check the stream key and the encoder in the streaming settings, or stop and start again.` })
    }, START_SLOW_MS)
  }

  /**
   * Round 93: "Automatic": the first graphics-card encoder that encodes a short test on this computer, else software x264, as
   * OBS's "Hardware (if available)". With the graphics card encoding, the processor is free to draw the stream's pictures.
   */
  private async pickEncoder(ffmpeg: string): Promise<VideoEncoder> {
    const known = this.autoFound.get(ffmpeg)
    if (known) return known
    let found: VideoEncoder = 'libx264'
    if (this.d.probeEncoder) {
      for (const e of hardwareEncoders(this.d.platform)) {
        let ok = false
        try { ok = await this.d.probeEncoder(ffmpeg, encoderProbeArgs(e)) } catch { ok = false }
        if (ok) { found = e; break }
      }
    }
    this.autoFound.set(ffmpeg, found)
    this.d.log?.('info', `Automatic encoder: ${found === 'libx264' ? 'software x264 (no graphics-card encoder worked here)' : found}`)
    return found
  }

  /** The stream drawn in this process (before round 90, and whenever the drawing process does not work). */
  private startOwnCapture(cfg: StreamSettings, wantSound: boolean): void {
    this.direct = false
    this.videoInput = null
    this.capture = this.d.startCapture(cfg.width, cfg.height, cfg.fps, (f) => { this.framesIn++; this.pacer?.push(f) }, wantSound ? (a) => this.pageSound(a) : undefined)
  }

  /** Round 90: the stream drawn by its own process. `then` is called once, when it is ready or when LeurCast draws it itself instead. */
  private startDirect(cfg: StreamSettings, wantSound: boolean, then: () => void): void {
    let done = false
    const once = (): void => { if (!done) { done = true; this.cancelTimer(this.readyTimer); this.readyTimer = null; then() } }
    const fallBack = (why: string): void => {
      if (!this.direct || this.stopping || !this.running) return
      this.directFailed = true
      this.d.log?.('warn', `Stream drawing process: ${why}; LeurCast draws the stream itself instead`)
      const old = this.capture
      this.capture = null
      old?.stop()
      this.startOwnCapture(cfg, wantSound)
      this.pacer?.start()
      if (!done) { once(); return }
      // While streaming: the encoder read its pictures from the process that ended; a new one reads them from LeurCast.
      const enc = this.encoder
      if (enc) { this.restarting = true; try { enc.kill('SIGTERM') } catch { /* gone */ } }
    }
    this.direct = true
    this.directOffered = 0
    const handle = this.d.startDirectCapture!(cfg.width, cfg.height, cfg.fps, wantSound, {
      ready: (input) => { if (this.capture === handle && !done) { this.videoInput = input; once() } },
      frames: (painted, offered) => { if (this.capture === handle) { this.framesIn = painted; this.directOffered = offered } },
      audio: wantSound ? (a) => { if (this.capture === handle) this.pageSound(a) } : undefined,
      picture: wantSound ? (r) => { if (this.capture === handle) this.onPicture(r) } : undefined,
      pictureOffset: (ms) => { if (this.capture === handle) this.onPictureOffset(ms) },
      gone: (why) => { if (this.capture === handle) fallBack(why) }
    })
    this.capture = handle
    this.readyTimer = this.later(() => { this.readyTimer = null; if (!done) fallBack(`not ready after ${DIRECT_READY_MS / 1000} s`) }, DIRECT_READY_MS)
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
      if (!this.running || this.stopping || this.framesIn > 0) return
      if (tries === 0 && !this.direct) {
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
   * LeurCast's own sound goes to the encoder through a local port (ffmpeg connects to it). A steady pump sends it at real-time pace,
   * silence included, so the encoder never waits for sound. If the port cannot be opened, the stream goes on without it.
   */
  private openAudio(then: () => void): void {
    // Round 123: a fresh pump for every stream. The one left from the last stream still had that stream's clock, and the timer
    // below asked it for all the sound "due" since then (hours of it) before ffmpeg had even connected: the user's log shows
    // "RangeError: Array buffer allocation failed" at the start of a stream.
    this.pump = new PcmPump()
    this.relined = 0
    this.followErr = []
    this.picOffsetMs = 0; this.picOffsetSeen = []
    this.pageDelayMs = WORKLET_SOUND_DELAY_MS
    const server = createServer((sock) => {
      this.audioSocket?.destroy()
      this.audioSocket = sock
      this.pump = new PcmPump()
      this.sharedOrigin = NaN; this.sharedAt = 0
      this.soundAt = { wallMs: Date.now(), tickMs: tickMs() }; this.lead = null
      sock.on('error', () => { /* the encoder closed it */ })
      sock.on('close', () => { if (this.audioSocket === sock) this.audioSocket = null })
    })
    server.on('error', (e) => { this.d.log?.('warn', `LeurCast's own sound could not be added to the stream: ${e.message}`); this.audioServer = null; this.audioPort = null; then() })
    server.listen(0, '127.0.0.1', () => {
      this.audioServer = server
      this.audioPort = (server.address() as { port: number }).port
      this.pumpTimer = setInterval(() => {
        const sock = this.audioSocket
        // The pump's clock starts when the encoder connects (Round 123: it is not asked for anything before).
        if (!sock || sock.destroyed) return
        if (!this.beginSound()) return
        let pcm = this.pump.pull()
        if (pcm.length) pcm = this.addVideoSound(pcm)
        if (pcm.length && sock.writableLength < 2_000_000) sock.write(pcm)
        this.shareTimeline()
        this.tellClockNow()
        this.lipTick()
      }, 20)
      then()
    })
  }

  /** Round 178: when the encoder connected for LeurCast's own sound, and how long before that its microphone was already heard. */
  private soundAt = { wallMs: 0, tickMs: 0 }
  private lead: MicLead | null = null
  get micLead(): MicLead | null { return this.lead }
  /** Round 178: LeurCast's sound begins, on the timeline, when the microphone's did (liveSync.ts). False: not known yet, for 0.3 s at most. */
  private beginSound(): boolean {
    if (this.lead) return true
    const device = !!this.cfg?.audioDevice && !this.noDevice
    const waited = tickMs() - this.soundAt.tickMs
    const l = device ? micLead(this.encTail, this.soundAt) : { leadMs: 0, how: 'clock' as const }
    if (!l && waited < 300) return false
    this.lead = l ?? { leadMs: 50, how: 'block' }
    this.pump.begin(waited + this.lead.leadMs)
    if (device) this.d.log?.('info', `Stream microphone: its sound began ${this.lead.leadMs} ms before LeurCast's own (${this.lead.how === 'clock' ? 'by its timestamps' : 'taken as one piece of sound'}); both are placed by that`)
    return true
  }

  /**
   * Round 122: the encoded stream itself (MPEG-TS: H.264 picture and AAC sound), for the backup recording, as OBS records with the
   * stream's encoder. The reader joins at the next keyframe (after the table of contents) and is never held back for the network.
   * Returns how to stop reading, or null when there is no stream. Nothing is drawn or encoded a second time.
   */
  tap(write: (chunk: Uint8Array) => void): (() => void) | null {
    if (!isActive(this.status)) return null
    const sink: RelaySink = { write }
    this.taps.add(sink)
    this.relay.add(sink)
    return () => { this.taps.delete(sink); this.relay.remove(sink) }
  }

  /**
   * Round 137: a reader of the program feed (OBS's Media Source or a vMix stream input reading /feed/program.ts). It gets the
   * stream's own encoded MPEG-TS from the next keyframe on, exactly what goes to YouTube: nothing is drawn or encoded a second
   * time, and any number of programs can read it. With no stream running, the first reader starts the drawing and the encoder for
   * the feed alone, with the streaming settings (size, frame rate, bitrate, encoder, audio device); they stop FEED_LINGER_MS after
   * the last reader left. A reader too slow to keep up skips video until the next keyframe (the sound goes on), as a slow stream
   * connection does. Returns how to stop reading, or why the feed cannot start.
   */
  feedTap(reader: RelaySink, end: () => void, who = 'a program', http = true, now = false): ((() => void) & { rejoin: () => void }) | string {
    if (this.stopping) return 'The feed is restarting; try again in a few seconds.'
    if (!this.running) {
      const err = this.startFeed(who)
      if (err) return err
    }
    this.feedOn = true
    this.cancelTimer(this.feedLinger); this.feedLinger = null
    // Round 138: pictures left out for a reader that could not keep up are counted and written to the log (at most every
    // FEED_DROP_LOG_MS), so a log tells whether frame drops seen in OBS or vMix happened here or in that program.
    let skipped = 0
    let saidAt = 0
    let skipSince = 0
    const say = (leaving = false): void => {
      if (!skipped) return
      const now = (this.d.now ?? Date.now)()
      // Round 142: frames left out in the last seconds before the reader disconnected are the program stopping (OBS hid, closed
      // or restarted its source), not a slow connection (user's log: 302 frames, then "stopped reading" 50 ms later).
      if (leaving && now - skipSince <= FEED_DROP_LOG_MS + 2000) this.d.log?.('info', `Feed for OBS and vMix: ${who} stopped taking pictures before it disconnected (${skipped} video frame(s) not sent). This is normal when the program closes, restarts or hides its source.`)
      else this.d.log?.('warn', `Feed for OBS and vMix: ${who} did not take the program as fast as it came, so ${skipped} video frame(s) were left out for it (its sound went on). ${feedDropAdvice(who)}`)
      skipped = 0
      skipSince = 0
      saidAt = now
    }
    const sink: RelaySink = {
      write: (c) => { this.startingReaders.delete(sink); return reader.write(c) },
      ...(reader.congested ? { congested: () => reader.congested!() } : {}),
      dropped: (n) => {
        reader.dropped?.(n)
        if (!skipped) skipSince = (this.d.now ?? Date.now)()
        skipped += n
        if ((this.d.now ?? Date.now)() - saidAt >= FEED_DROP_LOG_MS) say()
      }
    }
    this.feedReaders.set(sink, end)
    if (http) this.httpReaders.add(sink)
    this.taps.add(sink)
    if (now) this.relay.addFromLastKeyframe(sink); else {
      const fresh = http ? this.freshStart() : undefined
      if (fresh) this.startingReaders.set(sink, fresh)
      this.relay.add(sink, fresh)
    }
    this.d.log?.('info', `Feed for OBS and vMix: ${who} started reading it (${this.feedReaders.size} reading)`)
    let gone = false
    const leave = (): void => {
      if (gone) return
      gone = true
      say(true)
      this.taps.delete(sink)
      this.startingReaders.delete(sink)
      this.relay.remove(sink)
      this.httpReaders.delete(sink)
      if (!this.feedReaders.delete(sink)) return
      this.d.log?.('info', `Feed for OBS and vMix: ${who} stopped reading it (${this.feedReaders.size} reading)`)
      if (this.feedReaders.size === 0 && this.feedOn) {
        this.cancelTimer(this.feedLinger)
        this.feedLinger = this.later(() => this.feedIdle(), FEED_LINGER_MS)
      }
    }
    // Round 138: the reader starts again cleanly (the tables, then the next keyframe), e.g. when an SRT caller has just connected.
    return Object.assign(leave, { rejoin: () => { if (!gone && this.taps.has(sink)) { this.relay.remove(sink); this.relay.add(sink) } } })
  }

  /** Round 137: starts the pipeline for the program feed alone (no stream to a service). Returns why it cannot, or null. */
  private startFeed(who: string): string | null {
    const cfg = this.d.settings()
    const ffmpeg = this.d.findFfmpeg(cfg.ffmpegPath)
    if (!ffmpeg) return 'ffmpeg was not found. Choose its location in LeurCast\'s streaming settings.'
    this.feedOn = true
    this.d.log?.('info', `Feed for OBS and vMix: starting (${who} asked for it)`)
    this.boot(cfg, ffmpeg, '', [], false)
    return null
  }

  private encOffsetSec = 0
  /** Round 173: OBS or vMix readers that have had no picture yet (usually they are there before the encoder is: they start the feed). */
  private startingReaders = new Map<RelaySink, (ptsSec: number) => boolean>()
  /** Round 173: OBS and vMix begin at a picture that is on time (see FreshStart). Without a timeline to compare with, at the first keyframe. */
  private freshStart(): (ptsSec: number) => boolean {
    const f = new FreshStart()
    return (pts) => Number.isNaN(this.sharedOrigin) || f.ok((this.now() - this.sharedOrigin) / 1000 - (pts - this.encOffsetSec))
  }

  /** Round 137: nothing has read the feed for FEED_LINGER_MS: the pipeline stops, unless a stream to a service still uses it. */
  private feedIdle(): void {
    this.feedLinger = null
    if (this.feedReaders.size > 0 || !this.feedOn) return
    this.feedOn = false
    if (isActive(this.status)) return
    this.d.log?.('info', `Feed for OBS and vMix stopped (nothing has read it for ${FEED_LINGER_MS / 1000} s)`)
    this.stopping = true
    this.cancelTimer(this.encRetry); this.encRetry = null
    this.cancelTimer(this.encWatchdog); this.encWatchdog = null
    this.pacer?.stop()
    const enc = this.encoder
    if (!enc) { this.maybeFinished(); return }
    try { enc.stdin.end() } catch { /* closed */ }
    try { enc.kill('SIGTERM') } catch { /* gone */ }
    this.killTimer = this.later(() => { this.killTimer = null; try { enc.kill('SIGKILL') } catch { /* gone */ } }, GRACE_MS)
  }

  /**
   * Round 137: the stream starts while the program feed runs. The destinations join the running encoder (OBS and vMix keep
   * reading without a break). A new bitrate or audio device restarts only the encoder, on the same timeline (the readers carry on
   * at its first keyframe); a new picture size, frame rate, encoder or ffmpeg starts everything again with them, and the feed's
   * readers connect again.
   */
  private joinFeed(cfg: StreamSettings, ffmpeg: string, key: string, extras: { label: string; url: string; key: string }[]): void {
    const cur = this.cfg
    if (!cur || this.stopping || cur.width !== cfg.width || cur.height !== cfg.height || cur.fps !== cfg.fps || cur.encoder !== cfg.encoder || ffmpeg !== this.ffmpeg) {
      this.d.log?.('info', 'Feed for OBS and vMix: the streaming settings changed since it started, so it starts again with the stream')
      this.endAll()
      this.boot(cfg, ffmpeg, key, extras, true)
      return
    }
    const restart = encodingOf(cur) !== encodingOf(cfg)
    this.cfg = cfg
    this.key = key
    this.extras = extras
    this.kbps = cfg.videoKbps
    this.window = []
    this.lastDropAt = this.now()
    this.lastChange = this.now()
    this.encFails = 0
    this.set({ type: 'start' })
    this.senders = this.makeSenders(cfg, key, extras)
    this.armStartTimer()
    if (restart && this.encoder && !this.restarting) {
      this.d.log?.('info', 'Streaming: the encoding settings differ from the feed\'s, so the encoder restarts with them (the feed carries on)')
      this.restarting = true
      try { this.encoder.kill('SIGKILL') } catch { this.restarting = false }
    }
    this.d.log?.('info', `Streaming started on the running feed for OBS and vMix (${this.senders.length} destination${this.senders.length === 1 ? '' : 's'})`)
    for (const s of this.senders) this.connect(s)
  }

  /** Round 137: the stream to the services ends but the encoder goes on for the program feed: only the senders finish. */
  private retireSenders(): void {
    const old = this.senders
    this.senders = []
    for (const s of old) {
      s.token++
      this.cancelTimer(s.timer); s.timer = null
      this.cancelTimer(s.watchdog); s.watchdog = null
      if (s.sink) { this.relay.remove(s.sink); s.sink = null }
      const c = s.child
      s.child = null // its exit is no longer reported
      if (!c) continue
      try { c.stdin.end() } catch { /* closed */ } // it sends what it has and closes the connection
      this.later(() => { try { c.kill('SIGKILL') } catch { /* gone */ } }, GRACE_MS)
    }
    this.cancelTimer(this.startTimer); this.startTimer = null
    this.window = []
  }

  /** Round 97: a control of the live web page, for the stream's own copy of it (while streaming). */
  webControl(c: WebControlCommand): void { if (this.running) this.capture?.web?.(c) }

  /**
   * Round 123: the page's sound, and how late it comes. The page takes its sound with an AudioWorklet (1024-sample pieces, on the
   * audio thread, about WORKLET_SOUND_DELAY_MS late); only where that cannot start does the old ScriptProcessor (2048-sample
   * pieces, PAGE_SOUND_DELAY_MS late) take over. The size of the pieces says which one it is.
   */
  private pageDelayMs = WORKLET_SOUND_DELAY_MS
  private pageSound(a: Float32Array): void {
    this.pageDelayMs = a.length === WORKLET_PIECE * 2 ? WORKLET_SOUND_DELAY_MS : PAGE_SOUND_DELAY_MS
    this.pump.push(a)
  }

  // ---------- Round 132: the video's sound, made here by the stream's own video clock (see shared/videoClock.ts)
  private follower = new RoomFollower()
  private vclock: VideoClock | null = null
  private prevClock: VideoClock | null = null // the clock before the last change, for sound still due from before it
  private track: VideoSoundTrack | null = null
  private trackFailedLogged = ''
  private clockToldAt = 0
  private followErr: number[] = []
  private followLoggedAt = 0

  /** True when LeurCast makes the video's sound itself (the stream page then leaves it out; see network.ts internalOutputUrl). */
  get makesVideoSound(): boolean { return !!this.d.videoFile && !!this.d.appAudio }
  /** Only the stream's own drawing process leaves the video's sound out of its page; drawn here (the fallback), the page gives it. */
  private get videoSoundHere(): boolean { return this.makesVideoSound && this.direct && !this.directFailed }

  /**
   * The room's video (several times a second, from the audience screen's reports), and its length in seconds (0 unknown).
   * Starts, stops or moves the stream's video clock.
   */
  roomVideo(m: RoomVideo | null, durSec: number): void {
    if (!this.makesVideoSound) return
    const had = this.follower.clock
    const c = this.follower.update(m, durSec, this.now())
    if (c) this.setClock(c)
    else if (had && !this.follower.clock) this.setClock(null)
  }

  private setClock(c: VideoClock | null): void {
    this.prevClock = this.vclock
    this.vclock = c
    if (!c || c.id !== this.track?.id) {
      this.track?.stop(); this.track = null
      if (c) this.openTrack(c.id)
    }
    this.followErr = []
    this.capture?.videoClock?.(c); this.clockToldAt = this.now()
  }

  private openTrack(id: number): void {
    const file = this.d.videoFile?.(id)
    if (file && this.ffmpeg && this.running) this.track = new VideoSoundTrack(this.ffmpeg, file, id)
  }

  /**
   * Round 135: lip sync measured on the stream itself (shared/lipProbe.ts). While a video with sound plays, about 8 s of what the
   * encoder sends are kept every 20 s (every 60 s once two checks in a row found it in step), decoded, and matched with the video
   * file: the picture's moment against the sound's, on the stream's own timeline. Two measurements in a row that agree move the
   * video's sound by what they found (LipFix), and that stays for the next streams while LeurCast runs.
   */
  private lip = (() => { const f = new LipFix(); const t = Number(process.env.LEURCAST_TEST_LIP_MS); if (Number.isFinite(t) && t) f.ms = t; return f })() // the test hook starts it off by that much
  private probe: LipProbe | null = null
  private probeAt = 0
  private probeStart = 0
  private probeClock: VideoClock | null = null
  private lipSteady = 0
  /** Round 178: the last check, for the Lip sync panel. */
  lipLast: { ms: number; at: number } | null = null
  private lipFailLoggedAt = 0
  /** Round 139: checks in a row that could not measure. */
  private lipFails = 0
  private lipTick(): void {
    const t = this.now(), c = this.vclock
    const can = this.videoSoundHere && !!c && c.on && !!this.track && !!this.ffmpeg && this.running && !!this.d.videoFile
    if (!can || !c) { if (this.probe?.collecting) this.probe.cancel(); return }
    const p = this.probe ?? (this.probe = new LipProbe(this.ffmpeg!))
    if (p.busy) return
    if (p.collecting) {
      if (c !== this.probeClock) { p.cancel(); return }
      if (t - this.probeStart < 8000) return
      const from = Math.max(0, clockAt(c, this.probeStart - 6000))
      const to = c.dur > 0 ? Math.min(c.dur, clockAt(c, t) + 1.5) : clockAt(c, t) + 1.5
      const file = this.d.videoFile!(c.id)
      if (!file || to - from < 6 || to - from > 30) { p.cancel(); return } // a loop that wrapped meanwhile: try again later
      this.probeAt = t
      // Round 139: for the OBS/vMix feed alone, the check's decoders run at the lowest priority (see lowPriority).
      void p.measure(file, from, to, this.feedOn && !isActive(this.status)).then((r) => this.onLip(r, c))
      return
    }
    // Round 139: for the OBS/vMix feed alone, after two checks in a row that could not measure (the user's log: the sound "too quiet,
    // or too much other sound mixed in"), the next waits 60 s, as after two in step, instead of 12 s.
    const feedOnly = this.feedOn && !isActive(this.status)
    if (t - c.w < 8000 || t - this.probeAt < (this.lipSteady >= 2 || (feedOnly && this.lipFails >= 2) ? 60_000 : 12_000)) return
    this.probeClock = c; this.probeStart = t; p.start()
  }
  private onLip(r: { lead: number; pictures: number; soundScore: number } | { fail: string }, c: VideoClock): void {
    if ('fail' in r) {
      this.lipFails++
      const t = this.now()
      if (t - this.lipFailLoggedAt > 120_000) { this.lipFailLoggedAt = t; this.d.log?.('info', `Stream lip sync check: ${r.fail}`) }
      return
    }
    this.lipFails = 0
    if (this.vclock !== c) return
    const ms = Math.round(r.lead * 1000)
    this.lipLast = { ms, at: Date.now() }
    this.lipSteady = Math.abs(ms) < 40 ? this.lipSteady + 1 : 0
    const ch = Math.round(this.lip.add(r.lead))
    this.d.log?.('info', `Stream lip sync measured on the stream itself: the picture was ${Math.abs(ms)} ms ${ms >= 0 ? 'ahead of' : 'behind'} its sound (${r.pictures} pictures matched with the video file, sound match ${r.soundScore.toFixed(2)})${ch ? `; the video's sound was moved ${ch > 0 ? 'earlier' : 'later'} by ${Math.abs(ch)} ms to match (now ${Math.round(this.lip.ms)} ms)` : this.lip.ms ? ` (the video's sound is moved by ${Math.round(this.lip.ms)} ms)` : ''}`)
  }

  /** The clock is told again every 2 s, so a stream page that (re)loaded meanwhile has it too. */
  private tellClockNow(): void {
    const t = this.now()
    if (t - this.clockToldAt < 2000 || !this.makesVideoSound) return
    this.clockToldAt = t
    this.capture?.videoClock?.(this.vclock)
  }

  /**
   * Adds the video's sound to a piece of the stream's sound. Stream sample f goes out with the picture the page drew at
   * sharedOrigin + f / 48 kHz (shareTimeline), so it carries the video's moment at that same wall-clock time, by the clock the
   * page's picture follows.
   */
  private trackTriedAt = 0
  private addVideoSound(pcm: Buffer): Buffer {
    if (!this.track && this.vclock && this.now() - this.trackTriedAt > 1000) { this.trackTriedAt = this.now(); this.openTrack(this.vclock.id) }
    const tr = this.track
    const origin = this.sharedOrigin
    if (!tr || Number.isNaN(origin) || !this.videoSoundHere) return pcm
    const n = pcm.length / 8
    const f0 = this.pump.sentFrames - n
    const cur = this.vclock, prev = this.prevClock
    const posAt = (i: number): number | null => {
      const w = origin - this.pump.skippedMs + this.picOffsetMs + this.lip.ms + ((f0 + i) * 1000) / VS_RATE // sentFrames counts a skipped gap; the origin has it too (round 149)
      const c = cur && w >= cur.w ? cur : prev && prev.id === cur?.id && w < (cur?.w ?? 0) ? prev : cur
      if (!c || c.id !== tr.id || !c.on) return null
      return clockAt(c, w)
    }
    const first = posAt(0)
    if (first !== null) tr.prepare(first)
    const out = new Float32Array(n * 2)
    for (let i = 0; i < out.length; i++) out[i] = pcm.readFloatLE(i * 4)
    const g = this.d.videoGain ? this.d.videoGain() : 1
    tr.reader.read(out, n, posAt, g)
    if (this.d.videoPeak) {
      let peak = 0
      for (let i = 0; i < out.length; i++) { const a = Math.abs(out[i] - pcm.readFloatLE(i * 4)); if (a > peak) peak = a }
      this.d.videoPeak(peak)
    }
    const res = Buffer.alloc(pcm.length)
    for (let i = 0; i < out.length; i++) { const v = out[i]; res.writeFloatLE(v > 1 ? 1 : v < -1 ? -1 : v, i * 4) }
    if (tr.failed && this.trackFailedLogged !== tr.file) {
      this.trackFailedLogged = tr.file
      this.d.log?.('warn', `Stream: the video's sound could not be read from its file (${tr.failed})`)
    }
    return res
  }

  /**
   * Round 133: the pictures go out this much later (ms) than their place on the stream's timeline, so the video's sound is put that
   * much later too (smoothed; the sound reader evens out small changes). Measured on the user's PC: 440 ms, the whole song.
   */
  private picOffsetMs = 0
  private picOffsetSeen: number[] = []
  private onPictureOffset(ms: number): void {
    if (!Number.isFinite(ms)) return
    const m = Math.max(-500, Math.min(3000, ms))
    this.picOffsetSeen.push(m)
    if (this.picOffsetSeen.length > 60) this.picOffsetSeen.shift()
    this.picOffsetMs = this.picOffsetMs === 0 && this.picOffsetSeen.length === 1 ? m : this.picOffsetMs + (m - this.picOffsetMs) * 0.3
  }

  /** What the stream page's picture showed when: how far it is from its clock, logged every 30 s while a video plays. */
  private aheadSeen: number[] = []
  private onPicture(r: PictureReport): void {
    const c = this.vclock
    if (!c || c.id !== r.id || !c.on || r.w < c.w + 1500) return
    let d = clockAt(c, r.w) - r.p
    if (c.loop && c.dur > 0) { if (d > c.dur / 2) d -= c.dur; else if (d < -c.dur / 2) d += c.dur }
    if (Math.abs(d) > 30) return
    this.followErr.push(d)
    if (r.e !== undefined) this.aheadSeen.push(r.e)
    const t = this.now()
    if (this.followErr.length >= 8 && t - this.followLoggedAt > 30_000) {
      this.followLoggedAt = t
      const s = [...this.followErr].sort((a, b) => a - b), mid = s[s.length >> 1]
      const tr = this.track
      this.d.log?.('info', `Stream lip sync: the video's sound is made by LeurCast from the file on the stream's clock; the stream page's picture kept within ${Math.round(Math.abs(mid) * 1000)} ms of it (${mid >= 0 ? 'behind' : 'ahead'}, middle of ${s.length} checks); the pictures went out ${Math.round(this.picOffsetMs)} ms after their place on the timeline and the sound follows them${tr ? `; sound decoder started ${tr.starts}×, waited for it ${Math.round((tr.reader.starved / VS_RATE) * 1000)} ms` : ''}`)
      const ah = [...this.aheadSeen].sort((a, b) => a - b)
      if (ah.length) this.d.log?.('info', `Stream page timing: the browser expected each video picture on screen ${ah[ah.length >> 1]} ms after it was drawn (middle of ${ah.length}, ${ah[0]}–${ah[ah.length - 1]} ms)`)
      this.followErr = []; this.aheadSeen = []
    }
  }

  /** Round 126: times the picture was lined up with the sound again after the first time (for the log). */
  private relined = 0
  private sharedOrigin = NaN
  private sharedAt = 0
  /**
   * Round 96 (user: "the audio of the video plays ahead of the video"): the encoder stamps frame n with n / fps, however long it
   * waited in the connection, and since round 95 up to 0.8 s of frames wait for ffmpeg 7+. The drawing process is told when the
   * sound's timeline began, so frame n shows the picture of that moment plus n / fps. The page's sound waits in the pump for
   * about TARGET_MS, and before that in the page's sound processor (PAGE_SOUND_DELAY_MS), so the picture is taken that much
   * earlier too. Sent at once, then when it moves by more than 15 ms.
   */
  private shareTimeline(): void {
    const start = this.pump.startedAt
    const cap = this.capture
    // Drawn by its own process: that process is told. Drawn here (the fallback): this process's clock, in its own time base.
    const tell = cap?.timeline ? (o: number) => cap.timeline!(o)
      : !this.direct && this.pacer?.align ? (o: number) => this.pacer?.align?.(performance.now() - (Date.now() - o)) : null
    if (start < 0 || !tell) return
    const t = this.now()
    // Round 178: the picture's place no longer follows the sound waiting here (0-300 ms, always moving): the microphone does not go
    // through it, so picture and microphone moved against each other. The buffer is kept at TARGET_MS; that is what is counted. The
    // camera's own delay (measured, see CameraDelay) is made up for here: + shows the picture earlier.
    const origin = Math.round(start + this.pump.skippedMs - TARGET_MS - this.pageDelayMs + (this.d.cameraDelay?.() ?? 0)) // round 149: + a skipped gap
    if (Number.isNaN(this.sharedOrigin) || (Math.abs(origin - this.sharedOrigin) > 15 && t - this.sharedAt >= 1000)) {
      if (Number.isNaN(this.sharedOrigin)) this.d.log?.('info', `Stream picture lined up with its sound (sound waits ${TARGET_MS} ms here, ${this.pageDelayMs} ms in the page)`)
      if (!Number.isNaN(this.sharedOrigin)) this.relined++
      this.sharedOrigin = origin; this.sharedAt = t
      tell(origin)
    }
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

  private encStarts = 0 // Round 163: encoders started in this stream (a switch is proven only by one started after it)
  private switchAtStart = 0
  private startEncoder(): void {
    this.encStarts++
    const cfg = { ...this.cfg!, videoKbps: this.kbps || this.cfg!.videoKbps, ...(this.noDevice ? { audioDevice: '' } : {}) }
    this.encTail = ''
    if (!cfg.audioDevice) this.micEnd()
    this.encBlocks = new ProgressBlocks()
    
    this.relay = new TsRelay(() => this.now())
    this.relay.keepGop = this.keepGop
    this.encLine = ''
    for (const s of this.senders) if (s.sink) this.relay.add(s.sink) // connected senders rejoin at the new stream's first keyframe
    for (const t of this.taps) this.relay.add(t, this.startingReaders.get(t)) // Round 122: so does the backup recording
    let child: ChildLike
    try {
      const t = this.now()
      if (this.encEpoch < 0) this.encEpoch = t
      this.encOffsetSec = (t - this.encEpoch) / 1000
      child = this.d.spawn(this.ffmpeg, buildEncoderArgs(cfg, this.d.platform, { appAudioPort: this.audioPort, tsOffsetSec: (t - this.encEpoch) / 1000, legacyVsync: this.legacyVsync, videoInput: this.direct ? this.videoInput ?? undefined : undefined, encoder: this.encoderNow, x264Preset: this.x264Preset }))
    } catch (e) {
      this.fatal(`ffmpeg could not be started: ${this.redact(e instanceof Error ? e.message : String(e))}`)
      return
    }
    this.encoder = child
    child.stdin.on('error', () => { /* the exit handler reports the real reason */ })
    child.stdout?.on('data', (chunk) => { if (this.encoder !== child) return; this.encBytes += chunk.length; this.relay.push(chunk); this.probe?.push(chunk); this.encAlive(child) })
    child.stderr.on('data', (chunk) => this.onEncoderStderr(child, chunk.toString('utf8')))
    child.on('error', (e) => { this.encTail += `\n${e.message}`; this.onEncoderExit(child, null) })
    child.on('exit', (code) => this.onEncoderExit(child, code))
    this.pacer?.start()
    this.capture?.refresh?.()
    this.armEncoderWatchdog(child)
    this.watchEncoderStart(child)
    this.d.log?.('info', `${this.senders.length === 0 && this.feedOn ? 'Feed for OBS and vMix started' : 'Streaming started'} (${cfg.width}x${cfg.height} @ ${cfg.fps} fps, ${cfg.videoKbps} kbps, ${this.senders.length} destination${this.senders.length === 1 ? '' : 's'}; sound: ${cfg.audioDevice ? 'an audio device mixed with LeurCast\'s sound' : 'LeurCast\'s sound only'})`)
  }

  private writeFrame(frame: Uint8Array): boolean {
    const c = this.encoder
    if (!c || this.direct) return false
    // Round 92: up to three frames may wait in the pipe (the video clock sends the frames a late tick owes in one go).
    if ((c.stdin.writableLength ?? 0) >= frame.length * 3) return false
    c.stdin.write(frame)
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
      const mic = parseMicLevel(line)
      if (mic !== null) { this.onMicLevel(mic); continue }
      const b = this.encBlocks.feed(line)
      const p = b ? encoderBlock(b) : parseProgress(line)
      if (p) { this.enc = { frame: p.frame, fps: p.fps, dropped: p.dropped, dup: p.dup ?? 0, speed: p.speed }; this.armEncoderWatchdog(child); this.periodicDiag(); this.overload(p.frame) }
    }
  }

  /** A level reading (ten a second): shown about four times a second, and a long silence is reported while live. */
  private onMeter(db: number): void {
    const t = this.now()
    const r = this.meter.feed(db, t)
    const mix = this.cfg ? mixOf(this.cfg) : null
    // Silence is only worth a warning when the room sound is meant to go out (an audio device, not muted, still in use).
    const roomExpected = !!this.cfg?.audioDevice && !this.noDevice && !!mix && !mix.mic.muted
    // Round 177: also while only OBS, vMix or a recording takes the program. Before, the log said only that sound was back.
    const feedOnly = this.status.state === 'idle' && this.programRunning
    if (r.warn && roomExpected && (this.status.state === 'live' || feedOnly)) {
      const m = `The ${feedOnly ? 'feed for OBS, vMix and the recording' : 'stream'} has had no sound for ${this.meter.silentSec(t)} seconds. Check that “${this.cfg!.audioDevice}” is turned up at the sound desk, and the microphone level in the stream mixer.`
      this.d.log?.('warn', `The ${feedOnly ? 'feed' : 'stream'} has been silent for a while`)
      if (feedOnly) this.d.feedSilent?.(m)
      else this.set({ type: 'warn', message: m })
    }
    if (r.back && roomExpected) this.d.log?.('info', 'Sound is reaching the stream again')
    if (t - this.meterShownAt >= 250) { this.meterShownAt = t; this.showLevel() }
  }

  /** Round 171: a reading of the microphone itself. Muted in the mixer on purpose is no reason for a warning. */
  private onMicLevel(db: number): void {
    const device = this.cfg?.audioDevice
    if (device && !this.noDevice) this.micNow.feed(db, this.now())
    if (!device || this.noDevice || mixOf(this.cfg!).mic.muted) { this.micEnd(); return }
    for (const e of this.micWatch.feed(device, db, this.now())) this.tellMic(e)
  }
  private micEnd(): void { const e = this.micWatch.end(); if (e) this.tellMic(e) }
  private tellMic(e: MicSilence): void {
    if (e.silent) this.d.log?.('warn', `No sound has come from the microphone "${e.device}" for ${e.sec} seconds (muted?)`)
    else if (e.heard) this.d.log?.('info', `The microphone "${e.device}" is heard again`)
    this.d.micSilent?.(e)
  }

  private showLevel(): void {
    if (!isActive(this.status)) return // round 137: the feed alone shows no stream level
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
  mixChanged(mix: StreamMix, micDelayMs = 0): void {
    if (!this.running || this.stopping || !this.cfg) return
    const before = gainOf(mixOf(this.cfg).mic)
    const delayBefore = micDelayOf(this.cfg)
    this.cfg = { ...this.cfg, mix, micDelayMs }
    const delayNow = micDelayOf(this.cfg)
    if ((gainOf(mix.mic) === before && delayNow === delayBefore) || !this.cfg.audioDevice || this.noDevice) return
    this.cancelTimer(this.mixTimer)
    this.mixTimer = this.later(() => {
      this.mixTimer = null
      if (!this.running || this.stopping || !this.encoder || this.restarting) return
      this.d.log?.('info', delayNow !== delayBefore
        ? `The audio device's delay changed to ${delayNow} ms; restarting the encoder`
        : `The audio device's stream level changed to ${mix.mic.muted ? 'off' : `${mix.mic.db} dB`}; restarting the encoder`)
      this.restarting = true
      try { this.encoder.kill('SIGKILL') } catch { this.restarting = false }
    }, 700)
  }

  /**
   * Round 163: another sound device (microphone, sound desk) was chosen while the stream or a program recording runs. Only the
   * encoder opens the device, so it is started again with the new one, as for a change of the microphone's level (Round 55): the
   * sound pauses for about a second, the picture carries on from the last frame, the services and OBS/vMix stay connected and a
   * recording of the program keeps writing the same file. A device that cannot be opened puts the previous one back (see
   * onEncoderExit) instead of ending the stream. Several changes in a row make one restart.
   */
  deviceChanged(device: string): void {
    // Round 164: while a stopped device waits to come back, the settings still name it (it is the operator's choice); any other
    // change to the streaming settings (a level, say) must not try it again: the watch below does that.
    if (this.lostDevice !== null && device === this.lostDevice) return
    if (!this.running || this.stopping || !this.cfg || device === this.cfg.audioDevice) return
    if (this.lostDevice !== null) { this.lostDevice = null; this.lostStalled = false; this.returnFrom = null; this.cancelTimer(this.lostTimer); this.lostTimer = null } // the operator chose another
    const from = this.cfg.audioDevice
    this.cfg = { ...this.cfg, audioDevice: device }
    if (this.switchFrom === null) this.switchFrom = this.noDevice ? '' : from
    this.switchAtStart = this.encStarts
    this.noDevice = false
    this.cancelTimer(this.mixTimer)
    this.mixTimer = this.later(() => {
      this.mixTimer = null
      if (!this.running || this.stopping || !this.encoder || this.restarting) return
      this.d.log?.('info', `The stream's sound device changed from ${from ? `"${from}"` : 'none'} to ${device ? `"${device}"` : 'none (silence)'}; restarting the encoder's sound`)
      this.restarting = true
      try { this.encoder.kill('SIGKILL') } catch { this.restarting = false }
    }, 400)
  }

  /** Encoded data coming out proves the encoder is alive whatever its log says (re-armed at most twice a second). */
  /** The backup device for `dev`, or '' (none) when there is none or it is the one that failed. */
  private backupFor(dev: string): string {
    const b = this.d.settings().backupAudioDevice ?? ''
    return b && b !== dev && b !== this.lostDevice ? b : ''
  }

  /** Round 164: the device in use stopped. The stream goes on with the backup (or none) and watches for it to come back. */
  private soundDeviceStopped(dev: string, stalled = false): void {
    const using = this.backupFor(dev)
    const first = this.lostDevice === null
    if (first) { this.lostDevice = dev; this.lostStalled = stalled }
    const lost = this.lostDevice!
    this.cfg = { ...this.cfg!, audioDevice: using }
    this.noDevice = false
    const autoBack = !this.lostStalled && !!this.d.listDevices
    this.d.log?.('warn', `The sound device "${dev}" stopped during the stream${this.lastLine(this.encTail)}; going on with ${using ? `the backup "${using}"` : 'no device'}`)
    this.set({
      type: 'warn',
      message: `The microphone “${dev}” stopped (unplugged or switched off?), so the stream goes on with ${using ? `the backup microphone “${using}”` : 'no microphone (LeurCast’s own sound still goes out)'}. The stream did not stop.` +
        (autoBack ? ` LeurCast uses “${lost}” again by itself when it is plugged back in.` : ` Choose “${lost}” again when it works.`)
    })
    this.d.deviceLost?.(lost, using, false)
    this.encTail = ''
    if (autoBack) this.watchLost(5000)
    this.startEncoder()
  }

  /** Round 164: looks every few seconds whether the stopped device is listed again, and then tries it. */
  private watchLost(ms: number): void {
    this.cancelTimer(this.lostTimer)
    if (this.lostDevice === null || this.lostStalled || !this.d.listDevices) { this.lostTimer = null; return }
    this.lostTimer = this.later(() => {
      this.lostTimer = null
      const dev = this.lostDevice
      if (dev === null || !this.running || this.stopping || !this.cfg) return
      void this.d.listDevices!().then((ids) => {
        if (this.lostDevice !== dev || !this.running || this.stopping || !this.cfg || this.returnFrom !== null) return
        if (!ids.includes(dev)) { this.watchLost(5000); return }
        if (!this.encoder || this.restarting) { this.watchLost(2000); return }
        this.d.log?.('info', `The sound device "${dev}" is listed again; trying it`)
        this.returnFrom = this.cfg.audioDevice
        this.returnAtStart = this.encStarts
        this.cfg = { ...this.cfg, audioDevice: dev }
        this.restarting = true
        try { this.encoder.kill('SIGKILL') } catch { this.restarting = false }
      }, () => this.watchLost(5000))
    }, ms)
  }

  private encAliveAt = 0
  private encAlive(child: ChildLike): void {
    const t = this.now()
    if (t - this.encAliveAt < 500) return
    this.encAliveAt = t
    this.hadOutput = true
    if (this.returnFrom !== null && !this.restarting && this.encStarts > this.returnAtStart) {
      const dev = this.lostDevice ?? ''
      this.returnFrom = null; this.lostDevice = null; this.lostStalled = false; this.cancelTimer(this.lostTimer); this.lostTimer = null
      this.d.log?.('info', `The sound device "${dev}" is back; the stream uses it again`)
      this.set({ type: 'warn', message: `The microphone “${dev}” is back, and the stream uses it again.` })
      this.d.deviceLost?.(dev, dev, true)
    }
    if (this.switchFrom !== null && !this.restarting && this.encStarts > this.switchAtStart) { this.switchFrom = null; this.d.log?.('info', `The encoder runs with the sound device ${this.cfg?.audioDevice ? `"${this.cfg.audioDevice}"` : 'none'}`) }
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
    // Round 164: with a backup device, the stream goes on with it instead of with no device (the stalled one is not tried again
    // by itself: it would hold the stream up again).
    const backup = dropDevice ? this.backupFor(device) : ''
    if (dropDevice && backup) {
      this.d.log?.('warn', `No output from the encoder for ${Math.round(ms / 1000)} s; the sound device "${device}" sent nothing. ${this.diag()}`)
      this.encTail += '\nLEURCAST_ENCODER_STALLED'
      this.restarting = true
      if (this.lostDevice === null) { this.lostDevice = device; this.lostStalled = true }
      this.cfg = { ...this.cfg!, audioDevice: backup }
      this.set({ type: 'warn', message: `The microphone “${device}” sent no sound, which held the stream up, so the stream goes on with the backup microphone “${backup}”. Choose “${this.lostDevice}” again when it works. Your internet connection is not the cause.` })
      this.d.deviceLost?.(this.lostDevice, backup, false)
      try { child.kill('SIGKILL') } catch { this.restarting = false }
      return
    }
    if (dropDevice) this.noDevice = true
    const m = noPicture
      ? 'The picture for the stream stopped (the hidden page that draws it sent nothing), so LeurCast restarted the encoder. Your internet connection is not the cause.'
      : dropDevice
        ? `The audio device “${device}” sent no sound, which held the stream up, so the stream goes on without it (LeurCast's own sound still goes out). Check the device in the streaming settings. Your internet connection is not the cause.`
        : 'LeurCast\'s video encoder stopped producing the stream, so LeurCast restarted it. Your internet connection is not the cause.'
    this.d.log?.('warn', `No output from the encoder for ${Math.round(ms / 1000)} s; restarting it${dropDevice ? ' without the audio device' : ''}. ${this.diag()}`)
    this.encTail += noPicture ? '\nLEURCAST_NOPICTURE' : '\nLEURCAST_ENCODER_STALLED'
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
    if (this.returnFrom !== null && this.cfg && this.encStarts > this.returnAtStart) {
      // Round 164: the stopped device is listed again but still does not open: back to what the stream used, and keep watching.
      const back = this.returnFrom
      this.returnFrom = null
      this.d.log?.('info', `The sound device "${this.cfg.audioDevice}" is listed again but could not be opened${this.lastLine(this.encTail)}; staying with ${back ? `"${back}"` : 'no device'}`)
      this.cfg = { ...this.cfg, audioDevice: back }
      this.encTail = ''
      this.watchLost(15_000)
      this.startEncoder(); return
    }
    if (this.switchFrom !== null && this.cfg && this.encStarts > this.switchAtStart) {
      // Round 163: the device chosen while live did not open (unplugged, in use, or a wrong name). Rather than ending the stream
      // ("the audio device could not be opened" is fatal at a start), the previous device is put back and the operator is told.
      const bad = this.cfg.audioDevice, back = this.switchFrom
      this.switchFrom = null
      this.cfg = { ...this.cfg, audioDevice: back }
      this.d.log?.('warn', `The sound device "${bad}" could not be opened${this.lastLine(this.encTail)}; the stream goes on with ${back ? `"${back}"` : 'no device'}`)
      this.set({ type: 'warn', message: `The sound device “${bad}” could not be opened, so the stream went back to ${back ? `“${back}”` : 'no sound device'}. The stream did not stop. Check the device and choose it again.` })
      this.d.deviceRejected?.(bad, back)
      this.encTail = ''
      this.startEncoder(); return
    }
    if (this.cfg?.audioDevice && !this.noDevice && this.hadOutput && soundDeviceFailed(this.encTail)) {
      // Round 164: the device worked earlier in this stream and now cannot be opened: it was unplugged or switched off. Ending
      // the stream for that (as at a start) would take the service off the air; it goes on with the backup device or none.
      this.soundDeviceStopped(this.cfg.audioDevice)
      return
    }
    if (!this.legacyVsync && noFpsMode(this.encTail)) {
      this.legacyVsync = true
      this.d.log?.('info', 'This ffmpeg is older than 5.1 (no -fps_mode); starting the encoder again with -vsync')
      this.startEncoder(); return
    }
    const f = classifyFailure(this.encTail)
    this.d.log?.('warn', `Encoder exited (code ${code ?? 'none'}): ${this.encTail.trim().split(/\r?\n/).slice(-3).join(' | ')}`)
    // Round 93: "Automatic" chose a graphics-card encoder that passed the test but failed here: carry on with software x264.
    if (this.cfg?.encoder === 'auto' && this.encoderNow !== 'libx264' && (f.fatal || this.encBytes === 0)) {
      this.d.log?.('warn', `The ${this.encoderNow} encoder failed; continuing with software x264`)
      this.encoderNow = 'libx264'; this.autoFound.set(this.ffmpeg, 'libx264')
      this.startEncoder(); return
    }
    if (f.fatal) { this.set({ type: 'exit', stderr: this.encTail, stopping: false }); this.teardown(); return }
    // An encoder that ends for no clear reason is started again after a moment; the senders stay connected and wait for it. One
    // that keeps ending before it produced anything will not start on this computer: stop and say what ffmpeg said.
    if (this.encBytes === 0 && ++this.encFails >= 3) {
      this.fatal(`The video encoder stopped ${this.encFails} times while starting, so the stream did not start${this.lastLine(this.encTail)}. If you chose a graphics-card encoder (NVIDIA, Intel or AMD), switch it to “Software (x264)” in the streaming settings; otherwise check the audio device there.`)
      return
    }
    this.encRetry = this.later(() => { this.encRetry = null; if (this.running && !this.stopping) this.startEncoder() }, 1000)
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
      this.senderDown(s, `LEURCAST_DNS ${host}: ${e.message}`)
    })
  }

  private spawnSender(s: Sender, ipv4?: string): void {
    s.tail = ''
    s.up = false
    s.last = null; s.sentKbps = undefined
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
          s.tail += '\nLEURCAST_BEHIND'
          try { child.kill('SIGKILL') } catch { /* gone */ }
          return
        }
        child.stdin.write(chunk)
        s.fedAt = this.now(); s.fedBytes = (s.fedBytes ?? 0) + chunk.length
        // The pipe into ffmpeg emptying means ffmpeg is taking the data and sending it on: alive, whatever its log says.
        if ((child.stdin.writableLength ?? 0) < rate) { const t = this.now(); if (t - (s.movedAt ?? 0) > 1000) { s.movedAt = t; this.armSenderWatchdog(s, child) } }
      },
      congested: () => {
        // Round 92: a backlog counts only when it lasts. An encoder that was held up for a moment hands over seconds of stream
        // at once; that burst sat in the pipe for an instant and was taken for a slow connection, and the picture was skipped
        // until the next keyframe (the streaming review measured 30 to 50% of the frames lost that way, on a fast network). A
        // connection that really cannot keep up stays behind, and is held back after HELD_MS.
        const behind = (child.stdin.writableLength ?? 0) / rate
        const t = this.now()
        if (!s.congested) {
          if (behind > HIGH_SEC) { s.behindSince ??= t; if (t - s.behindSince >= HELD_MS) { s.congested = true; this.d.log?.('info', `${s.main ? 'The stream' : s.label}: the connection is ${behind.toFixed(1)} s behind; skipping the picture until it catches up`) } }
          else s.behindSince = undefined
        } else if (behind < LOW_SEC) { s.congested = false; s.behindSince = undefined }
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
      // Round 206: ffmpeg reports each second twice (its status line and its progress block, a moment apart, with the same size), so
      // every other figure was 0 kbps. The speed is measured over half a second or more; in between, the last figure stands.
      const first = !s.last
      if (!s.last) s.last = { at: now, sizeKb: sp.sizeKb }
      else if (now - s.last.at >= 500) { s.sentKbps = Math.max(0, (sp.sizeKb - s.last.sizeKb) * 8 * 1000 / (now - s.last.at)); s.last = { at: now, sizeKb: sp.sizeKb } }
      const kbps = s.sentKbps ?? this.kbps
      // How far behind this connection is: stream time handed to it minus stream time it has sent. Both are the stream's own
      // timestamps, so a computer that encodes a little slower than real time is never mistaken for a slow internet.
      // Round 91: only while this connection gets the picture. ffmpeg 7 and later report as "sent" the stream furthest behind;
      // while the picture is skipped its time stands still, so a connection that had caught up still looked further and further
      // behind, and with ffmpeg 8 the picture was skipped for good (a few frames after each keyframe, as viewers saw on YouTube).
      // So a skip started here lasts until the next keyframe, and the measuring starts afresh once the picture flows again. A
      // connection that really is too slow is held back by the pipe backlog (as OBS does it) and by the lower bitrate.
      if (s.sink && !this.relay.videoFlowing(s.sink)) { s.lagging = false; s.base = null }
      else {
        const fed = s.sink ? this.relay.fedSeconds(s.sink) : 0
        if (!s.base) s.base = { fed, out: sp.timeSec }
        const lag = (fed - s.base.fed) - (sp.timeSec - s.base.out)
        if (lag < 0) s.base = { fed, out: sp.timeSec }
        // Round 92: two reports in a row (a second or more), so one burst from the encoder is not taken for a slow connection.
        s.lagReports = lag > HIGH_SEC ? (s.lagReports ?? 0) + 1 : 0
        if (!s.lagging && s.lagReports >= 2) s.lagging = true
        else if (s.lagging && lag < LOW_SEC) s.lagging = false
      }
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
      s.tail += '\nLEURCAST_STALLED'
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
      } else if (this.feedOn) {
        this.retireSenders() // round 137: the program feed carries on
      } else {
        this.endAll() // refused (a wrong key) or gave up: stop everything
      }
      return
    }
    // An extra destination never stops the main stream; it keeps trying on its own.
    const f = classifyFailure(tail)
    if (!s.warned) { s.warned = true; this.set({ type: 'warn', message: `${s.label || 'An extra destination'} stopped receiving the stream: ${f.message}${f.fatal ? '' : ' LeurCast keeps trying.'} The others carry on.` }) }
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
      ? `The internet carried only about ${Math.round(carried)} kbps of ${this.kbps} (${Math.round(ratio * 100)}% of frames were skipped; the sound carried on), so LeurCast lowered the quality to ${next} kbps.`
      : `The internet has been steady for two minutes, so LeurCast raised the quality to ${next} kbps.`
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
    if (this.feedOn && !this.stopping) {
      // Round 137: OBS or vMix still read the program feed: the connections to the services end, the encoder goes on.
      this.retireSenders()
      this.d.log?.('info', 'Streaming stopped (the feed for OBS and vMix carries on)')
      this.set({ type: 'stop' })
      this.set({ type: 'exit', stderr: '', stopping: true })
      return
    }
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
    if (isActive(this.status)) { this.d.log?.('info', 'Streaming stopped'); this.set({ type: 'exit', stderr: '', stopping: true }) }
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

  /** ffmpeg's last meaningful line, for a message on the screen (keys are already removed from the tails). */
  private lastLine(tail: string): string {
    const l = tail.split(/\r?\n/).map((x) => x.trim()).filter((x) => x && !/^[a-z_]+=/.test(x) && !/^LEURCAST_/.test(x)).pop()
    return l ? ` (ffmpeg: “${l.slice(0, 160)}”)` : ''
  }

  private fatal(message: string): void {
    const feedOnly = this.feedOn && !isActive(this.status)
    this.endAll()
    if (feedOnly) this.d.log?.('error', `Feed for OBS and vMix stopped: ${message}`)
    else this.set({ type: 'fail', message })
  }

  /** Pictures offered to the encoder, taken or not (a stuck encoder stops taking them, but they are still there to take). */
  private offered(): number { return this.direct ? this.directOffered : this.framesOut + (this.pacer?.skipped ?? 0) }

  /** One line for the log: what moved at each stage. */
  private diag(): string {
    const net = this.senders.map((s) => `${s.main ? 'stream' : s.label} skipped ${s.dropped}${s.congested ? ' (behind)' : ''}${s.lagging ? ' (lagging)' : ''}`).join(', ')
    return `${this.direct ? 'Drawn by its own process. ' : ''}Encoder ${this.encoderNow}${this.encoderNow === 'libx264' ? ` ${this.x264Preset}` : ''}. Page pictures ${this.framesIn}, to encoder ${this.direct ? this.directOffered : this.framesOut} (waits ${this.pacer?.skipped ?? 0}), encoded ${Math.round(this.encBytes / 1024)} KB, keyframes ${this.relay.keyframes}; encoder frame ${this.enc.frame}, speed ${this.enc.speed ?? 0}x, repeated ${this.enc.dup ?? 0}, dropped ${this.enc.dropped}; frames skipped for the network: ${net || 'none'}.${this.soundDiag()}`
  }
  /** Round 126: the stream's own sound (the videos LeurCast plays) on its way to the encoder; empty when there is none. */
  private soundDiag(): string {
    if (this.audioPort == null) return ''
    const p = this.pump.stats()
    return ` LeurCast sound: waiting ${p.lowMs}–${p.highMs} ms, speed ${(p.speed * 100).toFixed(2)}%, ran dry ${p.underruns}, dropped ${p.drops}; picture lined up again ${this.relined} times.${this.track ? ` Video sound made here: decoder started ${this.track.starts}×, waited for it ${Math.round((this.track.reader.starved / VS_RATE) * 1000)} ms.` : ''}`
  }
  /**
   * Round 93: "Encoding overloaded", as OBS calls it. When software x264 keeps encoding fewer frames than real time needs, the
   * encoder restarts one speed step faster (veryfast, superfast, ultrafast) on the same timeline: a little less detail, but
   * every picture goes out on time. The operator is told, with the graphics-card encoder as the real cure.
   * Round 94: measured from the frames encoded in the last 5 s, not ffmpeg's "speed", which is an average since the encoder
   * started: a microphone that took 2 s to open, or one short hold-up, kept it under 0.9 long after the encoder had caught up.
   */
  private overload(frame: number): void {
    const feedOnly = this.feedOn && !isActive(this.status) // round 137: the feed alone is checked too
    if (this.encoderNow !== 'libx264' || (this.status.state !== 'live' && !feedOnly) || this.restarting || !this.encoder || !(frame >= 0)) return
    const t = this.now()
    if (!this.ovAt || frame < this.ovFrame) { this.ovAt = t; this.ovFrame = frame; return }
    if (t - this.ovAt < 5000) return
    const rate = (frame - this.ovFrame) / ((t - this.ovAt) / 1000) / (this.cfg?.fps ?? 30)
    this.ovAt = t; this.ovFrame = frame
    this.slowReports = rate < 0.9 ? this.slowReports + 1 : 0
    if (this.slowReports < 2 || t - this.lastOverload < 15_000) return
    const next = fasterX264(this.x264Preset)
    this.slowReports = 0
    if (!next) return
    this.lastOverload = t
    this.x264Preset = next
    this.ovAt = 0
    const m = `Encoding overloaded: this computer encoded ${Math.round(rate * 100)}% of the frames real time needs, so LeurCast switched the software encoder to its faster "${next}" setting. For the smoothest stream choose “Automatic” or your graphics card as the encoder.`
    this.d.log?.('warn', m)
    this.set({ type: 'warn', message: m })
    this.restarting = true
    try { this.encoder.kill('SIGKILL') } catch { this.restarting = false }
  }

  /** Round 92: the same line every 30 s while live, so a support log shows which stage held the stream up, warning or not. */
  private diagAt = 0
  private periodicDiag(): void {
    const t = this.now()
    if (!this.diagAt) { this.diagAt = t; return }
    if (t - this.diagAt < 30_000) return
    this.diagAt = t
    this.d.log?.('info', `Stream health: ${this.diag()}`)
  }

  private teardown(): void {
    this.cancelTimer(this.mixTimer); this.mixTimer = null
    this.cancelTimer(this.lostTimer); this.lostTimer = null
    this.track?.stop(); this.track = null
    this.probe?.cancel()
    this.meter.reset()
    this.micEnd()
    if (this.status.level !== undefined) { this.status = { ...this.status, level: undefined, silentSec: undefined }; this.d.emit(this.status) }
    this.cancelTimer(this.firstFrameTimer); this.firstFrameTimer = null
    this.cancelTimer(this.encStartTimer); this.encStartTimer = null
    this.cancelTimer(this.startTimer); this.startTimer = null
    this.cancelTimer(this.readyTimer); this.readyTimer = null
    this.closeAudio()
    this.cancelTimer(this.encWatchdog); this.encWatchdog = null
    this.cancelTimer(this.encRetry); this.encRetry = null
    this.cancelTimer(this.killTimer); this.killTimer = null
    for (const s of this.senders) { this.cancelTimer(s.timer); this.cancelTimer(s.watchdog); s.timer = null; s.watchdog = null }
    const cap = this.capture
    this.capture = null
    cap?.stop()
    this.direct = false; this.videoInput = null
    this.pacer?.stop(); this.pacer = null
    this.relay = new TsRelay()
    this.senders = []
    this.key = ''
    this.extras = []
    this.stopping = false
    // Round 137: the program feed ends with the pipeline; OBS and vMix see the end of the stream and can connect again.
    this.cancelTimer(this.feedLinger); this.feedLinger = null
    this.feedOn = false
    const readers = [...this.feedReaders]
    this.feedReaders.clear(); this.httpReaders.clear()
    for (const [sink, end] of readers) { this.taps.delete(sink); try { end() } catch { /* already closed */ } }
  }

  /** Something outside the encoder needs the operator's attention while live (YouTube ended the broadcast, for example). */
  notice(message: string): void { if (isActive(this.status)) this.set({ type: 'warn', message }) }

  dispose(): void { try { this.stop() } catch { /* shutting down */ } }
}

/** Round 137: the settings that shape the encoded stream (not where it goes), to tell whether a new stream needs a new encoder. */
function encodingOf(c: StreamSettings): string {
  const { url: _url, mix: _mix, ...rest } = c as StreamSettings & { mix?: unknown }
  const r = rest as Record<string, unknown>
  delete r.extras; delete r.preset; delete r.dynamicBitrate
  return JSON.stringify(r)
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
