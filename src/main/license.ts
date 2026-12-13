import { app, ipcMain, dialog, net, BrowserWindow } from 'electron'
import { createHash, createPublicKey, randomUUID, verify } from 'crypto'
import { execFileSync } from 'child_process'
import { existsSync, readFileSync, writeFileSync, unlinkSync, statSync } from 'fs'
import { join } from 'path'
import { CLOCK_SLACK_MS, LICENSE_SERVER, isActivationKey, licenseServerBase, normaliseActivationKey, evaluate, hardwareIdFrom, initialLicenseState, keyIdFrom, needsMessage, releaseCode, requestCode, splitLicense, can, type Feature, type LicenseState } from '@shared/license'
import { LICENSE_PUBLIC_KEY } from './licenseKey'
import { log } from './log'

/**
 * Round 47: the licence on this computer. Checks the signed licence file offline with the public key, keeps the trial's start
 * and the latest trusted time, works out what is unlocked (shared/license.ts), and answers the operator's Licence card.
 * Paid features are checked here, in the main process, when they start (requireFeature), not only in the interface.
 */

/** True when the signature over `signed` is LeurCast's (Ed25519). */
export function signatureValid(signed: Uint8Array, signature: Uint8Array, publicKeyPem: string = LICENSE_PUBLIC_KEY): boolean {
  try { return verify(null, signed, createPublicKey(publicKeyPem), signature) } catch { return false }
}

/** The ID of a public key (K-XXXX-XXXX), shown on the Licence card and in the Licence Maker so the two can be compared. */
export function keyIdOf(publicKeyPem: string = LICENSE_PUBLIC_KEY): string {
  const der = createPublicKey(publicKeyPem).export({ type: 'spki', format: 'der' })
  return keyIdFrom(createHash('sha256').update(der).digest())
}
export const KEY_ID = keyIdOf()

/** The operating system's own id for this computer (stays the same across LeurCast reinstalls). */
export function machineId(store: string): string {
  try {
    if (process.platform === 'win32') {
      const out = execFileSync('reg', ['query', 'HKLM\\SOFTWARE\\Microsoft\\Cryptography', '/v', 'MachineGuid'], { encoding: 'utf8', windowsHide: true, timeout: 5000 })
      const m = /MachineGuid\s+REG_SZ\s+([0-9a-fA-F-]+)/.exec(out); if (m) return m[1].toLowerCase()
    } else if (process.platform === 'darwin') {
      const out = execFileSync('ioreg', ['-rd1', '-c', 'IOPlatformExpertDevice'], { encoding: 'utf8', timeout: 5000 })
      const m = /"IOPlatformUUID" = "([^"]+)"/.exec(out); if (m) return m[1].toLowerCase()
    } else {
      for (const f of ['/etc/machine-id', '/var/lib/dbus/machine-id']) if (existsSync(f)) { const v = readFileSync(f, 'utf8').trim(); if (v) return v }
    }
  } catch (e) { log('warn', `licence: no machine id from the system (${(e as Error).message}); using a stored one`) }
  // Fallback: an id kept with LeurCast's data (a reinstall of the system gives a new Hardware ID).
  const f = join(store, 'device-id')
  try { if (existsSync(f)) return readFileSync(f, 'utf8').trim() } catch { /* new below */ }
  const id = randomUUID(); try { writeFileSync(f, id) } catch { /* in memory only */ }
  return id
}
export const hardwareIdOf = (machine: string): string => hardwareIdFrom(createHash('sha256').update(`cuedeck-license-v1:${machine}`).digest())

/**
 * Round 56: the licence server this copy uses (LICENSE_SERVER), or null. End-to-end tests may point it at a server on this
 * computer with CUEDECK_LICENSE_SERVER, only when CUEDECK_E2E=1 and only to 127.0.0.1.
 */
export function licenseServer(env: NodeJS.ProcessEnv = process.env): string | null {
  const t = env.CUEDECK_E2E === '1' ? env.CUEDECK_LICENSE_SERVER ?? '' : ''
  if (t && /^http:\/\/127\.0\.0\.1:\d+\/?$/.test(t)) return licenseServerBase(t)
  return LICENSE_SERVER ? licenseServerBase(LICENSE_SERVER) : null
}
type Poster = (url: string, body: unknown) => Promise<{ ok: boolean; status: number; json: unknown }>
const postJson: Poster = async (url, body) => {
  const r = await net.fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(20_000) })
  const text = (await r.text()).slice(0, 16384)
  let json: unknown = null
  try { json = JSON.parse(text) } catch { /* not JSON: reported below */ }
  return { ok: r.ok, status: r.status, json }
}
const serverError = (r: { status: number; json: unknown }): string => {
  const e = (r.json as { error?: unknown } | null)?.error
  return typeof e === 'string' && e ? e.slice(0, 300) : `The licence server answered with an error (${r.status}).`
}

