import { describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { vi } from 'vitest'
vi.mock('electron', () => ({ app: { getVersion: () => '1.0.0', getPath: () => tmpdir() }, ipcMain: { handle: () => undefined }, dialog: {}, BrowserWindow: {} }))
vi.mock('../src/main/log', () => ({ log: () => undefined }))
import { CONTACT_EMAIL, DEVELOPER_URL, PROJECT_URL, PRICES, contactUrl, orderMail, supportMail } from '../src/shared/contact'

describe('Round 48: ordering and support links', () => {
  it('has the prices and the address', () => {
    expect(PRICES).toEqual({ pro: { regular: 25, sale: 20 }, studio: { regular: 30, sale: 25 } })
    expect(CONTACT_EMAIL).toBe('itpro.bhadz@gmail.com')
  })
  it('fills the order e-mail with plan, price and request code', () => {
    const m = orderMail('studio', 'CDREQ1.abcdefghij', 'Grace Church')
    expect(m.subject).toBe('Order LeurCast Studio licence')
    expect(m.body).toContain('$25, discounted from $30')
    expect(m.body).toContain('CDREQ1.abcdefghij'); expect(m.body).toContain('Grace Church')
    expect(orderMail('pro', 'junk', '').body).not.toContain('junk')
  })
  it('builds only links to the developer or PayPal', () => {
    const app = contactUrl({ kind: 'order', plan: 'pro', via: 'app', requestCode: 'CDREQ1.abcdefghij', name: 'x' })!
    expect(app.startsWith(`mailto:${CONTACT_EMAIL}?subject=`)).toBe(true)
    const gm = contactUrl({ kind: 'support', via: 'gmail' })!
    expect(gm.startsWith('https://mail.google.com/mail/?view=cm')).toBe(true)
    expect(decodeURIComponent(gm)).toContain(`to=${CONTACT_EMAIL}`)
    expect(contactUrl({ kind: 'site', site: 'project' })).toBe('https://leurcast.badua.uk/')
    expect(contactUrl({ kind: 'site', site: 'buy' })).toBe(PROJECT_URL)
    expect(contactUrl({ kind: 'site', site: 'developer' })).toBe(DEVELOPER_URL)
    expect(DEVELOPER_URL).toBe('https://ruel.badua.uk/')
    expect(supportMail().subject).toBe('Supporting LeurCast')
    for (const bad of [null, 'x', { kind: 'open', url: 'https://evil' }, { kind: 'paypal', amount: 5 }, { kind: 'site', site: 'https://evil' }, { kind: 'site', url: PROJECT_URL }, { kind: 'order', plan: 'gold', via: 'app', requestCode: '', name: '' }, { kind: 'support', via: 'web', amount: null }])
      expect(contactUrl(bad)).toBeNull()
  })
})

describe('Round 48: licence maker core', () => {
  it('issues, refuses a second computer, releases and moves', async () => {
    // @ts-expect-error plain JS module
    const core = await import('../tools/licenseCore.mjs')
    const dir = mkdtempSync(join(tmpdir(), 'cdlic-'))
    try {
      expect(core.keyStatus(dir).hasKey).toBe(false)
      core.keygen(dir, { appKeyFile: null })
      const pem = core.keyStatus(dir)
      expect(pem.hasKey).toBe(true)
      const req = (device: string) => 'CDREQ1.' + Buffer.from(JSON.stringify({ v: 1, device, version: '1.2.0', name: 'Grace' })).toString('base64url')
      expect(core.parseRequest(req('7KQ3-M9XP-4RTW-2HNB'))).toEqual({ device: '7KQ3-M9XP-4RTW-2HNB', version: '1.2.0', name: 'Grace' })
      expect(() => core.parseRequest('hello')).toThrow(/request code/)
      const a = core.issue(dir, { request: req('7KQ3-M9XP-4RTW-2HNB'), plan: 'pro', name: 'Grace', note: 'Paid $20' })
      expect(a.payload).toMatchObject({ plan: 'pro', seats: 1, device: '7KQ3-M9XP-4RTW-2HNB' })
      expect(() => core.issue(dir, { request: req('2345-6789-ABCD-EFGH'), plan: 'pro', name: 'Grace', lid: a.payload.lid })).toThrow(/1 of 1/)
      expect(() => core.issue(dir, { request: req('2345-6789-ABCD-EFGH'), plan: 'studio', name: 'Grace', lid: a.payload.lid })).toThrow(/Pro licence/)
      expect(() => core.issue(dir, { request: req('2345-6789-ABCD-EFGH'), plan: 'pro', name: 'Grace', lid: 'L-NONE-XXXX' })).toThrow(/no licence/)
      const rel = 'CDREL1.' + Buffer.from(JSON.stringify({ v: 1, lid: a.payload.lid, device: '7KQ3-M9XP-4RTW-2HNB' })).toString('base64url')
      expect(core.release(dir, rel).inUse).toBe(0)
      const b = core.issue(dir, { request: req('2345-6789-ABCD-EFGH'), plan: 'pro', name: 'ignored', lid: a.payload.lid })
      expect(b.payload).toMatchObject({ lid: a.payload.lid, name: 'Grace', device: '2345-6789-ABCD-EFGH' })
      const [row] = core.list(dir)
      expect(row).toMatchObject({ lid: a.payload.lid, inUse: 1, note: 'Paid $20' })
      expect(core.issuedText(dir, b.payload.lid, b.payload.device)).toBe(b.text)
      // signed with this folder's key, not LeurCast's built-in key
      const { createPublicKey, createPrivateKey } = await import('crypto')
      const { readFileSync } = await import('fs')
      const pub = createPublicKey(createPrivateKey(readFileSync(pem.file))).export({ type: 'spki', format: 'pem' }) as string
      expect(core.check(b.text, pub).genuine).toBe(true)
      expect(core.check(b.text).genuine).toBe(false)
      const st = core.keyStatus(dir)
      expect(st.broken).toBeUndefined(); expect(st.matchesApp).toBe(false)
      expect(core.keyStatus(dir, pub)).toMatchObject({ matchesApp: true, keyId: core.keyIdOf(pub), appKeyId: core.keyIdOf(pub) })
      expect(b.payload.kid).toBe(core.keyIdOf(pub))
    } finally { rmSync(dir, { recursive: true, force: true }) }
  })
})

describe('Round 49: signing key IDs', () => {
  it('LeurCast and the Licence Maker give the same key ID, and a licence from another key is named as such', async () => {
    const { generateKeyPairSync, sign } = await import('crypto')
    const { keyIdOf: appKeyId } = await import('../src/main/license')
    // @ts-expect-error plain JS module
    const core = await import('../tools/licenseCore.mjs')
    const { publicKey, privateKey } = generateKeyPairSync('ed25519')
    const pem = publicKey.export({ type: 'spki', format: 'pem' }) as string
    expect(appKeyId(pem)).toBe(core.keyIdOf(pem))
    expect(appKeyId(pem)).toMatch(/^K-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/)
    expect(appKeyId()).toBe(core.keyIdOf(core.appPublicPem()))
    const { isLicensePayload } = await import('../src/shared/license')
    const p = { v: 1, lid: 'L-AAAA-BBBB', plan: 'pro', name: 'x', device: '7KQ3-M9XP-4RTW-2HNB', seats: 1, major: 1, issuedAt: new Date().toISOString(), expiresAt: null }
    expect(isLicensePayload({ ...p, kid: appKeyId(pem) })).toBe(true)
    expect(isLicensePayload({ ...p, kid: 'nonsense' })).toBe(false)
    void sign; void privateKey
  })
})

describe('Round 49: LeurCast names the key a refused licence was made with', () => {
  it('explains a licence from another signing key', async () => {
    const { mkdtempSync } = await import('fs')
    const { LicenseManager, KEY_ID } = await import('../src/main/license')
    // @ts-expect-error plain JS module
    const core = await import('../tools/licenseCore.mjs')
    const kd = mkdtempSync(join(tmpdir(), 'cdk-')); const ud = mkdtempSync(join(tmpdir(), 'cdu-'))
    try {
      const k = core.keygen(kd, { appKeyFile: null })
      const lic = core.issue(kd, { device: '7KQ3-M9XP-4RTW-2HNB', plan: 'studio', name: 'YFAN' })
      const lm = new LicenseManager(() => undefined, ud)
      expect(lm.refresh().keyId).toBe(KEY_ID)
      expect(() => lm.install(lic.text)).toThrow(new RegExp(`made with signing key ${k.keyId}, but this copy of LeurCast accepts licences from key ${KEY_ID}`))
      const old = lic.text.replace(/^CDLIC1\.([^.]+)/, (_: string, b: string) => `CDLIC1.${Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(b, 'base64url').toString()), kid: undefined })).toString('base64url')}`)
      expect(() => lm.install(old)).toThrow(new RegExp(`does not match key ${KEY_ID}`))
    } finally { rmSync(kd, { recursive: true, force: true }); rmSync(ud, { recursive: true, force: true }) }
  })
})
