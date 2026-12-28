import type { CameraWall } from './cameraWall'
import { NO_LEVELS, type SourceLevels } from '@shared/streamLevels'
import { remoteStreamContent, streamContentCommand, type StreamOwn, type StreamProgramCommand, type StreamProgramState } from '@shared/streamProgram'
import { srtCallerUrl, type SrtConfig } from './srtOutput'
import type { SrtStatus } from '../shared/remote'
import type { ControlInfo } from '../shared/controlApi'
import { computeView } from '@shared/liveReducer'
import type { FontFile } from '@shared/fonts'
import type { PtzCommand } from '@shared/ptz'
import type { VmixAction, VmixState } from '@shared/vmix'
import type { ObsCommand, ObsState } from '@shared/obs'
import { randomBytes, randomInt } from 'node:crypto'
import { readFile, stat } from 'node:fs/promises'
import { motionAssetId, svgMotion } from '@shared/motionDesigns'
import { designSvg } from '@shared/streamDesign'
import { activeMessages, allTimers, withScreen } from '@shared/overlays'
import { browserMediaOf, browserSlideshow, buildBrowserOutput, mediaSignature, type BrowserOutput } from '@shared/browserOutput'
import { browserMusicOf, gainOf, mixOf, musicSignature, videoHeardOnStream } from '@shared/streamMix'
import { DEFAULT_DUCKING, musicVolume } from '@shared/ducking'
import type { AudioBinState as AudioBinStateR55 } from '@shared/audioBin'
import { NO_SERVICE, type RemoteService } from '@shared/serviceStart'
import { buildRemoteState, isPhoneAnnouncement, phoneQuickSeconds, quickOnScreen, remoteVideo, videoCommands, videoNote, type NetworkInfo, type OutlineSlide, type RemoteCommand, type RemoteNavInfo, type RemoteOutline, type RemoteState } from '@shared/remote'
import { buildStagePayload, stageMediaOf, type StagePayload } from '@shared/stagePayload'
import { AUTO_LAYOUT, stageAutoOn, stageLayoutNow } from '@shared/stageAuto'
import { allLayouts, layoutById, quickLayouts, stageShortName } from '@shared/stage'
import type { MacroAction } from '@shared/macros'
import type { AudioBinState, AudioRequest } from '@shared/audioBin'
import type { CameraLayout, CameraSettings, CameraTarget } from '@shared/camera'
import type { RecordStatus } from '@shared/record'
import type { StreamStatus } from '@shared/stream'
import { stepZoom } from '@shared/liveReducer'
import type { LiveCommand, LiveState, MediaCommand, MediaState, OutputFrame, OverlayCommand, OverlayState, PlaylistSlide, Settings, StageFeed } from '@shared/types'
import type { MacroRunner } from './macroRunner'
import { quickMessage, type QuickRequest } from '@shared/chat'
import { deviceChoice, deviceLockOf, isDeviceName, withMix, type DeskMic } from '@shared/deskSound'
import { DESK_MUSIC_MAX, deskOn, deskStream, type DeskExtras, type DeskLibrary, type DeskLoop, type DeskPairRequest, type DeskSystem } from '@shared/desk'
import { DeskPairing } from './deskPairing'
import { streamHealth, type AudioInput } from '@shared/stream'
import type { ChatService } from './chatService'
import { RemoteAuth } from './remoteAuth'
import { rankLanAddresses, type Ifaces } from '@shared/lanRank'
import { liveWebUrl, remoteWebOf, type WebControlCommand, type WebControlResult } from '@shared/webControl'
import { WebServer, type MediaFile, type PhoneBible, type WebServerStatus } from './webServer'
import { browserCountdown, countdownOnAudience } from '@shared/streamCountdown'
import { activeLayoutId, browserStreamLayout, applySavedLayout } from '@shared/streamLayout'
import { browserStreamTransition } from '@shared/streamTransition'
import { withCameraScene } from '@shared/presets'

/**
 * IPv4 addresses that other devices on the same network can reach, best first (round 85: the Wi-Fi or Ethernet adapter the
 * computer uses for its router before virtual-machine and VPN adapters; see shared/lanRank).
 */
export function lanAddresses(ifaces: Ifaces, routeAddress?: string | null): string[] {
  return rankLanAddresses(ifaces, routeAddress).map((a) => a.address)
}

/** Round 85: when the chosen port is taken (or reserved by Windows), the next free one of these is used instead. */
export const PORT_TRIES = 10

