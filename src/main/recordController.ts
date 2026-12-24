import { FrameClock, noFpsMode, parseProgress, parseSenderProgress, redactKey, type Pacer } from '@shared/stream'
import { MIN_FREE_BYTES, parseSavedFile, savedFileProblem, buildCopyRecordArgs, buildRecordArgs, initialRecord, isRecording, recordFileName, reduceRecord, type RecordEvent, type RecordSettings, type RecordStatus } from '@shared/record'
import type { Platform } from '@shared/stream'
import type { CaptureHandle, ChildLike } from './streamController'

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
  /** Round 101: LeurCast's own sound (the videos it plays) for the recording: its local port (null: none) and where its samples go. */
  appAudio?: { port(): number | null; push(samples: Float32Array): void }
  emit(s: RecordStatus): void
  now?: () => number
  schedule?: (fn: () => void, ms: number) => unknown
  cancel?: (handle: unknown) => void
  log?: (level: 'info' | 'warn' | 'error', message: string) => void
  pacer?: (fps: number, write: (f: Uint8Array) => boolean) => Pacer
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
  constructor(private d: RecordDeps) {}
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
    this.d.log?.('info', `Recording started: ${file}`)
  }

  /** Starts ffmpeg and the picture feed for `file` (again with -vsync when this ffmpeg turned out to be older than 5.1). */
  private launch(ffmpeg: string, rec: RecordSettings, file: string): void {
    this.ownEncoder = false
    if (this.source && this.launchCopy(ffmpeg, rec, file, this.source)) return
    this.ownEncoder = true
    let child: ChildLike
    const port = this.d.appAudio?.port() ?? null
    try {
      child = this.d.spawn(ffmpeg, buildRecordArgs(rec, this.d.audioDevice(), this.d.platform, file, { appAudioPort: port, legacyVsync: this.legacyVsync, micDelayMs: this.d.micDelayMs?.() ?? 0 }))
    } catch (e) {
      this.set({ type: 'fail', message: `ffmpeg could not be started: ${e instanceof Error ? e.message : String(e)}` })
      throw new Error(this.status.message ?? 'ffmpeg could not be started')
    }
    this.child = child
    this.needDrain = false
    // Round 101: the stream's video clock (round 92): exactly fps frames a second, each the newest picture, frame n at n / fps.
    this.pacer = (this.d.pacer ?? ((fps, write) => new FrameClock(fps, write)))(rec.fps, (f) => this.write(f))
    const audio = port !== null ? this.d.appAudio : undefined
    this.capture = this.d.startCapture(rec.width, rec.height, rec.fps, (f) => this.pacer?.push(f), audio ? (a) => audio.push(a) : undefined)
    child.stdin.on('error', () => { /* the exit handler reports the real reason */ })
    child.stderr.on('data', (c) => this.onStderr(c.toString('utf8')))
    child.on('error', (e) => { this.tail += `\n${e.message}`; this.onExit(child, null) })
    child.on('exit', (code) => this.onExit(child, code))
    this.pacer.start()
    this.file = file
    this.rec = rec
    this.ffmpeg = ffmpeg
    this.startedAt = this.clock()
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
  private file = ''
  private startedAt = 0
  private clock(): number { return this.d.now?.() ?? Date.now() }
  private rec: RecordSettings | null = null
  private ffmpeg = ''

  private write(frame: Uint8Array): boolean {
    const c = this.child
    if (!c || this.needDrain) return false
    if (!c.stdin.write(frame)) { this.needDrain = true; c.stdin.once('drain', () => { this.needDrain = false }) }
    return true
  }

  private onStderr(text: string): void {
    this.tail = (this.tail + redactKey(text, '')).slice(-TAIL)
    for (const line of text.split(/[\r\n]+/)) {
      // A copy (Round 122) prints `size= time= bitrate= speed=` with no frame count: that is progress too.
      const c = parseProgress(line) ? null : parseSenderProgress(line)
      const p = c && c.timeSec > 0 ? { frame: 1, fps: 0, bitrateKbps: 0, speed: c.speed, dropped: 0, sizeKb: c.sizeKb } : parseProgress(line)
      if (p) this.set({ type: 'progress', progress: p, now: (this.d.now ?? Date.now)() })
    }
  }

  private onExit(child: ChildLike, code: number | null): void {
    if (this.child !== child) return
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
    this.checkSaved(this.file, (this.clock() - this.startedAt) / 1000)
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
    this.untap?.(); this.untap = null
    this.pacer?.stop(); this.pacer = null
    this.capture?.stop(); this.capture = null
  }

  /** Ends the recording properly: closing the picture input lets ffmpeg finish the file; it is only forced if it takes too long. */
  stop(): void {
    if (!isRecording(this.status)) { if (this.status.state === 'error') this.set({ type: 'stop' }); return }
    this.stopping = true
    this.set({ type: 'stop' })
    const c = this.child
    if (!c) { this.teardown(); this.set({ type: 'exit', stderr: '', stopping: true }); return }
    this.pacer?.stop()
    this.untap?.(); this.untap = null
    try { c.stdin.end() } catch { /* already closed */ }
    this.timer = this.later(() => {
      try { c.kill('SIGTERM') } catch { /* gone */ }
      this.timer = this.later(() => { try { c.kill('SIGKILL') } catch { /* gone */ } }, FORCE_MS)
    }, FINISH_MS)
  }

  dispose(): void { try { this.stop() } catch { /* shutting down */ } }
}
