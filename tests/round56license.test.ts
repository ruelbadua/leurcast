import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { createServer, type Server } from 'node:http'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// A signing key made for this test: the server signs with it and the app (licenseKey mocked) accepts it.
const k = vi.hoisted(() => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { generateKeyPairSync } = require('node:crypto') as typeof import('node:crypto')
  const p = generateKeyPairSync('ed25519')
  return { pub: p.publicKey.export({ type: 'spki', format: 'pem' }).toString(), priv: p.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString() }
})
vi.mock('electron', () => ({ app: { getVersion: () => '1.2.0', getPath: () => tmpdir() }, ipcMain: { handle: () => undefined }, dialog: {}, net: {}, BrowserWindow: {} }))
vi.mock('../src/main/log', () => ({ log: () => undefined }))
vi.mock('../src/main/licenseKey', () => ({ LICENSE_PUBLIC_KEY: k.pub }))
import { LicenseManager, licenseServer as appServer } from '../src/main/license'
import { isActivationKey, licenseServerBase, normaliseActivationKey } from '../src/shared/license'
// @ts-expect-error plain JavaScript tool
import { licenseServer, rateLimiter } from '../tools/license-server/server.mjs'
// @ts-expect-error plain JavaScript tool
import { createPurchase, readLedger } from '../tools/licenseCore.mjs'

const ADMIN = 'admin-token-for-this-test-0123456789'
let srv: Server
let base = ''
let dir = ''
const post = async (path: string, body: unknown, headers: Record<string, string> = {}) => {
  const r = await fetch(`${base}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) })
  return { status: r.status, json: await r.json() as Record<string, unknown> }
}
const poster = async (url: string, body: unknown) => { const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); return { ok: r.ok, status: r.status, json: await r.json() as unknown } }

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'cdsrv-'))
  writeFileSync(join(dir, 'license-private.pem'), k.priv, { mode: 0o600 })
  const handler = licenseServer({ dir, adminToken: ADMIN, perMinute: 1000 })
  srv = createServer((q, r) => void handler(q, r))
  await new Promise<void>((res) => srv.listen(0, '127.0.0.1', () => res()))
  base = `http://127.0.0.1:${(srv.address() as { port: number }).port}`
})
afterAll(() => { srv?.close() })