export interface NetworkDeps {
  /** Round 47: remote users with their own access codes need Pro; the shared PIN always works. */
  usersAllowed?(): boolean
  /** Round 52: true when the licence includes the Control API (Pro). */
  controlAllowed?(): boolean
  settings: { get<K extends keyof Settings>(key: K): Settings[K]; set(key: string, value: unknown): unknown }
  live: { get(): LiveState; output(): LiveState; dispatch(c: LiveCommand): unknown }
  /** Round 142: the stream's own content, when the operator sent some (only the stream page draws it). */
  streamOwn?(): StreamOwn | null
  /** Round 144: the stream program, for phones, the Control API and Companion (Follow audience, black, the stream's own video). */
  streamProgram?: { get(): StreamProgramState; dispatch(c: StreamProgramCommand, by?: string): unknown }
  overlay: { get(): OverlayState; forAudience(): OverlayState; dispatch(c: OverlayCommand): unknown }
  chat: ChatService
  media: { get(): MediaState; dispatch?(c: MediaCommand): unknown }
  setCameraLayout(target: CameraTarget, layout: CameraLayout): void
  setCameraSource?(id: string): void
  ptz?(cmd: PtzCommand): Promise<void>
  /** Round 58: vMix, when linked. `run` is called with remote=true, so the stream switch applies. */
  vmix?: { state(): VmixState; run(action: VmixAction, remote: boolean): Promise<unknown> }
  /** Round 59: OBS, when linked; also called with remote=true. */
  obs?: { state(): ObsState; run(c: ObsCommand, remote: boolean): Promise<unknown> }
  audio: { get(): AudioBinState; request(r: AudioRequest): unknown }
  stream: { get(): StreamStatus; start(): Promise<void> | void; stop(): void }
  record: { get(): RecordStatus; start(): Promise<void> | void; stop(): void; opensDevice?(): boolean }
  macros: MacroRunner
  feed(): StageFeed
  mediaFile(id: number, thumb?: boolean): MediaFile | null | Promise<MediaFile | null>
  /** Round 208: a video's small copy for the desk's monitor; whether a picture is one plain colour. */
  smallVideo?(id: number): Promise<MediaFile | null>
  plainPicture?(jpeg: Buffer): boolean
  /** Round 228: the motion loops the technician desk may put on the audience screen. */
  loops?(): DeskLoop[]
  /** Round 69: the photos in the media library (newest first), for Quick show on the phone. */
  photos?(q: string): { list: { id: number; name: string; kind: 'image' | 'video' }[]; total: number }
  photo?(id: number): { id: number; name: string; kind: 'image' | 'video' } | null
  /** Round 173: an announcement loop's slides and when the presentation changed last, for the stream's page and browser sources. */
  slideshow?: { rev(presentationId: number): string | null; slides(presentationId: number): PlaylistSlide[] | null }
  fonts?(): FontFile[]
  fontPath?(file: string): string | null
  builtinMotionPath?(file: string): string | null
  /** Round 165: the made motion loop videos and where their files are (stream page, OBS / vMix pages). */
  loopVideos?(): Record<string, import('../shared/loopVideo').LoopVideoEntry>
  loopVideoPath?(file: string): string | null
  /** Round 146: whether the countdown frame (/stream-countdown) can be served: the app was built (not a bare development run). */
  countdownFrame?(): boolean
  /** Round 180: the audience or second screen is open (it has a camera placed on a slide first). */
  screensOpen?(): boolean
  /** Round 146: a built-in countdown design's file (resources/countdowns), by name. */
  countdownPath?(file: string): string | null
  /** Round 146: a file of the countdown frame (out/renderer): the page itself or one of the assets it loads; null for anything else. */
  frameFile?(name: string): { path: string; mime: string } | null
  /** Asks the operator window to move to the next or previous slide (it owns the playlist position). */
  relay(cmd: RelayCommand): void
  /** The Bible for phones: translations, books, chapters, passages and search (read only). */
  bible?: PhoneBible
  /** A small JPEG of what the audience screen shows now, or null when it is not open. */
  snapshot?(): Promise<Buffer | null>
  /**
   * Round 86: the web page live on the audience screen, controlled from a phone exactly as from the operator window: `control` sends
   * real clicks, keys and scrolling to the audience window, `snapshot` is a JPEG of the page as the audience sees it, `muted` is the
   * shared sound state (see webControl.ts WebMute).
   */
  web?: { control(c: WebControlCommand): Promise<WebControlResult>; snapshot(): Promise<Buffer | null>; muted(url: string | null): boolean; mirror?(v: { frame(jpeg: Buffer): void; end(): void }): Promise<(() => void) | null>; pictures?: import('./webPictures').WebPictures }
  interfaces(): Ifaces
  /** Round 137: the program feed for OBS and vMix (see StreamController.feedTap), and how many programs read it now. */
  programFeed?(sink: { write(chunk: Uint8Array): void; congested(): boolean }, end: () => void, who?: string): (() => void) | string
  feedReaders?(): number
  /** Round 138: the SRT output's settings and state while it is on. */
  srt?(): { status: SrtStatus; config: SrtConfig } | null
  /** Round 85: the address of the adapter this computer uses for its router (lanRoute.ts); phones are most likely on that one. */
  routeAddress?(): Promise<string | null>
  log?: (level: 'info' | 'warn' | 'error', message: string, e?: unknown) => void
  /** Round 154: the technician desk: the music it can pick, the main computer's load, the encoder in use, and the operator's questions. */
  deskMusic?(): { id: number; title: string }[]
  deskSystem?(): DeskSystem | null
  /** Round 159: the main computer's sound devices for the stream (ffmpeg's list). */
  listSoundDevices?(): Promise<AudioInput[]>
  /** Round 174: the microphone alone, for the desk: its level now and how long nothing has been heard (see micWatch.ts). */
  micState?(): DeskMic
  /** Round 175: a small JPEG of what the stream shows (null: nothing runs), and how loud its other sources are. */
  streamPicture?(): Promise<Buffer | null>
  /** Round 198: the cameras' live pictures for the desk, and the camera settings the output pages get (held back while a camera is let go). */
  cameraWall?: Pick<CameraWall, 'next' | 'busy'>
  streamCamera?(): CameraSettings
  sourceLevels?(): SourceLevels
  encoderUsed?(): string | null
  /** The computers waiting for the operator's answer changed (the operator window shows them). */
  deskAsks?(waiting: DeskPairRequest[]): void
}

export type RelayCommand =
  | { type: 'next' | 'previous'; move?: true } | { type: 'back' } | { type: 'goto'; slideId: string } | { type: 'streamSend'; slideId: string } | { type: 'sermon'; op: 'next' | 'previous' }
  | { type: 'item'; op: 'next' | 'previous' } | { type: 'scripture'; version: string; reference: string }
  | { type: 'quickShow'; text: string }
  | { type: 'quickPhoto'; assetId: number; name: string }
  | { type: 'quickVideo'; assetId: number; name: string }
  | { type: 'quickLoop'; motion: string; name: string } // round 228
  | { type: 'quickClear' } // round 74
  | { type: 'note'; text: string } // round 73: a short line for the operator (e.g. a phone changed the video volume)

/** Owns the built-in web server: starts it when a feature needs it, builds what it serves, and runs what phones ask for. */
/**
 * True when the phone's live screen should be pictures of the real screen rather than the output page: a web page or a camera is
 * on air (the output page shows a placeholder for those), or the test pattern.
 */
export function needsSnapshot(frame: OutputFrame, camera: CameraSettings | null | undefined, media?: MediaState | null): boolean {
  // Round 85: never while a video is on the screen. Each picture is a capture of the audience window, and taking two a second
  // while it plays a video made that video stutter. The phone shows the video's poster and name instead.
  if (media && remoteVideo(media)) return false
  if (frame.test) return true
  if (camera && camera.screen && camera.screen.layout !== 'off') return true
  return (frame.elements ?? []).some((e) => e.kind === 'web' || e.kind === 'camera' || e.fill?.type === 'camera')
}

