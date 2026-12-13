#!/usr/bin/env node
/**
 * Round 56: LeurCast's online licence server. It replaces the manual "send me your request code" step: a buyer types the activation
 * key from their receipt in LeurCast (Settings › Licence › Activate online), and the server signs a licence for that computer at
 * once, within the purchase's seats. A computer can also give its seat back online, to move the licence to another one.
 *
 * No dependencies (Node 22+). It uses the same signing key and ledger as tools/license.mjs and the Licence Maker
 * (CUEDECK_LICENSE_DIR, default keys/), so licences issued by hand and online share one list.
 *
 *   CUEDECK_LICENSE_DIR=/srv/cuedeck-keys CUEDECK_ADMIN_TOKEN=<long random> node tools/license-server/server.mjs --port 8787
 *
 * Put it behind HTTPS (a reverse proxy such as Caddy or nginx); it speaks plain HTTP on 127.0.0.1 unless --host says otherwise.
 *
 *   POST /v1/activate   {"key":"CDKEY-…","device":"XXXX-XXXX-XXXX-XXXX"}     → {"license":"CDLIC1…","summary":"…"}
 *   POST /v1/release    {"license":"CDLIC1…","code":"CDREL1…"}                → {"summary":"…","inUse":n,"seats":n}
 *   POST /v1/purchases  (Authorization: Bearer <admin token>) {"plan":"pro","name":"…","seats":1,"major":1,"expires":null}
 *                                                                              → {"lid":"L-…","activationKey":"CDKEY-…"}
 *   GET  /v1/health                                                            → {"ok":true,"keyId":"K-…"}
 *
 * /v1/purchases is for the shop (its order webhook, or a person with the admin token). Every answer is JSON; errors are
 * {"error":"plain words"} with 400 (a request problem), 401, 404, 413, 429 or 500.
 */
import { createServer } from 'node:http'
import { createPrivateKey, createPublicKey, timingSafeEqual } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { DEFAULT_DIR, activate, createPurchase, keyIdOf, paths, releaseOnline } from '../licenseCore.mjs'

const MAX_BODY = 16 * 1024
const WINDOW_MS = 60_000

/** A small fixed-window limit per client address: enough to stop guessing activation keys, never in a real buyer's way. */
export function rateLimiter(perMinute, now = () => Date.now()) {
  const seen = new Map()
  return (who) => {
    const t = now()
    const e = seen.get(who)
    if (!e || t - e.start >= WINDOW_MS) { seen.set(who, { start: t, n: 1 }); if (seen.size > 10_000) seen.clear(); return true }
    e.n++
    return e.n <= perMinute
  }
}

const sameSecret = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b))
  return x.length === y.length && x.length >= 24 && timingSafeEqual(x, y)
}

/**
 * The request handler, separate from listening so tests can run it on any port. `dir` holds the key and the ledger; `adminToken`
 * enables /v1/purchases (empty = turned off); `trustProxy` reads the client address from X-Forwarded-For (behind a reverse proxy).
 */
export function licenseServer({ dir = DEFAULT_DIR, adminToken = '', trustProxy = false, perMinute = 20, now } = {}) {
  if (!existsSync(paths(dir).key)) throw new Error(`No signing key at ${paths(dir).key}. Make one with: node tools/license.mjs keygen`)
  const keyId = keyIdOf(createPublicKey(createPrivateKey(readFileSync(paths(dir).key))))
  const allow = rateLimiter(perMinute, now)
  const send = (res, status, body) => {
    const text = JSON.stringify(body)
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'content-length': Buffer.byteLength(text) })
    res.end(text)
  }
  const readJson = (req) => new Promise((resolve, reject) => {
    if (!/^application\/json\b/i.test(req.headers['content-type'] ?? '')) { reject(Object.assign(new Error('Send JSON (Content-Type: application/json).'), { status: 400 })); return }
    const tooBig = () => Object.assign(new Error('The request is too large.'), { status: 413 })
    if (Number(req.headers['content-length'] ?? 0) > MAX_BODY) { req.resume(); reject(tooBig()); return }
    let size = 0; let over = false; const parts = []
    // Past the limit the rest is read and dropped (not kept), so the 413 answer still reaches the client.
    req.on('data', (c) => { size += c.length; if (size > MAX_BODY) { if (!over) { over = true; parts.length = 0; reject(tooBig()) } } else parts.push(c) })
    req.on('end', () => { if (over) return; try { const v = JSON.parse(Buffer.concat(parts).toString('utf8')); if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('x'); resolve(v) } catch { reject(Object.assign(new Error('The request is not valid JSON.'), { status: 400 })) } })
    req.on('error', reject)
  })
  return async (req, res) => {
    const who = trustProxy ? String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim() || req.socket.remoteAddress : req.socket.remoteAddress
    const url = new URL(req.url ?? '/', 'http://x')
    try {
      if (req.method === 'GET' && url.pathname === '/v1/health') return send(res, 200, { ok: true, keyId })
      if (req.method !== 'POST' || !['/v1/activate', '/v1/release', '/v1/purchases'].includes(url.pathname)) return send(res, 404, { error: 'Not found.' })
      if (!allow(who ?? '?')) return send(res, 429, { error: 'Too many tries. Wait a minute and try again.' })
      if (url.pathname === '/v1/purchases') {
        const auth = /^Bearer (.+)$/.exec(String(req.headers.authorization ?? ''))?.[1] ?? ''
        if (!adminToken || !sameSecret(auth, adminToken)) return send(res, 401, { error: 'Not allowed.' })
        const b = await readJson(req)
        const p = createPurchase(dir, { plan: b.plan, name: b.name, seats: b.seats, major: b.major, expires: b.expires ?? null, note: b.note })
        return send(res, 200, p)
      }
      const b = await readJson(req)
      if (url.pathname === '/v1/activate') {
        const r = activate(dir, b.key, b.device)
        return send(res, 200, { license: r.text, summary: r.summary })
      }
      const r = releaseOnline(dir, b.license, b.code)
      return send(res, 200, { summary: r.summary, inUse: r.inUse, seats: r.seats })
    } catch (e) {
      const status = typeof e?.status === 'number' ? e.status : 400
      return send(res, status, { error: e instanceof Error ? e.message.slice(0, 300) : 'Something went wrong.' })
    }
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d }
  const port = Number(arg('port', process.env.PORT ?? 8787))
  const host = arg('host', '127.0.0.1')
  const handler = licenseServer({ dir: process.env.CUEDECK_LICENSE_DIR || DEFAULT_DIR, adminToken: process.env.CUEDECK_ADMIN_TOKEN ?? '', trustProxy: process.argv.includes('--trust-proxy') })
  createServer((q, r) => void handler(q, r)).listen(port, host, () => console.log(`LeurCast licence server on http://${host}:${port}`))
}
