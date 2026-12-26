/**
 * Round 47: LeurCast Free, Pro and Studio. Pure rules only (plans, features, the licence file's contents and what they allow), so
 * they can be tested; the signature is checked in the main process (src/main/license.ts) with Node's own Ed25519.
 *
 * A licence is a small text "CDLIC1.<payload>.<signature>": base64url JSON signed with LeurCast's private key, which only the
 * issuer has (tools/license.mjs). The app holds the public key, so it checks a licence offline and nobody can forge one.
 * A licence names the computer it is for (its Hardware ID), the plan, and the newest major version it covers (one-time
 * purchase per major version); it can also carry an end date (time-limited licences), after which a grace period follows.
 *
 * Ground rules: your own songs, services and media are never locked (open, edit, export, back up on any plan); a Pro action is
 * checked when it starts, never while it runs; nothing is deleted or hidden when a trial or licence ends.
 */

export type Plan = 'free' | 'trial' | 'pro' | 'studio'
export type PaidPlan = 'pro' | 'studio'
export type Feature = 'secondScreen' | 'extraOutputs' | 'webContent' | 'stock' | 'motionLoops' | 'backgroundMusic' | 'automation' | 'remoteUsers' | 'motionEditor' | 'countdownDesigns' | 'premium' | 'stream' | 'ptz' | 'controlApi' | 'streamBackup' | 'planningCenter' | 'bibles'

export interface FeatureInfo { label: string; tier: PaidPlan; what: string }
export const FEATURES: Record<Feature, FeatureInfo> = {
  // Round 109: the order is the order on the website and the Licence card.
  secondScreen: { label: 'Second audience screen', tier: 'pro', what: 'A second audience screen with its own look.' },
  extraOutputs: { label: 'Extra outputs: LED side walls and more screens', tier: 'pro', what: 'Up to four more screens or LED walls, each with its own shape, text position and background.' },
  webContent: { label: 'Websites and YouTube on screen', tier: 'pro', what: 'Show a web page, a YouTube video or a Canva or Figma design as a slide, and control it from LeurCast.' },
  stock: { label: 'Stock photos and videos', tier: 'pro', what: 'Search and save free stock photos and videos into the Media library.' },
  motionLoops: { label: 'Built-in motion loops', tier: 'pro', what: 'The 34 built-in moving backgrounds for slides, songs, countdowns and presentations (Free uses your own imported loops).' },
  backgroundMusic: { label: 'MP3 audio player, background music and audio routing', tier: 'pro', what: 'A floating MP3 player runs background music with a playlist, seek, loop and shuffle; background music with ducking, and each sound sent to the speakers you choose.' },
  remoteUsers: { label: 'Remote users with roles', tier: 'pro', what: 'Give each person on the phone remote their own access code and permissions.' },
  motionEditor: { label: 'Motion loop editor', tier: 'pro', what: 'Make your own motion loops from any built-in one: new colours, speed, effects and a name, used everywhere a background can go.' },
  countdownDesigns: { label: 'More countdown designs and the Countdown designer', tier: 'pro', what: 'The 12 Modern and Scenes countdown designs (Free has three), and the Countdown designer: your own countdown screens with words that change as time runs down, timers, shapes, progress bars, animations, your own fonts, colours and moving backgrounds; share designs and design packs as one file.' },
  planningCenter: { label: 'Planning Center import', tier: 'pro', what: 'Turn a Planning Center Services plan into a LeurCast service, with its songs and their words.' },
  bibles: { label: 'More Bibles: downloads and every Bible format', tier: 'pro', what: 'Download more Bibles in one click and import any common Bible file (Zefania, OSIS, USFM, OpenSong and more). Free has the five Bibles that come with LeurCast.' },
  automation: { label: 'Macros, looks, timelines, lighting, MIDI and schedules', tier: 'studio', what: 'One-button macros and looks (props, stage layout, camera layout, transition), timeline cues that move slides with the music, stage lighting over DMX (Art-Net or sACN), MIDI control, and actions at set times.' },
  premium: { label: 'Premium motion loops and premium countdowns', tier: 'studio', what: 'The 22 motion designs, and the 17 Premium and Live countdown designs (photo scenes and live scenes in any colour).' },
  stream: { label: 'Built-in streaming', tier: 'studio', what: 'Stream to YouTube, Facebook and other services without other software: several destinations at once, SRT, scheduled streams, slides over the camera, and a sound mixer for the microphone, videos, music and the camera’s own sound.' },
  ptz: { label: 'PTZ camera control', tier: 'studio', what: 'Move and zoom PTZ cameras (USB and VISCA over IP) from LeurCast.' },
  streamBackup: { label: 'Backup recording with the stream', tier: 'studio', what: 'Record a backup copy on this computer whenever the stream is on, and stop it when the stream ends.' },
  controlApi: { label: 'Stream Deck and Companion control', tier: 'studio', what: 'Run the show from a Stream Deck with the LeurCast module for Bitfocus Companion (buttons light up as things change), a hardware panel or a script, over the local network with a secret key; the same buttons can switch vMix and OBS.' }
}
export const ALL_FEATURES = Object.keys(FEATURES) as Feature[]
export const PRO_FEATURES = ALL_FEATURES.filter((f) => FEATURES[f].tier === 'pro')
export const PLAN_FEATURES: Record<Plan, Feature[]> = { free: [], trial: ALL_FEATURES, pro: PRO_FEATURES, studio: ALL_FEATURES }
export const PLAN_NAMES: Record<Plan, string> = { free: 'LeurCast Free', trial: 'LeurCast Studio trial', pro: 'LeurCast Pro', studio: 'LeurCast Studio' }
/** Countdown designs Free can use: the first three of COUNTDOWN_DESIGNS. */
export const FREE_COUNTDOWN_DESIGNS = 3
export const TRIAL_DAYS = 30
export const GRACE_DAYS = 14
const DAY = 86_400_000
/** A system clock this far behind the latest time LeurCast has seen is not believed (someone turned it back). */
export const CLOCK_SLACK_MS = 2 * DAY

