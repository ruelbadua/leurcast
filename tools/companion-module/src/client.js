/**
 * A connection to CueDeck's Control API WebSocket (ws://<computer>:<port>/api/v1/ws). It keeps itself connected: after a
 * dropped network, a restarted CueDeck or a sleeping laptop it tries again, quickly at first and then every 10 seconds.
 * No Companion code in here, so it can be tested on its own (tests/round54-companion.test.ts).
 */

/** @typedef {'connecting' | 'ok' | 'bad-key' | 'off' | 'disconnected'} ConnectionState */

export class CueDeckClient {
  /**
   * @param {{ host: string, port: number, key: string, onStatus: (status: any) => void, onState: (state: ConnectionState, detail?: string) => void, WebSocketImpl?: typeof WebSocket }} opts
   */
  constructor(opts) {
    this.opts = opts
    /** @type {WebSocket | null} */
    this.ws = null
    this.stopped = false
    this.attempt = 0
    this.nextId = 1
    /** @type {Map<string, { resolve: (r: { ok: boolean, error?: string }) => void, timer: ReturnType<typeof setTimeout> }>} */
    this.pending = new Map()
    /** @type {ReturnType<typeof setTimeout> | null} */
    this.retryTimer = null
    /** @type {any} */
    this.status = null
  }

  get url() {
    const host = this.opts.host.includes(':') && !this.opts.host.startsWith('[') ? `[${this.opts.host}]` : this.opts.host
    return `ws://${host}:${this.opts.port}/api/v1/ws?key=${encodeURIComponent(this.opts.key)}`
  }

  start() {
    this.stopped = false
    this.open()
  }

  stop() {
    this.stopped = true
    if (this.retryTimer) clearTimeout(this.retryTimer)
    this.retryTimer = null
    for (const [, p] of this.pending) { clearTimeout(p.timer); p.resolve({ ok: false, error: 'disconnected' }) }
    this.pending.clear()
    try { this.ws?.close(1000) } catch { /* already closed */ }
    this.ws = null
  }

  /** @private */
  open() {
    if (this.stopped) return
    this.opts.onState('connecting')
    const Impl = this.opts.WebSocketImpl ?? WebSocket
    let ws
    try { ws = new Impl(this.url) } catch (e) { this.retry(String(e)); return }
    this.ws = ws
    let opened = false
    let ended = false
    /** Runs once per connection, whether it ended with a close or only with an error (a refused connection may give no close). */
    const end = (code, reason) => {
      if (ended || this.ws !== ws) return
      ended = true
      this.ws = null
      try { ws.close() } catch { /* not open */ }
      for (const [, p] of this.pending) { clearTimeout(p.timer); p.resolve({ ok: false, error: 'disconnected' }) }
      this.pending.clear()
      // 4001: the key was changed or the API turned off in CueDeck. A refused upgrade (wrong key, API off) ends before opening.
      if (code === 4001) { this.opts.onState(/off/i.test(reason) ? 'off' : 'bad-key', reason); this.retry(reason, 30_000); return }
      if (!opened) { this.retry('CueDeck did not accept the connection: check the address, the port, the key, and that the Control API is on.'); return }
      this.retry('connection lost')
    }
    ws.onopen = () => { opened = true; this.attempt = 0; this.opts.onState('ok') }
    ws.onmessage = (ev) => this.message(String(ev.data))
    ws.onclose = (ev) => end(ev.code, ev.reason)
    ws.onerror = () => { if (!opened) end(1006, '') } // once open, a close always follows an error
  }

  /** @private */
  retry(detail, ms) {
    if (this.stopped) return
    if (!ms) this.opts.onState('disconnected', detail)
    const wait = ms ?? Math.min(10_000, 500 * 2 ** Math.min(this.attempt, 5))
    this.attempt++
    this.retryTimer = setTimeout(() => { this.retryTimer = null; this.open() }, wait)
  }

  /** @private */
  message(text) {
    let m
    try { m = JSON.parse(text) } catch { return }
    if (m?.type === 'status' && m.status) { this.status = m.status; this.opts.onStatus(m.status) }
    else if (m?.type === 'result' && typeof m.id === 'string') {
      const p = this.pending.get(m.id)
      if (p) { clearTimeout(p.timer); this.pending.delete(m.id); p.resolve({ ok: m.ok === true, error: m.error }) }
    }
  }

  /**
   * Sends a short address ("black/toggle", "macro/<id>") and waits for CueDeck's answer.
   * @param {string} path
   * @returns {Promise<{ ok: boolean, error?: string }>}
   */
  do(path) { return this.send({ type: 'do', path }) }

  /**
   * Sends a phone-remote command, e.g. { type: 'black', state: 'on' }.
   * @param {object} command
   */
  command(command) { return this.send({ type: 'command', command }) }

  /** @private */
  send(msg) {
    const ws = this.ws
    if (!ws || ws.readyState !== 1) return Promise.resolve({ ok: false, error: 'not connected to CueDeck' })
    const id = String(this.nextId++)
    return new Promise((resolve) => {
      const timer = setTimeout(() => { this.pending.delete(id); resolve({ ok: false, error: 'CueDeck did not answer' }) }, 5000)
      this.pending.set(id, { resolve, timer })
      ws.send(JSON.stringify({ ...msg, id }))
    })
  }
}
