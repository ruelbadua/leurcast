import { audioInputArgs, classifyFailure, type Platform, type Progress, type VideoEncoder } from './stream'
import { LIMITER_FILTER } from './streamMix'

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
  const app = o.appAudioPort ? ['-thread_queue_size', '512', '-f', 'f32le', '-ar', '48000', '-ac', '2', '-i', `tcp://127.0.0.1:${o.appAudioPort}`] : []
  const device = !!audioDevice
  const inputs = device ? [...audioInputArgs(audioDevice, platform), ...app] : app.length ? app : audioInputArgs('', platform)
  // The sound card's own timestamps are replaced by one continuous timeline from 0; small drift is evened out by stretching the
  // sound by at most one sample a second (inaudible), a real gap is filled with silence.
  const fix = 'aresample=async=1:first_pts=0,aformat=channel_layouts=stereo'
  const limit = `,${LIMITER_FILTER}` // alimiter is in every ffmpeg LeurCast supports (4.x and later)
  const filter = device && app.length
    ? `[1:a]${fix}[mic];[2:a]${fix}[app];[mic][app]amix=inputs=2:duration=first:dropout_transition=0,volume=2${limit}[aout]`
    : `[1:a]${fix}${device || app.length ? limit : ''}[aout]` // Round 123: LeurCast's own sound alone is limited too
  return [
    '-hide_banner', '-loglevel', 'info', '-stats_period', '2', '-y',
    '-thread_queue_size', '64',
    '-f', 'rawvideo', '-pix_fmt', 'bgra', '-video_size', `${rec.width}x${rec.height}`, '-framerate', String(rec.fps), '-i', 'pipe:0',
    ...inputs,
    '-filter_complex', filter, '-map', '0:v:0', '-map', '[aout]',
    ...video, '-pix_fmt', 'yuv420p', '-r', String(rec.fps), o.legacyVsync ? '-vsync' : '-fps_mode', 'cfr',
    '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2',
    '-shortest', '-f', 'matroska', outFile
  ]
}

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
  | { type: 'progress'; progress: Progress; now: number }
  | { type: 'stop' }
  | { type: 'exit'; stderr: string; stopping: boolean }
  | { type: 'fail'; message: string }

export function reduceRecord(s: RecordStatus, e: RecordEvent): RecordStatus {
  switch (e.type) {
    case 'start': return isRecording(s) ? s : { ...initialRecord, state: 'starting', file: e.file }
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
