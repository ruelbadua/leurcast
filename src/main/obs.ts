import { ObsDropWatch, readObsCounts } from '@shared/obsDrops'
import { createHash } from 'node:crypto'
import { legacySourceToRename } from '@shared/legacyName'
import {
  buildObsState, identifyMessage, isObsStreamAction, obsAuth, obsError, obsRequestError, obsRequests, obsUrl, OBS_OP, OBS_RPC_VERSION,
  parseObsMessage, readHello, readObsEvent, readSceneList, requestMessage, type ObsCommand, type ObsSettings, type ObsState, type ObsStatus
} from '@shared/obs'

/** The parts of a WebSocket LeurCast uses (the browser-style WebSocket built into Node and Electron). */
export interface WsLike {
  readonly readyState: number
  send(data: string): void
  close(code?: number, reason?: string): void
  addEventListener(type: 'open' | 'message' | 'close' | 'error', fn: (ev: { data?: unknown; code?: number }) => void): void
}
export type WsFactory = (url: string) => WsLike

const sha256Base64 = (s: string): string => createHash('sha256').update(s, 'utf8').digest('base64')
const CONNECT_TIMEOUT_MS = 4000
const REQUEST_TIMEOUT_MS = 4000
const MAX_MESSAGE = 2_000_000

/** An answer OBS gave with its status code, so callers can tell "not found" from a real failure. */
export class ObsRequestFailed extends Error { constructor(public type: string, public code: number, message: string) { super(message) } }

/** One signed-in connection to obs-websocket 5. */
export class ObsSession {
  private ws: WsLike | null = null
  private pending = new Map<string, { type: string; resolve(v: Record<string, unknown>): void; reject(e: Error): void; timer: ReturnType<typeof setTimeout> }>()
  private seq = 0
  closed = false
  closeCode: number | undefined
  version = ''
  onClose?: (message: string) => void
  /** Round 60: OBS told us something changed (a scene, the stream, LeurCast's source…). */
  onEvent?: (type: string) => void
  eventsSeen = 0

  constructor(private factory: WsFactory) {}

  /** Connects and signs in. Throws a plain-words error. */
  connect(s: Pick<ObsSettings, 'host' | 'port'>, password: string): Promise<void> {
    return new Promise((resolve, reject) => {
      let done = false
      const finish = (e?: Error): void => {
        if (done) return
        done = true
        clearTimeout(timer)
        if (e) { this.close(); reject(e) } else resolve()
      }
      const timer = setTimeout(() => finish(new Error(obsError(new Error('timeout')))), CONNECT_TIMEOUT_MS)
      let ws: WsLike
      try { ws = this.factory(obsUrl(s)) } catch (e) { finish(new Error(obsError(e))); return }
      this.ws = ws
      ws.addEventListener('error', () => { /* the close event that follows says why */ })
      ws.addEventListener('close', (ev) => {
        this.closed = true
        this.closeCode = ev.code
        const message = obsError(new Error('ECONNREFUSED'), ev.code !== undefined && ev.code >= 4000 ? ev.code : undefined)
        for (const p of this.pending.values()) { clearTimeout(p.timer); p.reject(new Error('OBS closed the connection.')) }
        this.pending.clear()
        if (!done) finish(new Error(message))
        else this.onClose?.(ev.code !== undefined && ev.code >= 4000 ? message : 'The connection to OBS was lost. LeurCast keeps trying to reconnect.')
      })
      ws.addEventListener('message', (ev) => {
        if (typeof ev.data === 'string' && ev.data.length > MAX_MESSAGE) { this.close(); return }
        const m = parseObsMessage(ev.data)
        if (!m) return
        if (m.op === OBS_OP.hello) {
          const hello = readHello(m.d)
          if (!hello) { finish(new Error('That address answered, but not like OBS. Check the port (OBS uses 4455).')); return }
          if (hello.rpcVersion < OBS_RPC_VERSION) { finish(new Error(obsError(null, 4010))); return }
          if (hello.authentication && !password) { finish(new Error('OBS asks for a password. Enter the one from OBS › Tools › WebSocket Server Settings.')); return }
          this.version = hello.obsWebSocketVersion
          ws.send(identifyMessage(hello.authentication ? obsAuth(password, hello.authentication.salt, hello.authentication.challenge, sha256Base64) : undefined))
        } else if (m.op === OBS_OP.identified) finish()
        else if (m.op === OBS_OP.requestResponse) this.answer(m.d)
        else if (m.op === OBS_OP.event) { const t = readObsEvent(m.d); if (t) { this.eventsSeen++; this.onEvent?.(t) } }
      })
    })
  }