describe('Round 56: online licence server', () => {
  it('activation keys and server addresses', () => {
    expect(normaliseActivationKey(' cdkey 23456-789ab-cdefg-hjkmn ')).toBe('CDKEY-23456-789AB-CDEFG-HJKMN')
    expect(normaliseActivationKey('cdkey 23456 789ab cdefg hjkmn')).toBe('CDKEY-23456-789AB-CDEFG-HJKMN') // typed from a receipt
    expect(normaliseActivationKey('CDKEY23456789ABCDEFGHJKMN')).toBe('CDKEY-23456-789AB-CDEFG-HJKMN')
    expect(isActivationKey('CDKEY-23456-789AB-CDEFG-HJKMN')).toBe(true)
    expect(isActivationKey('CDKEY-23456-789AB-CDEFG-HJKM0')).toBe(false) // 0 is never used
    expect(licenseServerBase('https://licence.example.org/')).toBe('https://licence.example.org')
    expect(licenseServerBase('http://licence.example.org')).toBeNull() // plain http only to this computer
    expect(licenseServerBase('https://u:p@licence.example.org')).toBeNull()
    expect(licenseServerBase('http://127.0.0.1:8787')).toBe('http://127.0.0.1:8787')
    // the built-in address is empty, and a test address is used only in end-to-end runs
    expect(appServer({})).toBeNull()
    expect(appServer({ CUEDECK_LICENSE_SERVER: 'http://127.0.0.1:9' })).toBeNull()
    expect(appServer({ CUEDECK_E2E: '1', CUEDECK_LICENSE_SERVER: 'http://127.0.0.1:9' })).toBe('http://127.0.0.1:9')
    expect(appServer({ CUEDECK_E2E: '1', CUEDECK_LICENSE_SERVER: 'http://10.0.0.5:9' })).toBeNull()
  })

  it('a purchase from the shop, activation, the seat limit, giving a seat back and moving', async () => {
    expect((await fetch(`${base}/v1/health`).then((r) => r.json()) as { ok: boolean }).ok).toBe(true)
    expect((await post('/v1/purchases', { plan: 'pro', name: 'Grace Church' })).status).toBe(401)
    expect((await post('/v1/purchases', { plan: 'pro', name: 'Grace Church' }, { authorization: 'Bearer wrong-token-wrong-token-wrong' })).status).toBe(401)
    const p = await post('/v1/purchases', { plan: 'pro', name: 'Grace Church', seats: 1, major: 1 }, { authorization: `Bearer ${ADMIN}` })
    expect(p.status).toBe(200)
    const key = p.json.activationKey as string
    expect(isActivationKey(key)).toBe(true)
    // only a hash of the key is kept
    expect(readFileSync(join(dir, 'ledger.json'), 'utf8')).not.toContain(key)

    const a = await post('/v1/activate', { key: key.toLowerCase(), device: '2345-6789-ABCD-EFGH' })
    expect(a.status).toBe(200)
    expect(String(a.json.license)).toMatch(/^CDLIC1\./)
    // the same computer again (a reinstall) is fine; a second one is not, on one seat
    expect((await post('/v1/activate', { key, device: '2345-6789-ABCD-EFGH' })).status).toBe(200)
    const second = await post('/v1/activate', { key, device: '3456-789A-BCDE-FGHJ' })
    expect(second.status).toBe(400)
    expect(String(second.json.error)).toMatch(/already on 1 of 1/)
    expect((await post('/v1/activate', { key: 'CDKEY-22222-22222-22222-22222', device: '2345-6789-ABCD-EFGH' })).json.error).toMatch(/not known/)
    expect((await post('/v1/activate', { key, device: 'nope' })).json.error).toMatch(/Hardware ID/)
    expect((await post('/v1/activate', 'not json')).status).toBe(400)
    expect((await post('/v1/activate', 'x'.repeat(20000))).status).toBe(413)
  })

  it('the app activates online, refuses what is wrong, and gives its seat back when the licence is removed', async () => {
    const { activationKey } = createPurchase(dir, { plan: 'studio', name: 'Hope Chapel', seats: 1, major: 1 }) as { activationKey: string; lid: string }
    const lm = new LicenseManager(() => undefined, mkdtempSync(join(tmpdir(), 'cdapp-')), Date.now(), base, poster)
    expect(lm.get().online).toBe(true)
    await expect(lm.activateOnline('hello')).rejects.toThrow(/not an activation key/)
    await expect(lm.activateOnline('CDKEY-22222-22222-22222-22222')).rejects.toThrow(/not known/)
    const st = await lm.activateOnline(activationKey)
    expect(st.status).toBe('licensed')
    expect(st.plan).toBe('studio')

    // a second computer cannot until the first gives the seat back
    // (temp profiles on this machine share its Hardware ID, so the second computer is played by a different ID)
    const otherDevice = '3456-789A-BCDE-FGHJ'
    const tryOther = () => poster(`${base}/v1/activate`, { key: activationKey, device: otherDevice })
    expect((await tryOther()).ok).toBe(false)
    const r = await lm.remove()
    expect(r.releasedOnline).toBe(true)
    expect(r.state.status).not.toBe('licensed')
    expect((await tryOther()).ok).toBe(true)

    // releasing needs the licence this server signed, for the same licence and computer
    const lid = Object.entries(readLedger(dir).licenses as Record<string, { name: string }>).find(([, v]) => v.name === 'Hope Chapel')![0]
    const bad = await post('/v1/release', { license: 'CDLIC1.abc.def', code: `CDREL1.${Buffer.from(JSON.stringify({ v: 1, lid, device: otherDevice })).toString('base64url')}` })
    expect(bad.status).toBe(400)
  })

  it('a copy without a server never offers or tries online activation', async () => {
    const lm = new LicenseManager(() => undefined, mkdtempSync(join(tmpdir(), 'cdapp-')), Date.now(), null, async () => { throw new Error('must not be called') })
    expect(lm.get().online).toBe(false)
    await expect(lm.activateOnline('CDKEY-23456-789AB-CDEFG-HJKMN')).rejects.toThrow(/no licence server/)
  })

  it('limits tries per address, and the server refuses to start without a key', () => {
    let t = 0
    const allow = rateLimiter(3, () => t)
    expect([allow('a'), allow('a'), allow('a'), allow('a'), allow('b')]).toEqual([true, true, true, false, true])
    t += 60_000
    expect(allow('a')).toBe(true)
    expect(() => licenseServer({ dir: mkdtempSync(join(tmpdir(), 'cdnokey-')) })).toThrow(/No signing key/)
  })
})
