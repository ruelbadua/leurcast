import { describe, expect, it } from 'vitest'
import { existsSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { SecretMap, SecretStore } from '../src/main/secrets'

const rev = (s: string) => s.split('').reverse().join('')
const fake = { available: () => true, encrypt: async (s: string) => Buffer.from(rev(s)), decrypt: async (b: Buffer) => ({ result: rev(b.toString()) }) }

describe('keys of extra destinations', () => {
  it('stores several keys encrypted in one file, reports only which exist, and survives a restart', async () => {
    const file = join(mkdtempSync(join(tmpdir(), 'sm-')), 'k')
    const m = new SecretMap(new SecretStore(file, fake))
    await m.ready
    m.set('a1', 'KEY-ONE'); m.set('a2', 'KEY-TWO')
    expect(m.saved()).toEqual({ a1: true, a2: true })
    await m.flushed()
    expect(readFileSync(file, 'utf8')).not.toContain('KEY-ONE') // never in plain text
    const again = new SecretMap(new SecretStore(file, fake))
    await again.ready
    expect(again.get('a2')).toBe('KEY-TWO')
    again.set('a1', null); again.set('a2', null)
    expect(again.saved()).toEqual({})
    await again.flushed()
    const third = new SecretMap(new SecretStore(file, fake)); await third.ready
    expect(third.get('a1')).toBe('')
  })

  it('Round 52: re-saves a secret when the system rotated its key, and keeps a key in memory only when it cannot protect it', async () => {
    const file = join(mkdtempSync(join(tmpdir(), 'sm-')), 'k')
    let encrypts = 0
    const rotating = { ...fake, encrypt: async (s: string) => { encrypts++; return Buffer.from(rev(s)) }, decrypt: async (b: Buffer) => ({ result: rev(b.toString()), shouldReEncrypt: true }) }
    const a = new SecretStore(file, rotating); await a.ready
    a.set('LIVE-KEY'); await a.flushed()
    expect(encrypts).toBe(1)
    const b = new SecretStore(file, rotating); await b.ready; await b.flushed()
    expect(b.get()).toBe('LIVE-KEY')
    expect(encrypts).toBe(2) // saved again with the new key
    const noneFile = join(mkdtempSync(join(tmpdir(), 'sm-')), 'k')
    const none = new SecretStore(noneFile, { ...fake, available: async () => false })
    await none.ready
    none.set('TEMP'); await none.flushed()
    expect(none.get()).toBe('TEMP')
    expect(none.persistent).toBe(false)
    expect(existsSync(noneFile)).toBe(false) // never written in plain text
  })
})

describe('Round 53: a key saved where nothing protected it', () => {
  it('is read once into memory, and the readable file is removed', async () => {
    const file = join(mkdtempSync(join(tmpdir(), 'sm-')), 'k')
    const old = new SecretStore(file, fake); await old.ready
    old.set('OLD-KEY'); await old.flushed()
    expect(existsSync(file)).toBe(true)
    // The same computer now reports that its store does not protect (e.g. Linux basic_text), but can still read the old file.
    const weak = { ...fake, available: () => false, canRead: () => true }
    const now = new SecretStore(file, weak); await now.ready; await now.flushed()
    expect(now.get()).toBe('OLD-KEY')
    expect(now.persistent).toBe(false)
    expect(existsSync(file)).toBe(false)
    now.set('NEW'); await now.flushed()
    expect(existsSync(file)).toBe(false) // never written again while unprotected
  })
  it('leaves a file it cannot read alone, so a good key is never lost', async () => {
    const file = join(mkdtempSync(join(tmpdir(), 'sm-')), 'k')
    const old = new SecretStore(file, fake); await old.ready
    old.set('X'); await old.flushed()
    const down = new SecretStore(file, { ...fake, available: () => false }); await down.ready; await down.flushed()
    expect(down.get()).toBe('')
    expect(existsSync(file)).toBe(true)
    const broken = new SecretStore(file, { ...fake, available: () => false, canRead: () => true, decrypt: async () => { throw new Error('no') } }); await broken.ready; await broken.flushed()
    expect(existsSync(file)).toBe(true)
    const back = new SecretStore(file, fake); await back.ready
    expect(back.get()).toBe('X') // when the store works again, the key is there
  })
})
