import { areRemoteUsers } from './remoteUsers'
import { areDeskDevices } from './desk'
import { parsePtzCommand, type PtzCommand } from './ptz'
import { isVmixAction, type VmixAction, type VmixState } from './vmix'
import { parseObsCommand, type ObsCommand, type ObsState } from './obs'
import { cameraPresetFor, type CameraPreset } from './presets'
import { activeSource, isCameraLayout, isCameraSourceId, isCameraTarget, secondCameraOf, type CameraLayout, type CameraSettings, type CameraTarget } from './camera'
import { parseAudioRequest, type AudioBinState, type AudioRequest } from './audioBin'
import type { Macro } from './macros'
import type { RecordStatus } from './record'
import type { StreamStatus } from './stream'
import type { MixSource } from './streamMix'
import { isDeviceName, isMixChange } from './deskSound'
import { NO_ZOOM, ZOOM_STEPS, type ZoomStep } from './liveReducer'
import { activeMessages, timerText } from './overlays'
import { DEFAULT_QUICK_SECONDS, QUICK_DURATIONS } from './chat'
import { isStreamTransition, type StreamTransition } from './streamTransition'
import type { MediaCommand, MediaState, MessageDef, OverlayState, PropDef, StageFeed, TimerDef, ZoomState } from './types'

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
  quickSeconds?: number // Round 76: how long a phone's To audience / To stage announcement stays (older settings: 20)
  /** Round 138: the program over SRT for OBS and vMix (LeurCast listens; they call). Needs outputEnabled. Older settings: off. */
  srtOn?: boolean
  srtPort?: number // UDP, 1024-65535 (older settings: 9710)
  srtLatencyMs?: number // 20-8000 (older settings: 200)
  /** Round 154: the technician desk (another computer's web browser; shared/desk.ts). Needs remoteEnabled. Older settings: off. */
  deskEnabled?: boolean
  /** Round 154: a computer signing in for the first time waits for the operator to allow it (missing = yes). */
  deskApproval?: boolean
  /** Round 198: the desk (and since round 201 the phone remote) may show the cameras' live pictures (missing = yes). */
  deskPictures?: boolean
  /** Round 154: computers the operator allowed. */
  deskDevices?: import('./desk').DeskDevice[]
}
export const DEFAULT_SRT_PORT = 9710
export const DEFAULT_SRT_LATENCY_MS = 200
/** Round 138: what the SRT output shows the operator. */
export type SrtStatus = { state: 'off' } | { state: 'waiting' } | { state: 'connected'; since: number } | { state: 'error'; message: string }
export const DEFAULT_NETWORK: NetworkSettings = { remoteEnabled: false, outputEnabled: false, allowStream: false, allowOverlay: false, port: 8686, pin: '' }

export function isNetworkSettings(x: unknown): x is NetworkSettings {
  if (typeof x !== 'object' || x === null) return false
  const n = x as Record<string, unknown>
  return typeof n.remoteEnabled === 'boolean' && typeof n.outputEnabled === 'boolean' && typeof n.allowStream === 'boolean' &&
    (n.allowOverlay === undefined || typeof n.allowOverlay === 'boolean') && // older saved settings do not have it yet: they stay valid and mean "off"
    typeof n.port === 'number' && Number.isInteger(n.port) && n.port >= 1024 && n.port <= 65535 &&
    typeof n.pin === 'string' && (n.pin === '' || /^\d{4,8}$/.test(n.pin)) && (n.users === undefined || areRemoteUsers(n.users, n.pin)) &&
    (n.controlApi === undefined || typeof n.controlApi === 'boolean') &&
    (n.quickSeconds === undefined || (QUICK_DURATIONS as readonly number[]).includes(n.quickSeconds as number)) &&
    (n.srtOn === undefined || typeof n.srtOn === 'boolean') &&
    (n.srtPort === undefined || (typeof n.srtPort === 'number' && Number.isInteger(n.srtPort) && n.srtPort >= 1024 && n.srtPort <= 65535)) &&
    (n.deskEnabled === undefined || typeof n.deskEnabled === 'boolean') && (n.deskApproval === undefined || typeof n.deskApproval === 'boolean') && (n.deskPictures === undefined || typeof n.deskPictures === 'boolean') &&
    (n.deskDevices === undefined || areDeskDevices(n.deskDevices)) &&
    (n.srtLatencyMs === undefined || (typeof n.srtLatencyMs === 'number' && Number.isInteger(n.srtLatencyMs) && n.srtLatencyMs >= 20 && n.srtLatencyMs <= 8000))
}
/** Round 76: how long a phone announcement stays (the operator chooses it; a phone cannot ask for longer). */
export const phoneQuickSeconds = (n: Pick<NetworkSettings, 'quickSeconds'> | null | undefined): number =>
  n && (QUICK_DURATIONS as readonly number[]).includes(n.quickSeconds as number) ? (n.quickSeconds as number) : DEFAULT_QUICK_SECONDS
