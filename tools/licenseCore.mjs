/**
 * LeurCast licence issuing, shared by the command line (tools/license.mjs) and the Licence Maker app (tools/license-maker).
 * No dependencies; Node 18+. Every function takes the folder that holds the private key and the ledger, and throws an Error
 * with a plain message when something is wrong.
 */
import { KeyObject, createHash, createPrivateKey, createPublicKey, generateKeyPairSync, randomBytes, sign, verify } from 'crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'fs'
import { dirname, join, resolve } from 'path'
import { fileURLToPath } from 'url'

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
export const DEFAULT_DIR = process.env.CUEDECK_LICENSE_DIR ? resolve(process.env.CUEDECK_LICENSE_DIR) : join(ROOT, 'keys')
export const APP_KEY_FILE = join(ROOT, 'src/main/licenseKey.ts')
export const HWID = /^[2-9A-HJKMNP-Z]{4}(-[2-9A-HJKMNP-Z]{4}){3}$/
export const PLAN_TITLES = { pro: 'LeurCast Pro', studio: 'LeurCast Studio' }

const ID_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'
/** The same "K-XXXX-XXXX" key ID LeurCast shows (src/shared/license.ts keyIdFrom): SHA-256 of the public key's SPKI DER. */
export function keyIdOf(publicKey) {
  const key = publicKey instanceof KeyObject && publicKey.type === 'public' ? publicKey : createPublicKey(publicKey)
  const der = key.export({ type: 'spki', format: 'der' })
  const hash = createHash('sha256').update(der).digest()
  let n = 0n
  for (const b of hash.subarray(0, 10)) n = (n << 8n) | BigInt(b)
  let s = ''
  for (let i = 0; i < 16; i++) { s += ID_ALPHABET[Number(n % 31n)]; n /= 31n }
  return `K-${s.slice(0, 4)}-${s.slice(4, 8)}`
}
const b64 = (s) => Buffer.from(s).toString('base64url')
const unb64 = (s) => Buffer.from(s, 'base64url').toString('utf8')
const fail = (m) => { throw new Error(m) }

export const paths = (dir) => ({ key: join(dir, 'license-private.pem'), ledger: join(dir, 'ledger.json'), issued: join(dir, 'issued') })
export const readLedger = (dir) => { const f = paths(dir).ledger; return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : { licenses: {} } }
const saveLedger = (dir, l) => { mkdirSync(dir, { recursive: true }); writeFileSync(paths(dir).ledger, JSON.stringify(l, null, 2)) }
export const packageMajor = () => { try { return parseInt(JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version.split('.')[0], 10) || 0 } catch { return 0 } }
export const newLid = () => { const a = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; const r = randomBytes(8); let s = 'L-'; for (let i = 0; i < 8; i++) s += a[r[i] % 31] + (i === 3 ? '-' : ''); return s }

/** The public key built into LeurCast (from src/main/licenseKey.ts, or another copy of that file), or null when it cannot be read. */
export function appPublicPem(file = APP_KEY_FILE) {
  if (!existsSync(file)) return null
  const m = /`(-----BEGIN PUBLIC KEY-----[\s\S]+?-----END PUBLIC KEY-----\n?)`/.exec(readFileSync(file, 'utf8'))
  return m ? m[1] : null
}

/** Whether the folder has a private key, and whether it matches the key built into LeurCast. */
export function keyStatus(dir, appPem = appPublicPem()) {
  const f = paths(dir).key
  if (!existsSync(f)) return { hasKey: false, matchesApp: null, file: f, keyId: null, appKeyId: appPem ? keyIdOf(appPem) : null }
  try {
    const pubKey = createPublicKey(createPrivateKey(readFileSync(f)))
    const keyId = keyIdOf(pubKey); const appKeyId = appPem ? keyIdOf(appPem) : null
    return { hasKey: true, matchesApp: appKeyId ? keyId === appKeyId : null, file: f, keyId, appKeyId }
  } catch { return { hasKey: true, matchesApp: false, file: f, broken: true, keyId: null, appKeyId: appPem ? keyIdOf(appPem) : null } }
}

/** A new signing key in `dir`; when `appKeyFile` is given, its public key is written into that copy of licenseKey.ts. */
export function keygen(dir, { force = false, appKeyFile = APP_KEY_FILE } = {}) {
  const f = paths(dir).key
  if (existsSync(f) && !force) fail(`${f} already exists. A new key makes every licence issued so far invalid in new builds. Use --force to replace it.`)
  const { publicKey, privateKey } = generateKeyPairSync('ed25519')
  mkdirSync(dir, { recursive: true })
  writeFileSync(f, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 })
  const pem = publicKey.export({ type: 'spki', format: 'pem' })
  if (appKeyFile && existsSync(appKeyFile)) writeFileSync(appKeyFile, readFileSync(appKeyFile, 'utf8').replace(/`-----BEGIN PUBLIC KEY-----[\s\S]+?-----END PUBLIC KEY-----\n?`/, '`' + pem + '`'))
  return { file: f, publicPem: pem, keyId: keyIdOf(pem), appUpdated: !!(appKeyFile && existsSync(appKeyFile)) }
}

