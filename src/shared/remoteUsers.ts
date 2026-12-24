import { isVmixStreamAction } from './vmix'
import { isObsStreamAction } from './obs'
import type { RemoteCommand } from './remote'

/**
 * People who use the phone remote, each with their own access code (and QR code) and only the controls their job needs:
 * the media desk runs the slides, the stage manager handles timers and announcements, the band sees the words and can ask
 * the operator for something. The main PIN still gives full access, for the operator's own phone.
 */
export const REMOTE_PERMISSIONS = [
  { id: 'slides', label: 'Move through the slides', hint: 'Next, Back, pick any slide, zoom, turn sermon pages' },
  { id: 'screen', label: 'Clear and black the screen', hint: 'Black, Clear text, Clear all, and the video on the screen (pause, stop, sound)' },
  { id: 'overlays', label: 'Timers, messages and props', hint: 'Start and pause timers, show messages and props' },
  { id: 'macros', label: 'Run macros', hint: 'The macro buttons' },
  { id: 'audio', label: 'Background music', hint: 'Play, pause, skip, volume' },
  { id: 'camera', label: 'Cameras', hint: 'Camera layout, switch camera, move PTZ cameras' },
  { id: 'stream', label: 'Stream and recording', hint: 'Start and stop the live stream and the recording' },
  { id: 'announce', label: 'Announce on screen', hint: 'A short line, a photo or a video on the audience screen (and pause, stop or the sound of that video)' },
  { id: 'stage', label: 'Stage display layout', hint: 'Switch the stage screen between lyrics, chords, sermon…' },
  { id: 'chat', label: 'Chat with the operator', hint: 'Send and read messages' }
] as const
export type RemotePermission = (typeof REMOTE_PERMISSIONS)[number]['id']
export const ALL_PERMISSIONS: RemotePermission[] = REMOTE_PERMISSIONS.map((p) => p.id)
const PERM_IDS = new Set<string>(ALL_PERMISSIONS)

export const REMOTE_ROLES = [
  { id: 'technical-head', label: 'Technical Head', hint: 'Everything, including the stream and recording.', permissions: ALL_PERMISSIONS },
  { id: 'media-tech', label: 'Off-Stage Media Technician', hint: 'Runs the slides, screen, cameras, music and macros. Not the stream.', permissions: ['slides', 'screen', 'overlays', 'macros', 'audio', 'camera', 'announce', 'stage', 'chat'] as RemotePermission[] },
  { id: 'stage-manager', label: 'Stage Manager', hint: 'Timers, messages, announcements and the stage layout. Sees the slides, cannot change them.', permissions: ['overlays', 'announce', 'stage', 'chat'] as RemotePermission[] },
  { id: 'presenter', label: 'Presenter (pastor, presider, guest speaker)', hint: 'A clicker for their own slides, the stage display on their phone (now, next, notes, timers, clock) and chat with the operator.', permissions: ['slides', 'chat'] as RemotePermission[] },
  { id: 'band', label: 'Band / Technical Area', hint: 'Sees what is on screen and what is next, switches the stage layout, and chats with the operator.', permissions: ['stage', 'chat'] as RemotePermission[] },
  { id: 'custom', label: 'Custom', hint: 'Choose each permission yourself.', permissions: [] as RemotePermission[] }
] as const
export type RemoteRole = (typeof REMOTE_ROLES)[number]['id']
const ROLE_IDS = new Set<string>(REMOTE_ROLES.map((r) => r.id))
export const roleOf = (id: string) => REMOTE_ROLES.find((r) => r.id === id) ?? REMOTE_ROLES[REMOTE_ROLES.length - 1]

export interface RemoteUser {
  id: string
  name: string
  role: RemoteRole
  permissions: RemotePermission[]
  code: string // 6 digits, different from every other code and from the main PIN
  enabled: boolean
}
export const MAX_REMOTE_USERS = 8

/** What a signed-in phone may do. The main PIN is `who: null`; the stream and announcements still follow their own switches. */
export interface RemoteAccess { who: string | null; name: string; role: string; permissions: RemotePermission[]; roleId?: string }

