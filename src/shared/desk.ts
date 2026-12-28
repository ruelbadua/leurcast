import type { RemoteCommand } from './remote'

/**
 * Round 154: the Technician desk. A second computer (a laptop at the back, the sound desk) opens LeurCast in its web browser and
 * runs the stream, cameras, sound and media while the operator runs the slides. No second installation: it is a page of the
 * same web server as the phone remote, with the same sign-in (the PIN or a person's access code) and the same permissions.
 *
 * Pairing: the first time a computer signs in, the operator is asked on the main computer whether to allow it (by its name,
 * the person and its network address). A computer that was allowed keeps a secret of its own (in its browser) and signs in
 * again without asking, until the operator removes it. The operator can turn the desk off at any time, which signs every
 * desk out at once; the phone remote is not affected.
 */

/** The music files the desk gets by name (its list shows 200 at a time and searches all of them). */
export const DESK_MUSIC_MAX = 5000

export interface DeskDevice {
  id: string // 'd' + 12 hex characters
  name: string // what the technician called the computer ("Sound desk laptop")
  keyHash: string // SHA-256 (hex) of the secret the computer's browser keeps; the secret itself is never stored here
  who: string | null // the person (remote user id) it signed in as; null: the main PIN
  addedAt: number
}
export const MAX_DESK_DEVICES = 12
export const MAX_DESK_PENDING = 5
/** How long the operator has to answer a pairing request. */
export const DESK_PAIR_TTL_MS = 120_000

const HEX64 = /^[0-9a-f]{64}$/
export const isDeskSecret = (x: unknown): x is string => typeof x === 'string' && HEX64.test(x)
export const isDeskDeviceId = (x: unknown): x is string => typeof x === 'string' && /^d[0-9a-f]{12}$/.test(x)

/** A computer's name as typed: one line, no control characters, at most 40 characters ('' when nothing usable is left). */
export function deskName(x: unknown): string {
  if (typeof x !== 'string') return ''
  return x.replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40)
}

export function isDeskDevice(x: unknown): x is DeskDevice {
  if (typeof x !== 'object' || x === null) return false
  const d = x as Record<string, unknown>
  return isDeskDeviceId(d.id) && typeof d.name === 'string' && d.name.length > 0 && d.name === deskName(d.name) && typeof d.keyHash === 'string' && HEX64.test(d.keyHash) &&
    (d.who === null || (typeof d.who === 'string' && /^[a-z0-9-]{1,40}$/i.test(d.who))) && typeof d.addedAt === 'number' && Number.isFinite(d.addedAt)
}
export function areDeskDevices(x: unknown): x is DeskDevice[] {
  return Array.isArray(x) && x.length <= MAX_DESK_DEVICES && x.every(isDeskDevice) && new Set(x.map((d) => d.id)).size === x.length && new Set(x.map((d) => d.keyHash)).size === x.length
}

/** The operator is asked about this computer. */
export interface DeskPairRequest { id: string; name: string; person: string; address: string; at: number }

/** Whether the desk is on: it needs the phone remote's web server and sign-in, and its own switch. */
export const deskOn = (n: { remoteEnabled: boolean; deskEnabled?: boolean }): boolean => n.remoteEnabled && n.deskEnabled === true
/** Whether a new computer must be allowed by the operator first (on unless switched off). */
export const deskApproval = (n: { deskApproval?: boolean }): boolean => n.deskApproval !== false

// ---------- What the desk sees, besides what a phone sees ----------

export interface DeskStream {
  state: string
  uptimeSec: number // since it went live (0 when not live)
  fps: number
  targetFps: number
  bitrateKbps: number
  targetKbps: number
  speed: number // the encoder's speed (1 = real time)
  dropped: number // frames the encoder dropped (as ffmpeg counts them)
  reconnects: number
  health: { level: 'good' | 'busy' | 'bad'; text: string } | null
  warning: string | null
  level: number | null // the stream's sound, dBFS
  size: string // "1280 × 720 at 30 fps"
  encoder: string
  destinations: number // how many places it is sent to
}
export interface DeskRecord { state: string; uptimeSec: number; message: string | null; file: string }
export interface DeskSystem { cpu: number; appCpu: number; memUsedPct: number; at: number }
export interface DeskExtras {
  stream: DeskStream
  record: DeskRecord
  system: DeskSystem | null
  /** The audience screen's camera layout and the stream's, with the second camera of Equal (round 152). */
  cameras: { twoCamerasOk: boolean; streamSecond: string | null; /** Round 198: live pictures of the cameras. */ pictures?: boolean; transitions: { id: string; name: string }[]; transition: { type: string; ms: number } | null }
  device: { id: string; name: string } | null
  operator: { connected: boolean }
  /** Round 159: the stream's sound mixer and sound device (see deskSound.ts). */
  sound?: import('./deskSound').DeskSound
}

