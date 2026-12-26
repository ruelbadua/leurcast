import { MIC_METER } from './micWatch'
import type { AudioBinState } from './audioBin'
import type { MediaState } from './types'

/**
 * Round 55: the stream's sound mixer. Three sources, each with its own level and mute, as a small desk would have:
 *
 * - **mic**: the audio device chosen in the streaming settings (the sound desk's output, or a microphone). Mixed by ffmpeg.
 * - **video**: the sound of videos LeurCast plays. Played by the hidden page that draws the stream and handed over as PCM.
 * - **music**: background music (the audio playlist and audio files from the media bar). Played by the same hidden page.
 * - **camera** (Round 56): the microphone built into the camera shown on the stream, found by itself. Off by default.
 *
 * The video and music levels are applied inside the hidden page, so they change at once while live. The mic level is part of the
 * encoder's command line; changing it while live restarts the encoder on the same timeline (about a second, the connections stay).
 */

export interface MixLevel { db: number; muted: boolean }
export interface StreamMix { mic: MixLevel; video: MixLevel; music: MixLevel; camera?: MixLevel }
/** The mix with every channel (settings saved before Round 56 have no camera channel). */
export type FullMix = Required<StreamMix>
export type MixSource = keyof StreamMix
export const MIX_SOURCES: MixSource[] = ['mic', 'video', 'music', 'camera']
const REQUIRED: MixSource[] = ['mic', 'video', 'music']

export const MIX_MIN_DB = -30
export const MIX_MAX_DB = 12

/**
 * Background music is off by default: many songs played before a service are not covered for streaming (a church's streaming
 * licence covers congregational songs, not recorded tracks), and services such as YouTube mute or block a stream for them.
 */
export const DEFAULT_MIX: FullMix = { mic: { db: 0, muted: false }, video: { db: 0, muted: false }, music: { db: -6, muted: true }, camera: { db: 0, muted: true } }

export function isMixLevel(x: unknown): x is MixLevel {
  if (typeof x !== 'object' || x === null) return false
  const l = x as Record<string, unknown>
  return typeof l.db === 'number' && Number.isInteger(l.db) && l.db >= MIX_MIN_DB && l.db <= MIX_MAX_DB && typeof l.muted === 'boolean'
}

export function isStreamMix(x: unknown): x is StreamMix {
  if (typeof x !== 'object' || x === null) return false
  const m = x as Record<string, unknown>
  return REQUIRED.every((k) => isMixLevel(m[k])) && (m.camera === undefined || isMixLevel(m.camera)) && Object.keys(m).every((k) => (MIX_SOURCES as string[]).includes(k))
}

/** The mix in use: saved levels, or the defaults (an older "leave video sound out" choice becomes a muted video channel). */
export function mixOf(s: { mix?: StreamMix; appAudio?: boolean }): FullMix {
  if (s.mix && isStreamMix(s.mix)) return { ...s.mix, camera: s.mix.camera ?? DEFAULT_MIX.camera }
  return { ...DEFAULT_MIX, video: { ...DEFAULT_MIX.video, muted: s.appAudio === false } }
}

/** A level as a multiplier (0 when muted). */
export const gainOf = (l: MixLevel): number => (l.muted ? 0 : Math.round(10 ** (l.db / 20) * 10000) / 10000)

/** One step of the level control, kept within its range. */
export const clampDb = (db: number): number => Math.max(MIX_MIN_DB, Math.min(MIX_MAX_DB, Math.round(db)))

/** True when the hidden page has anything to hand over (otherwise the encoder needs no sound port at all). */
export const pageSoundWanted = (m: StreamMix): boolean => !m.video.muted || !m.music.muted || (m.camera !== undefined && !m.camera.muted)

/** "+3 dB", "0 dB", "−6 dB" or "Off". */
export const levelText = (l: MixLevel): string => (l.muted ? 'Off' : l.db === 0 ? '0 dB' : l.db > 0 ? `+${l.db} dB` : `−${-l.db} dB`)

// ---------- the music the hidden page plays

/** A track the hidden page plays into the stream, following the player in the room. */
export interface BrowserMusic {
  key: 'playlist' | 'media'
  assetId: number
  token: number // changes when the track is started again
  playing: boolean
  positionMs: number
  at: number
  volume: number // 0..1: the room player's own volume and mute (the stream's music level is applied on top)
  fadeMs: number // > 0 while it fades out
  loop: boolean
  seek: number // Round 176: changes when the operator jumps to another place in the track
  duck: number // Round 176: 0..1, below 1 while the music makes room for a video heard on the stream
  duckMs: number // how long the change to and from that takes
}

/** Round 176: whether a video with sound is heard on the stream now: its own video, or the audience screen's when it follows that. */
export function videoHeardOnStream(videoMuted: boolean, own: { media?: { playing: boolean } | null } | null | undefined, room: MediaState | null | undefined): boolean {
  if (videoMuted) return false
  if (own) return own.media?.playing === true
  return !!room?.asset && room.asset.kind === 'video' && room.status === 'playing' && !room.muted && room.volume > 0
}

