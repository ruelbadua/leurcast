import type { CameraWall } from './cameraWall'
import { parseSeen } from '../shared/cameraWall'
import { MIRROR_END_JPEG } from './webMirror'
import { WebPicturePoll, type WebPictures } from './webPictures'
import { LOOP_VIDEO_FILE, type LoopVideoEntry } from '../shared/loopVideo'
import { fontMime } from '@shared/fonts'
import type { RemoteDesign } from '../shared/remoteDesign'
import { randomBytes } from 'node:crypto'
import { createReadStream, statSync } from 'node:fs'
import http from 'node:http'
import { Socket, type AddressInfo } from 'node:net'
import { transitionAnimations } from '../shared/animation'
import type { BrowserOutput } from '../shared/browserOutput'
import type { OutputFrame } from '../shared/types'
import { parseQuickRequest, type ChatMessage, type QuickRequest } from '../shared/chat'
import type { PhoneChatResult } from './chatService'
import { parseRemoteCommand, phoneAskedSeconds, type NetworkSettings, type RemoteCommand, type RemoteOutline, type RemoteState } from '../shared/remote'
import type { StagePayload } from '../shared/stagePayload'
import { RemoteAuth, safeEqual } from './remoteAuth'
import { ALL_PERMISSIONS, commandAllowed, roleOf, type RemoteAccess, type RemotePermission } from '../shared/remoteUsers'
import { memoOf, nextSend, partsOf, type DeltaMemo, type Parts } from './syncDelta'
import { SOUND_TAP_JS, appManifest, deskManifest, outputPage, remotePage, stagePage } from './web/pages'
import { deskPage } from './web/deskPage'
import { deskApproval, deskName, deskNote, deskOn, isDeskSecret, type DeskDevice, type DeskExtras, type DeskLibrary } from '../shared/desk'
import type { DeskPairing } from './deskPairing'
import { APP_ICON_PNG, NOSLEEP_MP4 } from './web/keepAwake'
import { commandFromPath, controlKeyFrom, controlStatus, doSegments, KeyGuard, MAX_CONTROL_LIVE_CLIENTS, parseControlMessage } from '../shared/controlApi'
import type { Duplex } from 'node:stream'
import { acceptKey, ControlSocket } from './controlSocket'
import { parseWebControl, type WebControlCommand, type WebControlResult } from '../shared/webControl'

export interface MediaFile { path: string; mime: string }

export interface WebServerDeps {
  network(): NetworkSettings
  outputKey(): string
  /** Round 52: the Control API key, or '' while the API is off (or not in the licence). */
  controlKey?(): string
  /** True when browser-source pages may be loaded: the operator turned them on, or the app's own stream renderer needs them. */
  outputAllowed(): boolean
  churchName(): string
  remoteDesign?(): RemoteDesign
  state(): RemoteState
  output(): BrowserOutput
  /** Round 173: the slides of an announcement loop that is on now. */
  slideshow?(presentationId: number): OutputFrame[] | null
  stage(): StagePayload
  outline(): RemoteOutline
  /** `by` names who asked: the person's name (or role) on a phone, or the Control API. */
  execute(cmd: RemoteCommand, by?: string): Promise<void>
  chatList(since: number): { messages: ChatMessage[]; lastId: number; epoch: number }
  chatPost(client: string, name: unknown, text: unknown): PhoneChatResult
  /** Shows a short announcement over the screens. May throw with a message the phone can show. */
  quick(req: QuickRequest, byPerson?: boolean): void
  /** Round 208: the small copy of a video (640 wide) for the technician desk's monitor; null when there is none (yet). */
  smallVideo?(id: number): Promise<MediaFile | null>
  /** Round 208: whether a picture is one plain colour (a page that has not drawn anything yet). */
  plainPicture?(jpeg: Buffer): boolean
  media(id: number, thumb?: boolean): MediaFile | null | Promise<MediaFile | null> // thumb: a video's poster picture (phone thumbnails)
  /** Round 69: the media library's photos, for Quick show on the phone. */
  photos?(q: string): { list: { id: number; name: string; kind: 'image' | 'video' }[]; total: number }
  /** Where an added font's file is (the stream and OBS pages load the fonts imported presentations use). */
  fontPath?(file: string): string | null
  /** Round 44: a built-in motion design file (svg-<name>.svg), for slides with one behind them. */
  builtinMotionPath?(file: string): string | null
  /** Round 146: a built-in countdown design's file (resources/countdowns). */
  countdownPath?(file: string): string | null
  /** Round 146: the countdown frame's page and the assets it loads (null for anything else). */
  frameFile?(name: string): { path: string; mime: string } | null
  /** Round 124: an own motion design's moving picture with its colours and speed (SVG text), null when it has none. */
  motionDesignSvg?(id: string): Promise<string | null>
  /** Round 165: the motion loops drawn once into seamless videos (loop id → files, speed, design look), for the stream page. */
  loopVideos?(): Record<string, LoopVideoEntry>
  /** Round 165: where a made loop video is (null for anything else). */
  loopVideoPath?(file: string): string | null
  auth: RemoteAuth
  /** Round 47: false when the licence does not include remote users (then only the shared PIN signs in). */
  usersAllowed?(): boolean
  bible?: PhoneBible
  snapshot?(): Promise<Buffer | null>
  /** Round 175: a small picture of what the stream shows now, for the technician desk. */
  streamPicture?(): Promise<Buffer | null>
  /** Round 198: the cameras' live pictures, for a desk. */
  cameraWall?: Pick<CameraWall, 'next' | 'busy'>
  /** Round 160: the address of the web page on the live slide (null when none, or the screen is black). */
  liveWebUrl?(): string | null
  /** Round 86: Control the audience screen from a phone: a control for the live web page, and a picture of that page. */
  web?(c: WebControlCommand): Promise<WebControlResult>
  webSnapshot?(): Promise<Buffer | null>
  /** Round 98: a live picture of the web page on the audience screen, for the stream and OBS/vMix; null when none is showing. */
  /** Round 195: the live web page as the audience screen shows it, for stage tablets. */
  webPictures?: Pick<WebPictures, 'follow'>
  webMirror?(v: { frame(jpeg: Buffer): void; end(): void }): Promise<(() => void) | null>
  /**
   * Round 137: the program feed (/feed/program.ts): a reader of LeurCast's own encoded stream (MPEG-TS). `congested` says the reader
   * cannot keep up (it then skips video until the next keyframe), `end` closes its connection. Returns how to stop reading, or why
   * the feed cannot start.
   */
  programFeed?(sink: { write(chunk: Uint8Array): void; congested(): boolean }, end: () => void, who?: string): (() => void) | string
  /** Round 154: the technician desk (another computer's browser): pairing, what it sees besides a phone's state, its lists, and notes. */
  desk?: {
    pairing: DeskPairing
    extras(a: RemoteAccess, device: DeskDevice): DeskExtras
    library(): DeskLibrary
    /** Round 159: the main computer's sound devices for the stream (fresh: list them again now). */
    soundDevices?(fresh: boolean): Promise<string[]>
    soundLabels?(): Promise<Record<string, string>>
    /** A short line for the operator window (what a desk changed). */
    note(text: string): void
    /** A pairing request reached the operator (the server adds the person's name). */
    asked?(id: string): void
  }
}

/**
 * Round 137: a program-feed reader with this many bytes waiting for it (about 2 s at 8 Mbit/s) skips video, as a slow stream
 * connection does, until the wait is under FEED_RESUME_BYTES and the next keyframe comes; the sound goes on meanwhile. Without the
 * gap between the two, a reader slower than the stream resumed at once, filled up again, and fell further behind real time.
 */
export const FEED_BACKLOG_BYTES = 2_000_000
export const FEED_RESUME_BYTES = 256 * 1024
/** ...one still behind after this long cannot keep up even without video: it is disconnected, so OBS reconnects at the live point. */
export const FEED_BEHIND_MS = 20_000
/** ...and one this far behind (it has stopped reading) is disconnected at once, so it cannot fill the memory. */
export const FEED_HARD_CAP = 48 * 1024 * 1024
/**
 * Round 138: at a high bitrate a fixed 2 MB was barely more than a second of program (12 Mbit/s is 1.5 MB a second). OBS reads its
 * Media Source in bursts (it fills its network buffer, then plays it), so a reader that was not slow at all crossed it and lost
 * pictures (the user saw frame drops in OBS). The limits now also scale with the program's own rate: behind means more than
 * FEED_BEHIND_SECONDS of it waiting, caught up means less than FEED_RESUME_SECONDS.
 */
export const FEED_BEHIND_SECONDS = 4
export const FEED_RESUME_SECONDS = 1

/** Round 137: whether a program-feed reader is behind (see FEED_BACKLOG_BYTES), from the bytes waiting for it. */
export class FeedBehind {
  private since: number | null = null // when it fell behind
  private rate = 0 // the program's bytes a second (measured from what it sends, whether the reader takes it or not)
  private winStart: number | null = null
  private winBytes = 0
  constructor(private now: () => number = Date.now) {}
  /** Round 138: the program sent `n` bytes for this reader. */
  sent(n: number): void {
    const t = this.now()
    if (this.winStart === null) { this.winStart = t; this.winBytes = 0 }
    this.winBytes += n
    const ms = t - this.winStart
    if (ms >= 2000) {
      const r = (this.winBytes * 1000) / ms
      this.rate = this.rate ? this.rate * 0.5 + r * 0.5 : r
      this.winStart = t; this.winBytes = 0
    }
  }
  /** Bytes waiting that count as behind, and as caught up again. */
  get limits(): { behind: number; resume: number } {
    return { behind: Math.max(FEED_BACKLOG_BYTES, this.rate * FEED_BEHIND_SECONDS), resume: Math.max(FEED_RESUME_BYTES, this.rate * FEED_RESUME_SECONDS) }
  }
  /** `waiting`: bytes not yet taken by the reader. True while it is behind. */
  update(waiting: number): boolean {
    const l = this.limits
    if (this.since === null && waiting > l.behind) this.since = this.now()
    else if (this.since !== null && waiting < l.resume) this.since = null
    return this.since !== null
  }
  /** Behind for longer than FEED_BEHIND_MS: it cannot keep up even without video. */
  get hopeless(): boolean { return this.since !== null && this.now() - this.since > FEED_BEHIND_MS }
}