/** What the signed licence says. */
export interface LicensePayload {
  v: 1
  lid: string // licence id, e.g. "L-7K3P-9QXA"
  plan: PaidPlan
  name: string // who it is licensed to (church or person)
  device: string // the Hardware ID it is for
  seats: number // computers this licence may be used on (each gets its own file)
  major: number // newest major version covered: 1 covers 0.x and 1.x
  issuedAt: string // ISO time
  expiresAt: string | null // null = never (one-time purchase)
  kid?: string // Round 49: the signing key's ID (K-XXXX-XXXX), so a licence from another key can be named as such
}

export type LicenseStatus = 'free' | 'trial' | 'licensed' | 'grace' | 'expired' | 'invalid'
export interface LicenseState {
  status: LicenseStatus
  plan: Plan
  features: Feature[]
  device: string // this computer's Hardware ID
  license: LicensePayload | null // the installed licence, even when it is no longer valid (to show why)
  trialEndsAt: number | null // ms
  daysLeft: number | null // trial or grace days left
  message: string // one line for the operator
  keyId?: string // Round 49: the ID of the signing key this copy of LeurCast accepts
  online?: boolean // Round 56: this copy of LeurCast knows a licence server, so "Activate online" is offered
}

// ---------- Round 56: online activation ----------
/**
 * The licence server built into this copy of LeurCast. Empty: there is none, and only the manual route (request code → licence)
 * is offered. LeurCast talks to it only when the operator presses Activate online or removes an online licence; never otherwise.
 */