/**
 * Round 103 (user: "Make LeurCast trust my own licence key"): writes the public key of a signing key you already have into
 * licenseKey.ts, so the app you build accepts the licences you sign with it. `source` is the folder that holds
 * license-private.pem, that file itself, or a public key file (.pem). The private key is only read here, never copied or
 * written anywhere. Licences signed with the key the app trusted before stop working in builds made after this.
 */
export function trustKey(source, { appKeyFile = APP_KEY_FILE } = {}) {
  if (!source) fail('Name the folder that holds license-private.pem, or the key file itself.')
  const src = resolve(String(source))
  if (!existsSync(src)) fail(`${src} does not exist.`)
  let file = src
  try { if (readdirSync(src)) file = join(src, 'license-private.pem') } catch { /* a file, not a folder */ }
  if (!existsSync(file)) fail(`There is no license-private.pem in ${src}.`)
  const text = readFileSync(file, 'utf8')
  let pub
  try { pub = /PRIVATE\x20KEY-----/.test(text) ? createPublicKey(createPrivateKey(text)) : createPublicKey(text) } catch { fail(`${file} is not a key file LeurCast can read.`) }
  if (pub.asymmetricKeyType !== 'ed25519') fail(`${file} is a ${pub.asymmetricKeyType} key; LeurCast licences use Ed25519 keys (made by "keygen" or the Licence Maker).`)
  const pem = pub.export({ type: 'spki', format: 'pem' }).toString()
  if (!existsSync(appKeyFile)) fail(`${appKeyFile} does not exist.`)
  const before = appPublicPem(appKeyFile)
  if (!before) fail(`${appKeyFile} has no public key to replace.`)
  const pattern = /`-----BEGIN PUBLIC KEY-----[\s\S]+?-----END PUBLIC KEY-----\n?`/
  writeFileSync(appKeyFile, readFileSync(appKeyFile, 'utf8').replace(pattern, '`' + pem + '`'))
  return { file, publicPem: pem, keyId: keyIdOf(pem), previousKeyId: keyIdOf(before), changed: keyIdOf(before) !== keyIdOf(pem) }
}

/** What a request code (CDREQ1.…) says: the computer's Hardware ID, the app version and the name typed in the app. */
export function parseRequest(code) {
  const m = /CDREQ1\.([A-Za-z0-9_-]+)/.exec(String(code ?? '').replace(/\s+/g, ''))
  if (!m) fail('That is not a request code (it starts with CDREQ1.)')
  let r
  try { r = JSON.parse(unb64(m[1])) } catch { fail('The request code is damaged. Ask for it again.') }
  if (!r || !HWID.test(r.device)) fail('The request code has no valid Hardware ID.')
  return { device: r.device, version: typeof r.version === 'string' ? r.version : '', name: typeof r.name === 'string' ? r.name.slice(0, 120) : '' }
}

/**
 * Signs a licence. `request` (CDREQ1.…) or `device` says which computer; `lid` adds the computer to an existing licence
 * (moving it, or another seat). Returns the licence text, the file written to issued/, and what it says.
 */
