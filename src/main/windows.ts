import { appIcon } from './appIcon'
import { BrowserWindow, app, dialog, powerSaveBlocker, screen, type Display, type WebContents } from 'electron'
import { join } from 'path'
import type { AudienceStatus, DisplayInfo } from '@shared/types'
import type { LiveEngine } from './liveEngine'
import type { SettingsStore } from './settings'
import { chooseAudienceTarget } from '@shared/audienceTarget'
import { chooseStageTarget } from '@shared/stagePlacement'
import { placeOutput2Target } from '@shared/output2'
import { log } from './log'
import { hideCursorInFrames, muteOperatorFrames } from './webControl'
import { catchClickerKeys } from './clickerKeys'

interface Target { display: Display; fullscreen: boolean; warning: string | null }

/**
 * Takes a window out of full screen, then gives it these bounds. Leaving full screen finishes later on some systems (Linux,
 * macOS) and bounds set before that are lost, so the window stayed on the projector instead of coming back to the main display.
 */
function toWindow(win: BrowserWindow, bounds: Electron.Rectangle): void {
  if (!win.isFullScreen()) { win.setBounds(bounds); return }
  let done = false
  const set = (): void => { if (done || win.isDestroyed()) return; done = true; win.setBounds(bounds) }
  win.once('leave-full-screen', () => setTimeout(set, 50))
  setTimeout(set, 700)
  win.setFullScreen(false)
}

export class WindowManager {
  private operator: BrowserWindow | null = null
  private audience: BrowserWindow | null = null
  /** Round 81: called when the audience page crashes, just before LeurCast reloads it. */
  onAudienceCrash: (() => void) | null = null
  /** Round 162: called when the audience window closes (by hand, Alt+F4, Windows, or a display unplugged). */
  onAudienceClosed: (() => void) | null = null
  /** Round 180: the audience or the second screen opened or closed. */
  onScreens: (() => void) | null = null
  get screensOpen(): boolean { return !!this.audience || !!this.output2 }
  private mode: AudienceStatus['mode'] = 'closed'
  private warning: string | null = null
  private label: string | null = null
  private forceWindowed = false // operator (or Esc on the audience screen) turned full screen off
  private audienceDisplayId: number | null = null
  private stage: BrowserWindow | null = null
  private stageMode: AudienceStatus['mode'] = 'closed'
  private stageWarning: string | null = null
  private stageLabel: string | null = null
  private stageForceWindowed = false
  private stageDisplayId: number | null = null
  private output2: BrowserWindow | null = null
  private output2Mode: AudienceStatus['mode'] = 'closed'
  private output2Warning: string | null = null
  private output2Label: string | null = null
  private output2ForceWindowed = false
  /** Round 69: the operator asked for full screen (so the main display may be used when nothing else is free). */
  private output2Asked = false
  private output2Placing = false
  /** Round 70: full screen on the main display now (only an explicit request puts it there). */
  private output2OnMain = false

  constructor(engine: LiveEngine, private settings: SettingsStore) {
    // Audience and stage follow the published state; the operator follows its own (they differ only in rehearsal).
    engine.subscribe((s) => { this.send(this.audience, 'live:state', s); this.send(this.stage, 'live:state', s); this.send(this.output2, 'live:state', s) })
    engine.subscribeWorking((s) => this.send(this.operator, 'live:state', s))
    settings.onChange((key, all) => {
      this.broadcast('settings:changed', all)
      if (key === 'audienceDisplayId' && this.audience) this.place()
      if ((key === 'stageDisplayId' || key === 'audienceDisplayId') && this.stage) this.placeStage()
      if ((key === 'output2' || key === 'stageDisplayId' || key === 'audienceDisplayId') && this.output2) this.placeOutput2()
    })
    const onDisplays = (type: 'added' | 'removed' | 'changed') => () => {
      this.send(this.operator, 'display:event', { type })
      if (this.audience) this.place()
      if (this.stage) this.placeStage()
      if (this.output2) this.placeOutput2()
    }
    screen.on('display-added', onDisplays('added'))
    screen.on('display-removed', onDisplays('removed'))
    screen.on('display-metrics-changed', onDisplays('changed'))
  }