export const LICENSE_SERVER = ''
/** An activation key from a receipt: CDKEY-XXXXX-XXXXX-XXXXX-XXXXX (no 0, O, 1, I or L). */
export const ACTIVATION_KEY = /^CDKEY(-[2-9A-HJKMNP-Z]{5}){4}$/
export const normaliseActivationKey = (s: string): string => {
  // Spaces, dashes and case do not matter: "cdkey 23456 789ab …" and "CDKEY23456789AB…" are the same key.
  const t = String(s ?? '').toUpperCase().replace(/[^0-9A-Z]/g, '')
  return /^CDKEY[0-9A-Z]{20}$/.test(t) ? `CDKEY-${t.slice(5).match(/.{5}/g)!.join('-')}` : t
}
export const isActivationKey = (s: string): boolean => ACTIVATION_KEY.test(normaliseActivationKey(s))
/** A server address LeurCast may use: https, or plain http only to this computer (a test server). Null otherwise. */
export function licenseServerBase(raw: string): string | null {
  try {
    const u = new URL(raw)
    if (u.username || u.password || u.search || u.hash) return null
    if (u.protocol === 'https:' || (u.protocol === 'http:' && u.hostname === '127.0.0.1')) return u.href.replace(/\/+$/, '')
  } catch { /* not a URL */ }
  return null
}

// ---------- encoding ----------
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
export function toB64Url(bytes: Uint8Array): string {
  let out = ''
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0)
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (i + 1 < bytes.length ? B64[(n >> 6) & 63] : '') + (i + 2 < bytes.length ? B64[n & 63] : '')
  }
  return out
}
export function fromB64Url(s: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]*$/.test(s) || s.length % 4 === 1) return null
  const out: number[] = []
  for (let i = 0; i < s.length; i += 4) {
    const c = [0, 1, 2, 3].map((k) => (i + k < s.length ? B64.indexOf(s[i + k]) : -1))
    const n = (c[0] << 18) | (c[1] << 12) | (Math.max(c[2], 0) << 6) | Math.max(c[3], 0)
    out.push((n >> 16) & 255)
    if (c[2] >= 0) out.push((n >> 8) & 255)
    if (c[3] >= 0) out.push(n & 255)
  }
  return Uint8Array.from(out)
}
const utf8 = (s: string): Uint8Array => new TextEncoder().encode(s)
const fromUtf8 = (b: Uint8Array): string => new TextDecoder().decode(b)

export const LICENSE_PREFIX = 'CDLIC1'
export const REQUEST_PREFIX = 'CDREQ1'
export const RELEASE_PREFIX = 'CDREL1'

/** The licence text: the signed bytes are exactly "<prefix>.<payload>". */
export const licenseText = (payloadB64: string, sigB64: string): string => `${LICENSE_PREFIX}.${payloadB64}.${sigB64}`
export const encodePayload = (p: LicensePayload): string => toB64Url(utf8(JSON.stringify(p)))

export interface SplitLicense { text: string; signed: Uint8Array; signature: Uint8Array; payload: LicensePayload }
/** Takes a licence as pasted or read from a file (spaces, line breaks and surrounding text are ignored). Null if it is not one. */
export function splitLicense(raw: string): SplitLicense | null {
  // An Ed25519 signature is 64 bytes: exactly 86 base64url letters, so text right after the licence is not taken as part of it.
  const m = new RegExp(`${LICENSE_PREFIX}\\.([A-Za-z0-9_-]+)\\.([A-Za-z0-9_-]{86})`).exec(String(raw).replace(/\s+/g, ''))
  if (!m) return null
  const body = fromB64Url(m[1]); const signature = fromB64Url(m[2])
  if (!body || !signature || signature.length !== 64) return null
  let payload: unknown
  try { payload = JSON.parse(fromUtf8(body)) } catch { return null }
  if (!isLicensePayload(payload)) return null
  return { text: m[0], signed: utf8(`${LICENSE_PREFIX}.${m[1]}`), signature, payload }
}