/** Round 77: a phone may pick a shorter time than the operator's (never longer); anything else gets the operator's time. */
export const phoneAskedSeconds = (asked: unknown, n: Pick<NetworkSettings, 'quickSeconds'> | null | undefined): number => {
  const max = phoneQuickSeconds(n)
  return typeof asked === 'number' && (QUICK_DURATIONS as readonly number[]).includes(asked) && asked <= max ? asked : max
}
/** The output key goes in browser-source addresses. 32 hex characters (128 bits), or empty until first created. */
export const isOutputKey = (v: unknown): v is string => typeof v === 'string' && (v === '' || /^[0-9a-f]{32}$/.test(v))

export interface NetworkInfo {
  running: boolean
  error: string | null
  port: number
  addresses: string[] // this computer's addresses on the local network, the one phones can most likely reach first (round 85)
  /** Round 85: each address with its adapter's name; virtual-machine and VPN adapters are marked (phones cannot use them). */
  adapters?: { address: string; adapter: string; virtual: boolean }[]
  /** Round 85: set when the chosen port was taken and the server runs on the next free one. */
  portNote?: string
  remoteUrls: string[]
  outputUrls: string[]
  lyricsUrls: string[]
  /** Round 138: the audience screen without the stream's camera layout. */
  audienceUrls?: string[]
  /** Round 138: the SRT addresses OBS or vMix call (this computer first), and how the SRT output is doing. */
  srtUrls?: string[]
  srt?: SrtStatus
  stageUrls: string[]
  /** Round 137: the program feed (LeurCast's own encoded stream as MPEG-TS over HTTP) for OBS's Media Source or a vMix stream input. */
  feedUrls?: string[]
  /** Round 137: programs reading the program feed right now. */
  feedReaders?: number
  clients: number // OBS / vMix / stream renderers currently connected
  sessions: number // phones signed in
  stageClients?: number // stage display tablets connected right now (round 41)
  /** Round 154: the technician desk's addresses (when it is on), and the paired computers signed in now. */
  deskUrls?: string[]
  deskClients?: number
}

// ---------- The slide list a phone can pick from ----------
/** How a slide looks, so a phone can draw its thumbnail (round 41). See shared/slideLook. */
export type OutlineLook = import('./slideLook').SlideLook
export interface OutlineSlide {
  id: string; label: string; group: string; text: string; look?: OutlineLook
  /** Round 159: a countdown item (its card shows the running countdown while it is live). */
  countdown?: true
  /** Round 174: why this slide cannot go to the stream alone (a web page), so a phone says so instead of sending it. */
  noStream?: string
  /** Round 225: its words run off the audience screen (the operator's mark "Text too long"). */
  tooLong?: true
}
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
    out.push({ id: o.id, label: str(o.label, 60), group: str(o.group, 80), text: str(o.text, 120), ...(lookOk && o.look !== undefined && lookOk(o.look) ? { look: o.look as OutlineLook } : {}), ...(o.countdown === true ? { countdown: true as const } : {}), ...(str(o.noStream, 200) ? { noStream: str(o.noStream, 200) } : {}), ...(o.tooLong === true ? { tooLong: true as const } : {}) })
  }
  return out
}

// ---------- Commands a phone may send ----------