  getOperator(): BrowserWindow | null { return this.operator }
  /**
   * A small picture of what the audience screen shows now (JPEG), for the Live monitor while a web page or video plays there and
   * for the phone remote. null when the audience screen is not open.
   */
  async snapshot(width = 640, quality = 70): Promise<Buffer | null> {
    const w = this.audience
    if (!w || w.isDestroyed()) return null
    try {
      const img = await w.webContents.capturePage()
      if (img.isEmpty()) return null
      const s = img.getSize()
      return (s.width > width ? img.resize({ width, quality: 'good' }) : img).toJPEG(quality)
    } catch { return null }
  }
  /** The windows the audience sees (main audience screen, then the second screen), when open. */
  outputWindows(): BrowserWindow[] { return [this.audience, this.output2].filter((w): w is BrowserWindow => !!w && !w.isDestroyed()) }

  isAudience(wc: WebContents): boolean { return !!this.audience && !this.audience.isDestroyed() && this.audience.webContents === wc }

  /** Full screen on/off for the audience screen. Only moves the window; live state is never touched. */
  setFullscreenPreference(on: boolean): AudienceStatus {
    this.forceWindowed = !on
    if (this.audience) this.place()
    return this.status()
  }

  /** Asked before LeurCast closes: null = close without asking, otherwise the text to show (what would stop). */
  confirmQuit: (() => string | null) | null = null
  private quitAgreed = false
  /** Closing without asking (installing an update, or the quit was already agreed elsewhere). */
  allowQuit(): void { this.quitAgreed = true }
  private quitAsking = false
  private quitSeen = false
  private quitToken = 0
  private quitFallback: ReturnType<typeof setTimeout> | null = null
  /** The operator window showed the quit question (so the system dialog is not needed). */
  quitShown(): void { this.quitSeen = true }
  /** The operator answered the quit question in LeurCast's own dialog. */
  quitAnswer(yes: boolean): void {
    this.quitAsking = false
    if (this.quitFallback) { clearTimeout(this.quitFallback); this.quitFallback = null }
    if (!yes) return
    this.quitAgreed = true
    this.operator?.close()
  }

  isOperator(wc: WebContents): boolean { return !!this.operator && this.operator.webContents === wc }