const ISO = (v: unknown): boolean => typeof v === 'string' && !Number.isNaN(Date.parse(v))
export function isLicensePayload(x: unknown): x is LicensePayload {
  if (typeof x !== 'object' || x === null) return false
  const p = x as Record<string, unknown>
  return p.v === 1 && typeof p.lid === 'string' && /^[A-Za-z0-9-]{3,40}$/.test(p.lid) && (p.plan === 'pro' || p.plan === 'studio') &&
    typeof p.name === 'string' && p.name.length <= 120 && typeof p.device === 'string' && isHardwareId(p.device) &&
    Number.isInteger(p.seats) && (p.seats as number) >= 1 && (p.seats as number) <= 999 && Number.isInteger(p.major) && (p.major as number) >= 0 &&
    ISO(p.issuedAt) && (p.expiresAt === null || ISO(p.expiresAt)) && (p.kid === undefined || isKeyId(p.kid))
}

// ---------- Hardware ID and codes ----------
/** "XXXX-XXXX-XXXX-XXXX" from 10 bytes of a hash, in letters and digits that cannot be confused (no 0/O, 1/I/L). */
const ID_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'
export function hardwareIdFrom(hash: Uint8Array): string {
  let n = 0n
  for (const b of hash.slice(0, 10)) n = (n << 8n) | BigInt(b)
  let s = ''
  for (let i = 0; i < 16; i++) { s += ID_ALPHABET[Number(n % 31n)]; n /= 31n }
  return s.match(/.{4}/g)!.join('-')
}
/** Round 49: a short ID for a signing key ("K-XXXX-XXXX"), from the SHA-256 of its public key (SPKI DER). Same in the Licence Maker. */
export const keyIdFrom = (hash: Uint8Array): string => `K-${hardwareIdFrom(hash).slice(0, 9)}`
export const isKeyId = (s: unknown): s is string => typeof s === 'string' && /^K-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/.test(s)
export const isHardwareId = (s: unknown): s is string => typeof s === 'string' && /^[2-9A-HJKMNP-Z]{4}(-[2-9A-HJKMNP-Z]{4}){3}$/.test(s)

export interface LicenseRequest { v: 1; device: string; version: string; name: string; at: string }
/** The activation request a person sends with their order: this computer's Hardware ID and app version (nothing else). */
export const requestCode = (r: LicenseRequest): string => `${REQUEST_PREFIX}.${toB64Url(utf8(JSON.stringify(r)))}`
export function parseRequestCode(raw: string): LicenseRequest | null {
  const m = new RegExp(`${REQUEST_PREFIX}\\.([A-Za-z0-9_-]+)`).exec(String(raw).replace(/\s+/g, ''))
  const b = m && fromB64Url(m[1])
  if (!b) return null
  try {
    const r = JSON.parse(fromUtf8(b)) as LicenseRequest
    return r && r.v === 1 && isHardwareId(r.device) && typeof r.version === 'string' && typeof r.name === 'string' && typeof r.at === 'string' ? r : null
  } catch { return null }
}
/** Shown when a licence is removed from a computer, so the issuer can free that seat. */
export const releaseCode = (lid: string, device: string, at: string): string => `${RELEASE_PREFIX}.${toB64Url(utf8(JSON.stringify({ v: 1, lid, device, at })))}`
export function parseReleaseCode(raw: string): { lid: string; device: string; at: string } | null {
  const m = new RegExp(`${RELEASE_PREFIX}\\.([A-Za-z0-9_-]+)`).exec(String(raw).replace(/\s+/g, ''))
  const b = m && fromB64Url(m[1])
  if (!b) return null
  try { const r = JSON.parse(fromUtf8(b)); return r && r.v === 1 && typeof r.lid === 'string' && isHardwareId(r.device) ? r : null } catch { return null }
}

export const majorOf = (version: string): number => { const n = parseInt(String(version).split('.')[0], 10); return Number.isFinite(n) ? n : 0 }

// ---------- what a licence allows now ----------
export interface EvaluateInput {
  device: string
  appVersion: string
  now: number
  lastSeen: number // the latest time LeurCast has trusted (guards against turning the clock back)
  trialStartedAt: number | null
  license: LicensePayload | null
  signatureOk: boolean // checked by the main process
}
const fmtDate = (ms: number): string => new Date(ms).toISOString().slice(0, 10)

