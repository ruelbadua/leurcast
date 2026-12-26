import { micWait } from './liveSync'
import { MIC_METER } from './micWatch'
import { audioInputArgs, classifyFailure, type Platform, type Progress, type VideoEncoder } from './stream'
import { DEVICE_CLOCK_FILTER, LIMITER_FILTER } from './streamMix'

// Recording the live output to a file on this computer. Everything here is pure; the process handling is in main/recordController.ts.

export type RecordQuality = 'high' | 'standard' | 'small'
export interface RecordSettings {
  folder: string // '' = the "LeurCast Recordings" folder inside the Videos folder
  width: number
  height: number
  fps: number
  quality: RecordQuality
  encoder: VideoEncoder
  withStream?: boolean // Round 52 (Studio): record a backup whenever the stream is on (older settings: off)
  /**
   * Round 138: what Start recording saves. 'program' (the default, also for older settings): the encoded program that the stream,
   * OBS and vMix get (streaming settings' size and quality), with or without a stream. 'own': drawn and encoded a second time at
   * this recording's own size and quality (before Round 138 the only way).
   */
  source?: 'program' | 'own'
}
/** Round 138: whether Start recording saves the encoded program (see RecordSettings.source). */
export const recordsProgram = (r: RecordSettings): boolean => r.source !== 'own'
export const DEFAULT_RECORD: RecordSettings = { folder: '', width: 1920, height: 1080, fps: 30, quality: 'standard', encoder: 'libx264' }

export const QUALITY_LABEL: Record<RecordQuality, string> = { high: 'High (large files)', standard: 'Standard', small: 'Small files' }
const CRF: Record<RecordQuality, number> = { high: 19, standard: 23, small: 28 }

const int = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max

export function isRecordSettings(x: unknown): x is RecordSettings {
  if (typeof x !== 'object' || x === null) return false
  const r = x as Record<string, unknown>
  return typeof r.folder === 'string' && r.folder.length <= 400 && !/[\u0000-\u001f\u007f]/.test(r.folder) &&
    int(r.width, 320, 3840) && int(r.height, 180, 2160) && (r.width as number) % 2 === 0 && (r.height as number) % 2 === 0 && int(r.fps, 10, 60) &&
    (r.quality === 'high' || r.quality === 'standard' || r.quality === 'small') &&
    ['libx264', 'h264_nvenc', 'h264_qsv', 'h264_amf'].includes(r.encoder as string) && (r.withStream === undefined || typeof r.withStream === 'boolean') &&
    (r.source === undefined || r.source === 'program' || r.source === 'own')
}

/** LeurCast-2026-11-18-1030.mkv, or -2, -3… when that name is taken (two recordings in one minute). */
export function recordFileName(date: Date, taken: (name: string) => boolean): string {
  const p = (n: number): string => String(n).padStart(2, '0')
  const base = `LeurCast-${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}-${p(date.getHours())}${p(date.getMinutes())}`
  let name = `${base}.mkv`
  for (let i = 2; taken(name) && i < 1000; i++) name = `${base}-${i}.mkv`
  return name
}

export interface RecordOptions {
  /** Round 101: LeurCast's own sound (the videos it plays), 48 kHz stereo 32-bit float PCM (16-bit before Round 123) from this local port, mixed with the device. */
  appAudioPort?: number | null
  /** ffmpeg before 5.1 has no -fps_mode, only -vsync (see EncoderOptions.legacyVsync). */
  legacyVsync?: boolean
  /** Round 141: the audio device's delay for lip sync (StreamSettings.micDelayMs). */
  micDelayMs?: number
  /** Round 168: where the recording reads its pictures (its drawing process, tcp://127.0.0.1:port); stdin when absent. */
  videoInput?: string
  /** Round 168: pictures a second that are drawn, when fewer than the file has (a computer that cannot keep up): this part of the file has that many. */
  drawnFps?: number
}