export interface DeskLibrary {
  playlists: { id: string; name: string; tracks: number }[]
  music: { id: number; title: string }[]
  photos: { id: number; name: string; kind: 'image' | 'video' }[]
  photosTotal?: number // Round 189: how many there are; `photos` has the newest
  loops?: DeskLoop[] // Round 228
}
/** Round 228: a motion loop the desk can put on the audience screen (`design`: an own design, worked out for a page). */
export interface DeskLoop { id: string; name: string; group: string; asset?: number; design?: import('./streamDesign').StreamDesign }

/** Round 154: the stream as the desk shows it. */
export function deskStream(s: { state: string; startedAt: number | null; fps: number; bitrateKbps: number; speed: number; dropped: number; attempt: number; warning?: string | null; level?: number | null },
  cfg: { width: number; height: number; fps: number; videoKbps: number; encoder: string; extras?: { enabled: boolean; url: string }[] },
  health: DeskStream['health'], now: number, encoderUsed: string | null): DeskStream {
  const live = s.state === 'live' || s.state === 'reconnecting'
  return {
    state: s.state, uptimeSec: live && s.startedAt ? Math.max(0, Math.round((now - s.startedAt) / 1000)) : 0,
    fps: Math.round(s.fps * 10) / 10, targetFps: cfg.fps, bitrateKbps: Math.round(s.bitrateKbps), targetKbps: cfg.videoKbps, speed: Math.round(s.speed * 100) / 100,
    dropped: s.dropped, reconnects: Math.max(0, s.attempt), health, warning: s.warning ?? null, level: s.level ?? null,
    size: `${cfg.width} × ${cfg.height} at ${cfg.fps} fps`, encoder: encoderLabel(encoderUsed ?? cfg.encoder),
    destinations: 1 + (cfg.extras ?? []).filter((d) => d.enabled && d.url !== '').length
  }
}

export function encoderLabel(e: string): string {
  switch (e) {
    case 'h264_nvenc': return 'NVIDIA graphics card (NVENC)'
    case 'h264_qsv': return 'Intel graphics (Quick Sync)'
    case 'h264_amf': return 'AMD graphics card (AMF)'
    case 'h264_videotoolbox': return 'Apple graphics (VideoToolbox)'
    case 'libx264': return 'Processor (x264, software)'
    case 'auto': return 'Automatic (graphics card when it works)'
    default: return e
  }
}

/**
 * Round 154: the line the operator sees when a desk does something that changes what goes out (the stream, a recording,
 * cameras, the sound), so a change never comes as a surprise. Null: nothing worth a line (the next change replaces it anyway).
 */
export function deskNote(cmd: RemoteCommand, by: string): string | null {
  const who = by.trim() || 'The technician desk'
  switch (cmd.type) {
    case 'stream': return `${who} ${cmd.op === 'start' ? 'started' : 'stopped'} the live stream.`
    case 'record': return `${who} ${cmd.op === 'start' ? 'started' : 'stopped'} the recording.`
    case 'camera': return `${who} changed the camera on ${cmd.target === 'both' ? 'the screen and the stream' : cmd.target === 'stream' ? 'the stream' : 'the audience screen'}.`
    case 'cameraSource': return `${who} switched the camera.`
    case 'cameraPreset': return `${who} put a saved camera layout on ${cmd.target === 'both' ? 'the screen and the stream' : cmd.target === 'stream' ? 'the stream' : 'the audience screen'}.`
    case 'streamContent': return cmd.op === 'follow' ? `${who} made the stream follow the audience screen again.` : null
    case 'streamScene': return `${who} started a scene on the stream.`
    case 'streamLayout': return `${who} ${cmd.id === null ? 'turned the stream layout off' : 'changed the stream layout'}.`
    case 'streamMic': return cmd.device ? `${who} changed the microphone to “${cmd.device}”.` : `${who} turned the microphone off for the stream and recordings.`
    case 'streamTransition': return null
    default: return null
  }
}

/** Ids the desk's own sections use, in order. */
export const DESK_SECTIONS = [
  { id: 'stream', label: 'Streaming' },
  { id: 'cameras', label: 'Cameras' },
  { id: 'audio', label: 'Audio' },
  { id: 'media', label: 'Media' }
] as const
