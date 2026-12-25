import { FrameClock, noFpsMode, parseProgress, parseSenderProgress, redactKey, soundDeviceFailed, type Pacer } from '@shared/stream'
import { KeepUpWatch, slowerFps, MIN_FREE_BYTES, concatList, parseSavedFile, partFileName, joinedFileName, savedFileProblem, buildCopyRecordArgs, buildRecordArgs, initialRecord, isRecording, recordFileName, reduceRecord, type RecordEvent, type RecordSettings, type RecordStatus } from '@shared/record'
import type { Platform } from '@shared/stream'
import { DIRECT_READY_MS, type CaptureHandle, type ChildLike, type DirectCaptureEvents } from './streamController'
import type { VideoClock } from '@shared/videoClock'
import { MicWatch, parseMicLevel, withoutMicLevels, type MicSilence } from '@shared/micWatch'

export interface RecordDeps {
  settings(): RecordSettings
  audioDevice(): string
  /** Round 141: the audio device's delay for lip sync, in ms (0: none). */
  micDelayMs?(): number
  ffmpegPath(): string // the location chosen in the streaming settings ('' = find it)
  platform: Platform
  findFfmpeg(configured: string): string | null
  folder(): string // the folder to record into (the default is resolved by the caller)
  ensureFolder(folder: string): void // creates it if needed; throws when it cannot be used
  freeBytes(folder: string): number | null
  exists(path: string): boolean
  joinPath(folder: string, name: string): string
  spawn(command: string, args: string[]): ChildLike
  startCapture(width: number, height: number, fps: number, onFrame: (frame: Uint8Array) => void, onAudio?: (samples: Float32Array) => void): CaptureHandle
  /**
   * Round 168: draws the recording in its own process, which hands the pictures straight to ffmpeg, as the stream does since Round 90.
   * Absent, not ready or ended: LeurCast draws it itself (startCapture), as before.
   */
  startDirectCapture?(width: number, height: number, fps: number, sound: boolean, ev: DirectCaptureEvents): CaptureHandle
  /**
   * Round 168: true while LeurCast's own screen shows the camera the recording shows too: Windows lets one program use a camera at a
   * time, so the recording is then drawn inside LeurCast, where the two share it, as before.
   */
  sharesCamera?(): boolean
  /**
   * Round 170: this recording cannot be drawn well next to a running stream or feed: go on with the program instead (follow). False
   * when no program runs.
   */
  programInstead?(why: 'slow' | 'camera'): boolean
  /** Round 170: the own-size recording that `follow` took over from is finished; its sound is not needed any more. */
  ownEnded?(): void
  /** Round 168: tells the operator something about the running recording. */
  notice?(text: string): void
  /** Round 101: LeurCast's own sound (the videos it plays) for the recording: its local port (null: none) and where its samples go. */
  appAudio?: { port(): number | null; push(samples: Float32Array): void; /** Round 168: see AppAudioFeed.origin. */ origin?(since: number): number | null; /** Round 169 */ lineUp?(originMs: number): void }
  /** Round 169: how much later than their place in the file the pictures go out (ms), for the video's sound (ClockedVideoSound). */
  pictureOffset?(ms: number): void
  emit(s: RecordStatus): void
  now?: () => number
  schedule?: (fn: () => void, ms: number) => unknown
  cancel?: (handle: unknown) => void
  log?: (level: 'info' | 'warn' | 'error', message: string) => void
  pacer?: (fps: number, write: (f: Uint8Array) => boolean) => Pacer
  /** Round 165: the backup sound device chosen under the Mic picker ('' or absent: none). */
  backupAudioDevice?(): string
  /** Round 165: file work for joining the parts of a recording whose microphone changed (absent: the parts are kept as they are). */
  files?: { write(path: string, text: string): void; remove(path: string): void; rename(from: string, to: string): void; size(path: string): number | null }
  /** Round 166: the sound inputs listed now (ids), to notice a stopped microphone plugged back in (absent: it is not watched). */
  listDevices?(): Promise<string[]>
  /** Round 166: tells the operator a microphone stopped (`using` is the backup or '') or came back (`back`), like the stream does. */
  deviceLost?(device: string, using: string, back: boolean): void
  /** Round 171: no sound comes from the microphone of a recording with its own encoder, or it is heard again. */
  micSilent?(e: MicSilence): void
}

/** Round 122: where a recording can read the stream's encoded output (StreamController.tap). */
export type StreamTap = (write: (chunk: Uint8Array) => void, end: () => void) => (() => void) | null
/**
 * Round 138: what a recording from the encoded program is. 'backup' follows the stream (Round 122); 'program' is the Record
 * button's offline recording, which reads the same encoded program as OBS, vMix and the stream (and starts it when nothing else is
 * using it, with no stream to a service).
 */
export type CopyKind = 'backup' | 'program'

const TAIL = 4000
const COPY_BACKLOG = 64 * 1024 * 1024 // the disk not keeping up: beyond this much waiting, data is left out rather than held in memory
const FINISH_MS = 15_000 // how long ffmpeg gets to close the file properly (it ends by itself once the picture input closes)
const FORCE_MS = 5_000
// Round 169: 3 s before; up to 1.2 s of pictures can wait now, and a slow computer needs longer to record them.
const QUIT_MS = 8_000
// Round 170: how long an own-size recording goes on at most while the program's file gets its first picture (a keyframe every 2 s).
const LEAD_MS = 6_000