export class NetworkManager {
  readonly auth = new RemoteAuth()
  private server: WebServer
  private needs = new Set<string>() // what needs the output page on this computer: 'stream', 'record'
  private last: WebServerStatus = { running: false, host: '127.0.0.1', port: 0, error: null }
  private applying: Promise<void> = Promise.resolve()
  private wantedPort = -1 // the port in the settings the server was last started for (it may run on the next free one)

  constructor(private d: NetworkDeps) {
    this.server = new WebServer({
      network: () => d.settings.get('network'),
      usersAllowed: () => d.usersAllowed?.() ?? true,
      outputKey: () => d.settings.get('outputKey'),
      controlKey: () => (this.controlOn() ? d.settings.get('controlKey') ?? '' : ''),
      outputAllowed: () => d.settings.get('network').outputEnabled || this.needs.size > 0,
      churchName: () => d.settings.get('churchName'),
      remoteDesign: () => d.settings.get('remoteDesign'),
      state: () => this.remoteState(),
      output: () => this.output(),
      stage: () => this.stage(),
      outline: () => this.outline(),
      execute: (c, by) => this.execute(c, by),
      chatList: (since) => d.chat.list(since),
      chatPost: (client, name, text) => d.chat.fromPhone(client, name, text),
      quick: (q, byPerson) => this.quick(q, byPerson),
      media: (id, thumb) => d.mediaFile(id, thumb),
      smallVideo: d.smallVideo,
      plainPicture: d.plainPicture,
      photos: d.photos ? (q) => d.photos!(q) : undefined,
      fontPath: (f) => d.fontPath?.(f) ?? null,
      builtinMotionPath: (f) => d.builtinMotionPath?.(f) ?? null,
      slideshow: (id) => {
        // Only a loop that is on now: a page gets nothing the audience screen or the stream would not show.
        const on = this.audienceOverlay().props
        if (!d.settings.get('props').some((p) => p.kind === 'slideshow' && p.presentationId === id && on.includes(p.id))) return null
        const s = d.slideshow?.slides(id)
        return s ? browserSlideshow(s, d.settings.get('motionDesigns')) : null
      },
      loopVideos: () => d.loopVideos?.() ?? {},
      loopVideoPath: (f) => d.loopVideoPath?.(f) ?? null,
      countdownPath: (f) => d.countdownPath?.(f) ?? null,
      frameFile: (n) => d.frameFile?.(n) ?? null,
      motionDesignSvg: (id) => this.motionDesignSvg(id),
      bible: d.bible,
      snapshot: d.snapshot ? () => d.snapshot!() : undefined,
      cameraWall: d.cameraWall,
      streamPicture: d.streamPicture ? () => d.streamPicture!() : undefined,
      liveWebUrl: () => {
        const l = d.live.get()
        if (l.black || !l.current?.elements) return null
        const w = l.current.elements.find((e) => e.kind === 'web')
        return w && typeof w.text === 'string' ? w.text : null
      },
      web: d.web ? (c) => d.web!.control(c) : undefined,
      webSnapshot: d.web ? () => d.web!.snapshot() : undefined,
      webMirror: d.web?.mirror ? (v) => d.web!.mirror!(v) : undefined,
      webPictures: d.web?.pictures,
      programFeed: d.programFeed ? (sink, end, who) => d.programFeed!(sink, end, who) : undefined,
      auth: this.auth,
      desk: {
        pairing: this.desk,
        extras: (_a, dev) => ({ ...this.deskExtras(), device: { id: dev.id, name: dev.name } }),
        library: () => this.deskLibrary(),
        soundDevices: (fresh) => this.soundDevices(fresh),
        soundLabels: () => this.soundLabels(),
        note: (text) => { try { d.relay({ type: 'note', text }) } catch { /* the operator window is closed */ } d.log?.('info', text) },
        asked: () => d.deskAsks?.(this.desk.waiting())
      }
    })
  }

  /** Round 154: the technician desk's pairing (see deskPairing.ts). Paired computers are kept in the network settings. */
  readonly desk: DeskPairing = new DeskPairing({
    devices: () => this.d.settings.get('network').deskDevices ?? [],
    saveDevices: (list) => this.d.settings.set('network', { ...this.d.settings.get('network'), deskDevices: list }),
    issue: (who) => this.auth.issueFor(who),
    revoke: (t) => this.auth.revokeToken(t),
    ask: () => undefined, // the server names the person first, then calls `asked`
    withdraw: () => setTimeout(() => this.d.deskAsks?.(this.desk.waiting()), 0)
  })
  /** The operator answers a pairing question. */
  answerDesk(id: string, allow: boolean): boolean {
    const ok = this.desk.answer(id, allow)
    this.d.log?.('info', `Technician desk: the operator ${allow ? 'allowed' : 'refused'} a computer`)
    this.d.deskAsks?.(this.desk.waiting())
    return ok
  }
  removeDeskDevice(id: string): void { this.desk.remove(id); this.d.log?.('info', 'Technician desk: the operator removed a computer') }

