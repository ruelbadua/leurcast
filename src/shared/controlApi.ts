import { parseRemoteCommand, type RemoteCommand, type RemoteState } from './remote'

/**
 * Round 52 (Pro): the Control API. Stream Deck (with Bitfocus Companion or a "web request" button), a hardware panel or any
 * script can run the show over HTTP on the local network, with a secret key instead of the phone PIN:
 *
 *   GET  /api/v1/status                       what is live, timers, macros… (for button feedback)
 *   POST /api/v1/command   {"type":"next"}    any command the phone remote may send (same whitelist)
 *   GET  /api/v1/do/next                      the same as short addresses, for devices that can only open a link
 *
 *   GET  /api/v1/events                       Round 54: the status as server-sent events, sent again whenever it changes
 *   WS   /api/v1/ws                           Round 54: a WebSocket: status pushed on every change, commands with replies
 *
 * The key goes in an "Authorization: Bearer …" or "X-LeurCast-Key" header (X-CueDeck-Key, from before the rename, still works) (or, for simple devices, ?key= in the address).
 * Everything here is pure, so it can be tested; the server is in main/webServer.ts.
 */

/** 32 hex characters (128 bits), or empty until it is first created. */
export const isControlKey = (v: unknown): v is string => typeof v === 'string' && (v === '' || /^[0-9a-f]{32}$/.test(v))

const STATES = ['on', 'off', 'toggle'] as const
const pick = <T extends string>(v: string | undefined, list: readonly T[], fallback?: T): T | null =>
  v === undefined || v === '' ? fallback ?? null : (list as readonly string[]).includes(v) ? (v as T) : null

/**
 * The command a short address stands for, or null. `segments` are the decoded parts after /api/v1/do/. Whatever comes out is
 * checked again by the phone remote's parser, so this can never allow more than a phone may do.
 */
export function commandFromPath(segments: readonly string[], query: URLSearchParams = new URLSearchParams()): RemoteCommand | null {
  if (segments.length === 0 || segments.length > 3 || segments.some((s) => s.length === 0 || s.length > 140)) return null
  const [a, b, c] = segments
  const raw = ((): unknown => {
    switch (a) {
      case 'next': case 'previous': return segments.length === 1 ? { type: a } : null
      case 'hide-overlays': return segments.length === 1 ? { type: 'hideOverlays' } : null
      case 'item': case 'sermon': return segments.length === 2 ? { type: a, op: b } : null
      case 'black': case 'freeze': { const state = pick(b, STATES, 'toggle'); return state && segments.length <= 2 ? { type: a, state } : null }
      case 'clear': return segments.length <= 2 ? { type: 'clear', what: b ?? 'all' } : null
      case 'macro': return segments.length === 2 ? { type: 'macro', id: b } : null
      case 'timer': return segments.length === 3 ? { type: 'timer', id: b, op: c } : null
      case 'message': return segments.length === 3 ? { type: 'message', id: b, op: c } : null
      case 'prop': return segments.length <= 3 && b ? { type: 'prop', id: b, op: c ?? 'toggle' } : null
      case 'stage-layout': return segments.length === 2 ? { type: 'stageLayout', id: b } : null
      case 'goto': return segments.length === 2 ? { type: 'goto', slideId: b } : null
      // Round 144: /do/stream-content/follow, /black, /play, /pause, /play-pause, /restart, /loop; /do/stream-send/<slide id>
      case 'stream-content': return segments.length === 2 ? { type: 'streamContent', op: b.replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase()) } : null
      case 'stream-send': return segments.length === 2 ? { type: 'streamSend', slideId: b } : null
      // Round 145: /do/stream-scene/<scene id> plays a pre-service scene (stream-content/countdown and /stop-scene above)
      case 'stream-scene': return segments.length === 2 ? { type: 'streamScene', id: b } : null
      // Round 147: /do/stream-layout/<layout id> puts a saved stream layout on the stream; /do/stream-layout/off takes it off
      case 'stream-layout': return segments.length === 2 ? { type: 'streamLayout', id: b === 'off' ? null : b } : null
      case 'zoom': return segments.length === 2 ? { type: 'zoom', step: b } : null
      case 'camera-source': return segments.length === 2 ? { type: 'cameraSource', id: b } : null
      // Round 151: /do/camera-preset/<id> (on the stream), /do/camera-preset/<id>/screen or /both
      case 'camera-preset': return segments.length === 2 ? { type: 'cameraPreset', id: b } : segments.length === 3 ? { type: 'cameraPreset', id: b, target: c } : null
      case 'stream': case 'record': return segments.length === 2 ? { type: a, op: b } : null
      // Round 58: /do/vmix/cut, /do/vmix/overlay-toggle, /do/vmix/fade-to-black… (camelCase works too)
      case 'vmix': return segments.length === 2 ? { type: 'vmix', action: b.replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase()) } : null
      // Round 59: /do/obs/source-toggle, /do/obs/transition, /do/obs/program-scene/<scene name> (or /do/obs/scene/<name>)…
      case 'obs': {
        const action = (b === 'scene' ? 'programScene' : b === 'preview' ? 'previewScene' : b.replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase()))
        return segments.length === 3 ? { type: 'obs', action, scene: c } : segments.length === 2 ? { type: 'obs', action } : null
      }
      case 'audio': {
        if (segments.length !== 2) return null
        if (b === 'playlist') return null // needs an id: /audio/playlist is not a command
        return ['resume', 'pause', 'stop', 'next', 'previous', 'fadeOut', 'fade-out'].includes(b) ? { type: 'audio', request: { type: b === 'fade-out' ? 'fadeOut' : b } } : null
      }
      case 'scripture': return segments.length === 1 ? { type: 'scripture', reference: query.get('ref') ?? '', version: query.get('version') ?? '' } : null
      default: return null
    }
  })()
  return parseRemoteCommand(raw)
}

