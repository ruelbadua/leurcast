// Live streaming to an RTMP(S) ingest (YouTube, Facebook, Twitch, Resi or any other service that gives you an RTMP address).
// Everything here is pure so it can be tested without ffmpeg, a network, or a stream key.

import { MIN_MIC_DELAY_MS, micWait } from './liveSync'
export type StreamPresetId = 'youtube' | 'facebook' | 'twitch' | 'resi' | 'srt' | 'custom'
export type VideoEncoder = 'libx264' | 'h264_nvenc' | 'h264_qsv' | 'h264_amf'
/**
 * Round 93: 'auto' picks a graphics-card encoder that really works on this computer (tested with a short encode at the start of
 * the stream), as OBS's "Hardware (if available)": the processor is then free to draw the stream. Otherwise software x264.
 */
export type StreamEncoder = VideoEncoder | 'auto'
/** The encoder a setting means when nothing has been tested ('auto' falls back to software). */
export const concreteEncoder = (e: StreamEncoder): VideoEncoder => (e === 'auto' ? 'libx264' : e)
/** Graphics-card encoders worth trying on this system, most capable first. */
export function hardwareEncoders(platform: Platform): VideoEncoder[] {
  return platform === 'win32' ? ['h264_nvenc', 'h264_qsv', 'h264_amf'] : platform === 'linux' ? ['h264_nvenc', 'h264_qsv'] : []
}
/** A short test encode: exits with 0 only when the encoder really works on this computer (driver and card included). */
export function encoderProbeArgs(encoder: VideoEncoder): string[] {
  return ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=black:s=640x360:r=30', '-t', '0.3', '-pix_fmt', 'yuv420p', ...videoEncoderArgs(encoder), '-b:v', '1000k', '-f', 'null', '-']
}
/** x264 speed steps used when the computer cannot encode fast enough (OBS shows "Encoding overloaded" there). */
export type X264Preset = 'veryfast' | 'superfast' | 'ultrafast'
export const fasterX264 = (p: X264Preset): X264Preset | null => (p === 'veryfast' ? 'superfast' : p === 'superfast' ? 'ultrafast' : null)

/** YouTube's two ingest addresses: the secure one (port 443, as OBS uses, passes most firewalls) and the classic one (port 1935). */
export const YOUTUBE_SECURE = 'rtmps://a.rtmps.youtube.com:443/live2'
export const YOUTUBE_CLASSIC = 'rtmp://a.rtmp.youtube.com/live2'

export const STREAM_PRESETS: { id: StreamPresetId; label: string; url: string; hint: string }[] = [
  { id: 'youtube', label: 'YouTube Live', url: 'rtmps://a.rtmps.youtube.com:443/live2', hint: 'Paste the stream key from YouTube Studio → Go live → Stream. In the same place, under Stream settings: turn Auto-stop off (so a short drop does not end the broadcast) and set Stream latency to Low or Ultra-low for less delay.' },
  { id: 'facebook', label: 'Facebook Live', url: 'rtmps://live-api-s.facebook.com:443/rtmp/', hint: 'Use the persistent stream key from Facebook Live Producer.' },
  { id: 'twitch', label: 'Twitch', url: 'rtmp://live.twitch.tv/app', hint: 'Use your primary stream key from the Twitch dashboard.' },
  { id: 'resi', label: 'Resi', url: '', hint: 'Paste the RTMP address and key that Resi gives you for this encoder or event.' },
  { id: 'srt', label: 'SRT receiver', url: '', hint: 'Enter srt://address:port. A stream id from the receiver goes in the key box; a passphrase can be added to the address as ?passphrase=….' },
  { id: 'custom', label: 'Other RTMP service', url: '', hint: 'Paste the RTMP address, and the key if it is separate.' }
]

import { audioPlan, gainOf, isStreamMix, mixOf, type StreamMix } from './streamMix'

export interface StreamSettings {
  preset: StreamPresetId
  url: string // ingest address, without the key
  width: number
  height: number
  fps: number
  videoKbps: number
  audioKbps: number
  audioDevice: string // '' = send silence (the stream still works, but the congregation online hears nothing)
  backupAudioDevice?: string // round 164: used by itself when the audio device stops during a stream or recording (unplugged); '' or missing = none
  encoder: StreamEncoder
  ffmpegPath: string // '' = use the copy that ships with the app, then the one on PATH
  adapt?: boolean // no longer used (round 34–36: on unless switched off); see dynamicBitrate
  ipv4?: boolean // classic RTMP connects over IPv4 (missing = yes)
  dynamicBitrate?: boolean // change the bitrate by itself to match the internet, as OBS's option of that name (missing = off, like OBS)
  appAudio?: boolean // put the sound of videos LeurCast plays into the stream, mixed with the audio device (missing = yes)
  extras?: StreamDestination[] // more places to send the same stream (their keys are kept encrypted, like the main key)
  mix?: StreamMix // round 55: level and mute for the audio device, video sound and background music (missing = DEFAULT_MIX)
  autoSync?: boolean // round 178: the camera's delay is measured and made up for (missing = true)
  micDelayMs?: number // round 141: the audio device's sound waits this long by hand (missing = 0; since round 178 on top of what is measured, and from -200)
}

/** Round 141: the audio device's delay in use (0 when unset or out of range). */
export const micDelayOf = (s: { micDelayMs?: number }): number => (Number.isInteger(s.micDelayMs) && s.micDelayMs! >= MIN_MIC_DELAY_MS && s.micDelayMs! <= MAX_MIC_DELAY_MS ? s.micDelayMs! : 0) // Round 178: below 0, the microphone earlier
export const MAX_MIC_DELAY_MS = 1000

/** Another place the same picture and sound go: YouTube and Facebook at once, or an SRT receiver. */
export interface StreamDestination {
  id: string // a1..a9: names the encrypted key
  label: string
  url: string // rtmp://, rtmps:// or srt://host:port
  enabled: boolean
}
export const MAX_EXTRA_DESTINATIONS = 3
export const isDestinationId = (x: unknown): x is string => typeof x === 'string' && /^a[1-9]$/.test(x)

export function isStreamDestination(x: unknown): x is StreamDestination {
  if (typeof x !== 'object' || x === null) return false
  const d = x as Record<string, unknown>
  return isDestinationId(d.id) && typeof d.label === 'string' && d.label.length <= 40 && !/[\u0000-\u001f\u007f]/.test(d.label) &&
    (d.url === '' || isValidIngestUrl(d.url)) && typeof d.enabled === 'boolean'
}

export const DEFAULT_STREAM: StreamSettings = {
  preset: 'youtube', url: 'rtmps://a.rtmps.youtube.com:443/live2', width: 1280, height: 720, fps: 30, videoKbps: 3000, audioKbps: 128,
  audioDevice: '', encoder: 'auto', ffmpegPath: ''
}

