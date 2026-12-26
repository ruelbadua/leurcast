import { clipboard, Menu, net, session, shell, WebContentsView, type BrowserWindow, type IpcMain, type IpcMainInvokeEvent } from 'electron'
import { findLyrics, parseRawPage, READ_PAGE, type ReadResult } from '@shared/lyricsImport'
import { adCss, isAdRequest } from '@shared/adRules'
import { isLyricsOptions, isResultsPage, isSearchEngine, isWebPage, loadProblem, MAX_PICKED, NO_PAGE, READ_SELECTION, searchUrl, type LyricsOptions, type LyricsPage } from '@shared/lyricsSearch'

/**
 * Round 181: the browser inside the Songs page (looking up lyrics). Google does not let itself be put in a frame of another page, so
 * this is a page of its own, like a browser tab, laid over the panel's empty area: the site is shown as it is, except that
 * (since Round 190) advertisements are left out while the operator wants that; see shared/adRules.ts. Nothing is worked around: a page that
 * refuses, asks to sign in or wants its ads allowed is shown just so.
 *
 * It is kept apart from LeurCast: its own cookies, no preload (a site cannot reach the app), no permissions, no downloads, no pop-up
 * windows or message boxes over the operator's screen, and no sound (the speakers belong to the service). It exists only while the
 * panel is open, and never on the audience screen, the stage or the stream.
 */
const PARTITION = 'persist:lyrics-search'
/** With the panel out of sight this long, the page is closed to give its memory back; it is loaded again when the panel is back. */
const REST_MS = 10 * 60_000

export class LyricsBrowser {
  private view: WebContentsView | null = null
  private host: BrowserWindow | null = null
  private page: LyricsPage = { ...NO_PAGE }
  private shown = false
  private dark: boolean | null = null
  private rest: ReturnType<typeof setTimeout> | null = null
  private resume = ''
  private asked = ''
  /** "Import this song" was pressed on the results: the page opened next is read when it is there. */
  private waiting = false
  private options: LyricsOptions = { ads: true, auto: true }
  /** Back and Forward show a page again; only a result that is opened is read by itself. */
  private stepping = false

  constructor(private operator: () => BrowserWindow | null, private send: (channel: string, payload: unknown) => void, private o: { live?: () => boolean; move?: (dir: 'next' | 'previous') => void } = {}) {}

  private tell(p: Partial<LyricsPage> = {}): void {
    const wc = this.view?.webContents
    if (wc && !wc.isDestroyed()) Object.assign(this.page, { canBack: wc.navigationHistory.canGoBack(), canForward: wc.navigationHistory.canGoForward() })
    Object.assign(this.page, p)
    this.send('lyrics:page', this.page)
  }