/** Splits /api/v1/do/a/b/c into decoded parts, or null for an address that is not one of these (or not decodable). */
export function doSegments(path: string): string[] | null {
  const prefix = '/api/v1/do/'
  if (!path.startsWith(prefix)) return null
  try {
    return path.slice(prefix.length).split('/').filter((s, i, all) => s !== '' || i < all.length - 1).map((s) => decodeURIComponent(s))
  } catch { return null }
}

/** The key a request carries: the Authorization header, then X-LeurCast-Key, then ?key=. Long values are cut, never trusted. */
export function controlKeyFrom(headers: Record<string, string | string[] | undefined>, query: URLSearchParams): string {
  const one = (v: string | string[] | undefined): string => (Array.isArray(v) ? v[0] ?? '' : v ?? '')
  const auth = one(headers.authorization)
  if (/^bearer\s+/i.test(auth)) return auth.replace(/^bearer\s+/i, '').trim().slice(0, 100)
  // Round 99: X-LeurCast-Key, or X-CueDeck-Key from buttons set up before the app was renamed
  const h = (one(headers['x-leurcast-key']) || one(headers['x-cuedeck-key'])).trim()
  if (h) return h.slice(0, 100)
  return (query.get('key') ?? '').slice(0, 100)
}

/**
 * Wrong keys are throttled per device and overall, like wrong PINs, so the key cannot be guessed by trying. A key is long
 * enough that this is a second line of defence; it also keeps a misconfigured button from filling the log.
 */
export class KeyGuard {
  private failures = new Map<string, { count: number; lockedUntil: number }>()
  private recent: number[] = []
  private globalLockedUntil = 0
  constructor(private perClient = 10, private lockMs = 60_000, private globalMax = 50, private windowMs = 10 * 60_000) {}

  /** Whether this device may try now; when not, how long until it may. */
  blocked(client: string, now = Date.now()): number {
    if (now < this.globalLockedUntil) return this.globalLockedUntil - now
    const f = this.failures.get(client)
    return f && now < f.lockedUntil ? f.lockedUntil - now : 0
  }

  success(client: string): void { this.failures.delete(client) }