export type RemoteCommand =
  // Round 158: move (the technician desk): go on to the next or previous slide in LeurCast even when a slide-show web page is live
  // (without it, Next and Previous turn that page's own slides, as they do from a clicker).
  | { type: 'next' | 'previous'; move?: true }
  | { type: 'back' } // round 158: Back to the service after a detour, as the operator's "Back to …" button
  | { type: 'black' | 'freeze'; state: 'on' | 'off' | 'toggle' }
  | { type: 'clear'; what: 'text' | 'background' | 'all' }
  | { type: 'macro'; id: string }
  | { type: 'timer'; op: 'start' | 'pause' | 'reset'; id: string }
  | { type: 'message'; op: 'show' | 'hide'; id: string }
  | { type: 'prop'; op: 'show' | 'hide' | 'toggle'; id: string }
  | { type: 'hideOverlays' }
  | { type: 'audio'; request: AudioRequest }
  | { type: 'stream' | 'record'; op: 'start' | 'stop' }
  /** Round 159: the stream's sound mixer (a level in dB and/or mute) and its sound device, from the technician desk. */
  | { type: 'streamMix'; source: MixSource; db?: number; muted?: boolean }
  | { type: 'streamMic'; device: string }
  | { type: 'goto'; slideId: string } // put one slide of the current list live
  | { type: 'camera'; target: CameraTarget; layout: CameraLayout }
  | { type: 'cameraSource'; id: string }
  /** Round 151: a saved camera layout (setting cameraPresets) on the stream (default), the projector or both. */
  | { type: 'cameraPreset'; id: string; target: CameraTarget }
  | { type: 'sermon'; op: 'next' | 'previous' } // turn the sermon notes page
  | { type: 'ptz'; cmd: PtzCommand }
  | { type: 'vmix'; action: VmixAction } // round 58: run a vMix function (cut, overlay, fade to black…)
  | ({ type: 'obs' } & ObsCommand) // round 59: switch an OBS scene, LeurCast's source on/off, OBS's stream…
  | { type: 'zoom'; step: ZoomStep }
  | { type: 'stageLayout'; id: string } // switch what the stage display shows
  | { type: 'item'; op: 'next' | 'previous' } // the next or previous service item (song, reading…)
  | { type: 'scripture'; version: string; reference: string } // put a Bible passage on the audience screen
  | { type: 'quickClear' } // round 74: take down what Announce on screen put up (announcements, a full-screen text or photo)
  | { type: 'video'; op: VideoOp; value?: number } // round 71: the video playing on the audience screen (round 72: value 0..1 for op 'volume')
  | { type: 'streamContent'; op: StreamContentOp } // round 144: the stream's own content (Follow audience, black, its own video)
  | { type: 'streamSend'; slideId: string } // round 144: one slide of the current list on the stream only
  | { type: 'streamScene'; id: string } // round 145: play a saved pre-service scene on the stream
  | { type: 'streamLayout'; id: string | null } // round 147: put a saved stream layout on the stream (null: the layout off)
  /** Round 154: the stream's transition (camera, layout and scene changes): a saved one by id, or an effect and length. */
  | { type: 'streamTransition'; preset?: string; transition?: StreamTransition }

/** Round 144: what a phone, the Control API or Companion can do to the stream's own content. */
export const STREAM_CONTENT_OPS = ['follow', 'black', 'play', 'pause', 'playPause', 'restart', 'loop', 'countdown', 'stopScene'] as const
export type StreamContentOp = (typeof STREAM_CONTENT_OPS)[number]

const idOk = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 64
const oneOf = <T extends string>(v: unknown, list: readonly T[]): v is T => typeof v === 'string' && (list as readonly string[]).includes(v)