export function isRemoteUser(x: unknown): x is RemoteUser {
  if (typeof x !== 'object' || x === null) return false
  const u = x as Record<string, unknown>
  return typeof u.id === 'string' && /^[a-z0-9-]{1,40}$/i.test(u.id) && typeof u.name === 'string' && u.name.trim().length > 0 && u.name.length <= 40 &&
    typeof u.role === 'string' && ROLE_IDS.has(u.role) && Array.isArray(u.permissions) && u.permissions.every((p) => typeof p === 'string' && PERM_IDS.has(p)) &&
    new Set(u.permissions).size === u.permissions.length && typeof u.code === 'string' && /^\d{6}$/.test(u.code) && typeof u.enabled === 'boolean'
}

/** Users are valid together: at most eight, unique ids and codes, and no code equal to the main PIN. */
export function areRemoteUsers(x: unknown, pin: string): x is RemoteUser[] {
  if (!Array.isArray(x) || x.length > MAX_REMOTE_USERS || !x.every(isRemoteUser)) return false
  const codes = new Set(x.map((u) => u.code))
  return new Set(x.map((u) => u.id)).size === x.length && codes.size === x.length && !codes.has(pin)
}

/**
 * Round 73: whether these permissions allow the command. The screen video may also be controlled with Announce: that permission
 * can start a video from the phone's Quick show, so it can pause and stop it too (a Stage Manager could start one and not stop it).
 */
export function commandAllowed(cmd: RemoteCommand, permissions: readonly RemotePermission[]): boolean {
  if (permissions.includes(commandPermission(cmd))) return true
  return cmd.type === 'video' && permissions.includes('announce')
}

/** The permission a phone command needs. */
export function commandPermission(cmd: RemoteCommand): RemotePermission {
  switch (cmd.type) {
    case 'next': case 'previous': case 'back': case 'goto': case 'zoom': case 'sermon': case 'item': case 'scripture': return 'slides'
    case 'black': case 'freeze': case 'clear': case 'hideOverlays': case 'video': case 'streamContent': case 'streamSend': case 'streamScene': case 'streamLayout': return 'screen' // round 144: what the stream shows is part of the screens
    case 'timer': case 'message': case 'prop': return 'overlays'
    case 'macro': return 'macros'
    case 'audio': return 'audio'
    case 'camera': case 'cameraSource': case 'cameraPreset': case 'ptz': case 'streamTransition': return 'camera'
    case 'stream': case 'record': case 'streamMix': case 'streamMic': return 'stream'
    case 'vmix': return isVmixStreamAction(cmd.action) ? 'stream' : 'camera' // vMix's stream/recording like LeurCast's; the rest is camera switching
    case 'obs': return isObsStreamAction(cmd.action) ? 'stream' : 'camera' // the same for OBS
    case 'stageLayout': return 'stage'
    case 'quickClear': return 'announce'
  }
}

/** A fresh 6-digit code that no one else has and that is not the PIN. `rand` returns 0 ≤ n < 1. */
export function newAccessCode(taken: string[], rand: () => number = Math.random): string {
  for (let i = 0; i < 1000; i++) {
    const c = String(100000 + Math.floor(rand() * 900000))
    if (!taken.includes(c)) return c
  }
  throw new Error('Could not make a new access code.')
}

/** A new person, with the role's permissions. */
export function newRemoteUser(name: string, role: RemoteRole, taken: string[], rand: () => number = Math.random): RemoteUser {
  return { id: `u${Math.floor(rand() * 1e9).toString(36)}${Date.now().toString(36)}`, name: name.trim().slice(0, 40) || roleOf(role).label, role, permissions: [...roleOf(role).permissions], code: newAccessCode(taken, rand), enabled: true }
}

/** The address a person's QR code opens: the remote, signing in with their code by itself. */
export const accessLink = (remoteUrl: string, code: string): string => `${remoteUrl.replace(/\/?$/, '/')}#code=${code}`
