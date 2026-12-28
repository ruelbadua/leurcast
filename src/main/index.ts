import './appIdentity' // first: the app's name and where its data lives
import { CameraWall } from './cameraWall'
import { parseSeen, parseStreamShots, type WallOpen } from '@shared/cameraWall'
import { DESK_MUSIC_MAX } from '@shared/desk'
import { app, dialog, session, BrowserWindow, ipcMain, nativeImage, net, powerSaveBlocker, webFrameMain } from 'electron'
import { networkInterfaces } from 'node:os'
import { basename, join } from 'path'
import { spawn } from 'node:child_process'
import { closeDb } from './db'
import { SettingsStore } from './settings'
import { tidyLinks } from './links'
import { LiveEngine } from './liveEngine'
import { MicAlarm, silentFor } from '@shared/micWatch'
import type { MediaState, OverlayState } from '@shared/types'
import { WindowManager } from './windows'
import { registerIpc } from './ipc'
import { startSystemDetect } from './systemDetect'
import { StreamProgramEngine } from './streamProgramEngine'
import { applySavedLayout } from '@shared/streamLayout'
import { parseDuration } from './shrinkMedia'
import { streamProgramLabel, streamOwnOf, streamSlideProblem, streamVideoMedia } from '@shared/streamProgram'
import { getPresentation, presentationRev } from './presentationRepo'
import { liveSlideOf } from '@shared/slideElements'
import { countdownTimer, runtimeOf, timerValue } from '@shared/overlays'
import { UsageLog } from './usageLog'
import { SourceLevelStore } from '@shared/streamLevels'
import { atQuit } from './atQuit'
import { registerServiceTools, trackSession } from './serviceTools'
import { ensureDirs } from './mediaFiles'
import { MediaController } from './mediaController'
import { OverlayController } from './overlayController'
import { handleMediaProtocol, registerMediaScheme } from './mediaProtocol'
import { applyGpuChoice, sample as perfSample } from './perfMonitor'
import { withCameraScene } from '@shared/presets'
import { normalizeUiPrefs } from '@shared/uiPrefs'
import { handleRemotePreview } from './remotePreview'
import { ensurePresets } from './themeRepo'
import { cleanIncomplete } from './bibleRepo'
import { phoneBible } from './phoneBible'
import { ensureBuiltInTemplates } from './presentationRepo'
import { log, logFile } from './log'
import { freezeCountdownLooks } from './playlistRepo'
import { EMBED_URLS, YOUTUBE_PAGE_URLS, frameProblem, relaxFraming, withEmbedReferer, youtubePlayerFor } from './frameHeaders'
import { AudioController } from './audioController'
import { MacroRunner } from './macroRunner'
import { NetworkManager } from './network'
import { ChatService } from './chatService'
import { SecretMap, SecretStore } from './secrets'
import { GAP_NOTE } from '@shared/pictureGap'
import { PtzController } from './ptz'
import { FontLibrary } from './fontLibrary'
import { systemFonts } from './systemFonts'
import { isFontFileName } from '@shared/fonts'
import { ViewerChat } from './viewerChat'
import { VmixLink } from './vmix'
import { ObsLink } from './obs'
import { DmxOutput } from './dmxOutput'
import { scheduleActions } from '@shared/streamSchedule'
import { PexelsService } from './pexels'
import { deskLoops } from './deskLoops'
import { lastBackupFolder, newestBackup, openLibrary, type Answer, type FoundBackup } from './libraryStart'
import { restoreBackup } from './backup'
import { plainMessage } from '@shared/plainError'
import { localDay } from '@shared/ccli'
import { StreamController, type CaptureHandle } from './streamController'
import { CaptureHub } from './captureHub'
import { AppAudioFeed } from './appAudioFeed'
import { ClockedVideoSound } from './videoSound'
import type { RoomVideo } from '@shared/videoClock'
import { RecordController, type StreamTap } from './recordController'
import { SrtOutput, type SrtConfig } from './srtOutput'
import { builtinDir, isBuiltinFileName } from './builtinFiles'
import { countdownFrameFiles, type FrameFiles } from './countdownFrame'
import { accessSync, constants, existsSync, mkdirSync, renameSync, statfsSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { release, type as osType } from 'node:os'
import { canResolve, portIsFree, runProcess } from './runProcess'
import { runSelfCheck } from './selfCheck'
import { formatReport } from '@shared/selfCheck'
import { lanAddresses } from './network'
import { installPermissionHandlers } from './permissions'
import { sceneUsesCamera, withLayout, withSource, cameraChanges, cameraBusyNotice, type CameraLayout, type CameraSettings, type CameraTarget } from '@shared/camera'
import { startOffscreenCapture } from './streamCapture'
import { gainOf, mixOf } from '@shared/streamMix'
import { browserMediaOf, lyricsOf } from '@shared/browserOutput'
import { findFfmpeg, listAudioInputs } from './ffmpegLocator'
import { PosterMaker, makePoster } from './videoPoster'
import { PREVIEW_MIN_SOURCE_WIDTH, PreviewCopies } from './videoPreview'
import { isPlain } from '../shared/plainPicture'
import { LoopVideos } from './loopVideos'
import { LOOP_VIDEO_FILE } from '@shared/loopVideo'
import { InputTester } from './inputTest'
import { drawSvgFrames } from './loopFrames'
import { motionAssetId, SVG_MOTIONS, USER_ID } from '@shared/motionDesigns'
import { readFile } from 'node:fs/promises'
import * as mediaRepo from './mediaRepo'
import { adoptFiles, assetPath } from './mediaFiles'
import { EMPTY_FEED } from '@shared/stage'
import { LipCheck } from './lipCheck'
import { CAM_NOTE, CameraDelay, parseCameraNote } from '@shared/liveSync'
import { isActive, micDelayOf } from '@shared/stream'
import { backupStep, isRecording, recordsProgram } from '@shared/record'
import { AutoBackup } from './autoBackup'
import { StorageCleanup } from './storageCleanup'
import { DEFAULT_AUTO_BACKUP } from '@shared/autoBackup'
import { DEFAULT_CLEANUP } from '@shared/storageCleanup'
import type { StageFeed } from '@shared/types'
import { Updater } from './updater'
import { Splash } from './splash'
import { promises as dnsPromises } from 'dns'
import { checkStreamConnection } from './streamCheck'
import { registerAppInfo } from './appInfo'
import { remoteVideo, DEFAULT_SRT_PORT, DEFAULT_SRT_LATENCY_MS } from '@shared/remote'
import { controlLiveWeb, phoneWebPicture, snapshotWeb, webAside, webMirrors, webMute } from './webControl'
import { liveWebUrl } from '@shared/webControl'
import { sameCameraPlace, WebMirror } from './webMirror'
import { WebPictures } from './webPictures'
import { WebTurner } from './webTurn'
import { computeView } from '@shared/liveReducer'
import { routeAddress } from './lanRoute'
import { LicenseManager, registerLicense } from './license'
import { DEFAULT_UPDATES } from '@shared/updates'
import { profileTarget, smokeTarget } from '@shared/smokeTest'
import { runSmokeTest } from './smokeTest'
import { osCrypto, osStoreName } from './osCrypto'
import { parseCaptureArg } from '@shared/captureLink'
import { runCaptureHelper } from './captureHelper'
import { startCaptureProcess } from './captureProcess'
import { LoopReportStore } from '@shared/loopReport'

// Round 90: started with --leurcast-capture=…, this process only draws the stream for the LeurCast that started it (see
// shared/captureLink.ts): no library, no windows, no single-instance lock.
const captureOptions = parseCaptureArg(process.argv)
if (captureOptions) runCaptureHelper(captureOptions)
else startLeurCast()

function startLeurCast(): void {

registerMediaScheme() // must happen before the app is ready
applyGpuChoice() // the graphics card can be turned off in Settings > Performance (after a restart)
// Round 53: `--smoke-test=<file.json>` checks this computer (key store, database, licence) and quits; see shared/smokeTest.ts.
const smokeFile = smokeTarget(process.argv)
if (smokeFile) app.setPath('userData', join(app.getPath('temp'), 'leurcast-smoke-profile')) // never the real library
const profileDir = smokeFile ? null : profileTarget(process.argv)
if (profileDir) app.setPath('userData', profileDir) // Round 54: a separate library (tests, training); the single-instance lock is per profile
if (!smokeFile && !app.requestSingleInstanceLock()) app.quit()

process.on('uncaughtException', (e) => log('error', 'uncaughtException', e))
process.on('unhandledRejection', (e) => log('error', 'unhandledRejection', e))

// Round 43: Windows stops drawing a window it believes is covered by another one ("native window occlusion"), which froze motion
// loops and videos on an audience screen behind the operator window, or on a projector the system counted as covered. The audience,
// stage and stream windows must keep drawing whatever is in front of them.
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion')
app.commandLine.appendSwitch('disable-renderer-backgrounding')
app.whenReady().then(async () => {
  if (smokeFile) {
    const r = await runSmokeTest(smokeFile).catch((e: Error) => { console.error(e); return null })
    app.exit(r?.ok ? 0 : 1)
    return
  }
  const dirs = await ensureDirs(join(app.getPath('userData'), 'media'))
  // Round 203: a damaged library is asked about, instead of a LeurCast that runs without a window.
  const backups = join(app.getPath('userData'), 'Backups'), backupState = join(app.getPath('userData'), 'auto-backup.json')
  const opened = await openLibrary({
    path: join(app.getPath('userData'), 'library.db'), log,
    backup: () => newestBackup([...new Set([backups, ...lastBackupFolder(backupState)])]),
    ask: askAboutLibrary,
    restore: async (fresh, path) => {
      const res = await restoreBackup(fresh, dirs, path, ['songs', 'presentations', 'themes', 'playlists', 'usage', 'settings', 'bibles', 'media'])
      const store = new SettingsStore(fresh)
      for (const [k, v] of Object.entries(res.settings.values)) { try { store.set(k, v) } catch { /* a setting this version does not know */ } }
    }
  })
  if (!opened) return app.exit(0)
  const db = opened.db
  handleMediaProtocol(db, dirs, () => normalizeUiPrefs(settings.get('ui')).media.folders, (id) => posters.get(id), (id) => previews.pathFor(id), join(dirs.root, 'loop-videos'))
  // Round 161: small preview copies of large videos for the Live monitor, Preview monitor, slide cards and stage display, so they
  // stop decoding the full original again next to the audience screen (src/main/videoPreview.ts). Made only while nothing plays.
  let lipCheck: LipCheck | null = null // Round 178
  let previewsBusy = (): boolean => true // set once the media, stream and recording controllers exist
  const previews = new PreviewCopies({
    dir: join(dirs.root, 'previews'),
    ffmpeg: () => findFfmpeg(settings.get('stream').ffmpegPath ?? ''),
    asset: (id) => { const a = mediaRepo.getAsset(db, id); return a ? { id: a.id, type: a.type, fileName: a.fileName, width: a.width, deleted: a.deleted } : null },
    sourcePath: (a) => assetPath(dirs, a.fileName),
    busy: () => { try { return previewsBusy() } catch { return true } },
    log: (l, m) => log(l, m)
  })
  // Round 208: a picture of one plain colour is no poster (a video that fades in from white), and no picture of a web page (still loading).
  const plainImage = (img: Electron.NativeImage): boolean => !img.isEmpty() && isPlain(img.toBitmap())
  const posterSeen = new Set<number>() // looked at once a run: a video that is one colour throughout keeps its plain poster
  // Round 71: a poster picture for a video that has none, made with ffmpeg when the phone first asks for it.
  const posters = new PosterMaker(async (id) => {
    const a = mediaRepo.getAsset(db, id)
    if (!a || a.type !== 'video') return null
    const name = await makePoster({ ffmpeg: findFfmpeg(settings.get('stream').ffmpegPath ?? ''), input: assetPath(dirs, a.fileName), thumbsDir: dirs.thumbs, id, run: runProcess, plain: async (f) => plainImage(nativeImage.createFromPath(f)) })
    if (name) mediaRepo.setThumbnail(db, id, `thumbs/${name}`)
    return name
  })
  // Fonts added for imported presentations; every window (and the stream and OBS pages) is told when the list changes.
  const fonts = new FontLibrary(join(dirs.root, 'fonts'), (list) => { for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send('fonts:changed', list); network?.pushOutput() }, fetch, async () => new Set((await systemFonts()).map((f) => f.toLowerCase())))
  void fonts.list() // read the saved list once, so screens and the stream page know the fonts from the start
  ensurePresets(db)
  ensureBuiltInTemplates(db)
  cleanIncomplete(db) // a Bible import that never finished is removed, never shown half-done
  const settings = new SettingsStore(db)
  if (settings.oldMicDelay) log('info', `Lip sync: the microphone delay of ${settings.oldMicDelay} ms set by hand in an earlier version starts at 0 again; LeurCast now measures and corrects it`)
  // Round 185: forget what was set for items and slides that no longer exist.
  try { const n = tidyLinks(db, settings); if (n) log('info', `Removed ${n} timeline(s), start time(s) or cue(s) of deleted items and slides`) } catch (e) { log('warn', 'Could not tidy timelines and cues', e) }
  // Round 110: countdown items saved before each kept its own look get the look they show today (once).
  try { const n = freezeCountdownLooks(db, settings.get('countdown')); if (n) log('info', `Gave ${n} countdown item(s) their own look`) }
  catch (e) { log('warn', 'Could not give countdown items their own look', e) }
  // The LeurCast splash screen plays while everything below gets ready (Settings > General can turn it off).
  const splash = settings.get('splashScreen') !== false ? new Splash() : null
  splash?.open()
  // Round 203: a backup made without media files, or an empty library, does not know every file in the media folder: they are listed again.
  if (opened.recovered) {
    try { const n = await adoptFiles(db, dirs); if (n) log('info', `Listed ${n} media file(s) again that the library did not know`) }
    catch (e) { log('warn', 'Could not list the media files again', e) }
  }
  const engine = new LiveEngine()
  const recovery = trackSession(settings) // read before the engine overwrites the saved slide below

  // Recovery data only. Nothing is ever put on the audience screen automatically after a restart.
  engine.subscribe((s) => {
    try { settings.setInternal('session.lastLive', { slide: s.current, savedAt: new Date().toISOString() }) }
    catch (e) { log('warn', 'Could not save session state', e) }
  })

  const windows = new WindowManager(engine, settings)
  // Round 47: what this computer's licence (or trial) unlocks; paid features are checked here when they start.
  let licenseChanged = (): void => {} // set once the web server exists: the Control API follows the licence
  let srtOutput: SrtOutput | null = null // Round 138: the program over SRT (made once the stream controller exists)
  const license = new LicenseManager((s) => { windows.sendOperator('license:state', s); licenseChanged() })
  const licenseTimer = setInterval(() => license.refresh(), 60 * 60 * 1000)
  licenseTimer.unref?.()
  let roomVideo = (_s: MediaState): void => {} // Round 132: set once the stream controller exists
  const media = new MediaController((s) => { windows.broadcast('media:state', s); network?.onMedia(s); roomVideo(s) }, undefined, { screenOpen: () => windows.status().open, durationOf: (id) => mediaRepo.getAsset(db, id)?.durationMs ?? null })
  windows.onAudienceCrash = () => media.markCrash()
  windows.onAudienceClosed = () => media.detach()
  let screensWere = false
  windows.onScreens = () => { if (windows.screensOpen === screensWere) return; screensWere = windows.screensOpen; network?.pushOutput() } // round 180: a camera on a slide
  let feed: StageFeed = EMPTY_FEED
  let network!: NetworkManager // created below; the pieces that need each other are connected through these closures
  // While rehearsing, the audience and stage screens keep the messages, props and timers they had (the stage follows when it is ticked).
  const sendOverlay = (s: OverlayState): void => {
    windows.sendOperator('overlay:state', s)
    const live = engine.get()
    windows.sendOutputs('overlay:state', overlay.forAudience(), live.stageToo ? s : overlay.forAudience())
  }
  const overlay: OverlayController = new OverlayController((s) => { sendOverlay(s); network?.pushOutput() })
  const chat = new ChatService((s) => windows.sendOperator('chat:update', s))
  engine.subscribe(() => network?.pushOutput())
  engine.subscribeWorking(() => network?.pushOutput())
  // Round 142: the stream's own content. While it shows some, the audience screen's video is not heard on the stream either.
  const streamProgram = new StreamProgramEngine({
    // Round 143: a video sent to the stream alone plays on a clock kept here; its length and name come from the media library.
    videoInfo: (id) => { const a = mediaRepo.getAsset(db, id); return a && !a.deleted && a.type === 'video' ? { durMs: a.durationMs ?? 0, title: a.name } : null },
    // A file the library has not measured yet: its length from ffmpeg's description of it (so it ends on time and shows its progress).
    probeLength: async (id) => {
      const a = mediaRepo.getAsset(db, id), ff = findFfmpeg(settings.get('stream').ffmpegPath ?? '')
      if (!a || !ff) return 0
      const r = await runProcess(ff, ['-hide_banner', '-i', assetPath(dirs, a.fileName)], 15_000)
      return Math.round(parseDuration(r.stderr) * 1000)
    },
    // Round 145: pre-service scenes: the saved scenes, their slides and videos as they are now, and the countdown screen's timer.
    scene: (id) => (settings.get('streamScenes') ?? []).find((x) => x.id === id) ?? null,
    resolver: {
      slides: (id) => { const p = getPresentation(db, id); return p ? p.slides.map((x) => liveSlideOf(p, x)) : null },
      video: (id) => { const a = mediaRepo.getAsset(db, id); return a && !a.deleted && a.type === 'video' ? { title: a.name } : null },
      // Round 174: a single picture or motion loop as a step
      picture: (id) => { const a = mediaRepo.getAsset(db, id); return a && !a.deleted && a.type === 'image' ? { title: a.name } : null },
      loop: (m) => { const n = motionAssetId(m); if (n !== null) { const a = mediaRepo.getAsset(db, n); return !!a && !a.deleted } return !USER_ID.test(m) || (settings.get('motionDesigns') ?? []).some((d) => d.id === m) },
      problem: streamSlideProblem
    },
    countdownLeft: () => {
      const cd = settings.get('countdown'), def = countdownTimer(cd), rt = runtimeOf(overlay.forAudience(), def.id)
      if (cd.mode === 'clock' || (cd.mode === 'duration' && rt.status === 'stopped')) return null
      return timerValue(def, rt, Date.now()).ms
    },
    startCountdown: () => {
      const cd = settings.get('countdown'), def = countdownTimer(cd)
      if (cd.mode === 'duration' && runtimeOf(overlay.forAudience(), def.id).status === 'stopped') overlay.dispatch({ type: 'timerStart', id: def.id }, Date.now(), true)
    },
    log: (level, msg) => log(level, msg),
    // Round 148: a scene's stream layout (while it plays, and after it); the stream page follows the setting at once.
    useLayout: (id, why) => {
      const v = applySavedLayout(settings.get('streamLayout'), settings.get('streamLayouts') ?? [], id)
      if (v instanceof Error) throw new Error('that layout is not saved any more')
      settings.set('streamLayout', v)
      log('info', `Stream layout: ${v.enabled ? `"${v.name ?? 'Layout'}"` : 'off'} (${why})`)
    },
    onChange: (s, before) => {
      windows.sendOperator('streamProgram:state', s)
      network?.pushOutput()
      roomVideo(media.get()) // the stream's video sound follows the stream's own video, or the audience screen's again
      if (s.mode !== before.mode) log('info', s.mode === 'own' ? 'The stream, the feed for OBS and vMix and the recording now show their own content (the audience screen goes on as it is)' : 'The stream follows the audience screen again')
      const v = s.video, b = before.video
      // Round 149: when a new video starts, the line below names it (the scene's label still named the video before, which read
      // in the user's log as if the scene had played the first video again).
      const newVideo = !!v && (!b || v.assetId !== b.assetId)
      if (s.mode === before.mode && s.mode === 'own' && s.live.current !== before.live.current && !newVideo) log('info', `The stream shows its own content: ${streamProgramLabel(s).replace(/^Stream (shows its own content|plays its own video): /, '')}`)
      if (v && (!b || v.seekToken !== b.seekToken || v.assetId !== b.assetId)) log('info', `The stream plays its own video: ${v.title} (${v.durMs ? (v.durMs / 1000).toFixed(1) + ' s' : 'length not known'})`)
      else if (v && b && v.playing !== b.playing) log('info', `The stream's own video ${v.playing ? 'plays again' : v.durMs > 0 && v.positionMs >= v.durMs ? 'ended' : 'paused'} at ${(v.positionMs / 1000).toFixed(1)} s`)
    }
  })
  atQuit(() => streamProgram.dispose())

  const audio = new AudioController({
    emit: (s) => { windows.broadcast('audio:state', s); network?.onAudio(s) },
    playlists: () => settings.get('audioPlaylists'),
    asset: (id) => { const a = mediaRepo.getAsset(db, id); return a ? { id: a.id, name: a.name, type: a.type, deleted: a.deleted } : null },
    checkPlay: () => license.require('backgroundMusic')
  })

  const secrets = new SecretStore(join(app.getPath('userData'), 'stream.key'), osCrypto)
  // The keys of the extra stream destinations, encrypted the same way, in their own file.
  const extraKeys = new SecretMap(new SecretStore(join(app.getPath('userData'), 'stream-extra.keys'), osCrypto))
  // Viewer chat: the YouTube API key is kept encrypted like the stream key; Twitch needs none.
  const youtubeKey = new SecretStore(join(app.getPath('userData'), 'youtube.key'), osCrypto)
  // Round 56: the Facebook Page access token for its live comments, encrypted the same way.
  const facebookToken = new SecretStore(join(app.getPath('userData'), 'facebook.key'), osCrypto)
  const twitchApp = new SecretStore(join(app.getPath('userData'), 'twitch-app.key'), osCrypto) // Round 57: for the Twitch viewer count
  let youtubeEnded: (() => void) | null = null
  // net.fetch: Chromium's network stack, so the system proxy and certificates apply (Node's fetch fails behind some antivirus HTTPS scanning).
  const viewerChat = new ViewerChat({ settings: () => settings.get('viewerChat'), youtubeKey: () => youtubeKey.get(), facebookToken: () => facebookToken.get(), facebookBase: fbTestBase(), twitchApp: () => twitchApp.get(), twitchBase: twitchTestBase(), emit: (s) => {
    windows.sendOperator('viewerChat:update', s)
    // YouTube ended the broadcast while LeurCast is still sending: say so where the stream is controlled.
    const yt = s.sources.find((x) => x.platform === 'youtube')
    if (yt && /ended/i.test(yt.message ?? '')) youtubeEnded?.()
  }, log, fetch: ((u: string, o?: RequestInit) => net.fetch(u, o)) as typeof fetch })
  await Promise.all([youtubeKey.ready, facebookToken.ready, twitchApp.ready]) // the saved keys are read before chat first connects
  viewerChat.apply()
  atQuit(() => viewerChat.dispose())
  const pexelsKey = new SecretStore(join(app.getPath('userData'), 'pexels.key'), osCrypto)
  // Round 55: the Planning Center Personal Access Token ("appId:secret"), encrypted the same way.
  const pcoKey = new SecretStore(join(app.getPath('userData'), 'planningcenter.key'), osCrypto)
  await Promise.all([secrets.ready, extraKeys.ready, pexelsKey.ready, pcoKey.ready]) // the saved keys are in memory before anything can use them
  // Round 53: say once where keys are kept; without a protected store (Linux with no keyring) they live in memory only.
  if (secrets.persistent) log('info', `Key store: ${osStoreName()}`)
  else log('warn', `Key store: ${osStoreName()} does not protect saved keys, so stream and API keys are kept until LeurCast closes`)
  const pexels = new PexelsService(pexelsKey, join(app.getPath('temp'), 'shepherd-pexels'))
  // One hidden window draws the output for the stream and the recorder when they want the same size.
  // Round 167: what the stream window does with its moving pictures (video or drawn), for the System page.
  const streamLoops = new LoopReportStore()
  // Round 175: how loud the stream's sources are, and the processes that draw a stream or recording now.
  const sourceLevels = new SourceLevelStore()
  // Round 178: the camera's own delay, as the stream page (or a recording's page) measures it.
  const cameraDelay = new CameraDelay()
  let cameraSaid = -1
  const takeCamera = (t: string): boolean => {
    if (!t.startsWith(CAM_NOTE)) return false
    const n = parseCameraNote(t); if (n) cameraDelay.feed(n)
    const m = cameraDelay.measured
    if (m && Math.abs(m.ms - cameraSaid) > 25) { cameraSaid = m.ms; log('info', `Lip sync: the camera's picture comes ${m.ms} ms after the moment it shows (${Math.round(m.fps)} pictures a second)${autoSync() ? '; the picture is placed that much earlier' : '; automatic correction is off'}`) }
    return true
  }
  const autoSync = (): boolean => settings.get('stream').autoSync !== false
  const cameraNow = (): number => (autoSync() ? cameraDelay.value(performance.now()) : 0)
  // Round 198: the cameras' live pictures on the technician desk (cameraWall.ts).
  const drawing = (): boolean => drawers.size + captureHub.windows + recordHub.windows > 0
  const cameraWall = new CameraWall({
    camera: () => settings.get('camera'),
    streaming: () => drawing() || network.outsidePages > 0,
    streamShots: async () => {
      const said = await Promise.all([...[...drawers].map((h) => h.cameras?.() ?? Promise.resolve('')), ...captureHub.cameras(), ...recordHub.cameras()])
      return said.every(Boolean) ? said.flatMap(parseStreamShots) : null
    },
    open: () => {
      let ready = false, plan: { n: number; cams: WallOpen[] } | null = null
      const win = windows.openCameraWall(() => cameraWall.lost()), wc = win.webContents
      let pace = 0
      const tell = (): void => { if (ready && plan && !win.isDestroyed()) wc.send('cameraWall:plan', plan) }
      const tellPace = (): void => { if (ready && pace && !win.isDestroyed()) wc.send('cameraWall:pace', pace) }
      wc.ipc.on('cameraWall:ready', () => { ready = true; tell(); tellPace() })
      wc.ipc.on('cameraWall:done', (_e, n: unknown) => { if (typeof n === 'number') cameraWall.done(n) })
      wc.ipc.on('cameraWall:picture', (_e, key: unknown, jpeg: unknown) => { if (typeof key === 'string' && jpeg instanceof Uint8Array && jpeg.length < 300_000) cameraWall.picture(key, Buffer.from(jpeg)) })
      wc.ipc.on('cameraWall:failed', (_e, key: unknown, why: unknown) => { if (typeof key === 'string' && typeof why === 'string') cameraWall.failed(key, why.slice(0, 400)) })
      return { plan: (n, cams) => { plan = { n, cams }; tell() }, pace: (ms) => { pace = ms; tellPace() }, close: () => { if (!win.isDestroyed()) win.destroy() } }
    },
    push: () => network.pushOutput(),
    log: (m) => log('info', m)
  })
  atQuit(() => cameraWall.stop())
  const pageNote = (t: string): boolean => { cameraWall.heard(t); return streamLoops.take(t) || sourceLevels.take(t) || t.startsWith(GAP_NOTE) || takeCamera(t) }
  const drawers = new Set<CaptureHandle>()
  const drawer = (h: CaptureHandle): CaptureHandle => { const stop = h.stop; drawers.add(h); h.stop = () => { drawers.delete(h); stop() }; return h }
  const captureHub = new CaptureHub((w, h, fps, onFrame, onAudio) => startOffscreenCapture(network.internalOutputUrl(), w, h, fps, onFrame, onAudio, undefined, (t) => { if (!t.startsWith('LCSYNC ') && !pageNote(t)) log('info', t) }))
  // Round 169: a recording LeurCast draws itself has its own hidden window: its page plays no video sound (the recording makes it).
  const recordHub = new CaptureHub((w, h, fps, onFrame, onAudio) => startOffscreenCapture(network.internalOutputUrl(false), w, h, fps, onFrame, onAudio, undefined, (t) => { if (t.startsWith('LCSYNC ') || pageNote(t)) return; log('info', t); if (cameraBusyNotice(t)) programInstead('camera') }))
  let programInstead = (_why: 'slow' | 'camera'): boolean => false // Round 170: set with the recorder
  let streamAwake: number | null = null
  // Round 52 (Studio): a backup recording that follows the stream. `backupOurs` marks a recording the stream started.
  let streamWasActive = false
  let backupOurs = false
  let backup: ((was: boolean, now: boolean) => void) | null = null
  // Round 171: told once, whoever notices it first (the program's encoder or a recording with its own size).
  const micAlarm = new MicAlarm((e) => windows.sendOperator('stream:micSilent', e))
  const streamController = new StreamController({
    cameraDelay: cameraNow,
    micSilent: (e) => micAlarm.report('stream', e),
    feedSilent: (text) => windows.sendOperator('app:message', { kind: 'notice', text }),
    settings: () => settings.get('stream'),
    // Round 164: the sound device stopped mid-stream (backup or none in use until it is back); the setting keeps the operator's choice
    deviceLost: (device, using, back) => windows.sendOperator('stream:micLost', { device, using, back }),
    listDevices: async () => { const p = findFfmpeg(settings.get('stream').ffmpegPath); return p ? (await listAudioInputs(p)).map((x) => x.id) : [] },
    deviceRejected: (bad, back) => { const st = settings.get('stream'); if (st.audioDevice !== back) settings.set('stream', { ...st, audioDevice: back }); windows.sendOperator('stream:micRejected', { device: bad, back }) },
    key: () => secrets.get(),
    extras: () => (settings.get('stream').extras ?? []).filter((d) => d.enabled && d.url).map((d) => ({ id: d.id, label: d.label, url: d.url, key: extraKeys.get(d.id) })),
    platform: process.platform === 'win32' || process.platform === 'darwin' ? process.platform : 'linux',
    findFfmpeg,
    spawn: (cmd, args) => {
      // Round 92: every part of the stream runs at normal priority, as in OBS. Round 90 ran the video encoder below normal, and on
      // a busy Windows PC it then only ran in short bursts every 2 to 3 seconds (a frozen stream picture).
      return spawn(cmd, args, { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] }) as never
    },
    // Round 93: a short test encode for "Automatic" (exits with 0 only when the graphics-card encoder really works here).
    probeEncoder: (cmd, args) => new Promise<boolean>((done) => {
      try {
        const c = spawn(cmd, args, { windowsHide: true, stdio: 'ignore' })
        const t = setTimeout(() => { try { c.kill() } catch { /* gone */ } done(false) }, 10_000)
        c.on('error', () => { clearTimeout(t); done(false) })
        c.on('exit', (code) => { clearTimeout(t); done(code === 0) })
      } catch { done(false) }
    }),
    startCapture: (w, h, fps, onFrame, onAudio) => ({ stop: captureHub.subscribe(w, h, fps, onFrame, onAudio), refresh: () => captureHub.refresh(), picture: () => captureHub.picture() }),
    // LEURCAST_STREAM_IN_PROCESS=1 (or the older CUEDECK_STREAM_IN_PROCESS=1) draws the stream inside LeurCast as before round 90 (for comparison and support).
    startDirectCapture: (process.env.LEURCAST_STREAM_IN_PROCESS ?? process.env.CUEDECK_STREAM_IN_PROCESS) === '1' ? undefined : (w, h, fps, sound, ev) => drawer(startCaptureProcess(network.internalOutputUrl(false), w, h, fps, sound, ev, (m) => { if (pageNote(m)) return; log('info', m); if (!(cameraBusyNotice(m) && programInstead('camera'))) cameraBusy(m) })),
    appAudio: true,
    emit: (s) => {
      windows.broadcast('stream:status', s)
      // While streaming, the computer must not go to sleep (that would end the stream), even with no audience screen open.
      if (isActive(s) && streamAwake === null) streamAwake = powerSaveBlocker.start('prevent-app-suspension')
      if (!isActive(s) && streamAwake !== null) { if (powerSaveBlocker.isStarted(streamAwake)) powerSaveBlocker.stop(streamAwake); streamAwake = null }
      if (!isActive(s)) void network.setStreaming(false) // the output page is no longer needed
      const now = isActive(s)
      if (now !== streamWasActive) { const was = streamWasActive; streamWasActive = now; backup?.(was, now) }
    },
    log: (level, message) => log(level, message),
    // Round 132: the stream's video sound is decoded by LeurCast from the video file (shared/videoClock.ts, main/videoSound.ts).
    videoFile: (id) => {
      const a = mediaRepo.getAsset(db, id)
      return a && !a.deleted && a.type === 'video' ? assetPath(dirs, a.fileName) : null
    },
    videoGain: () => gainOf(mixOf(settings.get('stream')).video),
    videoPeak: (p) => sourceLevels.video(p),
    // The IPv4 address when the name has one (classic RTMP connects to it: half-working IPv6 resets connections on many home
    // networks); otherwise whatever the system finds. Fails when the name cannot be looked up at all.
    lookup: (host) => dnsPromises.lookup(host, { family: 4 }).then((r) => r.address, () => dnsPromises.lookup(host).then(() => undefined))
  })
  // Round 97: the stream (and a recording) draw their own copy of a live web page; it follows the same controls as the audience's.
  webMirrors.add((c) => { streamController.webControl(c); captureHub.web(c); recordHub.web(c) })
  ipcMain.handle('stream:testConnection', (e) => { if (!windows.isOperator(e.sender)) throw new Error('Not permitted'); const st = settings.get('stream'); return checkStreamConnection(st.url, st.preset) })
  youtubeEnded = () => { if (streamController.get().state === 'live' && settings.get('stream').preset === 'youtube') streamController.notice('YouTube says the broadcast has ended, although LeurCast is still sending. In YouTube Studio turn Auto-stop off, then go live again there.') }
  const startStream = async (): Promise<void> => {
    license.require('stream')
    await network.setStreaming(true) // the stream renderer loads the output page from the built-in server
    try { streamController.start() } catch (e) { await network.setStreaming(false); throw e }
  }
  const stopStream = (): void => { scheduledRun = null; streamController.stop() }

  // Scheduled streams: checked every 10 seconds. A stream the schedule started is stopped by it too (if it has a length);
  // a stream someone started by hand is never stopped by the schedule.
  let scheduledRun: { id: string; at: number } | null = null
  let lastScheduleCheck = Date.now()
  const scheduleTimer = setInterval(() => {
    const now = Date.now()
    const list = settings.get('streamSchedule')
    const state = streamController.get().state
    if (scheduledRun && (state === 'idle' || state === 'error')) scheduledRun = null
    const act = scheduleActions(list, lastScheduleCheck, now, scheduledRun)
    lastScheduleCheck = now
    if (act.stop && scheduledRun) {
      log('info', 'Scheduled stream finished; stopping')
      scheduledRun = null
      streamController.stop()
      windows.sendOperator('app:message', { kind: 'info', text: 'The scheduled stream has ended and was stopped.' })
    } else if (act.start && state === 'idle') {
      const run = { id: act.start.schedule.id, at: act.start.at }
      log('info', `Starting scheduled stream “${act.start.schedule.name}”`)
      startStream().then(() => { scheduledRun = run; windows.sendOperator('app:message', { kind: 'info', text: `The scheduled stream “${act.start!.schedule.name}” has started.` }) })
        .catch((e: Error) => windows.sendOperator('app:message', { kind: 'notice', text: `The scheduled stream could not start: ${e.message}` }))
    }
  }, 10_000)
  scheduleTimer.unref?.()
  atQuit(() => clearInterval(scheduleTimer))

  const recordFolder = (): string => settings.get('recording').folder || join(app.getPath('videos'), 'LeurCast Recordings')
  // Round 101: the recording carries LeurCast's own sound too (videos, songs with audio), as the stream does.
  // Round 133: the stream's clock runs only once the audience screen really plays (not while it is still loading the video): it
  // ran from the moment Play was pressed and then jumped back twice to meet the room (user's recording, 0:17-0:19).
  roomVideo = (st) => {
    const toBoth = (m: RoomVideo | null, dur: number): void => { streamController.roomVideo(m, dur); recordSound.room(m, dur) }
    // Round 143: while the stream shows its own content, its video sound follows the stream's own video (or there is none), never
    // the audience screen's; otherwise the audience screen's video, as before.
    const sp = streamProgram.get()
    if (sp.mode === 'own') { toBoth(streamVideoMedia(sp.video, Date.now()), (sp.video?.durMs ?? 0) / 1000); return }
    const m = browserMediaOf(st); toBoth(m && { ...m, playing: m.playing && st.status === 'playing' }, (st.durationMs || 0) / 1000)
  }
  // Round 169: an own-size recording makes the video's sound from its file by one clock with the picture, as the stream does.
  const recordSound = new ClockedVideoSound({
    ffmpeg: () => findFfmpeg(settings.get('stream').ffmpegPath),
    videoFile: (id) => { const a = mediaRepo.getAsset(db, id); return a && !a.deleted && a.type === 'video' ? assetPath(dirs, a.fileName) : null },
    gain: () => gainOf(mixOf(settings.get('stream')).video),
    peak: (p) => { if (!streamController.programRunning) sourceLevels.video(p) },
    tell: (c) => { recorder.videoClock(c); recordHub.videoClock(c) },
    log: (m) => log('warn', m)
  })
  const recordAudio = new AppAudioFeed((pcm, wall, first) => recordSound.add(pcm, wall, first))
  const recorder = new RecordController({
    settings: () => settings.get('recording'),
    audioDevice: () => settings.get('stream').audioDevice,
    micDelayMs: () => micDelayOf(settings.get('stream')),
    cameraDelay: cameraNow,
    ffmpegPath: () => settings.get('stream').ffmpegPath,
    platform: process.platform === 'win32' || process.platform === 'darwin' ? process.platform : 'linux',
    findFfmpeg,
    folder: recordFolder,
    ensureFolder: (f) => { mkdirSync(f, { recursive: true }); accessSync(f, constants.W_OK) },
    freeBytes: (f) => { try { const s = statfsSync(f); return Number(s.bavail) * Number(s.bsize) } catch { return null } },
    exists: (p) => existsSync(p),
    joinPath: (f, n) => join(f, n),
    spawn: (cmd, args) => spawn(cmd, args, { windowsHide: true, stdio: ['pipe', 'ignore', 'pipe'] }) as never,
    startCapture: (w, h, fps, onFrame, onAudio) => ({ stop: recordHub.subscribe(w, h, fps, onFrame, onAudio) }),
    pictureOffset: (ms) => recordSound.pictureOffset(ms),
    // Round 168: drawn by its own process, as the stream is (LEURCAST_STREAM_IN_PROCESS=1: inside LeurCast, for comparison).
    startDirectCapture: (process.env.LEURCAST_STREAM_IN_PROCESS ?? process.env.CUEDECK_STREAM_IN_PROCESS) === '1' ? undefined : (w, h, fps, sound, ev) => drawer(startCaptureProcess(network.internalOutputUrl(false), w, h, fps, sound, ev, (m) => { if (m.startsWith('LCSYNC ') || pageNote(m)) return; log('info', m); if (cameraBusyNotice(m) && !programInstead('camera')) recorder.shareCamera() }, true)),
    sharesCamera: () => { const c = settings.get('camera'); return sceneUsesCamera(c.stream) && sceneUsesCamera(c.screen) },
    programInstead: (why) => programInstead(why),
    spareTap: () => { if (!streamController.programRunning) return null; const p = programTap(); return typeof p === 'string' ? null : p },
    ownEnded: () => { recordSound.stop(); recordAudio.close(); if (!isRecording(recorder.get())) void network.needOutput('record', false) },
    notice: (text) => windows.sendOperator('app:message', { kind: 'notice', text }),
    appAudio: { origin: (since) => recordAudio.origin(since), port: () => recordAudio.port, push: (a) => recordAudio.push(a), lineUp: (o) => recordAudio.lineUp(o) },
    // Round 165: a recording with its own size switches microphone in a new part; the parts are joined when it stops.
    backupAudioDevice: () => settings.get('stream').backupAudioDevice ?? '',
    // Round 166: a microphone that stopped during such a recording is used again when it is plugged back in, as the stream does.
    listDevices: async () => { const p = findFfmpeg(settings.get('stream').ffmpegPath); return p ? (await listAudioInputs(p)).map((x) => x.id) : [] },
    deviceLost: (device, using, back) => windows.sendOperator('stream:micLost', { device, using, back }),
    micSilent: (e) => micAlarm.report('recording', e),
    files: { write: (p, t) => writeFileSync(p, t, 'utf8'), remove: (p) => { if (existsSync(p)) unlinkSync(p) }, rename: (a, b) => renameSync(a, b), size: (p) => { try { return statSync(p).size } catch { return null } } },
    emit: (s) => {
      windows.broadcast('record:status', s)
      if (!isRecording(s)) {
        backupOurs = false; recordSound.stop(); recordAudio.close(); void network.needOutput('record', false)
        // Round 138: the program an offline recording read was started again (new streaming settings, or after a failure):
        // recording carries on in a new file instead of stopping for good.
        if (s.state === 'idle' && recorder.sourceEnded && resumeProgram) {
          resumeProgram = false
          setTimeout(() => {
            if (isRecording(recorder.get())) return
            log('info', 'Recording again in a new file, from the restarted program')
            startRecord().catch((e: Error) => windows.sendOperator('app:message', { kind: 'notice', text: `Recording stopped and could not start again: ${e.message}` }))
          }, 3000)
        } else keepProgram = false
      }
    },
    log: (level, message) => log(level, message)
  })
  previewsBusy = () => {
    const m = media.get(), st = streamController.get().state, rec = recorder.get().state
    return !!lipCheck?.running || (!!m.asset && m.status !== 'ended' && m.status !== 'idle') || (st !== 'idle' && st !== 'error') || streamController.programRunning || rec === 'recording' || rec === 'starting'
  }
  if (!smokeFile) { const t = setTimeout(() => { void previews.sweep() }, 60_000); t.unref?.() }
  atQuit(() => previews.stop())
  // Round 163: the built-in SVG motion loops drawn once into seamless videos (shared/loopVideo.ts). Stricter than the preview
  // copies: made only while nothing is live on the screens (cleared or black), no video plays and no stream or recording runs,
  // one at a time, stopped at once when that changes, so drawing them never competes with a service.
  const loopVideos = new LoopVideos({
    dir: join(dirs.root, 'loop-videos'),
    ffmpeg: () => findFfmpeg(settings.get('stream').ffmpegPath ?? ''),
    busy: () => { try { const lv = engine.get(); return previewsBusy() || (!!lv.current && !lv.black) } catch { return true } },
    // LEURCAST_LOOP_VIDEOS_ONLY (a comma list of ids) limits the built-in loops made, for testing; normally all are made.
    loops: async () => (await Promise.all(SVG_MOTIONS.filter((m) => !process.env.LEURCAST_LOOP_VIDEOS_ONLY || process.env.LEURCAST_LOOP_VIDEOS_ONLY.split(',').includes(m.id))
      .map(async (m) => ({ id: m.id, svg: await readFile(join(builtinDir('motion'), `${m.id}.svg`), 'utf8').catch(() => '') })))).filter((l) => l.svg),
    designs: () => settings.get('motionDesigns') ?? [],
    draw: drawSvgFrames,
    log: (l, m) => log(l, m)
  })
  if (!smokeFile) void loopVideos.scan() // Round 166: the videos already made are played from the start; new ones are still made later
  if (!smokeFile) { const t = setTimeout(() => { void loopVideos.start() }, Number(process.env.LEURCAST_LOOP_VIDEOS_AFTER_MS) || 90_000); t.unref?.() }
  atQuit(() => loopVideos.stop())
  // Round 164: "hear before you switch" (a short ffmpeg listen, levels to the operator window)
  const inputTest = new InputTester({
    ffmpeg: () => findFfmpeg(settings.get('stream').ffmpegPath ?? ''),
    platform: process.platform === 'win32' ? 'win32' : process.platform === 'darwin' ? 'darwin' : 'linux',
    send: (n) => windows.sendOperator('stream:inputLevel', n)
  })
  atQuit(() => inputTest.stop())
  let resumeProgram = false
  let keepProgram = false // Round 170: this recording went over to the program; it stays with it should the program start again
  /** The program's encoded output for a recording (starting the program if needed), or why it cannot be read. */
  const programTap = (): { tap: StreamTap; leave: () => void } | string => {
    // The recording joins the program first (which starts it if needed); the recorder then takes the joined reader over. Nothing
    // is lost in between: the program's data arrives later, from ffmpeg, never during this call.
    let write: ((c: Uint8Array) => void) | null = null
    let end: (() => void) | null = null
    const joined = streamController.feedTap({ write: (c) => write?.(c) }, () => end?.(), 'the recording', false)
    return typeof joined === 'string' ? joined : { tap: (w, e) => { write = w; end = e; return joined }, leave: joined }
  }
  const programSize = (): string => { const s = settings.get('stream'); return `${s.width}×${s.height}` }
  /**
   * Round 170: a recording with its own size next to a running stream or feed for OBS. Windows lets one process use the camera at a
   * time, so either the recording or the feed had none, and on a church PC the second drawing left the recording with 10 pictures
   * a second and disturbed the feed. The recording then goes on with the program's own picture and sound, in a new file.
   */
  programInstead = (why) => {
    if (!recorder.opensDevice() || !streamController.programRunning) return false
    const p = programTap()
    if (typeof p === 'string') return false
    const how = recorder.follow(p.tap)
    if (how !== true) p.leave() // refused, or the program was being saved already
    if (!how) return false
    resumeProgram = keepProgram = true
    const because = why === 'camera' ? 'the stream or the feed for OBS uses the camera, and Windows lets only one of them have it' : 'this computer cannot draw a second picture fast enough next to the stream or the feed for OBS'
    log('warn', `The recording saves the program from now on (${programSize()}), because ${because}`)
    windows.sendOperator('app:message', { kind: 'notice', text: how === 'spare' ? `This recording is saved with the same picture and sound as the stream (${programSize()}), from its beginning, because ${because}.` : `The recording goes on in a new file with the same picture and sound as the stream (${programSize()}), because ${because}.` })
    return true
  }
  const startRecord = async (): Promise<void> => {
    // Round 170: with the camera in the stream's picture and the program running, an own-size recording could not show the camera.
    const withCamera = !recordsProgram(settings.get('recording')) && streamController.programRunning && sceneUsesCamera(settings.get('camera').stream)
    // Round 138: the offline recording saves the encoded program (what OBS, vMix and the stream get), starting it when nothing else
    // uses it. Only if it cannot be started is the recording drawn and encoded on its own (as with the "own size and quality" choice).
    if ((recordsProgram(settings.get('recording')) || keepProgram || withCamera) && !isRecording(recorder.get())) {
      const p = programTap()
      if (typeof p !== 'string') {
        try { recorder.start({ fromStream: p.tap, kind: 'program' }) } catch (e) { p.leave(); throw e }
        if (isRecording(recorder.get())) resumeProgram = true
        else p.leave()
        if (withCamera && resumeProgram) {
          keepProgram = true
          log('info', `The recording saves the program (${programSize()}) instead of its own size, because the stream or the feed for OBS uses the camera and Windows lets only one of them have it`)
          windows.sendOperator('app:message', { kind: 'notice', text: `Recording the same picture and sound as the stream (${programSize()}): the stream or the feed for OBS is using the camera, so a recording with its own size could not show it.` })
        }
        return
      }
      log('warn', `The recording could not read the program (${p}); it is drawn and encoded on its own instead`)
    }
    await network.needOutput('record', true)
    recordAudio.micLog = (at) => recorder.micLead(at)
    if (!isRecording(recorder.get())) await recordAudio.open((m) => log('warn', m), (m) => log('info', m))
    if (!isRecording(recorder.get())) recordSound.start()
    try { recorder.start() } catch (e) { await network.needOutput('record', false); throw e }
  }
  /**
   * Round 122: the backup recording saves the stream's own encoded output. Before, it drew the output page a second time in this
   * process and encoded it again with a second encoder: during every stream the computer did the work twice, and this process
   * (which also feeds the stream its sound) carried 110 MB of pictures a second.
   */
  const startBackupRecord = async (): Promise<void> => {
    if (isRecording(recorder.get())) return
    recorder.start({ fromStream: (write) => streamController.tap(write) })
  }
  const stopRecord = (): void => { backupOurs = false; resumeProgram = keepProgram = false; recorder.stop() }
  backup = (was, now) => {
    const step = backupStep(was, now, { enabled: settings.get('recording').withStream === true, licensed: license.can('streamBackup'), recording: isRecording(recorder.get()), ours: backupOurs })
    if (step === 'start') {
      log('info', 'Stream started: starting the backup recording')
      startBackupRecord().then(() => { backupOurs = isRecording(recorder.get()) }).catch((e: Error) => windows.sendOperator('app:message', { kind: 'notice', text: `The backup recording could not start: ${e.message}` }))
    } else if (step === 'stop') {
      log('info', 'Stream ended: stopping the backup recording')
      backupOurs = false
      recorder.stop()
    }
  }

  // Round 140: tell the operator (once in 10 minutes) when the stream page found the camera held by another program, such as OBS.
  let cameraBusyAt = -Infinity
  function cameraBusy(line: string): void {
    const text = cameraBusyNotice(line)
    if (!text || Date.now() - cameraBusyAt < 600_000) return
    cameraBusyAt = Date.now()
    windows.sendOperator('app:message', { kind: 'notice', text })
  }
  const setCameraLayout = (target: CameraTarget, layout: CameraLayout): void => { settings.set('camera', withLayout(settings.get('camera'), target, layout)) }
  const setCameraSource = (id: string): void => { settings.set('camera', withSource(settings.get('camera'), id)) }
  // PTZ: network cameras get VISCA from here; a USB camera is moved by the operator window, which holds the camera.
  const ptz = new PtzController({ settings: () => settings.get('camera').ptz, toOperator: (cmd, speed) => windows.sendOperator('ptz:usb', { cmd, speed }), log })
  atQuit(() => ptz.dispose())
  const platform = process.platform === 'win32' || process.platform === 'darwin' ? process.platform : 'linux'
  let checking: Promise<{ items: Awaited<ReturnType<typeof runSelfCheck>>; report: string }> | null = null
  const runCheck = (): Promise<{ items: Awaited<ReturnType<typeof runSelfCheck>>; report: string }> => {
    if (checking) return checking // a second click joins the check already running
    checking = (async () => {
      try {
        const items = await runSelfCheck({
          platform, stream: settings.get('stream'), recording: settings.get('recording'), network: settings.get('network'),
          hasKey: secrets.has(), keyCanBeStored: secrets.persistent, findFfmpeg, run: runProcess,
          recordFolder, ensureFolder: (f) => { mkdirSync(f, { recursive: true }); accessSync(f, constants.W_OK) },
          freeBytes: (f) => { try { const s = statfsSync(f); return Number(s.bavail) * Number(s.bsize) } catch { return null } },
          portIsFree, serverRunningOn: () => (network.serverRunning ? network.info().port : null),
          lanAddresses: () => lanAddresses(networkInterfaces() as never), resolveHost: canResolve
        })
        return { items, report: formatReport(items, { app: app.getVersion(), os: `${osType()} ${release()}`, when: `${localDay(new Date())} ${new Date().toTimeString().slice(0, 5)}` }) }
      } finally { checking = null }
    })()
    return checking
  }

  // Round 56: stage lighting (Art-Net / sACN), driven by macros.
  const dmx = new DmxOutput({ settings: () => settings.get('dmx'), log: (level, message) => log(level, message) })
  dmx.apply()
  atQuit(() => dmx.dispose())
  // Round 58: vMix over its Web API. The Web Controller password is kept encrypted like the other keys.
  const vmixPassword = new SecretStore(join(app.getPath('userData'), 'vmix.key'), osCrypto)
  await vmixPassword.ready
  const vmix = new VmixLink({
    settings: () => settings.get('vmix'), password: () => vmixPassword.get(),
    pageUrl: () => {
      if (!network?.serverRunning) return null
      const s = settings.get('vmix'); const key = settings.get('outputKey'); const info = network.info()
      if (!settings.get('network').outputEnabled || !key) return null
      const local = s.host === '127.0.0.1' || s.host === 'localhost'
      return local ? `http://127.0.0.1:${info.port}/output?key=${key}` : info.outputUrls[0] ?? null
    },
    allowStream: () => settings.get('network').allowStream === true,
    emit: (st) => windows.sendOperator('vmix:state', st), // phones get it with their next state (checked four times a second)
    log: (level, message) => log(level, message)
  })
  vmix.apply()
  atQuit(() => vmix.dispose())
  // Round 59: OBS over obs-websocket 5 (built into OBS 28+). The server password is kept encrypted like vMix's.
  const obsPassword = new SecretStore(join(app.getPath('userData'), 'obs.key'), osCrypto)
  await obsPassword.ready
  const obs = new ObsLink({
    settings: () => settings.get('obs'), password: () => obsPassword.get(),
    pageUrl: () => {
      if (!network?.serverRunning) return null
      const s = settings.get('obs'); const key = settings.get('outputKey'); const info = network.info()
      if (!settings.get('network').outputEnabled || !key) return null
      const local = s.host === '127.0.0.1' || s.host === 'localhost'
      return local ? `http://127.0.0.1:${info.port}/output?key=${key}` : info.outputUrls[0] ?? null
    },
    size: () => ({ width: settings.get('outputWidth'), height: settings.get('outputHeight') }),
    allowStream: () => settings.get('network').allowStream === true,
    emit: (st) => windows.sendOperator('obs:state', st),
    log: (level, message) => log(level, message)
  })
  obs.apply()
  atQuit(() => obs.dispose())
  const macros = new MacroRunner({
    settings, setSetting: (k, v) => { settings.set(k, v) }, live: engine, overlay,
    audio: (op, playlistId) => { audio.request(op === 'playPlaylist' ? { type: 'playPlaylist', playlistId: playlistId ?? '' } : { type: op }) },
    stream: (op) => (op === 'start' ? startStream() : stopStream()),
    record: (op) => (op === 'start' ? startRecord() : stopRecord()),
    setCameraLayout, setCameraSource, ptz: (cmd) => { license.require('ptz'); return ptz.run(cmd) },
    setCameraScene: (target, scene) => { settings.set('camera', withCameraScene(settings.get('camera'), target, scene)) },
    setStreamTransition: (t) => { settings.set('streamTransition', t) },
    vmix: (action) => vmix.run(action),
    obs: (c) => obs.run(c),
    dmx: (sceneId, fadeMs) => { try { dmx.run(sceneId, fadeMs) } catch (e) { log('warn', `A macro could not change the lights: ${(e as Error).message}`) } },
    onError: (message, e) => log('warn', message, e)
  })

  // Camera yes (video only), microphone never, and only for LeurCast's own windows and the local stream renderer.
  installPermissionHandlers(session.defaultSession as never, () => {
    const dev = process.env['ELECTRON_RENDERER_URL']
    return { devOrigin: dev ? new URL(dev).origin : null, serverPort: network.serverRunning ? network.info().port : null }
  })

  // Web pages shown on a slide live in a frame; sites that forbid framing would show a blank white box (see frameHeaders.ts).
  session.defaultSession.webRequest.onHeadersReceived({ urls: ['https://*/*'], types: ['subFrame'] }, (details, callback) => {
    callback({ responseHeaders: relaxFraming((details.responseHeaders ?? {}) as Record<string, string[]>) })
  })

  // Round 101: video players in a frame are told which site they are in (frameHeaders.ts), so YouTube plays instead of error 153.
  session.defaultSession.webRequest.onBeforeSendHeaders({ urls: EMBED_URLS, types: ['subFrame'] }, (details, callback) => {
    callback({ requestHeaders: withEmbedReferer(details.requestHeaders as Record<string, string>) })
  })

  // Round 103: a YouTube video page opened inside a frame crashes it (a grey box); the frame gets the video's player instead.
  session.defaultSession.webRequest.onBeforeRequest({ urls: YOUTUBE_PAGE_URLS, types: ['subFrame'] }, (details, callback) => {
    const player = youtubePlayerFor(details.url)
    if (player) log('info', 'A YouTube video page in a web slide opens in the YouTube player instead')
    callback(player ? { redirectURL: player } : {})
  })

  // Round 102: a web page on a slide that does not load says why (log, and a line under the operator's preview), and a page whose
  // renderer stops is logged too, instead of an empty grey box with no explanation.
  const reportedFrames = new Map<string, number>()
  app.on('web-contents-created', (_e, wc) => {
    // Round 103: YouTube moves between its pages without loading a new one (clicking a video on its home page), which the
    // request hook above never sees; the frame is sent to the video's player the moment it lands on the video page.
    wc.on('did-navigate-in-page', (_ev, url, isMainFrame, processId, routingId) => {
      if (isMainFrame) return
      const player = youtubePlayerFor(url)
      if (!player) return
      try { void webFrameMain.fromId(processId, routingId)?.executeJavaScript(`location.replace(${JSON.stringify(player)})`).catch(() => undefined) } catch { /* the frame is gone */ }
    })
    wc.on('did-fail-load', (_ev, code, desc, url, isMainFrame) => {
      const msg = frameProblem(code, desc, url, isMainFrame)
      if (!msg) return
      const last = reportedFrames.get(url) ?? 0
      if (Date.now() - last < 10_000) return // the operator's and the audience's copies fail together: say it once
      reportedFrames.set(url, Date.now())
      log('warn', `Web page on a slide: ${msg}`)
      const op = windows.getOperator()
      if (op && !op.isDestroyed()) op.webContents.send('web:problem', { url, message: msg })
    })
  })
  app.on('render-process-gone', (_e, wc, d) => { if (d.reason !== 'clean-exit') log('warn', `A page renderer stopped (${d.reason}, exit code ${d.exitCode}) in ${wc.getURL().slice(0, 80)}`) })
  app.on('child-process-gone', (_e, d) => { if (d.reason !== 'clean-exit') log('warn', `A LeurCast helper process stopped: ${d.type} ${d.reason} (exit code ${d.exitCode})`) })

  // Round 146: worked out once (the build does not change while the app runs); null in a development run without a build.
  let frames: FrameFiles | null | undefined
  const frameFiles = (): FrameFiles | null => {
    if (frames === undefined) { try { frames = (!app.isPackaged && process.env['ELECTRON_RENDERER_URL'] ? countdownFrameFiles(join(app.getAppPath(), 'node_modules', '.cache', 'leurcast-frame')) : null) ?? countdownFrameFiles(join(__dirname, '../renderer')) } catch (e) { frames = null; log('warn', `Countdown frame files: ${String(e).slice(0, 200)}`) } if (!frames) log('info', 'Countdown designs on the stream: the built frame page is missing; the stream shows the plain look. In a development run, start with “npm run dev” (it builds that page) or run “npm run build” once.') }
    return frames
  }
  // Round 154: the main computer's load for the technician desk, measured at most every 2 seconds (only while a desk asks).
  let deskSample: { at: number; v: { cpu: number; appCpu: number; memUsedPct: number; at: number } } | null = null
  const deskLoad = (): { cpu: number; appCpu: number; memUsedPct: number; at: number } | null => {
    if (!deskSample || Date.now() - deskSample.at > 2000) {
      try { const p = perfSample(); deskSample = { at: Date.now(), v: { cpu: p.systemCpu, appCpu: p.appCpu, memUsedPct: Math.round((100 * p.memUsedMB) / Math.max(1, p.memTotalMB)), at: p.at } } } catch { return null }
    }
    return deskSample.v
  }
  // Round 98: a live picture of the web page on the audience screen, for the stream (see webMirror.ts).
  const webMirror = new WebMirror(() => windows.outputWindows(), 12, 1280, () => sameCameraPlace(settings.get('camera')))
  // Round 195: the same picture for the stage window, stage tablets and extra outputs, which follow whatever page the audience is on.
  // Round 196: Next / Previous on a live web slide show, and whether it has a further page (see @shared/webTurn).
  const webTurner = new WebTurner(() => windows.outputWindows(), (dir) => controlLiveWeb(windows.outputWindows(), { type: 'key', key: dir === 1 ? 'ArrowRight' : 'ArrowLeft' }, liveWebUrl(computeView(engine.output()))))
  let turnFor = '', turnSlide = ''
  engine.subscribe((s) => {
    const k = `${s.current?.id ?? ''}|${s.black}`
    if (k === turnFor) return
    turnFor = k
    if (turnSlide && turnSlide !== s.current?.id) webTurner.leave(turnSlide)
    turnSlide = s.current?.id ?? ''
    webTurner.reset()
  })
  // Round 222: an audience screen put the last web presentation aside, or has it back (see keptWeb.tsx).
  ipcMain.on('web:aside', (e, name: unknown, on: unknown) => {
    const w = windows.outputWindows().find((x) => x.webContents === e.sender)
    if (!w || typeof name !== 'string' || !/^leurcast-web-[a-z0-9-]{1,40}$/.test(name)) return
    void webAside(w.webContents, name, on === true)
    if (on !== true && w === windows.outputWindows()[0] && engine.output().back && turnSlide) webTurner.resume(turnSlide)
  })
  webMirrors.add((c) => { if (c.type === 'reload') webTurner.reset() })
  ipcMain.handle('web:turn', async (e, dir: unknown) => {
    if (!windows.isOperator(e.sender)) throw new Error('Not permitted')
    const r = await webTurner.turn(dir === -1 ? -1 : 1)
    // With no audience screen the stream or a recording may be showing its own copy, which took the key: it cannot be seen from here.
    return r.result !== 'turned' && !windows.outputWindows().length && (streamController.get().state === 'live' || recorder.get().state === 'recording') ? { result: 'turned' } : r
  })
  const webPictures = new WebPictures(webMirror, () => windows.outputWindows().length > 0)
  const webFollows = new Map<number, () => void>()
  ipcMain.on('web:follow', (e, on: unknown) => {
    const wc = e.sender
    if (!windows.isStage(wc) && !windows.extraOf(wc)) return
    webFollows.get(wc.id)?.()
    webFollows.delete(wc.id)
    if (on !== true) return
    const stop = webPictures.follow((p) => { if (!wc.isDestroyed()) wc.send('web:picture', typeof p === 'object' ? { jpeg: p.jpeg } : p) })
    const done = (): void => { stop(); wc.removeListener('destroyed', done); wc.removeListener('did-navigate', done); if (webFollows.get(wc.id) === done) webFollows.delete(wc.id) }
    wc.once('destroyed', done)
    wc.once('did-navigate', done)
    webFollows.set(wc.id, done)
  })
  network = new NetworkManager({
    streamOwn: () => streamOwnOf(streamProgram.get(), lyricsOf),
    streamProgram,
    settings, live: engine, overlay, chat, audio, macros, feed: () => feed, setCameraLayout, setCameraSource, ptz: (cmd) => { license.require('ptz'); return ptz.run(cmd) }, vmix: { state: () => vmix.state(), run: (a, remote) => vmix.run(a, remote) }, obs: { state: () => obs.state(), run: (c, remote) => obs.run(c, remote) }, usersAllowed: () => license.can('remoteUsers'), controlAllowed: () => license.can('controlApi'),
    stream: { get: () => streamController.get(), start: startStream, stop: stopStream },
    record: { get: () => recorder.get(), start: startRecord, stop: stopRecord, opensDevice: () => recorder.opensDevice() },
    media,
    fonts: () => fonts.cached(),
    // Round 160: also 'thumbs/<loop>.jpg', the small still of a built-in moving picture (previews on phones use it, not the SVG).
    builtinMotionPath: (f) => { const t = /^thumbs\/(.+\.jpg)$/.exec(f); const name = t ? t[1] : f; const p = t ? join(builtinDir('motion'), 'thumbs', name) : join(builtinDir('motion'), f); return isBuiltinFileName(name) && existsSync(p) ? p : null },
    // Round 165: the made motion loop videos, for the stream page and the OBS / vMix pages.
    loopVideos: () => loopVideos.list(),
    loopVideoPath: (f) => { if (!LOOP_VIDEO_FILE.test(f)) return null; const p = join(dirs.root, 'loop-videos', f); return existsSync(p) ? p : null },
    // Round 146: the countdown frame and the built-in countdown designs it draws.
    countdownFrame: () => frameFiles() !== null,
    screensOpen: () => windows.screensOpen,
    frameFile: (n) => frameFiles()?.get(n) ?? null,
    countdownPath: (f) => {
      const thumb = f.startsWith('thumbs/'), name = thumb ? f.slice(7) : f
      if (!isBuiltinFileName(name)) return null
      const p = thumb ? join(builtinDir('countdowns'), 'thumbs', name) : join(builtinDir('countdowns'), name)
      return existsSync(p) ? p : null
    },
    fontPath: (f) => (isFontFileName(f) && fonts.cached().some((x) => x.file === f) ? join(fonts.dir, f) : null),
    // Round 70: videos too, so the phone can play one on the screen.
    slideshow: { rev: (id) => presentationRev(db, id), slides: (id) => { const p = getPresentation(db, id); return p ? p.slides.map((x) => liveSlideOf(p, x)) : null } },
    photos: (q) => mediaRepo.picturesFor(db, q),
    photo: (id) => mediaRepo.pictureFor(db, id),
    loops: () => deskLoops(settings.get('motionDesigns') ?? [], mediaRepo.listAssets(db, { query: '', type: null, category: 'motion', trashed: false }), (f) => license.can(f)),
    plainPicture: (jpeg) => plainImage(nativeImage.createFromBuffer(jpeg)),
    smallVideo: async (id) => {
      const a = mediaRepo.getAsset(db, id)
      if (!a || a.deleted || a.type !== 'video') return null
      const copy = await previews.pathFor(id)
      if (copy) return { path: copy, mime: 'video/mp4' }
      return a.width !== null && a.width <= PREVIEW_MIN_SOURCE_WIDTH ? { path: assetPath(dirs, a.fileName), mime: a.mime || 'video/mp4' } : null
    },
    mediaFile: (id, thumb) => {
      const a = mediaRepo.getAsset(db, id)
      // Round 175: music too. The stream page plays the background music into the stream from here; it was refused, so none was heard.
      if (!a || a.deleted || !['image', 'video', 'audio'].includes(a.type)) return null
      if (thumb && a.type === 'video') {
        // A video's poster picture (made when it was imported), for the phone's slide thumbnails.
        const t = mediaRepo.thumbnailPath(db, id)
        const p = t ? join(dirs.root, basename(t) === t ? t : join('thumbs', basename(t))) : null
        if (p && existsSync(p)) {
          if (posterSeen.has(id)) return { path: p, mime: 'image/jpeg' }
          posterSeen.add(id)
          // Round 208: posters made before, one second in, can be plain white: a better one is looked for once.
          if (!plainImage(nativeImage.createFromPath(p))) return { path: p, mime: 'image/jpeg' }
          return posters.get(id).then((name) => ({ path: name ? join(dirs.thumbs, name) : p, mime: 'image/jpeg' }))
        }
        // Round 71: none yet (or its file is gone): made with ffmpeg once, then kept like the others.
        return posters.get(id).then((name) => (name ? { path: join(dirs.thumbs, name), mime: 'image/jpeg' } : null))
      }
      return { path: assetPath(dirs, a.fileName), mime: a.mime || 'application/octet-stream' }
    },
    relay: (cmd) => {
      const op = windows.getOperator()
      if (!op || op.isDestroyed()) throw new Error('The operator window is not open.')
      op.webContents.send('remote:command', cmd)
    },
    interfaces: () => networkInterfaces() as never,
    routeAddress: () => routeAddress(),
    bible: phoneBible(db),
    // Round 85: no capture of the audience window while it plays a video (a capture there makes the video stutter).
    snapshot: () => (remoteVideo(media.get()) ? Promise.resolve(null) : windows.snapshot(640, 70)),
    // Round 86: Control the audience screen from the phone: the same controls as the operator's, on the audience window itself.
    web: {
      control: (c) => controlLiveWeb(windows.outputWindows(), c, liveWebUrl(computeView(engine.output()))),
      snapshot: () => phoneWebPicture(() => snapshotWeb(windows.outputWindows(), 960)),
      muted: (url) => webMute.mutedFor(url),
      // Round 98: the stream (and OBS/vMix) shows a live picture of the web page on the audience screen itself.
      mirror: (v) => webMirror.watch(v),
      pictures: webPictures
    },
    // Round 137: the program feed for OBS and vMix: LeurCast's own stream (already drawn and encoded), read over HTTP.
    programFeed: (sink, end, who) => streamController.feedTap(sink, end, who),
    feedReaders: () => streamController.feedReaderCount,
    srt: () => { const c = srtConfig(); return c ? { status: srtOutput?.get() ?? { state: 'off' }, config: c } : null },
    log: (level, message, e) => log(level, message, e),
    // Round 154: the technician desk.
    deskMusic: () => (db.prepare(`SELECT id, display_name AS name FROM media_assets WHERE deleted_at IS NULL AND (owner IS NULL OR owner = '') AND mime LIKE 'audio/%' ORDER BY display_name COLLATE NOCASE LIMIT ${DESK_MUSIC_MAX}`).all() as { id: number; name: string }[]).map((r) => ({ id: Number(r.id), title: String(r.name) })),
    deskSystem: () => deskLoad(),
    // Round 159: the stream's sound devices for the technician desk (DirectShow names; other systems give no list).
    listSoundDevices: async () => { const p = findFfmpeg(settings.get('stream').ffmpegPath); return p ? listAudioInputs(p) : [] },
    encoderUsed: () => streamController.encoderInUse,
    // Round 174: the microphone itself, from whoever listens to it now (the stream's encoder, or a recording of its own size)
    micState: () => ({ level: streamController.micLevel() ?? recorder.micLevel(), silentSec: micAlarm.since === null ? 0 : silentFor(Date.now() - micAlarm.since) }),
    // Round 175: what the stream shows, and its other sources' levels
    streamPicture: () => streamController.picture(),
    cameraWall, streamCamera: () => cameraWall.forStream(settings.get('camera')),
    sourceLevels: () => sourceLevels.read(streamController.programRunning || isRecording(recorder.get())),
    deskAsks: (waiting) => { const op = windows.getOperator(); if (op && !op.isDestroyed()) op.webContents.send('desk:asks', waiting) }
  })
  // Round 86: the page's sound button follows a phone's mute (and the phone follows the operator's, through its state).
  webMute.onChange((muted) => { const op = windows.getOperator(); if (op && !op.isDestroyed()) op.webContents.send('web:mutedChanged', muted) })
  // Round 138: the program over SRT (LeurCast listens, OBS or vMix calls). Its passphrase is part of the output key, so a new
  // address key also locks out anyone who had the old SRT address.
  const srtConfig = (): SrtConfig | null => {
    const n = settings.get('network')
    const key = settings.get('outputKey')
    if (!n.outputEnabled || n.srtOn !== true || !key) return null
    return { port: n.srtPort ?? DEFAULT_SRT_PORT, latencyMs: n.srtLatencyMs ?? DEFAULT_SRT_LATENCY_MS, passphrase: key.slice(0, 16) }
  }
  srtOutput = new SrtOutput({
    config: srtConfig,
    findFfmpeg: () => findFfmpeg(settings.get('stream').ffmpegPath),
    spawn: (cmd, args) => spawn(cmd, args, { windowsHide: true, stdio: ['pipe', 'ignore', 'pipe'] }) as never,
    feedTap: (sink, end, who, http, now) => streamController.feedTap(sink, end, who, http, now),
    keepGop: (on) => streamController.setKeepGop(on),
    log: (level, message) => log(level, message)
  })
  srtOutput.apply()
  atQuit(() => srtOutput?.dispose())
  licenseChanged = () => { void network.apply() }
  let lastCamera: CameraSettings | null = settings.get('camera')
  settings.onChange((key) => {
    if (key === 'network' || key === 'outputKey' || key === 'controlKey') { void network.apply(); srtOutput?.apply() }
    if (key === 'stream') srtOutput?.apply()
    if (key === 'viewerChat') viewerChat.apply()
    if (key === 'dmx') dmx.apply()
    if (key === 'vmix') vmix.apply()
    if (key === 'obs') obs.apply()
    if (key === 'camera') {
      network.pushOutput() // the stream and recording follow the camera scene
      // Round 140: which output shows the camera, in the log (the user's audience screen kept a camera the Camera on bar did not show).
      const next = settings.get('camera')
      for (const line of cameraChanges(lastCamera, next)) log('info', line)
      if (sceneUsesCamera(next.stream) && sceneUsesCamera(next.screen)) recorder.shareCamera()
      lastCamera = next
    }
    if (key === 'stream') { streamController.mixChanged(mixOf(settings.get('stream')), settings.get('stream').micDelayMs ?? 0); streamController.deviceChanged(settings.get('stream').audioDevice); recorder.deviceChanged(settings.get('stream').audioDevice); network.pushOutput() } // round 55: the stream mixer; round 163: the sound device
    if (key === 'transitionType' || key === 'transitionMs' || key === 'outputWidth' || key === 'outputHeight') network.pushOutput()
    if (key === 'streamLayout' || key === 'streamLayouts' || key === 'streamTransition' || key === 'ducking') network.pushOutput() // round 147: a layout switched from anywhere shows at once
  })
  void network.apply()
  handleRemotePreview({ churchName: () => settings.get('churchName'), design: () => settings.get('remoteDesign'), state: () => network.remoteState(), outline: () => network.outline() })
  app.on('before-quit', () => { streamController.dispose(); recorder.dispose(); void network.dispose() })

  // Round 69: automatic backups and storage cleanup.
  const autoBackup = new AutoBackup({
    db, dirs, stateFile: backupState, defaultFolder: backups,
    settings: () => settings.get('autoBackup') ?? DEFAULT_AUTO_BACKUP, appSettings: () => settings.all() as unknown as Record<string, unknown>,
    busy: () => streamWasActive || isRecording(recorder.get()),
    onChange: () => windows.sendOperator('autoBackup:changed', null)
  })
  const cleanup = new StorageCleanup(db, dirs, join(app.getPath('userData'), 'storage-cleanup.json'), () => settings.get('storageCleanup') ?? DEFAULT_CLEANUP)
  if (!smokeFile) { autoBackup.start(); cleanup.start() }
  // Round 154: what this computer is (processor, graphics cards and drivers, encoders, displays), once, in the background.
  if (!smokeFile) startSystemDetect({ ffmpeg: () => findFfmpeg(settings.get('stream').ffmpegPath ?? ''), log: (l, m) => log(l, m) }, process.env.CUEDECK_E2E === '1' ? null : 8000)
  atQuit(() => { autoBackup.dispose(); cleanup.dispose() })
  lipCheck = new LipCheck({
    ffmpeg: () => findFfmpeg(settings.get('stream').ffmpegPath),
    busy: () => isActive(streamController.get()) || isRecording(recorder.get()) ? 'Stop the stream and the recording first: this takes much of the processor.'
      : !streamController.programRunning ? null
        : streamController.feedRead ? 'OBS or vMix is reading LeurCast’s feed. Close it there first: this takes much of the processor.'
          : 'The stream or recording is still being closed. Try again in 20 seconds.',
    progress: (p) => windows.sendOperator('sync:progress', p), log
  })
  atQuit(() => lipCheck?.cancel())
  registerIpc(engine, settings, windows, db, {
    autoBackup, cleanup,
    posters: { has: (id) => { const t = mediaRepo.thumbnailPath(db, id); return !!t && existsSync(join(dirs.thumbs, basename(t))) }, make: (id) => posters.get(id) },
    previews: { want: (ids) => previews.want(...ids) },
    onReplaced: (all) => network.mediaReplaced(all),
    loopVideos: { list: () => loopVideos.list() },
    inputTest,
    streamLoops: () => streamLoops.get(),
    backgroundJobs: () => {
      const jobs: string[] = []
      const st = streamController.get().state, rec = recorder.get().state
      if (st !== 'idle' && st !== 'error') jobs.push('ffmpeg: the stream encoder (sends the stream)')
      if (rec === 'recording' || rec === 'starting' || rec === 'stopping') { jobs.push('ffmpeg: the recording'); if (recorder.drawnApart) jobs.push('LeurCast: drawing the recording (its own process, not in the total above)') }
      if (previews.status().making != null) jobs.push('ffmpeg: making a small preview copy of a video (lowest priority, stops when something plays)')
      if (loopVideos.making()) jobs.push('ffmpeg: drawing a built-in motion loop into a video, once (lowest priority, stops when something plays)')
      return jobs
    },
    license, dirs, media, overlay, chat, audio, macros, dmx, vmix: { link: vmix, password: vmixPassword }, obs: { link: obs, password: obsPassword }, network, secrets, extraKeys, ptz, fonts, viewerChat: { chat: viewerChat, key: youtubeKey, facebook: facebookToken, twitch: twitchApp }, pexels: { service: pexels, key: pexelsKey }, planningCenter: { key: pcoKey, fetch: ((u: string, o?: RequestInit) => net.fetch(u, o)) as typeof fetch, base: pcoTestBase() }, stream: { controller: streamController, start: startStream, stop: stopStream },
    sync: {
      check: lipCheck,
      status: () => {
        const running = streamController.programRunning ? 'stream' as const : isRecording(recorder.get()) ? 'recording' as const : null
        const device = !!settings.get('stream').audioDevice
        return {
          auto: autoSync(), running, camera: running ? cameraDelay.measured : null, appliedMs: running ? cameraNow() : 0,
          mic: !device ? null : running === 'stream' ? streamController.micLead : running ? recordAudio.lead : null,
          manualMs: micDelayOf(settings.get('stream')), video: running === 'stream' ? streamController.lipLast : null
        }
      }
    },
    record: { controller: recorder, start: startRecord, stop: stopRecord, defaultFolder: recordFolder }, selfCheck: runCheck, onFeed: (f) => { feed = f },
    onRehearsalChanged: (on) => { overlay.practise(on); sendOverlay(overlay.get()); network?.pushOutput() },
    streamProgram
  })
  registerServiceTools(db, settings, windows, engine, recovery, () => [
    ...extraKeys.values(), ...[secrets, youtubeKey, facebookToken, twitchApp, pexelsKey, pcoKey, vmixPassword, obsPassword].flatMap((k) => { const v = k.get(); return v ? [v, ...v.split(/[\s"',:{}]+/).filter((x) => x.length >= 12)] : [] })
  ])
  // Round 175: memory and processor use in the log while something is sent or recorded.
  const usageLog = new UsageLog({
    running: () => {
      const out: string[] = []
      if (isActive(streamController.get())) out.push('stream')
      if (streamController.feedReaderCount > 0) out.push('feed for OBS and vMix')
      if (isRecording(recorder.get())) out.push('recording')
      return out
    },
    handles: () => [...drawers],
    log: (line) => log('info', line)
  })
  atQuit(() => usageLog.dispose())
  // Automatic updates from GitHub Releases: downloaded in the background, installed when LeurCast closes (or on Restart now).
  const updater = new Updater(() => settings.get('updates') ?? DEFAULT_UPDATES, (st) => windows.sendOperator('updates:state', st), () => windows.allowQuit())
  const fromOperator = (e: Electron.IpcMainInvokeEvent): void => { if (!windows.isOperator(e.sender)) throw new Error('Not permitted') }
  registerAppInfo((e) => windows.isOperator(e.sender))
  registerLicense(license, (e) => windows.isOperator(e.sender))
  ipcMain.handle('updates:state', () => updater.get())
  // Round 200: the same camera pictures for the operator's Camera panel. An answer comes at the latest after a second and a half.
  ipcMain.handle('cameraWall:shots', (e, seen: unknown) => { fromOperator(e); return cameraWall.next(parseSeen(typeof seen === 'string' ? seen : null), () => undefined) })
  ipcMain.handle('updates:check', (e) => { fromOperator(e); return updater.check() })
  ipcMain.handle('updates:download', (e) => { fromOperator(e); return updater.download() })
  ipcMain.handle('updates:install', (e) => { fromOperator(e); updater.install() })
  settings.onChange((key) => { if (key === 'updates') updater.apply() })
  // Round 164: an own design added, changed or deleted: its loop video is planned again
  settings.onChange((key) => { if (key === 'motionDesigns') void loopVideos.refresh() })
  app.on('before-quit', () => updater.dispose())
  // Round 52: close the library last, after everything that might still write to it has stopped.
  atQuit(() => closeDb(db))
  updater.apply()
  windows.confirmQuit = () => {
    if (settings.get('confirmQuit') === false) return null
    const stops: string[] = []
    if (isActive(streamController.get())) stops.push('The live stream will end.')
    if (isRecording(recorder.get())) stops.push('The recording will be finished and saved.')
    const lv = engine.get()
    if (lv.current && !lv.black && !lv.rehearsal) stops.push('The audience screen will close.')
    return stops.length ? stops.join(' ') : 'Everything is saved. You can turn this question off in Settings > General.'
  }
  // A clicker key from a screen window goes to the operator window, like a phone's Next / Previous.
  ipcMain.on('screen:clicker', (e, action) => {
    if (action !== 'next' && action !== 'previous' && action !== 'black') return
    const op = windows.getOperator()
    if (!op || op.isDestroyed() || e.sender === op.webContents) return
    op.webContents.send('remote:command', { type: action })
  })
  ipcMain.on('app:quitShown', (e) => { if (e.sender === windows.getOperator()?.webContents) windows.quitShown() })
  ipcMain.on('app:quitAnswer', (e, yes) => { if (e.sender === windows.getOperator()?.webContents) windows.quitAnswer(yes === true) })
  setTimeout(() => windows.openExtrasAtStart(license.can('extraOutputs')), 2500) // after the operator window, so it keeps the front
  windows.createOperator(splash ? (show) => splash.handOver(show) : undefined)
  log('info', `Started v${app.getVersion()}`)
}).catch((e: Error) => {
  // Round 203: whatever keeps LeurCast from starting is said, and it ends (or the next start would find this one still running).
  log('error', 'LeurCast could not start', e)
  dialog.showErrorBox('LeurCast could not start', `${plainMessage(e.message)}\n\nIf this stays, send this file to support:\n${logFile()}`)
  app.exit(1)
})

app.on('window-all-closed', () => app.quit())
}

/** Round 203: the question when the library file is damaged (see libraryStart.ts). */
async function askAboutLibrary(newest: FoundBackup | null, problem: string | null): Promise<Answer> {
  for (;;) {
    const choices: { label: string; answer: Answer | 'choose' }[] = [
      ...(newest ? [{ label: `Use the backup of ${newest.at.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}`, answer: { do: 'restore', path: newest.path } as Answer }] : []),
      { label: 'Choose a backup…', answer: 'choose' }, { label: 'Start with an empty library', answer: { do: 'empty' } }, { label: 'Quit', answer: { do: 'quit' } }]
    const r = await dialog.showMessageBox({
      type: 'warning', title: 'LeurCast', noLink: true, buttons: choices.map((c) => c.label), defaultId: 0, cancelId: choices.length - 1,
      message: problem ? 'That backup could not be used' : 'LeurCast’s library file is damaged',
      detail: `${problem ? `${plainMessage(problem)}\n\n` : 'This can happen after a power cut or when a drive is failing. '}Songs, presentations, services and settings can come back from a backup. Your pictures and videos are not affected. The damaged file is kept beside the new one.`
    })
    const a = choices[r.response]?.answer ?? { do: 'quit' }
    if (a !== 'choose') return a
    const f = await dialog.showOpenDialog({ title: 'Choose a backup', properties: ['openFile'], filters: [{ name: 'LeurCast backup', extensions: ['shepbackup'] }] })
    if (!f.canceled && f.filePaths[0]) return { do: 'restore', path: f.filePaths[0] }
  }
}

/** End-to-end tests only (CUEDECK_E2E=1): a stand-in Planning Center on this computer. Never anything but a loopback address. */
function pcoTestBase(): string | undefined {
  const b = process.env.CUEDECK_PCO_BASE ?? ''
  return process.env.CUEDECK_E2E === '1' && /^http:\/\/127\.0\.0\.1:\d{2,5}$/.test(b) ? b : undefined
}

/** Round 56: end-to-end tests point Facebook at a stand-in server on this computer; nothing else can. */
function fbTestBase(): string | undefined {
  const b = process.env.CUEDECK_FB_BASE
  return process.env.CUEDECK_E2E === '1' && b && /^http:\/\/127\.0\.0\.1:\d{2,5}$/.test(b) ? b : undefined
}

/** Round 57: end-to-end tests point Twitch at a stand-in server on this computer; nothing else can. */
function twitchTestBase(): { id: string; api: string } | undefined {
  const b = process.env.CUEDECK_TWITCH_BASE
  return process.env.CUEDECK_E2E === '1' && b && /^http:\/\/127\.0\.0\.1:\d{2,5}$/.test(b) ? { id: b, api: `${b}/helix` } : undefined
}