/** What a phone may read of the Bible: everything is read only, and a passage is limited to what one request can show. */
export interface PhoneBible {
  versions(): { abbr: string; name: string }[]
  books(version: string): { n: number; name: string }[]
  chapters(version: string, book: number): { chapter: number; verses: number }[]
  passage(version: string, reference: string): { ok: true; reference: string; verses: { chapter: number; verse: number; text: string }[] } | { ok: false; error: string }
  search(version: string, query: string): { reference: string; text: string }[]
}

export interface WebServerStatus { running: boolean; host: string; port: number; error: string | null; busy?: boolean /* round 85: the port is taken or reserved */ }

const MAX_BODY = 4096
const MAX_SSE_CLIENTS = 20

/** "bytes=START-END", "bytes=START-" or "bytes=-SUFFIX". Returns null for anything unsatisfiable. */
export function parseRange(header: string | undefined, size: number): { start: number; end: number } | null | 'none' {
  if (!header) return 'none'
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim())
  if (!m || (m[1] === '' && m[2] === '') || size <= 0) return null
  let start: number, end: number
  if (m[1] === '') { const n = Number(m[2]); if (n === 0) return null; start = Math.max(0, size - n); end = size - 1 }
  else { start = Number(m[1]); end = m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1) }
  return start <= end && start < size ? { start, end } : null
}

export class WebServer {
  private server: http.Server | null = null
  private sse = new Set<http.ServerResponse>()
  private localPages = new Set<http.ServerResponse>() // round 198: output pages on this computer: LeurCast's own and browser sources
  get outsidePages(): number { return this.localPages.size }
  private phoneOut = new Map<http.ServerResponse, string>() // phone live screens on the output stream, with the token that opened each
  private stageSse = new Set<http.ServerResponse>()
  /** Phones that get the remote's state pushed to them (with the token they signed in with, and what they were last sent). */
  private phones = new Map<http.ServerResponse, { token: string; rest: string; tail: string; delta?: DeltaMemo }>()
  private phoneTicker: ReturnType<typeof setInterval> | null = null
  private shot: { at: number; p: Promise<Buffer | null>; busy: boolean } | null = null
  private lastStage = ''
  private stageTicker: ReturnType<typeof setInterval> | null = null
  private keepAlive: ReturnType<typeof setInterval> | null = null
  status: WebServerStatus = { running: false, host: '127.0.0.1', port: 0, error: null }
  private keyGuard = new KeyGuard()
  /** Round 54: Control API clients kept up to date: WebSockets, and event streams (with the key each came in with). */
  private controlWs = new Map<ControlSocket, string>()
  private controlSse = new Map<http.ServerResponse, { key: string; last: string }>()

  constructor(private deps: WebServerDeps) {}

  async start(host: string, port: number): Promise<WebServerStatus> {
    await this.stop()
    const server = http.createServer((req, res) => { void this.handle(req, res).catch(() => this.fail(res, 500, 'Something went wrong.')) })
    server.on('upgrade', (req, socket, head) => { try { this.upgrade(req, socket, head) } catch { socket.destroy() } })
    server.requestTimeout = 30_000
    server.headersTimeout = 10_000
    server.keepAliveTimeout = 5_000
    server.maxConnections = 256 // Round 52: a backstop against one device opening sockets without end (live streams have their own cap)
    return new Promise((resolve) => {
      server.once('error', (e: NodeJS.ErrnoException) => {
        this.status = { running: false, host, port, busy: e.code === 'EADDRINUSE' || e.code === 'EACCES', error: e.code === 'EADDRINUSE' ? `Port ${port} is already in use. Choose another port.` : e.code === 'EACCES' ? `Not allowed to use port ${port}.` : `The web server could not start (${e.code ?? e.message}).` }
        resolve(this.status)
      })
      server.listen(port, host, () => {
        this.server = server
        this.status = { running: true, host, port: (server.address() as AddressInfo).port, error: null }
        this.keepAlive = setInterval(() => {
          for (const c of [...this.sse, ...this.stageSse, ...this.phones.keys(), ...this.controlSse.keys()]) c.write(': keep-alive\n\n')
          // A WebSocket that has not answered for 45 seconds (a sleeping laptop, a pulled cable) is let go.
          for (const ws of this.controlWs.keys()) { if (Date.now() - ws.lastSeen > 45_000) ws.terminate(); else ws.ping() }
        }, 15_000)
        // Phones hear about a change within a quarter of a second (Next pressed on the computer, a timer ticking, Black…).
        this.phoneTicker = setInterval(() => { this.pushPhones(); this.pushControl() }, 250)
        // Clocks and timers on the stage display change every second even when nothing else does.
        this.stageTicker = setInterval(() => { this.pushStage(); this.tickOutput() }, 1000)
        resolve(this.status)
      })
    })
  }

  async stop(): Promise<void> {
    this.webPoll?.stop()
    if (this.keepAlive) clearInterval(this.keepAlive)
    this.keepAlive = null
    if (this.stageTicker) clearInterval(this.stageTicker)
    this.stageTicker = null
    if (this.phoneTicker) clearInterval(this.phoneTicker)
    this.phoneTicker = null
    for (const c of [...this.sse, ...this.stageSse, ...this.phones.keys(), ...this.controlSse.keys()]) c.end()
    for (const ws of this.controlWs.keys()) ws.close(1001, 'LeurCast web server stopped')
    this.phones.clear(); this.controlWs.clear(); this.controlSse.clear()
    this.sse.clear(); this.stageSse.clear(); this.phoneOut.clear(); this.lastStage = ''
    const s = this.server
    this.server = null
    this.status = { ...this.status, running: false }
    if (!s) return
    s.closeAllConnections()
    await new Promise<void>((r) => s.close(() => r()))
  }

  /** Called whenever the live output or overlays change. */
  pushOutput(): void {
    if (this.sse.size === 0) return
    const json = this.outputJson()
    this.lastOutput = json
    const data = `data: ${json}\n\n`
    for (const c of this.sse) c.write(data)
  }

  /** Timers and clocks in props tick every second: browser sources get the new text, but only when it changed. */
  private tickOutput(): void {
    // A phone's live screen ends with the phone's sign-in (signed out, code changed, remote turned off).
    for (const [res, t] of this.phoneOut) if (!this.deps.network().remoteEnabled || !this.accessFor(t)) { res.end(); this.sse.delete(res); this.phoneOut.delete(res) }
    if (this.sse.size === 0) return
    const json = this.outputJson()
    if (json === this.lastOutput) return
    this.lastOutput = json
    const data = `data: ${json}\n\n`
    for (const c of this.sse) c.write(data)
  }
  private lastOutput = ''

  /** Sends the stage display to tablets, but only when what they would see has changed. */
  pushStage(): void {
    if (this.stageSse.size === 0) return
    const json = JSON.stringify(this.deps.stage())
    if (json === this.lastStage) return
    this.lastStage = json
    const data = `data: ${json}\n\n`
    for (const c of this.stageSse) c.write(data)
  }

  get clients(): number { return this.sse.size + this.stageSse.size }
  /** After a new output key: hang up every page that came in with the old one (phones keep their own token). */
  dropKeyed(): void {
    for (const c of this.stageSse) c.end()
    this.stageSse.clear()
    for (const c of [...this.sse]) if (!this.phoneOut.has(c)) { c.end(); this.sse.delete(c) }
  }
  /** Stage display pages (tablets) connected right now. */
  get stageClients(): number { return this.stageSse.size }

  /** The remote's state as one phone may see it. */
  private phoneState(st: RemoteState, a: RemoteAccess, token?: string | null): RemoteState {
    // Round 154: a technician desk also sees the stream's numbers, the recording, the computer's load and the camera details.
    const dev = token ? this.deps.desk?.pairing.deviceOf(token) ?? null : null
    const desk = dev && this.deps.desk ? { desk: this.deps.desk.extras(a, dev) } : {}
    // The page shows only what this person may use; the server checks every command again anyway.
    return { ...st, ...desk, access: a, quick: WebServer.quickFor(st.quick, a), stream: { ...st.stream, allowed: WebServer.can(a, 'stream') }, record: { ...st.record, allowed: WebServer.can(a, 'stream') }, chatRev: this.chatRev(a) }
  }
  /** Round 155: the chat's position (no messages), so a page asks for the chat only after it changed. */
  private chatRev(a: RemoteAccess): string {
    if (!WebServer.can(a, 'chat')) return ''
    try { const c = this.deps.chatList(Number.MAX_SAFE_INTEGER); return `${c.epoch}:${c.lastId}` } catch { return '' }
  }

