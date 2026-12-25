import type { SourceLevels } from './streamLevels'
import { MIX_MAX_DB, MIX_MIN_DB, MIX_SOURCES, clampDb, type FullMix, type MixSource } from './streamMix'

/**
 * Round 159: the stream's sound from the technician desk. The desk changes the same stream settings the operator's Streaming
 * page changes (the sound mixer's levels and mutes, and the sound device), so everything behaves as it does there: the video,
 * music and camera levels change at once; the microphone level restarts the encoder for about a second while live (Round 55).
 *
 * The sound device is opened by the encoder. Round 163: changing it while live restarts the encoder's sound for about a second
 * (viewers stay connected); a device that cannot be opened puts the previous one back. The device list is the main computer's own (ffmpeg lists it there); a
 * browser never sees or opens the main computer's microphones.
 */
/** Round 174: the microphone itself (before its level in the mixer), as the desk shows it. */
export interface DeskMic {
  /** dBFS, -99 for silence; null while nothing listens to it (no stream, recording or feed being read). */
  level: number | null
  /** How long nothing at all has been heard, once that is long enough to warn about (Round 171); 0: no warning. */
  silentSec: number
}

export interface DeskSound {
  mix: FullMix
  /** The sound device the stream and recordings use ('' = none: the stream sends silence). */
  device: string
  /** Why the device cannot be changed now (null: it can). */
  deviceLock: string | null
  mic?: DeskMic
  /** Round 175: how loud the other sources go into the stream (dBFS after their level above); null while nothing runs. */
  levels?: SourceLevels
}

export const DEVICE_NAME_MAX = 200

/** A sound device name as the stream settings accept it (and '' for none). */
export function isDeviceName(x: unknown): x is string {
  return typeof x === 'string' && x.length <= DEVICE_NAME_MAX && !/[\u0000-\u001f\u007f"]/.test(x)
}

/** The mix with one channel's level and/or mute changed (the level kept within range). */
export function withMix(mix: FullMix, source: MixSource, db?: number, muted?: boolean): FullMix {
  const cur = mix[source]
  return { ...mix, [source]: { db: db === undefined ? cur.db : clampDb(db), muted: muted === undefined ? cur.muted : muted } }
}

/** Whether a desk command's level and mute are acceptable. */
export function isMixChange(source: unknown, db: unknown, muted: unknown): boolean {
  if (!(MIX_SOURCES as unknown[]).includes(source)) return false
  if (db === undefined && muted === undefined) return false
  if (db !== undefined && !(typeof db === 'number' && Number.isInteger(db) && db >= MIX_MIN_DB && db <= MIX_MAX_DB)) return false
  return muted === undefined || typeof muted === 'boolean'
}

/**
 * Why the sound device must stay as it is, or null. Round 163: the stream (and a recording of the program, which reads the
 * stream's encoder) switch to a new device while live, by restarting the encoder's sound for about a second. Only a recording that
 * runs its own encoder (the "own size and quality" choice) keeps its device to the end; the new one is used from the next.
 */
export function deviceLockOf(_streamState: string, recordState: string, recordOpensDevice = false): string | null {
  // Round 165: a recording with its own size and quality switches too (in a new part of its file), so nothing locks the choice
  // any more, except while that recording is stopping (its last part is being finished and joined).
  if (recordOpensDevice && recordState === 'stopping') return 'The recording is being finished. Change the sound device in a moment.'
  return null
}

/** The device a desk asked for, checked against the main computer's own list ('' is always allowed: no device). */
export function deviceChoice(device: string, list: readonly string[]): { ok: true } | { ok: false; error: string } {
  if (device === '' || list.includes(device)) return { ok: true }
  return { ok: false, error: 'That sound device is not on the main computer now. Refresh the list.' }
}