interface Kept { trialStartedAt: number | null; lastSeen: number }

export class LicenseManager {
  private state: LicenseState = initialLicenseState()
  private readonly dir: string
  private readonly device: string
  private kept: Kept

  constructor(private readonly push: (s: LicenseState) => void, dir = app.getPath('userData'), now = Date.now(), private readonly server: string | null = licenseServer(), private readonly post: Poster = postJson) {
    this.dir = dir
    this.device = hardwareIdOf(machineId(dir))
    this.kept = this.readKept()
    // The trial starts the first time this version runs, so nobody loses a feature on the day licensing arrives.
    if (this.kept.trialStartedAt === null) this.kept.trialStartedAt = now
    this.refresh(now)
  }

  private get licenseFile(): string { return join(this.dir, 'license.cdlic') }
  private get keptFile(): string { return join(this.dir, 'license-state.json') }

  private readKept(): Kept {
    try {
      const k = JSON.parse(readFileSync(this.keptFile, 'utf8')) as Partial<Kept>
      return { trialStartedAt: typeof k.trialStartedAt === 'number' ? k.trialStartedAt : null, lastSeen: typeof k.lastSeen === 'number' ? k.lastSeen : 0 }
    } catch {
      return { trialStartedAt: null, lastSeen: 0 } // first run of a version with licensing: the trial starts now
    }
  }
  private writeKept(): void { try { writeFileSync(this.keptFile, JSON.stringify(this.kept)) } catch (e) { log('warn', `licence: could not save its state (${(e as Error).message})`) } }

  /** Re-reads the licence file and works out what is unlocked now. */
  refresh(now = Date.now()): LicenseState {
    if (now > this.kept.lastSeen) this.kept.lastSeen = now
    else if (now < this.kept.lastSeen - CLOCK_SLACK_MS) log('warn', 'licence: the computer clock is behind the last time LeurCast saw; using that time')
    this.writeKept()
    let text = ''
    try { if (existsSync(this.licenseFile) && statSync(this.licenseFile).size < 8192) text = readFileSync(this.licenseFile, 'utf8') } catch { text = '' }
    const split = text ? splitLicense(text) : null
    this.state = evaluate({
      device: this.device, appVersion: app.getVersion(), now, lastSeen: this.kept.lastSeen, trialStartedAt: this.kept.trialStartedAt,
      license: split?.payload ?? null, signatureOk: !!split && signatureValid(split.signed, split.signature)
    })
    this.state = { ...this.state, keyId: KEY_ID, online: !!this.server }
    this.push(this.state)
    return this.state
  }

  get(): LicenseState { return this.state }
  can(f: Feature): boolean { return can(this.state, f) }
  /** Throws the plain message the operator sees when a paid feature is not in this computer's plan. */
  require(f: Feature): void { if (!this.can(f)) throw new Error(needsMessage(f)) }

  requestCode(name: string): string {
    return requestCode({ v: 1, device: this.device, version: app.getVersion(), name: String(name ?? '').slice(0, 120), at: new Date().toISOString() })
  }

  /** Installs a licence (pasted text or a file's contents) after checking it. Nothing changes when it is refused. */
  install(text: string, now = Date.now()): LicenseState {
    const split = splitLicense(String(text ?? '').slice(0, 8192))
    if (!split) throw new Error('That is not a LeurCast licence. Paste the whole text that starts with CDLIC1, or choose the .cdlic file.')
    if (!signatureValid(split.signed, split.signature)) {
      const kid = split.payload.kid
      throw new Error(kid && kid !== KEY_ID
        ? `This licence was made with signing key ${kid}, but this copy of LeurCast accepts licences from key ${KEY_ID}. Ask for a licence made with key ${KEY_ID}.`
        : `This licence is not genuine (its signature does not match key ${KEY_ID}, the one this copy of LeurCast accepts). Ask for a new one.`)
    }
    if (split.payload.device !== this.device) throw new Error(`This licence is for another computer (Hardware ID ${split.payload.device}). This computer is ${this.device}.`)
    const check = evaluate({ device: this.device, appVersion: app.getVersion(), now, lastSeen: this.kept.lastSeen, trialStartedAt: null, license: split.payload, signatureOk: true })
    if (check.status !== 'licensed' && check.status !== 'grace') throw new Error(check.message)
    writeFileSync(this.licenseFile, `${split.text}\n`)
    log('info', `licence: ${split.payload.plan} ${split.payload.lid} installed`)
    return this.refresh(now)
  }