/** Anything not on this list is refused, so a phone can run the service but never change or delete anything. */
export function parseRemoteCommand(x: unknown): RemoteCommand | null {
  if (typeof x !== 'object' || x === null) return null
  const c = x as Record<string, unknown>
  switch (c.type) {
    case 'next': case 'previous': return c.move === true ? { type: c.type, move: true } : { type: c.type }
    case 'hideOverlays': case 'back': return { type: c.type }
    case 'black': case 'freeze': return oneOf(c.state, ['on', 'off', 'toggle'] as const) ? { type: c.type, state: c.state } : null
    case 'clear': return oneOf(c.what, ['text', 'background', 'all'] as const) ? { type: 'clear', what: c.what } : null
    case 'macro': return idOk(c.id) ? { type: 'macro', id: c.id } : null
    case 'stageLayout': return typeof c.id === 'string' && c.id.length > 0 && c.id.length <= 80 ? { type: 'stageLayout', id: c.id } : null
    case 'timer': return oneOf(c.op, ['start', 'pause', 'reset'] as const) && idOk(c.id) ? { type: 'timer', op: c.op, id: c.id } : null
    case 'quickClear': return { type: 'quickClear' }
    case 'message': return oneOf(c.op, ['show', 'hide'] as const) && idOk(c.id) ? { type: 'message', op: c.op, id: c.id } : null
    case 'prop': return oneOf(c.op, ['show', 'hide', 'toggle'] as const) && idOk(c.id) ? { type: 'prop', op: c.op, id: c.id } : null
    case 'audio': { const r = parseAudioRequest(c.request); return r ? { type: 'audio', request: r } : null }
    case 'camera': return isCameraTarget(c.target) && isCameraLayout(c.layout) ? { type: 'camera', target: c.target, layout: c.layout } : null
    case 'cameraSource': return isCameraSourceId(c.id) ? { type: 'cameraSource', id: c.id } : null
    case 'cameraPreset': return typeof c.id === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(c.id) && (c.target === undefined || isCameraTarget(c.target)) ? { type: 'cameraPreset', id: c.id, target: c.target ?? 'stream' } : null
    case 'sermon': return c.op === 'next' || c.op === 'previous' ? { type: 'sermon', op: c.op } : null
    case 'ptz': { const p = parsePtzCommand(c.cmd); return p ? { type: 'ptz', cmd: p } : null }
    case 'vmix': return isVmixAction(c.action) ? { type: 'vmix', action: c.action } : null
    case 'obs': { const o = parseObsCommand(c); return o ? { type: 'obs', ...o } : null }
    // `step` is the current name; `op` is what older phone pages sent. Both mean the same, and both come out as `step`.
    case 'zoom': { const z = c.step ?? c.op; return oneOf(z, ZOOM_STEPS) ? { type: 'zoom', step: z } : null }
    case 'item': return c.op === 'next' || c.op === 'previous' ? { type: 'item', op: c.op } : null
    case 'video':
      if (c.op === 'volume') return typeof c.value === 'number' && Number.isFinite(c.value) && c.value >= 0 && c.value <= 1 ? { type: 'video', op: 'volume', value: c.value } : null
      // Round 73: jump to a position (milliseconds, at most 24 hours).
      if (c.op === 'seek') return typeof c.value === 'number' && Number.isFinite(c.value) && c.value >= 0 && c.value <= 86_400_000 ? { type: 'video', op: 'seek', value: Math.round(c.value) } : null
      return oneOf(c.op, VIDEO_OPS) ? { type: 'video', op: c.op } : null
    case 'scripture': return typeof c.version === 'string' && /^[\w .()-]{1,20}$/.test(c.version) && typeof c.reference === 'string' && c.reference.trim().length > 0 && c.reference.length <= 100 ? { type: 'scripture', version: c.version, reference: c.reference.trim() } : null
    case 'goto': return typeof c.slideId === 'string' && c.slideId.length > 0 && c.slideId.length <= 140 ? { type: 'goto', slideId: c.slideId } : null
    case 'streamContent': return oneOf(c.op, STREAM_CONTENT_OPS) ? { type: 'streamContent', op: c.op } : null
    case 'streamScene': return typeof c.id === 'string' && /^[a-z0-9-]{1,40}$/i.test(c.id) ? { type: 'streamScene', id: c.id } : null
    case 'streamLayout': return c.id === null || (typeof c.id === 'string' && /^[a-z0-9-]{1,40}$/i.test(c.id)) ? { type: 'streamLayout', id: c.id as string | null } : null
    case 'streamTransition':
      if (typeof c.preset === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(c.preset) && c.transition === undefined) return { type: 'streamTransition', preset: c.preset }
      return c.preset === undefined && isStreamTransition(c.transition) ? { type: 'streamTransition', transition: { type: c.transition.type, ms: c.transition.ms } } : null
    case 'streamSend': return typeof c.slideId === 'string' && c.slideId.length > 0 && c.slideId.length <= 140 ? { type: 'streamSend', slideId: c.slideId } : null
    case 'stream': case 'record': return oneOf(c.op, ['start', 'stop'] as const) ? { type: c.type, op: c.op } : null
    case 'streamMix': return isMixChange(c.source, c.db, c.muted)
      ? { type: 'streamMix', source: c.source as MixSource, ...(c.db !== undefined ? { db: c.db as number } : {}), ...(c.muted !== undefined ? { muted: c.muted as boolean } : {}) } : null
    case 'streamMic': return isDeviceName(c.device) ? { type: 'streamMic', device: c.device } : null
    default: return null
  }
}