/** What the stream page should play, from the audio playlist player and the media bar (an audio file shown there). */
export function browserMusicOf(audio: AudioBinState | null | undefined, media: MediaState | null | undefined, now = Date.now(), room: { duck: number; duckMs: number } = { duck: 1, duckMs: 0 }): BrowserMusic[] {
  const out: BrowserMusic[] = []
  const t = audio && audio.index >= 0 ? audio.queue[audio.index] : null
  if (audio && t && audio.status !== 'stopped') {
    out.push({
      key: 'playlist', assetId: t.id, token: audio.trackToken, playing: audio.status === 'playing' || audio.status === 'fading',
      positionMs: Math.round(audio.positionMs), at: now, volume: audio.muted ? 0 : audio.volume, fadeMs: audio.status === 'fading' ? audio.fadeOutMs : 0, loop: audio.loop === 'one', seek: audio.seek?.token ?? 0, ...room
    })
  }
  if (media?.asset && media.asset.kind === 'audio' && media.status !== 'error') {
    out.push({
      key: 'media', assetId: media.asset.id, token: media.seek?.token ?? 0, playing: media.playing && media.status !== 'ended',
      positionMs: Math.round(media.positionMs), at: now, volume: media.muted ? 0 : media.volume, fadeMs: 0, loop: media.loop, seek: 0, duck: 1, duckMs: 0
    })
  }
  return out
}

/** What must change on the stream page (the position is left out: the page follows the track by itself once it plays). */
export const musicSignature = (list: BrowserMusic[]): string =>
  list.map((m) => `${m.key}:${m.assetId}:${m.token}:${m.playing}:${Math.round(m.volume * 100)}:${m.fadeMs}:${m.loop}:${m.seek}:${m.duck}`).join('|')

// ---------- the encoder's sound

export interface AudioPlan {
  /** -filter_complex graph, or null when the sound needs no filter. */
  filter: string | null
  /** The -map for the sound. */
  map: string
}

/**
 * How the encoder builds its sound. Inputs: 0 is the picture, then the audio device (when there is one), then LeurCast's own
 * sound (when the page hands any over). A level meter is added at the end: ten readings a second of the loudest moment, which
 * the controller reads from ffmpeg's log (see parseMeter), so the operator sees what viewers hear.
 */
export function audioPlan(o: { device: boolean; page: boolean; micGain: number; meter?: boolean; limiter?: boolean; micDelayMs?: number }): AudioPlan {
  // Round 141: the audio device's sound waits micDelayMs (adelay, after the device's clock is evened out), so the microphone meets
  // the camera's picture, which reaches the stream later than the sound (a USB camera's own delay, typically 100-250 ms). Like
  // OBS's Sync Offset. Only the device's branch: LeurCast's video sound keeps its own timing.
  const wait = o.micDelayMs && o.micDelayMs > 0 ? `,adelay=${Math.round(o.micDelayMs)}:all=1` : ''
  const meter = o.meter === false ? '' : `,${METER_FILTER}`
  const mic = o.meter === false ? '' : `${MIC_METER},` // Round 171: the device's own sound, whatever else plays (see micWatch.ts)
  // Round 101: a mix of the room sound (up to +12 dB in the mixer) and the video sound can go over full scale, which is heard as
  // harsh distortion. A fast look-ahead limiter catches only those peaks (just under full scale; auto level off, so nothing else is
  // made louder or quieter). It needs ffmpeg 4.4 or newer for "level", so it is left out for an ffmpeg older than 5.1.
  const limit = o.limiter === false ? '' : `,${LIMITER_FILTER}`
  if (o.device && o.page) {
    // Round 134: the device's clock is evened out on its own branch, and LeurCast's sound comes first, so the mix keeps LeurCast's
    // timeline (counted in samples, the same timeline as the pictures). Before, the device's timestamps ran the whole mix: a jump in
    // them as the device started (tested: 0.3 s) was filled with silence before everything, which put all of LeurCast's sound, the
    // video's included, that much behind its picture for the whole stream (the user's recordings: a steady 0.27 and 0.44 s).
    return { filter: `[1:a]${mic}volume=${o.micGain},aformat=channel_layouts=stereo,${DEVICE_CLOCK_FILTER}${wait}[mic];[2:a][mic]amix=inputs=2:duration=first:dropout_transition=0,volume=2${limit}${meter}[aout]`, map: '[aout]' }
  }
  if (o.device) return { filter: `[1:a]${mic}volume=${o.micGain},aformat=channel_layouts=stereo,${DEVICE_CLOCK_FILTER}${wait}${limit}${meter}[aout]`, map: '[aout]' }
  // Only LeurCast's sound, or silence: still measured, so a muted mix shows as silent. Round 123: LeurCast's sound alone (a video or
  // a song in the stream) gets the limiter too. It had none, and the 16-bit hand-over cut every peak over full scale off flat.
  return { filter: `[1:a]${o.page ? limit.slice(1) || 'anull' : 'anull'}${meter}[aout]`, map: '[aout]' }
}