  /**
   * Round 56: activates this computer with the activation key from a receipt. The only thing sent is the key and this computer's
   * Hardware ID; the licence that comes back is checked exactly like a pasted one before it is installed.
   */
  async activateOnline(key: string): Promise<LicenseState> {
    if (!this.server) throw new Error('This copy of LeurCast has no licence server. Use the request code instead.')
    const k = normaliseActivationKey(String(key ?? '').slice(0, 80))
    if (!isActivationKey(k)) throw new Error('That is not an activation key. It looks like CDKEY-XXXXX-XXXXX-XXXXX-XXXXX.')
    let r: Awaited<ReturnType<Poster>>
    try { r = await this.post(`${this.server}/v1/activate`, { key: k, device: this.device }) } catch (e) { throw new Error(`Could not reach the licence server (${(e as Error).message}). Check the internet connection, or use the request code instead.`) }
    if (!r.ok) throw new Error(serverError(r))
    const text = (r.json as { license?: unknown } | null)?.license
    if (typeof text !== 'string') throw new Error('The licence server did not send a licence.')
    log('info', 'licence: activated online')
    return this.install(text)
  }

  /**
   * Removes the licence from this computer; the code lets the issuer free the seat for another computer. With a licence server,
   * the seat is also given back online (when that works, nothing needs to be sent by hand).
   */
  async remove(): Promise<{ state: LicenseState; code: string | null; releasedOnline: boolean }> {
    const lid = this.state.license?.lid ?? null
    let text = ''
    try { if (existsSync(this.licenseFile)) text = readFileSync(this.licenseFile, 'utf8').trim() } catch { /* removed below anyway */ }
    try { if (existsSync(this.licenseFile)) unlinkSync(this.licenseFile) } catch (e) { throw new Error(`The licence file could not be removed: ${(e as Error).message}`) }
    log('info', `licence: ${lid ?? 'licence'} removed from this computer`)
    const code = lid ? releaseCode(lid, this.device, new Date().toISOString()) : null
    let releasedOnline = false
    if (this.server && code && text) {
      try {
        const r = await this.post(`${this.server}/v1/release`, { license: text, code })
        releasedOnline = r.ok
        if (!r.ok) log('warn', `licence: online release refused (${serverError(r)})`)
      } catch (e) { log('warn', `licence: online release failed (${(e as Error).message})`) }
    }
    return { state: this.refresh(), code, releasedOnline }
  }
}

/** The operator's Licence card. */
export function registerLicense(lm: LicenseManager, isOperator: (e: Electron.IpcMainInvokeEvent) => boolean): void {
  const guard = (e: Electron.IpcMainInvokeEvent) => { if (!isOperator(e)) throw new Error('Not permitted') }
  ipcMain.handle('license:state', () => lm.refresh())
  ipcMain.handle('license:requestCode', (e, name: unknown) => { guard(e); return lm.requestCode(typeof name === 'string' ? name : '') })
  ipcMain.handle('license:install', (e, text: unknown) => { guard(e); return lm.install(typeof text === 'string' ? text : '') })
  ipcMain.handle('license:openFile', async (e) => {
    guard(e)
    const win = BrowserWindow.fromWebContents(e.sender) ?? undefined
    const r = await (win ? dialog.showOpenDialog(win, { title: 'Choose the LeurCast licence file', properties: ['openFile'], filters: [{ name: 'LeurCast licence', extensions: ['cdlic', 'txt'] }] })
      : dialog.showOpenDialog({ properties: ['openFile'] }))
    if (r.canceled || !r.filePaths[0]) return null
    if (statSync(r.filePaths[0]).size > 8192) throw new Error('That file is too big to be a LeurCast licence.')
    return lm.install(readFileSync(r.filePaths[0], 'utf8'))
  })
  ipcMain.handle('license:remove', (e) => { guard(e); return lm.remove() })
  ipcMain.handle('license:activateOnline', (e, key: unknown) => { guard(e); return lm.activateOnline(typeof key === 'string' ? key : '') })
}