// ---------- What a phone sees ----------

export interface RemoteState {
  outlineRev: number // changes when the slide list changes, so a phone fetches it only when needed
  chatRev?: string // round 155: changes when a chat message comes or the chat is cleared, so phones and desks fetch the chat only then
  live: { liveSlideId: string | null; hasLive: boolean; title: string; section: string; current: string; next: string; nextItem: string; position: string; black: boolean; frozen: boolean; textCleared: boolean; zoom: number; notes: string; nextSection: string }
  macros: { id: string; name: string; color: string }[]
  timers: { id: string; name: string; running: boolean; text: string }[] // text: what the timer shows now ("4:32")
  messages: { id: string; name: string; showing: boolean }[]
  props: { id: string; name: string; showing: boolean }[]
  audio: { status: AudioBinState['status']; track: string; playlist: string; volume: number; positionMs: number; durationMs: number; loop: AudioBinState['loop']; shuffle: boolean; error: string | null }
  zoom: ZoomState
  quick: { allowed: boolean; seconds?: number; ready?: string[] } // ready: round 209, the operator's ready-made messages (only for those who may announce)
  stream: { state: StreamStatus['state']; message: string | null; allowed: boolean }
  record: { state: RecordStatus['state']; message: string | null; allowed: boolean }
  sermon: { on: boolean; page: string; text: string }
  stage?: { active: string; layouts: { id: string; name: string }[] } // stage display layouts a phone can switch to
  service?: import('./serviceStart').RemoteService // the open service's start time and clock (round 40)
  screen?: { snap: boolean } // round 41: true when the live screen shows a web page or a camera, which the phone's live frame cannot draw
  access?: import('./remoteUsers').RemoteAccess // who is signed in and what they may do (added per phone by the server)
  camera: { configured: boolean; stream: CameraLayout; screen: CameraLayout; sources: { id: string; name: string }[]; active: string | null; ptz: boolean; presets: { name: string; slot: number }[]
    /** Round 151: saved camera layouts, and the one on the stream now (null: none of them). */
    saved: { id: string; name: string }[]; savedStream: string | null
    /** Round 201: the phone may show the cameras' live pictures, and the second camera of the stream's Equal layout. */
    pictures?: boolean; streamSecond?: string | null }
  vmix?: VmixState // round 58: vMix's program, preview, overlay, stream and recording, when LeurCast is linked to vMix
  obs?: ObsState // round 59: OBS's scenes, Studio Mode, LeurCast's source, stream and recording, when LeurCast is linked to OBS
  quickShown?: QuickOnScreen // round 74
  video?: RemoteVideo | null // round 71: the video on the audience screen, for the phone's play/pause/stop
  web?: import('./webControl').RemoteWeb | null // round 86: the web page live on the audience screen, for the phone's web controls
  streamContent?: RemoteStreamContent // round 144: what the stream shows (following the audience screen, or its own content)
  desk?: import('./desk').DeskExtras // round 154: only for a technician desk
  /** Round 158: the operator's "Back to …" (a detour from the service is on screen): what it goes back to. Missing when there is none. */
  back?: string
}

/** Round 158: what the operator window publishes about navigation, besides the slide list. */
export interface RemoteNavInfo {
  cueId: string | null // a countdown or video item sent live (it does not change the live slide); null when there is none
  back: string | null // the operator's "Back to …" title while a detour is on screen
}

export function isRemoteNavInfo(x: unknown): x is RemoteNavInfo {
  if (typeof x !== 'object' || x === null) return false
  const v = x as Record<string, unknown>
  const s = (y: unknown, n: number) => y === null || (typeof y === 'string' && y.length <= n)
  return Object.keys(v).every((k) => k === 'cueId' || k === 'back') && s(v.cueId, 200) && s(v.back, 120)
}