/**
 * Matroska keeps everything recorded so far if the computer loses power or the app crashes; MP4 would not.
 *
 * Round 101 (user: "live presentations only record for a few seconds", "the timer shows over 2,000 minutes"): the recording now
 * runs on the same video clock as the stream (round 92). Frame n gets the time n / fps; the pictures are no longer stamped with the
 * moment ffmpeg read them, which turned every hold-up into a frozen or skipped stretch. The sound is put on its own continuous
 * timeline from zero (aresample async), so whatever times the sound card reports, the file starts at 0 and lasts as long as the
 * recording. And -shortest ends the file when the picture ends: closing the picture input (Stop) now finishes the file properly.
 * Before, the sound input never ended, so ffmpeg kept going until LeurCast had to kill it after 10 s, and on Windows a killed
 * ffmpeg never writes the file's length and index: players then showed a nonsense length and played only the first seconds.
 */
export function buildRecordArgs(rec: RecordSettings, audioDevice: string, platform: Platform, outFile: string, o: RecordOptions = {}): string[] {
  const crf = CRF[rec.quality]
  const video = rec.encoder === 'libx264'
    ? ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', String(crf)]
    : rec.encoder === 'h264_nvenc' ? ['-c:v', 'h264_nvenc', '-preset', 'p4', '-rc', 'vbr', '-cq', String(crf + 3)]
      : rec.encoder === 'h264_qsv' ? ['-c:v', 'h264_qsv', '-global_quality', String(crf)]
        : ['-c:v', 'h264_amf', '-quality', 'balanced', '-rc', 'cqp', '-qp_i', String(crf), '-qp_p', String(crf)]
  // Round 169: LeurCast's own sound and picture are raw, their format is given here: nothing to find out. ffmpeg still listened to the
  // sound for over a second before it opened the picture (measured: 1.08 s, now 0.04 s): every part began with its picture that far ahead.
  const known = ['-probesize', '32', '-analyzeduration', '0']
  const app = o.appAudioPort ? ['-thread_queue_size', '512', ...known, '-f', 'f32le', '-ar', '48000', '-ac', '2', '-i', `tcp://127.0.0.1:${o.appAudioPort}`] : []
  const device = !!audioDevice
  const inputs = device ? [...audioInputArgs(audioDevice, platform), ...app] : app.length ? app : audioInputArgs('', platform)
  // The sound card's own timestamps are replaced by one continuous timeline from 0; a real gap is filled with silence.
  // Round 178: a microphone's clock is followed as the stream does it (DEVICE_CLOCK_FILTER). It was at most one sample a second, 0.002%:
  // a device off by more slid away from the picture by up to 0.1 s, jumped back, and slid again (110 ppm: once every 15 minutes).
  const even = (how: string): string => `${how}:first_pts=0,aformat=channel_layouts=stereo`
  const fix = even(device ? DEVICE_CLOCK_FILTER : 'aresample=async=1'), appFix = even('aresample=async=1')
  // Round 141: the microphone delay of the streaming settings (lip sync), on the device's sound only.
  // Round 178: and as long as LeurCast's own sound waits before its place on the timeline (liveSync.ts).
  const late = device ? micWait(o.micDelayMs ?? 0, app.length > 0) : 0
  const wait = late > 0 ? `,adelay=${late}:all=1` : ''
  const limit = `,${LIMITER_FILTER}` // alimiter is in every ffmpeg LeurCast supports (4.x and later)
  const filter = device && app.length
    ? `[0:a]${MIC_METER},${fix}${wait}[mic];[1:a]${appFix}[app];[mic][app]amix=inputs=2:duration=first:dropout_transition=0,volume=2${limit}[aout]`
    : `[0:a]${device ? `${MIC_METER},` : ''}${fix}${wait}${device || app.length ? limit : ''}[aout]` // Round 123: LeurCast's own sound alone is limited too
  return [
    '-hide_banner', '-loglevel', 'info', '-stats_period', '2', '-y',
    // Round 168: the sound first, the picture last. ffmpeg opens its inputs one after the other, and a microphone can take a second or
    // two: opened after the picture, the picture's time began that much before the sound's (measured: 1.7 s ahead of it).
    ...inputs,
    // 16 pictures may wait in ffmpeg, as for the stream (64 before: 500 MB at 1080p, and seconds to work through when it is slow).
    '-thread_queue_size', '16', ...known,
    '-f', 'rawvideo', '-pix_fmt', 'bgra', '-video_size', `${rec.width}x${rec.height}`, '-framerate', String(o.drawnFps ?? rec.fps), '-i', o.videoInput ?? 'pipe:0',
    '-filter_complex', filter, '-map', `${device && app.length ? 2 : 1}:v:0`, '-map', '[aout]',
    ...video, '-pix_fmt', 'yuv420p', '-r', String(o.drawnFps ?? rec.fps), o.legacyVsync ? '-vsync' : '-fps_mode', 'cfr',
    '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2',
    '-shortest', '-f', 'matroska', outFile
  ]
}