/**
 * Round 125: the crinkle heard on YouTube but not in the recording. An audio device (DirectShow on Windows) stamps its sound with
 * the computer's clock as it arrives, not by counting samples, so the encoded sound's timestamps were uneven: measured with a
 * device-like input, many AAC frames shared a timestamp and others jumped up to 70 ms (each frame is 21.3 ms long). A player of the
 * recording plays the frames one after another and ignores this; YouTube places each frame at its timestamp, which cut and
 * overlapped the sound every few frames (about 800 clicks in 20 s of a test tone placed that way). This turns the device's sound
 * into one even run of samples on the same timeline: timestamps exactly 1024 samples apart. It follows the device's clock against the
 * computer's by stretching or squeezing by at most 48 samples a second (0.1%, a pitch change nobody hears; real sound cards are off
 * by well under that), resampling all the time (flags=res) so starting a correction never cuts the sound. Fills or trims only past
 * 0.1 s, which a working device never reaches.
 */
export const DEVICE_CLOCK_FILTER = 'aresample=async=48:flags=res'

/**
 * Round 101: catches only the peaks (5 ms look-ahead, 50 ms release); "level" off, so the loudness is left alone. Round 123: at
 * -2 dBFS (0.794) instead of -0.2: AAC decoding overshoots a peak near full scale (the user's recording peaked at +0.7 dB), which
 * players clip. Measured on the user's own (very loud) music through ffmpeg's AAC at 160 kb/s: limited at -1 dBFS it still
 * decoded to 1.017 (16 samples over 0.95); at -2 dBFS to 0.898 (none). -2 dBTP is the AES TD1004 advice for codecs under 256 kb/s.
 */
export const LIMITER_FILTER = 'alimiter=limit=0.794:attack=5:release=50:level=0'

// Round 95: the meter groups the stream's sound into 1024-sample pieces (21 ms, one AAC frame), not 4800 (100 ms). ffmpeg 7+ lets the
// picture run at most 100 ms ahead of the sound, so 100 ms pieces made it take the pictures in batches 8–10 times a second, and the
// stream showed about 8 new pictures a second. (A side branch for the meter kept ffmpeg from ending when its output did.)
const METER_FILTER = 'asetnsamples=n=1024:p=0,astats=metadata=1:reset=1:measure_perchannel=none:measure_overall=Peak_level,ametadata=mode=print:key=lavfi.astats.Overall.Peak_level'

/** A meter reading from one line of ffmpeg's log, in dBFS (-Infinity for digital silence), or null for any other line. */
export function parseMeter(line: string): number | null {
  const m = /lavfi\.astats\.Overall\.Peak_level=(-?inf|-?\d+(?:\.\d+)?)/i.exec(line)
  if (!m) return null
  return /inf/i.test(m[1]) ? (m[1].startsWith('-') ? -Infinity : 0) : Math.min(0, Number(m[1]))
}

/** Quieter than this counts as silence (a live room's microphone is never this quiet). */
export const SILENCE_DB = -60
/** Seconds of silence while live before the operator is warned. */
export const SILENCE_WARN_SEC = 20

/**
 * Follows the meter: the loudest reading of the last half second (what a meter shows), and how long the stream has been silent.
 * `warn` is true once when the silence has lasted SILENCE_WARN_SEC; `back` is true once when sound returns after a warning.
 */
export class LevelWatch {
  private silentSince: number | null = null
  private warned = false
  private recent: { at: number; db: number }[] = []

  feed(db: number, now: number): { warn: boolean; back: boolean } {
    this.recent.push({ at: now, db })
    while (this.recent.length && now - this.recent[0].at > 500) this.recent.shift()
    if (db < SILENCE_DB) {
      if (this.silentSince === null) this.silentSince = now
      if (!this.warned && now - this.silentSince >= SILENCE_WARN_SEC * 1000) { this.warned = true; return { warn: true, back: false } }
      return { warn: false, back: false }
    }
    this.silentSince = null
    if (this.warned) { this.warned = false; return { warn: false, back: true } }
    return { warn: false, back: false }
  }

  /** The level to show, in whole dB (null before any reading; -99 for silence). */
  get peak(): number | null {
    if (!this.recent.length) return null
    const p = Math.max(...this.recent.map((r) => r.db))
    return Number.isFinite(p) ? Math.round(p) : -99
  }

  silentSec(now: number): number { return this.silentSince === null ? 0 : Math.floor((now - this.silentSince) / 1000) }

  reset(): void { this.silentSince = null; this.warned = false; this.recent = [] }
}
