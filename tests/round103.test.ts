import { describe, expect, it } from 'vitest'
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { generateKeyPairSync } from 'crypto'
import { withEmbedReferer, youtubePlayerFor, YOUTUBE_PAGE_URLS } from '../src/main/frameHeaders'

describe('Round 103: a YouTube video page in a frame opens in the YouTube player', () => {
  it('sends watch, Shorts and live pages to the player', () => {
    expect(youtubePlayerFor('https://www.youtube.com/watch?v=jNQXAC9IVRw')).toBe('https://www.youtube.com/embed/jNQXAC9IVRw?autoplay=1&rel=0&modestbranding=1&playsinline=1')
    expect(youtubePlayerFor('https://m.youtube.com/watch?v=jNQXAC9IVRw&t=30')).toContain('/embed/jNQXAC9IVRw?autoplay=1')
    expect(youtubePlayerFor('https://m.youtube.com/watch?v=jNQXAC9IVRw&t=30')).toContain('&start=30')
    expect(youtubePlayerFor('https://youtube.com/shorts/abcdefghijk')).toContain('/embed/abcdefghijk')
    expect(youtubePlayerFor('https://www.youtube.com/live/abcdefghijk')).toContain('/embed/abcdefghijk')
  })
  it('leaves other pages alone', () => {
    for (const u of ['https://www.youtube.com/', 'https://www.youtube.com/results?search_query=zoo', 'https://www.youtube.com/embed/jNQXAC9IVRw',
      'https://www.youtube.com/watch', 'https://www.youtube.com/watch?v=<bad>', 'http://www.youtube.com/watch?v=jNQXAC9IVRw',
      'https://notyoutube.com/watch?v=jNQXAC9IVRw', 'https://www.youtube.com.evil.example/watch?v=jNQXAC9IVRw', 'not a url']) expect(youtubePlayerFor(u)).toBeNull()
  })
  it('the request filter covers the pages the function turns', () => {
    expect(YOUTUBE_PAGE_URLS).toContain('https://www.youtube.com/watch*')
    expect(YOUTUBE_PAGE_URLS).toContain('https://www.youtube.com/shorts/*')
  })
  it('a player opened from a YouTube page names LeurCast as the site, not YouTube (error 152-4)', () => {
    expect(withEmbedReferer({ Referer: 'https://www.youtube.com/results?search_query=zoo' }).Referer).toBe('https://leurcast.badua.uk/')
    expect(withEmbedReferer({ referer: 'https://m.youtube.com/' })).toEqual({ Referer: 'https://leurcast.badua.uk/' })
    expect(withEmbedReferer({ Referer: 'https://church.example/live' }).Referer).toBe('https://church.example/live')
  })
})

describe('Round 103: LeurCast trusts your own licence key', () => {
  it('writes the public key of an existing private key, and licences signed with it are genuine', async () => {
    // @ts-expect-error plain JS module
    const core = await import('../tools/licenseCore.mjs')
    const dir = mkdtempSync(join(tmpdir(), 'lc-trust-'))
    try {
      const app = join(dir, 'licenseKey.ts')
      copyFileSync(join(__dirname, '../src/main/licenseKey.ts'), app)
      const builtIn = core.keyIdOf(core.appPublicPem(app))
      const own = join(dir, 'own'); core.keygen(own, { appKeyFile: null })
      const ownId = core.keyStatus(own).keyId
      expect(ownId).not.toBe(builtIn)
      // a folder, as the user has it
      const r = core.trustKey(own, { appKeyFile: app })
      expect(r).toMatchObject({ keyId: ownId, previousKeyId: builtIn, changed: true })
      const text = readFileSync(app, 'utf8')
      expect(text).not.toMatch(/PRIVATE\x20KEY/)
      expect(core.keyIdOf(core.appPublicPem(app))).toBe(ownId)
      expect(text).toContain('export const LICENSE_PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----')
      // a licence signed with the user's key is genuine for that app, and not for the built-in key
      const lic = core.issue(own, { device: '7KQ3-M9XP-4RTW-2HNB', plan: 'pro', name: 'Grace', allowNewLid: true })
      expect(core.check(lic.text, core.appPublicPem(app)).genuine).toBe(true)
      expect(core.check(lic.text, `-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEAxc/2YEtNkhNv1vjy8knnMH6an9AhctstyvGuFhYBtHI=\n-----END PUBLIC KEY-----\n`).genuine).toBe(false)
      // the key file itself, again: nothing changes
      expect(core.trustKey(join(own, 'license-private.pem'), { appKeyFile: app }).changed).toBe(false)
      // a public key file works too
      const other = generateKeyPairSync('ed25519')
      const pubFile = join(dir, 'other-public.pem'); writeFileSync(pubFile, other.publicKey.export({ type: 'spki', format: 'pem' }))
      expect(core.trustKey(pubFile, { appKeyFile: app }).keyId).toBe(core.keyIdOf(other.publicKey))
    } finally { rmSync(dir, { recursive: true, force: true }) }
  })
  it('says what is wrong instead of writing a bad key', async () => {
    // @ts-expect-error plain JS module
    const core = await import('../tools/licenseCore.mjs')
    const dir = mkdtempSync(join(tmpdir(), 'lc-trust-'))
    try {
      const app = join(dir, 'licenseKey.ts'); copyFileSync(join(__dirname, '../src/main/licenseKey.ts'), app)
      const before = readFileSync(app, 'utf8')
      expect(() => core.trustKey(join(dir, 'missing'), { appKeyFile: app })).toThrow(/does not exist/)
      expect(() => core.trustKey(dir, { appKeyFile: app })).toThrow(/no license-private\.pem/)
      const rsa = generateKeyPairSync('rsa', { modulusLength: 1024 })
      const f = join(dir, 'rsa.pem'); writeFileSync(f, rsa.privateKey.export({ type: 'pkcs8', format: 'pem' }))
      expect(() => core.trustKey(f, { appKeyFile: app })).toThrow(/Ed25519/)
      const junk = join(dir, 'junk.pem'); writeFileSync(junk, 'hello')
      expect(() => core.trustKey(junk, { appKeyFile: app })).toThrow(/not a key file/)
      expect(readFileSync(app, 'utf8')).toBe(before)
    } finally { rmSync(dir, { recursive: true, force: true }) }
  })
})
