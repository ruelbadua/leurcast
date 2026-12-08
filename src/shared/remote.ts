import { areRemoteUsers } from './remoteUsers'
import { parsePtzCommand, type PtzCommand } from './ptz'
import { isVmixAction, type VmixAction, type VmixState } from './vmix'
import { parseObsCommand, type ObsCommand, type ObsState } from './obs'
import { activeSource, isCameraLayout, isCameraSourceId, isCameraTarget, type CameraLayout, type CameraSettings, type CameraTarget } from './camera'
import { parseAudioRequest, type AudioBinState, type AudioRequest } from './audioBin'
import type { Macro } from './macros'
import type { RecordStatus } from './record'
import type { StreamStatus } from './stream'
import { NO_ZOOM, ZOOM_STEPS, type ZoomStep } from './liveReducer'
import { timerText } from './overlays'
import type { MessageDef, OverlayState, PropDef, StageFeed, TimerDef, ZoomState } from './types'

// ---------- Settings ----------

export interface NetworkSettings {
  remoteEnabled: boolean // phones and tablets on the same network can control the show (needs the PIN)
  outputEnabled: boolean // OBS / vMix browser sources can read the live output (needs the output key in the address)
  allowStream: boolean // a phone may start and stop the live stream
  allowOverlay: boolean // a phone may put a short announcement over the audience or stage screen (chat to the operator is always on)
  port: number
  pin: string // 4–8 digits
  users?: import('./remoteUsers').RemoteUser[] // people with their own access code and permissions (older settings have none)
  controlApi?: boolean // Round 52 (Pro): the Control API for Stream Deck / Companion is on (older settings: off)
}
export const DEFAULT_NETWORK: NetworkSettings = { remoteEnabled: false, outputEnabled: false, allowStream: false, allowOverlay: false, port: 8686, pin: '' }

export function isNetworkSettings(x: unknown): x is NetworkSettings {
  if (typeof x !== 'object' || x === null) return false
  const n = x as Record<string, unknown>
  return typeof n.remoteEnabled === 'boolean' && typeof n.outputEnabled === 'boolean' && typeof n.allowStream === 'boolean' &&
    (n.allowOverlay === undefined || typeof n.allowOverlay === 'boolean') && // older saved settings do not have it yet: they stay valid and mean "off"
    typeof n.port === 'number' && Number.isInteger(n.port) && n.port >= 1024 && n.port <= 65535 &&
    typeof n.pin === 'string' && (n.pin === '' || /^\d{4,8}$/.test(n.pin)) && (n.users === undefined || areRemoteUsers(n.users, n.pin)) &&
    (n.controlApi === undefined || typeof n.controlApi === 'boolean')
}
/** The output key goes in browser-source addresses. 32 hex characters (128 bits), or empty until first created. */
export const isOutputKey = (v: unknown): v is string => typeof v === 'string' && (v === '' || /^[0-9a-f]{32}$/.test(v))

export interface NetworkInfo {
  running: boolean
  error: string | null
  port: number
  addresses: string[] // this computer's addresses on the local network
  remoteUrls: string[]
  outputUrls: string[]
  lyricsUrls: string[]
  stageUrls: string[]
  clients: number // OBS / vMix / stream renderers currently connected
  sessions: number // phones signed in
  stageClients?: number // stage display tablets connected right now (round 41)
}

// ---------- The slide list a phone can pick from ----------
/** How a slide looks, so a phone can draw its thumbnail (round 41). See shared/slideLook. */
export type OutlineLook = import('./slideLook').SlideLook
export interface OutlineSlide { id: string; label: string; group: string; text: string; look?: OutlineLook }
export interface RemoteOutline { rev: number; slides: OutlineSlide[] }
export const MAX_OUTLINE = 400

/**
 * What the operator window may publish. Long lists and long text are cut, never rejected, so a huge service still works.
 * `lookOk` checks each slide's look; a look that does not pass is left out (the phone then shows the words only).
 */
export function parseOutline(x: unknown, lookOk?: (l: unknown) => boolean): OutlineSlide[] | null {
  if (!Array.isArray(x)) return null
  const out: OutlineSlide[] = []
  for (const s of x.slice(0, MAX_OUTLINE)) {
    if (typeof s !== 'object' || s === null) return null
    const o = s as Record<string, unknown>
    if (typeof o.id !== 'string' || o.id.length === 0 || o.id.length > 140) return null
    const str = (v: unknown, n: number): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '')
    out.push({ id: o.id, label: str(o.label, 60), group: str(o.group, 80), text: str(o.text, 120), ...(lookOk && o.look !== undefined && lookOk(o.look) ? { look: o.look as OutlineLook } : {}) })
  }
  return out
}

// ---------- Commands a phone may send ----------

