import { legacySourceToRename } from '@shared/legacyName'
import {
  addInputCall, buildVmixState, findLeurCastInput, isVmixStreamAction, parseVmixXml, renameInputCall, vmixCall, vmixError, vmixUrl,
  type VmixAction, type VmixCall, type VmixSettings, type VmixState, type VmixStatus
} from '@shared/vmix'

export interface VmixDeps {
  settings(): VmixSettings
  /** The Web Controller password, when vMix has one (kept encrypted by the caller). */
  password(): string
  /** LeurCast's browser-source page as the vMix computer can reach it, or null when the OBS / vMix pages are off. */
  pageUrl(): string | null
  /** Whether a phone or the Control API may start vMix's stream or recording (the same switch as LeurCast's own stream). */
  allowStream?(): boolean
  emit?(s: VmixState): void
  fetch?: typeof fetch
  log?(level: 'info' | 'warn' | 'error', message: string): void
  pollMs?: number
}

const TIMEOUT_MS = 3000
const MAX_BYTES = 4_000_000

/**
 * Round 58: LeurCast's link to vMix over vMix's Web API. While it is on, it reads vMix's status every 1.5 seconds (what is on program,
 * preview and the overlays, and whether vMix is streaming or recording) and runs the functions the operator, the phone remote,
 * macros and the Control API ask for. Only plain GET requests to the address in settings, never redirected, answers size-limited.
 */
export class VmixLink {
  private status: VmixStatus | null = null
  private error: string | null = null
  private timer: ReturnType<typeof setInterval> | null = null
  private busy = false
  private lastJson = ''
  private lastErrorLogged = ''

  constructor(private d: VmixDeps) {}

  /** Starts or stops reading vMix's status after a settings change. */
  apply(): void {
    const s = this.d.settings()
    this.stop()
    this.status = null; this.error = null
    if (s.enabled) {
      void this.poll()
      this.timer = setInterval(() => void this.poll(), this.d.pollMs ?? 1500)
    }
    this.publish()
  }

  private stop(): void { if (this.timer) clearInterval(this.timer); this.timer = null }

  state(): VmixState { return buildVmixState(this.d.settings(), this.status, this.error, this.pageHint()) }

  private pageHint(): string | null {
    const u = this.d.pageUrl()
    if (!u) return null
    try { return new URL(u).pathname } catch { return null }
  }

  private publish(): void {
    const st = this.state()
    const json = JSON.stringify(st)
    if (json === this.lastJson) return
    this.lastJson = json
    this.d.emit?.(st)
  }

  private headers(s: VmixSettings): Record<string, string> {
    const pw = this.d.password()
    return s.username || pw ? { Authorization: `Basic ${Buffer.from(`${s.username}:${pw}`).toString('base64')}` } : {}
  }

