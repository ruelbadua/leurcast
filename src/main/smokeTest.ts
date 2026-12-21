import { app, safeStorage } from 'electron'
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { closeDb, openDb } from './db'
import { SecretStore } from './secrets'
import { osCrypto, osProtects, osStoreName } from './osCrypto'
import { hardwareIdOf, KEY_ID, machineId, signatureValid } from './license'
import { builtinDir } from './builtinFiles'
import { smokeText, smokeVerdict, type SmokeCheck, type SmokeReport } from '@shared/smokeTest'

/** Round 53: see shared/smokeTest.ts. Everything happens in a temporary folder that is removed afterwards. */
export async function runSmokeTest(outFile: string): Promise<SmokeReport> {
  const work = mkdtempSync(join(tmpdir(), 'leurcast-smoke-'))
  const checks: SmokeCheck[] = []
  const check = async (name: string, required: boolean, fn: () => Promise<string> | string): Promise<void> => {
    try { checks.push({ name, ok: true, detail: await fn(), required }) } catch (e) { checks.push({ name, ok: false, detail: e instanceof Error ? e.message : String(e), required }) }
  }
  let sqlite = '?'
  try {
    await check('Library database (node:sqlite, WAL, migrations)', true, () => {
      const db = openDb(join(work, 'library.db'))
      try {
        sqlite = String((db.prepare('SELECT sqlite_version() AS v').get() as { v: string }).v)
        const mode = String((db.prepare('PRAGMA journal_mode').get() as { journal_mode: string }).journal_mode)
        const tables = Number((db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type = 'table'").get() as { n: number }).n)
        if (mode.toLowerCase() !== 'wal') throw new Error(`journal mode is ${mode}`)
        if (tables < 5) throw new Error(`only ${tables} tables after migrations`)
        return `SQLite ${sqlite}, ${tables} tables, WAL`
      } finally { closeDb(db) }
    })

    // Optional: a CI machine with no signed-in user may have no key store (Linux without a keyring). On Windows it is DPAPI.
    const store = process.platform === 'win32' || process.platform === 'darwin'
    await check('Key store (safeStorage)', store, async () => {
      if (!(await osProtects())) throw new Error(`no protected key store (${osStoreName()}): keys stay in memory only`)
      const backend = ` (${osStoreName()})`
      const plain = `smoke-${Date.now()}`
      const enc = await safeStorage.encryptStringAsync(plain)
      if (enc.includes(Buffer.from(plain))) throw new Error('the encrypted value contains the plain text')
      const dec = await safeStorage.decryptStringAsync(enc)
      if (dec.result !== plain) throw new Error('decrypted value differs')
      return `encrypt and decrypt work${backend}`
    })

    await check('Saved stream key survives a restart', store, async () => {
      const file = join(work, 'stream.key')
      const crypto = osCrypto
      const a = new SecretStore(file, crypto); await a.ready
      a.set('live_abc123'); await a.flushed()
      if (!a.persistent) { if (existsSync(file)) throw new Error('a key was written although it cannot be protected'); throw new Error('kept in memory only: nothing protects it here') }
      if (!existsSync(file)) throw new Error('the key was not saved')
      const b = new SecretStore(file, crypto); await b.ready
      if (b.get() !== 'live_abc123') throw new Error('the key did not come back')
      return 'saved encrypted and read back'
    })

    await check('Licence key and machine id', true, () => {
      if (!/^K-[0-9A-Z]{4}-[0-9A-Z]{4}$/.test(KEY_ID)) throw new Error(`unexpected key id ${KEY_ID}`)
      if (signatureValid(Buffer.from('not a licence'), Buffer.alloc(64))) throw new Error('a forged signature was accepted')
      const id = machineId(work)
      const fromSystem = !existsSync(join(work, 'device-id'))
      if (!id) throw new Error('no machine id')
      if (!fromSystem && process.platform === 'win32') throw new Error('Windows did not give its MachineGuid (a stored id was used)')
      return `key ${KEY_ID}, hardware ${hardwareIdOf(id).slice(0, 4)}…, machine id from ${fromSystem ? 'the system' : 'a stored file'}`
    })

    await check('Built-in countdown and motion designs', true, () => {
      const c = readdirSync(builtinDir('countdowns')).length
      const m = readdirSync(builtinDir('motion')).length
      if (c === 0 || m === 0) throw new Error(`countdowns ${c}, motion ${m}`)
      return `countdowns ${c} files, motion ${m} files`
    })

    await check('Bibles that come with LeurCast', true, () => {
      const b = readdirSync(builtinDir('bibles')).filter((f) => f.endsWith('.gz')).length
      if (b < 5 || !existsSync(join(builtinDir('bibles'), 'manifest.json'))) throw new Error(`${b} Bible files`)
      return `${b} Bibles`
    })

    if (app.isPackaged) {
      // With the OnlyLoadAppFromAsar and integrity fuses, getting this far means the archive passed its check.
      await check('Packaged app archive', true, () => {
        const p = app.getAppPath()
        if (!/app\.asar$/i.test(p)) throw new Error(`running from ${p}, not app.asar`)
        return 'running from app.asar (integrity checked at start)'
      })
    }
  } finally {
    try { rmSync(work, { recursive: true, force: true }) } catch { /* a temporary folder */ }
  }
  const report = smokeVerdict({ version: app.getVersion(), packaged: app.isPackaged, platform: process.platform, arch: process.arch, electron: process.versions.electron, node: process.versions.node, sqlite }, checks)
  writeFileSync(outFile, JSON.stringify(report, null, 2))
  console.log(smokeText(report))
  return report
}
