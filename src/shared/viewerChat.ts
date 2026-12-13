/**
 * The online congregation's chat, read from YouTube Live, Twitch and (Round 56) Facebook Live so the operator can see questions and prayer requests and put
 * one on screen. Reading only: nothing is ever posted. Pure helpers; the connections live in the main process.
 */
export interface ViewerChatSettings {
  on: boolean
  youtube: string // the channel (@name, its address or UC… id) or one live stream's address; needs a YouTube API key
  twitch: string // the channel name; read anonymously, no key needed
  /** Round 56: the comments on the Facebook Page's live video (needs a Page access token, kept encrypted). */
  facebook?: boolean
}
export const DEFAULT_VIEWER_CHAT: ViewerChatSettings = { on: false, youtube: '', twitch: '' }
export function isViewerChatSettings(x: unknown): x is ViewerChatSettings {
  if (typeof x !== 'object' || x === null) return false
  const s = x as Record<string, unknown>
  return typeof s.on === 'boolean' && typeof s.youtube === 'string' && s.youtube.length <= 300 && !/[\u0000-\u001f\s"'<>]/.test(s.youtube) &&
    typeof s.twitch === 'string' && (s.twitch === '' || isTwitchChannel(s.twitch)) && (s.facebook === undefined || typeof s.facebook === 'boolean')
}
export const isTwitchChannel = (s: string): boolean => /^[a-z0-9_]{3,25}$/i.test(s)

export type ChatPlatform = 'youtube' | 'twitch' | 'facebook'
export const CHAT_PLATFORMS: ChatPlatform[] = ['youtube', 'twitch', 'facebook']
export interface ViewerMessage { id: string; platform: ChatPlatform; author: string; text: string; at: number; color?: string }
export interface ChatSourceStatus { platform: ChatPlatform; state: 'off' | 'connecting' | 'live' | 'error'; message: string | null }
export interface ViewerChatState {
  messages: ViewerMessage[]; sources: ChatSourceStatus[]
  /** Round 56: people watching now, per platform, while it is known (YouTube and Facebook say; Twitch needs an app key, so not yet). */
  viewers?: Partial<Record<ChatPlatform, number>>
}
export const MAX_VIEWER_MESSAGES = 200

const clip = (s: string, n: number) => s.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n)

/** The video id from a YouTube address (watch?v=, youtu.be/, /live/ID, /shorts/, /embed/, YouTube Studio /video/ID/…) or a bare id. */
export function youtubeVideoId(input: string): string | null {
  const t = input.trim()
  if (/^[A-Za-z0-9_-]{11}$/.test(t)) return t
  try {
    const u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`)
    if (!/(^|\.)youtube\.com$|(^|\.)youtu\.be$/.test(u.hostname)) return null
    const v = u.searchParams.get('v') ?? (u.hostname.endsWith('youtu.be') ? u.pathname.slice(1) : /\/(live|shorts|embed|video|v)\/([^/?#]+)/.exec(u.pathname)?.[2] ?? '')
    return /^[A-Za-z0-9_-]{11}$/.test(v) ? v : null
  } catch { return null }
}

/**
 * What to read the chat of: one video, or a channel (its handle @name, or its UC… id), whose current live stream is found by
 * itself, so the same setting works every service, including after a broadcast ends and a new one starts.
 */
export type YouTubeTarget = { kind: 'video'; id: string } | { kind: 'channel'; handle: string | null; channelId: string | null }
export function youtubeTarget(input: string): YouTubeTarget | null {
  const t = input.trim()
  if (!t) return null
  if (/^@[A-Za-z0-9._-]{3,30}$/.test(t)) return { kind: 'channel', handle: t, channelId: null }
  if (/^UC[A-Za-z0-9_-]{22}$/.test(t)) return { kind: 'channel', handle: null, channelId: t }
  const id = youtubeVideoId(t)
  if (id) return { kind: 'video', id }
  try {
    const u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`)
    if (!/(^|\.)youtube\.com$/.test(u.hostname)) return null
    const handle = /^\/(@[A-Za-z0-9._-]{3,30})(\/|$)/.exec(u.pathname)?.[1]
    if (handle) return { kind: 'channel', handle, channelId: null }
    const cid = /^\/channel\/(UC[A-Za-z0-9_-]{22})(\/|$)/.exec(u.pathname)?.[1]
    if (cid) return { kind: 'channel', handle: null, channelId: cid }
  } catch { /* not an address */ }
  return null
}

/** The live video on a channel's /live page: its canonical address is the watch page while the channel is live. */
export function liveVideoFromPage(html: string): string | null {
  const canon = /<link rel="canonical" href="https:\/\/www\.youtube\.com\/watch\?v=([A-Za-z0-9_-]{11})"/.exec(html)?.[1]
  if (canon && /"isLive(?:Now|Content)?":true/.test(html)) return canon
  return canon && !/"isUpcoming":true/.test(html) && /"liveBroadcastDetails"/.test(html) ? canon : null
}