  /**
   * Sends each connected phone and desk its state, only when it changed. A phone whose sign-in was taken away is told and let go.
   * Round 155: the state that is the same for everyone is turned into text once per push; each client adds only its own small part
   * (its access, what it may use, a desk's extras), and the parts are compared as they are, so twenty clients cost about one.
   */
  private pushPhones(): void {
    if (this.phones.size === 0) return
    if (!this.deps.network().remoteEnabled) { for (const c of this.phones.keys()) c.end(); this.phones.clear(); return }
    const st = this.deps.state()
    const { quick, stream, record, ...rest } = st
    // The computer's clock (service.serverNow) is in every state; it alone is no reason to send again.
    const restKey = JSON.stringify(rest.service ? { ...rest, service: { ...rest.service, serverNow: 0 } } : rest)
    const restJson = JSON.stringify(rest)
    const tails = new Map<string, string>()
    // Round 157: pages that asked for patches compare part by part (the parts are made once per push, for all of them).
    let restParts: Parts | null = null
    const tailParts = new Map<string, Parts>()
    const now = Date.now()
    for (const [res, p] of this.phones) {
      const a = this.accessFor(p.token)
      if (!a) { res.write('event: auth\ndata: {}\n\n'); res.end(); this.phones.delete(res); continue }
      const dev = this.deps.desk?.pairing.deviceOf(p.token) ?? null
      const memo = `${JSON.stringify(a)}|${dev ? dev.id : ''}`
      let tail = tails.get(memo)
      if (tail === undefined) {
        const desk = dev && this.deps.desk ? this.deps.desk.extras(a, dev) : null
        tail = WebServer.stateTail(quick, stream, record, a, desk, this.chatRev(a))
        tails.set(memo, tail)
      }
      if (p.rest === restKey && p.tail === tail) continue
      // A page on patches remembers what it was sent only when something is sent: a desk's extras held back for a second are
      // looked at again on the next push.
      if (!p.delta) { p.rest = restKey; p.tail = tail }
      if (p.delta) {
        restParts ??= WebServer.restParts(rest)
        let tp = tailParts.get(memo)
        if (!tp) {
          const desk = dev && this.deps.desk ? this.deps.desk.extras(a, dev) : null
          tp = WebServer.tailParts(quick, stream, record, a, desk, this.chatRev(a))
          tailParts.set(memo, tp)
        }
        const send = nextSend(p.delta, now, restParts, tp)
        if (!send) continue
        p.rest = restKey; p.tail = tail
        if ('patch' in send) { res.write(`event: patch\ndata: ${send.patch}\n\n`); continue }
      }
      res.write(`data: ${WebServer.joinState(restJson, tail)}\n\n`)
    }
  }
  /** Round 209: Announce on screen for one client; the ready-made messages go only to those who may show them. */
  static quickFor(quick: RemoteState['quick'], a: RemoteAccess): RemoteState['quick'] {
    const { ready, ...rest } = quick, allowed = WebServer.can(a, 'announce')
    return { ...rest, allowed, ...(allowed && ready ? { ready } : {}) }
  }
  /** One client's own part of the state, as the end of a JSON object (each key starts with a comma). */
  static stateTail(quick: RemoteState['quick'], stream: RemoteState['stream'], record: RemoteState['record'], a: RemoteAccess, desk: unknown, chatRev: string): string {
    return `,"quick":${JSON.stringify(WebServer.quickFor(quick, a))},"stream":${JSON.stringify({ ...stream, allowed: WebServer.can(a, 'stream') })},"record":${JSON.stringify({ ...record, allowed: WebServer.can(a, 'stream') })},"access":${JSON.stringify(a)},"chatRev":${JSON.stringify(chatRev)}${desk ? `,"desk":${JSON.stringify(desk)}` : ''}`
  }
  /** Round 157: the shared state in parts; the service is compared without its clock, which alone is no reason to send. */
  static restParts(rest: Record<string, unknown>): Parts {
    return partsOf(rest, (k, v) => k === 'service' && v && typeof v === 'object' ? JSON.stringify({ ...(v as object), serverNow: 0 }) : null)
  }
  /** Round 157: one client's own part in parts (the same keys and values as stateTail). */
  static tailParts(quick: RemoteState['quick'], stream: RemoteState['stream'], record: RemoteState['record'], a: RemoteAccess, desk: unknown, chatRev: string): Parts {
    return partsOf({ quick: WebServer.quickFor(quick, a), stream: { ...stream, allowed: WebServer.can(a, 'stream') }, record: { ...record, allowed: WebServer.can(a, 'stream') }, access: a, chatRev, ...(desk ? { desk } : {}) })
  }
  /** The shared state's JSON object with one client's part added before its closing brace. */
  static joinState(restJson: string, tail: string): string {
    return restJson === '{}' ? `{${tail.slice(1)}}` : `${restJson.slice(0, -1)}${tail}}`
  }

  /**
   * One picture of the audience screen serves every phone that asks within a short time. Round 155: never two at once (while
   * one is being taken, everyone who asks waits for that one), and one picture serves for 450 ms, not 200: phones ask every
   * 500 ms, so each phone still gets a new picture every time, but ten phones cost about two captures a second instead of five
   * (measured: with a camera on the screen and recording, captures compete with the screen's own drawing).
   */
  static readonly SHOT_SHARE_MS = 450
  /** Round 160: web page pictures for previews, by address (newest last; at most WEBPIC_MAX). */
  private webPics = new Map<string, { at: number; jpg: Buffer }>()
  private liveWebSeen: { url: string; since: number } | null = null
  static readonly WEBPIC_MAX = 40
  static readonly WEBPIC_SETTLE_MS = 2500 // the page has been on screen this long (loaded) before its picture is kept
  static readonly WEBPIC_FRESH_MS = 60_000 // a kept picture of the live page is renewed when it is older than this
  private async webPicture(u: string, now = Date.now()): Promise<Buffer | null> {
    const live = this.deps.liveWebUrl?.() ?? null
    if (live !== (this.liveWebSeen?.url ?? null)) this.liveWebSeen = live ? { url: live, since: now } : null
    const kept = this.webPics.get(u)
    if (live === u && this.liveWebSeen && now - this.liveWebSeen.since >= WebServer.WEBPIC_SETTLE_MS && (!kept || now - kept.at > WebServer.WEBPIC_FRESH_MS)) {
      const jpg = await this.snapshot()
      // Still the same page on screen after the picture was taken (a slide change meanwhile would label the wrong page).
      // Round 208: a page still blank while it loads is not kept: its preview would stay an empty white card for a minute.
      if (jpg && jpg.length < 600_000 && (this.deps.liveWebUrl?.() ?? null) === u && !this.deps.plainPicture?.(jpg)) {
        this.webPics.delete(u); this.webPics.set(u, { at: Date.now(), jpg })
        while (this.webPics.size > WebServer.WEBPIC_MAX) this.webPics.delete(this.webPics.keys().next().value as string)
        return jpg
      }
    }
    return kept?.jpg ?? null
  }
  private webPoll: WebPicturePoll | null = null
  private deskWebPoll: WebPicturePoll | null = null
  private snapshot(): Promise<Buffer | null> {
    const now = Date.now()
    if (this.shot && (this.shot.busy || now - this.shot.at <= WebServer.SHOT_SHARE_MS)) return this.shot.p
    const shot: { at: number; p: Promise<Buffer | null>; busy: boolean } = { at: now, p: Promise.resolve(null), busy: true }
    shot.p = (this.deps.snapshot ? this.deps.snapshot().catch(() => null) : Promise.resolve(null)).finally(() => { shot.busy = false; shot.at = Date.now() })
    this.shot = shot
    return shot.p
  }

  // Round 175: one picture for all desks, at most every 1.5 s, and only while a desk asks.
  private strPic: { at: number; p: Promise<Buffer | null> } | null = null
  private streamPicture(): Promise<Buffer | null> {
    const now = Date.now()
    if (this.strPic && now - this.strPic.at < 1500) return this.strPic.p
    const p = this.deps.streamPicture ? this.deps.streamPicture().catch(() => null) : Promise.resolve(null)
    this.strPic = { at: now, p }
    return p
  }

  private outputJson(): string {
    const o = this.deps.output()
    // Round 179: a slide with a transition of its own arrives with it here too, as on the audience screen.
    const own = o.transition.cut ? null : o.frame.transition
    return JSON.stringify({ ...o, anim: o.transition.cut ? {} : transitionAnimations(o.transition.type, o.transition.ms), ...(own ? { ownAnim: transitionAnimations(own.type, own.durationMs) } : {}) })
  }

