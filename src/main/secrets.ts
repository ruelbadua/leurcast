import { promises as fs } from 'node:fs'
import { dirname } from 'node:path'

/**
 * The operating system's protection for secrets. Round 52: asynchronous, as Electron 45 deprecates the synchronous calls
 * (data saved by the older calls still decrypts). `decrypt` may say the key has been rotated, so the secret is saved again.
 */
export interface SecretCrypto {
  available(): boolean | Promise<boolean>
  /**
   * Round 53: true when an old file can still be decrypted although the store no longer counts as protecting it (Linux saved
   * with Chromium's built-in password). Such a file is read once into memory and removed.
   */
  canRead?(): boolean | Promise<boolean>
  encrypt(plain: string): Promise<Buffer>
  decrypt(data: Buffer): Promise<{ result: string; shouldReEncrypt?: boolean }>
}

/**
 * Keeps one secret (the stream key) encrypted on disk with the operating system's own protection (Electron safeStorage:
 * Windows DPAPI, macOS Keychain, Linux libsecret). If the system cannot protect it, the key is held in memory for this
 * session only and never written in plain text.
 *
 * Reading is instant (from memory). The file is read once at start (`ready`); saves are written in order in the background,
 * and `flushed()` waits for them.
 */
export class SecretStore {
  private memory = ''
  private avail = false
  private writes: Promise<void> = Promise.resolve()
  /** Resolves when the saved secret has been read (or found missing). */
  readonly ready: Promise<void>

  constructor(private file: string, private crypto: SecretCrypto) {
    this.ready = this.load()
  }

  private async load(): Promise<void> {
    try { this.avail = await this.crypto.available() } catch { this.avail = false }
    if (!this.avail) return this.retireWeakFile()
    let data: Buffer
    try { data = await fs.readFile(this.file) } catch { return } // nothing saved yet
    try {
      const r = await this.crypto.decrypt(data)
      if (this.memory === '') this.memory = r.result // a value set while loading wins
      if (r.shouldReEncrypt && r.result) this.persist(r.result)
    } catch { /* it cannot be read on this account: treated as not saved */ }
  }

  /** A secret saved where nothing really protected it: kept for this session, and the readable file is removed. */
  private async retireWeakFile(): Promise<void> {
    let readable = false
    try { readable = (await this.crypto.canRead?.()) ?? false } catch { readable = false }
    let data: Buffer
    try { data = await fs.readFile(this.file) } catch { return } // nothing saved
    // Removed only once it is safely in memory. A file that cannot be read now (the system store briefly unavailable, another
    // account) is left alone, so a good key is never lost.
    if (!readable) return
    try { const r = await this.crypto.decrypt(data); if (this.memory === '') this.memory = r.result } catch { return }
    this.writes = this.writes.then(() => fs.rm(this.file, { force: true })).catch(() => undefined)
  }

  /** True when the key survives a restart. */
  get persistent(): boolean { return this.avail }
  has(): boolean { return this.memory !== '' }
  get(): string { return this.memory }

  set(value: string): void {
    this.memory = value
    this.persist(value)
  }

  clear(): void {
    this.memory = ''
    this.writes = this.writes.then(() => fs.rm(this.file, { force: true })).catch(() => { /* nothing to remove */ })
  }

  /** Waits until every save so far is on disk. */
  flushed(): Promise<void> { return this.writes }

  private persist(value: string): void {
    this.writes = this.writes.then(async () => {
      await this.ready.catch(() => undefined)
      if (!this.avail) return
      const data = await this.crypto.encrypt(value)
      await fs.mkdir(dirname(this.file), { recursive: true })
      await fs.writeFile(this.file, data, { mode: 0o600 })
    }).catch(() => { /* kept in memory for this session; the next save tries again */ })
  }
}

/** Several named secrets (the keys of the extra stream destinations) kept as one encrypted entry. */
export class SecretMap {
  constructor(private store: SecretStore) {}
  get ready(): Promise<void> { return this.store.ready }
  flushed(): Promise<void> { return this.store.flushed() }
  private all(): Record<string, string> {
    try {
      const o = JSON.parse(this.store.get() || '{}') as unknown
      return typeof o === 'object' && o !== null && !Array.isArray(o) ? Object.fromEntries(Object.entries(o).filter(([, v]) => typeof v === 'string')) as Record<string, string> : {}
    } catch { return {} }
  }
  get persistent(): boolean { return this.store.persistent }
  get(id: string): string { return this.all()[id] ?? '' }
  /** Round 176: every saved value, only to take them out of a report. */
  values(): string[] { return Object.values(this.all()) }
  /** Which names have a secret saved (never the secrets themselves). */
  saved(): Record<string, boolean> { return Object.fromEntries(Object.keys(this.all()).map((k) => [k, true])) }
  set(id: string, value: string | null): void {
    const a = this.all()
    if (value) a[id] = value
    else delete a[id]
    if (Object.keys(a).length) this.store.set(JSON.stringify(a))
    else this.store.clear()
  }
}