/** IRCv3 tag values escape spaces, semicolons and backslashes. */
const unescapeTag = (v: string) => v.replace(/\\(.)/g, (_m, c: string) => (c === 's' ? ' ' : c === ':' ? ';' : c === '\\' ? '\\' : c === 'n' ? '\n' : c === 'r' ? '' : c))

/** One line from Twitch's chat server: a chat message, a PING to answer, or something to ignore. */
export function parseTwitchLine(line: string, now = Date.now()): ViewerMessage | { ping: string } | null {
  if (line.startsWith('PING')) return { ping: line.slice(5) || ':tmi.twitch.tv' }
  const m = /^(?:@(\S+) )?:(\w+)!\S+ PRIVMSG #\w+ :(.*)$/.exec(line)
  if (!m) return null
  const tags: Record<string, string> = {}
  for (const kv of (m[1] ?? '').split(';')) { const i = kv.indexOf('='); if (i > 0) tags[kv.slice(0, i)] = unescapeTag(kv.slice(i + 1)) }
  let text = m[3]
  const action = /^\u0001ACTION (.*)\u0001$/.exec(text)
  if (action) text = action[1]
  const color = /^#[0-9a-f]{6}$/i.test(tags.color ?? '') ? tags.color : undefined
  return {
    id: `tw-${tags.id || `${now}-${Math.random().toString(36).slice(2, 8)}`}`, platform: 'twitch', author: clip(tags['display-name'] || m[2], 40),
    text: clip(text, 500), at: Number(tags['tmi-sent-ts']) || now, ...(color ? { color } : {})
  }
}

/** YouTube's liveChatMessages.list answer: the text messages, the next page token and how long to wait before asking again. */
export function readYouTubeMessages(json: unknown, now = Date.now()): { messages: ViewerMessage[]; nextPageToken: string | null; waitMs: number; ended: boolean } {
  const o = (json ?? {}) as { items?: unknown[]; nextPageToken?: unknown; pollingIntervalMillis?: unknown; offlineAt?: unknown }
  const messages: ViewerMessage[] = []
  for (const it of Array.isArray(o.items) ? o.items : []) {
    const i = it as { id?: string; snippet?: { type?: string; displayMessage?: string; publishedAt?: string }; authorDetails?: { displayName?: string } }
    const text = i.snippet?.displayMessage
    if (typeof text !== 'string' || !text.trim() || typeof i.id !== 'string') continue
    const at = Date.parse(i.snippet?.publishedAt ?? '')
    messages.push({ id: `yt-${i.id}`, platform: 'youtube', author: clip(i.authorDetails?.displayName ?? 'Viewer', 40), text: clip(text, 500), at: Number.isFinite(at) ? at : now })
  }
  const wait = typeof o.pollingIntervalMillis === 'number' ? o.pollingIntervalMillis : 8000
  return { messages, nextPageToken: typeof o.nextPageToken === 'string' ? o.nextPageToken : null, waitMs: Math.max(8000, Math.min(60000, wait)), ended: typeof o.offlineAt === 'string' }
}

/** Adds new messages (no duplicates), keeps the newest MAX_VIEWER_MESSAGES, oldest first. */
export function mergeMessages(have: readonly ViewerMessage[], add: readonly ViewerMessage[]): ViewerMessage[] {
  const seen = new Set(have.map((m) => m.id))
  const fresh = add.filter((m) => !seen.has(m.id))
  if (!fresh.length) return have as ViewerMessage[]
  const all = [...have, ...fresh].sort((a, b) => a.at - b.at)
  return all.slice(-MAX_VIEWER_MESSAGES)
}

// ---------- Round 56: viewer counts and Facebook Live ----------

/** People watching a YouTube live stream now (videos.list with liveStreamingDetails), or null when YouTube does not say. */
export function readYouTubeViewers(json: unknown): number | null {
  const v = (json as { items?: { liveStreamingDetails?: { concurrentViewers?: unknown } }[] } | null)?.items?.[0]?.liveStreamingDetails?.concurrentViewers
  const n = typeof v === 'string' ? Number(v) : typeof v === 'number' ? v : NaN
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null
}

/** All viewers together, or null when no platform has said. */
export function totalViewers(v: ViewerChatState['viewers']): number | null {
  const ns = Object.values(v ?? {}).filter((n): n is number => typeof n === 'number')
  return ns.length ? ns.reduce((a, b) => a + b, 0) : null
}