export class RecordController {
  private status: RecordStatus = initialRecord
  private child: ChildLike | null = null
  private capture: CaptureHandle | null = null
  private pacer: Pacer | null = null
  private legacyVsync = false // an ffmpeg older than 5.1 (no -fps_mode): learnt once, kept
  private retried = false
  private timer: unknown = null
  private stopping = false
  private tail = ''
  private needDrain = false
  private source: StreamTap | null = null
  private untap: (() => void) | null = null
  private copyFull = false
  private kind: CopyKind = 'backup'
  /** Round 138: true when the last recording ended because the program it read stopped (not because someone pressed Stop). */
  sourceEnded = false
  private ownEncoder = false // Round 163: this recording runs its own ffmpeg, which opened the sound device itself
  /**
   * Round 165: a recording with its own size and quality switches its sound device while it runs. Its ffmpeg opened the device
   * itself, so a new ffmpeg is started on the new device writing the next part of the recording; the picture feed goes over to it
   * from one frame to the next (the picture never stops), the previous part finishes by itself, and when the recording stops the
   * parts are joined into the one file the recording was named (-c copy: nothing is encoded again). The same happens when the
   * device stops during the recording (unplugged): the next part uses the backup device, or none, instead of the recording ending.
   */
  private parts: string[] = []
  private closing: Promise<void>[] = []
  private device = ''
  private partOutput = false
  private switchTimer: unknown = null
  private wantDevice: string | null = null
  private kbBefore = 0 // the size of the finished parts, so the size shown keeps growing
  // Round 166: a microphone that stopped during this recording (unplugged); it is used again, in a new part, when it is listed again
  private lostDevice: string | null = null
  private lostTimer: unknown = null
  private trying = false // the part now running tries the stopped microphone again
  // Round 168: where ffmpeg reads the pictures from (the drawing process; undefined: from LeurCast), how many are drawn a second,
  // what waits for a drawing process to be ready, and the picture of the part before while the next one starts.
  private videoInput: string | undefined
  private drawnFps = 0
  private keepUp: KeepUpWatch | null = null
  private here = false // this recording is drawn by LeurCast itself from now on
  private giveUp: (why: string) => void = () => { /* nothing is being prepared */ }
  private retired: CaptureHandle | null = null
  private leaving: CaptureHandle[] = []
  private preparing: CaptureHandle | null = null
  private quitTimer: unknown = null
  private readyTimer: unknown = null
  // Round 168: when the running part began, and where its picture was last lined up with its sound.
  private partAt = 0
  private origin: number | null = null
  private sharedOrigin: number | null = null
  private lineTimer: unknown = null
  // Round 169: drawn by LeurCast itself, its clock is asked every 5 s (the drawing process reports by itself).
  private paceTimer: unknown = null
  private lostBefore = 0
  private stoppedAt = 0
  /**
   * Round 170: the own-size recording this one takes over from (follow). It goes on until the new file has its first picture, so the
   * two files overlap by a moment and nothing of the service is missing between them.
   */
  private before: { child: ChildLike; capture: CaptureHandle | null; end: () => void } | null = null
  constructor(private d: RecordDeps) {}
  /** Round 169: ffmpegs that read their picture from a drawing process (their stdin only takes commands). */
  private apart = new WeakSet<ChildLike>()
  /** Round 169: whether the running recording is drawn by its own process (for the list of what is running). */
  get drawnApart(): boolean { return this.ownEncoder && !!this.child && !!this.videoInput }
  /** Round 169: the clock the recording page's muted video picture follows, for the page in use and those starting or ending. */
  videoClock(c: VideoClock | null): void { for (const h of [this.capture, this.preparing, this.retired]) h?.videoClock?.(c) }
  /** Round 163: whether the running recording holds the sound device itself (a change of device then waits for the next one). */
  opensDevice(): boolean { return isRecording(this.status) && this.ownEncoder && this.child !== null }

  get(): RecordStatus { return this.status }
  private set(e: RecordEvent): void {
    const next = reduceRecord(this.status, e)
    if (next !== this.status) { this.status = next; this.d.emit(next) }
  }
  private later(fn: () => void, ms: number): unknown { return this.d.schedule ? this.d.schedule(fn, ms) : setTimeout(fn, ms) }
  private cancelTimer(): void { if (this.timer !== null) { if (this.d.cancel) this.d.cancel(this.timer); else clearTimeout(this.timer as never); this.timer = null } }
  private cancelHandle(h: unknown): void { if (this.d.cancel) this.d.cancel(h); else clearTimeout(h as never) }

  /** Starts recording. A problem is shown in the status and thrown, so the operator always learns why nothing started. */
  start(o: { fromStream?: StreamTap; kind?: CopyKind } = {}): void {
    if (isRecording(this.status)) return
    this.source = o.fromStream ?? null
    this.kind = o.kind ?? 'backup'
    this.sourceEnded = false
    const fail = (message: string): never => { this.set({ type: 'fail', message }); throw new Error(message) }
    const ffmpeg = this.d.findFfmpeg(this.d.ffmpegPath())
    if (!ffmpeg) return fail('ffmpeg was not found. Streaming and recording both need it: set its location in the streaming settings.')
    const folder = this.d.folder()
    try { this.d.ensureFolder(folder) } catch (e) { return fail(`The recordings folder cannot be used (${e instanceof Error ? e.message : String(e)}). Choose another folder.`) }
    const free = this.d.freeBytes(folder)
    if (free !== null && free < MIN_FREE_BYTES) return fail('There is less than 1 GB free on that drive. Free some space or choose another folder.')

    const rec = this.d.settings()
    const file = this.d.joinPath(folder, recordFileName(new Date((this.d.now ?? Date.now)()), (n) => this.d.exists(this.d.joinPath(folder, n))))
    this.stopping = false
    this.tail = ''
    this.needDrain = false
    this.set({ type: 'start', file })
    this.retried = false
    this.launch(ffmpeg, rec, file)
    this.d.log?.('info', `Recording started: ${file}${this.ownEncoder ? ` (own size ${rec.width}x${rec.height} @ ${rec.fps}, ${rec.encoder}, ${rec.quality})` : ''}`)
  }

