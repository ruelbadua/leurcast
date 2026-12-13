/**
 * Round 58: vMix, next to the OBS browser source. LeurCast talks to vMix's own Web API (Settings › Web Controller in vMix, port 8088):
 * it reads vMix's status (an XML document at /api) and sends functions (/api/?Function=Cut). With it the operator, the phone remote,
 * macros and the Control API can add LeurCast to vMix as a Browser input, put it on air or in an overlay, cut and fade, and start
 * vMix's stream and recording. Pure rules only (settings, the requests, reading the XML), so they can be tested without vMix.
 */

export interface VmixSettings {
  enabled: boolean
  host: string // the computer running vMix: 127.0.0.1 when it is this one
  port: number // vMix's Web Controller port (8088)
  username: string // only when the Web Controller has a password (the password itself is kept encrypted, not here)
  inputName: string // the name of LeurCast's Browser input in vMix
  overlay: 1 | 2 | 3 | 4 // the overlay channel LeurCast's words go on
  transitionMs: number // Fade length
}
export const DEFAULT_VMIX: VmixSettings = { enabled: false, host: '127.0.0.1', port: 8088, username: '', inputName: 'LeurCast', overlay: 1, transitionMs: 500 }

/** A host name or IPv4 address only: never a full address, so nothing else can be slipped into the request. */
export const isVmixHost = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 253 && /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/i.test(v)
export const isVmixInputName = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= 60 && /^[\p{L}\p{N} ._()&#+-]+$/u.test(v)

export function isVmixSettings(x: unknown): x is VmixSettings {
  if (typeof x !== 'object' || x === null) return false
  const v = x as Record<string, unknown>
  return typeof v.enabled === 'boolean' && isVmixHost(v.host) && typeof v.port === 'number' && Number.isInteger(v.port) && v.port >= 1 && v.port <= 65535 &&
    typeof v.username === 'string' && v.username.length <= 60 && !/[:\s]/.test(v.username) && isVmixInputName(v.inputName) &&
    [1, 2, 3, 4].includes(v.overlay as number) && typeof v.transitionMs === 'number' && Number.isInteger(v.transitionMs) && v.transitionMs >= 0 && v.transitionMs <= 10000
}

// ---------------------------------------------------------------- what LeurCast can ask vMix to do

export type VmixAction =
  | 'cut' | 'fade' | 'cueDeckToProgram' | 'cueDeckToPreview' | 'overlayOn' | 'overlayOff' | 'overlayToggle' | 'fadeToBlack'
  | 'startStreaming' | 'stopStreaming' | 'startRecording' | 'stopRecording'

export const VMIX_ACTIONS: { id: VmixAction; label: string; hint: string; stream?: boolean; needsInput?: boolean }[] = [
  { id: 'overlayToggle', label: 'LeurCast overlay on/off', hint: 'Puts LeurCast over the program (lyrics over the camera), or takes it off', needsInput: true },
  { id: 'overlayOn', label: 'LeurCast overlay on', hint: 'LeurCast over the program', needsInput: true },
  { id: 'overlayOff', label: 'LeurCast overlay off', hint: 'Takes LeurCast off the program' },
  { id: 'cueDeckToPreview', label: 'LeurCast to preview', hint: 'Puts LeurCast in vMix’s preview, ready to go', needsInput: true },
  { id: 'cueDeckToProgram', label: 'LeurCast to program', hint: 'Cuts straight to LeurCast full screen', needsInput: true },
  { id: 'cut', label: 'Cut', hint: 'Swaps preview and program at once' },
  { id: 'fade', label: 'Fade', hint: 'Fades from program to preview' },
  { id: 'fadeToBlack', label: 'Fade to black', hint: 'vMix’s Fade to Black, on or off' },
  { id: 'startStreaming', label: 'Start vMix stream', hint: 'Starts streaming in vMix', stream: true },
  { id: 'stopStreaming', label: 'Stop vMix stream', hint: 'Stops streaming in vMix', stream: true },
  { id: 'startRecording', label: 'Start vMix recording', hint: 'Starts recording in vMix', stream: true },
  { id: 'stopRecording', label: 'Stop vMix recording', hint: 'Stops recording in vMix', stream: true }
]
export const isVmixAction = (v: unknown): v is VmixAction => typeof v === 'string' && VMIX_ACTIONS.some((a) => a.id === v)
/** Starting or stopping vMix's stream or recording follows the same switch as LeurCast's own stream ("Let the phone remote … start and stop"). */
export const isVmixStreamAction = (a: VmixAction): boolean => VMIX_ACTIONS.find((x) => x.id === a)?.stream === true

export interface VmixCall { fn: string; params: Record<string, string> }

/** The vMix function for an action. `input` is LeurCast's input in vMix (its key); actions that need it fail without it. */
export function vmixCall(action: VmixAction, s: Pick<VmixSettings, 'overlay' | 'transitionMs'>, input: string | null): VmixCall {
  const need = (): string => { if (!input) throw new Error('LeurCast is not an input in vMix yet. Use “Add LeurCast to vMix” in Phone, OBS and vMix.'); return input }
  switch (action) {
    case 'cut': return { fn: 'Cut', params: {} }
    case 'fade': return { fn: 'Fade', params: { Duration: String(s.transitionMs) } }
    case 'cueDeckToProgram': return { fn: 'ActiveInput', params: { Input: need() } }
    case 'cueDeckToPreview': return { fn: 'PreviewInput', params: { Input: need() } }
    case 'overlayOn': return { fn: `OverlayInput${s.overlay}In`, params: { Input: need() } }
    case 'overlayOff': return { fn: `OverlayInput${s.overlay}Out`, params: {} }
    case 'overlayToggle': return { fn: `OverlayInput${s.overlay}`, params: { Input: need() } }
    case 'fadeToBlack': return { fn: 'FadeToBlack', params: {} }
    case 'startStreaming': return { fn: 'StartStreaming', params: {} }
    case 'stopStreaming': return { fn: 'StopStreaming', params: {} }
    case 'startRecording': return { fn: 'StartRecording', params: {} }
    case 'stopRecording': return { fn: 'StopRecording', params: {} }
  }
}

/** vMix's Web API address: the status document, or a function with its values. */
export function vmixUrl(s: Pick<VmixSettings, 'host' | 'port'>, call?: VmixCall): string {
  if (!isVmixHost(s.host)) throw new Error('The vMix computer’s address is not right.')
  const base = `http://${s.host}:${s.port}/api/`
  if (!call) return base
  const q = new URLSearchParams({ Function: call.fn, ...call.params })
  return `${base}?${q.toString()}`
}

/** Adds LeurCast's browser-source page as a vMix Browser input. */
export const addInputCall = (pageUrl: string): VmixCall => ({ fn: 'AddInput', params: { Value: `Browser|${pageUrl}` } })
export const renameInputCall = (input: string, name: string): VmixCall => ({ fn: 'SetInputName', params: { Input: input, Value: name } })

// ---------------------------------------------------------------- reading vMix's status

export interface VmixInput { key: string; number: number; title: string; type: string }
export interface VmixStatus {
  version: string
  edition: string
  inputs: VmixInput[]
  active: number | null // the input on program
  preview: number | null
  overlays: (number | null)[] // overlay channels 1–4: the input number on each, or null
  streaming: boolean
  recording: boolean
  fadeToBlack: boolean
}

const unxml = (s: string): string => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_m, n) => String.fromCodePoint(Number(n) % 0x110000)).replace(/&amp;/g, '&')
const attrs = (s: string): Record<string, string> => {
  const out: Record<string, string> = {}
  for (const m of s.matchAll(/([\w:-]+)="([^"]*)"/g)) out[m[1]] = unxml(m[2])
  return out
}
const tag = (xml: string, name: string): string | null => { const m = xml.match(new RegExp(`<${name}>([^<]*)</${name}>`)); return m ? unxml(m[1]).trim() : null }
const flag = (xml: string, name: string): boolean => (tag(xml, name) ?? '').toLowerCase() === 'true'
const int = (v: string | null | undefined): number | null => (v && /^\d{1,4}$/.test(v.trim()) ? Number(v.trim()) : null)