export type RemoteCommand =
  | { type: 'next' | 'previous' }
  | { type: 'black' | 'freeze'; state: 'on' | 'off' | 'toggle' }
  | { type: 'clear'; what: 'text' | 'background' | 'all' }
  | { type: 'macro'; id: string }
  | { type: 'timer'; op: 'start' | 'pause' | 'reset'; id: string }
  | { type: 'message'; op: 'show' | 'hide'; id: string }
  | { type: 'prop'; op: 'show' | 'hide' | 'toggle'; id: string }
  | { type: 'hideOverlays' }
  | { type: 'audio'; request: AudioRequest }
  | { type: 'stream' | 'record'; op: 'start' | 'stop' }
  | { type: 'goto'; slideId: string } // put one slide of the current list live
  | { type: 'camera'; target: CameraTarget; layout: CameraLayout }
  | { type: 'cameraSource'; id: string }
  | { type: 'sermon'; op: 'next' | 'previous' } // turn the sermon notes page
  | { type: 'ptz'; cmd: PtzCommand }
  | { type: 'vmix'; action: VmixAction } // round 58: run a vMix function (cut, overlay, fade to black…)
  | ({ type: 'obs' } & ObsCommand) // round 59: switch an OBS scene, CueDeck's source on/off, OBS's stream…
  | { type: 'zoom'; step: ZoomStep }
  | { type: 'stageLayout'; id: string } // switch what the stage display shows
  | { type: 'item'; op: 'next' | 'previous' } // the next or previous service item (song, reading…)
  | { type: 'scripture'; version: string; reference: string } // put a Bible passage on the audience screen

const idOk = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 64
const oneOf = <T extends string>(v: unknown, list: readonly T[]): v is T => typeof v === 'string' && (list as readonly string[]).includes(v)

/** Anything not on this list is refused, so a phone can run the service but never change or delete anything. */
export function parseRemoteCommand(x: unknown): RemoteCommand | null {
  if (typeof x !== 'object' || x === null) return null
  const c = x as Record<string, unknown>
  switch (c.type) {
    case 'next': case 'previous': case 'hideOverlays': return { type: c.type }
    case 'black': case 'freeze': return oneOf(c.state, ['on', 'off', 'toggle'] as const) ? { type: c.type, state: c.state } : null
    case 'clear': return oneOf(c.what, ['text', 'background', 'all'] as const) ? { type: 'clear', what: c.what } : null
    case 'macro': return idOk(c.id) ? { type: 'macro', id: c.id } : null
    case 'stageLayout': return typeof c.id === 'string' && c.id.length > 0 && c.id.length <= 80 ? { type: 'stageLayout', id: c.id } : null
    case 'timer': return oneOf(c.op, ['start', 'pause', 'reset'] as const) && idOk(c.id) ? { type: 'timer', op: c.op, id: c.id } : null
    case 'message': return oneOf(c.op, ['show', 'hide'] as const) && idOk(c.id) ? { type: 'message', op: c.op, id: c.id } : null
    case 'prop': return oneOf(c.op, ['show', 'hide', 'toggle'] as const) && idOk(c.id) ? { type: 'prop', op: c.op, id: c.id } : null
    case 'audio': { const r = parseAudioRequest(c.request); return r ? { type: 'audio', request: r } : null }
    case 'camera': return isCameraTarget(c.target) && isCameraLayout(c.layout) ? { type: 'camera', target: c.target, layout: c.layout } : null
    case 'cameraSource': return isCameraSourceId(c.id) ? { type: 'cameraSource', id: c.id } : null
    case 'sermon': return c.op === 'next' || c.op === 'previous' ? { type: 'sermon', op: c.op } : null
    case 'ptz': { const p = parsePtzCommand(c.cmd); return p ? { type: 'ptz', cmd: p } : null }
    case 'vmix': return isVmixAction(c.action) ? { type: 'vmix', action: c.action } : null
    case 'obs': { const o = parseObsCommand(c); return o ? { type: 'obs', ...o } : null }
    // `step` is the current name; `op` is what older phone pages sent. Both mean the same, and both come out as `step`.
    case 'zoom': { const z = c.step ?? c.op; return oneOf(z, ZOOM_STEPS) ? { type: 'zoom', step: z } : null }
    case 'item': return c.op === 'next' || c.op === 'previous' ? { type: 'item', op: c.op } : null
    case 'scripture': return typeof c.version === 'string' && /^[\w .()-]{1,20}$/.test(c.version) && typeof c.reference === 'string' && c.reference.trim().length > 0 && c.reference.length <= 100 ? { type: 'scripture', version: c.version, reference: c.reference.trim() } : null
    case 'goto': return typeof c.slideId === 'string' && c.slideId.length > 0 && c.slideId.length <= 140 ? { type: 'goto', slideId: c.slideId } : null
    case 'stream': case 'record': return oneOf(c.op, ['start', 'stop'] as const) ? { type: c.type, op: c.op } : null
    default: return null
  }
}

// ---------- What a phone sees ----------