  /** What a technician desk sees besides a phone's state. */
  // Round 155: worked out once per push (a quarter of a second) for every desk, not once per desk.
  private extrasMemo: { at: number; v: DeskExtras } | null = null
  private deskExtras(): DeskExtras {
    const now = Date.now()
    if (this.extrasMemo && now - this.extrasMemo.at < 200) return this.extrasMemo.v
    this.extrasMemo = { at: now, v: this.deskExtrasNow(now) }
    return this.extrasMemo.v
  }
  private deskExtrasNow(now: number): DeskExtras {
    const cfg = this.d.settings.get('stream')
    const s = this.d.stream.get()
    const r = this.d.record.get() as RecordStatus & { startedAt?: number | null; file?: string | null }
    const cam = this.d.settings.get('camera')
    return {
      stream: deskStream(s, cfg, streamHealth(s, cfg.fps, cfg.videoKbps), now, this.d.encoderUsed?.() ?? null),
      record: { state: r.state, uptimeSec: r.state === 'recording' && typeof r.startedAt === 'number' ? Math.max(0, Math.round((now - r.startedAt) / 1000)) : 0, message: r.message ?? null, file: '' },
      system: this.d.deskSystem?.() ?? null,
      cameras: {
        twoCamerasOk: this.d.settings.get('twoCameraCheck')?.verdict === 'ok',
        streamSecond: cam.stream.second ?? null,
        pictures: this.d.settings.get('network').deskPictures !== false,
        transitions: (this.d.settings.get('transitionPresets') ?? []).map((p) => ({ id: p.id, name: p.name })),
        transition: this.d.settings.get('streamTransition') ?? null
      },
      device: null,
      operator: { connected: true },
      sound: { mix: mixOf(cfg), device: cfg.audioDevice, deviceLock: deviceLockOf(s.state, r.state, this.d.record.opensDevice?.() ?? false), mic: this.d.micState?.() ?? { level: null, silentSec: 0 }, levels: this.d.sourceLevels?.() ?? NO_LEVELS }
    }
  }
  /**
   * Round 159: the main computer's sound devices (ffmpeg lists them there), for the desk. Kept for 30 seconds: listing starts a
   * short ffmpeg run, so a desk opening its sound box does not start one each time.
   */
  private devicesMemo: { at: number; list: AudioInput[] } | null = null
  private devicesRun: Promise<AudioInput[]> | null = null
  /** Round 163: the same list with each input's own name, for the operator's microphone picker (one memo for desk and operator). */
  async soundInputs(fresh: boolean): Promise<AudioInput[]> {
    const now = Date.now()
    if (!fresh && this.devicesMemo && now - this.devicesMemo.at < 30_000) return this.devicesMemo.list
    if (!this.d.listSoundDevices) return []
    if (!this.devicesRun) {
      this.devicesRun = this.d.listSoundDevices()
        .then((l) => l.filter((x) => isDeviceName(x.id)).slice(0, 64), () => [] as AudioInput[])
        .then((list) => { this.devicesMemo = { at: Date.now(), list }; return list })
        .finally(() => { this.devicesRun = null })
    }
    return this.devicesRun
  }
  async soundDevices(fresh: boolean): Promise<string[]> { return (await this.soundInputs(fresh)).map((x) => x.id) }
  /** Round 174: the names people know, for the inputs whose id is not that name. */
  async soundLabels(): Promise<Record<string, string>> { return Object.fromEntries((await this.soundInputs(false)).filter((x) => x.label !== x.id).map((x) => [x.id, x.label.slice(0, 200)])) }
  private deskLibrary(): DeskLibrary {
    const playlists = (this.d.settings.get('audioPlaylists') ?? []).map((p) => ({ id: p.id, name: p.name, tracks: p.trackIds.length }))
    const pics = this.d.photos?.('')
    return { playlists, music: (this.d.deskMusic?.() ?? []).slice(0, DESK_MUSIC_MAX), photos: pics?.list ?? [], photosTotal: pics?.total ?? 0, loops: this.d.loops?.() ?? [] }
  }

  /** Round 124: the SVG of an own design's base with the design's colours and speed (built-in moving pictures and imported SVGs). */
  private async motionDesignSvg(id: string): Promise<string | null> {
    const d = (this.d.settings.get('motionDesigns') ?? []).find((x) => x.id === id)
    if (!d) return null
    let file: string | null = null
    if (svgMotion(d.base)) file = this.d.builtinMotionPath?.(`${d.base}.svg`) ?? null
    else {
      const asset = motionAssetId(d.base)
      const f = asset !== null ? await this.d.mediaFile(asset) : null
      if (f && f.mime === 'image/svg+xml') file = f.path
    }
    if (!file) return null
    try {
      const st = await stat(file)
      if (st.size > 8 * 1024 * 1024) return null
      return designSvg(d, await readFile(file, 'utf8'))
    } catch { return null }
  }

  private stageChoice(): Pick<Settings, 'stageLayoutId' | 'stageAuto'> { return { stageLayoutId: this.d.settings.get('stageLayoutId'), stageAuto: this.d.settings.get('stageAuto') } }
  /** Overlays as the audience sees them: while the operator is rehearsing, the ones from before. */
  private audienceOverlay(): OverlayState { return this.d.overlay.forAudience() }

  output(): BrowserOutput {
    const s = this.d.settings
    const camera = this.d.streamCamera?.() ?? s.get('camera')
    const own = this.d.streamOwn?.() ?? null
    // Round 145: the countdown screen, for the audience screen (and so a stream following it) and for a stream showing its own.
    const ov = this.audienceOverlay(), cds = s.get('countdown')
    const onAudience = countdownOnAudience(ov, cds)
    const cd = onAudience || own?.countdown ? browserCountdown(cds, ov, Date.now(), s.get('motionDesigns'), undefined, { designs: s.get('countdownDesigns'), frame: this.d.countdownFrame?.() ?? false, camera }) : null
    return buildBrowserOutput(this.d.live.output(), this.audienceOverlay(), {
      transitionType: s.get('transitionType'), transitionMs: s.get('transitionMs'), width: s.get('outputWidth'), height: s.get('outputHeight'),
      media: this.d.media.get(), camera, creditScale: s.get('ccli')?.creditScale, altStyle: s.get('secondLanguage') ?? null, layout: s.get('audienceLayout') ?? null,
      props: s.get('props'), timers: allTimers({ countdown: s.get('countdown'), timers: s.get('timers') }), now: Date.now(), fonts: this.d.fonts?.() ?? [], motionDesigns: s.get('motionDesigns'),
      streamOwn: own, replaced: this.replaced, slideCamera: this.d.screensOpen?.() === false,
      slideshowRev: (id) => this.d.slideshow?.rev(id) ?? null,
      ...(cd ? { countdown: cd, countdownOnAudience: onAudience } : {}),
      streamLayout: browserStreamLayout(s.get('streamLayout'), s.get('churchName') ?? '', s.get('motionDesigns')),
      streamTransition: browserStreamTransition(s.get('streamTransition')),
      streamSound: (() => { const m = mixOf(s.get('stream')); return { video: gainOf(m.video), music: gainOf(m.music), camera: gainOf(m.camera), tracks: m.music.muted ? [] : browserMusicOf(this.d.audio.get(), this.d.media.get(), Date.now(), this.musicRoom(own)) } })()
    })
  }

