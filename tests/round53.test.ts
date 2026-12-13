import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { signingPlan, explain } from '../scripts/signing.mjs'
import { smokeTarget, smokeText, smokeVerdict, type SmokeCheck } from '../src/shared/smokeTest'

const AZURE = {
  AZURE_TENANT_ID: 't', AZURE_CLIENT_ID: 'c', AZURE_CLIENT_SECRET: 's', AZURE_SIGNING_ENDPOINT: 'https://eus.codesigning.azure.net/',
  AZURE_SIGNING_ACCOUNT: 'cuedeck', AZURE_SIGNING_PROFILE: 'public-trust', WIN_PUBLISHER_NAME: 'Ruel Badua'
}

describe('Round 53: code signing plan', () => {
  it('signs nothing without secrets, and says so', () => {
    const p = signingPlan({})
    expect(p).toEqual({ mode: 'none', args: [], missing: [], problems: [] })
    expect(explain(p)).toContain('SmartScreen')
  })
  it('uses Azure Trusted Signing when it is fully set up, and checks updates against the publisher', () => {
    const p = signingPlan(AZURE)
    expect(p.mode).toBe('azure')
    expect(p.args).toContain('-c.win.azureSignOptions.endpoint=https://eus.codesigning.azure.net')
    expect(p.args).toContain('-c.win.azureSignOptions.publisherName=Ruel Badua')
    expect(p.args).toContain('-c.win.verifyUpdateCodeSignature=true')
    expect(p.args.join(' ')).not.toContain('AZURE_CLIENT_SECRET')
    expect(p.args.join(' ')).not.toMatch(/=s\b/) // no secret value on the command line
  })
  it('reports a half-done Azure set-up instead of shipping unsigned silently', () => {
    const p = signingPlan({ ...AZURE, AZURE_SIGNING_PROFILE: '' })
    expect(p.mode).toBe('none')
    expect(p.missing).toEqual(['AZURE_SIGNING_PROFILE'])
    expect(explain(p)).toContain('missing AZURE_SIGNING_PROFILE')
  })
  it('refuses odd endpoints and values that could change the command line', () => {
    expect(signingPlan({ ...AZURE, AZURE_SIGNING_ENDPOINT: 'https://evil.example.com' }).mode).toBe('none')
    expect(signingPlan({ ...AZURE, WIN_PUBLISHER_NAME: 'x" --config.evil=1' }).mode).toBe('none')
  })
  it('uses a certificate file through CSC_LINK, never putting it or its password on the command line', () => {
    const p = signingPlan({ CSC_LINK: 'MIIK...base64', CSC_KEY_PASSWORD: 'pw', WIN_PUBLISHER_NAME: 'Ruel Badua' })
    expect(p.mode).toBe('certificate')
    expect(p.args).toEqual(['-c.win.signtoolOptions.publisherName=Ruel Badua', '-c.win.verifyUpdateCodeSignature=true'])
    expect(signingPlan({ CSC_LINK: 'x' }).missing).toEqual(['CSC_KEY_PASSWORD', 'WIN_PUBLISHER_NAME'])
  })
})

describe('Round 53: smoke test on the target computer', () => {
  const app = { version: '1.0.0', packaged: true, platform: 'win32', arch: 'x64', electron: '45.6.1', node: '24', sqlite: '3.54.1' }
  const c = (ok: boolean, required: boolean): SmokeCheck => ({ name: 'n', ok, detail: 'd', required })
  it('passes when every required check passes; optional ones only warn', () => {
    expect(smokeVerdict(app, [c(true, true), c(false, false)]).ok).toBe(true)
    expect(smokeVerdict(app, [c(true, true), c(false, true)]).ok).toBe(false)
    expect(smokeVerdict(app, []).ok).toBe(false)
    expect(smokeText(smokeVerdict(app, [c(true, true), c(false, false)]))).toMatch(/PASS[\s\S]*ok {3}n[\s\S]*warn n/)
  })
  it('writes its report only to a .json file named on the command line', () => {
    expect(smokeTarget(['LeurCast.exe'])).toBeNull()
    expect(smokeTarget(['x', '--smoke-test=C:\\temp\\smoke.json'])).toBe('C:\\temp\\smoke.json')
    expect(smokeTarget(['x', '--smoke-test="C:\\a b\\r.json"'])).toBe('C:\\a b\\r.json')
    expect(smokeTarget(['x', '--smoke-test=C:\\Windows\\win.ini'])).toBeNull()
  })
})

describe('Round 53: build settings', () => {
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
  it('pins patched versions of the packaging tools’ dependencies', () => {
    expect(pkg.overrides.tar).toBe('^8.1.5')
    expect(pkg.overrides['@electron/asar']).toBe('^4.3.4')
    expect(pkg.overrides.rimraf.glob).toBe('^14.0.8')
  })
  it('seals the Licence Maker like LeurCast', () => {
    const src = readFileSync('tools/license-maker/build.mjs', 'utf8')
    for (const f of ['runAsNode: false', 'enableNodeOptionsEnvironmentVariable: false', 'enableNodeCliInspectArguments: false', 'enableEmbeddedAsarIntegrityValidation: true', 'onlyLoadAppFromAsar: true']) expect(src).toContain(f)
  })
})

describe('Round 53: Windows workflows', () => {
  const ci = readFileSync('.github/workflows/windows.yml', 'utf8')
  const rel = readFileSync('.github/workflows/release.yml', 'utf8')
  it('builds on Windows and runs the packaged checks, install and Licence Maker included', () => {
    expect(ci).toContain('runs-on: windows-latest')
    expect(ci).toContain('node scripts/check-packaged.mjs')
    expect(ci).toContain('--publish never')
    expect(ci).toMatch(/verify-package\.mjs "dist-licence-maker\/win-unpacked\/LeurCast Licence Maker\.exe"/)
  })
  it('checks a release before publishing exactly those files, and can refuse unsigned releases', () => {
    expect(rel.indexOf('check-packaged.mjs')).toBeGreaterThan(0)
    expect(rel.indexOf('check-packaged.mjs')).toBeLessThan(rel.indexOf('electron-builder publish'))
    expect(rel).toContain('REQUIRE_SIGNED_RELEASES')
    expect(rel).toContain('signing.mjs --require')
    for (const f of [ci, rel]) expect(f).not.toMatch(/echo .*secrets\./) // secrets are never printed
  })
})
