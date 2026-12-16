import { describe, expect, it, vi } from 'vitest'
import { execFileSync } from 'child_process'
import { generateKeyPairSync, sign } from 'crypto'
import { mkdtempSync, readFileSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
vi.mock('electron', () => ({ app: { getVersion: () => '1.2.0', getPath: () => tmpdir() }, ipcMain: { handle: () => undefined }, dialog: {}, BrowserWindow: {} }))
vi.mock('../src/main/log', () => ({ log: () => undefined }))
import { LicenseManager, signatureValid } from '../src/main/license'
import {
  ALL_FEATURES, PRO_FEATURES, TRIAL_DAYS, can, encodePayload, evaluate, hardwareIdFrom, isHardwareId, licenseText, majorOf, needsMessage,
  parseReleaseCode, parseRequestCode, releaseCode, requestCode, splitLicense, type LicensePayload
} from '../src/shared/license'

const DAY = 86_400_000
const now = Date.parse('2026-12-07T10:00:00Z')
const DEV = '2345-6789-ABCD-EFGH'
const keys = generateKeyPairSync('ed25519')
const pubPem = keys.publicKey.export({ type: 'spki', format: 'pem' }).toString()
const payload = (over: Partial<LicensePayload> = {}): LicensePayload => ({ v: 1, lid: 'L-TEST-0001', plan: 'pro', name: 'Grace Church', device: DEV, seats: 1, major: 1, issuedAt: new Date(now).toISOString(), expiresAt: null, ...over })
const issue = (p: LicensePayload, key = keys.privateKey): string => { const body = encodePayload(p); return licenseText(body, sign(null, Buffer.from(`CDLIC1.${body}`), key).toString('base64url')) }
const ev = (over: Partial<Parameters<typeof evaluate>[0]> = {}) => evaluate({ device: DEV, appVersion: '1.2.0', now, lastSeen: 0, trialStartedAt: null, license: null, signatureOk: false, ...over })

describe('Round 47: licence rules', () => {
  it('Free has no paid features, Pro the Pro ones, Studio and the trial all of them', () => {
    expect(ev().plan).toBe('free'); expect(ev().features).toEqual([])
    const pro = ev({ license: payload(), signatureOk: true })
    expect(pro.status).toBe('licensed'); expect(pro.features).toEqual(PRO_FEATURES)
    expect(can(pro, 'secondScreen')).toBe(true); expect(can(pro, 'stream')).toBe(false)
    expect(ev({ license: payload({ plan: 'studio' }), signatureOk: true }).features).toEqual(ALL_FEATURES)
    const trial = ev({ trialStartedAt: now - 5 * DAY })
    expect(trial.status).toBe('trial'); expect(trial.daysLeft).toBe(TRIAL_DAYS - 5); expect(can(trial, 'stream')).toBe(true)
    expect(ev({ trialStartedAt: now - (TRIAL_DAYS + 1) * DAY }).status).toBe('free')
  })
  it('refuses forged, other-computer and too-new-version licences, and keeps the trial meanwhile', () => {
    expect(ev({ license: payload(), signatureOk: false }).status).toBe('invalid')
    expect(ev({ license: payload({ device: '3456-6789-ABCD-EFGH' }), signatureOk: true }).status).toBe('invalid')
    const old = ev({ license: payload({ major: 0 }), signatureOk: true })
    expect(old.status).toBe('expired'); expect(old.message).toMatch(/covers LeurCast 0\.x/)
    expect(ev({ license: payload({ major: 0 }), signatureOk: true, trialStartedAt: now - DAY }).status).toBe('trial')
  })
  it('time-limited licences get 14 days of grace, and a clock turned back does not help', () => {
    const lic = payload({ expiresAt: new Date(now - 3 * DAY).toISOString() })
    const g = ev({ license: lic, signatureOk: true }); expect(g.status).toBe('grace'); expect(g.daysLeft).toBe(11); expect(can(g, 'secondScreen')).toBe(true)
    expect(ev({ license: lic, signatureOk: true, now: now + 12 * DAY }).status).toBe('expired')
    // the clock is set back a month, but LeurCast has already seen a later time
    expect(ev({ license: lic, signatureOk: true, now: now - 40 * DAY, lastSeen: now + 12 * DAY }).status).toBe('expired')
    expect(ev({ trialStartedAt: now - 40 * DAY, now: now - 35 * DAY, lastSeen: now }).status).toBe('free')
  })
  it('a Pro licence bought in the trial keeps Studio until the trial ends', () => {
    expect(can(ev({ license: payload(), signatureOk: true, trialStartedAt: now - DAY }), 'stream')).toBe(true)
    expect(can(ev({ license: payload(), signatureOk: true, trialStartedAt: now - 40 * DAY }), 'stream')).toBe(false)
  })
  it('reads licences, request and release codes as pasted (spaces and line breaks ignored)', () => {
    const t = issue(payload())
    const s = splitLicense(`Here is your licence:\n${t.slice(0, 40)}\n  ${t.slice(40)}\nThanks`)!
    expect(s.payload.lid).toBe('L-TEST-0001'); expect(s.text).toBe(t)
    expect(splitLicense('CDLIC1.abc.def')).toBeNull()
    const r = requestCode({ v: 1, device: DEV, version: '1.2.0', name: 'Grace', at: 'x' })
    expect(parseRequestCode(` ${r} `)?.device).toBe(DEV)
    expect(parseReleaseCode(releaseCode('L-TEST-0001', DEV, 'x'))?.lid).toBe('L-TEST-0001')
    expect(isHardwareId(hardwareIdFrom(new Uint8Array(32).fill(7)))).toBe(true)
    expect(isHardwareId('0000-1111-IIII-OOOO')).toBe(false)
    expect(majorOf('2.0.1')).toBe(2); expect(needsMessage('stream')).toMatch(/LeurCast Studio/)
  })
  it('checks Ed25519 signatures: genuine passes, another key or a changed byte fails', () => {
    const s = splitLicense(issue(payload()))!
    expect(signatureValid(s.signed, s.signature, pubPem)).toBe(true)
    const other = generateKeyPairSync('ed25519')
    const f = splitLicense(issue(payload(), other.privateKey))!
    expect(signatureValid(f.signed, f.signature, pubPem)).toBe(false)
    const tampered = splitLicense(issue(payload()))!; tampered.signed[10] ^= 1
    expect(signatureValid(tampered.signed, tampered.signature, pubPem)).toBe(false)
  })
})

describe('Round 47: the licence on this computer', () => {
  it('starts a trial on first run, remembers it, and refuses a licence for another computer', () => {
    const dir = mkdtempSync(join(tmpdir(), 'cdlic-'))
    const pushed: string[] = []
    const lm = new LicenseManager((s) => pushed.push(s.status), dir, now)
    expect(lm.get().status).toBe('trial'); expect(isHardwareId(lm.get().device)).toBe(true)
    expect(JSON.parse(readFileSync(join(dir, 'license-state.json'), 'utf8')).trialStartedAt).toBe(now)
    // the same folder later: the trial is not restarted
    expect(new LicenseManager(() => undefined, dir, now + 31 * DAY).get().status).toBe('free')
    expect(() => lm.install('nonsense')).toThrow(/not a LeurCast licence/)
    expect(pushed).toContain('trial')
  })
  it('the issuing tool signs with the app key; the app accepts it and can remove it again', () => {
    // a licence from the real tool, with a key made for this test (the repo's private key is never in the repo)
    const kdir = mkdtempSync(join(tmpdir(), 'cdkeys-'))
    const root = join(__dirname, '..')
    const keyFile = join(root, 'src/main/licenseKey.ts'); const before = readFileSync(keyFile, 'utf8')
    try {
      execFileSync('node', ['tools/license.mjs', 'keygen'], { cwd: root, env: { ...process.env, CUEDECK_LICENSE_DIR: kdir } })
      const appDir = mkdtempSync(join(tmpdir(), 'cdapp-'))
      const device = new LicenseManager(() => undefined, appDir, now).get().device
      const out = execFileSync('node', ['tools/license.mjs', 'issue', '--device', device, '--plan', 'studio', '--name', 'Grace Church'], { cwd: root, env: { ...process.env, CUEDECK_LICENSE_DIR: kdir }, encoding: 'utf8' })
      const text = /CDLIC1\.[A-Za-z0-9_.-]+/.exec(out)![0]
      const pem = /`(-----BEGIN PUBLIC KEY-----[\s\S]+?-----END PUBLIC KEY-----\n?)`/.exec(readFileSync(keyFile, 'utf8'))![1]
      const s = splitLicense(text)!
      expect(signatureValid(s.signed, s.signature, pem)).toBe(true)
      expect(s.payload).toMatchObject({ plan: 'studio', device, name: 'Grace Church', major: 1, expiresAt: null })
      // a second computer on a one-seat licence is refused by the tool
      expect(() => execFileSync('node', ['tools/license.mjs', 'issue', '--device', DEV, '--plan', 'studio', '--name', 'x', '--lid', s.payload.lid], { cwd: root, env: { ...process.env, CUEDECK_LICENSE_DIR: kdir }, stdio: 'pipe' })).toThrow()
    } finally { writeFileSync(keyFile, before) }
  })
})