  /** Starts ffmpeg and the picture feed for `file` (again with -vsync when this ffmpeg turned out to be older than 5.1). */
  private launch(ffmpeg: string, rec: RecordSettings, file: string): void {
    this.ownEncoder = false
    if (this.source && this.launchCopy(ffmpeg, rec, file, this.source)) return
    this.ownEncoder = true
    this.rec = rec
    this.ffmpeg = ffmpeg
    this.file = file
    this.drawnFps = rec.fps
    this.here = false
    const begin = (use: () => void): void => {
      use()
      const device = this.d.audioDevice()
      let child: ChildLike
      try { child = this.d.spawn(ffmpeg, this.args(rec, device, file)) } catch (e) {
        this.teardown()
        this.set({ type: 'fail', message: `ffmpeg could not be started: ${e instanceof Error ? e.message : String(e)}` })
        throw new Error(this.status.message ?? 'ffmpeg could not be started')
      }
      this.child = child
      this.needDrain = false
      this.keepUp = new KeepUpWatch()
      this.wire(child)
      this.pacer?.start()
      this.lineUp()
      this.device = device
      this.parts = [file]
      this.closing = []
      this.partOutput = false
      this.kbBefore = 0
      this.endWatch()
      this.startedAt = this.clock()
    }
    // Drawn by LeurCast itself, ffmpeg starts at once and a problem is thrown to the caller; otherwise when the drawing process is ready.
    if (this.d.startDirectCapture) this.openPicture(rec.fps, (use) => { try { begin(use) } catch { /* the status says why */ } })
    else begin(this.pictureHere(rec.fps))
  }

  private args(rec: RecordSettings, device: string, file: string): string[] {
    return buildRecordArgs(rec, device, this.d.platform, file, {
      appAudioPort: this.d.appAudio?.port() ?? null, legacyVsync: this.legacyVsync, micDelayMs: this.d.micDelayMs?.() ?? 0,
      ...(this.videoInput ? { videoInput: this.videoInput } : {}), ...(this.drawnFps !== rec.fps ? { drawnFps: this.drawnFps } : {})
    })
  }

  /** The picture drawn by LeurCast itself and written to ffmpeg's stdin (before Round 168 the only way). */
  private pictureHere(fps: number): () => void {
    return () => {
      const rec = this.rec!
      this.pacer?.stop(); this.capture?.stop()
      this.videoInput = undefined
      this.drawnFps = fps
      // Round 101: the stream's video clock (round 92): exactly fps frames a second, each the newest picture, frame n at n / fps.
      this.pacer = (this.d.pacer ?? ((n, write) => new FrameClock(n, write, undefined, undefined, undefined, 30)))(fps, (f) => this.write(f))
      const audio = (this.d.appAudio?.port() ?? null) !== null ? this.d.appAudio : undefined
      this.capture = this.d.startCapture(rec.width, rec.height, fps, (f) => this.pacer?.push(f), audio ? (a) => audio.push(a) : undefined)
    }
  }

  /**
   * Round 168: prepares the picture at `fps` and calls `ready` once with what puts it in use (which ends the picture before it). At
   * 1920x1080 a second of pictures is 250 MB; passing them through LeurCast's main process filled one processor core on a church PC
   * and only about 15 of 30 pictures a second reached ffmpeg.
   */
  private openPicture(fps: number, ready: (use: () => void) => void): void {
    const rec = this.rec
    if (!rec) return
    if (!this.d.startDirectCapture || this.here || this.d.sharesCamera?.()) { this.here = true; ready(this.pictureHere(fps)); return }
    let done = false
    const audio = (this.d.appAudio?.port() ?? null) !== null ? this.d.appAudio : undefined
    const settle = (use: () => void): void => {
      if (done) return
      done = true
      if (this.readyTimer !== null) { this.cancelHandle(this.readyTimer); this.readyTimer = null }
      this.preparing = null
      ready(use)
    }
    const notUsable = (why: string): void => {
      this.here = true
      this.d.log?.('warn', `The recording's drawing process: ${why}; LeurCast draws the recording itself`)
      settle(() => { handle.stop(); this.pictureHere(fps)() })
    }
    const handle: CaptureHandle = this.d.startDirectCapture(rec.width, rec.height, fps, !!audio, {
      ready: (input) => {
        if (done || this.preparing !== handle) return
        settle(() => {
          const before = this.capture
          const direct = !!this.videoInput
          this.pacer?.stop(); this.pacer = null
          this.capture = handle
          this.videoInput = input
          this.drawnFps = fps
          // The drawing process that feeds the running part goes on until the next part is being recorded.
          if (before && direct && this.child) { this.retired?.stop(); this.retired = before } else before?.stop()
        })
      },
      frames: () => { /* counted in its own log lines */ },
      pictureOffset: (ms) => { if (this.capture === handle) this.d.pictureOffset?.(ms) },
      pace: (late, lost) => { if (this.capture === handle && this.keepUp?.window(late, lost)) this.tooSlow() },
      audio: audio ? (a) => { if (this.capture === handle || this.before?.capture === handle) audio.push(a) } : undefined,
      gone: (why) => {
        if (!done) { if (this.preparing === handle) notUsable(why); return }
        if (this.capture !== handle || this.stopping || !this.rec) return
        // It ended during the recording: the part it fed ends by itself, and the recording goes on in a new part drawn here.
        this.d.log?.('warn', `The recording's drawing process: ${why}; LeurCast goes on drawing the recording itself`)
        this.here = true
        if (this.child) this.nextPicture(this.pictureHere(fps))
      }
    })
    this.preparing = handle
    this.giveUp = notUsable
    this.readyTimer = this.later(() => { this.readyTimer = null; if (this.preparing === handle) notUsable(`not ready after ${DIRECT_READY_MS / 1000} s`) }, DIRECT_READY_MS)
  }