  remoteState(): RemoteState {
    const s = this.d.settings
    // The stage layouts a phone can switch to: the same quick buttons the operator has under Live, plus the one showing now.
    const quick = quickLayouts(s.get('stageLayouts'), s.get('stageQuick'))
    const auto = stageAutoOn(this.stageChoice()), active = layoutById(s.get('stageLayouts'), stageLayoutNow(this.stageChoice(), this.d.feed().kind))
    const stage = { active: auto ? AUTO_LAYOUT : active.id, layouts: [{ id: AUTO_LAYOUT, name: 'Auto' }, ...(quick.some((l) => l.id === active.id) ? quick : [...quick, active]).map((l) => ({ id: l.id, name: stageShortName(l) }))] }
    const vmix = this.d.vmix?.state()
    const obs = this.d.obs?.state()
    return { ...this.baseState(), ...(vmix?.enabled ? { vmix } : {}), ...(obs?.enabled ? { obs } : {}), stage, service: this.serviceClock(), video: remoteVideo(this.d.media.get()), web: this.liveWeb(), ...(this.d.streamProgram ? { streamContent: { ...remoteStreamContent(this.d.streamProgram.get(), Date.now()), scenes: (s.get('streamScenes') ?? []).map((x) => ({ id: x.id, name: x.name })), layouts: (s.get('streamLayouts') ?? []).map((x) => ({ id: x.id, name: x.name })), layout: activeLayoutId(s.get('streamLayout'), s.get('streamLayouts') ?? []) } } : {}), screen: { snap: needsSnapshot(computeView(this.d.live.get()), s.get('camera'), this.d.media.get()) } }
  }

  /** Round 86: the web page on the audience screen (what the audience sees, so not the operator's rehearsal), for the phone. */
  private liveWeb(): RemoteState['web'] {
    if (!this.d.web) return null
    const url = liveWebUrl(computeView(this.d.live.output()))
    return remoteWebOf(url, this.d.web.muted(url))
  }

  /** Signs out the phones of people whose code changed, who were removed, or who were turned off. */
  private userCodes = new Map<string, string>()
  private syncUsers(users: NonNullable<Settings['network']['users']>): void {
    const now = new Map(users.filter((u) => u.enabled).map((u) => [u.id, u.code]))
    const gone = new Set([...this.userCodes].filter(([id, code]) => now.get(id) !== code).map(([id]) => id))
    if (gone.size > 0) this.auth.revokeWho(gone)
    this.userCodes = now
  }

  private baseState(): RemoteState {
    const s = this.d.settings
    const st = buildRemoteState({
      feed: this.d.feed(), macros: s.get('macros'), timers: allTimers(withScreen({ countdown: s.get('countdown'), timers: s.get('timers') }, this.d.overlay.get())), messages: s.get('messages'), props: s.get('props'),
      overlay: this.d.overlay.get(), audio: this.d.audio.get(), stream: this.d.stream.get(), record: this.d.record.get(), camera: s.get('camera'), cameraPresets: s.get('cameraPresets'), cameraPictures: s.get('network').deskPictures !== false, allowStream: s.get('network').allowStream, allowOverlay: s.get('network').allowOverlay === true, quickSeconds: phoneQuickSeconds(s.get('network')), readyMessages: s.get('readyMessages'), zoom: this.d.live.get().zoom,
      liveSlideId: this.nav.cueId ?? this.d.live.get().current?.id ?? null, outlineRev: this.outlineRev
    })
    return this.nav.back ? { ...st, back: this.nav.back } : st
  }

  private nav: RemoteNavInfo = { cueId: null, back: null }
  /** Round 158: the countdown or video item sent live, and the operator's "Back to …", for phones and desks. */
  setNav(v: RemoteNavInfo): void { this.nav = { cueId: v.cueId, back: v.back } }

  private service: Omit<RemoteService, 'serverNow'> = NO_SERVICE
  /** The operator window publishes the open service's clock; phones and the stage get it with this computer's time. */
  setService(v: Omit<RemoteService, 'serverNow'>): void {
    if (JSON.stringify(v) === JSON.stringify(this.service)) return
    this.service = v // phones get it with their next state (the server checks for changes four times a second)
  }
  serviceClock(): RemoteService { return { ...this.service, serverNow: Date.now() } }

  private outlineSlides: OutlineSlide[] = []
  private outlineRev = 0
  outline(): RemoteOutline { return { rev: this.outlineRev, slides: this.outlineSlides } }
  /** The operator window publishes the slide list the live slide came from; phones pick from it. */
  setOutline(slides: OutlineSlide[]): void {
    if (JSON.stringify(slides) === JSON.stringify(this.outlineSlides)) return
    this.outlineSlides = slides
    this.outlineRev++
  }

  stage(): StagePayload {
    // Round 224: the stage pages follow a rehearsal only when the stage display does. A practised web page is not on the audience screen, so there is no picture of it.
    const s = this.d.settings, live = this.d.live.get(), follows = !live.rehearsal || !!live.stageToo
    const seen = stageMediaOf(computeView(follows ? live : this.d.live.output()), this.d.media.get()), media = live.rehearsal && follows && seen?.kind === 'web' ? undefined : seen
    const ov = follows ? this.d.overlay.get() : this.audienceOverlay()
    return buildStagePayload(this.d.feed(), layoutById(s.get('stageLayouts'), stageLayoutNow(this.stageChoice(), this.d.feed().kind)), ov, allTimers(withScreen({ countdown: s.get('countdown'), timers: s.get('timers') }, ov)), Date.now(), media)
  }

  private replaced: Record<number, number> = {}
  /** Round 175: another file is behind this number now; the stream page and browser sources use it the next time they show it. */
  mediaReplaced(replaced: Record<number, number>): void { this.replaced = { ...replaced }; this.pushOutput() }

  /** Round 198: output pages open on this computer (LeurCast's own and browser sources of other programs): they open the stream's camera too. */
  get outsidePages(): number { return this.server.outsidePages }
  pushOutput(): void { this.server.pushOutput(); this.server.pushStage() }