  /** One request to vMix. Throws a plain-words error. */
  private async request(s: VmixSettings, call?: VmixCall): Promise<string> {
    const f = this.d.fetch ?? fetch
    let res: Response
    try {
      res = await f(vmixUrl(s, call), { method: 'GET', headers: this.headers(s), redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS) })
    } catch (e) { throw new Error(vmixError(e)) }
    if (!res.ok) throw new Error(vmixError(null, res.status))
    const len = Number(res.headers.get('content-length') ?? 0)
    if (len > MAX_BYTES) throw new Error('vMix sent more than expected.')
    const text = await res.text()
    if (text.length > MAX_BYTES) throw new Error('vMix sent more than expected.')
    return text
  }

  private renamedLegacy = false
  private async poll(): Promise<void> {
    if (this.busy) return
    this.busy = true
    const s = this.d.settings()
    try {
      const st = parseVmixXml(await this.request(s))
      if (!st) throw new Error('That address answered, but not like vMix. Check the port (vMix uses 8088).')
      this.status = st; this.error = null; this.lastErrorLogged = ''
      // Round 136: an input added before the app was renamed is still called CueDeck in vMix; it becomes LeurCast.
      const old = this.renamedLegacy ? null : legacySourceToRename(st.inputs.map((i) => i.title), s.inputName)
      const input = old ? st.inputs.find((i) => i.title === old) : undefined
      if (input) {
        this.renamedLegacy = true
        try {
          await this.request(s, renameInputCall(input.key, s.inputName))
          input.title = s.inputName
          this.d.log?.('info', `vMix: renamed the input “${old}” (LeurCast's earlier name) to “${s.inputName}”`)
        } catch (e) { this.d.log?.('warn', `vMix: could not rename the input “${old}” to “${s.inputName}”: ${(e as Error).message}`) }
      }
    } catch (e) {
      this.status = null
      this.error = (e as Error).message
      if (this.error !== this.lastErrorLogged) { this.lastErrorLogged = this.error; this.d.log?.('warn', `vMix: ${this.error}`) }
    } finally {
      this.busy = false
      if (this.d.settings().enabled) this.publish()
    }
  }

  /** Reads the status now (after an action, so the buttons light up at once). */
  async refresh(): Promise<VmixState> { await this.poll(); return this.state() }

  /** Runs an action in vMix. `remote` is true for phones and the Control API, which follow the stream switch for the stream and recording. */
  async run(action: VmixAction, remote = false): Promise<VmixState> {
    const s = this.d.settings()
    if (!s.enabled) throw new Error('vMix is not turned on in LeurCast (Phone, OBS and vMix).')
    if (remote && isVmixStreamAction(action) && this.d.allowStream?.() !== true) throw new Error('Starting vMix’s stream or recording from a phone is turned off in LeurCast → Phone, OBS and vMix.')
    if (!this.status) await this.poll()
    if (!this.status) throw new Error(this.error ?? 'vMix is not connected.')
    const input = findLeurCastInput(this.status, s.inputName, this.pageHint())
    await this.request(s, vmixCall(action, s, input?.key ?? null))
    this.d.log?.('info', `vMix: ${action}`)
    return this.refresh()
  }

  /**
   * Adds LeurCast's page to vMix as a Browser input named after the settings (or renames the one already there). Needs the OBS / vMix
   * pages turned on, so vMix has an address to open.
   */
  async addInput(): Promise<VmixState> {
    const s = this.d.settings()
    if (!s.enabled) throw new Error('Turn on vMix first.')
    const page = this.d.pageUrl()
    if (!page) throw new Error('Turn on “Web pages for OBS, vMix and stage tablets” first: vMix shows LeurCast through that page.')
    await this.poll()
    if (!this.status) throw new Error(this.error ?? 'vMix is not connected.')
    if (findLeurCastInput(this.status, s.inputName, this.pageHint())) return this.state()
    const before = new Set(this.status.inputs.map((i) => i.key))
    await this.request(s, addInputCall(page))
    // vMix adds the input in a moment; find the new one and give it LeurCast's name.
    for (let i = 0; i < 12; i++) {
      await new Promise((r) => setTimeout(r, 250))
      await this.poll()
      const added = this.status?.inputs.find((x) => !before.has(x.key))
      if (added) {
        await this.request(s, renameInputCall(added.key, s.inputName))
        this.d.log?.('info', `vMix: added LeurCast as input ${added.number}`)
        return this.refresh()
      }
    }
    throw new Error('vMix did not add the input. Add a Web Browser input by hand with the address under OBS and vMix, and name it “' + s.inputName + '”.')
  }

  /** "Test connection" in settings: reads vMix's status with these settings (and password), without saving them. */
  async check(s: VmixSettings, password: string): Promise<{ version: string; edition: string; inputs: number }> {
    const keep = this.d.password
    try {
      this.d.password = () => password
      const st = parseVmixXml(await this.request(s))
      if (!st) throw new Error('That address answered, but not like vMix. Check the port (vMix uses 8088).')
      return { version: st.version, edition: st.edition, inputs: st.inputs.length }
    } finally { this.d.password = keep }
  }

  dispose(): void { this.stop() }
}