  /**
   * Round 168: goes on with another picture source in a new part. As with a change of microphone, the running part goes on until the
   * next ffmpeg has opened the sound and takes pictures (see retire), so next to nothing is left out.
   */
  private nextPicture(use: () => void): void {
    if (!this.child || this.stopping) return
    use()
    this.newPart(this.device)
  }
  /** Round 168: the recording's drawing process and LeurCast's own screen need the same camera: LeurCast draws the recording itself. */
  shareCamera(): void {
    if (!this.ownEncoder || !this.rec || this.stopping || this.here || !this.d.startDirectCapture) return
    if (this.preparing) { this.giveUp('LeurCast\u2019s own screen uses the same camera'); return }
    if (!this.child || !this.videoInput) return
    this.here = true
    this.d.log?.('info', 'The recording shows a camera LeurCast\u2019s own screen uses too; LeurCast goes on drawing the recording itself, in a new part')
    this.nextPicture(this.pictureHere(this.drawnFps))
  }
  /** Ends the picture of the part before, now that the new part is being recorded. */
  private retire(): void {
    const h = this.retired
    this.retired = null
    if (!h) return
    h.end?.()
    this.leaving.push(h)
    this.later(() => { h.stop(); this.leaving = this.leaving.filter((x) => x !== h) }, FINISH_MS)
  }

  /**
   * Round 168: tells the picture's clock when the sound of this part began, so frame n shows the picture of that moment plus n / fps,
   * as the stream does since Round 96. Looked at twice a second (the waiting sound is averaged) and sent again when it moved by
   * more than 15 ms. Without LeurCast's own sound in the recording the clock keeps its own start.
   */
  private lineUp(): void {
    this.partAt = this.clock()
    this.origin = this.sharedOrigin = null
    this.lineTick()
    if (this.pacer instanceof FrameClock) { this.lostBefore = this.pacer.takeStats().lost; this.paceLater() }
  }
  private paceTick(): void {
    this.paceTimer = null
    if (!this.child || this.stopping || this.videoInput || !(this.pacer instanceof FrameClock)) return
    const st = this.pacer.takeStats()
    const lost = st.lost - this.lostBefore
    this.lostBefore = st.lost
    if (this.keepUp?.window(st.maxLateMs, lost)) this.tooSlow()
    this.paceLater()
  }
  private paceLater(): void {
    if (this.paceTimer !== null) this.cancelHandle(this.paceTimer)
    this.paceTimer = this.later(() => this.paceTick(), 5_000)
  }
  private lineTick(): void {
    if (this.lineTimer !== null) this.cancelHandle(this.lineTimer)
    this.lineTimer = null
    const from = this.d.appAudio?.origin
    if (!from || !this.child || this.stopping || !this.ownEncoder) return
    const o = from(this.partAt)
    if (o !== null) {
      let told = false
      this.retire()
      this.origin = this.origin === null ? o : this.origin * 0.9 + o * 0.1
      // Round 169: told again in a part's first 3 s, should the drawing process have started its clock after hearing it.
      if (this.sharedOrigin === null || Math.abs(this.origin - this.sharedOrigin) > 15) this.sharedOrigin = Math.round(this.origin)
      else if (this.clock() - this.partAt > 3000) told = true
      if (!told) {
        this.d.appAudio?.lineUp?.(this.sharedOrigin)
        if (this.videoInput) this.capture?.timeline?.(this.sharedOrigin)
        else this.pacer?.align?.(performance.now() - (Date.now() - this.sharedOrigin))
      }
    }
    if (!this.videoInput && this.pacer instanceof FrameClock) { const ms = this.pacer.pictureOffset(); if (ms !== null) this.d.pictureOffset?.(ms) }
    this.lineTimer = this.later(() => { this.lineTimer = null; this.lineTick() }, o === null ? 50 : 500)
  }

  /**
   * Asks ffmpeg to finish its file by ending its picture, so the pictures already waiting are still recorded. Should the drawing
   * process not manage that in QUIT_MS, ffmpeg is told to stop ('q').
   */
  private finish(c: ChildLike): void {
    if (!this.videoInput) { try { c.stdin.end() } catch { /* already closed */ } return }
    this.capture?.end?.()
    this.quitTimer = this.later(() => { this.quitTimer = null; if (this.child === c) this.d.log?.('info', `The recording is still being finished ${QUIT_MS / 1000} s after Stop; ffmpeg is told to end it`); if (this.child === c) try { c.stdin.write(Buffer.from('q')); c.stdin.end() } catch { /* already closed */ } }, QUIT_MS)
  }

  /** Round 168: the computer cannot take this many pictures a second: the recording goes on with half (then a third) of them. */
  private tooSlow(): void {
    const rec = this.rec
    if (!rec || this.stopping || this.preparing || !this.child) return
    // Round 170: while the stream or the feed for OBS runs, its finished picture is there already: recording that costs next to nothing.
    if (this.d.programInstead?.('slow')) return
    const next = slowerFps(rec.fps, this.drawnFps)
    if (next === null) return
    this.d.log?.('warn', `This computer cannot record ${this.drawnFps} pictures a second at ${rec.width}x${rec.height}; the recording goes on in a new part with ${next}, so it keeps its full length`)
    this.d.notice?.(`This computer cannot keep up with a ${rec.width}×${rec.height} recording. It goes on with ${next} pictures a second. For a smoother recording, record the program or choose a smaller size.`)
    this.openPicture(next, (use) => { if (this.stopping || !this.child) { use(); this.teardown(); return } this.nextPicture(use) })
  }