  private make(): WebContentsView | null {
    const win = this.operator()
    if (!win || win.isDestroyed()) return null
    if (this.view && this.host === win) return this.view
    this.drop()
    const ses = session.fromPartition(PARTITION)
    ses.setPermissionRequestHandler((_w, _p, cb) => cb(false))
    ses.setPermissionCheckHandler(() => false)
    ses.removeAllListeners('will-download')
    ses.on('will-download', (e) => e.preventDefault())
    ses.webRequest.onBeforeRequest((d, done) => done({ cancel: this.options.ads && d.resourceType !== 'mainFrame' && isAdRequest(d.url) }))
    const view = new WebContentsView({ webPreferences: { session: ses, sandbox: true, contextIsolation: true, nodeIntegration: false, disableDialogs: true, spellcheck: false, autoplayPolicy: 'document-user-activation-required', disableHtmlFullscreenWindowResize: true } })
    const wc = view.webContents
    view.setBackgroundColor('#ffffff')
    view.setVisible(false)
    wc.setAudioMuted(true)
    wc.setWindowOpenHandler(({ url }) => { if (isWebPage(url)) void this.load(url); return { action: 'deny' } })
    wc.on('will-navigate', (e) => { if (!isWebPage(e.url)) e.preventDefault() })
    wc.on('will-prevent-unload', (e) => e.preventDefault())
    wc.on('did-start-loading', () => this.tell({ loading: true }))
    wc.on('did-stop-loading', () => { this.tell({ loading: false }); if (this.waiting && this.page.ready && !this.page.problem && !isResultsPage(this.page.url)) { this.waiting = false; void this.read().then((r) => this.send('lyrics:read', r)) } })
    wc.on('did-start-navigation', (e) => { if (e.isMainFrame && !e.isSameDocument) this.tell({ problem: null }) })
    wc.on('did-navigate', (_e, url) => {
      const opened = this.options.auto && !this.stepping && !this.waiting && isResultsPage(this.page.url) && !isResultsPage(url)
      this.stepping = false
      this.tell({ url, ready: true, problem: null })
      if (this.options.ads) void wc.insertCSS(adCss(url), { cssOrigin: 'user' }).catch(() => undefined)
      if (opened) { this.waiting = true; this.send('lyrics:waiting', true) }
    })
    wc.on('did-navigate-in-page', (_e, url, main) => { if (main) { this.stepping = false; this.tell({ url }) } })
    wc.on('page-title-updated', (_e, title) => this.tell({ title }))
    wc.on('did-fail-load', (_e, code, desc, url, main) => { const problem = main ? loadProblem(net.isOnline() ? code : code === -3 ? -3 : -106, desc, url) : null; if (problem) { this.stepping = false; this.hide(); this.tell({ url, loading: false, ready: false, problem }) } })
    wc.on('render-process-gone', (_e, d) => { if (d.reason === 'clean-exit') return; const url = this.page.url; this.drop(); this.tell({ url, loading: false, ready: false, problem: { offline: false, text: 'This page stopped working. Try again, or open another result.' } }) })
    // A clicker keeps moving the live slides while this page has the keyboard (Round 129); the arrows stay with the page.
    wc.on('before-input-event', (e, i) => {
      if (i.type !== 'keyDown' || i.control || i.alt || i.meta || (i.key !== 'PageDown' && i.key !== 'PageUp') || !this.o.live?.()) return
      e.preventDefault()
      if (!i.isAutoRepeat) this.o.move?.(i.key === 'PageDown' ? 'next' : 'previous')
    })
    wc.on('context-menu', (_e, p) => {
      Menu.buildFromTemplate([
        { label: 'Use as the words of a song', enabled: !!p.selectionText.trim(), click: () => void this.selection().then((t) => this.send('lyrics:picked', t)) },
        ...(isWebPage(p.linkURL) && isResultsPage(this.page.url) ? [{ label: 'Import the song from this result', click: () => { this.waiting = true; this.send('lyrics:waiting', true); void this.load(p.linkURL) } }] : []),
        { type: 'separator' as const },
        { label: 'Copy', role: 'copy', enabled: !!p.selectionText.trim() },
        { label: 'Paste', role: 'paste', visible: p.isEditable },
        { type: 'separator' },
        { label: 'Back', enabled: wc.navigationHistory.canGoBack(), click: () => this.go('back') },
        { label: 'Reload', click: () => this.go('reload') }
      ]).popup({ window: win })
    })
    win.contentView.addChildView(view)
    this.host = win
    this.view = view
    win.once('closed', this.drop)
    win.webContents.on('did-start-navigation', this.operatorLeft) // the operator's page was reloaded: nothing may stay lying over it
    this.scheme()
    return view
  }
  private operatorLeft = (e: { isMainFrame: boolean; isSameDocument: boolean }): void => { if (e.isMainFrame && !e.isSameDocument) this.close() }

  private drop = (): void => {
    const { view, host } = this
    this.view = this.host = null
    this.shown = false
    if (this.rest) { clearTimeout(this.rest); this.rest = null }
    if (!view) return
    if (host && !host.isDestroyed()) { host.removeListener('closed', this.drop); host.webContents.removeListener('did-start-navigation', this.operatorLeft as never); host.contentView.removeChildView(view) }
    if (!view.webContents.isDestroyed()) view.webContents.close()
  }