  private answer(d: Record<string, unknown>): void {
    const id = typeof d.requestId === 'string' ? d.requestId : ''
    const p = this.pending.get(id)
    if (!p) return
    this.pending.delete(id)
    clearTimeout(p.timer)
    const status = d.requestStatus as { result?: unknown; code?: unknown; comment?: unknown } | undefined
    if (status?.result === true) p.resolve((d.responseData as Record<string, unknown> | undefined) ?? {})
    else p.reject(new ObsRequestFailed(p.type, Number(status?.code) || 0, obsRequestError(p.type, status)))
  }

  request(type: string, data?: Record<string, unknown>): Promise<Record<string, unknown>> {
    const ws = this.ws
    if (!ws || this.closed) return Promise.reject(new Error('OBS is not connected.'))
    const id = `cd${++this.seq}`
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error(`OBS did not answer ${type} in time.`)) }, REQUEST_TIMEOUT_MS)
      this.pending.set(id, { type, resolve, reject, timer })
      try { ws.send(requestMessage(type, id, data)) } catch (e) { clearTimeout(timer); this.pending.delete(id); reject(e as Error) }
    })
  }

  close(): void {
    this.closed = true
    try { this.ws?.close(1000) } catch { /* already closed */ }
    this.ws = null
  }
}

export interface ObsDeps {
  settings(): ObsSettings
  /** The WebSocket server password, when OBS has one (kept encrypted by the caller). */
  password(): string
  /** LeurCast's browser-source page as the OBS computer can reach it, or null when the OBS / vMix pages are off. */
  pageUrl(): string | null
  /** The output size, for a new Browser source. */
  size(): { width: number; height: number }
  /** Whether a phone or the Control API may start OBS's stream or recording (the same switch as LeurCast's own stream). */
  allowStream?(): boolean
  emit?(s: ObsState): void
  ws?: WsFactory
  log?(level: 'info' | 'warn' | 'error', message: string): void
  /** How often OBS is read anyway, besides its events (a safety net; events normally arrive first). */
  pollMs?: number
  /** How long to wait after an event before reading, so a burst of events (a transition) is read once. */
  eventDelayMs?: number
  retryMs?: number
}

const defaultWs: WsFactory = (url) => new (globalThis as unknown as { WebSocket: new (u: string) => WsLike }).WebSocket(url)

/**
 * Round 59: LeurCast's link to OBS over obs-websocket 5. While it is on, it stays connected (reconnecting every few seconds when OBS
 * is closed), reads OBS's scenes, Studio Mode, stream and recording and LeurCast's source every 1.5 seconds, and runs what the
 * operator, the phone remote, macros and the Control API ask for. Only the address in settings, answers size-limited.
 */
export class ObsLink {
  private session: ObsSession | null = null
  private status: ObsStatus | null = null
  private error: string | null = null
  private poller: ReturnType<typeof setInterval> | null = null
  private retry: ReturnType<typeof setTimeout> | null = null
  private connecting: Promise<void> | null = null
  private reading: Promise<void> | null = null // the read of OBS's status in progress
  private queued: Promise<void> | null = null // one more read, after it: OBS changed (or an action ran) while it was being read
  private lastJson = ''
  private lastErrorLogged = ''
  private generation = 0

  constructor(private d: ObsDeps) {}

  /** Connects or disconnects after a settings or password change. */
  apply(): void {
    this.generation++
    this.stop()
    this.status = null; this.error = null
    if (this.d.settings().enabled) void this.ensure()
    this.publish()
  }

  private stop(): void {
    if (this.poller) clearInterval(this.poller)
    if (this.eventTimer) { clearTimeout(this.eventTimer); this.eventTimer = null }
    if (this.retry) clearTimeout(this.retry)
    this.poller = null; this.retry = null
    this.session?.close(); this.session = null
    this.connecting = null
  }

  state(): ObsState { return buildObsState(this.d.settings(), this.status, this.error) }

  private publish(): void {
    const st = this.state()
    const json = JSON.stringify(st)
    if (json === this.lastJson) return
    this.lastJson = json
    this.d.emit?.(st)
  }

  private fail(message: string): void {
    for (const l of this.drops.end(Date.now())) this.d.log?.('info', l)
    this.status = null
    this.error = message
    if (message !== this.lastErrorLogged) { this.lastErrorLogged = message; this.d.log?.('warn', `OBS: ${message}`) }
    this.publish()
  }