/** Round 144: the stream's own content as a phone and Companion see it. */
export interface RemoteStreamContent {
  mode: 'follow' | 'own'
  black: boolean
  label: string // what it shows, in a few words ('' while following)
  video: { title: string; playing: boolean; loop: boolean; positionMs: number; durationMs: number } | null
  /** Round 145: the stream shows the countdown screen of its own. */
  countdown?: boolean
  /** Round 145: the pre-service scene playing on the stream, and where it is. */
  scene?: { id: string; name: string; step: number; steps: number; label: string } | null
  /** Round 145: the saved scenes, to start one. */
  scenes?: { id: string; name: string }[]
  /** Round 147: the saved stream layouts, to switch between them, and the one on the stream now (null: none). */
  layouts?: { id: string; name: string }[]
  layout?: string | null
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
  cameraPictures?: boolean // round 201: missing = yes
  /** Round 151: saved camera layouts. */
  cameraPresets?: CameraPreset[]
  allowStream: boolean
  allowOverlay: boolean
  quickSeconds?: number // Round 76: how long a phone announcement stays
  readyMessages?: readonly string[] // round 209
  zoom?: ZoomState // the live slide's zoom; absent means whole slide
  liveSlideId: string | null
  outlineRev: number
  now?: number // for timer text; missing = Date.now()
}

const clip = (s: string, n: number): string => (s.length > n ? `${s.slice(0, n - 1)}…` : s)

/** Round 74: what came from a phone's Announce on screen and is still showing. */
export interface QuickOnScreen { slide: boolean; announcements: number }
/** Phone announcements are `quick-…` messages (the operator's own quick lower third, `quick-lower`, is not one); quick slides are `quick-…` slides. */
export const isPhoneAnnouncement = (key: string): boolean => key.startsWith('quick-') && key !== 'quick-lower'
export function quickOnScreen(liveSlideId: string | null | undefined, overlay: OverlayState, now: number): QuickOnScreen {
  return { slide: !!liveSlideId && liveSlideId.startsWith('quick-'), announcements: activeMessages(overlay, now).filter((m) => isPhoneAnnouncement(m.key)).length }
}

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
    messages: i.messages.map((m) => ({ id: m.id, name: m.name, showing: activeMessages(i.overlay, i.now ?? Date.now()).some((s) => s.def.id === m.id) })),
    // Round 74: what this phone's Announce on screen put up, so it can take it down again.
    quickShown: quickOnScreen(i.liveSlideId, i.overlay, i.now ?? Date.now()),
    props: i.props.map((p) => ({ id: p.id, name: p.name, showing: i.overlay.props.includes(p.id) })),
    audio: {
      status: i.audio.status, track, playlist: i.audio.playlistName, volume: i.audio.volume, positionMs: i.audio.positionMs, durationMs: i.audio.durationMs,
      loop: i.audio.loop, shuffle: i.audio.shuffle, error: i.audio.error
    },
    zoom: i.zoom ?? NO_ZOOM,
    quick: { allowed: i.allowOverlay, seconds: i.quickSeconds ?? DEFAULT_QUICK_SECONDS, ready: [...(i.readyMessages ?? [])] },
    stream: { state: i.stream.state, message: i.stream.message, allowed: i.allowStream },
    record: { state: i.record.state, message: i.record.message, allowed: i.allowStream },
    sermon: { on: !!i.feed.sermon, page: i.feed.sermonPage ?? '', text: i.feed.sermon ?? '' },
    camera: {
      configured: i.camera.deviceId !== '' || (i.camera.sources ?? []).length > 0, stream: i.camera.stream.layout, screen: i.camera.screen.layout,
      sources: (i.camera.sources ?? []).map((s) => ({ id: s.id, name: s.name })), active: activeSource(i.camera)?.id ?? null,
      ptz: !!i.camera.ptz && i.camera.ptz.mode !== 'off', presets: (i.camera.ptz?.presets ?? []).map((p) => ({ name: p.name, slot: p.slot })),
      saved: (i.cameraPresets ?? []).map((p) => ({ id: p.id, name: p.name })), savedStream: cameraPresetFor(i.cameraPresets ?? [], i.camera.stream)?.id ?? null,
      pictures: i.cameraPictures !== false, streamSecond: secondCameraOf(i.camera, i.camera.stream)?.id ?? null
    }
  }
}