  /** Pages that have a dark look show it when LeurCast is dark. Only this page is told, never the pages on the screens. */
  private scheme(): void {
    const wc = this.view?.webContents
    if (!wc || wc.isDestroyed() || this.dark === null) return
    try {
      if (!wc.debugger.isAttached()) wc.debugger.attach('1.3')
      void wc.debugger.sendCommand('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: this.dark ? 'dark' : 'light' }] }).catch(() => undefined)
    } catch { /* the page keeps the look of the system */ }
  }

  private async load(url: string): Promise<void> {
    const v = this.make()
    if (!v || !isWebPage(url)) return
    this.resume = ''
    this.tell({ loading: true, problem: null })
    await v.webContents.loadURL(url).catch(() => undefined) // did-fail-load says why
  }
  search(engine: unknown, query: unknown): boolean {
    const url = isSearchEngine(engine) && typeof query === 'string' ? searchUrl(engine, query, this.options.ads) : null
    if (!url) return false
    this.asked = query as string
    this.waiting = this.stepping = false
    void this.load(url)
    return true
  }
  go(where: unknown): void {
    const wc = this.view?.webContents
    if (where === 'reload' && (!wc || this.page.problem)) { if (this.page.url) void this.load(this.page.url); return }
    if (!wc) return
    if (where === 'back' || where === 'forward') this.stepping = true
    if (where === 'back' && wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack()
    if (where === 'forward' && wc.navigationHistory.canGoForward()) wc.navigationHistory.goForward()
    if (where === 'reload') wc.reload()
    if (where === 'stop') wc.stop()
  }

  private hide(): void { this.view?.setVisible(false); this.shown = false }
  /**
   * Lays the page over the panel (`rect` in window pixels), or takes it away. A native page is always above LeurCast's own, so it goes
   * whenever a dialog, a menu or the guide is over the panel; a still picture of it is given back to stand in its place.
   */
  async place(rect: unknown, dark: unknown): Promise<string | null> {
    if (typeof dark === 'boolean' && dark !== this.dark) { this.dark = dark; this.scheme() }
    const r = rect as { x: number; y: number; width: number; height: number } | null
    if (r && [r.x, r.y, r.width, r.height].every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n < 20_000)) {
      if (this.rest) { clearTimeout(this.rest); this.rest = null }
      if (!this.view && this.resume) void this.load(this.resume)
      const v = this.view
      if (!v) return null
      const x = Math.round(r.x), y = Math.round(r.y)
      v.setBounds({ x, y, width: Math.max(1, Math.round(r.x + r.width) - x), height: Math.max(1, Math.round(r.y + r.height) - y) })
      if (!this.shown) { v.setVisible(true); this.shown = true }
      return null
    }
    const v = this.view
    if (!v) return null
    this.rest ??= setTimeout(() => { this.rest = null; this.resume = this.page.url; this.drop(); this.tell({ ready: false, loading: false }) }, REST_MS)
    if (!this.shown) return null
    this.shown = false
    const picture = await Promise.race([v.webContents.capturePage().then((i) => (i.isEmpty() ? null : `data:image/jpeg;base64,${i.toJPEG(80).toString('base64')}`)).catch(() => null), new Promise<null>((ok) => { setTimeout(() => ok(null), 250) })])
    if (!this.shown && this.view === v) v.setVisible(false)
    return picture
  }

  /** Only what the operator selected, and only when they ask for it. */
  async selection(): Promise<string> {
    const wc = this.view?.webContents
    if (!wc || wc.isDestroyed()) return ''
    for (const f of wc.mainFrame.framesInSubtree) {
      const t: unknown = await f.executeJavaScript(READ_SELECTION).catch(() => '')
      if (typeof t === 'string' && t.trim()) return t.slice(0, MAX_PICKED)
    }
    return ''
  }
  /**
   * Round 182: finds the song on the page that is open, because the operator pressed the button for it. Only what the page shows is read,
   * once, in a world of its own that the page's scripts cannot reach; what comes back is treated as words, never as anything else.
   */
  async read(): Promise<ReadResult> {
    const wc = this.view?.webContents, url = this.page.url
    if (!wc || wc.isDestroyed() || !this.page.ready) return { ok: false, why: 'Open a page with the words of the song first.' }
    let last: ReadResult = { ok: false, why: 'The words could not be read from this page. Drag over them and press “Use selected text”.' }
    for (let i = 0; i < 4; i++) { // some pages fill themselves in a moment after they opened
      if (i) await new Promise((ok) => { setTimeout(ok, 600) })
      if (wc.isDestroyed() || this.view?.webContents !== wc || this.page.url !== url) return { ok: false, why: 'Another page was opened meanwhile. Press Import this song again.' }
      const got: unknown = await Promise.race([wc.executeJavaScriptInIsolatedWorld(1882, [{ code: READ_PAGE }]).catch(() => null), new Promise<null>((ok) => { setTimeout(() => ok(null), 5000) })])
      const raw = parseRawPage(got)
      if (!raw) continue
      const r = findLyrics({ ...raw, url }, this.asked)
      if (r.ok || !last.ok) last = r
      if (r.ok && (i > 0 || !r.song.doubts.length)) break
    }
    return last
  }
  /** On the results: wait for the result the operator opens next. */
  wait(on: unknown): void { this.waiting = on === true }
  set(o: unknown): void {
    if (!isLyricsOptions(o)) return
    const again = o.ads !== this.options.ads
    this.options = { ads: o.ads, auto: o.auto }
    if (again && this.view && this.page.ready) { this.stepping = true; this.view.webContents.reload() }
  }
  /** In the computer's own browser: for a page that will not work here. */
  outside(): void { if (isWebPage(this.page.url)) void shell.openExternal(this.page.url) }
  close(): void { this.drop(); this.waiting = false; this.resume = ''; this.page = { ...NO_PAGE }; this.tell() }

  register(ipc: IpcMain, operatorOnly: (e: IpcMainInvokeEvent) => void): void {
    const on = (name: string, fn: (...a: unknown[]) => unknown): void => ipc.handle(`lyrics:${name}`, (e, ...a) => { operatorOnly(e); return fn(...a) })
    on('search', (engine, q) => this.search(engine, q))
    on('go', (w) => this.go(w))
    on('place', (r, dark) => this.place(r, dark))
    on('selection', () => this.selection())
    on('read', () => this.read())
    on('wait', (v) => this.wait(v))
    on('options', (o) => this.set(o))
    on('copied', async () => (await clipboard.readText()).slice(0, MAX_PICKED))
    on('outside', () => this.outside())
    on('close', () => this.close())
  }
}