  /**
   * Round 170: a running recording with its own size goes on, in a new file, with the program's encoded picture and sound (`tap`).
   * Used while the stream or the feed for OBS runs and drawing a second picture does not work out: Windows lets one process use a
   * camera at a time, and on a church PC the second drawing cost the recording most of its pictures and disturbed the feed as well.
   * The size differs, so the file is a new one instead of a part joined into the first. False when nothing changed.
   */
  follow(tap: StreamTap): boolean {
    const old = this.child, rec = this.rec
    if (!old || !rec || !this.ownEncoder || this.stopping || this.before) return false
    const folder = this.d.folder()
    const file = this.d.joinPath(folder, recordFileName(new Date(this.clock()), (n) => this.d.exists(this.d.joinPath(folder, n)) || this.d.joinPath(folder, n) === this.file))
    const was = { file: this.file, parts: this.parts.slice(), closing: this.closing.slice(), startedAt: this.startedAt, direct: !!this.videoInput, capture: this.capture, pacer: this.pacer }
    const kind = this.kind
    let force: unknown = null, lead: unknown = null, over = false, endedAt = 0
    const done = (): void => {
      if (over) return
      over = true
      if (force !== null) this.cancelHandle(force)
      if (lead !== null) this.cancelHandle(lead)
      was.pacer?.stop(); was.capture?.stop()
      if (this.before?.child === old) { this.before = null; this.needDrain = false }
      if (!this.ownEncoder || !this.child) this.d.ownEnded?.()
      const wall = ((endedAt || this.clock()) - was.startedAt) / 1000
      if (was.parts.length > 1) void this.join(was.file, was.parts, was.closing, wall); else this.checkSaved(was.file, wall)
    }
    const end = (): void => {
      if (endedAt || over) return
      endedAt = this.clock()
      if (lead !== null) { this.cancelHandle(lead); lead = null }
      was.pacer?.stop()
      if (was.direct) was.capture?.end?.(); else { try { old.stdin.end() } catch { /* closed */ } was.capture?.stop() }
      if (this.before?.child === old) this.before = null
      this.needDrain = false
      force = this.later(() => {
        try { old.stdin.write(Buffer.from('q')); old.stdin.end() } catch { /* closed */ }
        force = this.later(() => { try { old.kill('SIGKILL') } catch { /* gone */ } }, FORCE_MS)
      }, QUIT_MS)
    }
    this.kind = 'program'
    try {
      if (!this.launchCopy(this.ffmpeg, rec, file, tap)) { this.kind = kind; return false }
    } catch { this.kind = kind; return false }
    this.before = { child: old, capture: was.capture, end }
    old.on('exit', done); old.on('error', done)
    lead = this.later(() => { lead = null; end() }, LEAD_MS)
    // What belonged to the drawing of this recording is let go; `before` ends the picture still in use.
    this.ownEncoder = false
    this.micEnd() // the program's encoder watches it from here
    this.source = tap
    this.sourceEnded = false
    this.capture = null; this.pacer = null; this.videoInput = undefined; this.keepUp = null
    if (this.readyTimer !== null) { this.cancelHandle(this.readyTimer); this.readyTimer = null }
    this.preparing?.stop(); this.preparing = null
    this.retired?.stop(); this.retired = null
    if (this.switchTimer !== null) { this.cancelHandle(this.switchTimer); this.switchTimer = null; this.wantDevice = null }
    if (this.paceTimer !== null) { this.cancelHandle(this.paceTimer); this.paceTimer = null }
    if (this.lineTimer !== null) { this.cancelHandle(this.lineTimer); this.lineTimer = null }
    this.endWatch()
    this.parts = [file]; this.closing = []; this.kbBefore = 0; this.partOutput = false; this.tail = ''
    this.set({ type: 'file', file })
    this.d.log?.('info', `The recording goes on in a new file: ${file}`)
    return true
  }

  /**
   * Round 122: records the stream's own encoded output (see buildCopyRecordArgs). False when there is no stream to read (the
   * recording is then drawn and encoded on its own, as before).
   */
  private launchCopy(ffmpeg: string, rec: RecordSettings, file: string, source: StreamTap): boolean {
    let child: ChildLike
    try {
      child = this.d.spawn(ffmpeg, buildCopyRecordArgs(file))
    } catch (e) {
      this.set({ type: 'fail', message: `ffmpeg could not be started: ${e instanceof Error ? e.message : String(e)}` })
      throw new Error(this.status.message ?? 'ffmpeg could not be started')
    }
    this.copyFull = false
    const what = this.kind === 'program' ? 'recording' : 'backup recording'
    const untap = source((chunk) => {
      if (this.child !== child) return
      if ((child.stdin.writableLength ?? 0) > COPY_BACKLOG) {
        if (!this.copyFull) { this.copyFull = true; this.d.log?.('warn', `The recording drive is not keeping up; part of the ${what} is left out`) }
        return
      }
      child.stdin.write(chunk)
    }, () => {
      // Round 138: the program this recording reads stopped (its settings changed, or it failed): the file is finished properly.
      if (this.child !== child || this.stopping) return
      this.sourceEnded = true
      this.d.log?.('warn', `The program the ${what} reads stopped; the file is finished and saved`)
      this.stop()
    })
    if (!untap) { try { child.kill('SIGKILL') } catch { /* gone */ } return false }
    this.child = child
    this.untap = untap
    child.stdin.on('error', () => { /* the exit handler reports the real reason */ })
    child.stderr.on('data', (c) => this.onStderr(c.toString('utf8')))
    child.on('error', (e) => { this.tail += `\n${e.message}`; this.onExit(child, null) })
    child.on('exit', (code) => this.onExit(child, code))
    this.file = file
    this.rec = rec
    this.ffmpeg = ffmpeg
    this.startedAt = this.clock()
    this.d.log?.('info', this.kind === 'program'
      ? 'The recording saves the encoded program (the same picture and sound as the feed for OBS and vMix and the stream; no second drawing or encoder)'
      : 'The backup recording saves the stream itself (no second drawing or encoder)')
    return true
  }
  private wire(child: ChildLike): void {
    if (this.videoInput) this.apart.add(child)
    if (this.ownEncoder) this.notePart(child)
    child.stdin.on('error', () => { /* the exit handler reports the real reason */ })
    child.stderr.on('data', (c) => { if (this.child === child) this.onStderr(c.toString('utf8')) })
    child.on('error', (e) => { if (this.child === child) this.tail += `\n${e.message}`; this.onExit(child, null) })
    child.on('exit', (code) => this.onExit(child, code))
  }