  failure(client: string, now = Date.now()): void {
    const f = this.failures.get(client)
    const count = (f && f.lockedUntil > 0 && now >= f.lockedUntil ? 0 : f?.count ?? 0) + 1
    const locked = count >= this.perClient
    this.failures.set(client, { count: locked ? 0 : count, lockedUntil: locked ? now + this.lockMs : 0 })
    this.recent = [...this.recent.filter((t) => now - t < this.windowMs), now]
    if (this.recent.length >= this.globalMax) { this.globalLockedUntil = now + this.lockMs; this.recent = [] }
    if (this.failures.size > 500) this.failures.clear()
  }
}

/** What Settings shows about the Control API. */
export interface ControlInfo { on: boolean; allowed: boolean; key: string; urls: string[]; /** Round 54: live connections (WebSocket, events) now */ live?: number }

/** What /api/v1/status answers: enough for button colours and labels, nothing private (no notes, chat or people). */
export interface ControlStatus {
  app: 'LeurCast'
  api: 1
  live: { title: string; section: string; position: string; current: string; next: string; black: boolean; frozen: boolean; textCleared: boolean; hasLive: boolean }
  stream: string
  record: string
  macros: { id: string; name: string }[]
  timers: { id: string; name: string; running: boolean; text: string }[]
  messages: { id: string; name: string; showing: boolean }[]
  props: { id: string; name: string; showing: boolean }[]
  stageLayouts: { id: string; name: string; active: boolean }[]
  audio: { status: string; track: string }
  /** Round 59: vMix and OBS, when LeurCast is linked to them (for Stream Deck button colours). */
  vmix?: { connected: boolean; program: string; preview: string; overlayOn: boolean; onProgram: boolean; onPreview: boolean; fadeToBlack: boolean; streaming: boolean; recording: boolean }
  obs?: { connected: boolean; program: string; preview: string; scenes: string[]; studioMode: boolean; sourceOn: boolean; streaming: boolean; recording: boolean }
  /** Round 144: what the stream shows: following the audience screen, or its own content (black, a slide, its own video). */
  streamContent?: import('./remote').RemoteStreamContent
}

export function controlStatus(s: RemoteState): ControlStatus {
  return {
    app: 'LeurCast', api: 1,
    live: { title: s.live.title, section: s.live.section, position: s.live.position, current: s.live.current, next: s.live.next, black: s.live.black, frozen: s.live.frozen, textCleared: s.live.textCleared, hasLive: s.live.hasLive },
    stream: s.stream.state, record: s.record.state,
    macros: s.macros.map((m) => ({ id: m.id, name: m.name })),
    timers: s.timers.map((t) => ({ ...t })),
    messages: s.messages.map((m) => ({ ...m })),
    props: s.props.map((p) => ({ ...p })),
    stageLayouts: (s.stage?.layouts ?? []).map((l) => ({ ...l, active: s.stage?.active === l.id })),
    audio: { status: s.audio.status, track: s.audio.track },
    ...(s.vmix?.enabled ? { vmix: { connected: s.vmix.connected, program: s.vmix.program, preview: s.vmix.previewTitle, overlayOn: s.vmix.overlayOn, onProgram: s.vmix.onProgram, onPreview: s.vmix.onPreview, fadeToBlack: s.vmix.fadeToBlack, streaming: s.vmix.streaming, recording: s.vmix.recording } } : {}),
    ...(s.streamContent ? { streamContent: { ...s.streamContent, video: s.streamContent.video ? { ...s.streamContent.video, positionMs: Math.floor(s.streamContent.video.positionMs / 1000) * 1000 } : null /* whole seconds, so a button is told at most once a second */ } } : {}),
    ...(s.obs?.enabled ? { obs: { connected: s.obs.connected, program: s.obs.program, preview: s.obs.preview, scenes: [...s.obs.scenes], studioMode: s.obs.studioMode, sourceOn: s.obs.sourceOn, streaming: s.obs.streaming, recording: s.obs.recording } } : {})
  }
}