  private lastMedia = ''
  /** Called on every media report (several a second). Browser sources are only told when the video itself changes. */
  onMedia(state: MediaState): void {
    const sig = mediaSignature(browserMediaOf(state)) + '#' + musicSignature(browserMusicOf(this.d.audio.get(), state, Date.now(), this.musicRoom(this.d.streamOwn?.() ?? null, state)))
    if (sig === this.lastMedia) return
    this.lastMedia = sig
    this.pushOutput()
  }

  /** Round 176: how far the music goes down on the stream, by the same settings as in the room. */
  private musicRoom(own: Parameters<typeof videoHeardOnStream>[1], state: MediaState = this.d.media.get()): { duck: number; duckMs: number } {
    const k = this.d.settings.get('ducking') ?? DEFAULT_DUCKING
    return { duck: musicVolume(1, false, k, videoHeardOnStream(mixOf(this.d.settings.get('stream')).video.muted, own, state)), duckMs: k.fadeMs }
  }

  private lastMusic = ''
  /** Round 55: the stream page plays background music into the stream; it is told when a track starts, stops, fades or changes volume. */
  onAudio(state: AudioBinStateR55): void {
    const sig = musicSignature(browserMusicOf(state, this.d.media.get(), Date.now(), this.musicRoom(this.d.streamOwn?.() ?? null)))
    if (sig === this.lastMusic) return
    this.lastMusic = sig
    this.pushOutput()
  }

  /** The Control API is served only while it is switched on and the licence includes it. */
  controlOn(): boolean { return this.d.settings.get('network').controlApi === true && (this.d.controlAllowed?.() ?? false) }
  /** A new Control API key: every Stream Deck button set up with the old one stops working. */
  regenerateControlKey(): void { this.d.settings.set('controlKey', randomBytes(16).toString('hex')) }
  /** What Settings shows for the Control API: the key only to the operator window, which asks for it. */
  controlInfo(): ControlInfo {
    const st = this.server.status
    const lan = st.running && st.host === '0.0.0.0'
    return { on: this.controlOn(), allowed: this.d.controlAllowed?.() ?? false, key: this.d.settings.get('controlKey') ?? '', urls: lan && this.controlOn() ? this.addresses().map((a) => `http://${a}:${st.port}/api/v1/`) : [], live: this.server.controlClients }
  }

  /** Creates the output key and PIN the first time they are needed. */
  ensureSecrets(): void {
    if (this.d.settings.get('outputKey') === '') this.d.settings.set('outputKey', randomBytes(16).toString('hex'))
    const n = this.d.settings.get('network')
    if (n.pin === '') this.d.settings.set('network', { ...n, pin: this.freshPin(n) })
    if (this.controlOn() && !this.d.settings.get('controlKey')) this.d.settings.set('controlKey', randomBytes(16).toString('hex'))
  }

  /** A new key makes every old browser-source address stop working. */
  regenerateOutputKey(): void { this.d.settings.set('outputKey', randomBytes(16).toString('hex')); this.server.dropKeyed(); this.pushOutput() }
  regeneratePin(): void { const n = this.d.settings.get('network'); this.d.settings.set('network', { ...n, pin: this.freshPin(n) }); this.auth.revokeAll() }
  /** A new 6-digit PIN that is not one of the people's access codes. */
  private freshPin(n: Settings['network']): string {
    const taken = new Set((n.users ?? []).map((u) => u.code))
    let pin = String(randomInt(100000, 1000000))
    while (taken.has(pin)) pin = String(randomInt(100000, 1000000))
    return pin
  }

  /** The stream and the recorder draw the output page, even when browser sources are off. */
  needOutput(reason: 'stream' | 'record', on: boolean): Promise<void> {
    if (on) this.needs.add(reason); else this.needs.delete(reason)
    return this.apply()
  }
  setStreaming(on: boolean): Promise<void> { return this.needOutput('stream', on) }

  /** Starts, restarts or stops the web server to match the settings. Safe to call at any time; calls run one after another. */
  apply(): Promise<void> {
    this.applying = this.applying.then(() => this.applyNow()).catch((e) => this.d.log?.('error', 'Web server change failed', e))
    return this.applying
  }

  private async applyNow(): Promise<void> {
    const n = this.d.settings.get('network')
    const lan = n.remoteEnabled || n.outputEnabled || this.controlOn()
    const needed = lan || this.needs.size > 0
    if (needed) this.ensureSecrets() // the stream renderer needs the output key too, even when nothing is exposed to the network
    if (!n.remoteEnabled) this.auth.revokeAll()
    if (!deskOn(n)) this.desk.signOutAll() // Round 154: turning the desk off signs every desk out at once
    this.syncUsers(n.users ?? [])
    if (!needed) { await this.server.stop(); this.last = { ...this.server.status }; this.wantedPort = -1; return }
    const host = lan ? '0.0.0.0' : '127.0.0.1'
    const cur = this.server.status
    if (cur.running && cur.host === host && this.wantedPort === n.port) return
    this.wantedPort = n.port
    // Round 85: on another computer the port may already be taken by another program, or reserved by Windows (Hyper-V, WSL and
    // Docker reserve ranges of ports). Then the next free port is used rather than leaving the phone remote off.
    let st = await this.server.start(host, n.port)
    for (let i = 1; !st.running && st.busy && i <= PORT_TRIES && n.port + i <= 65535; i++) {
      const next = await this.server.start(host, n.port + i)
      if (next.running) st = next
      else if (!next.busy) break
    }
    this.last = st
    this.d.log?.(this.last.running ? 'info' : 'warn', this.last.running ? `Web server listening on ${host}:${this.last.port}${this.last.port !== n.port ? ` (port ${n.port} was taken)` : ''}` : (this.last.error ?? 'Web server did not start'))
  }

  /** Where the stream renderer loads the output page from. */
  /**
   * The page LeurCast's own stream is drawn from. Round 132: `videoSound` false means LeurCast makes the video's sound itself (the
   * stream's own drawing process): the page then plays no video sound, and its picture follows LeurCast's video clock.
   */
  internalOutputUrl(pageVideoSound = true): string {
    return `http://127.0.0.1:${this.server.status.port}/output?key=${this.d.settings.get('outputKey')}${pageVideoSound ? '' : '&vsnd=1'}`
  }
  get serverRunning(): boolean { return this.server.status.running }