export interface RemoteState {
  outlineRev: number // changes when the slide list changes, so a phone fetches it only when needed
  live: { liveSlideId: string | null; hasLive: boolean; title: string; section: string; current: string; next: string; nextItem: string; position: string; black: boolean; frozen: boolean; textCleared: boolean; zoom: number; notes: string; nextSection: string }
  macros: { id: string; name: string; color: string }[]
  timers: { id: string; name: string; running: boolean; text: string }[] // text: what the timer shows now ("4:32")
  messages: { id: string; name: string; showing: boolean }[]
  props: { id: string; name: string; showing: boolean }[]
  audio: { status: AudioBinState['status']; track: string; playlist: string; volume: number; positionMs: number; durationMs: number; loop: AudioBinState['loop']; shuffle: boolean; error: string | null }
  zoom: ZoomState
  quick: { allowed: boolean }
  stream: { state: StreamStatus['state']; message: string | null; allowed: boolean }
  record: { state: RecordStatus['state']; message: string | null; allowed: boolean }
  sermon: { on: boolean; page: string; text: string }
  stage?: { active: string; layouts: { id: string; name: string }[] } // stage display layouts a phone can switch to
  service?: import('./serviceStart').RemoteService // the open service's start time and clock (round 40)
  screen?: { snap: boolean } // round 41: true when the live screen shows a web page or a camera, which the phone's live frame cannot draw
  access?: import('./remoteUsers').RemoteAccess // who is signed in and what they may do (added per phone by the server)
  camera: { configured: boolean; stream: CameraLayout; screen: CameraLayout; sources: { id: string; name: string }[]; active: string | null; ptz: boolean; presets: { name: string; slot: number }[] }
  vmix?: VmixState // round 58: vMix's program, preview, overlay, stream and recording, when CueDeck is linked to vMix
  obs?: ObsState // round 59: OBS's scenes, Studio Mode, CueDeck's source, stream and recording, when CueDeck is linked to OBS
}

export interface RemoteStateInput {
  feed: StageFeed
  macros: readonly Macro[]
  timers: readonly TimerDef[]
  messages: readonly MessageDef[]
  props: readonly PropDef[]
  overlay: OverlayState
  audio: AudioBinState
  stream: StreamStatus
  record: RecordStatus
  camera: CameraSettings
  allowStream: boolean
  allowOverlay: boolean
  zoom?: ZoomState // the live slide's zoom; absent means whole slide
  liveSlideId: string | null
  outlineRev: number
  now?: number // for timer text; missing = Date.now()
}

const clip = (s: string, n: number): string => (s.length > n ? `${s.slice(0, n - 1)}…` : s)

export function buildRemoteState(i: RemoteStateInput): RemoteState {
  const track = i.audio.index >= 0 ? i.audio.queue[i.audio.index]?.title ?? '' : ''
  return {
    outlineRev: i.outlineRev,
    live: {
      liveSlideId: i.liveSlideId, hasLive: i.feed.hasLive, title: clip(i.feed.title, 120), section: clip(i.feed.section, 80), current: clip(i.feed.current, 600), next: clip(i.feed.next, 600),
      nextItem: clip(i.feed.nextItem, 120), position: i.feed.position, black: i.feed.black, frozen: i.feed.frozen, textCleared: i.feed.textCleared, zoom: i.zoom?.scale ?? 1,
      notes: clip(i.feed.notes ?? '', 2000), nextSection: clip(i.feed.nextSection ?? '', 80)
    },
    macros: i.macros.map((m) => ({ id: m.id, name: m.name, color: m.color })),
    timers: i.timers.filter((t) => t.kind !== 'clock').map((t) => ({ id: t.id, name: t.name, running: i.overlay.timers[t.id]?.status === 'running', text: timerText(t, i.overlay, i.now ?? Date.now()) })),
    messages: i.messages.map((m) => ({ id: m.id, name: m.name, showing: i.overlay.messages.some((s) => s.def.id === m.id) })),
    props: i.props.map((p) => ({ id: p.id, name: p.name, showing: i.overlay.props.includes(p.id) })),
    audio: {
      status: i.audio.status, track, playlist: i.audio.playlistName, volume: i.audio.volume, positionMs: i.audio.positionMs, durationMs: i.audio.durationMs,
      loop: i.audio.loop, shuffle: i.audio.shuffle, error: i.audio.error
    },
    zoom: i.zoom ?? NO_ZOOM,
    quick: { allowed: i.allowOverlay },
    stream: { state: i.stream.state, message: i.stream.message, allowed: i.allowStream },
    record: { state: i.record.state, message: i.record.message, allowed: i.allowStream },
    sermon: { on: !!i.feed.sermon, page: i.feed.sermonPage ?? '', text: i.feed.sermon ?? '' },
    camera: {
      configured: i.camera.deviceId !== '' || (i.camera.sources ?? []).length > 0, stream: i.camera.stream.layout, screen: i.camera.screen.layout,
      sources: (i.camera.sources ?? []).map((s) => ({ id: s.id, name: s.name })), active: activeSource(i.camera)?.id ?? null,
      ptz: !!i.camera.ptz && i.camera.ptz.mode !== 'off', presets: (i.camera.ptz?.presets ?? []).map((p) => ({ name: p.name, slot: p.slot }))
    }
  }
}
