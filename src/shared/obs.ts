/**
 * Round 59: OBS control, to match vMix. LeurCast talks to obs-websocket (built into OBS 28 and later: Tools › WebSocket Server
 * Settings, port 4455), protocol version 5: OBS says Hello (with a challenge when it has a password), LeurCast identifies, then sends
 * requests and reads the answers. With it the operator, the phone remote, macros and the Control API can switch scenes, use Studio
 * Mode's preview and transition, turn LeurCast's Browser source on or off in the current scene, add it to a scene, and start OBS's
 * stream and recording. Pure rules only (settings, messages, the sign-in hash, the status), so they can be tested without OBS.
 */

export interface ObsSettings {
  enabled: boolean
  host: string // the computer running OBS: 127.0.0.1 when it is this one
  port: number // obs-websocket's port (4455)
  sourceName: string // the name of LeurCast's Browser source in OBS
}
export const DEFAULT_OBS: ObsSettings = { enabled: false, host: '127.0.0.1', port: 4455, sourceName: 'LeurCast' }

/** A host name or IPv4 address only: never a full address, so nothing else can be slipped into the connection. */
export const isObsHost = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 253 && /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/i.test(v)
export const isObsSourceName = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= 60 && /^[\p{L}\p{N} ._()&#+-]+$/u.test(v)
/** OBS scene names are free text; LeurCast accepts any printable name up to 120 characters. */
export const isObsSceneName = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= 120 && !/[\u0000-\u001f\u007f]/.test(v)

export function isObsSettings(x: unknown): x is ObsSettings {
  if (typeof x !== 'object' || x === null) return false
  const v = x as Record<string, unknown>
  return typeof v.enabled === 'boolean' && isObsHost(v.host) && typeof v.port === 'number' && Number.isInteger(v.port) && v.port >= 1 && v.port <= 65535 && isObsSourceName(v.sourceName)
}

export const obsUrl = (s: Pick<ObsSettings, 'host' | 'port'>): string => {
  if (!isObsHost(s.host)) throw new Error('The OBS computer’s address is not right.')
  return `ws://${s.host}:${s.port}`
}

// ---------------------------------------------------------------- what LeurCast can ask OBS to do

export type ObsAction =
  | 'sourceToggle' | 'sourceOn' | 'sourceOff' | 'programScene' | 'previewScene' | 'transition'
  | 'startStreaming' | 'stopStreaming' | 'startRecording' | 'stopRecording'

export const OBS_ACTIONS: { id: ObsAction; label: string; hint: string; stream?: boolean; scene?: boolean }[] = [
  { id: 'sourceToggle', label: 'LeurCast source on/off', hint: 'Shows or hides LeurCast’s source in the scene on program (lyrics over the camera)' },
  { id: 'sourceOn', label: 'LeurCast source on', hint: 'Shows LeurCast’s source in the scene on program' },
  { id: 'sourceOff', label: 'LeurCast source off', hint: 'Hides LeurCast’s source in the scene on program' },
  { id: 'programScene', label: 'Switch scene', hint: 'Puts a scene on program', scene: true },
  { id: 'previewScene', label: 'Scene to preview', hint: 'Puts a scene in Studio Mode’s preview', scene: true },
  { id: 'transition', label: 'Transition', hint: 'Studio Mode: sends the preview to program with OBS’s transition' },
  { id: 'startStreaming', label: 'Start OBS stream', hint: 'Starts streaming in OBS', stream: true },
  { id: 'stopStreaming', label: 'Stop OBS stream', hint: 'Stops streaming in OBS', stream: true },
  { id: 'startRecording', label: 'Start OBS recording', hint: 'Starts recording in OBS', stream: true },
  { id: 'stopRecording', label: 'Stop OBS recording', hint: 'Stops recording in OBS', stream: true }
]
export const isObsAction = (v: unknown): v is ObsAction => typeof v === 'string' && OBS_ACTIONS.some((a) => a.id === v)
export const obsActionNeedsScene = (a: ObsAction): boolean => OBS_ACTIONS.find((x) => x.id === a)?.scene === true
/** OBS's stream and recording follow the same switch as LeurCast's own stream ("Let the phone remote … start and stop"). */
export const isObsStreamAction = (a: ObsAction): boolean => OBS_ACTIONS.find((x) => x.id === a)?.stream === true

/** One action with its scene (for the scene actions). */
export interface ObsCommand { action: ObsAction; scene?: string }
export function parseObsCommand(x: unknown): ObsCommand | null {
  if (typeof x !== 'object' || x === null) return null
  const c = x as Record<string, unknown>
  if (!isObsAction(c.action)) return null
  if (obsActionNeedsScene(c.action)) return isObsSceneName(c.scene) ? { action: c.action, scene: c.scene } : null
  return { action: c.action }
}

// ---------------------------------------------------------------- the obs-websocket 5 protocol

export const OBS_OP = { hello: 0, identify: 1, identified: 2, reidentify: 3, event: 5, request: 6, requestResponse: 7 } as const
export const OBS_RPC_VERSION = 1

export interface ObsHello { obsWebSocketVersion: string; rpcVersion: number; authentication?: { challenge: string; salt: string } }

/** Reads one message from OBS. Anything that is not an obs-websocket message gives null. */
export function parseObsMessage(raw: unknown): { op: number; d: Record<string, unknown> } | null {
  if (typeof raw !== 'string' || raw.length > 2_000_000) return null
  let m: unknown
  try { m = JSON.parse(raw) } catch { return null }
  if (typeof m !== 'object' || m === null) return null
  const { op, d } = m as { op?: unknown; d?: unknown }
  if (typeof op !== 'number' || !Number.isInteger(op) || typeof d !== 'object' || d === null || Array.isArray(d)) return null
  return { op, d: d as Record<string, unknown> }
}

export function readHello(d: Record<string, unknown>): ObsHello | null {
  if (typeof d.rpcVersion !== 'number') return null
  const a = d.authentication as { challenge?: unknown; salt?: unknown } | undefined
  const auth = a && typeof a.challenge === 'string' && typeof a.salt === 'string' && a.challenge.length <= 200 && a.salt.length <= 200 ? { challenge: a.challenge, salt: a.salt } : undefined
  return { obsWebSocketVersion: typeof d.obsWebSocketVersion === 'string' ? d.obsWebSocketVersion.slice(0, 40) : '', rpcVersion: d.rpcVersion, ...(auth ? { authentication: auth } : {}) }
}

/**
 * obs-websocket's sign-in answer: base64(sha256(base64(sha256(password + salt)) + challenge)). The hash function is passed in so
 * this file needs no Node modules (main uses node:crypto).
 */
export function obsAuth(password: string, salt: string, challenge: string, sha256Base64: (s: string) => string): string {
  return sha256Base64(sha256Base64(password + salt) + challenge)
}

/**
 * Round 60: the OBS event groups LeurCast listens to (obs-websocket 5's EventSubscription bits: Scenes 1<<2, Inputs 1<<3, Outputs 1<<6,
 * SceneItems 1<<7, Ui 1<<10), so the buttons follow OBS at once instead of only when it is next read.
 */
export const OBS_EVENT_SUBS = (1 << 2) | (1 << 3) | (1 << 6) | (1 << 7) | (1 << 10)

/** The events that change what LeurCast shows about OBS; any of them makes LeurCast read OBS again straight away. */
export const OBS_WATCHED_EVENTS = new Set([
  'CurrentProgramSceneChanged', 'CurrentPreviewSceneChanged', 'SceneListChanged', 'SceneCreated', 'SceneRemoved', 'SceneNameChanged',
  'StudioModeStateChanged', 'StreamStateChanged', 'RecordStateChanged', 'SceneItemEnableStateChanged', 'SceneItemCreated', 'SceneItemRemoved',
  'InputCreated', 'InputRemoved', 'InputNameChanged'
])

/** Reads an event message (op 5): its type, or null when it is not one LeurCast follows. */
export function readObsEvent(d: Record<string, unknown>): string | null {
  return typeof d.eventType === 'string' && OBS_WATCHED_EVENTS.has(d.eventType) ? d.eventType : null
}

export const identifyMessage = (auth?: string, eventSubscriptions = OBS_EVENT_SUBS): string =>
  JSON.stringify({ op: OBS_OP.identify, d: { rpcVersion: OBS_RPC_VERSION, ...(auth ? { authentication: auth } : {}), eventSubscriptions } })
export const requestMessage = (requestType: string, requestId: string, requestData?: Record<string, unknown>): string =>
  JSON.stringify({ op: OBS_OP.request, d: { requestType, requestId, ...(requestData ? { requestData } : {}) } })

/** The request(s) for an action. `itemId` is LeurCast's scene item in the program scene (null when it is not in that scene). */
export function obsRequests(c: ObsCommand, ctx: { programScene: string | null; itemId: number | null; itemOn: boolean; studioMode: boolean }): { type: string; data?: Record<string, unknown> }[] {
  const item = (on: boolean) => {
    if (!ctx.programScene || ctx.itemId === null) throw new Error('LeurCast is not in the scene on program. Use “Add LeurCast to this scene” in Phone, OBS and vMix.')
    return [{ type: 'SetSceneItemEnabled', data: { sceneName: ctx.programScene, sceneItemId: ctx.itemId, sceneItemEnabled: on } }]
  }
  switch (c.action) {
    case 'sourceToggle': return item(!ctx.itemOn)
    case 'sourceOn': return item(true)
    case 'sourceOff': return item(false)
    case 'programScene': return [{ type: 'SetCurrentProgramScene', data: { sceneName: c.scene } }]
    case 'previewScene':
      if (!ctx.studioMode) throw new Error('Studio Mode is off in OBS, so there is no preview. Turn it on in OBS, or use Switch scene.')
      return [{ type: 'SetCurrentPreviewScene', data: { sceneName: c.scene } }]
    case 'transition':
      if (!ctx.studioMode) throw new Error('Studio Mode is off in OBS, so there is nothing to transition. Use Switch scene.')
      return [{ type: 'TriggerStudioModeTransition' }]
    case 'startStreaming': return [{ type: 'StartStream' }]
    case 'stopStreaming': return [{ type: 'StopStream' }]
    case 'startRecording': return [{ type: 'StartRecord' }]
    case 'stopRecording': return [{ type: 'StopRecord' }]
  }
}

// ---------------------------------------------------------------- OBS's status

export interface ObsStatus {
  obsVersion: string
  wsVersion: string
  scenes: string[] // in OBS's order (top first)
  program: string | null
  preview: string | null // only in Studio Mode
  studioMode: boolean
  streaming: boolean
  recording: boolean
  item: { id: number; on: boolean } | null // LeurCast's source in the program scene
  sourceExists: boolean // an input with LeurCast's name exists in OBS (in any scene)
}

/** OBS lists scenes bottom first; the operator reads them top first, as OBS shows them. */
export function readSceneList(d: unknown): { scenes: string[]; program: string | null; preview: string | null } {
  const v = (d ?? {}) as { scenes?: unknown; currentProgramSceneName?: unknown; currentPreviewSceneName?: unknown }
  const list = Array.isArray(v.scenes) ? v.scenes : []
  const scenes = list
    .map((s) => (s as { sceneName?: unknown; sceneIndex?: unknown }))
    .filter((s) => isObsSceneName(s.sceneName))
    .sort((a, b) => (Number(b.sceneIndex) || 0) - (Number(a.sceneIndex) || 0))
    .map((s) => s.sceneName as string)
    .slice(0, 200)
  const name = (x: unknown): string | null => (isObsSceneName(x) ? x : null)
  return { scenes, program: name(v.currentProgramSceneName), preview: name(v.currentPreviewSceneName) }
}

/** What the operator's card and the phone show. */
export interface ObsState {
  enabled: boolean
  connected: boolean
  error: string | null
  version: string
  scenes: string[]
  program: string
  preview: string
  studioMode: boolean
  streaming: boolean
  recording: boolean
  inScene: boolean // LeurCast's source is in the scene on program
  sourceOn: boolean // …and showing
  sourceExists: boolean
}
export const OBS_OFF: ObsState = { enabled: false, connected: false, error: null, version: '', scenes: [], program: '', preview: '', studioMode: false, streaming: false, recording: false, inScene: false, sourceOn: false, sourceExists: false }

export function buildObsState(s: ObsSettings, st: ObsStatus | null, error: string | null): ObsState {
  if (!s.enabled) return OBS_OFF
  if (!st) return { ...OBS_OFF, enabled: true, error }
  return {
    enabled: true, connected: true, error: null, version: st.obsVersion, scenes: st.scenes, program: st.program ?? '', preview: st.studioMode ? st.preview ?? '' : '',
    studioMode: st.studioMode, streaming: st.streaming, recording: st.recording, inScene: !!st.item, sourceOn: !!st.item?.on, sourceExists: st.sourceExists
  }
}

/** Plain words for what went wrong talking to OBS. `closeCode` is the WebSocket close code OBS sent, when it closed the connection. */
export function obsError(e: unknown, closeCode?: number): string {
  if (closeCode === 4009) return 'OBS refused the password. Check it in OBS › Tools › WebSocket Server Settings › Show Connect Info.'
  if (closeCode === 4010) return 'This OBS uses a different WebSocket version. Update OBS to version 28 or later.'
  if (closeCode !== undefined && closeCode >= 4000) return `OBS closed the connection (${closeCode}).`
  const m = e instanceof Error ? `${e.name} ${e.message} ${String((e as Error & { cause?: { code?: string } }).cause?.code ?? '')}` : String(e)
  if (/password/i.test(m)) return m.replace(/^Error\s+/, '')
  if (/ECONNREFUSED/i.test(m)) return 'OBS did not answer. Is OBS running, with the WebSocket server on (OBS › Tools › WebSocket Server Settings)?'
  if (/ENOTFOUND|EAI_AGAIN/i.test(m)) return 'That computer name was not found on the network. Try its IP address.'
  if (/abort|timeout|ETIMEDOUT|EHOSTUNREACH|ENETUNREACH/i.test(m)) return 'OBS did not answer in time. Check the address, the port and that both computers are on the same network.'
  return 'Could not reach OBS. Check the address and the port (OBS uses 4455).'
}

/** OBS's reason for a refused request, in plain words where LeurCast knows it. */
export function obsRequestError(type: string, status: { code?: unknown; comment?: unknown } | undefined): string {
  const code = Number(status?.code)
  const comment = typeof status?.comment === 'string' ? status.comment.slice(0, 200) : ''
  if (code === 600) return type.includes('Scene') && !type.includes('Item') ? 'OBS has no scene with that name.' : 'OBS could not find that source or scene.'
  if (code === 500 && /Stream/.test(type)) return type === 'StartStream' ? 'OBS is already streaming.' : 'OBS is not streaming.'
  if (code === 500 && /Record/.test(type)) return type === 'StartRecord' ? 'OBS is already recording.' : 'OBS is not recording.'
  if (code === 506) return 'Studio Mode is off in OBS.'
  return `OBS refused ${type}${comment ? `: ${comment}` : ''} (${Number.isFinite(code) ? code : '?'}).`
}