  /**
   * Round 165: another sound device was chosen while this recording runs. Only a recording with its own encoder needs this (a
   * recording of the program follows the stream's encoder, Round 163). Several changes in a row make one new part.
   */
  deviceChanged(device: string): void {
    if (!this.opensDevice() || this.stopping) return
    if (this.lostDevice !== null && device !== this.device) this.endWatch() // choosing another microphone ends the waiting
    this.wantDevice = device
    if (this.switchTimer !== null) return
    this.switchTimer = this.later(() => {
      this.switchTimer = null
      const want = this.wantDevice
      this.wantDevice = null
      if (want === null || want === this.device || !this.opensDevice() || this.stopping) return
      this.d.log?.('info', `The recording's sound device changed from ${this.device ? `"${this.device}"` : 'none'} to ${want ? `"${want}"` : 'none (silence)'}; the recording goes on in a new part with it`)
      this.newPart(want)
    }, 400)
  }

  /**
   * Round 165: starts the next part of this recording on `device`. The running part (if `old` is given) gets no more pictures and
   * finishes by itself; the picture feed and LeurCast's own sound go over to the new part at once. False when it could not start.
   */
  private newPart(device: string, old: ChildLike | null = this.child): boolean {
    const rec = this.rec
    if (!rec || !this.ffmpeg) return false
    const part = partFileName(this.file, this.parts.length + 1)
    let child: ChildLike
    try {
      child = this.d.spawn(this.ffmpeg, this.args(rec, device, part))
    } catch (e) {
      this.d.log?.('warn', `The next part of the recording could not be started (${e instanceof Error ? e.message : String(e)}); it goes on as it was`)
      return false
    }
    this.child = child
    this.keepUp = new KeepUpWatch()
    this.needDrain = false
    this.tail = ''
    this.device = device
    if (!device) this.micEnd()
    this.parts.push(part)
    this.partOutput = false
    this.kbBefore = this.status.sizeKb || this.kbBefore
    this.wire(child)
    // Its picture starts at frame 0 again (the drawing process does the same when the new ffmpeg connects).
    this.pacer?.pause?.(); this.pacer?.start()
    this.lineUp()
    if (old) {
      this.closing.push(new Promise<void>((done) => {
        let over = false
        const end = (): void => { if (!over) { over = true; this.cancelHandle(t1); done() } }
        old.on('exit', end)
        old.on('error', end)
        // Closing its picture input lets it finish its file properly; it is only forced if it takes too long. (The drawing process
        // closes the old ffmpeg's connection when the new one connects.)
        // Round 169: closing the stdin of such an ffmpeg ended it at once, before the next part had its sound and picture.
        if (!this.apart.has(old)) try { old.stdin.end() } catch { end() }
        const t1 = this.later(() => { try { old.kill('SIGKILL') } catch { /* gone */ } end() }, FINISH_MS + FORCE_MS)
      }))
    }
    return true
  }

  /** Round 166: looks every few seconds whether the stopped microphone is listed again, then tries it in a new part. */
  private watchLost(ms: number): void {
    if (this.lostTimer !== null) this.cancelHandle(this.lostTimer)
    this.lostTimer = null
    if (this.lostDevice === null || !this.d.listDevices) return
    this.lostTimer = this.later(() => {
      this.lostTimer = null
      const dev = this.lostDevice
      if (dev === null || this.stopping || !this.opensDevice()) return
      void this.d.listDevices!().then((ids) => {
        if (this.lostDevice !== dev || this.stopping || !this.opensDevice() || this.lostTimer !== null) return
        if (!ids.includes(dev)) { this.watchLost(5_000); return }
        if (this.switchTimer !== null || !this.child) { this.watchLost(2_000); return }
        this.d.log?.('info', `The recording's sound device "${dev}" is listed again; trying it in a new part`)
        this.trying = true
        if (!this.newPart(dev)) { this.trying = false; this.watchLost(15_000) }
      }, () => this.watchLost(5_000))
    }, ms)
  }

  /** Round 166: the part trying the stopped microphone is recording with it: it is back. */
  private cameBack(): void {
    const dev = this.lostDevice ?? this.device
    this.trying = false
    this.endWatch()
    this.d.log?.('info', `The recording's sound device "${dev}" is back; the recording uses it again`)
    this.d.deviceLost?.(dev, dev, true)
  }

  private endWatch(): void {
    if (this.lostTimer !== null) this.cancelHandle(this.lostTimer)
    this.lostTimer = null
    this.lostDevice = null
    this.trying = false
  }

  private file = ''
  private startedAt = 0
  private clock(): number { return this.d.now?.() ?? Date.now() }
  private rec: RecordSettings | null = null
  private ffmpeg = ''

  private write(frame: Uint8Array): boolean {
    const c = this.before?.child ?? this.child
    if (!c || this.needDrain) return false
    if (!c.stdin.write(frame)) { this.needDrain = true; c.stdin.once('drain', () => { this.needDrain = false }) }
    return true
  }