  private route: string | null = null
  private routeAt = 0
  /** Looks the router's adapter up again at most every 10 seconds (Wi-Fi changes, a cable plugged in); never waits for it. */
  private refreshRoute(): void {
    if (!this.d.routeAddress || Date.now() - this.routeAt < 10_000) return
    this.routeAt = Date.now()
    void this.d.routeAddress().then((a) => { this.route = a }, () => { this.route = null })
  }
  /** This computer's addresses on the network, the one phones can most likely reach first. */
  private addresses(): string[] { this.refreshRoute(); return lanAddresses(this.d.interfaces(), this.route) }

  /** Round 87: the web server as it runs now (Remote › Check the connection). */
  serverStatus(): { running: boolean; host: string; port: number } { const st = this.server.status; return { running: st.running, host: st.host, port: st.port } }

  info(): NetworkInfo {
    const n = this.d.settings.get('network')
    const key = this.d.settings.get('outputKey')
    this.refreshRoute()
    const ranked = rankLanAddresses(this.d.interfaces(), this.route)
    const addresses = ranked.map((a) => a.address)
    const st = this.server.status
    const lan = st.running && st.host === '0.0.0.0'
    const urls = (path: string): string[] => (lan ? addresses : []).map((a) => `http://${a}:${st.port}${path}`)
    return {
      running: st.running, error: this.last.error, port: st.running ? st.port : n.port, addresses,
      adapters: ranked.map(({ address, adapter, virtual }) => ({ address, adapter, virtual })),
      ...(st.running && st.port !== n.port ? { portNote: `Port ${n.port} is used by another program on this computer (or Windows keeps it for itself), so LeurCast uses port ${st.port} instead. The addresses and QR codes here already have it.` } : {}),
      remoteUrls: n.remoteEnabled ? urls('/') : [],
      outputUrls: n.outputEnabled && key ? urls(`/output?key=${key}`) : [],
      lyricsUrls: n.outputEnabled && key ? urls(`/output?mode=lyrics&plate=1&key=${key}`) : [],
      audienceUrls: n.outputEnabled && key ? urls(`/output?view=audience&key=${key}`) : [],
      stageUrls: n.outputEnabled && key ? urls(`/stage?key=${key}`) : [],
      // Round 137: the program feed, for OBS or vMix on this computer first, then on others on the network.
      feedUrls: n.outputEnabled && key && st.running && this.d.programFeed ? [`http://127.0.0.1:${st.port}/feed/program.ts?key=${key}`, ...urls(`/feed/program.ts?key=${key}`)] : [],
      feedReaders: this.d.feedReaders?.() ?? 0,
      ...this.srtInfo(addresses),
      clients: this.server.clients, sessions: this.auth.activeSessions, stageClients: this.server.stageClients,
      deskUrls: deskOn(n) ? urls('/desk') : [], deskClients: this.deskConnected()
    }
  }

  private deskConnected(): number { this.desk.prune((t) => this.auth.check(t)); return this.desk.connected }

  /** Round 138: the SRT addresses OBS or vMix call: this computer first, then this computer's network addresses. */
  private srtInfo(addresses: string[]): Pick<NetworkInfo, 'srt' | 'srtUrls'> {
    const s = this.d.srt?.()
    if (!s) return {}
    return { srt: s.status, srtUrls: ['127.0.0.1', ...addresses].map((h) => srtCallerUrl(h, s.config)) }
  }

  /** A short announcement from a phone. While the operator rehearses, the audience screen ignores it like any other message. */
  quick(q: QuickRequest, byPerson = false): void {
    // The main PIN follows the "announcements" switch; a person with the Announce permission was allowed by the operator.
    if (!byPerson && this.d.settings.get('network').allowOverlay !== true) throw new Error('Announcements from a phone are turned off.')
    // Round 68: full screen goes through the operator window like Quick show there (off the service flow, Back to the service returns).
    if (q.photo !== undefined) {
      const p = this.d.photo?.(q.photo)
      if (!p) throw new Error('That photo or video is no longer in the media library.')
      this.d.relay({ type: p.kind === 'video' ? 'quickVideo' : 'quickPhoto', assetId: p.id, name: p.name }); return
    }
    if (q.loop !== undefined) {
      const l = this.d.loops?.().find((x) => x.id === q.loop)
      if (!l) throw new Error('That motion loop is no longer in LeurCast, or the plan of the main computer does not include it.')
      this.d.relay({ type: 'quickLoop', motion: l.id, name: l.name }); return
    }
    if (q.full) { this.d.relay({ type: 'quickShow', text: q.text }); return }
    this.d.overlay.dispatch({ type: 'showMessage', message: quickMessage(q, Date.now()) })
  }

