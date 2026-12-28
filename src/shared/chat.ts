import { isMotionId } from './motionLoops'
import { DEFAULT_MESSAGE } from './overlays'
import type { MessageDef } from './types'

// ---------- Chat between phones and the operator ----------

export interface ChatMessage {
  id: number // increases by one for every message; a phone asks for "everything after id N"
  from: 'phone' | 'operator'
  name: string
  text: string
  at: number // ms since epoch
}

export const MAX_CHAT_TEXT = 300
export const MAX_CHAT_NAME = 24
export const MAX_CHAT_LOG = 200
const DEFAULT_PHONE_NAME = 'Phone'

/** Removes control characters, collapses whitespace and cuts to length. Returns '' when nothing readable is left. */
export function cleanText(v: unknown, max: number): string {
  if (typeof v !== 'string') return ''
  // eslint-disable-next-line no-control-regex
  return v.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max)
}

export const cleanChatName = (v: unknown): string => cleanText(v, MAX_CHAT_NAME) || DEFAULT_PHONE_NAME

/** The chat history. It lives in memory only: it is gone when the app closes, and it keeps the newest MAX_CHAT_LOG messages. */
export class ChatLog {
  private messages: ChatMessage[] = []
  private nextId = 1
  private lastRead = 0
  /** Changes whenever the chat is cleared or the app restarts, so a phone knows to throw away what it is showing. */
  epoch: number

  constructor(private now: () => number = Date.now) { this.epoch = now() }

  /** Adds a message. Returns null when the text is empty after cleaning. */
  add(from: ChatMessage['from'], name: unknown, text: unknown): ChatMessage | null {
    const t = cleanText(text, MAX_CHAT_TEXT)
    if (!t) return null
    const m: ChatMessage = { id: this.nextId++, from, name: from === 'operator' ? 'Operator' : cleanChatName(name), text: t, at: this.now() }
    this.messages.push(m)
    if (this.messages.length > MAX_CHAT_LOG) this.messages.splice(0, this.messages.length - MAX_CHAT_LOG)
    return m
  }

  /** Messages with an id greater than `since` (0 = everything still kept). */
  since(since: number): ChatMessage[] { return this.messages.filter((m) => m.id > since) }
  all(): ChatMessage[] { return [...this.messages] }
  get lastId(): number { return this.nextId - 1 }

  /** Phone messages the operator has not seen yet. */
  get unread(): number { return this.messages.filter((m) => m.from === 'phone' && m.id > this.lastRead).length }
  markRead(): void { this.lastRead = this.lastId }
  clear(): void { this.messages = []; this.lastRead = this.lastId; this.epoch++ }
}

/** Allows a few quick messages, then makes the sender wait. Keeps a stuck button or a mischievous phone from flooding the operator. */
export class RateLimiter {
  private hits = new Map<string, number[]>()
  constructor(private max = 6, private windowMs = 10_000, private now: () => number = Date.now) {}

  allow(key: string): boolean {
    const t = this.now()
    const recent = (this.hits.get(key) ?? []).filter((x) => t - x < this.windowMs)
    if (recent.length >= this.max) { this.hits.set(key, recent); return false }
    recent.push(t)
    this.hits.set(key, recent)
    if (this.hits.size > 200) this.hits.clear() // bounded memory
    return true
  }
}

// ---------- Quick Overlay: a short announcement over the screen ----------

export type QuickTarget = 'audience' | 'stage' | 'both'
export type QuickPosition = MessageDef['position']
export const QUICK_TARGETS: readonly QuickTarget[] = ['audience', 'stage', 'both']
export const QUICK_POSITIONS: readonly QuickPosition[] = ['lower', 'top', 'center']
export const QUICK_DURATIONS = [5, 10, 20, 30, 60] as const
export const DEFAULT_QUICK_SECONDS = 20
export const MAX_QUICK_TEXT = 200
/** A chat message may be longer than what fits on a screen: cut with an ellipsis, so it does not look like the end. */
export const clipQuick = (t: string): string => { const s = t.trim(); return s.length > MAX_QUICK_TEXT ? `${s.slice(0, MAX_QUICK_TEXT - 1).trimEnd()}…` : s }