/** "1.2k" for large numbers, so the count fits next to the chat. */
export const viewerText = (n: number): string => (n >= 10_000 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k` : String(n))

/** A Facebook Page access token: a long string of letters and digits (they start with EAA). */
export const isFacebookToken = (s: string): boolean => /^[A-Za-z0-9]{40,600}$/.test(s)

/** The Page's live video (GET /me/live_videos?broadcast_status=["LIVE"]): its id and how many are watching. */
export function readFacebookLive(json: unknown): { id: string; viewers: number | null } | null {
  const items = (json as { data?: unknown[] } | null)?.data
  for (const it of Array.isArray(items) ? items : []) {
    const v = it as { id?: unknown; status?: unknown; live_views?: unknown }
    if (typeof v.id !== 'string' || !/^\d{5,25}$/.test(v.id)) continue
    if (v.status !== undefined && v.status !== 'LIVE') continue
    return { id: v.id, viewers: typeof v.live_views === 'number' && v.live_views >= 0 ? Math.round(v.live_views) : null }
  }
  return null
}

/** One live video's status and viewers (GET /{id}?fields=status,live_views). */
export function readFacebookVideo(json: unknown): { live: boolean; viewers: number | null } {
  const v = (json ?? {}) as { status?: unknown; live_views?: unknown }
  return { live: v.status === 'LIVE', viewers: typeof v.live_views === 'number' && v.live_views >= 0 ? Math.round(v.live_views) : null }
}

/** Comments on a live video (GET /{id}/comments). Without the Page's permission to see people, Facebook leaves out who wrote it. */
export function readFacebookComments(json: unknown, now = Date.now()): ViewerMessage[] {
  const out: ViewerMessage[] = []
  const items = (json as { data?: unknown[] } | null)?.data
  for (const it of Array.isArray(items) ? items : []) {
    const c = it as { id?: unknown; message?: unknown; created_time?: unknown; from?: { name?: unknown } }
    if (typeof c.id !== 'string' || typeof c.message !== 'string' || !c.message.trim()) continue
    const at = typeof c.created_time === 'string' ? Date.parse(c.created_time.replace(/([+-]\d{2})(\d{2})$/, '$1:$2')) : NaN
    out.push({ id: `fb-${clip(c.id, 80)}`, platform: 'facebook', author: clip(typeof c.from?.name === 'string' ? c.from.name : 'Facebook viewer', 40), text: clip(c.message, 500), at: Number.isFinite(at) ? at : now })
  }
  return out
}

/** Facebook's error answer in plain words. */
export function facebookError(status: number, json: unknown): string {
  const e = (json as { error?: { code?: unknown; error_subcode?: unknown; message?: unknown } } | null)?.error
  const code = typeof e?.code === 'number' ? e.code : 0
  if (code === 190 || status === 401) return 'Facebook did not accept the Page access token, or it has expired. Make a new one and save it again.'
  if (code === 10 || code === 200 || (code >= 200 && code < 300)) return 'The token cannot read this Page’s live comments. It needs the pages_read_engagement and pages_read_user_content permissions.'
  if (code === 4 || code === 17 || code === 32 || code === 613) return 'Facebook asks LeurCast to slow down. The comments come back in a minute.'
  if (code === 100) return 'Facebook did not recognise the request. Check that the token is for a Page, not for a person.'
  return `Facebook answered ${status}${typeof e?.message === 'string' ? ` (${clip(e.message, 120)})` : ''}.`
}

// ---------- Round 57: Twitch viewer counts (Helix API, with the church's own Twitch app) ----------
/** A Twitch app's Client ID or Client Secret (dev.twitch.tv › Your Console › Applications): 30 lowercase letters and digits. */
export const isTwitchAppPart = (s: unknown): s is string => typeof s === 'string' && /^[a-z0-9]{20,40}$/.test(s)
/** The saved Twitch app ("clientId:clientSecret"), or null. */
export function splitTwitchApp(s: string): { clientId: string; clientSecret: string } | null {
  const [clientId, clientSecret, extra] = String(s ?? '').split(':')
  return extra === undefined && isTwitchAppPart(clientId) && isTwitchAppPart(clientSecret) ? { clientId, clientSecret } : null
}
/** The app access token from id.twitch.tv/oauth2/token, with when it runs out (ms). */
export function readTwitchToken(json: unknown, now: number): { token: string; until: number } | null {
  const j = json as { access_token?: unknown; expires_in?: unknown } | null
  if (typeof j?.access_token !== 'string' || !/^[A-Za-z0-9]{10,100}$/.test(j.access_token)) return null
  const secs = typeof j.expires_in === 'number' && j.expires_in > 0 ? j.expires_in : 3600
  return { token: j.access_token, until: now + Math.max(60, secs - 300) * 1000 }
}
/** Viewers of a channel from Helix /streams: a number while it is live, null when it is not. */
export function readTwitchViewers(json: unknown): number | null {
  const v = (json as { data?: { type?: unknown; viewer_count?: unknown }[] } | null)?.data?.[0]
  if (!v || (v.type !== undefined && v.type !== 'live')) return null
  return typeof v.viewer_count === 'number' && Number.isFinite(v.viewer_count) && v.viewer_count >= 0 ? Math.round(v.viewer_count) : null
}
/** A plain message for a Twitch API error. */
export function twitchError(status: number, json: unknown): string {
  const m = (json as { message?: unknown } | null)?.message
  if (status === 400 || status === 401 || status === 403) return 'Twitch did not accept the Client ID and Secret. Check them in the Twitch developer console.'
  if (status === 429) return 'Twitch asks LeurCast to slow down. The viewer count comes back by itself.'
  return `Twitch answered with an error (${status}${typeof m === 'string' ? `: ${m.slice(0, 120)}` : ''}).`
}