  async execute(cmd: RemoteCommand, by?: string): Promise<void> {
    const run = (a: MacroAction): void => {
      const r = this.d.macros.runActions([a])
      if (r.warnings.length > 0) throw new Error(r.warnings[0])
    }
    switch (cmd.type) {
      case 'next': case 'previous': return this.d.relay(cmd.move ? { type: cmd.type, move: true } : { type: cmd.type })
      case 'back': return this.d.relay({ type: 'back' })
      case 'camera': return this.d.setCameraLayout(cmd.target, cmd.layout)
      case 'cameraSource': return this.d.setCameraSource?.(cmd.id)
      case 'cameraPreset': {
        const s = this.d.settings
        const p = (s.get('cameraPresets') ?? []).find((x) => x.id === cmd.id)
        if (!p) throw new Error('That saved camera layout is no longer there.')
        s.set('camera', withCameraScene(s.get('camera'), cmd.target, p.scene))
        return
      }
      case 'ptz': return this.d.ptz?.(cmd.cmd)
      case 'vmix': { if (!this.d.vmix) throw new Error('vMix is not available.'); await this.d.vmix.run(cmd.action, true); return }
      case 'obs': { if (!this.d.obs) throw new Error('OBS is not available.'); await this.d.obs.run({ action: cmd.action, ...(cmd.scene ? { scene: cmd.scene } : {}) }, true); return }
      case 'goto': return this.d.relay({ type: 'goto', slideId: cmd.slideId })
      // Round 144: the stream's own content. A slide is sent by the operator window (it has the slides); the rest runs here.
      case 'streamSend': {
        // Round 174: a slide the stream cannot show alone is refused here, with the reason, so the phone (or Control API) reads it.
        const why = this.outlineSlides.find((x) => x.id === cmd.slideId)?.noStream
        if (why) throw new Error(why)
        return this.d.relay({ type: 'streamSend', slideId: cmd.slideId })
      }
      case 'streamContent': {
        if (!this.d.streamProgram) throw new Error('The stream program is not available.')
        const c = streamContentCommand(cmd.op, this.d.streamProgram.get())
        if (c instanceof Error) throw c
        this.d.streamProgram.dispatch(c, 'from a phone, the Control API or Companion')
        return
      }
      // Round 145: a saved pre-service scene on the stream.
      case 'streamScene': {
        if (!this.d.streamProgram) throw new Error('The stream program is not available.')
        this.d.streamProgram.dispatch({ type: 'scene', id: cmd.id })
        return
      }
      // Round 147: a saved stream layout on the stream, or the layout off (the same change as the stream bar's switch).
      // Round 154: the stream's transition, from the technician desk (a saved one, or an effect and length).
      case 'streamTransition': {
        const s = this.d.settings
        const t = cmd.preset !== undefined ? (s.get('transitionPresets') ?? []).find((p) => p.id === cmd.preset)?.transition : cmd.transition
        if (!t) throw new Error('That saved transition is no longer in LeurCast.')
        s.set('streamTransition', { type: t.type, ms: t.ms })
        return
      }
      case 'streamLayout': {
        const s = this.d.settings
        const v = applySavedLayout(s.get('streamLayout'), s.get('streamLayouts') ?? [], cmd.id)
        if (v instanceof Error) throw v
        s.set('streamLayout', v)
        return
      }
      case 'sermon': return this.d.relay({ type: 'sermon', op: cmd.op })
      case 'item': return this.d.relay({ type: 'item', op: cmd.op })
      case 'video': {
        // Round 71: play, pause, stop or 10 s back on the video the audience screen plays (the same player as the operator's bar).
        if (!this.d.media.dispatch) throw new Error('Video control is not available.')
        for (const c of videoCommands(cmd.op, this.d.media.get(), cmd.value)) this.d.media.dispatch(c)
        // Round 73: the operator sees who changed it (the media bar moves by itself, this says why).
        if (by !== undefined) this.d.relay({ type: 'note', text: videoNote(cmd.op, by, this.d.media.get(), cmd.value) })
        return
      }
      case 'scripture': {
        if (this.d.bible && !this.d.bible.versions().some((v) => v.abbr === cmd.version)) throw new Error('That Bible translation is not in LeurCast.')
        return this.d.relay({ type: 'scripture', version: cmd.version, reference: cmd.reference })
      }
      case 'zoom': {
        const live = this.d.live.get()
        if (!live.current && !live.frozen) throw new Error('Nothing is live to zoom into.')
        const z = stepZoom(live.zoom, cmd.step)
        this.d.live.dispatch({ type: 'zoom', scale: z.scale, x: z.x, y: z.y })
        return
      }
      case 'black': case 'freeze': return run({ type: cmd.type, state: cmd.state })
      case 'clear': return run({ type: 'clear', what: cmd.what })
      case 'macro': { const r = this.d.macros.run(cmd.id); if (r.warnings.length > 0) throw new Error(r.warnings[0]); return }
      case 'timer': return run({ type: 'timer', op: cmd.op, timerId: cmd.id })
      case 'message': return run({ type: 'message', op: cmd.op, messageId: cmd.id })
      case 'quickClear': {
        // Round 74: takes down what Announce on screen put up: the announcements over the screen, and a full-screen text or photo
        // (the operator window goes back to the service, or clears the screen when nothing was live before).
        const now = Date.now()
        const q = quickOnScreen(this.d.live.get().current?.id, this.d.overlay.get(), now)
        if (!q.slide && q.announcements === 0) throw new Error('Nothing from Announce on screen is showing.')
        for (const m of activeMessages(this.d.overlay.get(), now)) if (isPhoneAnnouncement(m.key)) this.d.overlay.dispatch({ type: 'hideMessage', id: m.key })
        if (q.slide) this.d.relay({ type: 'quickClear' })
        if (by !== undefined) this.d.relay({ type: 'note', text: `${by.trim() || 'A phone'} took down what Announce on screen put up.` })
        return
      }
      case 'prop': return run({ type: 'prop', op: cmd.op, propId: cmd.id })
      case 'hideOverlays': return run({ type: 'hideOverlays' })
      case 'audio': this.d.audio.request(cmd.request); return
      case 'stream': if (cmd.op === 'start') await this.d.stream.start(); else this.d.stream.stop(); return
      case 'record': if (cmd.op === 'start') await this.d.record.start(); else this.d.record.stop(); return
      case 'streamMix': {
        // Round 159: the same stream settings the operator's Streaming page changes (the settings hook applies them).
        const cfg = this.d.settings.get('stream')
        this.d.settings.set('stream', { ...cfg, mix: withMix(mixOf(cfg), cmd.source, cmd.db, cmd.muted) })
        return
      }
      case 'streamMic': {
        const lock = deviceLockOf(this.d.stream.get().state, this.d.record.get().state, this.d.record.opensDevice?.() ?? false)
        if (lock) throw new Error(lock)
        const list = cmd.device === '' ? [] : await this.soundDevices(false)
        const ok = deviceChoice(cmd.device, list)
        if (!ok.ok) throw new Error(ok.error)
        const cfg = this.d.settings.get('stream')
        if (cfg.audioDevice !== cmd.device) {
          this.d.settings.set('stream', { ...cfg, audioDevice: cmd.device })
          this.d.log?.('info', `Technician desk: the stream's sound device is now ${cmd.device ? `"${cmd.device}"` : 'none (silence)'}`)
        }
        return
      }
      case 'stageLayout': {
        const s = this.d.settings
        if (cmd.id !== AUTO_LAYOUT && !allLayouts(s.get('stageLayouts')).some((l) => l.id === cmd.id)) throw new Error('That stage layout no longer exists.')
        s.set('stageLayoutId', cmd.id)
        return
      }
    }
  }

  async dispose(): Promise<void> { await this.server.stop() }
}