  private micWatch = new MicWatch()
  private micEnd(): void { const e = this.micWatch.end(); if (e) this.tellMic(e) }
  private tellMic(e: MicSilence): void {
    if (e.silent) this.d.log?.('warn', `The recording has had no sound from the microphone "${e.device}" for ${e.sec} seconds (muted?)`)
    else if (e.heard) this.d.log?.('info', `The recording hears the microphone "${e.device}" again`)
    this.d.micSilent?.(e)
  }

  private onStderr(text: string): void {
    this.tail = (this.tail + redactKey(withoutMicLevels(text), '')).slice(-TAIL)
    for (const line of text.split(/[\r\n]+/)) {
      const mic = parseMicLevel(line)
      if (mic !== null && this.ownEncoder && this.device) for (const e of this.micWatch.feed(this.device, mic, this.clock())) this.tellMic(e)
      // A copy (Round 122) prints `size= time= bitrate= speed=` with no frame count: that is progress too.
      const c = parseProgress(line) ? null : parseSenderProgress(line)
      const p = c && c.timeSec > 0 ? { frame: 1, fps: 0, bitrateKbps: 0, speed: c.speed, dropped: 0, sizeKb: c.sizeKb } : parseProgress(line)
      if (p && !this.partOutput && this.trying) this.cameBack()
      if (p && p.frame > 0) { this.retire(); this.before?.end() }
      if (p) { this.partOutput = true; this.set({ type: 'progress', progress: p.sizeKb ? { ...p, sizeKb: p.sizeKb + this.kbBefore } : p, now: (this.d.now ?? Date.now)() }) }
    }
  }

  /** Round 169: how long each part became against how long it was the one being recorded, so a log shows where time is missing. */
  private notePart(child: ChildLike): void {
    const from = this.clock()
    let until = 0, first = 0, sec = 0
    child.stderr.on('data', (c) => {
      for (const l of c.toString('utf8').split(/[\r\n]+/)) { const p = parseSenderProgress(l); if (p && p.timeSec > 0) { sec = p.timeSec; if (!first) first = this.clock() - p.timeSec * 1000 } }
      if (this.child !== child && !until) until = this.clock()
    })
    child.on('exit', () => {
      const now = this.clock()
      const end = until || (this.stopping && this.stoppedAt > from ? this.stoppedAt : now)
      if (sec > 0) this.d.log?.('info', `Recording part: ${sec.toFixed(1)} s long; its first picture was in the file about ${((first - from) / 1000).toFixed(1)} s after its ffmpeg was started; in use for ${((end - from) / 1000).toFixed(1)} s; closing took ${((now - end) / 1000).toFixed(1)} s`)
    })
  }
  private onExit(child: ChildLike, code: number | null): void {
    if (this.child !== child) return
    // Round 165: the sound device stopped (unplugged) during a recording with its own encoder: the recording goes on in a new part
    // with the backup device, or none, instead of ending. A new part whose device would not open at all is dropped the same way.
    if (!this.stopping && this.ownEncoder && this.device && this.capture && soundDeviceFailed(this.tail) && (this.partOutput || this.parts.length > 1)) {
      const dev = this.device, b = this.d.backupAudioDevice?.() ?? ''
      const retry = this.trying && !this.partOutput // the stopped microphone is listed again but still does not open
      const next = b && b !== dev && b !== this.lostDevice ? b : ''
      if (!this.partOutput) { const dead = this.parts.pop(); if (dead) try { this.d.files?.remove(dead) } catch { /* nothing there */ } }
      this.trying = false
      if (retry) this.d.log?.('info', `The recording's sound device "${dev}" is listed again but did not open; going on with ${next ? `the backup "${next}"` : 'no device'} and trying again later`)
      else this.d.log?.('warn', `The recording's sound device "${dev}" ${this.partOutput ? 'stopped' : 'could not be opened'}; the recording goes on with ${next ? `the backup "${next}"` : 'no device'}`)
      // Round 166: a microphone that worked in this recording and stopped is watched, and used again when it is plugged back in.
      // One that never opened (a wrong choice) is not.
      const worked = this.partOutput
      const watch = worked || retry
      if (worked && this.lostDevice === null) this.lostDevice = dev
      this.child = null
      if (this.newPart(next, null)) {
        if (worked) this.d.deviceLost?.(this.lostDevice ?? dev, next, false)
        if (watch && this.lostDevice !== null) this.watchLost(retry ? 15_000 : 5_000)
        return
      }
    }
    this.cancelTimer()
    this.child = null
    this.teardown()
    // An ffmpeg older than 5.1 does not know -fps_mode: start again once with -vsync (the file is simply written again).
    if (!this.stopping && !this.retried && !this.legacyVsync && noFpsMode(this.tail) && this.rec) {
      this.legacyVsync = true; this.retried = true; this.tail = ''
      this.d.log?.('info', 'This ffmpeg is older than 5.1; recording again with -vsync')
      try { this.launch(this.ffmpeg, this.rec, this.file); return } catch { return }
    }
    this.set({ type: 'exit', stderr: this.tail, stopping: this.stopping })
    this.d.log?.(this.stopping ? 'info' : 'warn', `Recording ended (code ${code ?? 'none'})`)
    const wall = ((this.stopping && this.stoppedAt > this.startedAt ? this.stoppedAt : this.clock()) - this.startedAt) / 1000 // to Stop: closing the file is not recording
    if (this.parts.length > 1) { const parts = this.parts.slice(), closing = this.closing.slice(), file = this.file; this.parts = [file]; this.closing = []; void this.join(file, parts, closing, wall) }
    else this.checkSaved(this.file, wall)
  }