/** Example short addresses shown in Settings, so a Stream Deck button can be set up by copying one. */
export const CONTROL_EXAMPLES: readonly { path: string; what: string }[] = [
  { path: 'next', what: 'Next slide' },
  { path: 'previous', what: 'Previous slide' },
  { path: 'item/next', what: 'Next service item' },
  { path: 'black/toggle', what: 'Black screen on or off' },
  { path: 'freeze/toggle', what: 'Freeze on or off' },
  { path: 'clear/text', what: 'Clear the words (also background, all)' },
  { path: 'hide-overlays', what: 'Hide messages, props and timers' },
  { path: 'macro/<id>', what: 'Run a macro (ids are in /api/v1/status)' },
  { path: 'timer/<id>/start', what: 'Start, pause or reset a timer' },
  { path: 'prop/<id>/toggle', what: 'Show or hide a prop' },
  { path: 'stage-layout/<id>', what: 'Switch the stage display' },
  { path: 'audio/pause', what: 'Background audio: resume, pause, next, fade-out' },
  { path: 'scripture?ref=John%203:16&version=KJV', what: 'Put a Bible passage on screen' },
  { path: 'stream-content/follow', what: 'The stream follows the audience screen again (also black, play-pause, restart, loop for its own content)' },
  { path: 'stream-content/countdown', what: 'The countdown screen on the stream only (stream-content/stop-scene stops a pre-service scene)' },
  { path: 'stream-scene/<scene id>', what: 'Play a pre-service scene on the stream (the ids are in status, streamContent.scenes)' },
  { path: 'stream-layout/<layout id>', what: 'Use a saved stream layout (the ids are in status, streamContent.layouts); stream-layout/off takes it off' },
  { path: 'stream/start', what: 'Start or stop the stream / recording (needs the stream switch)' },
  { path: 'vmix/overlay-toggle', what: 'vMix: LeurCast overlay on/off (also cut, fade, fade-to-black, cue-deck-to-program…)' },
  { path: 'obs/scene/Camera%201', what: 'OBS: switch to a scene (also source-toggle, transition, preview/<scene>, start-streaming…)' }
]

/**
 * Round 54: what a Control API WebSocket client may send (JSON text):
 *   {"type":"command","id":"1","command":{"type":"next"}}   any phone-remote command
 *   {"type":"do","id":"2","path":"black/toggle"}             a short address, as after /api/v1/do/
 *   {"type":"status"}                                        send the status now
 * Every reply carries the same id (up to 64 characters), so a button knows which press it answers.
 */
export type ControlMessage =
  | { kind: 'run'; id: string; command: RemoteCommand | null }
  | { kind: 'status'; id: string }
  | { kind: 'bad'; id: string; error: string }

export function parseControlMessage(text: string): ControlMessage {
  let m: unknown
  try { m = JSON.parse(text) } catch { return { kind: 'bad', id: '', error: 'Send JSON.' } }
  if (!m || typeof m !== 'object' || Array.isArray(m)) return { kind: 'bad', id: '', error: 'Send a JSON object.' }
  const o = m as Record<string, unknown>
  const id = typeof o.id === 'string' ? o.id.slice(0, 64) : typeof o.id === 'number' && Number.isFinite(o.id) ? String(o.id) : ''
  switch (o.type) {
    case 'command': return { kind: 'run', id, command: parseRemoteCommand(o.command) }
    case 'do': {
      if (typeof o.path !== 'string' || o.path.length > 400) return { kind: 'bad', id, error: 'path must be a short address such as "black/toggle".' }
      const [path, q = ''] = o.path.replace(/^\/+/, '').split('?', 2)
      const segs = doSegments(`/api/v1/do/${path}`)
      return { kind: 'run', id, command: segs ? commandFromPath(segs, new URLSearchParams(q)) : null }
    }
    case 'status': return { kind: 'status', id }
    default: return { kind: 'bad', id, error: 'type must be "command", "do" or "status".' }
  }
}

/** Round 54: WebSockets and event streams open at once (each is a lit Stream Deck or a script). */
export const MAX_CONTROL_LIVE_CLIENTS = 20