/**
 * Round 165: the next part of a recording whose sound device changed while it ran (LeurCast-…-1030.mkv → LeurCast-…-1030.part2.mkv).
 * The parts are joined into the first name when the recording stops.
 */
export const partFileName = (file: string, n: number): string => `${file.replace(/\.mkv$/i, '')}.part${n}.mkv`
/** Round 173: the program saved beside an own-size recording for its first two minutes. */
export const spareFileName = (file: string, n: number): string => `${file.replace(/\.mkv$/i, '')}.program${n > 1 ? n : ''}.mkv`
/** Round 165: where the joined recording is written before it replaces the first part. */
export const joinedFileName = (file: string): string => `${file.replace(/\.mkv$/i, '')}.joined.mkv`
/** Round 165: ffmpeg's concat list for the parts (a ' in a folder name is written as '\'' as the concat format asks). */
export const concatList = (parts: readonly string[]): string => parts.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n') + '\n'

/**
 * Round 122: the backup recording during a stream saves the stream's own encoded picture and sound (MPEG-TS from LeurCast's
 * stream encoder) into the file unchanged (-c copy), as OBS does when it records with the stream's encoder. Nothing is drawn or
 * encoded a second time, so the computer does the work of one stream, not of a stream and a recording.
 */
export function buildCopyRecordArgs(outFile: string): string[] {
  return [
    '-hide_banner', '-loglevel', 'info', '-stats_period', '2', '-y',
    '-f', 'mpegts', '-i', 'pipe:0',
    '-map', '0:v:0?', '-map', '0:a:0?', '-c', 'copy',
    '-f', 'matroska', outFile
  ]
}

/**
 * Round 141: what ffmpeg says a saved file is (`ffmpeg -i file`, no output): its length, its start, and each stream's start, in
 * seconds. Used to check a recording right after it is saved.
 */
export function parseSavedFile(stderr: string): { durationSec: number | null; startSec: number | null } {
  const m = /Duration:\s*(\d+):(\d\d):(\d\d(?:\.\d+)?)(?:,\s*start:\s*(-?[\d.]+))?/.exec(stderr)
  if (!m) return { durationSec: null, startSec: null }
  return { durationSec: Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]), startSec: m[4] !== undefined ? Number(m[4]) : null }
}

/**
 * Round 141: does a saved recording's length match the time it was recording? A user saw "26,113 minutes" for a few seconds'
 * recording. A file a little shorter is normal (ffmpeg needs a few seconds to begin); far longer, or starting far from zero, means
 * a timestamp in it is wrong, which players show as a huge length and a seek bar that does not work.
 */
export function savedFileProblem(o: { durationSec: number | null; startSec: number | null }, wallSec: number): string | null {
  if (o.durationSec === null) return 'ffmpeg could not read the saved file'
  if (o.durationSec > wallSec * 1.5 + 30) return `it says it is ${fmtLen(o.durationSec)} long, but it recorded for ${fmtLen(wallSec)}`
  // Round 168: a church PC saved 319.6 s of a 662.2 s recording, and the log called it normal.
  if (o.durationSec < wallSec * 0.95 - 10) return `it is only ${fmtLen(o.durationSec)} long, but it recorded for ${fmtLen(wallSec)}: this computer could not keep up`
  if (o.startSec !== null && Math.abs(o.startSec) > 30) return `its timestamps start at ${fmtLen(o.startSec)} instead of 0`
  return null
}
const fmtLen = (s: number): string => (Math.abs(s) >= 3600 ? `${(s / 3600).toFixed(1)} h` : Math.abs(s) >= 120 ? `${(s / 60).toFixed(1)} min` : `${s.toFixed(1)} s`)