  /**
   * Round 165: joins the parts of a recording whose sound device changed into the file it was named (ffmpeg's concat, -c copy:
   * nothing is encoded again, an hour takes seconds). Until the joined file is complete nothing is removed; if joining fails, the
   * parts stay next to each other in the recordings folder and the log says so.
   */
  private async join(file: string, parts: string[], closing: Promise<void>[], wall: number): Promise<void> {
    await Promise.all(closing)
    const f = this.d.files
    const keep = (why: string): void => this.d.log?.('warn', `The recording is saved in ${parts.length} parts (${why}): ${parts.join(', ')}`)
    if (!f || !this.ffmpeg) return keep('they could not be joined here')
    const have = parts.filter((p) => (f.size(p) ?? 0) > 0)
    const list = `${file}.parts.txt`
    const out = joinedFileName(file)
    try { f.write(list, concatList(have)) } catch (e) { return keep(`the list could not be written: ${e instanceof Error ? e.message : String(e)}`) }
    this.d.log?.('info', `Joining the ${have.length} parts of the recording`)
    let c: ChildLike
    try { c = this.d.spawn(this.ffmpeg, ['-hide_banner', '-nostdin', '-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', list, '-map', '0', '-c', 'copy', '-f', 'matroska', out]) } catch (e) {
      try { f.remove(list) } catch { /* gone */ }
      return keep(`ffmpeg could not be started: ${e instanceof Error ? e.message : String(e)}`)
    }
    try { c.stdin.end() } catch { /* not needed */ }
    let err = ''
    c.stderr.on('data', (b) => { if (err.length < 4000) err += b.toString('utf8') })
    const code = await new Promise<number | null>((done) => { c.on('exit', (x) => done(x)); c.on('error', () => done(null)) })
    try { f.remove(list) } catch { /* gone */ }
    if (code !== 0 || (f.size(out) ?? 0) === 0) { try { f.remove(out) } catch { /* none */ } return keep(`joining failed${err ? `: ${err.trim().split('\n').pop()}` : ''}`) }
    try {
      for (const p of parts) { try { f.remove(p) } catch { /* already gone */ } }
      f.rename(out, file)
    } catch (e) { return keep(`the joined file could not replace the first part: ${e instanceof Error ? e.message : String(e)}; it is ${out}`) }
    this.d.log?.('info', `The ${have.length} parts of the recording were joined into ${file}`)
    this.checkSaved(file, wall)
  }

  /**
   * Round 141: reads the saved file back (ffmpeg -i, which only reads its header and index) and writes its real length in the log,
   * with a warning when it does not match the time it recorded (see savedFileProblem). Never changes the file.
   */
  private checkSaved(file: string, wallSec: number): void {
    if (!file || !this.ffmpeg || !this.d.exists(file)) return
    let out = ''
    let c: ChildLike
    try { c = this.d.spawn(this.ffmpeg, ['-hide_banner', '-nostdin', '-i', file]) } catch { return }
    try { c.stdin.end() } catch { /* not needed */ }
    c.stderr.on('data', (b) => { if (out.length < 20_000) out += b.toString('utf8') })
    c.on('error', () => { /* no check then */ })
    const kill = this.later(() => { try { c.kill('SIGKILL') } catch { /* gone */ } }, 10_000)
    c.on('exit', () => {
      this.cancelHandle(kill)
      const r = parseSavedFile(out)
      const problem = savedFileProblem(r, wallSec)
      if (problem) this.d.log?.('warn', `The saved recording looks wrong: ${problem}. Please send this log and the file's details (right-click > Properties > Details)`)
      else this.d.log?.('info', `The saved recording is ${r.durationSec!.toFixed(1)} s long (recorded for ${wallSec.toFixed(1)} s; ffmpeg needs a few seconds to begin)`)
    })
  }

  private teardown(): void {
    this.micEnd()
    this.before?.end()
    this.untap?.(); this.untap = null
    if (this.readyTimer !== null) { this.cancelHandle(this.readyTimer); this.readyTimer = null }
    this.preparing?.stop(); this.preparing = null
    if (this.quitTimer !== null) { this.cancelHandle(this.quitTimer); this.quitTimer = null }
    this.retired?.stop(); this.retired = null
    for (const h of this.leaving) h.stop()
    this.leaving = []
    this.keepUp = null
    if (this.paceTimer !== null) { this.cancelHandle(this.paceTimer); this.paceTimer = null }
    if (this.lineTimer !== null) { this.cancelHandle(this.lineTimer); this.lineTimer = null }
    this.pacer?.stop(); this.pacer = null
    this.capture?.stop(); this.capture = null
  }

  /** Ends the recording properly: closing the picture input lets ffmpeg finish the file; it is only forced if it takes too long. */
  stop(): void {
    if (!isRecording(this.status)) { if (this.status.state === 'error') this.set({ type: 'stop' }); return }
    this.stopping = true
    this.stoppedAt = this.clock()
    this.before?.end()
    if (this.switchTimer !== null) { this.cancelHandle(this.switchTimer); this.switchTimer = null; this.wantDevice = null }
    this.endWatch()
    this.set({ type: 'stop' })
    const c = this.child
    if (!c) { this.teardown(); this.set({ type: 'exit', stderr: '', stopping: true }); return }
    this.pacer?.stop()
    this.untap?.(); this.untap = null
    this.cancelTimer()
    this.finish(c)
    this.timer = this.later(() => {
      try { c.kill('SIGTERM') } catch { /* gone */ }
      this.timer = this.later(() => { try { c.kill('SIGKILL') } catch { /* gone */ } }, FORCE_MS)
    }, FINISH_MS)
  }

  dispose(): void { try { this.stop() } catch { /* shutting down */ } }
}