export function issue(dir, o) {
  const f = paths(dir).key
  if (!existsSync(f)) fail(`No private key at ${f}.`)
  const device = o.device && HWID.test(o.device) ? o.device : parseRequest(o.request ?? fail('A request code (or a Hardware ID) is needed.')).device
  const plan = o.plan === 'studio' ? 'studio' : o.plan === 'pro' ? 'pro' : fail('Choose Pro or Studio.')
  const name = String(o.name ?? '').trim().slice(0, 120) || fail('Type who the licence is for.')
  const major = o.major !== undefined && o.major !== '' && o.major !== null ? parseInt(o.major, 10) : Math.max(1, packageMajor())
  if (!(major >= 0 && major < 1000)) fail('The major version must be a number, such as 1.')
  if (o.expires && !/^\d{4}-\d{2}-\d{2}$/.test(o.expires)) fail('The end date must look like 2027-12-31.')
  const expiresAt = o.expires ? new Date(`${o.expires}T23:59:59Z`).toISOString() : null
  const seatsIn = o.seats !== undefined && o.seats !== '' && o.seats !== null ? parseInt(o.seats, 10) : null
  if (seatsIn !== null && !(seatsIn >= 1 && seatsIn <= 999)) fail('Seats must be from 1 to 999.')
  const l = readLedger(dir)
  const lid = o.lid || newLid()
  const existing = l.licenses[lid]
  if (o.lid && !existing && !o.allowNewLid) fail(`There is no licence ${lid} in the ledger.`)
  const rec = existing ?? { plan, name, seats: seatsIn ?? 1, major, expiresAt, devices: [], note: '' }
  if (existing && rec.plan !== plan) fail(`${lid} is a ${PLAN_TITLES[rec.plan]} licence. Choose ${rec.plan === 'pro' ? 'Pro' : 'Studio'}, or make a new licence.`)
  if (seatsIn !== null) rec.seats = seatsIn
  if (o.note !== undefined) rec.note = String(o.note).slice(0, 500)
  const active = rec.devices.filter((d) => !d.releasedAt)
  if (!active.some((d) => d.device === device) && active.length >= rec.seats) fail(`${lid} is already on ${active.length} of ${rec.seats} computer(s): ${active.map((d) => d.device).join(', ')}. Release one first, or add seats.`)
  const priv = createPrivateKey(readFileSync(f))
  const payload = { v: 1, lid, plan, name: rec.name, device, seats: rec.seats, major: rec.major, issuedAt: new Date().toISOString(), expiresAt: rec.expiresAt, kid: keyIdOf(createPublicKey(priv)) }
  const body = `CDLIC1.${b64(JSON.stringify(payload))}`
  const text = `${body}.${sign(null, Buffer.from(body), priv).toString('base64url')}`
  if (!active.some((d) => d.device === device)) rec.devices.push({ device, issuedAt: payload.issuedAt })
  l.licenses[lid] = rec
  saveLedger(dir, l)
  const file = join(paths(dir).issued, `${lid}-${device}.cdlic`)
  mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, text + '\n')
  const summary = `${PLAN_TITLES[plan]} for ${rec.name}, ${lid}, computer ${device}, covers ${rec.major}.x${rec.expiresAt ? `, until ${rec.expiresAt.slice(0, 10)}` : ''}`
  return { text, file, payload, summary }
}

/** Frees the seat of a computer the licence was removed from (its release code, CDREL1.…). */
export function release(dir, code) {
  const m = /CDREL1\.([A-Za-z0-9_-]+)/.exec(String(code ?? '').replace(/\s+/g, ''))
  if (!m) fail('That is not a release code (it starts with CDREL1.)')
  let r
  try { r = JSON.parse(unb64(m[1])) } catch { fail('The release code is damaged.') }
  const l = readLedger(dir); const rec = l.licenses[r.lid]
  if (!rec) fail(`There is no licence ${r.lid} in the ledger.`)
  const d = rec.devices.find((x) => x.device === r.device && !x.releasedAt)
  if (!d) fail(`${r.device} is not active on ${r.lid}.`)
  d.releasedAt = new Date().toISOString(); saveLedger(dir, l)
  const inUse = rec.devices.filter((x) => !x.releasedAt).length
  return { lid: r.lid, device: r.device, inUse, seats: rec.seats, summary: `Released ${r.device} from ${r.lid}. ${inUse} of ${rec.seats} seat(s) in use.` }
}

/** What a licence says, and whether it was signed with the key built into LeurCast. */
export function check(raw, appPem = appPublicPem()) {
  const m = /CDLIC1\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]{86})/.exec(String(raw ?? '').replace(/\s+/g, ''))
  if (!m) fail('No licence found (it starts with CDLIC1.)')
  let payload
  try { payload = JSON.parse(unb64(m[1])) } catch { fail('The licence is damaged.') }
  const genuine = appPem ? verify(null, Buffer.from(`CDLIC1.${m[1]}`), createPublicKey(appPem), Buffer.from(m[2], 'base64url')) : null
  return { payload, genuine, appKeyId: appPem ? keyIdOf(appPem) : null }
}

/** Every licence in the ledger, newest first. */
export function list(dir) {
  return Object.entries(readLedger(dir).licenses).map(([lid, r]) => ({
    lid, plan: r.plan, name: r.name, seats: r.seats, major: r.major, expiresAt: r.expiresAt, note: r.note ?? '',
    devices: r.devices, inUse: r.devices.filter((d) => !d.releasedAt).length,
    issuedAt: r.devices.reduce((a, d) => (d.issuedAt > a ? d.issuedAt : a), '')
  })).sort((a, b) => (a.issuedAt < b.issuedAt ? 1 : -1))
}

/** The last licence file written for a licence and computer, if it is still in issued/. */
export function issuedText(dir, lid, device) {
  const f = join(paths(dir).issued, `${lid}-${device}.cdlic`)
  return existsSync(f) ? readFileSync(f, 'utf8').trim() : null
}
export const issuedCount = (dir) => { try { return readdirSync(paths(dir).issued).filter((n) => n.endsWith('.cdlic')).length } catch { return 0 } }

// ---------- Round 56: online activation (tools/license-server) ----------