export function evaluate(i: EvaluateInput): LicenseState {
  const now = Math.max(i.now, i.lastSeen)
  const trialEndsAt = i.trialStartedAt === null ? null : i.trialStartedAt + TRIAL_DAYS * DAY
  const daysTo = (t: number) => Math.max(0, Math.ceil((t - now) / DAY))
  const base = { device: i.device, license: i.license, trialEndsAt }
  const free = (message: string, status: LicenseStatus = 'free'): LicenseState => ({ ...base, status, plan: 'free', features: [], daysLeft: null, message })
  const trialOr = (fallback: () => LicenseState): LicenseState =>
    trialEndsAt !== null && now < trialEndsAt
      ? { ...base, status: 'trial', plan: 'trial', features: PLAN_FEATURES.trial, daysLeft: daysTo(trialEndsAt), message: `Studio trial: ${daysTo(trialEndsAt)} day${daysTo(trialEndsAt) === 1 ? '' : 's'} left. Everything is unlocked.` }
      : fallback()

  const l = i.license
  if (!l) return trialOr(() => free(trialEndsAt !== null ? 'The trial has ended. LeurCast Free keeps working; Pro and Studio features need a licence.' : 'LeurCast Free.'))
  if (!i.signatureOk) return trialOr(() => free('The installed licence is not a genuine LeurCast licence.', 'invalid'))
  if (l.device !== i.device) return trialOr(() => free(`The installed licence is for another computer (${l.device}).`, 'invalid'))
  if (majorOf(i.appVersion) > l.major) return trialOr(() => free(`The licence covers LeurCast ${l.major}.x. Version ${i.appVersion} needs an upgrade licence.`, 'expired'))
  // A Pro licence bought during the trial keeps the rest of the trial's Studio features until the trial ends.
  const paid = { ...base, plan: l.plan as Plan, features: trialEndsAt !== null && now < trialEndsAt ? PLAN_FEATURES.trial : PLAN_FEATURES[l.plan] }
  if (l.expiresAt === null) return { ...paid, status: 'licensed', daysLeft: null, message: `${PLAN_NAMES[l.plan]}, licensed to ${l.name || 'this computer'}. Covers every ${l.major}.x version.` }
  const ends = Date.parse(l.expiresAt), graceEnds = ends + GRACE_DAYS * DAY
  if (now < ends) return { ...paid, status: 'licensed', daysLeft: daysTo(ends), message: `${PLAN_NAMES[l.plan]}, licensed to ${l.name || 'this computer'} until ${fmtDate(ends)}.` }
  if (now < graceEnds) return { ...paid, status: 'grace', daysLeft: daysTo(graceEnds), message: `The licence ended on ${fmtDate(ends)}. Everything keeps working for ${daysTo(graceEnds)} more day${daysTo(graceEnds) === 1 ? '' : 's'}; renew to keep ${PLAN_NAMES[l.plan]}.` }
  return trialOr(() => free(`The licence ended on ${fmtDate(ends)}. LeurCast Free keeps working; renew for ${PLAN_NAMES[l.plan]}.`, 'expired'))
}

export const can = (s: Pick<LicenseState, 'features'> | null | undefined, f: Feature): boolean => !!s && s.features.includes(f)

/** The message when a paid feature is used without a licence that includes it. */
export function needsMessage(f: Feature): string {
  const tier = FEATURES[f].tier === 'studio' ? 'LeurCast Studio' : 'LeurCast Pro'
  return `${FEATURES[f].label} is part of ${tier}. Activate a licence in Settings › Licence.`
}
export const initialLicenseState = (): LicenseState => ({ status: 'free', plan: 'free', features: [], device: '', license: null, trialEndsAt: null, daysLeft: null, message: 'Checking the licence…' })