  private webPrefs() {
    return {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  }

  private load(win: BrowserWindow, route: string): void {
    const url = process.env['ELECTRON_RENDERER_URL']
    if (!app.isPackaged && url) void win.loadURL(`${url}#/${route}`)
    else void win.loadFile(join(__dirname, '../renderer/index.html'), { hash: `/${route}` })
  }

  private harden(win: BrowserWindow): void {
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    win.webContents.on('will-navigate', (e) => e.preventDefault())
    // Round 129: a clicker's Next / Previous that lands in an embedded web page goes to the operator as Next / Previous.
    catchClickerKeys(win, (m) => {
      const op = this.operator
      if (op && !op.isDestroyed()) op.webContents.send('remote:command', { type: m, clicker: true })
    })
  }

  /** `reveal`: who decides when the window appears (the splash screen hands over once its animation has settled). */
  createOperator(reveal?: (show: () => void) => void): void {
    const win = new BrowserWindow({
      icon: appIcon(),
      width: 1440, height: 860, minWidth: 1100, minHeight: 680,
      show: false, backgroundColor: '#0f141c', title: 'LeurCast',
      webPreferences: this.webPrefs()
    })
    win.setMenuBarVisibility(false)
    this.harden(win)
    muteOperatorFrames(win)
    // The operator window opens maximized (it holds the whole workspace); the size above is what it restores to.
    win.once('ready-to-show', () => {
      const show = () => { if (win.isDestroyed()) return; win.maximize(); win.show(); win.focus() }
      if (reveal) reveal(show); else show()
    })
    win.webContents.on('render-process-gone', (_e, d) => {
      log('error', `Operator renderer gone: ${d.reason}`)
      win.reload() // live state is in the main process, so output is unaffected
    })
    // Closing the operator window closes LeurCast: ask first (and say what would stop), unless the quit was already agreed.
    win.on('close', (e) => {
      if (this.quitAgreed || !this.confirmQuit) return
      const detail = this.confirmQuit()
      if (detail === null) return
      e.preventDefault()
      // Asked in LeurCast's own dialog, like every other question in the app. If the window cannot answer (it is hung or still
      // loading), the system's dialog asks instead after a moment, so LeurCast can always be closed.
      if (this.quitAsking) return
      this.quitAsking = true
      const token = ++this.quitToken
      this.quitFallback = setTimeout(() => {
        if (token !== this.quitToken || !this.quitAsking || this.quitSeen) return
        this.quitAsking = false
        const r = dialog.showMessageBoxSync(win, { type: 'question', buttons: ['Quit LeurCast', 'Cancel'], defaultId: 1, cancelId: 1, noLink: true, title: 'Quit LeurCast', message: 'Quit LeurCast?', detail })
        if (r === 0) { this.quitAgreed = true; win.close() }
      }, 1500)
      this.quitSeen = false
      win.webContents.send('app:confirmQuit', detail)
    })
    win.on('closed', () => {
      this.operator = null
      this.audience?.destroy()
      this.stage?.destroy()
      this.output2?.destroy()
      app.quit()
    })
    this.load(win, 'operator')
    this.operator = win
  }

  listDisplays(): DisplayInfo[] {
    const primary = screen.getPrimaryDisplay().id
    return screen.getAllDisplays().map((d, i) => ({
      id: d.id,
      primary: d.id === primary,
      width: d.size.width,
      height: d.size.height,
      label: `Display ${i + 1}${d.id === primary ? ' (main)' : ''} – ${d.size.width}×${d.size.height}`
    }))
  }

  private resolveTarget(): Target {
    const all = screen.getAllDisplays()
    const primary = screen.getPrimaryDisplay()
    const r = chooseAudienceTarget(all, primary.id, this.settings.get('audienceDisplayId'), this.forceWindowed)
    return { display: all.find((d) => d.id === r.displayId) ?? primary, fullscreen: r.fullscreen, warning: r.warning }
  }

  private place(): void {
    const win = this.audience
    if (!win || win.isDestroyed()) return
    const t = this.resolveTarget()
    if (t.fullscreen) {
      win.setFullScreen(false)
      win.setBounds(t.display.bounds)
      win.setFullScreen(true)
      win.setAlwaysOnTop(true, 'screen-saver')
    } else {
      win.setAlwaysOnTop(false)
      const wa = t.display.workArea
      toWindow(win, { x: wa.x + Math.max(0, wa.width - 980), y: wa.y + 60, width: 960, height: 540 })
    }
    this.mode = t.fullscreen ? 'fullscreen' : 'windowed'
    this.label = t.fullscreen ? this.labelFor(t.display) : 'Window on main display'
    this.warning = t.warning
    this.audienceDisplayId = t.fullscreen ? t.display.id : null
    this.pushStatus()
    if (this.stage) this.placeStage() // the stage must never land on the audience's display
  }

  private labelFor(d: Display): string {
    return this.listDisplays().find((x) => x.id === d.id)?.label ?? `Display ${d.id}`
  }

  private wakeLockId: number | null = null
  /** On while either audience screen is open. */
  private syncWakeLock(): void { this.setWakeLock(!!this.audience || !!this.output2) }

  /** Keeps the projector's computer from sleeping while the audience output is open. */
  private setWakeLock(on: boolean): void {
    if (on && this.wakeLockId === null) this.wakeLockId = powerSaveBlocker.start('prevent-display-sleep')
    if (!on && this.wakeLockId !== null) {
      if (powerSaveBlocker.isStarted(this.wakeLockId)) powerSaveBlocker.stop(this.wakeLockId)
      this.wakeLockId = null
    }
  }

  openAudience(): AudienceStatus {
    if (this.audience && !this.audience.isDestroyed()) {
      this.audience.focus()
      return this.status()
    }
    const win = new BrowserWindow({
      icon: appIcon(),
      width: 960, height: 540, show: false, backgroundColor: '#000000',
      title: 'Audience Output', autoHideMenuBar: true,
      // The audience screen plays video and audio when the operator asks, with no click needed on this window.
      // Never slowed down as a background window: the projector is never the focused window, and a throttled one drops video frames.
      webPreferences: { ...this.webPrefs(), autoplayPolicy: 'no-user-gesture-required' as const, backgroundThrottling: false }
    })
    win.setMenuBarVisibility(false)
    this.harden(win)
    hideCursorInFrames(win) // web pages set their own mouse pointer: never show one on the audience screen
    win.once('ready-to-show', () => win.show())
    win.webContents.on('render-process-gone', (_e, d) => {
      log('error', `Audience renderer gone: ${d.reason}`)
      this.onAudienceCrash?.() // Round 81: a playing video carries on after the reload instead of stopping
      win.reload() // audience re-pulls live state on load
    })
    win.on('closed', () => {
      this.audience = null
      this.onAudienceClosed?.() // Round 162: the video's time carries on without the window
      this.syncWakeLock()
      this.audienceDisplayId = null
      if (this.stage) this.placeStage()
      this.forceWindowed = false
      this.mode = 'closed'
      this.label = null
      this.warning = null
      this.pushStatus()
    })
    this.audience = win
    this.syncWakeLock()
    this.load(win, 'audience')
    this.place()
    return this.status()
  }

  closeAudience(): AudienceStatus {
    this.audience?.close()
    return this.status()
  }

  status(): AudienceStatus {
    return { open: !!this.audience, mode: this.mode, displayLabel: this.label, warning: this.warning }
  }

  private pushStatus(): void { this.send(this.operator, 'audience:status', this.status()) }

  private send(win: BrowserWindow | null, channel: string, payload: unknown): void {
    if (win && !win.isDestroyed()) win.webContents.send(channel, payload)
    if (channel === 'audience:status' || channel === 'output2:status') this.onScreens?.()
  }

  sendOperator(channel: string, payload: unknown): void { this.send(this.operator, channel, payload) }

  /** Round 58: flashes a screen's name on it ("all" = every open screen). Answers which screens were open to show it. */
  identify(role: 'audience' | 'stage' | 'output2' | 'all'): string[] {
    const wins: [string, BrowserWindow | null][] = [['audience', this.audience], ['stage', this.stage], ['output2', this.output2]]
    const shown: string[] = []
    for (const [r, w] of wins) {
      if ((role === 'all' || role === r) && w && !w.isDestroyed()) { w.webContents.send('screens:identify', r); shown.push(r) }
    }
    return shown
  }

  /** The screens the audience and the band can see (not the operator window). */
  sendOutputs(channel: string, payload: unknown): void {
    this.send(this.audience, channel, payload)
    this.send(this.stage, channel, payload)
    this.send(this.output2, channel, payload)
  }

  broadcast(channel: string, payload: unknown): void {
    this.send(this.operator, channel, payload)
    this.send(this.audience, channel, payload)
    this.send(this.stage, channel, payload)
    this.send(this.output2, channel, payload)
  }

  sendToStage(channel: string, payload: unknown): void { this.send(this.stage, channel, payload) }

  // ---------- Stage display ----------
  isStage(wc: WebContents): boolean { return !!this.stage && !this.stage.isDestroyed() && this.stage.webContents === wc }

  setStageFullscreen(on: boolean): AudienceStatus {
    this.stageForceWindowed = !on
    if (this.stage) this.placeStage()
    return this.stageStatus()
  }

  private placeStage(): void {
    const win = this.stage
    if (!win || win.isDestroyed()) return
    const all = screen.getAllDisplays()
    const primary = screen.getPrimaryDisplay()
    const r = chooseStageTarget(all, primary.id, this.audienceDisplayId, this.settings.get('stageDisplayId'), this.stageForceWindowed)
    const display = all.find((d) => d.id === r.displayId) ?? primary
    if (r.fullscreen) {
      win.setFullScreen(false)
      win.setBounds(display.bounds)
      win.setFullScreen(true)
      win.setAlwaysOnTop(true, 'screen-saver')
    } else {
      win.setAlwaysOnTop(false)
      const wa = display.workArea
      toWindow(win, { x: wa.x + 40, y: wa.y + Math.max(0, wa.height - 420), width: 640, height: 360 })
    }
    this.stageMode = r.fullscreen ? 'fullscreen' : 'windowed'
    this.stageLabel = r.fullscreen ? this.labelFor(display) : 'Window on main display'
    this.stageWarning = r.warning
    this.stageDisplayId = r.fullscreen ? display.id : null
    this.pushStageStatus()
    if (this.output2) this.placeOutput2() // the second screen must never land on the stage's display
  }

  openStage(): AudienceStatus {
    if (this.stage && !this.stage.isDestroyed()) {
      this.stage.focus()
      return this.stageStatus()
    }
    const win = new BrowserWindow({
      icon: appIcon(),
      width: 640, height: 360, show: false, backgroundColor: '#000000', title: 'Stage Display', autoHideMenuBar: true,
      webPreferences: { ...this.webPrefs(), autoplayPolicy: 'no-user-gesture-required' as const, backgroundThrottling: false }
    })
    win.setMenuBarVisibility(false)
    this.harden(win)
    win.once('ready-to-show', () => win.show())
    win.webContents.on('render-process-gone', (_e, d) => {
      log('error', `Stage renderer gone: ${d.reason}`)
      win.reload() // the stage re-reads everything it shows when it loads
    })
    win.on('closed', () => {
      this.stage = null
      this.stageDisplayId = null
      this.stageMode = 'closed'
      this.stageLabel = null
      this.stageWarning = null
      this.stageForceWindowed = false
      this.pushStageStatus()
    })
    this.stage = win
    this.load(win, 'stage')
    this.placeStage()
    return this.stageStatus()
  }

  closeStage(): AudienceStatus {
    this.stage?.close()
    return this.stageStatus()
  }

  stageStatus(): AudienceStatus {
    return { open: !!this.stage, mode: this.stageMode, displayLabel: this.stageLabel, warning: this.stageWarning }
  }

  private pushStageStatus(): void { this.send(this.operator, 'stage:status', this.stageStatus()) }

  // ---------- Second audience screen ----------
  isOutput2(wc: WebContents): boolean { return !!this.output2 && !this.output2.isDestroyed() && this.output2.webContents === wc }

  setOutput2Fullscreen(on: boolean): AudienceStatus {
    this.output2ForceWindowed = !on
    this.output2Asked = on
    if (this.output2) this.placeOutput2(true)
    return this.output2Status()
  }

  private placeOutput2(explicit = false): void {
    const win = this.output2
    if (!win || win.isDestroyed()) return
    const all = screen.getAllDisplays()
    const primary = screen.getPrimaryDisplay()
    const r = placeOutput2Target(all, primary.id, this.audienceDisplayId, this.stageDisplayId, this.settings.get('output2').displayId, this.output2ForceWindowed,
      { asked: this.output2Asked, explicit, onMainNow: this.output2OnMain })
    const display = all.find((d) => d.id === r.displayId) ?? primary
    this.output2Placing = true
    if (r.fullscreen) {
      win.setFullScreen(false)
      win.setBounds(display.bounds)
      win.setFullScreen(true)
      // Never above everything on the operator's own main display: Esc or the button brings the window back.
      if (display.id !== primary.id) win.setAlwaysOnTop(true, 'screen-saver'); else win.setAlwaysOnTop(false)
    } else {
      win.setAlwaysOnTop(false)
      const wa = display.workArea
      toWindow(win, { x: wa.x + 60, y: wa.y + 80, width: 800, height: 450 })
    }
    setTimeout(() => { this.output2Placing = false }, 900)
    this.output2Mode = r.fullscreen ? 'fullscreen' : 'windowed'
    this.output2OnMain = r.fullscreen && display.id === primary.id
    this.output2Label = r.fullscreen ? this.labelFor(display) : display.id === primary.id ? 'Window on main display' : `Window on ${this.labelFor(display)}`
    this.output2Warning = r.warning
    this.send(this.operator, 'output2:status', this.output2Status())
  }

  openOutput2(): AudienceStatus {
    if (this.output2 && !this.output2.isDestroyed()) {
      this.output2.focus()
      return this.output2Status()
    }
    const win = new BrowserWindow({
      icon: appIcon(),
      width: 800, height: 450, show: false, backgroundColor: '#000000', title: 'Second Screen', autoHideMenuBar: true,
      webPreferences: { ...this.webPrefs(), autoplayPolicy: 'no-user-gesture-required' as const, backgroundThrottling: false }
    })
    win.setMenuBarVisibility(false)
    this.harden(win)
    hideCursorInFrames(win)
    win.once('ready-to-show', () => win.show())
    win.webContents.on('render-process-gone', (_e, d) => {
      log('error', `Second screen renderer gone: ${d.reason}`)
      win.reload()
    })
    // Full screen left or entered by the system (a key, the window manager): the buttons follow what the window really is.
    const follow = (): void => {
      if (this.output2Placing || win.isDestroyed()) return
      const fs = win.isFullScreen()
      if (fs === (this.output2Mode === 'fullscreen')) return
      this.output2Mode = fs ? 'fullscreen' : 'windowed'
      this.output2ForceWindowed = !fs
      this.output2Asked = fs
      if (!fs) { this.output2Label = 'Window on main display'; this.output2OnMain = false }
      this.send(this.operator, 'output2:status', this.output2Status())
    }
    win.on('leave-full-screen', follow)
    win.on('enter-full-screen', follow)
    win.on('closed', () => {
      this.output2 = null
      this.output2Asked = false
      this.output2OnMain = false
      this.output2Mode = 'closed'
      this.output2Label = null
      this.output2Warning = null
      this.output2ForceWindowed = false
      this.syncWakeLock()
      this.send(this.operator, 'output2:status', this.output2Status())
    })
    this.output2 = win
    this.syncWakeLock()
    this.load(win, 'output2')
    this.placeOutput2()
    return this.output2Status()
  }

  closeOutput2(): AudienceStatus {
    this.output2?.close()
    return this.output2Status()
  }

  output2Status(): AudienceStatus {
    return { open: !!this.output2, mode: this.output2Mode, displayLabel: this.output2Label, warning: this.output2Warning }
  }
}