/** Reads vMix's /api document. Anything that is not vMix's status gives null. Only the parts LeurCast uses are read. */
export function parseVmixXml(xml: unknown): VmixStatus | null {
  if (typeof xml !== 'string' || xml.length > 4_000_000 || !/<vmix>/.test(xml)) return null
  const inputs: VmixInput[] = []
  const block = xml.match(/<inputs>([\s\S]*?)<\/inputs>/)?.[1] ?? ''
  for (const m of block.matchAll(/<input\b([^>]*?)(?:\/>|>([\s\S]*?)<\/input>)/g)) {
    const a = attrs(m[1])
    const n = int(a.number)
    if (!a.key || n === null) continue
    inputs.push({ key: a.key.slice(0, 80), number: n, title: (a.title ?? a.shortTitle ?? '').slice(0, 200), type: (a.type ?? '').slice(0, 40) })
    if (inputs.length >= 1000) break
  }
  const overlays: (number | null)[] = [null, null, null, null]
  for (const m of (xml.match(/<overlays>([\s\S]*?)<\/overlays>/)?.[1] ?? '').matchAll(/<overlay\b([^>]*?)(?:\/>|>([^<]*)<\/overlay>)/g)) {
    const i = int(attrs(m[1]).number)
    if (i !== null && i >= 1 && i <= 4) overlays[i - 1] = int(m[2])
  }
  return {
    version: (tag(xml, 'version') ?? '').slice(0, 40), edition: (tag(xml, 'edition') ?? '').slice(0, 40), inputs,
    active: int(tag(xml, 'active')), preview: int(tag(xml, 'preview')), overlays,
    streaming: flag(xml, 'streaming'), recording: flag(xml, 'recording'), fadeToBlack: flag(xml, 'fadeToBlack')
  }
}