  private baseHeaders(extra: http.OutgoingHttpHeaders = {}): http.OutgoingHttpHeaders {
    return { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store', 'Cross-Origin-Resource-Policy': 'same-origin', ...extra }
  }

  private json(res: http.ServerResponse, status: number, body: unknown, extra: http.OutgoingHttpHeaders = {}): void {
    res.writeHead(status, this.baseHeaders({ 'Content-Type': 'application/json; charset=utf-8', ...extra }))
    res.end(JSON.stringify(body))
  }

  private fail(res: http.ServerResponse, status: number, error: string): void {
    if (res.headersSent) { res.end(); return }
    this.json(res, status, { error })
  }

  /**
   * `frames`: 'https' lets the stage page show a web page that is on air (https only, in a sandboxed frame); 'self' lets the phone
   * remote show its own live screen (this server's output page). `framed`: this page may be shown inside this server's own pages.
   */
  private html(res: http.ServerResponse, nonce: string, body: string, frames: false | 'https' | 'self' | 'https-self' = false, framed = false, extraScript = '', ytPictures = false): void {
    res.writeHead(200, this.baseHeaders({
      'Content-Type': 'text/html; charset=utf-8',
      // Round 158: ytPictures: the phone remote and the desk show a YouTube slide's own picture in its thumbnail (pictures only).
      // Round 159: and a Vimeo slide's (its picture address from Vimeo's public oEmbed answer, then the picture).
      'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${nonce}'${extraScript ? ` ${extraScript}` : ''}; style-src 'nonce-${nonce}'; img-src 'self' data:${ytPictures ? ' https://i.ytimg.com https://i.vimeocdn.com' : ''}; media-src 'self'; manifest-src 'self'; font-src 'self'; connect-src 'self'${ytPictures ? ' https://vimeo.com' : ''};${frames === 'https' ? ' frame-src https:;' : frames === 'https-self' ? ' frame-src https: \'self\';' : frames === 'self' ? ' frame-src \'self\';' : ''} frame-ancestors ${framed ? "'self'" : "'none'"}; base-uri 'none'; form-action 'none'`
    }))
    res.end(body)
  }

  private bearer(req: http.IncomingMessage): string | null {
    const h = req.headers.authorization
    return h && h.startsWith('Bearer ') ? h.slice(7).trim() : null
  }

  /**
   * What the phone behind this request may do, or null when it must sign in (again). The main PIN may do everything, with the
   * stream and announcements still behind their own switches; a person may do what their permissions say, while they are on.
   */
  private access(req: http.IncomingMessage): RemoteAccess | null { return this.accessFor(this.bearer(req)) }
  private accessFor(token: string | null): RemoteAccess | null {
    const who = this.deps.auth.who(token)
    if (who === undefined) return null
    const net = this.deps.network()
    // Round 154: a desk's sign-in works only while the desk is on and the computer is still paired.
    const pairing = this.deps.desk?.pairing
    if (pairing?.isDeskToken(token) && (!deskOn(net) || !pairing.deviceOf(token))) return null
    if (who === null) {
      const permissions = ALL_PERMISSIONS.filter((p) => (p !== 'stream' || net.allowStream) && (p !== 'announce' || net.allowOverlay === true))
      return { who: null, name: '', role: 'Full access', permissions, roleId: 'full' }
    }
    const u = (net.users ?? []).find((x) => x.id === who)
    if (!u || !u.enabled) return null
    return { who: u.id, name: u.name, role: roleOf(u.role).label, permissions: u.permissions, roleId: u.role }
  }
  private static can(a: RemoteAccess, p: RemotePermission): boolean { return a.permissions.includes(p) }

  /** A signed-in phone (its token in t=) may see the live output too: the same picture /api/live.jpg already gives it. */
  private phoneOk(url: URL): boolean {
    const t = (url.searchParams.get('t') ?? '').slice(0, 200)
    return t !== '' && this.deps.network().remoteEnabled && this.accessFor(t) !== null
  }
  /** Round 208: the address carries the sign-in of a technician desk (not of a phone). */
  private deskToken(url: URL): boolean {
    const t = (url.searchParams.get('t') ?? '').slice(0, 200)
    return t !== '' && deskOn(this.deps.network()) && this.accessFor(t) !== null && !!this.deps.desk?.pairing.deviceOf(t)
  }
  private keyOrPhone(url: URL): boolean { return this.keyOk(url) || this.phoneOk(url) }

  private keyOk(url: URL): boolean {
    const key = this.deps.outputKey()
    const given = url.searchParams.get('key') ?? ''
    return this.deps.outputAllowed() && key !== '' && safeEqual(given, key)
  }

  private async control(req: http.IncomingMessage, res: http.ServerResponse, method: string, url: URL, path: string, client: string): Promise<void> {
    const key = this.deps.controlKey?.() ?? ''
    if (key === '') return this.fail(res, 404, 'Not found.') // off: the API does not exist
    const wait = this.keyGuard.blocked(client)
    if (wait > 0) return this.json(res, 429, { error: 'Too many wrong keys. Try again later.' }, { 'Retry-After': String(Math.ceil(wait / 1000)) })
    if (!safeEqual(controlKeyFrom(req.headers, url.searchParams), key)) { this.keyGuard.failure(client); return this.json(res, 401, { error: 'The Control API key is missing or not right.' }, { 'WWW-Authenticate': 'Bearer realm="LeurCast"' }) }
    this.keyGuard.success(client)
    const run = async (cmd: RemoteCommand | null): Promise<void> => {
      const r = await this.controlRun(cmd)
      return r.ok ? this.json(res, 200, { ok: true }) : this.fail(res, r.status, r.error)
    }
    if ((path === '/api/v1/status' || path === '/api/v1' || path === '/api/v1/') && method !== 'POST') return this.json(res, 200, controlStatus(this.deps.state()))
    if (path === '/api/v1/events' && method === 'GET') {
      if (this.controlWs.size + this.controlSse.size >= MAX_CONTROL_LIVE_CLIENTS) return this.fail(res, 503, 'Too many Control API connections.')
      res.writeHead(200, this.baseHeaders({ 'Content-Type': 'text/event-stream; charset=utf-8', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' }))
      const json = JSON.stringify(controlStatus(this.deps.state()))
      res.write(`retry: 2000\nevent: status\ndata: ${json}\n\n`)
      this.controlSse.set(res, { key, last: json })
      req.on('close', () => this.controlSse.delete(res))
      return
    }
    if (path === '/api/v1/ws') return this.fail(res, 426, 'Open this address as a WebSocket (ws://…/api/v1/ws).')
    if (path === '/api/v1/command' && method === 'POST') {
      let body: unknown
      try { body = await this.readBody(req) } catch { return this.fail(res, 400, 'Send the command as JSON (Content-Type: application/json).') }
      return run(parseRemoteCommand(body))
    }
    const segs = doSegments(path)
    if (segs && method !== 'HEAD') return run(commandFromPath(segs, url.searchParams))
    return this.fail(res, 404, 'Not found.')
  }

  /** Runs a Control API command: the key may do what the main PIN may; the stream and recordings still follow their own switch. */
  private async controlRun(cmd: RemoteCommand | null): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
    if (!cmd) return { ok: false, status: 400, error: 'That command is not allowed.' }
    if ((cmd.type === 'stream' || cmd.type === 'record') && !this.deps.network().allowStream) return { ok: false, status: 403, error: 'Starting the stream or a recording remotely is turned off in LeurCast → Phone, OBS and vMix.' }
    // Round 159: the stream's sound follows the same switch (it is part of the stream).
    if ((cmd.type === 'streamMix' || cmd.type === 'streamMic') && !this.deps.network().allowStream) return { ok: false, status: 403, error: 'Changing the stream remotely is turned off in LeurCast → Phone, OBS and vMix.' }
    try { await this.deps.execute(cmd, 'The Control API'); return { ok: true } } catch (e) { return { ok: false, status: 409, error: e instanceof Error ? e.message : 'Could not do that.' } }
  }

  /** Round 54: a WebSocket to /api/v1/ws, with the Control API key in a header or in ?key= (browsers cannot add headers). */
  private upgrade(req: http.IncomingMessage, socket: Duplex, head: Buffer): void {
    const refuse = (code: number, text: string, extra = ''): void => { socket.end(`HTTP/1.1 ${code} ${text}\r\nConnection: close\r\nContent-Length: 0\r\n${extra}\r\n`) }
    let url: URL
    try { url = new URL(req.url ?? '/', 'http://localhost') } catch { return refuse(400, 'Bad Request') }
    const key = this.deps.controlKey?.() ?? ''
    if (url.pathname !== '/api/v1/ws' || key === '') return refuse(404, 'Not Found')
    if ((req.headers.upgrade ?? '').toLowerCase() !== 'websocket' || req.headers['sec-websocket-version'] !== '13') return refuse(400, 'Bad Request')
    const accept = acceptKey(req.headers['sec-websocket-key'] as string | undefined)
    if (!accept) return refuse(400, 'Bad Request')
    const client = req.socket.remoteAddress ?? 'unknown'
    const wait = this.keyGuard.blocked(client)
    if (wait > 0) return refuse(429, 'Too Many Requests', `Retry-After: ${Math.ceil(wait / 1000)}\r\n`)
    if (!safeEqual(controlKeyFrom(req.headers, url.searchParams), key)) { this.keyGuard.failure(client); return refuse(401, 'Unauthorized') }
    this.keyGuard.success(client)
    if (this.controlWs.size + this.controlSse.size >= MAX_CONTROL_LIVE_CLIENTS) return refuse(503, 'Service Unavailable')
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`)
    if (socket instanceof Socket) socket.setNoDelay(true)
    const ws: ControlSocket = new ControlSocket(socket, (text) => void this.controlMessage(ws, text), () => this.controlWs.delete(ws))
    this.controlWs.set(ws, key)
    ws.send(JSON.stringify({ type: 'hello', app: 'LeurCast', api: 1 }))
    const status = JSON.stringify({ type: 'status', status: controlStatus(this.deps.state()) })
    ws.lastStatus = status
    ws.send(status)
    if (head.length) socket.unshift(head)
  }

  private async controlMessage(ws: ControlSocket, text: string): Promise<void> {
    const m = parseControlMessage(text)
    if (m.kind === 'bad') return ws.send(JSON.stringify({ type: 'result', id: m.id, ok: false, error: m.error }))
    if (m.kind === 'status') { const s = JSON.stringify({ type: 'status', status: controlStatus(this.deps.state()) }); ws.lastStatus = s; return ws.send(s) }
    const r = await this.controlRun(m.command)
    ws.send(JSON.stringify(r.ok ? { type: 'result', id: m.id, ok: true } : { type: 'result', id: m.id, ok: false, error: r.error }))
    this.pushControl() // the press shows on the buttons at once, not at the next tick
  }

  /** Sends the Control API status to every live client whose view changed; hangs up on clients whose key is no longer valid. */
  private pushControl(): void {
    if (this.controlWs.size === 0 && this.controlSse.size === 0) return
    const key = this.deps.controlKey?.() ?? ''
    const status = controlStatus(this.deps.state())
    const json = JSON.stringify(status)
    for (const [ws, k] of this.controlWs) {
      if (k !== key) { ws.close(4001, key === '' ? 'Control API turned off' : 'Control API key changed'); this.controlWs.delete(ws); continue }
      const msg = `{"type":"status","status":${json}}`
      if (msg !== ws.lastStatus) { ws.lastStatus = msg; ws.send(msg) }
    }
    for (const [res, c] of this.controlSse) {
      if (c.key !== key) { res.end(); this.controlSse.delete(res); continue }
      if (json !== c.last) { c.last = json; res.write(`event: status\ndata: ${json}\n\n`) }
    }
  }

  /** Round 54: Control API connections open now (Settings shows it). */
  get controlClients(): number { return this.controlWs.size + this.controlSse.size }

  private readBody(req: http.IncomingMessage): Promise<unknown> {
    return new Promise((resolve, reject) => {
      if (!(req.headers['content-type'] ?? '').toLowerCase().startsWith('application/json')) return reject(new Error('bad-type'))
      let size = 0
      const chunks: Buffer[] = []
      req.on('data', (c: Buffer) => { size += c.length; if (size > MAX_BODY) { reject(new Error('too-big')); req.destroy() } else chunks.push(c) })
      req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))) } catch { reject(new Error('bad-json')) } })
      req.on('error', reject)
    })
  }

  private async handle(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    const method = req.method ?? 'GET'
    if (method !== 'GET' && method !== 'HEAD' && method !== 'POST') return this.fail(res, 405, 'Method not allowed.')
    let url: URL
    try { url = new URL(req.url ?? '/', 'http://localhost') } catch { return this.fail(res, 400, 'Bad request.') }
    const net = this.deps.network()
    const path = url.pathname
    const client = req.socket.remoteAddress ?? 'unknown'

    // ----- Keeping the phone or tablet awake (round 42): a tiny silent looping video. Nothing secret, but only served while the
    // remote or the web pages are on. Ranges are honoured because Safari asks for the first bytes of a video before playing it.
    // ----- Home Screen icon and manifest for the phone remote (round 43): opened from the icon, it fills the whole screen.
    if (path === '/desk.webmanifest' && method !== 'POST') {
      if (!deskOn(net) || !this.deps.desk) return this.fail(res, 404, 'Not found.')
      const body = Buffer.from(deskManifest())
      res.writeHead(200, { 'Content-Type': 'application/manifest+json', 'Content-Length': body.length, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' })
      return void res.end(method === 'HEAD' ? undefined : body)
    }
    if ((path === '/app.webmanifest' || path === '/app-icon.png') && method !== 'POST') {
      if (!net.remoteEnabled && !this.deps.outputAllowed() && !(deskOn(net) && path === '/app-icon.png')) return this.fail(res, 404, 'Not found.')
      const body = path === '/app-icon.png' ? APP_ICON_PNG : Buffer.from(appManifest())
      res.writeHead(200, { 'Content-Type': path === '/app-icon.png' ? 'image/png' : 'application/manifest+json', 'Content-Length': body.length, 'Cache-Control': 'public, max-age=86400', 'X-Content-Type-Options': 'nosniff' })
      return void res.end(method === 'HEAD' ? undefined : body)
    }
    if (path === '/nosleep.mp4' && method !== 'POST') {
      if (!net.remoteEnabled && !deskOn(net) && !this.deps.outputAllowed()) return this.fail(res, 404, 'Not found.') // round 160: the desk too
      const size = NOSLEEP_MP4.length
      const range = parseRange(req.headers.range, size)
      const common = { 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes', 'Cache-Control': 'public, max-age=86400', 'X-Content-Type-Options': 'nosniff' }
      if (range === null) { res.writeHead(416, { 'Content-Range': `bytes */${size}` }); return void res.end() }
      const r = range === 'none' ? { start: 0, end: size - 1 } : range
      res.writeHead(range === 'none' ? 200 : 206, { ...common, 'Content-Length': r.end - r.start + 1, ...(range === 'none' ? {} : { 'Content-Range': `bytes ${r.start}-${r.end}/${size}` }) })
      return void res.end(method === 'HEAD' ? undefined : NOSLEEP_MP4.subarray(r.start, r.end + 1))
    }

    // ----- Control API (Round 52, Pro): Stream Deck, Companion, panels and scripts, with the secret key. Same commands as a phone.
    if (path === '/api/v1' || path.startsWith('/api/v1/')) return this.control(req, res, method, url, path, client)

    // ----- Phone remote
    if (path === '/' && method !== 'POST') {
      if (!net.remoteEnabled) return this.fail(res, 404, 'Not found.')
      const nonce = randomBytes(16).toString('base64')
      return this.html(res, nonce, remotePage(nonce, this.deps.churchName(), this.deps.remoteDesign?.()), 'self', false, '', true)
    }
    // ----- Technician desk (Round 154): another computer's browser, paired once with the operator's approval.
    if (path === '/desk' && method !== 'POST') {
      if (!deskOn(net) || !this.deps.desk) return this.fail(res, 404, 'Not found.')
      const nonce = randomBytes(16).toString('base64')
      return this.html(res, nonce, deskPage(nonce, this.deps.churchName()), 'self', false, '', true)
    }
    if (path === '/api/desk/login' && method === 'POST') {
      if (!deskOn(net) || !this.deps.desk) return this.fail(res, 404, 'Not found.')
      let body: unknown
      try { body = await this.readBody(req) } catch { return this.fail(res, 400, 'Bad request.') }
      const b = (body ?? {}) as { code?: unknown; secret?: unknown; name?: unknown }
      const code = typeof b.code === 'string' ? b.code.slice(0, 20) : ''
      const name = deskName(b.name)
      if (!isDeskSecret(b.secret)) return this.fail(res, 400, 'This browser could not make its key. Use a current version of Chrome, Edge or Firefox.')
      if (!name) return this.fail(res, 400, 'Give this computer a name, so the operator knows who is asking.')
      const r = this.deps.auth.verify(client, code, net.pin, (this.deps.usersAllowed?.() ?? true) ? (net.users ?? []).filter((u) => u.enabled) : [])
      if (!r.ok) {
        if (r.reason === 'locked') return this.json(res, 429, { error: `Too many wrong codes. Try again in ${Math.max(1, Math.ceil(r.retryAfterMs / 1000))} seconds.` }, { 'Retry-After': String(Math.ceil(r.retryAfterMs / 1000)) })
        return this.json(res, 401, { error: 'That PIN or access code is not right.' })
      }
      const pairing = this.deps.desk.pairing
      const out = pairing.login(b.secret, name, r.who, client.replace(/^::ffff:/, ''), deskApproval(net))
      if (out.kind === 'busy') return this.fail(res, 503, 'Several computers are already waiting for the operator. Try again in a minute.')
      if (out.kind === 'pending') {
        const u = r.who === null ? null : (net.users ?? []).find((x) => x.id === r.who)
        pairing.describe(out.id, u ? `${u.name} (${roleOf(u.role).label})` : 'The main PIN (full access)')
        this.deps.desk.asked?.(out.id)
        return this.json(res, 202, { pending: out.id })
      }
      return this.json(res, 200, { token: out.token, device: { id: out.device.id, name: out.device.name } })
    }
    if (path === '/api/desk/pair' && method === 'POST') {
      if (!deskOn(net) || !this.deps.desk) return this.fail(res, 404, 'Not found.')
      let body: unknown
      try { body = await this.readBody(req) } catch { return this.fail(res, 400, 'Bad request.') }
      const b = (body ?? {}) as { id?: unknown; secret?: unknown }
      if (typeof b.id !== 'string' || !/^[0-9a-f]{18}$/.test(b.id) || !isDeskSecret(b.secret)) return this.fail(res, 400, 'Bad request.')
      const p = this.deps.desk.pairing.poll(b.id, b.secret)
      if (p.kind === 'waiting') return this.json(res, 202, { pending: b.id })
      if (p.kind === 'denied') return this.json(res, 403, { error: 'The operator did not allow this computer.' })
      if (p.kind === 'gone') return this.json(res, 410, { error: 'The question to the operator ran out of time. Sign in again.' })
      return this.json(res, 200, { token: p.token, device: { id: p.device.id, name: p.device.name } })
    }
    if (path === '/api/desk/library' && method === 'GET') {
      if (!deskOn(net) || !this.deps.desk) return this.fail(res, 404, 'Not found.')
      const a = this.access(req)
      if (!a || !this.deps.desk.pairing.deviceOf(this.bearer(req))) return this.fail(res, 401, 'Sign in again.')
      const lib = this.deps.desk.library()
      // Only the lists this person may use.
      return this.json(res, 200, { playlists: WebServer.can(a, 'audio') ? lib.playlists : [], music: WebServer.can(a, 'audio') ? lib.music : [], photos: WebServer.can(a, 'announce') ? lib.photos : [], photosTotal: WebServer.can(a, 'announce') ? lib.photosTotal ?? 0 : 0, loops: WebServer.can(a, 'announce') ? lib.loops ?? [] : [] })
    }
    if ((path === '/api/desk/cameras' || path === '/api/cameras') && method === 'GET') {
      // Round 198: the cameras with a new small picture of each. One question at a time for all of them (a browser keeps only six
      // connections to a computer), answered when there is something newer than what the desk has.
      // Round 201: the phone remote asks at its own address, with a phone's sign-in.
      const wall = this.deps.cameraWall, phone = path === '/api/cameras'
      if (!(phone ? net.remoteEnabled : deskOn(net) && this.deps.desk) || !wall) return this.fail(res, 404, 'Not found.')
      const a = this.access(req)
      if (!a || (!phone && !this.deps.desk?.pairing.deviceOf(this.bearer(req)))) return this.fail(res, 401, 'Sign in again.')
      if (!WebServer.can(a, 'camera')) return this.fail(res, 403, 'Your access does not include the cameras.')
      if (net.deskPictures === false) return this.fail(res, 404, 'Camera pictures are turned off in LeurCast.')
      if (wall.busy >= 12) return this.fail(res, 503, 'Too many viewers.')
      const cams = await wall.next(parseSeen(url.searchParams.get('n')), (cb) => res.on('close', cb), !phone)
      if (res.destroyed) return
      return this.json(res, 200, { cams })
    }
    if (path === '/api/desk/stream.jpg' && method === 'GET') {
      // Round 175: an <img> sends no header, so the token may come in the address (as for /api/live.jpg).
      if (!deskOn(net)) return this.fail(res, 404, 'Not found.')
      if (!this.access(req) && !this.accessFor((url.searchParams.get('t') ?? '').slice(0, 200))) return this.fail(res, 401, 'Sign in again.')
      const jpg = await this.streamPicture()
      if (!jpg) { res.writeHead(404, this.baseHeaders()); return void res.end() }
      res.writeHead(200, this.baseHeaders({ 'Content-Type': 'image/jpeg', 'Content-Length': jpg.length }))
      return void res.end(jpg)
    }
    if (path === '/api/desk/sound' && method === 'GET') {
      // Round 159: the stream's sound devices on the main computer (names only), for a desk that may change the stream.
      if (!deskOn(net) || !this.deps.desk) return this.fail(res, 404, 'Not found.')
      const a = this.access(req)
      if (!a || !this.deps.desk.pairing.deviceOf(this.bearer(req))) return this.fail(res, 401, 'Sign in again.')
      if (!WebServer.can(a, 'stream')) return this.fail(res, 403, 'Your access does not include the stream.')
      const fresh = url.searchParams.get('fresh') === '1'
      const devices = this.deps.desk.soundDevices ? await this.deps.desk.soundDevices(fresh) : []
      return this.json(res, 200, { devices, labels: (await this.deps.desk.soundLabels?.()) ?? {} })
    }
    if (path === '/api/login' && method === 'POST') {
      if (!net.remoteEnabled) return this.fail(res, 404, 'Not found.')
      let body: unknown
      try { body = await this.readBody(req) } catch { return this.fail(res, 400, 'Bad request.') }
      const pin = typeof (body as { pin?: unknown })?.pin === 'string' ? (body as { pin: string }).pin.slice(0, 20) : ''
      const r = this.deps.auth.login(client, pin, net.pin, (this.deps.usersAllowed?.() ?? true) ? (net.users ?? []).filter((u) => u.enabled) : [])
      if (r.ok) return this.json(res, 200, { token: r.token })
      if (r.reason === 'locked') return this.json(res, 429, { error: `Too many wrong PINs. Try again in ${Math.max(1, Math.ceil(r.retryAfterMs / 1000))} seconds.` }, { 'Retry-After': String(Math.ceil(r.retryAfterMs / 1000)) })
      return this.json(res, 401, { error: 'That PIN or access code is not right.' })
    }
    if (path === '/api/state' && method === 'GET') {
      if (!net.remoteEnabled) return this.fail(res, 404, 'Not found.')
      const a = this.access(req)
      if (!a) return this.fail(res, 401, 'Sign in again.')
      return this.json(res, 200, this.phoneState(this.deps.state(), a, this.bearer(req)))
    }
    if (path === '/api/events' && method === 'GET') {
      // EventSource cannot send a header, so the phone's sign-in token comes in the address (only to this server, never logged).
      if (!net.remoteEnabled) return this.fail(res, 404, 'Not found.')
      const token = (url.searchParams.get('t') ?? '').slice(0, 200)
      const a = this.accessFor(token)
      if (!a) return this.fail(res, 401, 'Sign in again.')
      if (this.phones.size >= MAX_SSE_CLIENTS) return this.fail(res, 503, 'Too many phones.')
      res.writeHead(200, this.baseHeaders({ 'Content-Type': 'text/event-stream; charset=utf-8', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' }))
      const { quick, stream, record, ...rest } = this.deps.state()
      const dev = this.deps.desk?.pairing.deviceOf(token) ?? null
      const tail = WebServer.stateTail(quick, stream, record, a, dev && this.deps.desk ? this.deps.desk.extras(a, dev) : null, this.chatRev(a))
      res.write(`retry: 1500\ndata: ${WebServer.joinState(JSON.stringify(rest), tail)}\n\n`)
      // Round 157: a page that can take patches says so (&d=1); its memo starts from the whole state just sent.
      const deskX = dev && this.deps.desk ? this.deps.desk.extras(a, dev) : null
      const delta = url.searchParams.get('d') === '1' ? memoOf(Date.now(), WebServer.restParts(rest), WebServer.tailParts(quick, stream, record, a, deskX, this.chatRev(a))) : undefined
      this.phones.set(res, { token, rest: JSON.stringify(rest.service ? { ...rest, service: { ...rest.service, serverNow: 0 } } : rest), tail, delta })
      req.on('close', () => this.phones.delete(res))
      return
    }
    if (path === '/api/webpic' && method === 'GET') {
      // Round 160: a web page's own picture for slide previews (Canva, Vimeo, any site). It is the audience screen's picture of the
      // page, taken (with the shared picture above) only while that page is live there and a phone or desk asks, then kept per address.
      if (!net.remoteEnabled && !deskOn(net)) return this.fail(res, 404, 'Not found.')
      if (!this.access(req) && !this.accessFor((url.searchParams.get('t') ?? '').slice(0, 200))) return this.fail(res, 401, 'Sign in again.')
      const u = url.searchParams.get('u') ?? ''
      if (!u || u.length > 2000) return this.fail(res, 400, 'Bad request.')
      const jpg = await this.webPicture(u)
      if (!jpg) { res.writeHead(404, this.baseHeaders({ 'Cache-Control': 'no-store' })); return void res.end() }
      res.writeHead(200, this.baseHeaders({ 'Content-Type': 'image/jpeg', 'Content-Length': jpg.length, 'Cache-Control': 'private, max-age=20' }))
      return void res.end(jpg)
    }
    if (path === '/api/live.jpg' && method === 'GET') {
      // A picture element cannot send a header either, so the token may come in the address here too.
      if (!net.remoteEnabled) return this.fail(res, 404, 'Not found.')
      if (!this.access(req) && !this.accessFor((url.searchParams.get('t') ?? '').slice(0, 200))) return this.fail(res, 401, 'Sign in again.')
      const jpg = await this.snapshot()
      if (!jpg) { res.writeHead(204, this.baseHeaders()); return void res.end() }
      res.writeHead(200, this.baseHeaders({ 'Content-Type': 'image/jpeg', 'Content-Length': jpg.length }))
      return void res.end(jpg)
    }
    // Round 86: Control the audience screen (a live web page such as Canva or Google Slides), as the operator can under Live.
    // The same validated commands, sent to the audience window as real input. Anyone who may change slides may do this.
    if (path === '/api/web' && method === 'POST') {
      if (!net.remoteEnabled || !this.deps.web) return this.fail(res, 404, 'Not found.')
      const a = this.access(req)
      if (!a) return this.fail(res, 401, 'Sign in again.')
      if (!WebServer.can(a, 'slides')) return this.fail(res, 403, 'Your access does not include changing slides. Ask the operator.')
      let body: unknown
      try { body = await this.readBody(req) } catch { return this.fail(res, 400, 'Bad request.') }
      const c = parseWebControl(body)
      if (!c) return this.fail(res, 400, 'That control is not allowed.')
      try { return this.json(res, 200, await this.deps.web(c)) } catch { return this.json(res, 200, { ok: false, message: 'That did not reach the page.' }) }
    }
    if (path === '/api/web.jpg' && method === 'GET') {
      // The picture for the phone's control pad; an <img> sends no header, so the token may come in the address.
      if (!net.remoteEnabled || !this.deps.webSnapshot) return this.fail(res, 404, 'Not found.')
      const a = this.access(req) ?? this.accessFor((url.searchParams.get('t') ?? '').slice(0, 200))
      if (!a) return this.fail(res, 401, 'Sign in again.')
      if (!WebServer.can(a, 'slides')) return this.fail(res, 403, 'Your access does not include changing slides.')
      const jpg = await this.deps.webSnapshot().catch(() => null)
      if (!jpg) { res.writeHead(204, this.baseHeaders()); return void res.end() }
      res.writeHead(200, this.baseHeaders({ 'Content-Type': 'image/jpeg', 'Content-Length': jpg.length, 'Cache-Control': 'no-store' }))
      return void res.end(jpg)
    }
    if (path.startsWith('/api/bible') && method === 'GET') {
      if (!net.remoteEnabled) return this.fail(res, 404, 'Not found.')
      if (!this.access(req)) return this.fail(res, 401, 'Sign in again.')
      const b = this.deps.bible
      if (!b) return this.json(res, 200, { versions: [] })
      const versions = b.versions()
      const v = url.searchParams.get('v') ?? ''
      const known = versions.some((x) => x.abbr === v)
      try {
        if (path === '/api/bible') return this.json(res, 200, { versions })
        if (!known) return this.fail(res, 404, 'That Bible translation is not in LeurCast.')
        if (path === '/api/bible/books') return this.json(res, 200, { books: b.books(v) })
        if (path === '/api/bible/chapters') {
          const book = Number(url.searchParams.get('b'))
          if (!Number.isInteger(book) || book < 1 || book > 66) return this.fail(res, 400, 'Pick a book.')
          return this.json(res, 200, { chapters: b.chapters(v, book) })
        }
        if (path === '/api/bible/passage') {
          const ref = (url.searchParams.get('ref') ?? '').slice(0, 100)
          return this.json(res, 200, b.passage(v, ref))
        }
        if (path === '/api/bible/search') {
          const q = (url.searchParams.get('q') ?? '').slice(0, 100)
          return this.json(res, 200, { hits: q.trim().length < 2 ? [] : b.search(v, q) })
        }
      } catch (e) { return this.fail(res, 400, e instanceof Error ? e.message : 'Could not read the Bible.') }
      return this.fail(res, 404, 'Not found.')
    }
    if (path === '/api/outline' && method === 'GET') {
      if (!net.remoteEnabled) return this.fail(res, 404, 'Not found.')
      if (!this.access(req)) return this.fail(res, 401, 'Sign in again.')
      return this.json(res, 200, this.deps.outline())
    }
    if (path === '/api/command' && method === 'POST') {
      if (!net.remoteEnabled) return this.fail(res, 404, 'Not found.')
      const a = this.access(req)
      if (!a) return this.fail(res, 401, 'Sign in again.')
      let body: unknown
      try { body = await this.readBody(req) } catch { return this.fail(res, 400, 'Bad request.') }
      const cmd = parseRemoteCommand(body)
      if (!cmd) return this.fail(res, 400, 'That command is not allowed.')
      if (!commandAllowed(cmd, a.permissions)) {
        if (a.who === null && (cmd.type === 'stream' || cmd.type === 'record')) return this.fail(res, 403, 'Starting the stream or a recording from a phone is turned off in LeurCast → Phone, OBS and vMix.')
        return this.fail(res, 403, 'Your access does not include that. Ask the operator.')
      }
      const dev = this.deps.desk?.pairing.deviceOf(this.bearer(req)) ?? null
      const by = dev ? `${a.name || 'The technician'} (${dev.name})` : a.name || (a.who === null ? 'A phone with the main PIN' : a.role)
      try {
        await this.deps.execute(cmd, by)
        // Round 154: the operator sees what a technician desk changed in what goes out (the stream, recording, cameras).
        const note = dev ? deskNote(cmd, by) : null
        if (note) this.deps.desk?.note(note)
        return this.json(res, 200, { ok: true })
      } catch (e) { return this.fail(res, 409, e instanceof Error ? e.message : 'Could not do that.') }
    }

    if (path === '/api/chat' && method === 'GET') {
      if (!net.remoteEnabled) return this.fail(res, 404, 'Not found.')
      const a = this.access(req)
      if (!a) return this.fail(res, 401, 'Sign in again.')
      if (!WebServer.can(a, 'chat')) return this.json(res, 200, { messages: [], lastId: 0, epoch: 0 })
      const since = Number(url.searchParams.get('since') ?? 0)
      return this.json(res, 200, this.deps.chatList(Number.isInteger(since) && since >= 0 ? since : 0))
    }
    if (path === '/api/chat' && method === 'POST') {
      if (!net.remoteEnabled) return this.fail(res, 404, 'Not found.')
      const a = this.access(req)
      if (!a) return this.fail(res, 401, 'Sign in again.')
      if (!WebServer.can(a, 'chat')) return this.fail(res, 403, 'Your access does not include chat.')
      let body: unknown
      try { body = await this.readBody(req) } catch { return this.fail(res, 400, 'Bad request.') }
      const b = (body ?? {}) as { name?: unknown; text?: unknown }
      // A person's messages carry the name the operator gave them, so the operator knows who is asking.
      const r = this.deps.chatPost(client, a.who === null ? b.name : a.name, b.text)
      return r.ok ? this.json(res, 200, { ok: true, message: r.message }) : this.fail(res, r.error.startsWith('You are') ? 429 : 400, r.error)
    }
    if (path === '/api/photos' && method === 'GET') {
      if (!net.remoteEnabled) return this.fail(res, 404, 'Not found.')
      const a = this.access(req)
      if (!a) return this.fail(res, 401, 'Sign in again.')
      if (!WebServer.can(a, 'announce')) return this.fail(res, 403, 'Your access does not include announcements.')
      const p = this.deps.photos?.((url.searchParams.get('q') ?? '').slice(0, 100))
      return this.json(res, 200, { photos: p?.list ?? [], total: p?.total ?? 0 })
    }
    if (path === '/api/quick' && method === 'POST') {
      if (!net.remoteEnabled) return this.fail(res, 404, 'Not found.')
      const a = this.access(req)
      if (!a) return this.fail(res, 401, 'Sign in again.')
      if (!WebServer.can(a, 'announce')) return this.fail(res, 403, a.who === null ? 'Showing announcements from a phone is turned off in LeurCast → Phone, OBS and vMix.' : 'Your access does not include announcements.')
      let body: unknown
      try { body = await this.readBody(req) } catch { return this.fail(res, 400, 'Bad request.') }
      const q = parseQuickRequest(body)
      if (!q) return this.fail(res, 400, 'Type the announcement first.')
      // Round 76: the operator chooses how long a phone announcement stays (Phone, OBS and vMix). Round 77: the phone may pick shorter.
      if (!q.full) q.seconds = phoneAskedSeconds(q.seconds, net)
      try { this.deps.quick(q, a.who !== null); return this.json(res, 200, { ok: true }) } catch (e) { return this.fail(res, 409, e instanceof Error ? e.message : 'Could not do that.') }
    }

    // ----- Output for OBS / vMix (and the app's own stream renderer)
    if (path === '/output' && method !== 'POST') {
      // With a phone's token it is the phone remote's live screen, shown inside the remote page.
      const phone = !this.keyOk(url) && this.phoneOk(url)
      if (!phone && !this.keyOk(url)) return this.fail(res, 404, 'Not found.')
      const nonce = randomBytes(16).toString('base64')
      // Round 123: the stream's sound tap (an audio worklet) is the one script allowed besides the page's own.
      const host = /^[\w.:[\]-]+$/.test(req.headers.host ?? '') ? req.headers.host : null
      return this.html(res, nonce, outputPage(nonce), 'https-self', phone, host ? `http://${host}/output/sound-tap.js` : '')
    }
    if (path === '/output/sound-tap.js' && method === 'GET') {
      res.writeHead(200, this.baseHeaders({ 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-cache' }))
      return void res.end(SOUND_TAP_JS)
    }
    if (path === '/api/output/webmirror' && method === 'GET') {
      // Round 98: the web page on the audience screen as a moving picture (MJPEG), so the stream follows it whatever moves it.
      if (!this.keyOk(url) || !this.deps.webMirror) return this.fail(res, 404, 'Not found.')
      let open = true, headed = false, first: Buffer | null = null
      // Each picture is followed at once by the next part's boundary and headers: Chromium shows a part only once the next part's
      // headers have come (a boundary alone is not enough), so without this the stream stays one picture behind: a page moved once
      // shows nothing until it moves again. The headers therefore carry no length (checked in Chromium, round 98).
      const NEXT = '\r\n--leurcastframe\r\nContent-Type: image/jpeg\r\n\r\n'
      const send = (jpeg: Buffer): void => { res.write(jpeg); res.write(NEXT) }
      const unwatch = await this.deps.webMirror({
        frame: (jpeg) => {
          if (!open) return
          if (!headed) { first = jpeg; return } // the picture already there comes before the headers are written
          if (res.writableLength > 2_000_000) return // a slow viewer skips pictures rather than piling them up
          send(jpeg)
        },
        end: () => { if (open) { open = false; if (headed) { res.write(MIRROR_END_JPEG); res.end('\r\n--leurcastframe--\r\n') } } },
      }).catch(() => null)
      if (!unwatch) return this.fail(res, 404, 'No web page on the audience screen.')
      if (!open) { unwatch(); return this.fail(res, 404, 'No web page on the audience screen.') }
      res.writeHead(200, this.baseHeaders({ 'Content-Type': 'multipart/x-mixed-replace; boundary=leurcastframe', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' }))
      headed = true
      res.write('--leurcastframe\r\nContent-Type: image/jpeg\r\n\r\n')
      if (first) send(first)
      req.on('close', () => { open = false; unwatch() })
      return
    }

    if (path === '/feed/program.ts' && (method === 'GET' || method === 'HEAD')) {
      // Round 137: the program feed for OBS (Media Source, “Local File” off) and vMix (a stream input): exactly what LeurCast streams,
      // already drawn and encoded (camera, web pages, videos with their sound, loops, transitions), as live MPEG-TS over HTTP. Only
      // with “Web pages for OBS, vMix and stage tablets” on and the output key.
      if (!this.deps.network().outputEnabled || !this.keyOk(url) || !this.deps.programFeed) return this.fail(res, 404, 'Not found.')
      const headers = this.baseHeaders({ 'Content-Type': 'video/mp2t', 'Cache-Control': 'no-cache, no-store', Connection: 'close', 'X-Accel-Buffering': 'no' })
      if (method === 'HEAD') { res.writeHead(200, headers); return void res.end() }
      let open = true
      const behind = new FeedBehind()
      const close = (): void => { if (open) { open = false; res.end() } }
      const stop = this.deps.programFeed({
        write: (chunk) => {
          if (!open) return
          if (res.writableLength > FEED_HARD_CAP || behind.hopeless) { close(); return }
          behind.sent(chunk.byteLength)
          res.write(chunk)
        },
        congested: () => behind.update(res.writableLength)
      }, close, `the program at ${String(req.socket.remoteAddress ?? 'unknown').replace(/^::ffff:/, '')}`)
      if (typeof stop === 'string') { open = false; return this.fail(res, 503, stop) }
      // A live stream: no length and no chunks, the connection simply carries it until either side closes (as a TV stream server).
      res.removeHeader('Transfer-Encoding')
      res.writeHead(200, headers)
      res.flushHeaders() // the program sees the answer at once, before the first keyframe comes
      res.socket?.setNoDelay(true)
      let left = false
      const leave = (): void => { open = false; if (!left) { left = true; stop() } }
      req.on('close', leave)
      res.on('close', leave)
      return
    }

    if (path === '/stage' && method !== 'POST') {
      if (!this.keyOk(url)) return this.fail(res, 404, 'Not found.')
      const nonce = randomBytes(16).toString('base64')
      return this.html(res, nonce, stagePage(nonce), 'https')
    }
    if (path === '/api/stage/web.jpg' && method === 'GET') {
      // Round 195: the live web page as the audience screen shows it, one picture at a time. The tablet names the picture it has (n) and
      // is answered when there is a newer one, so a still page sends nothing and a slow Wi-Fi simply asks less often. This works in every
      // tablet's browser (moving JPEGs do not in all). 204: nothing new, ask again. 404: no audience screen is open, load the page itself.
      // Round 208: the technician desk's monitor too (signed in with its own token). It asks for calm pictures: at most four a second.
      const desk = !this.keyOk(url) && this.deskToken(url)
      if (!desk && !this.keyOk(url)) return this.fail(res, 404, 'Not found.')
      if (!this.deps.webPictures) return this.fail(res, 404, 'No audience screen is open.')
      const pictures = this.deps.webPictures
      const poll = desk ? (this.deskWebPoll ??= new WebPicturePoll({ follow: (f) => pictures.follow(f, true) })) : (this.webPoll ??= new WebPicturePoll(pictures))
      if (poll.busy >= MAX_SSE_CLIENTS) return this.fail(res, 503, 'Too many viewers.')
      const n = url.searchParams.get('n') ?? ''
      const p = await poll.next(/^\d{1,12}$/.test(n) ? Number(n) : -1, (cb) => res.on('close', cb))
      if (res.destroyed) return
      if (p === 'none') return this.fail(res, 404, 'No audience screen is open.')
      if (!p || typeof p === 'string') { res.writeHead(204, this.baseHeaders({ 'Cache-Control': 'no-store' })); return void res.end() }
      res.writeHead(200, this.baseHeaders({ 'Content-Type': 'image/jpeg', 'Content-Length': p.jpeg.length, 'Cache-Control': 'no-store', 'X-Picture': String(p.seq) }))
      return void res.end(p.jpeg)
    }
    if (path === '/api/stage/events' && method === 'GET') {
      if (!this.keyOk(url)) return this.fail(res, 404, 'Not found.')
      if (this.sse.size + this.stageSse.size >= MAX_SSE_CLIENTS) return this.fail(res, 503, 'Too many viewers.')
      res.writeHead(200, this.baseHeaders({ 'Content-Type': 'text/event-stream; charset=utf-8', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' }))
      res.write(`retry: 2000\ndata: ${JSON.stringify(this.deps.stage())}\n\n`)
      this.stageSse.add(res)
      req.on('close', () => this.stageSse.delete(res))
      return
    }
    if (path === '/api/output/slideshow' && method === 'GET') {
      if (!this.keyOrPhone(url)) return this.fail(res, 404, 'Not found.')
      const id = url.searchParams.get('id') ?? ''
      const slides = /^\d{1,12}$/.test(id) ? this.deps.slideshow?.(Number(id)) : null
      if (!slides) return this.fail(res, 404, 'Not found.')
      return this.json(res, 200, { slides })
    }
    if (path === '/api/output/events' && method === 'GET') {
      const phoneToken = this.keyOk(url) ? null : (url.searchParams.get('t') ?? '').slice(0, 200)
      if (phoneToken !== null && !this.phoneOk(url)) return this.fail(res, 404, 'Not found.')
      if (this.sse.size + this.stageSse.size >= MAX_SSE_CLIENTS) return this.fail(res, 503, 'Too many viewers.')
      res.writeHead(200, this.baseHeaders({ 'Content-Type': 'text/event-stream; charset=utf-8', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' }))
      res.write(`retry: 2000\ndata: ${this.outputJson()}\n\n`)
      this.sse.add(res)
      if (phoneToken === null && /^(::ffff:)?127\.|^::1$/.test(req.socket.remoteAddress ?? '')) { this.localPages.add(res); req.on('close', () => this.localPages.delete(res)) }
      if (phoneToken !== null) this.phoneOut.set(res, phoneToken)
      req.on('close', () => { this.sse.delete(res); this.phoneOut.delete(res) })
      return
    }
    // Round 146: the countdown frame: LeurCast's own countdown drawing (designs of every kind) inside the stream page.
    if (path === '/stream-countdown' && method === 'GET') {
      if (!this.keyOrPhone(url)) return this.fail(res, 404, 'Not found.')
      const f = this.deps.frameFile?.('stream-countdown.html')
      if (!f) return this.fail(res, 404, 'Not found.')
      res.writeHead(200, this.baseHeaders({
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'"
      }))
      return void createReadStream(f.path).on('error', () => res.destroy()).pipe(res)
    }
    const am = /^\/assets\/([A-Za-z0-9_.-]{1,120})$/.exec(path)
    if (am && method === 'GET') {
      // Only the files the countdown frame loads (worked out from its page when the app starts); they hold no data of the church.
      const f = this.deps.frameFile?.(am[1])
      if (!f) return this.fail(res, 404, 'Not found.')
      res.writeHead(200, { 'Content-Type': f.mime, 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin' })
      return void createReadStream(f.path).on('error', () => res.destroy()).pipe(res)
    }
    const cm = /^\/countdown\/((?:thumbs\/)?[a-z0-9][a-z0-9-]{0,60}\.(?:svg|jpg))$/.exec(path)
    if (cm && method === 'GET') {
      if (!this.keyOrPhone(url)) return this.fail(res, 404, 'Not found.')
      const p = this.deps.countdownPath?.(cm[1])
      if (!p) return this.fail(res, 404, 'Not found.')
      res.writeHead(200, { 'Content-Type': cm[1].endsWith('.svg') ? 'image/svg+xml' : 'image/jpeg', 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; img-src data:; style-src 'unsafe-inline'" })
      return void createReadStream(p).on('error', () => res.destroy()).pipe(res)
    }
    // Round 160: the still picture of a built-in moving picture (480 × 270 JPEG, about 10 KB), for slide previews on phones and
    // tablets. The moving SVG itself (up to 2 MB, hundreds of animations and blurs) left some phones' previews black.
    const bt = /^\/builtin-motion\/thumbs\/(svg-[a-z0-9-]{1,60}\.jpg)$/.exec(path)
    if (bt && method === 'GET') {
      if (!this.keyOrPhone(url)) return this.fail(res, 404, 'Not found.')
      const p = this.deps.builtinMotionPath?.(`thumbs/${bt[1]}`)
      if (!p) return this.fail(res, 404, 'Not found.')
      res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff' })
      return void createReadStream(p).on('error', () => res.destroy()).pipe(res)
    }
    const bm = /^\/builtin-motion\/(svg-[a-z0-9-]{1,60}\.svg)$/.exec(path)
    if (bm && method === 'GET') {
      if (!this.keyOrPhone(url)) return this.fail(res, 404, 'Not found.')
      const p = this.deps.builtinMotionPath?.(bm[1])
      if (!p) return this.fail(res, 404, 'Not found.')
      res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; img-src data:; style-src 'unsafe-inline'" })
      return void createReadStream(p).on('error', () => res.destroy()).pipe(res)
    }
    const dm = /^\/motion-design\/(u-[a-z0-9]{4,24})\.svg$/.exec(path)
    if (dm && method === 'GET') {
      if (!this.keyOrPhone(url)) return this.fail(res, 404, 'Not found.')
      const svg = await this.deps.motionDesignSvg?.(dm[1]).catch(() => null)
      if (!svg) return this.fail(res, 404, 'Not found.')
      res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'private, no-cache', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; img-src data:; style-src 'unsafe-inline'" })
      return void res.end(svg)
    }
    // Round 165: the motion loops drawn once into seamless videos, for the stream page and the OBS / vMix pages (key= only). Those
    // pages drew a built-in moving picture into a canvas 30 times a second on the processor, next to the encoder; the video is
    // decoded by the graphics chip. A phone (t=) never gets them: it shows the loop's still picture, as before (Round 160).
    if (path === '/loop-videos' && method === 'GET') {
      if (!this.keyOk(url)) return this.fail(res, 404, 'Not found.')
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' })
      return void res.end(JSON.stringify(this.deps.loopVideos?.() ?? {}))
    }
    const lv = /^\/loop-video\/([a-z0-9.-]{1,100}\.mp4)$/.exec(path)
    if (lv && (method === 'GET' || method === 'HEAD')) {
      if (!this.keyOk(url) || !LOOP_VIDEO_FILE.test(lv[1])) return this.fail(res, 404, 'Not found.')
      const p = this.deps.loopVideoPath?.(lv[1])
      let size: number
      try { if (!p) throw new Error('none'); size = statSync(p).size } catch { return this.fail(res, 404, 'Not found.') }
      const range = parseRange(req.headers.range, size)
      // A made file never changes (its name holds the hash of what it shows), so it may be kept for a day.
      const common = { 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff' }
      if (range === null) { res.writeHead(416, { 'Content-Range': `bytes */${size}` }); return void res.end() }
      const r = range === 'none' ? { start: 0, end: size - 1 } : range
      res.writeHead(range === 'none' ? 200 : 206, { ...common, 'Content-Length': r.end - r.start + 1, ...(range === 'none' ? {} : { 'Content-Range': `bytes ${r.start}-${r.end}/${size}` }) })
      if (method === 'HEAD' || size === 0) return void res.end()
      return void createReadStream(p as string, { start: r.start, end: r.end }).on('error', () => res.destroy()).pipe(res)
    }
    const fm = /^\/fonts\/([a-z0-9-]{1,80}\.(?:woff2|woff|ttf|otf))$/.exec(path)
    if (fm && method === 'GET') {
      if (!this.keyOrPhone(url)) return this.fail(res, 404, 'Not found.')
      const p = this.deps.fontPath?.(fm[1])
      if (!p) return this.fail(res, 404, 'Not found.')
      res.writeHead(200, { 'Content-Type': fontMime(fm[1]), 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff' })
      return void createReadStream(p).on('error', () => res.destroy()).pipe(res)
    }
    const mm = /^\/media\/(\d{1,12})$/.exec(path)
    if (mm && method !== 'POST') {
      const keyed = this.keyOk(url)
      if (!keyed && !this.phoneOk(url)) return this.fail(res, 404, 'Not found.')
      const thumb = url.searchParams.get('thumb') === '1'
      // Round 208: a desk's monitor plays the small copy (640 wide, at most 1.5 Mbit/s) the operator's own previews use; never the whole file.
      const small = !keyed && url.searchParams.get('small') === '1'
      if (small && !this.deskToken(url)) return this.fail(res, 404, 'Not found.')
      let file = small ? await (this.deps.smallVideo?.(Number(mm[1])) ?? null) : await this.deps.media(Number(mm[1]), thumb)
      // Round 85: a phone (signed in with its token, not the browser-source key) gets a video's poster, never the video itself.
      // Streaming whole videos to phones over Wi-Fi came out of the process that also feeds the audience screen its video, and
      // made the room's video stutter while a phone was connected. OBS, vMix and the stream page (key=) still get the video.
      if (file && !keyed && !small && !thumb && file.mime.startsWith('video/')) file = await this.deps.media(Number(mm[1]), true)
      if (!file || (!keyed && file.mime.startsWith('audio/'))) return this.fail(res, 404, 'Not found.') // music is only for the stream page
      let size: number, etag: string
      try { const st = statSync(file.path); size = st.size; etag = `"${st.size.toString(36)}-${Math.round(st.mtimeMs).toString(36)}"` } catch { return this.fail(res, 404, 'Not found.') }
      // Round 175: the stream page and browser sources ask each time whether the file is still the same (a file can be replaced under its
      // number during a stream), and get its content only when it is not. Phones ask again after 5 minutes
      // (Round 176; an hour before, so a replaced picture stayed the old one).
      const cache = keyed ? 'private, no-cache' : 'private, max-age=300'
      if (req.headers['if-none-match'] === etag) { res.writeHead(304, { ETag: etag, 'Cache-Control': cache }); return void res.end() }
      const range = parseRange(req.headers['if-range'] !== undefined && req.headers['if-range'] !== etag ? undefined : req.headers.range, size)
      const common = { 'Content-Type': file.mime, 'Accept-Ranges': 'bytes', 'Cache-Control': cache, ETag: etag, 'X-Content-Type-Options': 'nosniff' }
      if (range === null) { res.writeHead(416, { 'Content-Range': `bytes */${size}` }); return void res.end() }
      if (range === 'none') {
        res.writeHead(200, { ...common, 'Content-Length': size })
        if (method === 'HEAD') return void res.end()
        return void createReadStream(file.path).on('error', () => res.destroy()).pipe(res)
      }
      res.writeHead(206, { ...common, 'Content-Range': `bytes ${range.start}-${range.end}/${size}`, 'Content-Length': range.end - range.start + 1 })
      if (method === 'HEAD') return void res.end()
      return void createReadStream(file.path, { start: range.start, end: range.end }).on('error', () => res.destroy()).pipe(res)
    }

    return this.fail(res, 404, 'Not found.')
  }
}