const int = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max
const hasControl = (s: string): boolean => /[\u0000-\u001f\u007f\s"'`\\]/.test(s)

/** rtmp:// or rtmps:// with a host, or srt://host:port (with optional ?streamid=…&passphrase=…). No spaces, quotes or control characters. */
export function isValidIngestUrl(url: unknown): url is string {
  if (typeof url !== 'string' || url.length === 0 || url.length > 400 || hasControl(url)) return false
  if (/^srt:/i.test(url)) {
    const s = /^srt:\/\/([^/:?#]+):(\d{1,5})\/?(\?[^#]*)?$/i.exec(url)
    return !!s && Number(s[2]) >= 1 && Number(s[2]) <= 65535
  }
  const m = /^rtmps?:\/\/([^/:?#]+)(:\d{1,5})?(\/.*)?$/i.exec(url)
  if (!m) return false
  const port = m[2] ? Number(m[2].slice(1)) : 1935
  return port >= 1 && port <= 65535
}

/** Keys are letters, digits and the few symbols services use (Facebook adds a query string). No spaces or quotes. */
export function isValidStreamKey(key: unknown): key is string {
  return typeof key === 'string' && key.length >= 1 && key.length <= 400 && !hasControl(key)
}

export function isStreamSettings(x: unknown): x is StreamSettings {
  if (typeof x !== 'object' || x === null) return false
  const s = x as Record<string, unknown>
  return STREAM_PRESETS.some((p) => p.id === s.preset) &&
    (s.url === '' || isValidIngestUrl(s.url)) &&
    int(s.width, 320, 3840) && int(s.height, 180, 2160) && (s.width as number) % 2 === 0 && (s.height as number) % 2 === 0 &&
    int(s.fps, 10, 60) && int(s.videoKbps, 300, 20000) && int(s.audioKbps, 32, 320) &&
    typeof s.audioDevice === 'string' && s.audioDevice.length <= 200 && !/[\u0000-\u001f\u007f"]/.test(s.audioDevice) &&
    (s.backupAudioDevice === undefined || (typeof s.backupAudioDevice === 'string' && s.backupAudioDevice.length <= 200 && !/[\u0000-\u001f\u007f"]/.test(s.backupAudioDevice))) &&
    ['auto', 'libx264', 'h264_nvenc', 'h264_qsv', 'h264_amf'].includes(s.encoder as string) &&
    typeof s.ffmpegPath === 'string' && s.ffmpegPath.length <= 400 && !/[\u0000-\u001f\u007f]/.test(s.ffmpegPath) && (s.adapt === undefined || typeof s.adapt === 'boolean') && (s.dynamicBitrate === undefined || typeof s.dynamicBitrate === 'boolean') && (s.ipv4 === undefined || typeof s.ipv4 === 'boolean') && (s.appAudio === undefined || typeof s.appAudio === 'boolean') && (s.mix === undefined || isStreamMix(s.mix)) && (s.autoSync === undefined || typeof s.autoSync === 'boolean') && (s.micDelayMs === undefined || (Number.isInteger(s.micDelayMs) && (s.micDelayMs as number) >= MIN_MIC_DELAY_MS && (s.micDelayMs as number) <= MAX_MIC_DELAY_MS)) &&
    (s.extras === undefined || (Array.isArray(s.extras) && s.extras.length <= MAX_EXTRA_DESTINATIONS && s.extras.every(isStreamDestination) &&
      new Set(s.extras.map((d) => (d as StreamDestination).id)).size === s.extras.length))
}

export const isSrt = (url: string): boolean => /^srt:/i.test(url)

/** The full destination. A key is appended to the address, unless the address already contains it. */
export function destinationUrl(url: string, key: string): string {
  if (!key) return url
  // SRT carries the key as its stream id.
  if (isSrt(url)) return /[?&]streamid=/i.test(url) ? url : `${url}${url.includes('?') ? '&' : '?'}streamid=${encodeURIComponent(key)}`
  if (url.includes('?') && key.startsWith('?')) return url + key
  return `${url.replace(/\/+$/, '')}/${key.replace(/^\/+/, '')}`
}

export type Platform = 'win32' | 'darwin' | 'linux'

export function audioInputArgs(device: string, platform: Platform): string[] {
  // -re: the silence is made at real-time pace, so it never runs ahead of the picture (which arrives live, frame by frame).
  if (!device) return ['-re', '-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000']
  const common = ['-thread_queue_size', '512']
  // A bigger capture buffer, so a busy moment on the computer does not drop sound ("real-time buffer too full").
  // Round 94: sound in 50 ms pieces instead of the device's usual 500 ms. ffmpeg 7+ reads the picture in step with the sound, so
  // big pieces made the picture go to the encoder in bursts. A driver that refuses the size keeps its own (ffmpeg says so and goes on).
  if (platform === 'win32') return [...common, '-rtbufsize', '64M', '-audio_buffer_size', '50', '-f', 'dshow', '-i', `audio=${device}`]
  if (platform === 'darwin') return [...common, '-f', 'avfoundation', '-i', `:${device}`]
  return [...common, '-f', 'pulse', '-i', device]
}

/**
 * The ffmpeg command line (an argument list, never a shell string). Video arrives as raw BGRA frames on stdin.
 * The result is H.264 + AAC in FLV, which every RTMP service accepts.
 */
export function buildFfmpegArgs(cfg: StreamSettings, key: string, platform: Platform, extra: { url: string; key: string }[] = []): string[] {
  const gop = String(cfg.fps * 2) // a keyframe every two seconds, as YouTube and Facebook ask
  const enc = concreteEncoder(cfg.encoder)
  const video = [...videoEncoderArgs(enc), ...lowDelayArgs(enc)]
  return [
    '-hide_banner', '-loglevel', 'info', '-stats_period', '2',
    '-thread_queue_size', '64', '-use_wallclock_as_timestamps', '1',
    '-f', 'rawvideo', '-pix_fmt', 'bgra', '-video_size', `${cfg.width}x${cfg.height}`, '-framerate', String(cfg.fps), '-i', 'pipe:0',
    ...audioInputArgs(cfg.audioDevice, platform),
    '-map', '0:v:0', '-map', '1:a:0',
    ...video,
    '-pix_fmt', 'yuv420p', '-r', String(cfg.fps), '-g', gop, '-keyint_min', gop, ...(enc === 'libx264' ? ['-sc_threshold', '0'] : []),
    ...constantBitrateArgs(enc, cfg.videoKbps),
    '-c:a', 'aac', '-b:a', `${cfg.audioKbps}k`, '-ar', '48000', '-ac', '2',
    '-flvflags', 'no_duration_filesize',
    ...outputArgs([{ url: cfg.url, key }, ...extra])
  ]
}

/**
 * The encoder half (as in OBS, the encoder runs on its own and never waits for the network): the picture and sound are
 * encoded once, at constant bitrate, into MPEG-TS on stdout. Every keyframe carries its SPS/PPS (dump_extra), so a sender
 * that reconnects can start on any keyframe.
 */
export interface EncoderOptions {
  /** LeurCast's own sound (the videos it plays) arrives as 48 kHz stereo 32-bit float PCM (16-bit before Round 123) from this local port, mixed with the audio device. */
  appAudioPort?: number | null
  /** Seconds to add to every timestamp, so a restarted encoder (a new bitrate) carries on the same timeline for the connected senders. */
  tsOffsetSec?: number
  /** Round 55: add the level meter (default yes). */
  meter?: boolean
  /**
   * Round 89: ffmpeg before 5.1 has no -fps_mode, only -vsync; ffmpeg 8 has no -vsync ("Error splitting the argument list: Option
   * not found", the stream never started). -fps_mode is used, and -vsync only after an old ffmpeg did not know -fps_mode.
   */
  legacyVsync?: boolean
  /** Round 90: where the encoder reads its pictures (the stream's drawing process, tcp://127.0.0.1:port); stdin when absent. */
  videoInput?: string
  /** Round 93: the encoder really used ('auto' resolved by a test encode); the setting's own when absent. */
  encoder?: VideoEncoder
  /** Round 93: a faster x264 setting after the computer could not keep up. */
  x264Preset?: X264Preset
}

export function buildEncoderArgs(cfg: StreamSettings, platform: Platform, o: EncoderOptions = {}): string[] {
  const gop = String(cfg.fps * 2)
  const enc = o.encoder ?? concreteEncoder(cfg.encoder)
  const app = o.appAudioPort ? ['-thread_queue_size', '512', '-f', 'f32le', '-ar', '48000', '-ac', '2', '-i', `tcp://127.0.0.1:${o.appAudioPort}`] : []
  // Sound (round 55): the audio device at its mix level, LeurCast's own sound (already at its levels), or silence; always metered.
  const mix = mixOf(cfg)
  const device = !!cfg.audioDevice
  const plan = audioPlan({ device, page: !!o.appAudioPort, micGain: gainOf(mix.mic), meter: o.meter, micDelayMs: micWait(micDelayOf(cfg), !!o.appAudioPort) })
  const inputs = device ? [...audioInputArgs(cfg.audioDevice, platform), ...app] : o.appAudioPort ? app : audioInputArgs('', platform)
  const audio = [...inputs, ...(plan.filter ? ['-filter_complex', plan.filter] : []), '-map', '0:v:0', '-map', plan.map]
  return [
    '-hide_banner', '-loglevel', 'info', '-stats_period', '1', '-progress', 'pipe:2', ...(o.videoInput ? ['-nostdin'] : []),
    // Round 92: frame n has the time n / fps (the stream's video clock, FrameClock, sends exactly fps frames a second). Stamping
    // each picture with the moment ffmpeg read it (-use_wallclock_as_timestamps) turned every short hold-up into a frozen picture.
    '-thread_queue_size', '16',
    '-f', 'rawvideo', '-pix_fmt', 'bgra', '-video_size', `${cfg.width}x${cfg.height}`, '-framerate', String(cfg.fps), '-i', o.videoInput ?? 'pipe:0',
    ...audio,
    ...videoEncoderArgs(enc, o.x264Preset), ...lowDelayArgs(enc),
    '-pix_fmt', 'yuv420p', '-r', String(cfg.fps), o.legacyVsync ? '-vsync' : '-fps_mode', 'cfr', '-g', gop, '-keyint_min', gop, ...(enc === 'libx264' ? ['-sc_threshold', '0'] : []),
    ...constantBitrateArgs(enc, cfg.videoKbps),
    '-c:a', 'aac', '-b:a', `${cfg.audioKbps}k`, '-ar', '48000', '-ac', '2',
    '-flags', '+global_header', '-bsf:v', 'dump_extra=freq=keyframe', '-flush_packets', '1',
    ...(o.tsOffsetSec ? ['-output_ts_offset', o.tsOffsetSec.toFixed(3)] : []),
    '-f', 'mpegts', '-muxdelay', '0', '-muxpreload', '0', 'pipe:1'
  ]
}

/**
 * Dynamic bitrate, as OBS does it: when a connection keeps skipping frames the quality steps down, and after a long quiet spell
 * it steps back up towards the chosen quality. Returns the new bitrate, or null to keep the current one.
 * `dropRatio`: video frames skipped for the network in the last few seconds, 0..1. `cleanSec`: seconds since the last skip.
 */
export function congestionBitrate(current: number, chosen: number, dropRatio: number, cleanSec: number, carriedKbps = 0, audioKbps = 0): number | null {
  const step = (n: number) => Math.round(n / 100) * 100
  if (dropRatio >= 0.1) {
    // Straight to what the connection really carried (80% of it, less the sound), or at least 30% lower.
    const fits = carriedKbps > 0 ? step(carriedKbps * 0.8 - audioKbps) : Infinity
    const next = Math.max(MIN_STREAM_KBPS, Math.min(step(current * 0.7), fits))
    return next < current ? next : null
  }
  if (cleanSec >= 120 && current < chosen) return Math.min(chosen, Math.max(current + 100, step(current * 1.25)))
  return null
}
export const MIN_STREAM_KBPS = 400

/**
 * The sender half: copies the encoded stream (no re-encoding, so it starts in a moment) to one destination. When the
 * connection drops only this process ends; LeurCast starts a new one, which joins the running encoder at the next keyframe.
 */
/**
 * The network send buffer for a sender: about 0.75 s of the stream (at least 128 KB, at most 1 MB). Large enough never to slow a
 * good line (290 KB at 3 Mbit/s still allows over 11 Mbit/s with a 200 ms round trip to the server), small enough that a slow
 * upload shows as "behind" within a second or two instead of hiding many seconds of video in the system's buffer.
 * (Round 36 used a fixed 64 KB, too small for a far server; leaving it to the system let Linux hide over 10 s.)
 */
export const sendBufferBytes = (totalKbps: number): number => Math.round(Math.min(1 << 20, Math.max(128 * 1024, (totalKbps * 1000 / 8) * 0.75)))

/**
 * Round 129: the crinkle on YouTube. The sender copies the encoder's MPEG-TS, whose AAC sound carries no codec description of its own
 * (ADTS); aac_adtstoasc only makes one from the first sound packet, after the FLV header has gone out. So every stream to YouTube began
 * with an empty AAC sequence header (af00, no AudioSpecificConfig), and the real one (af00 1190) came a moment later. A direct encode,
 * and OBS, send one complete header. The user's own recordings of the same stream decode cleanly in two decoders (ffmpeg and faad) and
 * their sound timestamps are exact, while YouTube's copies carry clicks on the 1024-sample frame grid of YouTube's own re-encode, from
 * some point in the stream on: YouTube's side is setting up its sound decoder from what it is sent. aac_seq_header_detect makes the
 * FLV muxer take the description from the sound itself, so the first header is already the complete one (measured: af00 1190 first).
 * Nothing else changes: the same packets and timestamps.
 */
export const SENDER_FLV_FLAGS = 'no_duration_filesize+aac_seq_header_detect'

export function buildSenderArgs(url: string, key: string, totalKbps = 3128, ipv4?: string): string[] {
  const srt = isSrt(url)
  // Classic RTMP over IPv4: connect to the address LeurCast looked up, while telling the service its own name (tcUrl), so it
  // routes the stream as usual. RTMPS keeps the name (its secure connection checks it) and SRT is left as it is.
  const v4 = !!ipv4 && /^rtmp:\/\//i.test(url) && /^\d{1,3}(\.\d{1,3}){3}$/.test(ipv4)
  const target = v4 ? destinationUrl(url, key).replace(/^(rtmp:\/\/)([^/:?#]+)/i, `$1${ipv4}`) : destinationUrl(url, key)
  return [
    '-hide_banner', '-loglevel', 'info', '-stats_period', '1', '-progress', 'pipe:2',
    '-fflags', '+nobuffer', '-probesize', '500000', '-analyzeduration', '1000000',
    '-f', 'mpegts', '-i', 'pipe:0',
    '-map', '0:v:0', '-map', '0:a:0?', '-c', 'copy',
    '-flush_packets', '1',
    ...(srt ? ['-f', 'mpegts'] : ['-bsf:a', 'aac_adtstoasc', '-flvflags', SENDER_FLV_FLAGS, '-send_buffer_size', String(sendBufferBytes(totalKbps)), '-f', 'flv']),
    ...(v4 ? ['-rtmp_tcurl', url.replace(/\/+$/, '')] : []),
    target
  ]
}

/** Characters the tee muxer reads as separators; an address or key with one cannot be sent to several places. */
export const isTeeSafe = (s: string): boolean => !/[|[\]]/.test(s)

/**
 * Where the encoded stream goes. One destination: FLV for RTMP, MPEG-TS for SRT. Several: the tee muxer, so the picture is
 * encoded once. The main destination stops the stream when it fails (and the reconnect logic takes over); an extra one that
 * fails is dropped and the others carry on.
 */
export function outputArgs(dest: { url: string; key: string }[]): string[] {
  const fmt = (url: string) => (isSrt(url) ? 'mpegts' : 'flv')
  if (dest.length === 1) return ['-f', fmt(dest[0].url), destinationUrl(dest[0].url, dest[0].key)]
  const slaves = dest.map((d, i) => `[f=${fmt(d.url)}:onfail=${i === 0 ? 'abort' : 'ignore'}]${destinationUrl(d.url, d.key)}`)
  return ['-flags', '+global_header', '-f', 'tee', slaves.join('|')]
}

/**
 * Constant bitrate, as YouTube, Facebook and OBS use. Without it a still slide (lyrics, sermon points) compresses to almost
 * nothing (measured: about 13 kbit/s for a 1,500 kbit/s setting), and YouTube reports that it is not receiving enough video and
 * can end the broadcast while the encoder is still sending. x264 pads with filler data (nal-hrd=cbr) to hold the rate exactly.
 */
export function constantBitrateArgs(encoder: VideoEncoder, kbps: number): string[] {
  const rate = ['-b:v', `${kbps}k`, '-minrate', `${kbps}k`, '-maxrate', `${kbps}k`, '-bufsize', `${kbps}k`]
  if (encoder === 'libx264') return [...rate, '-x264-params', 'nal-hrd=cbr:force-cfr=1']
  if (encoder === 'h264_amf') return [...rate, '-filler_data', '1']
  return rate
}

/** Less delay in the encoder itself (no look-ahead or B-frames), so what viewers see is closer to what is on the screens. */
export function lowDelayArgs(encoder: VideoEncoder): string[] {
  return encoder === 'libx264' ? ['-tune', 'zerolatency'] : encoder === 'h264_nvenc' ? ['-zerolatency', '1', '-bf', '0'] : encoder === 'h264_amf' ? ['-usage', 'lowlatency'] : ['-bf', '0']
}

/** Encoder name and its speed/quality options, shared by streaming and the system check. */
export function videoEncoderArgs(encoder: VideoEncoder, x264Preset: X264Preset = 'veryfast'): string[] {
  return encoder === 'libx264'
    ? ['-c:v', 'libx264', '-preset', x264Preset, '-profile:v', 'high']
    : encoder === 'h264_nvenc' ? ['-c:v', 'h264_nvenc', '-preset', 'p4', '-rc', 'cbr']
      : encoder === 'h264_qsv' ? ['-c:v', 'h264_qsv', '-preset', 'veryfast']
        : ['-c:v', 'h264_amf', '-quality', 'speed', '-rc', 'cbr']
}

/** Lists audio devices (Windows). The result is read from ffmpeg's stderr with parseDshowAudioDevices. */
export const listAudioDevicesArgs = (): string[] => ['-hide_banner', '-list_devices', 'true', '-f', 'dshow', '-i', 'dummy']

/**
 * Round 163: the sound inputs on Linux (PulseAudio or PipeWire's Pulse service), as ffmpeg lists them with -sources pulse:
 *   "* alsa_input.usb-Mic.analog-stereo [USB Microphone] (none)"   (* marks the default)
 * The id is what ffmpeg opens (-f pulse -i <id>); the part in brackets is the name people know.
 */
export const listPulseSourcesArgs = (): string[] => ['-hide_banner', '-sources', 'pulse']
export interface AudioInput { id: string; label: string }
export function parsePulseSources(out: string): AudioInput[] {
  const list: AudioInput[] = []
  let inList = false
  for (const line of out.split(/\r?\n/)) {
    if (/Auto-detected sources/i.test(line)) { inList = true; continue }
    if (!inList) continue
    const m = /^\s*\*?\s*(\S+)\s+\[(.*)\]/.exec(line)
    if (m && !list.some((x) => x.id === m[1])) list.push({ id: m[1], label: m[2].trim() || m[1] })
  }
  return list
}

export function parseDshowAudioDevices(stderr: string): string[] {
  const out: string[] = []
  let inAudio = false
  for (const line of stderr.split(/\r?\n/)) {
    if (/DirectShow audio devices/i.test(line)) { inAudio = true; continue }
    if (/DirectShow video devices/i.test(line)) { inAudio = false; continue }
    const m = /"([^"]+)"(?:\s+\(audio\))?\s*$/.exec(line)
    if (m && !/Alternative name/i.test(line)) {
      // Newer builds label each device "(audio)"/"(video)" in one list; older ones use two headed lists.
      if (/\(audio\)\s*$/.test(line) || (inAudio && !/\(video\)\s*$/.test(line))) out.push(m[1])
    }
  }
  return [...new Set(out)]
}

// ---------- Progress and errors ----------
export interface Progress { frame: number; fps: number; bitrateKbps: number; speed: number; dropped: number; sizeKb: number; /** Round 92: frames ffmpeg repeated to fill gaps. */ dup?: number }

export function parseProgress(line: string): Progress | null {
  if (!/\bframe=\s*\d+/.test(line) || ONE_KEY.test(line.trim())) return null // `frame=12` alone is part of a -progress block
  const num = (name: string): number => {
    const m = new RegExp(`\\b${name}=\\s*([0-9.]+)`).exec(line)
    return m ? Number(m[1]) : 0
  }
  return { frame: num('frame'), fps: num('fps'), bitrateKbps: num('bitrate'), speed: num('speed'), dropped: num('drop'), sizeKb: sizeKbOf(line) }
}

/** A sender's (stream copy) progress line: `size= 119kB time=00:00:05.29 bitrate= 184.4kbits/s speed=1.31x`. */
export function parseSenderProgress(line: string): { sizeKb: number; speed: number; timeSec: number } | null {
  if (!/\bsize=/.test(line) || !/\btime=/.test(line) || !/\bspeed=/.test(line)) return null
  const sp = /\bspeed=\s*([0-9.]+)/.exec(line)
  const tm = /\btime=\s*(-?)(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(line)
  const timeSec = tm ? (tm[1] ? -1 : 1) * (Number(tm[2]) * 3600 + Number(tm[3]) * 60 + Number(tm[4])) : 0
  return { sizeKb: sizeKbOf(line), speed: sp ? Number(sp[1]) : 0, timeSec }
}

// ---------- -progress blocks (round 42) ----------
/**
 * ffmpeg's -progress output: one `key=value` per line, every -stats_period, ending with `progress=continue` (or `end`). Unlike the
 * human stats line, its spelling is the same in every ffmpeg version and on every platform, so LeurCast no longer depends on
 * reading the stats line to know that a connection is alive (a build that wrote that line differently looked "stopped").
 */
const ONE_KEY = /^[a-z_0-9]+=\S*$/
export class ProgressBlocks {
  private cur: Record<string, string> = {}
  /** Feeds one line; returns the finished block when the line ends one. */
  feed(line: string): Record<string, string> | null {
    const m = /^([a-z_0-9]+)=(\S*)$/.exec(line.trim())
    if (!m) return null
    this.cur[m[1]] = m[2]
    if (m[1] !== 'progress') return null
    const b = this.cur
    this.cur = {}
    return b
  }
}
const numOf = (v: string | undefined): number => { const n = parseFloat(v ?? ''); return Number.isFinite(n) ? n : 0 }
/** The encoder's figures from a -progress block. */
export function encoderBlock(b: Record<string, string>): Progress {
  return { frame: numOf(b.frame), fps: numOf(b.fps), bitrateKbps: numOf(b.bitrate), speed: numOf(b.speed), dropped: numOf(b.drop_frames), dup: numOf(b.dup_frames), sizeKb: numOf(b.total_size) / 1024 }
}
/** A sender's figures from a -progress block (out_time_us is the stream time sent so far). */
export function senderBlock(b: Record<string, string>): { sizeKb: number; speed: number; timeSec: number } {
  const us = b.out_time_us ?? b.out_time_ms // older builds name it out_time_ms but count microseconds
  return { sizeKb: numOf(b.total_size) / 1024, speed: numOf(b.speed), timeSec: numOf(us) / 1e6 }
}

/** `size=  1024KiB`, `size=512kB`, `size=3MiB` (newer and older ffmpeg spell the unit differently). */
function sizeKbOf(line: string): number {
  const m = /\bsize=\s*([0-9.]+)\s*(B|kB|KiB|MB|MiB|GB|GiB)\b/.exec(line)
  if (!m) return 0
  const n = Number(m[1])
  switch (m[2]) {
    case 'B': return n / 1024
    case 'kB': case 'KiB': return n
    case 'MB': case 'MiB': return n * 1024
    default: return n * 1024 * 1024
  }
}

export interface StreamFailure { message: string; fatal: boolean }

/** Turns ffmpeg's last words into something an operator can act on. `fatal` means retrying cannot help. */
export function classifyFailure(stderr: string): StreamFailure {
  const t = stderr.slice(-4000)
  const rules: [RegExp, StreamFailure][] = [
    [/Unrecognized option 'stats_period'|Unrecognized option 'thread_queue_size'/i,
      { message: 'This copy of ffmpeg is too old for streaming (it needs version 4.4 or newer). Download a current Windows build of ffmpeg and choose it in the streaming settings.', fatal: true }],
    [/LEURCAST_NOPICTURE/,
      { message: 'The picture for the stream stopped (the hidden page that draws it sent nothing), so LeurCast restarted it. Your internet connection is not the cause.', fatal: false }],
    [/LEURCAST_ENCODER_STALLED/,
      { message: 'LeurCast\'s video encoder stopped producing the stream, so LeurCast restarted it. Your internet connection is not the cause.', fatal: false }],
    [/LEURCAST_STALLED/,
      { message: 'The connection to the streaming service stopped moving (no data went out for several seconds), so LeurCast reconnected.', fatal: false }],
    [/No space left|ENOSPC|disk full|not enough space/i,
      { message: 'The disk is full.', fatal: true }],
    [/spawn .*(ENOENT|EACCES|EPERM)|ENOENT|EACCES/i,
      { message: 'ffmpeg could not be started. Check its location in the streaming settings.', fatal: true }],
    [/Unknown encoder|Encoder not found|Error selecting an encoder|Error while opening encoder|Error creating a MFX session|Cannot load (nvcuda|libcuda)|No NVENC capable devices|Failed to .* (nvenc|qsv|amf)/i,
      { message: 'This computer could not start the chosen video encoder. Switch the encoder to “Software (x264)” in the streaming settings.', fatal: true }],
    // The picture comes in through a pipe, so an input that cannot be opened is always the audio device.
    [/Could not find audio (only )?device|Error opening input|Could not run graph/i,
      { message: 'The audio device could not be opened. Choose another one in the streaming settings, or pick “No audio”.', fatal: true }],
    [/403 Forbidden|Server returned 4\d\d|Handshake.*failed|rejected|Invalid stream key|stream key|Unauthorized|RTMP_Connect.*failed.*auth/i,
      { message: 'The service refused the stream. Check the stream key (it may have expired or been reset) and that your event is ready to receive video.', fatal: true }],
    [/Failed to resolve hostname|resolve for the supplied parameters|No such host|nodename nor servname|Name or service not known|getaddrinfo|LEURCAST_DNS/i,
      { message: 'This computer could not look up the streaming address (DNS). The internet connection or the router dropped out for a moment; LeurCast keeps trying.', fatal: false }],
    [/Cannot open connection|Connection refused|Connection timed out|Network is unreachable|No route to host|Failed to resolve|Name or service not known|getaddrinfo|Could not resolve/i,
      { message: 'Could not reach the streaming service. Check this computer’s internet connection and the address.', fatal: false }],
    [/LEURCAST_BEHIND/,
      { message: 'The internet upload could not keep up, so LeurCast started the connection again at the live point.', fatal: false }],
    [/-10054|WSAECONNRESET|Connection reset by peer/i,
      { message: 'The streaming service closed the connection (Windows error 10054). Check that nothing else is streaming with the same key (OBS, another LeurCast or a phone app: the service drops one of them), and that the event in YouTube Studio is still open. LeurCast reconnects by itself.', fatal: false }],
    [/-10053|WSAECONNABORTED|software caused connection abort/i,
      { message: 'The connection was cut on this computer’s side (Windows error 10053): usually the Wi-Fi or network dropping for a moment, a VPN, or a firewall or antivirus. LeurCast reconnects by itself; a network cable is the steadiest choice for streaming.', fatal: false }],
    [/Broken pipe|Connection reset|I\/O error|Input\/output error|Error writing trailer|av_interleaved_write_frame/i,
      { message: 'The connection to the streaming service dropped.', fatal: false }]
  ]
  for (const [re, f] of rules) if (re.test(t)) return f
  return { message: 'The stream stopped unexpectedly.', fatal: false }
}

/** Removes the stream key (and the ingest path it is appended to) from text that may be logged or shown. */
export function redactKey(text: string, key: string): string {
  let out = text
  if (key) out = out.split(key).join('••••')
  // Also mask anything that looks like an rtmp(s) address's final path segment, in case the key was pasted inside the address.
  return out.replace(/(rtmps?:\/\/[^\s/|]+\/[^\s/|]*\/)[^\s|\]]+/gi, '$1••••').replace(/(streamid|passphrase)=[^&\s|\]]+/gi, '$1=••••')
}

/**
 * Reconnecting: quickly at first (1, 2, 3 s), then every 4 s, for about ten minutes, so a Wi-Fi drop or a router restart during the
 * service does not end the stream. A stream that comes back starts counting again from the first attempt.
 */
export const MAX_RECONNECTS = 150
/** 1, 2, 3, 4 s, then every 4 s: only the sender reconnects, so trying often costs nothing and gets viewers back sooner. */
export const backoffMs = (attempt: number): number => Math.min(4000, 1000 * Math.max(1, attempt))
/** No progress from ffmpeg for this long while streaming means the connection hangs: it is restarted. */
export const STALL_MS = 25_000

// ---------- Status ----------
export interface StreamStatus {
  state: 'idle' | 'starting' | 'live' | 'reconnecting' | 'stopping' | 'error'
  startedAt: number | null // when the stream first went live (kept across reconnects)
  fps: number
  bitrateKbps: number
  speed: number
  dropped: number
  attempt: number
  retryInMs: number | null
  message: string | null
  warning?: string | null // the stream is live, but something needs a look (an extra destination failed)
  detail?: string | null // ffmpeg's last lines when it stopped (keys removed), to copy into a support request
  recovered?: { message: string; at: number; times: number } | null // the stream dropped and came back (shown while live)
  level?: number | null // round 55: the loudest moment of the last half second, in dBFS (-99 = silence); only while streaming
  silentSec?: number // seconds the stream sound has been silent
}
export const initialStream: StreamStatus = { state: 'idle', startedAt: null, fps: 0, bitrateKbps: 0, speed: 0, dropped: 0, attempt: 0, retryInMs: null, message: null }

export type StreamEvent =
  | { type: 'start' }
  | { type: 'progress'; progress: Progress; now: number }
  | { type: 'exit'; stderr: string; stopping: boolean }
  | { type: 'stop' }
  | { type: 'fail'; message: string }
  | { type: 'warn'; message: string }

/** ffmpeg's last few meaningful lines (no progress lines), for the operator to copy. */
export function lastLines(stderr: string, n = 6): string | null {
  const lines = stderr.split(/[\r\n]+/).map((l) => l.trim()).filter((l) => l && !/^frame=\s*\d+/.test(l) && !/LEURCAST_[A-Z_]+/.test(l))
  return lines.length ? lines.slice(-n).join('\n').slice(-1200) : null
}

/** How the stream is doing, in plain words: 'good', 'busy' (the computer or the upload struggles) or 'bad'. */
export function streamHealth(s: StreamStatus, targetFps: number, targetKbps: number): { level: 'good' | 'busy' | 'bad'; text: string } | null {
  if (s.state !== 'live') return null
  // Slow and little data going out: the upload is the bottleneck (a blocked connection also slows the encoder down).
  if (s.speed > 0 && s.speed < 0.9 && s.bitrateKbps > 0 && s.bitrateKbps < targetKbps * 0.75) return { level: 'bad', text: `The internet upload is carrying only about ${Math.round(s.bitrateKbps)} kbps of the ${targetKbps} set. Choose Light quality, or the secure connection (port 443) for YouTube.` }
  if (s.speed > 0 && s.speed < 0.9) return { level: 'bad', text: 'This computer cannot encode fast enough. Choose a lower quality, or a graphics-card encoder.' }
  if (s.fps > 0 && s.fps < targetFps * 0.8) return { level: 'busy', text: 'Fewer frames than set are going out. Close other programs, or choose a lower quality.' }
  if (s.bitrateKbps > 0 && s.bitrateKbps < targetKbps * 0.5) return { level: 'busy', text: 'Less data than set is going out; the internet upload may be too slow. Choose a lower quality.' }
  return { level: 'good', text: 'Healthy' }
}

/**
 * Lowering the quality by itself: when the upload keeps carrying much less than set (and the encoder falls behind) for a few
 * reports in a row, the bitrate goes down to a little under what actually got through. Never below 500 kbps, never back up
 * during the stream. Returns the new bitrate, or null to leave it.
 */
export function adaptBitrate(current: number, recent: { speed: number; bitrateKbps: number }[]): number | null {
  if (recent.length < 3 || current <= 500) return null
  const last = recent.slice(-3)
  if (!last.every((p) => p.speed > 0 && p.speed < 0.85 && p.bitrateKbps > 0 && p.bitrateKbps < current * 0.75)) return null
  const carried = Math.min(...last.map((p) => p.bitrateKbps))
  const next = Math.max(500, Math.floor((carried * 0.8) / 100) * 100)
  return next < current ? next : null
}

/** Simple quality choices; the numbers stay adjustable under Advanced. */
export const QUALITY_PRESETS: { id: string; label: string; hint: string; width: number; height: number; fps: number; videoKbps: number }[] = [
  { id: 'low', label: 'Light', hint: '480p · 1.5 Mbps: slow internet or an older computer', width: 854, height: 480, fps: 30, videoKbps: 1500 },
  { id: 'standard', label: 'Standard', hint: '720p · 3 Mbps: right for most churches', width: 1280, height: 720, fps: 30, videoKbps: 3000 },
  { id: 'high', label: 'High', hint: '1080p · 5 Mbps: fast internet and a strong computer', width: 1920, height: 1080, fps: 30, videoKbps: 5000 }
]

export const isActive = (s: StreamStatus): boolean => s.state === 'starting' || s.state === 'live' || s.state === 'reconnecting' || s.state === 'stopping'

export function reduceStream(s: StreamStatus, e: StreamEvent): StreamStatus {
  switch (e.type) {
    case 'start':
      return isActive(s) ? s : { ...initialStream, state: 'starting' }
    case 'progress':
      if (s.state !== 'starting' && s.state !== 'reconnecting' && s.state !== 'live') return s
      if (e.progress.frame < 1) return s
      return {
        ...s, state: 'live', startedAt: s.startedAt ?? e.now, fps: e.progress.fps, bitrateKbps: e.progress.bitrateKbps, speed: e.progress.speed,
        dropped: e.progress.dropped, attempt: 0, retryInMs: null, message: null,
        ...(s.state === 'reconnecting' ? { recovered: { message: s.message ?? 'The connection dropped.', at: e.now, times: (s.recovered?.times ?? 0) + 1 } } : {})
      }
    case 'stop':
      return s.state === 'idle' || s.state === 'error' ? { ...initialStream } : { ...s, state: 'stopping', retryInMs: null }
    case 'fail':
      return { ...initialStream, state: 'error', message: e.message }
    case 'warn':
      return isActive(s) && !(s.warning ?? '').includes(e.message) ? { ...s, warning: s.warning ? `${s.warning} ${e.message}` : e.message } : s
    case 'exit': {
      if (e.stopping || s.state === 'stopping') return { ...initialStream }
      if (s.state === 'idle' || s.state === 'error') return s
      const f = classifyFailure(e.stderr)
      const detail = lastLines(e.stderr)
      if (f.fatal) return { ...initialStream, state: 'error', message: f.message, detail }
      const attempt = s.attempt + 1
      if (attempt > MAX_RECONNECTS) return { ...initialStream, state: 'error', message: `${f.message} Gave up after trying to reconnect for about ten minutes.`, detail }
      return { ...s, state: 'reconnecting', attempt, retryInMs: backoffMs(attempt), fps: 0, bitrateKbps: 0, speed: 0, message: f.message, warning: null, detail }
    }
  }
}

// ---------- Frame clock (round 92) ----------
/** What the stream needs from whatever hands pictures to the encoder (FrameClock, or a test's stand-in). */
/** Round 93: a picture, or a way to get its bytes once it is really sent (turning a painted picture into bytes is the costly part). */
export type FrameSource = Uint8Array | (() => Uint8Array)
export interface Pacer { push(frame: FrameSource): void; start(): void; pause(): void; stop(): void; readonly running: boolean; sent: number; skipped: number; /** Round 96: see FrameClock.align. */ align?(origin: number): void }

/**
 * Round 92: the stream's video clock, as OBS runs one. Exactly `fps` frames go to the encoder every second, counted from the
 * start, each the newest picture; the encoder gives frame n the time n / fps (no wall-clock timestamps). Before, ffmpeg stamped
 * every picture with the moment it read it: whenever the drawing or the encoder was held up for a moment (on a busy Windows
 * PC, every 2 to 3 seconds), the queued pictures were read in one go, the gap was filled with copies of the last one, and
 * viewers saw a frozen picture with a few frames moving every 3 seconds. Now a late tick sends the frames it owes at once (the
 * newest picture each time), so the timeline never has a hole, and an encoder that was held up simply catches up.
 * `maxBehindSec`: an encoder further behind than this cannot catch up; the owed frames beyond it are given up (counted). Owed
 * frames are not piled up in memory: at most three wait in the connection, the rest are sent as the encoder takes them.
 */
export class FrameClock implements Pacer {
  private latest: { src: FrameSource; id: number; at?: number } | null = null
  private nextId = 1
  private lastSentId = 0
  private timer: ReturnType<typeof setInterval> | null = null
  private t0 = 0
  private count = 0 // frames handed over since t0
  /** Round 94: the encoder has taken a frame beyond the ones the connection holds, so it is really reading. */
  private flowing = false
  private winStart = 0
  private winMin = Infinity
  private winSent = 0
  /** Round 96: the timeline was given by the sound (see align); the guesses below are then not needed. */
  private aligned = false
  sent = 0
  /** Times the encoder could not take a frame at once (it was sent on a later tick). */
  skipped = 0
  /** Frames that repeated the picture before (nothing new was painted in time). */
  repeats = 0
  /** Frames given up because the encoder was more than `maxBehindSec` behind. */
  lost = 0
  /**
   * Round 94: frames the clock stopped owing because the encoder was not asking for them: it was still opening the sound device
   * and the graphics-card encoder, or it reads the pictures in step with live sound that started later. Repaying them only filled
   * every batch the encoder took with copies of one picture (user log: 121 of 150 frames repeated, 2.2 s behind).
   */
  resynced = 0
  /** The longest the clock was late (a tick that came late or an encoder that could not take the frames), in ms. */
  maxLateMs = 0
  private readonly period: number
  constructor(
    private fps: number,
    private write: (frame: Uint8Array) => boolean, // false: the encoder cannot take more right now
    private now: () => number = () => performance.now(),
    private schedule: (fn: () => void, ms: number) => ReturnType<typeof setInterval> = setInterval,
    private cancel: (t: ReturnType<typeof setInterval>) => void = clearInterval,
    private maxBehindSec = 5,
    /** Frames the connection to the encoder holds before the encoder reads any (the drawing process allows 3). */
    private prefill = 3,
    /** How long a backlog has to last, never smaller than `stuckFrames`, before the clock stops owing it. */
    private stuckMs = 3000,
    private stuckFrames = 6,
    /** Round 94: whether the encoder can take a frame now; asked before a picture is turned into bytes, so none is made in vain. */
    private ready?: () => boolean
  ) { this.period = 1000 / fps }
  // Round 94: only the newest picture is kept. Keeping the last 0.4 s of paints, so that frames sent late could show the picture
  // of their own moment, slowed the page's drawing (29 new pictures a second fell to 21 here): each paint holds a 3.7 MB image.
  push(frame: FrameSource): void {
    const l = this.latest
    // Round 127: a picture not sent yet is kept for the next tick instead of being replaced (see keepOne).
    if (this.keepOne && l && l.id !== this.lastSentId) this.held = l
    this.latest = { src: frame, id: this.nextId++, at: this.now() }
  }
  /**
   * Round 148: a newer paint of the same moment as the newest picture (Chromium paints a video picture twice, a few ms apart): it
   * takes that picture's place, keeping its number, so it is neither a new picture (which would push the kept one out, see keepOne)
   * nor lost (a picture already sent repeats with it).
   */
  update(frame: FrameSource): void {
    const l = this.latest
    if (!l) { this.push(frame); return }
    l.src = frame
  }
  /**
   * Round 127: the page's paints and this clock are two clocks of the same rate that are not in step. Whenever two paints land
   * between two ticks, the first was replaced before its turn (a video frame missing from the stream) and the tick after had
   * nothing new (the frame before repeated). On Windows, whose timers fire in steps of about 16 ms, that happened 7 to 24 times
   * every 5 s in the user's log, and the user's recording missed 1 to 5 of a 24 fps video's pictures in many seconds. With
   * keepOne the earlier of the two goes out on this tick and the newer one on the next (which would have repeated), so no
   * picture is lost to timing; a picture then goes out at most one frame later. Only the newest two are ever kept (3.7 MB more
   * at 720p), so a page that paints faster than the stream still loses its in-between pictures, as before.
   */
  keepOne = false
  private held: { src: FrameSource; id: number; at?: number } | null = null
  /**
   * Round 128: a kept picture older than this (two frames) gives way to the newest one, so a run of kept pictures can never hold the
   * stream's picture further behind its sound. Measured in a simulation of the user's timing: sending a kept picture costs on average
   * one frame (33 ms) of picture delay; choosing between the kept and the newest picture by time instead, or giving way after 1.25
   * frames, lost 7 to 20% of the pictures again (the stutter fixed in round 127), so the one-frame carry stays.
   */
  keepAgeMs = 0 // 0: two frames at the clock's rate
  /** Round 127: pictures sent on the next tick instead of being lost (keepOne). */
  kept = 0
  /** Frames turned into bytes (a picture painted but replaced before its turn never is). */
  converted = 0
  private bytes(e: { src: FrameSource }): Uint8Array {
    if (typeof e.src === 'function') { e.src = e.src(); this.converted++ }
    return e.src
  }
  get running(): boolean { return this.timer !== null }
  start(): void {
    if (this.timer) return
    this.t0 = this.now(); this.count = 0; this.flowing = false; this.aligned = false; this.winStart = this.t0; this.winMin = Infinity; this.winSent = this.sent
    this.timer = this.schedule(() => this.tick(), Math.max(4, Math.round(this.period / 3)))
    this.tick()
  }
  /** Runs one tick (the timer calls it; exposed for tests). */
  tick(): void {
    if (!this.timer) return
    const t = this.now()
    if (!this.latest && this.aligned) return
    if (!this.latest) { this.t0 = t; this.count = 0; this.winStart = t; this.winMin = Infinity; this.winSent = this.sent; return } // the timeline starts with the first picture
    let owed = Math.floor((t - this.t0) / this.period) + 1 - this.count
    // Round 94: until the encoder reads past the frames waiting in the connection, its timeline has not started: nothing is owed.
    if (!this.aligned && !this.flowing && this.count >= this.prefill && owed > 1) { this.resync(owed - 1); owed = 1 }
    // A backlog that never clears for `stuckMs` while the encoder takes frames at the normal rate is not one it will ever ask for:
    // ffmpeg 7+ reads the picture in step with the live sound (fftools/ffmpeg_sched.c pauses an input that is ahead). An encoder
    // that was frozen takes fewer frames meanwhile, and more afterwards: its backlog is real and is still repaid (round 92).
    this.winMin = Math.min(this.winMin, owed)
    if (t - this.winStart >= this.stuckMs) {
      const steady = this.sent - this.winSent >= 0.85 * ((t - this.winStart) / this.period)
      if (!this.aligned && this.winMin >= this.stuckFrames && steady) { this.resync(this.winMin - 1); owed -= this.winMin - 1 }
      this.winStart = t; this.winMin = Infinity; this.winSent = this.sent
    }
    const cap = Math.max(2, Math.ceil(this.maxBehindSec * this.fps))
    if (owed > cap) { const give = owed - cap; this.lost += give; this.count += give; owed = cap }
    if (owed > 1) this.maxLateMs = Math.max(this.maxLateMs, Math.round((owed - 1) * this.period))
    while (owed > 0) {
      if (this.ready && !this.ready()) { this.skipped++; return }
      const h = this.held
      const e = h && h.id > this.lastSentId && (h.at === undefined || t - h.at <= (this.keepAgeMs || 2 * this.period)) ? h : this.latest
      if (!this.write(this.bytes(e))) { this.skipped++; return }
      // Round 133: how much later than its place on the timeline this frame went to the encoder (see pictureOffset).
      if (this.aligned && this.offsets.length < 600) this.offsets.push(t - (this.t0 + this.count * this.period))
      if (e.id === this.lastSentId) this.repeats++
      if (h) { if (e === h) this.kept++; this.held = null }
      this.lastSentId = e.id
      if (this.count >= this.prefill) this.flowing = true
      this.count++; this.sent++; owed--
    }
  }
  /**
   * Round 96: frame n is due at `origin` + n / fps, where `origin` is the moment the stream's sound timeline began (in this clock's
   * time). The encoder stamps frame n with n / fps and lines it up with the sound at that time, so the picture matches the sound
   * however long frames wait for the encoder. Frames already sent ahead of it make the clock wait; frames behind are sent now.
   */
  align(origin: number): void {
    this.aligned = true
    this.t0 = origin
  }
  private offsets: number[] = []
  /**
   * Round 133: the middle of how much later (ms) than their place on the stream's timeline the frames since the last call went to
   * the encoder, or null when none was sent on the sound's timeline. Frame n belongs to origin + n / fps; when the encoder cannot take
   * frames as fast as they are due, each goes out late and carries the newest picture, painted that much later (measured on the
   * user's PC: the stream's picture 0.44 s ahead of its sound all song long, while the page kept to its clock within 26 ms).
   * LeurCast puts the video's sound at the same place, so picture and sound still match. The age of the picture itself is not
   * counted: the page's own delay is already on the timeline (shareTimeline), and counting it again put the picture 70-90 ms ahead
   * in a test here. On time this reads 0 to one tick (a few ms).
   */
  pictureOffset(): number | null {
    const a = this.offsets
    this.offsets = []
    if (a.length === 0) return null
    a.sort((x, y) => x - y)
    return a[a.length >> 1]
  }
  private resync(frames: number): void { this.t0 += frames * this.period; this.resynced += frames }
  /** Stops the clock but keeps the last picture: a new encoder gets it at once (a still slide paints nothing new). */
  pause(): void {
    if (this.timer) this.cancel(this.timer)
    this.timer = null
  }
  stop(): void { this.pause(); this.latest = null; this.held = null; this.lastSentId = 0 }
  /** The figures since the last call (for the log), then starts counting afresh. */
  takeStats(): { sent: number; repeats: number; skipped: number; lost: number; resynced: number; maxLateMs: number } {
    const r = { sent: this.sent, repeats: this.repeats, skipped: this.skipped, lost: this.lost, resynced: this.resynced, maxLateMs: this.maxLateMs }
    this.maxLateMs = 0
    return r
  }
}

// ---------- Frame pacer ----------
/**
 * Hands the page's pictures to the encoder. Round 40: each new picture goes on as it arrives, once, instead of being sampled
 * again on a timer of its own. Two clocks of the same rate that are not in step (the page's paints and a fixed tick) repeat one
 * picture and skip the next whenever a paint lands near a tick: measured 32% of frames repeated or skipped at 60 fps, 10% at
 * 30 fps with a busy computer. ffmpeg then gives the frames even timestamps (-fps_mode cfr), which absorbs a frame of jitter.
 *
 * Pictures closer together than `minGap` of a frame (the page painting faster than the stream) wait for their turn, and only the
 * newest is sent, so the last change is never lost. A still picture is sent again every `idleMs` so the encoder keeps going.
 * When the encoder cannot take a frame (its pipe is full) the frame is skipped and the newest is tried again shortly.
 */
export class FramePacer {
  private latest: Uint8Array | null = null
  private fresh = false // `latest` has not been sent yet
  private timer: ReturnType<typeof setInterval> | null = null
  private wait: ReturnType<typeof setTimeout> | null = null
  private lastSentAt = -Infinity
  sent = 0
  skipped = 0
  private readonly period: number
  constructor(
    fps: number,
    private write: (frame: Uint8Array) => boolean, // returns false when the encoder cannot take more right now
    private schedule: (fn: () => void, ms: number) => ReturnType<typeof setInterval> = setInterval,
    private cancel: (t: ReturnType<typeof setInterval>) => void = clearInterval,
    private idleMs = 100,
    private now: () => number = Date.now,
    private later: (fn: () => void, ms: number) => ReturnType<typeof setTimeout> = setTimeout,
    private cancelLater: (t: ReturnType<typeof setTimeout>) => void = clearTimeout,
    private minGap = 0.6
  ) { this.period = 1000 / fps }
  push(frame: Uint8Array): void {
    this.latest = frame
    this.fresh = true
    if (this.timer) this.offer()
  }
  get running(): boolean { return this.timer !== null }
  /** Sends the newest picture now if it is time, or once it is. */
  private offer(): void {
    if (!this.latest || !this.fresh || this.wait) return
    const gap = this.now() - this.lastSentAt
    const min = this.period * this.minGap
    if (gap >= min) { this.send(); return }
    this.wait = this.later(() => { this.wait = null; if (this.timer) this.offer() }, Math.max(1, Math.ceil(min - gap)))
  }
  private send(): void {
    if (!this.latest) return
    if (this.write(this.latest)) { this.sent++; this.fresh = false; this.lastSentAt = this.now() }
    else this.skipped++
  }
  start(): void {
    if (this.timer) return
    // A light check a few times per frame: a skipped frame is retried, and a still picture is repeated every `idleMs`.
    this.timer = this.schedule(() => {
      if (!this.latest) return
      if (this.fresh) this.offer()
      else if (this.now() - this.lastSentAt >= this.idleMs) this.send()
    }, Math.max(4, Math.round(Math.min(this.period, this.idleMs) / 2)))
    this.offer()
  }
  /** Stops handing out frames but keeps the last one, so a reconnect has a picture at once (a still slide paints nothing new). */
  pause(): void {
    if (this.timer) this.cancel(this.timer)
    this.timer = null
    if (this.wait) this.cancelLater(this.wait)
    this.wait = null
    this.fresh = this.latest !== null // a new connection gets the picture at once
    this.lastSentAt = -Infinity
  }
  stop(): void {
    this.pause()
    this.latest = null
    this.fresh = false
  }
}

/** Round 89: an ffmpeg older than 5.1 refusing -fps_mode (LeurCast then uses -vsync, which it knows). */
export const noFpsMode = (stderr: string): boolean => /Unrecognized option '?fps_mode|Option '?fps_mode'? not found/i.test(stderr)

/**
 * Round 164: whether the encoder ended because its sound device could not be opened or read (unplugged, switched off, taken by
 * another program). Only used for a device that was working earlier in the same stream: a wrong choice at the start is still
 * reported as before.
 */
export const soundDeviceFailed = (tail: string): boolean =>
  /Could not find audio (only )?device|Error opening input|Could not run graph|No such entity|No such device|Input\/output error|Device or resource busy|I\/O error/i.test(tail)

/**
 * Round 164: ffmpeg arguments that listen to a sound input for `sec` seconds and print its loudest moment every tenth of a second
 * (lavfi.astats.Overall.Peak_level, in dB), writing nothing anywhere. `input` is audioInputArgs for the device.
 */
export function inputTestArgs(input: string[], sec: number): string[] {
  return [
    '-hide_banner', '-nostats', '-loglevel', 'info', ...input, '-t', String(sec), '-vn',
    '-af', 'aresample=48000,asetnsamples=n=4800:p=0,astats=metadata=1:reset=1,ametadata=mode=print:key=lavfi.astats.Overall.Peak_level',
    '-f', 'null', '-'
  ]
}

/** The peak level (dB) in one line of inputTestArgs' output; -Infinity for silence; undefined when the line has none. */
export function parseInputPeak(line: string): number | undefined {
  const m = /lavfi\.astats\.Overall\.Peak_level=(-?inf|-?\d+(?:\.\d+)?)/i.exec(line)
  if (!m) return undefined
  return /inf/i.test(m[1]) ? -Infinity : Number(m[1])
}