  /** Connects when not connected. Resolves either way; the state says what happened. */
  private ensure(): Promise<void> {
    if (this.session && !this.session.closed) return Promise.resolve()
    if (this.connecting) return this.connecting
    const gen = this.generation
    const s = this.d.settings()
    const session = new ObsSession(this.d.ws ?? defaultWs)
    this.connecting = session.connect(s, this.d.password()).then(async () => {
      if (gen !== this.generation) { session.close(); return }
      this.session = session
      this.lastErrorLogged = ''
      this.d.log?.('info', `OBS: connected (obs-websocket ${session.version})`)
      session.onClose = (message) => {
        if (gen !== this.generation) return
        if (this.poller) clearInterval(this.poller)
        this.poller = null; this.session = null
        this.fail(message)
        this.scheduleRetry()
      }
      session.onEvent = () => { if (gen === this.generation) this.soon() }
      await this.poll()
      if (gen === this.generation && !this.poller) this.poller = setInterval(() => void this.poll(), this.d.pollMs ?? 5000)
    }).catch((e) => {
      if (gen !== this.generation) return
      this.fail((e as Error).message)
      // A wrong password will not get better by itself: wait for the operator to change it.
      if (session.closeCode !== 4009) this.scheduleRetry()
    }).finally(() => { if (gen === this.generation) this.connecting = null })
    return this.connecting
  }

  private scheduleRetry(): void {
    if (this.retry || !this.d.settings().enabled) return
    this.retry = setTimeout(() => { this.retry = null; void this.ensure() }, this.d.retryMs ?? 3000)
  }

  // Round 172: where OBS loses frames (network, encoder or graphics) goes to LeurCast's log while OBS streams or records.
  private drops = new ObsDropWatch()
  private async watchDrops(session: ObsSession, stream: Record<string, unknown>, recording: boolean): Promise<void> {
    try {
      const c = readObsCounts(await session.request('GetStats'), stream, recording)
      for (const l of this.drops.add(c, Date.now())) this.d.log?.('info', l)
    } catch { /* only information: OBS's status is read without it */ }
  }

  private renamedLegacy = false
  private async read(session: ObsSession): Promise<ObsStatus> {
    const s = this.d.settings()
    const [version, list, studio, stream, record, inputs] = await Promise.all([
      this.status ? Promise.resolve({ obsVersion: this.status.obsVersion }) : session.request('GetVersion'),
      session.request('GetSceneList'), session.request('GetStudioModeEnabled'), session.request('GetStreamStatus'), session.request('GetRecordStatus'),
      session.request('GetInputList')
    ])
    void this.watchDrops(session, stream, record.outputActive === true)
    const scenes = readSceneList(list)
    let names = Array.isArray(inputs.inputs) ? (inputs.inputs as { inputName?: unknown }[]).map((i) => i.inputName) : []
    // Round 136: a source added before the app was renamed is still called CueDeck in OBS; it becomes LeurCast.
    const old = legacySourceToRename(names.filter((n): n is string => typeof n === 'string'), s.sourceName)
    if (old && !this.renamedLegacy) {
      this.renamedLegacy = true
      try {
        await session.request('SetInputName', { inputName: old, newInputName: s.sourceName })
        names = names.map((n) => (n === old ? s.sourceName : n))
        this.d.log?.('info', `OBS: renamed the source “${old}” (LeurCast's earlier name) to “${s.sourceName}”`)
      } catch (e) { this.d.log?.('warn', `OBS: could not rename the source “${old}” to “${s.sourceName}”: ${(e as Error).message}`) }
    }
    let item: ObsStatus['item'] = null
    if (scenes.program) {
      try {
        const r = await session.request('GetSceneItemId', { sceneName: scenes.program, sourceName: s.sourceName })
        const id = Number(r.sceneItemId)
        if (Number.isInteger(id)) {
          const en = await session.request('GetSceneItemEnabled', { sceneName: scenes.program, sceneItemId: id })
          item = { id, on: en.sceneItemEnabled === true }
        }
      } catch (e) { if (!(e instanceof ObsRequestFailed && e.code === 600)) throw e }
    }
    return {
      obsVersion: typeof version.obsVersion === 'string' ? version.obsVersion.slice(0, 40) : '', wsVersion: session.version,
      scenes: scenes.scenes, program: scenes.program, preview: scenes.preview, studioMode: studio.studioModeEnabled === true,
      streaming: stream.outputActive === true, recording: record.outputActive === true, item, sourceExists: names.includes(s.sourceName)
    }
  }