/**
 * Notices a recording whose encoder really cannot take the pictures: told every 5 s how late the latest picture went out and how many
 * were given up (FrameClock). True when they were LATE_MS late or more twice in a row without getting better. A hold-up that is made
 * up again (a microphone opening) is not that.
 * Round 169: Round 168 looked at the number of pictures ffmpeg reported in the file instead. On a church PC that number ran behind
 * although every picture was taken on time (waits 0, lost 0), and a healthy recording went from 30 to 10 pictures a second.
 */
export const LATE_MS = 1500
export class KeepUpWatch {
  private before = Infinity
  window(lateMs: number, lost: number): boolean {
    const slow = lateMs >= LATE_MS && (lost > 0 || lateMs >= this.before - 300) && this.before !== Infinity && this.before >= LATE_MS
    this.before = lateMs
    return slow
  }
}
/** Round 168: the next lower number of drawn pictures a second (half, then a third of the recording's), or null when there is none. */
export function slowerFps(fps: number, drawn: number): number | null {
  const next = [Math.floor(fps / 2), Math.floor(fps / 3)].find((n) => n < drawn && n >= 5)
  return next ?? null
}

/** A rough size for the warning before a long recording, in megabytes per minute. */
export function megabytesPerMinute(rec: RecordSettings): number {
  const base = rec.height >= 1080 ? 55 : rec.height >= 720 ? 28 : 14 // standard quality at 30 fps
  const q = rec.quality === 'high' ? 1.8 : rec.quality === 'small' ? 0.55 : 1
  return Math.round(base * q * (rec.fps / 30))
}
export const MIN_FREE_BYTES = 1024 ** 3 // 1 GB: refuse to start with less than this free

// ---------- Status ----------
export interface RecordStatus {
  state: 'idle' | 'starting' | 'recording' | 'stopping' | 'error'
  file: string | null // the file being written, or the last one that was saved
  startedAt: number | null
  sizeKb: number
  message: string | null
}
export const initialRecord: RecordStatus = { state: 'idle', file: null, startedAt: null, sizeKb: 0, message: null }
export const isRecording = (s: RecordStatus): boolean => s.state === 'starting' || s.state === 'recording' || s.state === 'stopping'

export type RecordEvent =
  | { type: 'start'; file: string }
  | { type: 'file'; file: string }
  | { type: 'progress'; progress: Progress; now: number }
  | { type: 'stop' }
  | { type: 'exit'; stderr: string; stopping: boolean }
  | { type: 'fail'; message: string }

export function reduceRecord(s: RecordStatus, e: RecordEvent): RecordStatus {
  switch (e.type) {
    case 'start': return isRecording(s) ? s : { ...initialRecord, state: 'starting', file: e.file }
    // Round 170: the recording goes on in another file (its timer goes on too)
    case 'file': return isRecording(s) ? { ...s, file: e.file } : s
    case 'progress':
      if (s.state !== 'starting' && s.state !== 'recording') return s
      if (e.progress.frame < 1) return s
      return { ...s, state: 'recording', startedAt: s.startedAt ?? e.now, sizeKb: e.progress.sizeKb || s.sizeKb }
    case 'stop': return s.state === 'idle' || s.state === 'error' ? { ...s, state: 'idle', message: null } : { ...s, state: 'stopping' }
    case 'fail': return { ...initialRecord, file: s.file, state: 'error', message: e.message }
    case 'exit': {
      if (s.state === 'idle' || s.state === 'error') return s
      if (e.stopping || s.state === 'stopping') return { ...s, state: 'idle', message: null }
      // It stopped by itself. What was recorded so far is still in the file.
      const f = classifyFailure(e.stderr)
      const generic = f.message === 'The stream stopped unexpectedly.'
      return { ...s, state: 'error', message: `${generic ? 'The recording stopped unexpectedly.' : f.message} What was recorded up to then is saved.` }
    }
  }
}

/**
 * Round 52 (Studio): a backup recording that follows the stream. When the stream starts, a recording starts too (unless one is
 * already running, which is then left alone); when the stream ends, only the recording this started is stopped.
 */
export function backupStep(was: boolean, now: boolean, o: { enabled: boolean; licensed: boolean; recording: boolean; ours: boolean }): 'start' | 'stop' | null {
  if (!was && now) return o.enabled && o.licensed && !o.recording ? 'start' : null
  if (was && !now) return o.ours && o.recording ? 'stop' : null
  return null
}