/** Round 206: ready-made messages, one click away in Chat. The operator's own list replaces these. */
export const DEFAULT_READY: readonly string[] = ['5 minutes na lang po', '1 minute na lang po', 'Please wrap up', 'Please move closer to the microphone', 'Please check your microphone']
export const MAX_READY = 20
/** What the operator typed, one message a line: empty lines and repeats left out, long ones cut. */
export function readyList(typed: string): string[] {
  return [...new Set(typed.split(/\r?\n/).map((l) => clipQuick(cleanText(l, 1000))).filter(Boolean))].slice(0, MAX_READY)
}
export const isReadyList = (v: unknown): v is string[] =>
  Array.isArray(v) && v.length <= MAX_READY && v.every((t) => typeof t === 'string' && t.trim() !== '' && t.length <= MAX_QUICK_TEXT) && new Set(v).size === v.length

/** Round 206: how a message looks on the stage. */
export type QuickLook = 'normal' | 'big' | 'flash'
export const QUICK_LOOKS: readonly QuickLook[] = ['normal', 'big', 'flash']

/** Round 68: `full` puts the words on the audience screen as a full-screen slide (from the phone), instead of a strip over it. */
export interface QuickRequest { text: string; target: QuickTarget; seconds: number; position: QuickPosition; full?: boolean; photo?: number; loop?: string; look?: QuickLook }

/** Round 69: like cleanText, but keeps up to six lines (for words shown full screen). */
export function cleanLines(v: unknown, max: number): string {
  if (typeof v !== 'string') return ''
  return v.replace(/\r\n?/g, '\n').split('\n').map((l) => cleanText(l, max)).filter((l, i, all) => l || (i > 0 && i < all.length - 1 && all[i - 1] !== '')).slice(0, 6).join('\n').trim().slice(0, max)
}

/** Reads a quick-overlay request from untrusted input (a phone). Returns null if there is nothing to show. */
export function parseQuickRequest(x: unknown): QuickRequest | null {
  if (typeof x !== 'object' || x === null) return null
  const o = x as Record<string, unknown>
  // Round 69: a photo from the media library, full screen on the audience (from the phone's photo list).
  if (o.full === true && typeof o.photo === 'number' && Number.isInteger(o.photo) && o.photo > 0 && o.photo < 1e12) {
    return { text: '', target: 'audience', seconds: DEFAULT_QUICK_SECONDS, position: 'lower', full: true, photo: o.photo }
  }
  // Round 228: a motion loop, from the technician desk.
  if (o.full === true && isMotionId(o.loop)) return { text: '', target: 'audience', seconds: DEFAULT_QUICK_SECONDS, position: 'lower', full: true, loop: o.loop }
  const text = o.full === true ? cleanLines(o.text, MAX_QUICK_TEXT) : cleanText(o.text, MAX_QUICK_TEXT)
  if (!text) return null
  const target = QUICK_TARGETS.includes(o.target as QuickTarget) ? (o.target as QuickTarget) : 'audience'
  const position = QUICK_POSITIONS.includes(o.position as QuickPosition) ? (o.position as QuickPosition) : 'lower'
  const s = Number(o.seconds)
  const seconds = Number.isFinite(s) ? Math.min(120, Math.max(3, Math.round(s))) : DEFAULT_QUICK_SECONDS
  // Round 209: large or flashing on the stage, also from a phone or the technician desk. The audience always gets the ordinary strip.
  const look = o.full !== true && target !== 'audience' && o.look !== 'normal' && QUICK_LOOKS.includes(o.look as QuickLook) ? (o.look as QuickLook) : undefined
  return { text, target, seconds, position, ...(o.full === true ? { full: true } : {}), ...(look ? { look } : {}) }
}

let seq = 0
/** A message that shows now and hides itself. Each one gets its own id, so two announcements can be on screen together. */
export function quickMessage(r: QuickRequest, now: number): MessageDef {
  seq = (seq + 1) % 1_000_000
  return {
    id: `quick-${now.toString(36)}-${seq}`, name: 'Quick overlay', text: r.text, ...DEFAULT_MESSAGE,
    target: r.target, position: r.position, autoHideSec: r.seconds,
    ...(r.look && r.look !== 'normal' && r.target !== 'audience' ? { attention: r.look } : {})
  }
}