/**
 * Round 71: the video on the audience screen, as the phone shows it, and what each phone button asks the player to do.
 * Only a video (not background music, which has its own controls) is shown.
 */
export const VIDEO_OPS = ['play', 'pause', 'toggle', 'stop', 'back', 'mute', 'volume', 'seek'] as const
export type VideoOp = (typeof VIDEO_OPS)[number]
export interface RemoteVideo { title: string; playing: boolean; positionMs: number; durationMs: number; ended: boolean; volume: number; muted: boolean }
export function remoteVideo(m: Pick<MediaState, 'asset' | 'playing' | 'positionMs' | 'durationMs' | 'status' | 'volume' | 'muted'>): RemoteVideo | null {
  if (!m.asset || m.asset.kind !== 'video' || m.status === 'idle') return null
  const ended = m.status === 'ended'
  return { title: m.asset.title, playing: m.playing && !ended && m.status !== 'error', positionMs: Math.max(0, Math.round(m.positionMs)), durationMs: Math.max(0, Math.round(m.durationMs)), ended, volume: Math.round((m.volume ?? 1) * 100) / 100, muted: !!m.muted }
}
/** The player commands for one phone button. `back` goes 10 seconds back (to the start when nearer); play after the end starts over. */
/** Round 73: `seek` jumps to `value` milliseconds. */
/** Round 72: `mute` turns the sound off or back on; `volume` sets it (0..1) and turns muting off, as moving a volume slider does. */
/** Round 73: a short line for the operator window saying what a phone (or the Control API) did to the screen video. */
export function videoNote(op: VideoOp, by: string, m: Pick<MediaState, 'muted'>, value?: number): string {
  const who = by.trim() || 'A phone'
  const what = op === 'volume' ? `set the video volume to ${Math.round((value ?? 0) * 100)}%`
    : op === 'mute' ? (m.muted ? 'turned the video sound off' : 'turned the video sound on')
    : op === 'seek' ? `moved the video to ${clock(value ?? 0)}`
    : op === 'back' ? 'went 10 seconds back in the video'
    : op === 'stop' ? 'stopped the video'
    : op === 'pause' ? 'paused the video'
    : op === 'play' ? 'played the video'
    : 'paused or played the video'
  return `${who} ${what}.`
}
const clock = (ms: number): string => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }
export function videoCommands(op: VideoOp, m: Pick<MediaState, 'asset' | 'playing' | 'positionMs' | 'status' | 'muted'> & { durationMs?: number }, value?: number): MediaCommand[] {
  if (!m.asset || m.asset.kind !== 'video' || m.status === 'idle') throw new Error('No video is playing on the screen.')
  const ended = m.status === 'ended'
  const play: MediaCommand[] = ended ? [{ type: 'seek', ms: 0 }, { type: 'play' }] : [{ type: 'play' }]
  switch (op) {
    case 'play': return play
    case 'pause': return [{ type: 'pause' }]
    case 'toggle': return m.playing && !ended ? [{ type: 'pause' }] : play
    case 'stop': return [{ type: 'stop' }]
    case 'back': return [{ type: 'seek', ms: Math.max(0, Math.round(m.positionMs) - 10_000) }]
    case 'mute': return [{ type: 'mute', muted: !m.muted }]
    case 'seek': {
      // Round 73: a tap on the phone's position bar. Kept just inside the end so the video does not finish by itself.
      if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error('The position is missing.')
      const end = m.durationMs && m.durationMs > 0 ? Math.max(0, Math.round(m.durationMs) - 250) : Infinity
      return [{ type: 'seek', ms: Math.max(0, Math.min(end, Math.round(value))) }]
    }
    case 'volume': {
      if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error('The volume is missing.')
      const v = Math.min(1, Math.max(0, value))
      return m.muted && v > 0 ? [{ type: 'volume', value: v }, { type: 'mute', muted: false }] : [{ type: 'volume', value: v }]
    }
  }
}