  private eventTimer: ReturnType<typeof setTimeout> | null = null
  /** Reads OBS shortly after an event (one read for a burst of events). */
  private soon(): void {
    if (this.eventTimer) return
    this.eventTimer = setTimeout(() => { this.eventTimer = null; void this.poll() }, this.d.eventDelayMs ?? 60)
  }

  /**
   * Reads OBS's status. A call made while a read is in progress waits for one more read that starts after it, so a caller always
   * gets a status read after its call (an action's result: before, a read already in progress was returned, from before the action,
   * which on a slower computer showed the stream as off just after Start stream). A burst of calls shares that one extra read.
   */
  private poll(): Promise<void> {
    if (this.reading) {
      this.queued ??= this.reading.then(() => { this.queued = null; return this.poll() })
      return this.queued
    }
    const session = this.session
    if (!session || session.closed) return Promise.resolve()
    this.reading = (async () => {
      try {
        this.status = await this.read(session)
        this.error = null
        this.publish()
      } catch (e) {
        if (!session.closed) this.fail((e as Error).message)
      }
    })().finally(() => { this.reading = null })
    return this.reading
  }

  /** Reads the status now (after an action, so the buttons light up at once). */
  async refresh(): Promise<ObsState> { await this.poll(); return this.state() }

  private async connected(): Promise<ObsSession> {
    if (!this.d.settings().enabled) throw new Error('OBS is not turned on in LeurCast (Phone, OBS and vMix).')
    await this.ensure()
    if (!this.session) throw new Error(this.error ?? 'OBS is not connected.')
    if (!this.status) await this.poll()
    if (!this.status) throw new Error(this.error ?? 'OBS is not connected.')
    return this.session
  }

  /** Runs an action in OBS. `remote` is true for phones and the Control API, which follow the stream switch for the stream and recording. */
  async run(c: ObsCommand, remote = false): Promise<ObsState> {
    if (remote && isObsStreamAction(c.action) && this.d.allowStream?.() !== true) throw new Error('Starting OBS’s stream or recording from a phone is turned off in LeurCast → Phone, OBS and vMix.')
    const session = await this.connected()
    await this.poll() // the source's state right now, so on/off toggles the right way
    const st = this.status!
    if (c.scene && !st.scenes.includes(c.scene)) throw new Error(`OBS has no scene called “${c.scene}”.`)
    for (const r of obsRequests(c, { programScene: st.program, itemId: st.item?.id ?? null, itemOn: !!st.item?.on, studioMode: st.studioMode })) await session.request(r.type, r.data)
    this.d.log?.('info', `OBS: ${c.action}${c.scene ? ` (${c.scene})` : ''}`)
    return this.refresh()
  }

  /**
   * Puts LeurCast's Browser source in the scene on program: the source already in OBS when there is one with LeurCast's name, else a
   * new Browser source showing LeurCast's page at the output size. Needs the OBS / vMix pages on, so OBS has an address to open.
   */
  async addSource(): Promise<ObsState> {
    const s = this.d.settings()
    const session = await this.connected()
    await this.poll()
    const st = this.status!
    if (!st.program) throw new Error('OBS has no scene on program.')
    if (st.item) return this.state()
    if (st.sourceExists) {
      await session.request('CreateSceneItem', { sceneName: st.program, sourceName: s.sourceName, sceneItemEnabled: true })
    } else {
      const page = this.d.pageUrl()
      if (!page) throw new Error('Turn on “Web pages for OBS, vMix and stage tablets” first: OBS shows LeurCast through that page.')
      const { width, height } = this.d.size()
      await session.request('CreateInput', { sceneName: st.program, inputName: s.sourceName, inputKind: 'browser_source', inputSettings: { url: page, width, height }, sceneItemEnabled: true })
    }
    this.d.log?.('info', `OBS: added LeurCast to the scene “${st.program}”`)
    return this.refresh()
  }

  /** "Test connection" in settings: signs in with these settings (and password) without saving them, then disconnects. */
  async check(s: ObsSettings, password: string): Promise<{ version: string; scenes: number }> {
    const session = new ObsSession(this.d.ws ?? defaultWs)
    try {
      await session.connect(s, password)
      const [v, list] = await Promise.all([session.request('GetVersion'), session.request('GetSceneList')])
      return { version: typeof v.obsVersion === 'string' ? v.obsVersion.slice(0, 40) : session.version, scenes: readSceneList(list).scenes.length }
    } finally { session.close() }
  }

  dispose(): void { this.generation++; this.stop() }
}