/** LeurCast's input: the one with LeurCast's name, else a Browser input showing LeurCast's page. */
export function findLeurCastInput(st: VmixStatus | null, name: string, pageHint?: string | null): VmixInput | null {
  if (!st) return null
  const n = name.trim().toLowerCase()
  return st.inputs.find((i) => i.title.trim().toLowerCase() === n) ??
    (pageHint ? st.inputs.find((i) => /browser/i.test(i.type) && i.title.includes(pageHint)) : undefined) ?? null
}

/** What the operator's card and the phone show. */
export interface VmixState {
  enabled: boolean
  connected: boolean
  error: string | null
  version: string
  edition: string
  streaming: boolean
  recording: boolean
  fadeToBlack: boolean
  input: { number: number; title: string } | null // LeurCast's input, when it is there
  onProgram: boolean // LeurCast is the program input
  onPreview: boolean
  overlayOn: boolean // LeurCast is on the chosen overlay channel
  program: string // the program input's title
  previewTitle: string
  overlay: number
}
export const VMIX_OFF: VmixState = { enabled: false, connected: false, error: null, version: '', edition: '', streaming: false, recording: false, fadeToBlack: false, input: null, onProgram: false, onPreview: false, overlayOn: false, program: '', previewTitle: '', overlay: 1 }

export function buildVmixState(s: VmixSettings, st: VmixStatus | null, error: string | null, pageHint?: string | null): VmixState {
  if (!s.enabled) return { ...VMIX_OFF, overlay: s.overlay }
  if (!st) return { ...VMIX_OFF, enabled: true, error, overlay: s.overlay }
  const mine = findLeurCastInput(st, s.inputName, pageHint)
  const title = (n: number | null): string => (n === null ? '' : st.inputs.find((i) => i.number === n)?.title ?? `Input ${n}`)
  return {
    enabled: true, connected: true, error: null, version: st.version, edition: st.edition, streaming: st.streaming, recording: st.recording, fadeToBlack: st.fadeToBlack,
    input: mine ? { number: mine.number, title: mine.title } : null,
    onProgram: !!mine && st.active === mine.number, onPreview: !!mine && st.preview === mine.number,
    overlayOn: !!mine && st.overlays[s.overlay - 1] === mine.number, program: title(st.active), previewTitle: title(st.preview), overlay: s.overlay
  }
}

/** Plain words for what went wrong talking to vMix. */
export function vmixError(e: unknown, status?: number): string {
  if (status === 401 || status === 403) return 'vMix asked for a user name and password. Enter the ones set in vMix › Settings › Web Controller.'
  if (status !== undefined) return `vMix answered with an error (${status}).`
  const m = e instanceof Error ? `${e.name} ${e.message} ${String((e as Error & { cause?: { code?: string } }).cause?.code ?? '')}` : String(e)
  if (/ECONNREFUSED/i.test(m)) return 'vMix did not answer. Is vMix running, with Web Controller turned on (vMix › Settings › Web Controller)?'
  if (/ENOTFOUND|EAI_AGAIN/i.test(m)) return 'That computer name was not found on the network. Try its IP address.'
  if (/abort|timeout|ETIMEDOUT|EHOSTUNREACH|ENETUNREACH/i.test(m)) return 'vMix did not answer in time. Check the address, the port and that both computers are on the same network.'
  return 'Could not reach vMix. Check the address and the port.'
}
