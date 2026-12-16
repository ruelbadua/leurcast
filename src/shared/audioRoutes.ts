import type { AudioOutputSettings } from './types'

/**
 * Round 67: each kind of sound can go to its own speakers or sound card.
 * '' is the computer's default output. SAME_AS_VIDEOS (on audio files and the camera) follows whatever videos use, which is
 * how setups made before Round 67 keep working unchanged.
 */
export const SAME_AS_VIDEOS = '@videos'

export type SoundKind = 'video' | 'audio' | 'camera' | 'music' | 'preview'

export interface SoundRoute { kind: SoundKind; key: keyof AudioOutputSettings; label: string; hint: string; follows: boolean }

/** The routing table, in the order it is shown. `follows`: the route can be "Same as videos". */
export const SOUND_ROUTES: SoundRoute[] = [
  { kind: 'video', key: 'media', label: 'Videos on the screen', hint: 'The sound of videos playing on the audience screen.', follows: false },
  { kind: 'audio', key: 'audio', label: 'Audio files on the screen', hint: 'Audio slides and sound files played from the service or a presentation.', follows: true },
  { kind: 'camera', key: 'camera', label: 'Camera sound', hint: 'The camera’s microphone when its sound is on.', follows: true },
  { kind: 'music', key: 'music', label: 'Background music', hint: 'The Audio panel: music, playlists and slide background music.', follows: false },
  { kind: 'preview', key: 'preview', label: 'Preview (operator)', hint: 'Video previews on this computer when the headphones button is on, for checking a video before it goes live.', follows: false }
]

const labelKey = (key: keyof AudioOutputSettings): keyof AudioOutputSettings => `${key}Label` as keyof AudioOutputSettings

/** The device a sound plays on ('' = the default output). Missing new keys behave as before Round 67. */
export function soundSink(out: Partial<AudioOutputSettings> | null | undefined, kind: SoundKind): string {
  const o = out ?? {}
  const media = o.media ?? ''
  switch (kind) {
    case 'video': return media
    case 'music': return o.music ?? ''
    case 'preview': return o.preview ?? ''
    case 'audio': return o.audio === undefined || o.audio === SAME_AS_VIDEOS ? media : o.audio
    case 'camera': return o.camera === undefined || o.camera === SAME_AS_VIDEOS ? media : o.camera
  }
}

/** The value stored for a route (SAME_AS_VIDEOS for a following route that was never set). */
export function routeValue(out: Partial<AudioOutputSettings> | null | undefined, r: SoundRoute): string {
  const v = (out ?? {})[r.key]
  return typeof v === 'string' ? v : r.follows ? SAME_AS_VIDEOS : ''
}

/** Saves one route with the device's name, so the choice can still be shown when the device is unplugged. */
export function setRoute(out: AudioOutputSettings, r: SoundRoute, deviceId: string, label: string): AudioOutputSettings {
  return { ...out, [r.key]: deviceId, [labelKey(r.key)]: deviceId === SAME_AS_VIDEOS || deviceId === '' ? '' : label }
}

/** The stored device name for a route ('' when none). */
export function routeLabel(out: Partial<AudioOutputSettings> | null | undefined, r: SoundRoute): string {
  const v = (out ?? {})[labelKey(r.key)]
  return typeof v === 'string' ? v : ''
}

/** How many different outputs are in use (for the setup checklist). */
export function outputsInUse(out: Partial<AudioOutputSettings> | null | undefined): number {
  return new Set(SOUND_ROUTES.map((r) => soundSink(out, r.kind))).size
}

/** Round 109: true when every sound plays on the computer's default speakers (the Free setting). */
export function isDefaultRouting(out: Partial<AudioOutputSettings> | null | undefined): boolean {
  if (!out || typeof out !== 'object') return true
  return SOUND_ROUTES.every((r) => { const v = out[r.key]; return v === undefined || v === '' || v === SAME_AS_VIDEOS })
}