/** An activation key as the buyer types it: CDKEY-XXXX-XXXX-XXXX-XXXX (no 0/O, 1/I/L), about 98 bits. */
export const ACTIVATION_KEY = /^CDKEY(-[2-9A-HJKMNP-Z]{5}){4}$/
export const normaliseActivationKey = (s) => {
  // Spaces, dashes and case do not matter: "cdkey 23456 789ab …" and "CDKEY23456789AB…" are the same key.
  const t = String(s ?? '').toUpperCase().replace(/[^0-9A-Z]/g, '')
  return /^CDKEY[0-9A-Z]{20}$/.test(t) ? `CDKEY-${t.slice(5).match(/.{5}/g).join('-')}` : t
}
const keyHash = (key) => createHash('sha256').update(`cuedeck-activation-v1:${key}`).digest('hex')

/**
 * A purchase without a computer yet: the licence record (plan, seats, version, end date) and its activation key. Only a hash of
 * the key is kept in the ledger; the key itself is shown once, to send to the buyer (the shop's webhook does this).
 */
export function createPurchase(dir, o) {
  const plan = o.plan === 'studio' ? 'studio' : o.plan === 'pro' ? 'pro' : fail('Choose Pro or Studio.')
  const name = String(o.name ?? '').trim().slice(0, 120) || fail('Type who the licence is for.')
  const seats = o.seats === undefined || o.seats === null || o.seats === '' ? 1 : parseInt(o.seats, 10)
  if (!(seats >= 1 && seats <= 999)) fail('Seats must be from 1 to 999.')
  const major = o.major !== undefined && o.major !== '' && o.major !== null ? parseInt(o.major, 10) : Math.max(1, packageMajor())
  if (!(major >= 0 && major < 1000)) fail('The major version must be a number, such as 1.')
  if (o.expires && !/^\d{4}-\d{2}-\d{2}$/.test(o.expires)) fail('The end date must look like 2027-12-31.')
  const r = randomBytes(20)
  let key = 'CDKEY'
  for (let i = 0; i < 20; i++) key += (i % 5 === 0 ? '-' : '') + ID_ALPHABET[r[i] % 31]
  const l = readLedger(dir)
  const lid = newLid()
  l.licenses[lid] = { plan, name, seats, major, expiresAt: o.expires ? new Date(`${o.expires}T23:59:59Z`).toISOString() : null, devices: [], note: String(o.note ?? '').slice(0, 500), keyHash: keyHash(key), createdAt: new Date().toISOString() }
  saveLedger(dir, l)
  return { lid, activationKey: key, summary: `${PLAN_TITLES[plan]} for ${name}, ${lid}, ${seats} seat(s), covers ${major}.x` }
}

/** The licence an activation key belongs to, or null. */
export function findByActivationKey(dir, key) {
  const k = normaliseActivationKey(key)
  if (!ACTIVATION_KEY.test(k)) return null
  const h = keyHash(k)
  const hit = Object.entries(readLedger(dir).licenses).find(([, r]) => r.keyHash === h)
  return hit ? { lid: hit[0], rec: hit[1] } : null
}

/**
 * Activates a computer with an activation key: the same signed licence the manual route gives, for this Hardware ID. A computer
 * that already has a seat gets its licence again (a reinstall); a new one needs a free seat.
 */
export function activate(dir, key, device) {
  if (!HWID.test(String(device ?? ''))) fail('This computer did not send a valid Hardware ID.')
  const found = findByActivationKey(dir, key)
  if (!found) fail('That activation key is not known. Check it (it starts with CDKEY-), or contact the seller.')
  if (found.rec.revokedAt) fail('That licence has been withdrawn. Contact the seller.')
  return issue(dir, { lid: found.lid, device, plan: found.rec.plan, name: found.rec.name })
}

/**
 * Frees a seat online. The computer proves it held the licence by sending the licence itself (signed by us) with its release code;
 * both must name the same licence and computer.
 */
export function releaseOnline(dir, licenseText, releaseCodeText) {
  const k = paths(dir).key
  if (!existsSync(k)) fail('The server has no signing key.')
  const pub = createPublicKey(createPrivateKey(readFileSync(k)))
  const c = check(licenseText, pub.export({ type: 'spki', format: 'pem' }))
  if (!c.genuine) fail('That licence was not issued by this server.')
  const m = /CDREL1\.([A-Za-z0-9_-]+)/.exec(String(releaseCodeText ?? '').replace(/\s+/g, ''))
  if (!m) fail('That is not a release code (it starts with CDREL1.)')
  let r
  try { r = JSON.parse(unb64(m[1])) } catch { fail('The release code is damaged.') }
  if (r.lid !== c.payload.lid || r.device !== c.payload.device) fail('The release code is for another licence or computer.')
  return release(dir, releaseCodeText)
}
