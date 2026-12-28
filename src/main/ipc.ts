import { gpuSample, systemInfo } from './systemDetect'
import { parseStreamProgramCommand, type StreamProgramEngine } from './streamProgramEngine'
import { BIBLE_CATALOG } from '@shared/bibleCatalog'
import { isDefaultRouting } from '@shared/audioRoutes'
import { log } from './log'
import { localDay } from '@shared/ccli'
import { isRemoteServiceInput } from '@shared/serviceStart'
import { BrowserWindow, app, dialog, ipcMain, shell } from 'electron'
import { promises as fs } from 'fs'
import { existsSync } from 'node:fs'
import { basename, extname, isAbsolute, join } from 'path'
import { randomUUID } from 'crypto'
import { guessFontFace } from '@shared/fonts'
import { CLOUD_SUBFOLDER, cloudCandidates, dropboxFromInfo, type CloudFolder } from '@shared/autoBackup'
import { extractFromCollection, readCollectionMeta, readFontMeta } from './fontMeta'
import { parseCommand, parseItemPatch, parseNewItem, parsePlaylistMeta, parseSongInput } from '@shared/validate'
import type { DuplicateQuery, SongListQuery } from '@shared/types'
import type { SqlDb } from './migrate'
import * as songs from './songRepo'
import * as lists from './playlistRepo'
import * as transfer from './transfer'
import { personMask } from './cutOut'
import * as exchange from './exchange'
import { chooseFolder, listFolder } from './localFiles'
import { installCatalogBible } from './bibleCatalog'
import { builtinDir } from './builtinFiles'
import { isMarkers } from '@shared/markers'
import { gpuEnabled, hardware, processBreakdown, sample, setGpuEnabled } from './perfMonitor'
import { normalizeUiPrefs } from '@shared/uiPrefs'
import { createLayeredDeck, createPictureDeck, importPptx, importSlidePictures, readDeckFile } from './pptxImport'
import { buildLayerDeck, type LayerPlan } from '@shared/pptxLayers'
import { zipSync } from 'fflate'
import { availableRenderer, findSoffice, renderPdfWithPowerPoint, renderWithLibreOffice, renderWithPowerPoint } from './slideRender'
import { parseLayeredSlides, parsePptxOptions, type PptxImportOptions, type PptxImportResult, type PptxStartResult, type SlideRenderer } from '@shared/importSlides'
import type { ImportedDeck } from '@shared/pptx'
import { PexelsError, type PexelsService } from './pexels'
import { registerPlanningCenter } from './planningCenterIpc'
import { LyricsBrowser } from './lyricsBrowser'
import { PEXELS_API_PAGE, isPexelsUrl, isPlausibleKey, parseSearchRequest, type PexelsReply } from '@shared/pexels'
import { importFile } from './mediaFiles'
import { copyItemLinks } from './links'
import { collectBackup, previewBackup, restoreBackup, writeBackupFile } from './backup'
import type { AutoBackup } from './autoBackup'
import { usedMediaIds, type StorageCleanup } from './storageCleanup'
import { parseBackupModules, type BackupModule } from '@shared/backup'
import { checkSongs, fixSongs, unfixSongs } from './songCheck'
import { MAX_IMPORT_SONGS } from '@shared/types'
import { addFileArrangements, importPlaylist, importSongsYielding } from './transferRepo'
import { addSampleContent } from './sampleRepo'
import { identifyDisplays } from './identify'
import type { MediaController } from './mediaController'
import type { OverlayController } from './overlayController'
import type { AudioController } from './audioController'
import type { MacroRunner } from './macroRunner'
import type { NetworkManager } from './network'
import type { ChatService } from './chatService'
import type { SecretMap, SecretStore } from './secrets'
import type { PtzController } from './ptz'
import type { FontLibrary } from './fontLibrary'
import type { ViewerChat } from './viewerChat'
import type { DmxOutput } from './dmxOutput'
import type { VmixLink } from './vmix'
import type { ObsLink } from './obs'
import { isObsSettings, parseObsCommand } from '@shared/obs'
import { isVmixAction, isVmixSettings } from '@shared/vmix'
import { parsePtzCommand } from '@shared/ptz'
import type { StreamController } from './streamController'
import type { RecordController } from './recordController'
import type { CheckItem } from '@shared/selfCheck'
import { findFfmpeg } from './ffmpegLocator'
import { parseAudioPlayerReport, parseAudioRequest } from '@shared/audioBin'
import { isDestinationId, isValidStreamKey } from '@shared/stream'
import { isRemoteNavInfo, parseOutline } from '@shared/remote'
import { isDeskDeviceId } from '@shared/desk'
import { isSlideLook } from '@shared/slideLook'
import { EMPTY_FEED } from '@shared/stage'
import type { StageFeed } from '@shared/types'
import { assetPath, findMissing, importFiles, importMotionFiles, previewUnused, purgeAssets, replaceFile, saveMeta, type Converter, type MediaDirs, type Smoother } from './mediaFiles'
import * as mediaRepo from './mediaRepo'
import * as themeRepo from './themeRepo'
import * as bible from './bibleRepo'
import * as pres from './presentationRepo'
import { addSampleBible, cancelBibleImport, commitBibleImport, previewBibleFile } from './bibleFiles'
import { parseReference } from '@shared/bibleRef'
import { parseOverlayCommand, parsePresentationInput, parseStageFeed } from '@shared/validate'
import type { BibleImportMeta, PresentationListQuery } from '@shared/types'
import type { Feature } from '@shared/license'
import { CATEGORIES, CONVERTIBLE, extOf, MEDIA_EXTENSIONS, MOTION_EXTENSIONS, needsConversion } from '@shared/media'
import { convertForLibrary, probeVideo, smoothCopy } from './mediaConvert'
import { Firewall } from './firewall'
import { NetCheck, type NetCheckReport } from './netcheck'
import { wifiLine } from '@shared/netcheck'
import { smoothReasons } from '@shared/smoothVideo'
import { parseMediaCommand, parseMediaReport } from '@shared/mediaReducer'
import { parseThemeData } from '@shared/themes'
import { postersAfterImport } from './videoPoster'
import type { MediaCategory, MediaImportResult, MediaSmoothResult, MediaListQuery, MediaMeta, MediaType, MissingMedia } from '@shared/types'
import { listRecent, recordActivity } from './activityRepo'
import { validatePlaylistExport } from '@shared/nativeFormat'
import type { LiveEngine } from './liveEngine'
import type { SettingsStore } from './settings'
import type { WindowManager } from './windows'
import { systemFonts } from './systemFonts'
import { controlLiveWeb, setOperatorWebSound, snapshotWeb, webMute } from './webControl'
import { liveWebUrl, parseWebControl } from '@shared/webControl'
import { computeView } from '@shared/liveReducer'
import { hiddenFromAudience } from '@shared/overlays'

export function registerIpc(
  engine: LiveEngine, settings: SettingsStore, windows: WindowManager, db: SqlDb, ctx: {
    license: { require(f: Feature): void }
    autoBackup?: AutoBackup; cleanup?: StorageCleanup
    /** Round 78: makes a video's poster with ffmpeg when it has none (see videoPoster.ts). */
    posters?: { has(id: number): boolean; make(id: number): Promise<unknown> }
    onReplaced?: (all: Record<number, number>) => void // Round 175: other files are behind these library numbers now (how many times)
    previews?: { want(ids: number[]): void } // Round 161: small preview copies of large videos (made when nothing plays)
    loopVideos?: { list(): Record<string, import('@shared/loopVideo').LoopVideoEntry> } // Round 163/164: motion loops drawn once into seamless videos
    inputTest?: { start(device: string): { ok: boolean; message?: string }; stop(): void } // Round 164: listen to a sound input before choosing it
    backgroundJobs?: () => string[] // Round 162: the separate ffmpeg programs running now, by what they do
    streamLoops?: () => import('@shared/loopReport').LoopReport | null // Round 167: loops on the stream window, video or drawn
    dirs: MediaDirs; media: MediaController; overlay: OverlayController
    audio: AudioController; chat: ChatService; macros: MacroRunner; dmx?: DmxOutput; vmix?: { link: VmixLink; password: SecretStore }; obs?: { link: ObsLink; password: SecretStore }; network: NetworkManager; secrets: SecretStore; extraKeys: SecretMap; ptz: PtzController; fonts: FontLibrary; viewerChat: { chat: ViewerChat; key: SecretStore; facebook?: SecretStore; twitch?: SecretStore }
    pexels: { service: PexelsService; key: SecretStore }
    planningCenter?: { key: SecretStore; fetch?: typeof fetch; base?: string }
    stream: { controller: StreamController; start(): Promise<void>; stop(): void }
    sync: { status(): import('@shared/liveSync').LiveSyncStatus; check: import('./lipCheck').LipCheck }
    record: { controller: RecordController; start(): Promise<void>; stop(): void; defaultFolder(): string }
    selfCheck(): Promise<{ items: CheckItem[]; report: string }>
    onFeed(f: StageFeed): void
    onRehearsalChanged?(on: boolean): void
    streamProgram?: StreamProgramEngine
  }
): void {
  const { dirs, media, overlay, audio, macros, network, secrets, extraKeys, ptz, stream, record } = ctx
  let feed: StageFeed = EMPTY_FEED
  // Read-only channels: operator and audience windows may call these.
  ipcMain.handle('live:get', (e) => (windows.isOperator(e.sender) ? engine.get() : windows.isStage(e.sender) ? engine.stage() : engine.output()))
  ipcMain.handle('settings:get', () => settings.all())
  ipcMain.handle('displays:list', () => windows.listDisplays())
  ipcMain.handle('system:fonts', () => systemFonts())
  ipcMain.handle('audience:status', () => windows.status())
  ipcMain.handle('audience:snapshot', async (e) => {
    operatorOnly(e)
    const jpg = await windows.snapshot(640, 72)
    return jpg ? `data:image/jpeg;base64,${jpg.toString('base64')}` : null
  })

  // Mutating channels: only the operator window may call these, and all input is validated.
  const operatorOnly = (e: Electron.IpcMainInvokeEvent): void => {
    if (!windows.isOperator(e.sender)) throw new Error('Not permitted')
  }
  // Remote control of a live web page (Canva, Google Slides, YouTube…) on the audience screens.
  ipcMain.handle('web:control', async (e, raw: unknown) => {
    operatorOnly(e)
    const c = parseWebControl(raw)
    if (!c) throw new Error('Invalid web page control.')
    return controlLiveWeb(windows.outputWindows(), c, liveWebUrl(computeView(engine.output())))
  })
  // Round 86: the live page's sound state, shared with the phone remote (it can mute the page too).
  ipcMain.handle('web:muted', () => webMute.mutedFor(liveWebUrl(computeView(engine.output()))))
  ipcMain.handle('web:snapshot', async (e, width: unknown) => { operatorOnly(e); return snapshotWeb(windows.outputWindows(), width === 1600 ? 1600 : 960) })
  ipcMain.handle('web:previewSound', async (e, on: unknown) => { operatorOnly(e); await setOperatorWebSound(windows.getOperator(), on === true) })
  ipcMain.handle('live:dispatch', (e, raw: unknown) => {
    operatorOnly(e)
    const cmd = parseCommand(raw)
    if (!cmd) throw new Error('Invalid live command')
    const state = engine.dispatch(cmd)
    // A full-screen video never lingers behind a new slide. Audio (a music bed) keeps playing.
    if (!state.rehearsal && (cmd.type === 'goLive' || cmd.type === 'clearAll') && media.get().asset?.kind === 'video') media.dispatch({ type: 'stop' })
    return state
  })
  // Round 142: the stream's own content (Send to stream / Follow audience). Only the operator window may change it.
  ipcMain.handle('streamProgram:get', (e) => { operatorOnly(e); return ctx.streamProgram?.get() ?? null })
  ipcMain.handle('streamProgram:dispatch', (e, raw: unknown) => {
    operatorOnly(e)
    const c = parseStreamProgramCommand(raw)
    if (!c || !ctx.streamProgram) throw new Error('Invalid stream command')
    return ctx.streamProgram.dispatch(c, 'from the operator window')
  })
  // Rehearsal: the operator works as normal, but the audience, stage and browser screens stop following.
  ipcMain.handle('live:rehearsal', (e, on: unknown, stageToo: unknown) => {
    operatorOnly(e)
    if (typeof on !== 'boolean' || (stageToo !== undefined && typeof stageToo !== 'boolean')) throw new Error('Invalid request')
    const state = engine.setRehearsal(on, on && stageToo === true)
    ctx.onRehearsalChanged?.(on)
    return state
  })
  ipcMain.handle('settings:set', (e, key: unknown, value: unknown) => {
    operatorOnly(e)
    if (typeof key !== 'string') throw new Error('Invalid setting key')
    // Round 109: sending sounds to other speakers is part of Pro; going back to the default speakers always works.
    if (key === 'audioOutput' && !isDefaultRouting(value as Parameters<typeof isDefaultRouting>[0])) ctx.license.require('backgroundMusic')
    return settings.set(key, value)
  })
  ipcMain.handle('audience:open', (e) => { operatorOnly(e); return windows.openAudience() })
  ipcMain.handle('audience:setFullscreen', (e, on: unknown) => {
    operatorOnly(e)
    if (typeof on !== 'boolean') throw new Error('Invalid request')
    return windows.setFullscreenPreference(on)
  })
  // Esc on the audience screen leaves full screen (it never closes the screen or changes what is shown).
  ipcMain.handle('audience:requestWindowed', (e) => {
    if (!windows.isAudience(e.sender)) throw new Error('Not permitted')
    return windows.setFullscreenPreference(false)
  })
  ipcMain.handle('displays:identify', (e) => { operatorOnly(e); identifyDisplays() })
  ipcMain.handle('audience:close', (e) => { operatorOnly(e); return windows.closeAudience() })

  // ---- Songs ----
  const id = (v: unknown): number => {
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 1) throw new Error('Invalid song id')
    return v
  }
  ipcMain.handle('songs:list', (_e, q: SongListQuery) => {
    if (typeof q?.query !== 'string' || q.query.length > 200 || typeof q.trashed !== 'boolean') throw new Error('Invalid query')
    return songs.listSongs(db, q)
  })
  ipcMain.handle('songs:get', (_e, v: unknown) => songs.getSong(db, id(v)))
  ipcMain.handle('songs:duplicates', (_e, q: DuplicateQuery) => {
    if (typeof q?.title !== 'string' || typeof q?.firstSlide !== 'string') throw new Error('Invalid query')
    return songs.findDuplicates(db, { title: q.title.slice(0, 200), firstSlide: q.firstSlide.slice(0, 5000), excludeId: q.excludeId })
  })
  ipcMain.handle('songs:create', (e, raw: unknown) => {
    operatorOnly(e)
    const p = parseSongInput(raw)
    if (!p.ok) throw new Error(p.error)
    return songs.createSong(db, p.song)
  })
  ipcMain.handle('songs:save', (e, songId: unknown, raw: unknown) => {
    operatorOnly(e)
    const p = parseSongInput(raw)
    if (!p.ok) throw new Error(p.error)
    return songs.saveSong(db, id(songId), p.song)
  })
  ipcMain.handle('songs:duplicate', (e, v: unknown) => { operatorOnly(e); return songs.duplicateSong(db, id(v)) })
  ipcMain.handle('songs:delete', (e, v: unknown) => { operatorOnly(e); songs.deleteSong(db, id(v)) })
  ipcMain.handle('songs:restore', (e, v: unknown) => { operatorOnly(e); songs.restoreSong(db, id(v)) })
  ipcMain.handle('songs:purge', (e, v: unknown) => { operatorOnly(e); return songs.purgeSong(db, id(v)) })
  ipcMain.handle('songs:batch', (e, op: unknown, raw: unknown) => {
    operatorOnly(e)
    if (!songs.SONG_BATCH.includes(op as songs.SongBatch) || !Array.isArray(raw) || raw.length > 100000) throw new Error('Invalid songs')
    return songs.batchSongs(db, op as songs.SongBatch, raw.map((v) => id(v)))
  })
  ipcMain.handle('songs:check', (e) => { operatorOnly(e); return checkSongs(db) })
  ipcMain.handle('songs:fix', (e, raw: unknown) => {
    operatorOnly(e)
    if (!Array.isArray(raw) || raw.length > 20000 || !raw.every((p) => typeof p?.updatedAt === 'string')) throw new Error('Invalid songs')
    return fixSongs(db, raw.map((p) => ({ id: id(p.id), updatedAt: p.updatedAt as string })))
  })
  ipcMain.handle('songs:unfix', (e) => { operatorOnly(e); return unfixSongs(db) })

  // ---- Playlists ----
  const pid = id
  const idList = (raw: unknown): number[] => {
    if (!Array.isArray(raw) || raw.length > 5000) throw new Error('Invalid list')
    return raw.map((x) => id(x))
  }
  const unwrap = <T,>(r: { ok: true; value: T } | { ok: false; error: string }): T => {
    if (!r.ok) throw new Error(r.error)
    return r.value
  }
  ipcMain.handle('playlists:list', (_e, trashed: unknown) => lists.listPlaylists(db, trashed === true))
  ipcMain.handle('playlists:get', (_e, v: unknown) => lists.getPlaylist(db, pid(v)))
  ipcMain.handle('playlists:create', (e, raw: unknown) => { operatorOnly(e); return lists.createPlaylist(db, unwrap(parsePlaylistMeta(raw))) })
  ipcMain.handle('playlists:update', (e, v: unknown, raw: unknown) => { operatorOnly(e); return lists.updatePlaylist(db, pid(v), unwrap(parsePlaylistMeta(raw))) })
  ipcMain.handle('playlists:duplicate', (e, v: unknown, o: { name?: unknown; asTemplate?: unknown } | undefined) => {
    operatorOnly(e)
    const name = typeof o?.name === 'string' && o.name.trim() && o.name.length <= 120 ? o.name.trim() : undefined
    const copy = lists.duplicatePlaylist(db, pid(v), { name, asTemplate: typeof o?.asTemplate === 'boolean' ? o.asTemplate : undefined })
    copyItemLinks(db, settings, pid(v), copy.id)
    return copy
  })
  ipcMain.handle('playlists:delete', (e, v: unknown) => { operatorOnly(e); lists.deletePlaylist(db, pid(v)) })
  ipcMain.handle('playlists:restore', (e, v: unknown) => { operatorOnly(e); lists.restorePlaylist(db, pid(v)) })
  ipcMain.handle('playlists:purge', (e, v: unknown) => { operatorOnly(e); return lists.purgePlaylist(db, pid(v)) })
  ipcMain.handle('playlists:addItem', (e, v: unknown, raw: unknown, at: unknown) => {
    operatorOnly(e)
    return lists.addItem(db, pid(v), unwrap(parseNewItem(raw)), typeof at === 'number' && Number.isInteger(at) ? at : undefined)
  })
  ipcMain.handle('playlists:removeItem', (e, v: unknown, item: unknown) => { operatorOnly(e); return lists.removeItem(db, pid(v), id(item)) })
  ipcMain.handle('playlists:moveItem', (e, v: unknown, item: unknown, to: unknown) => {
    operatorOnly(e)
    if (typeof to !== 'number' || !Number.isInteger(to)) throw new Error('Invalid position')
    return lists.moveItem(db, pid(v), id(item), to)
  })
  ipcMain.handle('playlists:updateItem', (e, v: unknown, item: unknown, raw: unknown) => {
    operatorOnly(e)
    return lists.updateItem(db, pid(v), id(item), unwrap(parseItemPatch(raw)))
  })
  ipcMain.handle('playlists:designSlide', (e, v: unknown, item: unknown) => { operatorOnly(e); return lists.designTextSlide(db, pid(v), id(item)) })
  ipcMain.handle('playlists:setGroup', (e, v: unknown, g: unknown) => { operatorOnly(e); lists.setPlaylistGroup(db, pid(v), g) })
  ipcMain.handle('playlists:reorder', (e, raw: unknown) => { operatorOnly(e); lists.reorderPlaylists(db, idList(raw)) })
  ipcMain.handle('playlists:arrange', (e, v: unknown, order: unknown, groups: unknown) => {
    operatorOnly(e)
    if (typeof groups !== 'object' || groups === null || Array.isArray(groups) || Object.keys(groups).length > 1000) throw new Error('Invalid groups')
    return lists.arrangeItems(db, pid(v), idList(order), groups as Record<string, unknown>)
  })
  ipcMain.handle('playlists:setItemGroup', (e, v: unknown, items: unknown, g: unknown) => { operatorOnly(e); return lists.setItemGroup(db, pid(v), idList(items), g) })
  ipcMain.handle('playlists:setActive', (e, v: unknown, item: unknown) => {
    operatorOnly(e)
    lists.setActive(db, pid(v), item === null ? null : id(item))
  })

  // ---- Import / export, sample content, recent items ----
  const win = (): Electron.BrowserWindow => {
    const w = windows.getOperator()
    if (!w) throw new Error('The main window is not available.')
    return w
  }
  ipcMain.handle('transfer:previewSongs', (e) => { operatorOnly(e); return transfer.previewSongFiles(db, win(), settings.get('songMaxLines')) })
  ipcMain.handle('transfer:exportSongs', (e, ids: unknown, format: unknown) => {
    operatorOnly(e)
    const list = ids === 'all' ? 'all' : Array.isArray(ids) && ids.length <= 5000 && ids.every((n) => Number.isInteger(n) && n > 0) ? (ids as number[]) : null
    if (list === null || (format !== 'native' && format !== 'openlyrics' && format !== 'text' && format !== 'chordpro')) throw new Error('Invalid export request')
    return transfer.exportSongFiles(db, win(), list, format)
  })
  // Backups: one file with songs, presentations, themes, service orders and media. A restore only ever reads the file the person just chose.
  const backupModules = (raw: unknown): BackupModule[] => parseBackupModules(raw)
  let pendingBackup: string | null = null
  ipcMain.handle('backup:create', async (e, raw: unknown) => {
    operatorOnly(e)
    const modules = backupModules(raw)
    const r = await dialog.showSaveDialog(win(), {
      title: 'Save backup', defaultPath: `LeurCast backup ${localDay(new Date())}.shepbackup`,
      filters: [{ name: 'LeurCast backup', extensions: ['shepbackup'] }]
    })
    if (r.canceled || !r.filePath) return null
    const c = await collectBackup(db, dirs, modules, new Date(), settings.all() as unknown as Record<string, unknown>)
    const bytes = await writeBackupFile(r.filePath, c, dirs)
    const m = c.manifest
    return { location: r.filePath, bytes, counts: { songs: m.songs.length, presentations: m.presentations.length, themes: m.themes.length, playlists: m.playlists.length, media: c.files.length, settings: Object.keys(m.settings ?? {}).length, bibles: m.bibles?.length ?? 0 } }
  })
  ipcMain.handle('backup:preview', async (e) => {
    operatorOnly(e)
    const r = await dialog.showOpenDialog(win(), { title: 'Choose a backup', properties: ['openFile'], filters: [{ name: 'LeurCast backup', extensions: ['shepbackup'] }] })
    if (r.canceled || r.filePaths.length === 0) return null
    const preview = await previewBackup(r.filePaths[0])
    pendingBackup = r.filePaths[0]
    return preview
  })
  // Round 69: automatic backups (Settings › Backup & import).
  ipcMain.handle('autoBackup:status', (e) => { operatorOnly(e); if (!ctx.autoBackup) throw new Error('Not available'); return ctx.autoBackup.status() })
  ipcMain.handle('autoBackup:runNow', async (e) => { operatorOnly(e); if (!ctx.autoBackup) throw new Error('Not available'); return ctx.autoBackup.runNow() })
  ipcMain.handle('autoBackup:openFolder', async (e) => {
    operatorOnly(e); if (!ctx.autoBackup) throw new Error('Not available')
    const dir = ctx.autoBackup.folder(); await fs.mkdir(dir, { recursive: true }); const err = await shell.openPath(dir); if (err) throw new Error(err)
  })
  ipcMain.handle('autoBackup:chooseFolder', async (e) => {
    operatorOnly(e)
    const r = await dialog.showOpenDialog(win(), { title: 'Folder for automatic backups', properties: ['openDirectory', 'createDirectory'], defaultPath: ctx.autoBackup?.folder() })
    return r.canceled || r.filePaths.length === 0 ? null : r.filePaths[0]
  })
  // Round 70: cloud drive folders on this computer, offered as one-click backup folders.
  ipcMain.handle('autoBackup:cloudFolders', async (e) => {
    operatorOnly(e)
    const home = app.getPath('home')
    const isDir = async (p: string): Promise<boolean> => (await fs.stat(p).catch(() => null))?.isDirectory() === true
    const dropboxPaths: string[] = []
    for (const base of [process.env.APPDATA, process.env.LOCALAPPDATA, join(home, '.dropbox')]) {
      if (!base) continue
      const t = await fs.readFile(join(base, base.endsWith('.dropbox') ? '' : 'Dropbox', 'info.json'), 'utf8').catch(() => '')
      if (t) dropboxPaths.push(...dropboxFromInfo(t))
    }
    const cs = join(home, 'Library', 'CloudStorage')
    const macCloudStorage = process.platform === 'darwin' ? (await fs.readdir(cs).catch(() => [])).map((n) => join(cs, n)) : []
    const out: CloudFolder[] = []
    for (const c of cloudCandidates(process.platform, home, process.env, { dropboxPaths, macCloudStorage })) {
      if (out.some((o) => o.path === c.path) || !(await isDir(c.path))) continue
      out.push({ label: c.label, path: join(c.path, CLOUD_SUBFOLDER) })
    }
    return out
  })
  /** Restore from an automatic backup: by its exact name in the backups folder, then the usual restore. */
  ipcMain.handle('autoBackup:preview', async (e, name: unknown) => {
    operatorOnly(e); if (!ctx.autoBackup) throw new Error('Not available')
    const path = await ctx.autoBackup.pathOf(name as string)
    const preview = await previewBackup(path)
    pendingBackup = path
    return preview
  })
  // Round 69: storage cleanup.
  ipcMain.handle('cleanup:status', (e) => { operatorOnly(e); if (!ctx.cleanup) throw new Error('Not available'); return ctx.cleanup.status() })
  ipcMain.handle('cleanup:run', (e) => { operatorOnly(e); if (!ctx.cleanup) throw new Error('Not available'); return ctx.cleanup.run() })
  ipcMain.handle('backup:restore', async (e, raw: unknown) => {
    operatorOnly(e)
    if (!pendingBackup) throw new Error('Choose a backup file first.')
    const modules = backupModules(raw)
    const res = await restoreBackup(db, dirs, pendingBackup, modules)
    // Restored settings go through the settings store, so every window and output follows them at once.
    for (const [k, v] of Object.entries(res.settings.values)) { try { settings.set(k, v) } catch { res.settings.applied-- } }
    return { ...res, settings: { applied: res.settings.applied, values: {} } }
  })
  // Round 43: Settings > Backup & import, export and import by kind.
  ipcMain.handle('transfer:exportPresentations', (e) => { operatorOnly(e); return exchange.exportPresentations(db, dirs, win()) })
  ipcMain.handle('transfer:exportDesigns', (e, ids: unknown, name: unknown) => {
    operatorOnly(e)
    if (!Array.isArray(ids) || ids.length === 0 || ids.length > 200 || !ids.every((x) => Number.isInteger(x) && x > 0) || typeof name !== 'string') throw new Error('Invalid export request')
    return exchange.exportDesigns(db, dirs, win(), ids as number[], name.slice(0, 80) || 'Slide designs')
  })
  ipcMain.handle('transfer:importPresentations', (e) => { operatorOnly(e); return exchange.importPresentations(db, dirs, win()) })
  ipcMain.handle('transfer:printPdf', (e, title: unknown) => { operatorOnly(e); return exchange.printSlidesPdf(win(), typeof title === 'string' ? title.slice(0, 200) : '') })
  ipcMain.handle('transfer:exportMedia', (e, types: unknown) => {
    operatorOnly(e)
    if (!Array.isArray(types) || !types.length || !types.every((t) => t === 'image' || t === 'video' || t === 'audio')) throw new Error('Choose what kind of media to export.')
    return exchange.exportMediaFiles(db, dirs, win(), types as MediaType[])
  })
  ipcMain.handle('transfer:exportMotion', (e, ids: unknown) => {
    operatorOnly(e)
    const list = ids === 'all' ? 'all' : Array.isArray(ids) && ids.length <= 200 && ids.every((x) => typeof x === 'string') ? (ids as string[]) : null
    if (list === null) throw new Error('Invalid export request')
    const w = settings.get('outputWidth'), h = settings.get('outputHeight')
    return exchange.exportMotionSvgs(win(), list, Number.isInteger(w) && w > 0 ? w : 1920, Number.isInteger(h) && h > 0 ? h : 1080)
  })
  // Round 112: a playlist is exported with its files (.shepbackup); Import playlist… reads those and the older .json playlist files.
  let pendingPlaylistPackage: string | null = null // the file chosen in the dialog; the renderer never names a path itself
  ipcMain.handle('transfer:previewPlaylist', async (e) => {
    operatorOnly(e)
    const r = await dialog.showOpenDialog(win(), { title: 'Import playlist', properties: ['openFile'], filters: [{ name: 'LeurCast playlist', extensions: ['shepbackup', 'json'] }] })
    if (r.canceled || r.filePaths.length === 0) return null
    const path = r.filePaths[0]
    if (extname(path).toLowerCase() === '.json') { pendingPlaylistPackage = null; return { kind: 'json' as const, ...(await transfer.previewPlaylistPath(db, path)) } }
    const preview = await exchange.previewPlaylistPackage(path)
    pendingPlaylistPackage = path
    return preview
  })
  ipcMain.handle('transfer:commitPlaylistPackage', async (e) => {
    operatorOnly(e)
    const path = pendingPlaylistPackage
    if (!path) throw new Error('Choose the playlist file again.')
    pendingPlaylistPackage = null
    return exchange.importPlaylistPackage(db, dirs, path)
  })
  ipcMain.handle('transfer:commitPlaylist', (e, raw: unknown) => { operatorOnly(e); return importPlaylist(db, validatePlaylistExport(raw)) })
  ipcMain.handle('transfer:exportPlaylist', (e, v: unknown) => { operatorOnly(e); return exchange.exportPlaylistPackage(db, dirs, win(), pid(v)) })
  ipcMain.handle('songs:importMany', async (e, raw: unknown) => {
    operatorOnly(e)
    if (!Array.isArray(raw) || raw.length > MAX_IMPORT_SONGS) throw new Error('Invalid import request')
    // Yields to the event loop between batches so live commands are never held up by a big import.
    return importSongsYielding(db, raw.map((s) => unwrapSong(parseSongInput(s))))
  })
  ipcMain.handle('songs:addArrangements', (e, raw: unknown) => {
    operatorOnly(e)
    if (!Array.isArray(raw) || raw.length > MAX_IMPORT_SONGS) throw new Error('Invalid import request')
    return addFileArrangements(db, raw.map((s) => unwrapSong(parseSongInput(s))))
  })
  ipcMain.handle('sample:add', (e) => { operatorOnly(e); return addSampleContent(db) })
  ipcMain.handle('activity:record', (e, type: unknown, v: unknown) => {
    operatorOnly(e)
    if (type !== 'song' && type !== 'playlist') throw new Error('Invalid activity')
    recordActivity(db, type, id(v))
  })
  ipcMain.handle('activity:list', () => listRecent(db))

  // ---- Media library ----
  const ids = (v: unknown, max = 1000): number[] => {
    if (!Array.isArray(v) || v.length > max || !v.every((n) => Number.isInteger(n) && n > 0)) throw new Error('Invalid request')
    return v as number[]
  }
  ipcMain.handle('media:list', (_e, q: MediaListQuery) => {
    const types = [null, 'image', 'video', 'audio']
    if (typeof q?.query !== 'string' || q.query.length > 200 || typeof q.trashed !== 'boolean' || !types.includes(q.type) || (q.category !== null && !(CATEGORIES as readonly string[]).includes(q.category))) {
      throw new Error('Invalid query')
    }
    return mediaRepo.listAssets(db, q)
  })
  ipcMain.handle('media:importDialog', async (e) => {
    operatorOnly(e)
    const r = await dialog.showOpenDialog(win(), {
      title: 'Import media', properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Images, video and audio', extensions: [...Object.keys(MEDIA_EXTENSIONS), ...Object.keys(CONVERTIBLE)] }, { name: 'All files', extensions: ['*'] }]
    })
    return r.canceled || r.filePaths.length === 0 ? null : withPosters(await importFiles(db, dirs, r.filePaths, converter(), smoother()))
  })
  // Round 43b: a separate import for motion loops (SVG, GIF), filed under Motion loops. Import media above is unchanged.
  ipcMain.handle('media:importMotion', async (e) => {
    operatorOnly(e)
    const r = await dialog.showOpenDialog(win(), {
      title: 'Import motion loops', properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Motion loops (SVG, GIF)', extensions: [...MOTION_EXTENSIONS] }]
    })
    return r.canceled || r.filePaths.length === 0 ? null : importMotionFiles(db, dirs, r.filePaths, MOTION_EXTENSIONS)
  })
  // Round 78: videos without a poster get one made with ffmpeg shortly after import.
  const withPosters = (r: MediaImportResult): MediaImportResult => { if (ctx.posters) postersAfterImport(r.added, ctx.posters); ctx.previews?.want(r.added.filter((a) => a.type === 'video').map((a) => a.id)); return r }
  // MOV, MKV, AVI, WMA… are converted to MP4 / M4A on import with ffmpeg (the same one streaming uses), with progress for the operator.
  const convertTmp = join(app.getPath('temp'), 'shepherd-convert')
  const converter = (): Converter | undefined => {
    const ff = findFfmpeg(settings.get('stream').ffmpegPath)
    if (!ff) return undefined
    return async (src) => {
      const name = basename(src)
      let last = -1
      const send = (p: number) => { const pct = Math.round(p * 100); if (pct !== last) { last = pct; windows.sendOperator('media:convertProgress', { name, pct }) } }
      send(0)
      try { return await convertForLibrary(ff, src, convertTmp, send) } finally { windows.sendOperator('media:convertProgress', null) }
    }
  }
  // Round 84: heavy videos get a 1080p H.264 copy as they are imported (Settings > Media and screens, on by default).
  const progressTo = (name: string) => { let last = -1; return (p: number) => { const pct = Math.round(p * 100); if (pct !== last) { last = pct; windows.sendOperator('media:convertProgress', { name, pct }) } } }
  const smoother = (): Smoother | undefined => {
    const ff = findFfmpeg(settings.get('stream').ffmpegPath)
    if (!ff || settings.get('smoothVideos') === false) return undefined
    return async (src) => {
      try { return (await smoothCopy(ff, src, convertTmp, progressTo(basename(src))))?.out ?? null } finally { windows.sendOperator('media:convertProgress', null) }
    }
  }
  // Round 84: what a library video is (codec, size, frame rate) and why it may stutter; null without ffmpeg.
  ipcMain.handle('media:videoInfo', async (e, v: unknown) => {
    operatorOnly(e)
    const a = mediaRepo.getAsset(db, id(v))
    const ff = findFfmpeg(settings.get('stream').ffmpegPath)
    if (!a || a.type !== 'video' || !ff) return null
    const info = await probeVideo(ff, assetPath(dirs, a.fileName))
    return info ? { info, reasons: smoothReasons(info) } : null
  })
  // Round 176: every way another file gets behind a library number tells the windows and the stream page, which then use another address:
  // a video player keeps a file by its address, so the audience screen went on playing the old one.
  const replacedFiles: Record<number, number> = {}
  const putFile = async (mid: number, src: string) => {
    const a = await replaceFile(db, dirs, mid, src)
    replacedFiles[mid] = (replacedFiles[mid] ?? 0) + 1
    windows.broadcast('media:replaced', replacedFiles)
    ctx.onReplaced?.(replacedFiles)
    return a
  }
  ipcMain.handle('media:replacedFiles', () => replacedFiles)
  // Round 84: makes a library video play smoothly: the same id (so every slide and playlist keeps it), now at most 1080p H.264.
  ipcMain.handle('media:smooth', async (e, v: unknown): Promise<MediaSmoothResult> => {
    operatorOnly(e)
    const a = mediaRepo.getAsset(db, id(v))
    if (!a || a.type !== 'video') throw new Error('Only videos can be made smoother.')
    const ff = findFfmpeg(settings.get('stream').ffmpegPath)
    if (!ff) throw new Error('This needs ffmpeg. Put ffmpeg.exe next to LeurCast or set its place in the Streaming tab, under Advanced.')
    let made: Awaited<ReturnType<typeof smoothCopy>> = null
    try { made = await smoothCopy(ff, assetPath(dirs, a.fileName), convertTmp, progressTo(a.name)) } finally { windows.sendOperator('media:convertProgress', null) }
    if (!made) return { asset: a, reasons: [], changed: false }
    try { return { asset: await putFile(a.id, made.out), reasons: made.reasons, changed: true } } finally { await fs.rm(made.out, { force: true }) }
  })
  // Converts a file already in the library that the screens cannot play (for example an HEVC video): the same file id, now an MP4.
  ipcMain.handle('media:convert', async (e, v: unknown) => {
    operatorOnly(e)
    const a = mediaRepo.getAsset(db, id(v))
    if (!a || a.type === 'image') throw new Error('Only videos and sound files can be converted.')
    const conv = converter()
    if (!conv) throw new Error('Converting needs ffmpeg. Put ffmpeg.exe next to LeurCast or set its place in the Streaming tab, under Advanced.')
    const out = await conv(assetPath(dirs, a.fileName))
    try { return await putFile(a.id, out) } finally { await fs.rm(out, { force: true }) }
  })
  // Folders on this computer shown in the media library (This computer). Only folders added with the dialog can be listed.
  const localFolders = (): string[] => normalizeUiPrefs(settings.get('ui')).media.folders
  // Settings > Performance: the computer's hardware, live measurements, and the graphics card switch (used after a restart).
  ipcMain.handle('perf:hardware', () => hardware())
  ipcMain.handle('perf:sample', () => sample())
  ipcMain.handle('perf:processes', () => processBreakdown(ctx.backgroundJobs?.() ?? []))
  // Round 154: the System information page.
  ipcMain.handle('perf:system', (_e, fresh: unknown) => systemInfo(fresh === true))
  ipcMain.handle('perf:gpu', () => gpuSample())
  ipcMain.handle('perf:streamLoops', () => ctx.streamLoops?.() ?? null)
  ipcMain.handle('perf:setGpu', (e, on: unknown) => { operatorOnly(e); if (typeof on !== 'boolean') throw new Error('Invalid request'); setGpuEnabled(on); return gpuEnabled() })
  ipcMain.handle('perf:restart', (e) => { operatorOnly(e); windows.allowQuit(); app.relaunch(); app.quit() }) // the restart was asked for: no 'Quit LeurCast?'
  ipcMain.handle('local:addFolder', (e) => { operatorOnly(e); return chooseFolder(win()) })
  ipcMain.handle('local:list', (e, path: unknown) => {
    operatorOnly(e)
    if (typeof path !== 'string' || path.length > 1000 || !isAbsolute(path)) throw new Error('Invalid request')
    return listFolder(localFolders(), path)
  })
  ipcMain.handle('media:importPaths', (e, paths: unknown) => {
    operatorOnly(e)
    if (!Array.isArray(paths) || paths.length > 100000 || !paths.every((p) => typeof p === 'string' && p.length < 1000 && isAbsolute(p))) throw new Error('Invalid request')
    return importFiles(db, dirs, paths as string[], converter(), smoother()).then(withPosters) // every file is checked by its contents, not its name
  })
  ipcMain.handle('media:setMeta', (e, v: unknown, m: MediaMeta) => {
    operatorOnly(e)
    const n = (x: unknown) => x === null || (typeof x === 'number' && Number.isFinite(x) && x >= 0 && x < 1e10)
    if (!m || !n(m.width) || !n(m.height) || !n(m.durationMs) || (m.thumbnail !== null && typeof m.thumbnail !== 'string') || (m.probeError !== null && (typeof m.probeError !== 'string' || m.probeError.length > 300))) {
      throw new Error('Invalid media details')
    }
    return saveMeta(db, dirs, id(v), m)
  })
  ipcMain.handle('media:update', (e, v: unknown, patch: { name?: unknown; category?: unknown }) => {
    operatorOnly(e)
    const mid = id(v)
    if (patch?.name !== undefined) {
      if (typeof patch.name !== 'string' || !patch.name.trim() || patch.name.length > 120) throw new Error('Enter a name up to 120 characters.')
      mediaRepo.renameAsset(db, mid, patch.name.trim())
    }
    if (patch?.category !== undefined) {
      if (typeof patch.category !== 'string' || !(CATEGORIES as readonly string[]).includes(patch.category)) throw new Error('Invalid category')
      mediaRepo.setCategory(db, mid, patch.category as MediaCategory)
    }
    return mediaRepo.getAsset(db, mid)
  })
  ipcMain.handle('media:trash', (e, v: unknown) => { operatorOnly(e); mediaRepo.trashAsset(db, id(v)) })
  ipcMain.handle('media:restore', (e, v: unknown) => { operatorOnly(e); mediaRepo.restoreAsset(db, id(v)) })
  ipcMain.handle('media:usage', (_e, v: unknown) => mediaRepo.usage(db, id(v)))
  ipcMain.handle('media:checkMissing', () => findMissing(dirs, mediaRepo.allLiveAssets(db)))
  ipcMain.handle('media:replace', async (e, v: unknown) => {
    operatorOnly(e)
    const r = await dialog.showOpenDialog(win(), { title: 'Locate the file', properties: ['openFile'], filters: [{ name: 'Media files', extensions: [...Object.keys(MEDIA_EXTENSIONS), ...Object.keys(CONVERTIBLE)] }] })
    return r.canceled || r.filePaths.length === 0 ? null : relinkTo(id(v), r.filePaths[0])
  })
  // Round 112: points a library file at a file on this computer (Locate… or its original place), through the same conversion
  // and smooth copy as an import, and remembers that place.
  const relinkTo = async (mid: number, src: string) => {
    const conv = needsConversion(src) ? converter() : undefined
    if (needsConversion(src) && !conv) throw new Error('This kind of file has to be converted to MP4 first, which needs ffmpeg (see the Streaming tab, under Advanced).')
    let made: string | null = null
    try {
      if (conv) made = await conv(src)
      else if (MEDIA_EXTENSIONS[extOf(src)]?.type === 'video') { const sm = smoother(); made = sm ? await sm(src).catch(() => null) : null }
      const a = await putFile(mid, made ?? src)
      mediaRepo.setSourcePath(db, mid, src)
      if (ctx.posters && a.type === 'video') postersAfterImport([a], ctx.posters)
      if (a.type === 'video') ctx.previews?.want([a.id])
      return mediaRepo.getAsset(db, mid) ?? a
    } finally { if (made) await fs.rm(made, { force: true }) }
  }
  // Round 112: the missing files with where each came from, and whether a file is at that place now.
  ipcMain.handle('media:missingDetails', async () => {
    const ids = await findMissing(dirs, mediaRepo.allLiveAssets(db))
    const out: MissingMedia[] = []
    for (const mid of ids) {
      const a = mediaRepo.getAsset(db, mid)
      if (!a) continue
      const src = mediaRepo.sourcePathOf(db, mid)
      const found = src ? await fs.stat(src).then((st) => st.isFile()).catch(() => false) : false
      out.push({ id: mid, name: a.name, type: a.type, sourcePath: src, sourceFound: found })
    }
    return out
  })
  ipcMain.handle('media:relinkFromSource', async (e, v: unknown) => {
    operatorOnly(e)
    const mid = id(v)
    const src = mediaRepo.sourcePathOf(db, mid)
    if (!src) throw new Error('This file was not brought in from a known place. Use Locate… to find it.')
    return relinkTo(mid, src)
  })
  // Round 112: the picker's "This computer": choose files of the kinds the picker wants and bring them into the library in one step.
  ipcMain.handle('media:pickFromComputer', async (e, kinds: unknown) => {
    operatorOnly(e)
    const want = Array.isArray(kinds) ? kinds.filter((k): k is string => typeof k === 'string' && ['image', 'video', 'audio', 'motion'].includes(k)) : []
    if (want.length === 0) throw new Error('Invalid request')
    if (want.length === 1 && want[0] === 'motion') {
      const r = await dialog.showOpenDialog(win(), { title: 'Choose motion loops', properties: ['openFile', 'multiSelections'], filters: [{ name: 'Motion loops (SVG, GIF)', extensions: [...MOTION_EXTENSIONS] }] })
      return r.canceled || r.filePaths.length === 0 ? null : importMotionFiles(db, dirs, r.filePaths, MOTION_EXTENSIONS)
    }
    const exts = [...Object.entries(MEDIA_EXTENSIONS).filter(([, x]) => want.includes(x.type)).map(([k]) => k), ...Object.entries(CONVERTIBLE).filter(([, t]) => want.includes(t)).map(([k]) => k)]
    const label = want.map((k) => (k === 'image' ? 'Pictures' : k === 'video' ? 'Videos' : k === 'audio' ? 'Audio' : 'Motion loops')).join(', ')
    const r = await dialog.showOpenDialog(win(), { title: 'Choose from this computer', properties: ['openFile', 'multiSelections'], filters: [{ name: label, extensions: exts }] })
    return r.canceled || r.filePaths.length === 0 ? null : withPosters(await importFiles(db, dirs, r.filePaths, converter(), smoother()))
  })
  ipcMain.handle('media:importMotionPaths', (e, paths: unknown) => {
    operatorOnly(e)
    if (!Array.isArray(paths) || paths.length > 100000 || !paths.every((p) => typeof p === 'string' && p.length < 1000 && isAbsolute(p))) throw new Error('Invalid request')
    return importMotionFiles(db, dirs, paths as string[], MOTION_EXTENSIONS)
  })
  ipcMain.handle('media:setMarkers', (e, v: unknown, markers: unknown) => {
    operatorOnly(e)
    if (!isMarkers(markers)) throw new Error('Invalid markers.')
    const a = mediaRepo.getAsset(db, id(v))
    if (!a || a.type === 'image') throw new Error('Markers are for videos and sound files.')
    mediaRepo.setMarkers(db, a.id, markers)
    return mediaRepo.getAsset(db, a.id)
  })
  // Round 174: also what presentations, scenes, countdowns, props and layouts use (the storage cleanup's own count): before, a file
  // used only there was offered here as unused, and could be deleted for good.
  const unusedNow = () => { const used = usedMediaIds(db); return previewUnused(db).filter((a) => !used.has(a.id)) }
  ipcMain.handle('media:unused', () => unusedNow())
  ipcMain.handle('media:purge', (e, list: unknown) => {
    operatorOnly(e)
    const unused = new Set(unusedNow().map((a) => a.id)) // only files nothing uses can be removed
    return purgeAssets(db, dirs, ids(list).filter((n) => unused.has(n)))
  })
  // Importing slides: PowerPoint and PDF files, and photos shown as a slideshow. The file chosen in the dialog is the only one ever read.
  let pendingSlides: { path: string; kind: 'pptx' | 'pdf' } | null = null
  const slidesTmp = join(app.getPath('temp'), 'shepherd-import')
  const MAX_PDF = 150 * 1024 * 1024
  ipcMain.handle('slides:choose', async (e) => {
    operatorOnly(e)
    const r = await dialog.showOpenDialog(win(), { title: 'Choose a PowerPoint or PDF file', properties: ['openFile'], filters: [{ name: 'PowerPoint or PDF', extensions: ['pptx', 'pdf', 'ppt'] }] })
    if (r.canceled || r.filePaths.length === 0) return null
    const path = r.filePaths[0]
    const ext = extname(path).toLowerCase()
    const name = basename(path, extname(path))
    if (ext === '.pptx') { pendingSlides = { path, kind: 'pptx' }; return { kind: 'pptx', name } }
    if (ext === '.pdf') { pendingSlides = { path, kind: 'pdf' }; return { kind: 'pdf', name } }
    pendingSlides = null
    return { kind: 'ppt', name } // the old binary format cannot be read
  })
  // A PowerPoint is drawn as exact pictures when PowerPoint (Windows) or LibreOffice is installed; otherwise rebuilt as boxes.
  let pendingDeck: { deck: ImportedDeck; options: PptxImportOptions; plan?: LayerPlan } | null = null
  ipcMain.handle('slides:renderer', () => availableRenderer())
  ipcMain.handle('slides:pptx', async (e, raw: unknown): Promise<PptxStartResult> => {
    operatorOnly(e)
    if (pendingSlides?.kind !== 'pptx') throw new Error('Choose a PowerPoint file first.')
    const o = parsePptxOptions(raw)
    const path = pendingSlides.path
    const editable = async (renderer: SlideRenderer, note?: string): Promise<PptxStartResult> => {
      const r = await importPptx(db, dirs, path, slidesTmp, ctx.fonts, o)
      return { done: true, renderer, ...r, warnings: note ? [note, ...r.warnings] : r.warnings }
    }
    if (o.look === 'editable') return editable('none')
    const renderer = await availableRenderer()
    if (renderer === 'none') return editable('none', 'For an exact copy of every slide, install Microsoft PowerPoint or the free LibreOffice (libreoffice.org) and import again. These slides were rebuilt from the file, so some designs may differ.')
    const { deck, files } = await readDeckFile(path)
    const job = join(slidesTmp, `render-${Date.now().toString(36)}`)
    // Round 77: slides with click animations are drawn as layers (the still slide, and each animated object alone on black and on
    // white), so the copy is exact and still builds on Next as in PowerPoint. Without animations, or if that fails, as before.
    let layerProblem = ''
    const layered = o.builds !== 'off' ? (() => { try { return buildLayerDeck(files) } catch (err) { layerProblem = (err as Error).message; return null } })() : null
    if (layered) {
      try {
        await fs.mkdir(job, { recursive: true })
        const layersFile = join(job, 'layers.pptx')
        await fs.writeFile(layersFile, zipSync(Object.fromEntries(layered.files), { level: 0 }))
        const soffice = renderer === 'powerpoint' ? null : findSoffice()
        const pdf = renderer === 'powerpoint' ? await renderPdfWithPowerPoint(layersFile, join(job, 'out')) : soffice ? await renderWithLibreOffice(soffice, layersFile, join(job, 'out')) : null
        if (pdf) {
          const kept = join(slidesTmp, `${job.split(/[\\/]/).pop()}.pdf`)
          await fs.rename(pdf, kept)
          pendingSlides = { path: kept, kind: 'pdf' }
          pendingDeck = { deck, options: o, plan: layered.plan }
          if (layered.plan.leftStill) deck.warnings.push(`${layered.plan.leftStill} animation${layered.plan.leftStill === 1 ? '' : 's'} could not be kept (too many on one slide, or on something that is not drawn); ${layered.plan.leftStill === 1 ? 'that object shows' : 'those objects show'} from the start.`)
          return { done: false, renderer: renderer === 'powerpoint' ? 'powerpoint' : 'libreoffice', title: deck.title, slides: deck.slides.length, layers: layered.plan.slides.map((x) => x.units.length) }
        }
      } catch (err) { layerProblem = (err as Error).message } finally { await fs.rm(job, { recursive: true, force: true }) }
    }
    if (layerProblem) deck.warnings.push(`The click animations could not be kept (${layerProblem.slice(0, 160)}), so each slide shows whole.`)
    let powerPointProblem = ''
    if (renderer === 'powerpoint') {
      try {
        const pics = await renderWithPowerPoint(path, job, Math.min(Math.max(settings.get('outputWidth'), 1280), 3840))
        const r = await importSlidePictures(db, dirs, deck, pics, o)
        return { done: true, renderer, ...r, warnings: [...deck.warnings, ...r.warnings] }
      } catch (err) { powerPointProblem = (err as Error).message } finally { await fs.rm(job, { recursive: true, force: true }) }
    }
    const soffice = findSoffice()
    if (!soffice) return editable('none', `${powerPointProblem} The slides were rebuilt from the file instead, so some designs may differ.`.trim())
    try {
      const pdf = await renderWithLibreOffice(soffice, path, job)
      const kept = join(slidesTmp, `${job.split(/[\\/]/).pop()}.pdf`)
      await fs.rename(pdf, kept)
      pendingSlides = { path: kept, kind: 'pdf' }
      pendingDeck = { deck, options: o }
      return { done: false, renderer: 'libreoffice', title: deck.title, slides: deck.slides.length }
    } catch (err) {
      return editable('none', `${(err as Error).message} The slides were rebuilt from the file instead, so some designs may differ.`)
    } finally { await fs.rm(job, { recursive: true, force: true }) }
  })
  // The pictures the screen drew from LibreOffice's PDF become the presentation, with the deck's names, notes and timings.
  ipcMain.handle('slides:pptxFinish', async (e, raw: unknown): Promise<PptxImportResult> => {
    operatorOnly(e)
    const p = pendingDeck
    const drawn = p?.plan ? parseLayeredSlides(raw, p.plan.slides.map((x) => x.units.length)) : null
    if (!p || (p.plan ? !drawn : !Array.isArray(raw) || !raw.every((n) => Number.isInteger(n) && n > 0) || raw.length > 600)) throw new Error('Import the PowerPoint file again.')
    const pdf = pendingSlides?.kind === 'pdf' ? pendingSlides.path : null
    pendingDeck = null; pendingSlides = null
    if (pdf?.startsWith(slidesTmp)) await fs.rm(pdf, { force: true })
    if (drawn && p.plan) return createLayeredDeck(db, p.deck, drawn, p.plan, settings.get('outputWidth') / Math.max(1, settings.get('outputHeight')), p.options)
    return createPictureDeck(db, p.deck, raw as number[], p.options)
  })
  ipcMain.handle('slides:pdfData', async (e) => {
    operatorOnly(e)
    if (pendingSlides?.kind !== 'pdf') throw new Error('Choose a PDF file first.')
    const st = await fs.stat(pendingSlides.path)
    if (st.size > MAX_PDF) throw new Error('This PDF is larger than the app will open (150 MB).')
    return new Uint8Array(await fs.readFile(pendingSlides.path))
  })
  // Round 180: where the person is in a picture (a small copy of it), for "Cut out the person" in the designer.
  ipcMain.handle('slides:personMask', (e, raw: unknown) => {
    operatorOnly(e)
    const r = raw as { rgba?: unknown; w?: unknown; h?: unknown } | null, w = Number(r?.w), h = Number(r?.h)
    if (!r || !(r.rgba instanceof Uint8Array) || !Number.isInteger(w) || !Number.isInteger(h) || w < 8 || h < 8 || w > 1024 || h > 1024 || r.rgba.length !== w * h * 4) throw new Error('That picture could not be read.')
    return personMask(r.rgba, w, h)
  })
  // A page the screen has drawn from a PDF. Only JPEG and PNG pictures are accepted, checked by their first bytes.
  ipcMain.handle('slides:savePicture', async (e, raw: unknown) => {
    operatorOnly(e)
    const r = raw as { name?: unknown; bytes?: unknown } | null
    const bytes = r && (r.bytes instanceof Uint8Array ? r.bytes : null)
    if (!r || typeof r.name !== 'string' || !bytes || bytes.length < 8 || bytes.length > 40 * 1024 * 1024) throw new Error('That picture could not be saved.')
    const png = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
    const jpg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
    if (!png && !jpg) throw new Error('That is not a picture the app can use.')
    await fs.mkdir(slidesTmp, { recursive: true })
    const tmp = join(slidesTmp, `${r.name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').trim().slice(0, 80) || 'Page'}.${png ? 'png' : 'jpg'}`)
    try {
      await fs.writeFile(tmp, bytes)
      const imp = await importFile(db, dirs, tmp, true) // a page of a PDF or slide: kept with its presentation, not in the media library
      return { asset: mediaRepo.getAsset(db, imp.asset.id), duplicate: imp.duplicateOf !== null }
    } finally { await fs.rm(tmp, { force: true }) }
  })
  ipcMain.handle('slides:pictures', async (e) => {
    operatorOnly(e)
    const r = await dialog.showOpenDialog(win(), { title: 'Choose photos for a slideshow', properties: ['openFile', 'multiSelections'], filters: [{ name: 'Pictures', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp'] }] })
    if (r.canceled || r.filePaths.length === 0) return null
    const paths = [...r.filePaths].sort((a, b) => basename(a).localeCompare(basename(b), undefined, { numeric: true, sensitivity: 'base' }))
    const assets = []
    const problems: string[] = paths.length > 300 ? [`A presentation can have 300 slides, so the last ${paths.length - 300} of ${paths.length} photos are not in it. Make another slideshow with them.`] : []
    for (const path of paths.slice(0, 300)) {
      try { const imp = await importFile(db, dirs, path); assets.push({ ...mediaRepo.getAsset(db, imp.asset.id)!, nameForSlide: basename(path, extname(path)) }) } catch (err) { problems.push(`${basename(path)}: ${(err as Error).message}`) }
    }
    return { assets, problems }
  })
  // Round 181: the browser panel in Songs for finding lyrics.
  new LyricsBrowser(() => windows.getOperator(), (c, p) => windows.sendOperator(c, p), { live: () => { const s = engine.get(); return !!s.current }, move: (type) => windows.sendOperator('remote:command', { type, clicker: true }) }).register(ipcMain, operatorOnly)
  // Round 55: Planning Center Services import. The token stays in the main process; the screen only learns whether one is saved.
  registerPlanningCenter(ipcMain, operatorOnly, db, settings, ctx)
  // Pexels stock photos and videos. The key stays in the main process; the screen only learns whether one is saved.
  const pexelsStatus = () => ({ hasKey: ctx.pexels.key.has(), keyCanBeStored: ctx.pexels.key.persistent })
  const said = (e: unknown): string => (e instanceof PexelsError ? e.message : (e as Error).message || 'Something went wrong.')
  ipcMain.handle('pexels:status', () => pexelsStatus())
  ipcMain.handle('pexels:setKey', (e, key: unknown) => {
    operatorOnly(e)
    if (key === null) ctx.pexels.key.clear()
    else if (isPlausibleKey(key)) ctx.pexels.key.set(key.trim())
    else throw new Error('That does not look like a Pexels key. Copy it from your Pexels account page.')
    return pexelsStatus()
  })
  ipcMain.handle('pexels:search', async (e, raw: unknown): Promise<PexelsReply<unknown>> => {
    operatorOnly(e)
    try { ctx.license.require('stock') } catch (err) { return { ok: false, error: (err as Error).message } }
    const req = parseSearchRequest(raw)
    if (!req) return { ok: false, error: 'Type what to look for (up to 100 letters).' }
    try { return { ok: true, value: await ctx.pexels.service.search(req) } } catch (err) { return { ok: false, error: said(err) } }
  })
  ipcMain.handle('pexels:save', async (e, raw: unknown): Promise<PexelsReply<unknown>> => {
    operatorOnly(e)
    try { ctx.license.require('stock') } catch (err) { return { ok: false, error: (err as Error).message } }
    const r = raw as { kind?: unknown; id?: unknown } | null
    if (!r || (r.kind !== 'photo' && r.kind !== 'video') || !Number.isInteger(r.id)) return { ok: false, error: 'Choose a picture or video first.' }
    try {
      const got = await ctx.pexels.service.download(r.kind, r.id as number)
      try {
        const imp = await importFile(db, dirs, got.path)
        if (!imp.duplicateOf) mediaRepo.setCategory(db, imp.asset.id, 'background') // so it shows under Backgrounds
        return { ok: true, value: { asset: mediaRepo.getAsset(db, imp.asset.id), duplicate: imp.duplicateOf !== null } }
      } finally { await fs.rm(got.path, { force: true }) }
    } catch (err) { return { ok: false, error: said(err) } }
  })
  ipcMain.handle('pexels:openPage', (e, url: unknown) => {
    operatorOnly(e)
    // Only pexels.com pages: the credit link on a result, and the page where a key is requested.
    if (url !== PEXELS_API_PAGE && !isPexelsUrl(url)) throw new Error('Not permitted')
    return shell.openExternal(url as string)
  })
  ipcMain.handle('media:openFolder', (e) => { operatorOnly(e); return shell.openPath(dirs.root) })

  // ---- Playback (video and audio) ----
  ipcMain.handle('media:state', () => media.get())
  ipcMain.handle('media:cmd', (e, raw: unknown) => {
    operatorOnly(e)
    const c = parseMediaCommand(raw)
    if (!c) throw new Error('Invalid media command')
    if (c.type === 'load' && !mediaRepo.getAsset(db, c.asset.id)) throw new Error('That media file no longer exists.')
    // Rehearsing: a video or sound would play on the audience screen, so loading and playing are held back.
    if (engine.get().rehearsal && (c.type === 'load' || c.type === 'play')) return media.get()
    return media.dispatch(c)
  })
  ipcMain.handle('media:report', (e, raw: unknown) => {
    if (!windows.isAudience(e.sender)) throw new Error('Not permitted')
    const r = parseMediaReport(raw)
    if (!r) return
    // Round 206: the player calls a file that is gone “not supported”; the operator is told what is really wrong.
    const failed = r.status === 'error' ? mediaRepo.getAsset(db, media.get().asset?.id ?? 0) : null
    if (failed && !existsSync(assetPath(dirs, failed.fileName))) r.error = 'The file is missing from the media folder. Media library › Tools › Find missing files… can bring it back.'
    // Round 82: a video the audience screen cannot play is written to the log with its reason (Settings › Application › Logs).
    if (r.status === 'error' && r.error && media.get().status !== 'error') log('error', `Audience screen could not play "${media.get().asset?.title ?? '?'}": ${r.error}`)
    media.report(r)
  })
  ipcMain.handle('media:audienceReady', (e) => {
    if (!windows.isAudience(e.sender)) throw new Error('Not permitted')
    return media.onAudienceReady(e.sender.id)
  })

  // ---- Themes ----
  ipcMain.handle('themes:list', () => themeRepo.listThemes(db))
  ipcMain.handle('themes:get', (_e, v: unknown) => themeRepo.getTheme(db, id(v)))
  const themeArgs = (name: unknown, category: unknown, data: unknown) => {
    const d = parseThemeData(data)
    if (typeof name !== 'string' || name.length > 80 || typeof category !== 'string' || category.length > 40 || !d) throw new Error('Invalid theme')
    return { name, category, d }
  }
  ipcMain.handle('themes:create', (e, name: unknown, category: unknown, data: unknown) => {
    operatorOnly(e)
    const a = themeArgs(name, category, data)
    return themeRepo.createTheme(db, a.name, a.category, a.d)
  })
  ipcMain.handle('themes:update', (e, v: unknown, name: unknown, category: unknown, data: unknown) => {
    operatorOnly(e)
    const a = themeArgs(name, category, data)
    return themeRepo.updateTheme(db, id(v), a.name, a.category, a.d)
  })
  ipcMain.handle('themes:duplicate', (e, v: unknown) => { operatorOnly(e); return themeRepo.duplicateTheme(db, id(v)) })
  ipcMain.handle('themes:delete', (e, v: unknown) => { operatorOnly(e); themeRepo.deleteTheme(db, id(v)) })

  // ---- Bible ----
  const abbr = (v: unknown): string => {
    if (typeof v !== 'string' || !/^[A-Za-z0-9._-]{1,12}$/.test(v)) throw new Error('Invalid translation')
    return v
  }
  ipcMain.handle('bible:translations', () => bible.listTranslations(db))
  // Round 109: importing Bible files and downloading Bibles are part of Pro; the five Bibles that come with LeurCast are free.
  ipcMain.handle('bible:preview', (e) => { operatorOnly(e); ctx.license.require('bibles'); return previewBibleFile(win()) })
  ipcMain.handle('bible:commit', (e, token: unknown, meta: BibleImportMeta, confirmed: unknown) => {
    operatorOnly(e)
    ctx.license.require('bibles')
    if (typeof token !== 'string' || !meta || typeof meta !== 'object') throw new Error('Invalid request')
    const m: BibleImportMeta = {
      abbreviation: String(meta.abbreviation ?? '').trim(), name: String(meta.name ?? '').trim(), language: String(meta.language ?? '').trim(),
      copyright: String(meta.copyright ?? '').trim(), license: String(meta.license ?? '').trim()
    }
    return commitBibleImport(db, token, m, confirmed === true)
  })
  ipcMain.handle('bible:cancel', (e) => { operatorOnly(e); cancelBibleImport() })
  // One-click public-domain Bibles (see shared/bibleCatalog): downloaded from one fixed source, with progress for the operator.
  ipcMain.handle('bible:install', async (e, v: unknown) => {
    operatorOnly(e)
    if (typeof v !== 'string' || v.length > 40) throw new Error('Invalid request')
    if (!BIBLE_CATALOG.find((b) => b.id === v)?.bundled) ctx.license.require('bibles')
    let last = -1
    try {
      return await installCatalogBible(db, v, (p) => { const pct = Math.round(p * 100); if (pct !== last) { last = pct; windows.sendOperator('bible:installProgress', { id: v, pct }) } }, undefined, builtinDir('bibles'))
    } finally { windows.sendOperator('bible:installProgress', null) }
  })
  ipcMain.handle('bible:sample', (e) => { operatorOnly(e); return addSampleBible(db) })
  ipcMain.handle('bible:delete', (e, v: unknown) => { operatorOnly(e); bible.deleteTranslation(db, id(v)) })
  ipcMain.handle('bible:passage', (_e, a: unknown, text: unknown) => {
    if (typeof text !== 'string' || text.length > 100) return { ok: false, error: 'Type a book and chapter, like “John 3:16”.' }
    const r = parseReference(text)
    if (!r.ok) return r
    return { ok: true, passage: bible.getPassage(db, abbr(a), r.ref) }
  })
  ipcMain.handle('bible:chapters', (_e, a: unknown, book: unknown) => {
    if (typeof book !== 'number' || !Number.isInteger(book) || book < 1 || book > 66) throw new Error('Invalid book')
    return bible.chapterCounts(db, abbr(a), book)
  })
  ipcMain.handle('bible:books', (_e, a: unknown) => bible.booksIn(db, abbr(a)))
  ipcMain.handle('bible:search', (_e, a: unknown, q: unknown) => {
    if (typeof q !== 'string' || q.length > 100) throw new Error('Invalid search')
    return bible.searchVerses(db, abbr(a), q)
  })

  // ---- Presentations ----
  ipcMain.handle('presentations:list', (_e, q: PresentationListQuery) => {
    if (typeof q?.query !== 'string' || q.query.length > 200 || typeof q.templates !== 'boolean' || typeof q.trashed !== 'boolean') throw new Error('Invalid query')
    return pres.listPresentations(db, q)
  })
  ipcMain.handle('presentations:setGroup', (e, v: unknown, g: unknown) => { operatorOnly(e); pres.setPresentationGroup(db, id(v), g) })
  ipcMain.handle('presentations:reorder', (e, raw: unknown) => { operatorOnly(e); pres.reorderPresentations(db, idList(raw)) })
  ipcMain.handle('presentations:get', (_e, v: unknown) => pres.getPresentation(db, id(v)))
  ipcMain.handle('presentations:create', (e, raw: unknown) => {
    operatorOnly(e)
    const p = parsePresentationInput(raw)
    if (!p.ok) throw new Error(p.error)
    return pres.createPresentation(db, p.value)
  })
  ipcMain.handle('presentations:save', (e, v: unknown, raw: unknown) => {
    operatorOnly(e)
    const p = parsePresentationInput(raw)
    if (!p.ok) throw new Error(p.error)
    return pres.savePresentation(db, id(v), p.value)
  })
  ipcMain.handle('presentations:duplicate', (e, v: unknown, o: { title?: unknown; asTemplate?: unknown } | undefined) => {
    operatorOnly(e)
    const title = typeof o?.title === 'string' && o.title.trim() && o.title.length <= 120 ? o.title.trim() : undefined
    return pres.duplicatePresentation(db, id(v), { title, asTemplate: typeof o?.asTemplate === 'boolean' ? o.asTemplate : undefined })
  })
  ipcMain.handle('presentations:delete', (e, v: unknown) => { operatorOnly(e); pres.deletePresentation(db, id(v)) })
  ipcMain.handle('presentations:restore', (e, v: unknown) => { operatorOnly(e); pres.restorePresentation(db, id(v)) })
  ipcMain.handle('presentations:purge', (e, v: unknown) => { operatorOnly(e); return pres.purgePresentation(db, id(v)) })

  // ---- Overlays (timers, messages, props) ----
  ipcMain.handle('overlay:state', (e) => {
    // Round 224: a screen that opens during a rehearsal gets what the others have: no practised messages.
    const live = engine.get()
    return !live.rehearsal || windows.isOperator(e.sender) || (live.stageToo && windows.isStage(e.sender)) ? overlay.get() : hiddenFromAudience(overlay.get())
  })
  ipcMain.handle('overlay:cmd', (e, raw: unknown) => {
    operatorOnly(e)
    const c = parseOverlayCommand(raw)
    if (!c) throw new Error('Invalid overlay command')
    return overlay.dispatch(c)
  })

  // ---- Stage display ----
  ipcMain.handle('output2:open', (e) => { operatorOnly(e); ctx.license.require('secondScreen'); return windows.openOutput2() })
  ipcMain.handle('output2:close', (e) => { operatorOnly(e); return windows.closeOutput2() })
  ipcMain.handle('output2:status', () => windows.output2Status())
  ipcMain.handle('output2:setFullscreen', (e, on: unknown) => {
    operatorOnly(e)
    if (typeof on !== 'boolean') throw new Error('Invalid request')
    return windows.setOutput2Fullscreen(on)
  })
  // Esc on the second screen leaves full screen (it never closes it or changes what is shown).
  ipcMain.handle('output2:requestWindowed', (e) => {
    if (!windows.isOutput2(e.sender)) throw new Error('Not permitted')
    return windows.setOutput2Fullscreen(false)
  })
  // ---- Extra outputs (round 190) ----
  const extraId = (v: unknown): string => { if (typeof v !== 'string' || !/^[a-z0-9]{1,24}$/.test(v)) throw new Error('Invalid request'); return v }
  ipcMain.handle('extra:open', (e, v: unknown) => { operatorOnly(e); ctx.license.require('extraOutputs'); return windows.openExtra(extraId(v)) })
  ipcMain.handle('extra:close', (e, v: unknown) => { operatorOnly(e); return windows.closeExtra(extraId(v)) })
  ipcMain.handle('extra:status', () => windows.extraStatus())
  ipcMain.handle('extra:setFullscreen', (e, v: unknown, on: unknown) => {
    operatorOnly(e)
    if (typeof on !== 'boolean') throw new Error('Invalid request')
    return windows.setExtraFullscreen(extraId(v), on)
  })
  // Esc on an extra output leaves full screen, on that output only.
  ipcMain.handle('extra:requestWindowed', (e) => {
    const own = windows.extraOf(e.sender)
    if (!own) throw new Error('Not permitted')
    windows.setExtraFullscreen(own, false)
  })
  // Round 163: which built-in motion loops have their seamless video (id → file name, served at media://loop-video/<file>).
  // Asked by the screens, so not operator-only; it holds only the app's own loop ids and file names.
  ipcMain.handle('motion:loopVideos', () => ctx.loopVideos?.list() ?? {})
  ipcMain.handle('screens:identify', (e, role: unknown) => {
    operatorOnly(e)
    if (role !== 'audience' && role !== 'stage' && role !== 'output2' && role !== 'all') throw new Error('Invalid request')
    return windows.identify(role)
  })
  ipcMain.handle('stage:open', (e) => { operatorOnly(e); return windows.openStage() })
  ipcMain.handle('stage:close', (e) => { operatorOnly(e); return windows.closeStage() })
  ipcMain.handle('stage:status', () => windows.stageStatus())
  ipcMain.handle('stage:setFullscreen', (e, on: unknown) => {
    operatorOnly(e)
    if (typeof on !== 'boolean') throw new Error('Invalid request')
    return windows.setStageFullscreen(on)
  })
  // Esc on the stage screen leaves full screen only; it never changes what the audience sees.
  ipcMain.handle('stage:requestWindowed', (e) => {
    if (!windows.isStage(e.sender)) throw new Error('Not permitted')
    return windows.setStageFullscreen(false)
  })
  ipcMain.handle('stage:setFeed', (e, raw: unknown) => {
    operatorOnly(e)
    const f = parseStageFeed(raw)
    if (!f) throw new Error('Invalid stage information')
    feed = f
    ctx.onFeed(f)
    windows.sendToStage('stage:feed', f)
  })
  ipcMain.handle('stage:getFeed', () => feed)

  // ---- Macros and looks (their definitions are saved through settings:set; these run them) ----
  ipcMain.handle('macros:run', (e, macroId: unknown) => {
    operatorOnly(e)
    ctx.license.require('automation')
    if (typeof macroId !== 'string' || macroId.length === 0 || macroId.length > 64) throw new Error('Invalid macro')
    return macros.run(macroId)
  })
  ipcMain.handle('macros:cancel', (e) => { operatorOnly(e); macros.cancelAll() })
  // Round 56: try a lighting scene from Settings (macros run them during the service).
  ipcMain.handle('dmx:status', () => ctx.dmx?.status() ?? { on: false, scene: null, fading: false, error: null })
  ipcMain.handle('dmx:run', (e, sceneId: unknown, fadeMs: unknown) => {
    operatorOnly(e)
    ctx.license.require('automation')
    if (typeof sceneId !== 'string' || !/^[a-z0-9_-]{1,40}$/.test(sceneId) || typeof fadeMs !== 'number' || !Number.isFinite(fadeMs)) throw new Error('Invalid request')
    if (!ctx.dmx) throw new Error('Lighting is not available.')
    ctx.dmx.run(sceneId, fadeMs)
    return ctx.dmx.status()
  })
  // Round 58: vMix over its Web API. The password stays in the main process; the screen only learns whether one is saved.
  const vmixLink = (): VmixLink => { if (!ctx.vmix) throw new Error('vMix is not available.'); return ctx.vmix.link }
  // Round 61: countdown designs as files.
  ipcMain.handle('countdownFile:export', (e, design: unknown) => { operatorOnly(e); return exchange.exportCountdownDesign(db, dirs, win(), design, settings.get('motionDesigns') ?? [], ctx.fonts, exchange.askingShrinker(win(), findFfmpeg(settings.get('stream').ffmpegPath))) })
  ipcMain.handle('export:cancelShrink', (e) => { operatorOnly(e); return exchange.cancelShrink() })
  ipcMain.handle('countdownFile:exportPack', (e, designs: unknown) => { operatorOnly(e); return exchange.exportCountdownPack(db, dirs, win(), Array.isArray(designs) ? designs : [], settings.get('motionDesigns') ?? [], ctx.fonts, exchange.askingShrinker(win(), findFfmpeg(settings.get('stream').ffmpegPath))) })
  ipcMain.handle('countdownFile:import', (e) => { operatorOnly(e); return exchange.importCountdownDesign(db, dirs, win(), converter(), ctx.fonts) })
  ipcMain.handle('vmix:state', () => ctx.vmix?.link.state() ?? null)
  ipcMain.handle('vmix:passwordInfo', () => ({ hasPassword: ctx.vmix?.password.has() ?? false, canBeStored: ctx.vmix?.password.persistent ?? false }))
  ipcMain.handle('vmix:setPassword', (e, pw: unknown) => {
    operatorOnly(e)
    if (!ctx.vmix) throw new Error('vMix is not available.')
    if (pw === null || pw === '') ctx.vmix.password.clear()
    else if (typeof pw === 'string' && pw.length <= 200 && !/[\r\n]/.test(pw)) ctx.vmix.password.set(pw)
    else throw new Error('That password cannot be used.')
    ctx.vmix.link.apply()
    return { hasPassword: ctx.vmix.password.has(), canBeStored: ctx.vmix.password.persistent }
  })
  ipcMain.handle('vmix:run', async (e, action: unknown) => {
    operatorOnly(e)
    if (!isVmixAction(action)) throw new Error('Invalid request')
    return vmixLink().run(action)
  })
  ipcMain.handle('vmix:addInput', async (e) => { operatorOnly(e); return vmixLink().addInput() })
  ipcMain.handle('vmix:check', async (e, raw: unknown, pw: unknown) => {
    operatorOnly(e)
    if (!isVmixSettings(raw)) throw new Error('Check the vMix address and port.')
    const password = typeof pw === 'string' && pw.length <= 200 ? pw : (ctx.vmix?.password.get() ?? '')
    return vmixLink().check(raw, password)
  })
  // Round 59: OBS over obs-websocket. The same rules as vMix: the password never comes back to the screen.
  const obsLink = (): ObsLink => { if (!ctx.obs) throw new Error('OBS is not available.'); return ctx.obs.link }
  ipcMain.handle('obs:state', () => ctx.obs?.link.state() ?? null)
  ipcMain.handle('obs:passwordInfo', () => ({ hasPassword: ctx.obs?.password.has() ?? false, canBeStored: ctx.obs?.password.persistent ?? false }))
  ipcMain.handle('obs:setPassword', (e, pw: unknown) => {
    operatorOnly(e)
    if (!ctx.obs) throw new Error('OBS is not available.')
    if (pw === null || pw === '') ctx.obs.password.clear()
    else if (typeof pw === 'string' && pw.length <= 200 && !/[\r\n]/.test(pw)) ctx.obs.password.set(pw)
    else throw new Error('That password cannot be used.')
    ctx.obs.link.apply()
    return { hasPassword: ctx.obs.password.has(), canBeStored: ctx.obs.password.persistent }
  })
  ipcMain.handle('obs:run', async (e, raw: unknown) => {
    operatorOnly(e)
    const c = parseObsCommand(raw)
    if (!c) throw new Error('Invalid request')
    return obsLink().run(c)
  })
  ipcMain.handle('obs:addSource', async (e) => { operatorOnly(e); return obsLink().addSource() })
  ipcMain.handle('obs:check', async (e, raw: unknown, pw: unknown) => {
    operatorOnly(e)
    if (!isObsSettings(raw)) throw new Error('Check the OBS address and port.')
    const password = typeof pw === 'string' && pw.length <= 200 ? pw : (ctx.obs?.password.get() ?? '')
    return obsLink().check(raw, password)
  })
  ipcMain.handle('macros:applyLook', (e, lookId: unknown) => {
    operatorOnly(e)
    ctx.license.require('automation')
    if (typeof lookId !== 'string' || lookId.length === 0 || lookId.length > 64) throw new Error('Invalid look')
    return macros.runActions([{ type: 'look', lookId }])
  })

  // ---- Audio bin ----
  ipcMain.handle('audio:state', () => audio.get())
  ipcMain.handle('audio:request', (e, raw: unknown) => {
    operatorOnly(e)
    const r = parseAudioRequest(raw)
    if (!r) throw new Error('Invalid audio request')
    return audio.request(r)
  })
  ipcMain.handle('audio:report', (e, raw: unknown) => {
    operatorOnly(e) // only the player in the operator window reports
    const r = parseAudioPlayerReport(raw)
    if (!r) throw new Error('Invalid audio report')
    audio.fromPlayer(r)
  })

  // ---- Streaming ----
  // Viewer chat: the key goes in, never out.
  ipcMain.handle('viewerChat:state', () => ctx.viewerChat.chat.state())
  ipcMain.handle('viewerChat:clear', (e) => { operatorOnly(e); ctx.viewerChat.chat.clear() })
  ipcMain.handle('viewerChat:keyInfo', () => ({ hasKey: ctx.viewerChat.key.has(), persistent: ctx.viewerChat.key.persistent }))
  ipcMain.handle('viewerChat:setKey', (e, key: unknown) => {
    operatorOnly(e)
    if (key === null || key === '') ctx.viewerChat.key.clear()
    else if (typeof key === 'string' && /^[A-Za-z0-9_-]{20,80}$/.test(key.trim())) ctx.viewerChat.key.set(key.trim())
    else throw new Error('That does not look like a YouTube API key (it starts with AIza and has about 39 letters and numbers).')
    ctx.viewerChat.chat.apply()
    return { hasKey: ctx.viewerChat.key.has(), persistent: ctx.viewerChat.key.persistent }
  })
  // Round 56: the Facebook Page access token, checked with Facebook before it is kept.
  ipcMain.handle('viewerChat:facebookInfo', () => ({ hasKey: ctx.viewerChat.facebook?.has() ?? false, persistent: ctx.viewerChat.facebook?.persistent ?? false }))
  ipcMain.handle('viewerChat:setFacebookToken', async (e, token: unknown) => {
    operatorOnly(e)
    const store = ctx.viewerChat.facebook
    if (!store) throw new Error('Facebook comments are not available.')
    let page = ''
    if (token === null || token === '') store.clear()
    else if (typeof token === 'string') { page = await ctx.viewerChat.chat.checkFacebookToken(token.trim()); store.set(token.trim()) }
    else throw new Error('Invalid request')
    ctx.viewerChat.chat.apply()
    return { hasKey: store.has(), persistent: store.persistent, page }
  })
  // Round 57: the church's Twitch app, only for the viewer count (checked with Twitch before it is kept).
  ipcMain.handle('viewerChat:twitchInfo', () => ({ hasKey: ctx.viewerChat.twitch?.has() ?? false, persistent: ctx.viewerChat.twitch?.persistent ?? false }))
  ipcMain.handle('viewerChat:setTwitchApp', async (e, app: unknown) => {
    operatorOnly(e)
    const store = ctx.viewerChat.twitch
    if (!store) throw new Error('Twitch viewer counts are not available.')
    if (app === null || app === '') store.clear()
    else if (typeof app === 'string' && app.length <= 100) { const v = app.trim(); await ctx.viewerChat.chat.checkTwitchApp(v); store.set(v) }
    else throw new Error('Invalid request')
    ctx.viewerChat.chat.apply()
    return { hasKey: store.has(), persistent: store.persistent }
  })
  ipcMain.handle('fonts:list', () => ctx.fonts.list())
  // Round 64: the operator's own font files. The file is chosen here (its path never goes to the page); the page then gives its
  // name, weight, style and the licence tick.
  const ownFontPicks = new Map<string, string>()
  /** Round 66: a font collection may be larger than one font; the font taken out of it must still fit in 5 MB. */
  const COLLECTION_MAX = 40_000_000
  ipcMain.handle('fonts:pickOwn', async (e) => {
    operatorOnly(e)
    const r = await dialog.showOpenDialog(win(), { title: 'Add a font file', properties: ['openFile'], filters: [{ name: 'Fonts', extensions: ['ttf', 'otf', 'woff', 'woff2', 'ttc', 'otc'] }] })
    if (r.canceled || !r.filePaths[0]) return null
    const path = r.filePaths[0]
    const st = await fs.stat(path)
    const token = randomUUID()
    ownFontPicks.clear(); ownFontPicks.set(token, path)
    // Round 65: the name, weight and style written in the font itself; the file name is only the fallback.
    const clean = (f: string): string => f.replace(/[^\p{L}\p{N} ._\-&()+]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 80)
    const bytes = st.size <= COLLECTION_MAX ? await fs.readFile(path) : null
    // Round 66: a collection (.ttc / .otc) holds several fonts: the operator picks one, which is then added as a font of its own.
    const faces = bytes ? readCollectionMeta(bytes).map((m) => ({ index: m.index, family: clean(m.family), weight: m.weight, style: m.style, fullName: m.fullName })).filter((f) => f.family) : []
    if (faces.length) return { token, fileName: basename(path), size: st.size, guess: { family: faces[0].family, weight: faces[0].weight, style: faces[0].style }, from: 'file' as const, faces }
    const meta = bytes && st.size <= 5_000_000 ? readFontMeta(bytes) : null
    const family = meta ? clean(meta.family) : ''
    const guess = meta && family ? { family, weight: meta.weight, style: meta.style } : guessFontFace(basename(path))
    return { token, fileName: basename(path), size: st.size, guess, from: meta && family ? 'file' as const : 'name' as const }
  })
  ipcMain.handle('fonts:addOwn', async (e, token: unknown, o: unknown) => {
    operatorOnly(e)
    const path = typeof token === 'string' ? ownFontPicks.get(token) : undefined
    if (!path) throw new Error('Choose the font file again.')
    const f = (typeof o === 'object' && o !== null ? o : {}) as Record<string, unknown>
    const st = await fs.stat(path)
    let bytes: Buffer
    if (typeof f.index === 'number') {
      // Round 66: one font out of a collection.
      if (st.size > COLLECTION_MAX) throw new Error(`This font collection is larger than ${COLLECTION_MAX / 1_000_000} MB.`)
      const one = Number.isInteger(f.index) ? extractFromCollection(await fs.readFile(path), f.index) : null
      if (!one) throw new Error('That font could not be taken out of the collection.')
      bytes = one.bytes
    } else {
      if (st.size > 5_000_000) throw new Error('This font file is larger than 5 MB.')
      bytes = await fs.readFile(path)
    }
    if (bytes.length > 5_000_000) throw new Error('This font is larger than 5 MB.')
    const face = await ctx.fonts.addOwn({ family: String(f.family ?? ''), weight: Number(f.weight), style: f.style === 'italic' ? 'italic' : 'normal', bytes, share: f.share === true })
    // Round 67: several fonts can be taken out of one collection, one call each, so a collection keeps its pick until the next file.
    if (typeof f.index !== 'number') ownFontPicks.delete(token as string)
    return face
  })
  ipcMain.handle('fonts:removeOwn', (e, file: unknown) => { operatorOnly(e); return typeof file === 'string' ? ctx.fonts.removeOwn(file) : false })
  ipcMain.handle('ptz:command', async (e, raw: unknown) => {
    operatorOnly(e)
    ctx.license.require('ptz')
    const cmd = parsePtzCommand(raw)
    if (!cmd) throw new Error('Invalid camera movement')
    await ptz.run(cmd)
  })
  ipcMain.handle('stream:status', () => stream.controller.get())
  ipcMain.handle('stream:start', async (e) => { operatorOnly(e); await stream.start() })
  ipcMain.handle('stream:stop', (e) => { operatorOnly(e); stream.stop() })
  // The key goes in, never out: the window only learns whether one is saved.
  ipcMain.handle('stream:keyInfo', () => ({ hasKey: secrets.has(), persistent: secrets.persistent }))
  ipcMain.handle('stream:setKey', (e, key: unknown) => {
    operatorOnly(e)
    if (key === null || key === '') secrets.clear()
    else if (isValidStreamKey(key)) secrets.set(key)
    else throw new Error('A stream key cannot contain spaces or quotes.')
    return { hasKey: secrets.has(), persistent: secrets.persistent }
  })
  // Keys of the extra destinations: the same rule, in only.
  ipcMain.handle('stream:extraKeys', () => extraKeys.saved())
  ipcMain.handle('stream:setExtraKey', (e, id: unknown, key: unknown) => {
    operatorOnly(e)
    if (!isDestinationId(id)) throw new Error('Invalid destination')
    if (key === null || key === '') extraKeys.set(id, null)
    else if (isValidStreamKey(key)) extraKeys.set(id, key)
    else throw new Error('A stream key cannot contain spaces or quotes.')
    return extraKeys.saved()
  })
  ipcMain.handle('stream:ffmpeg', () => { const p = findFfmpeg(settings.get('stream').ffmpegPath); return { found: p !== null, path: p } })
  ipcMain.handle('stream:audioDevices', async (e) => {
    operatorOnly(e)
    return network.soundDevices(true)
  })
  // Round 163: the microphones / sound inputs with their own names, for the operator's picker. `fresh` lists them again (a device
  // was plugged in or out); otherwise a list from the last 30 seconds is reused (listing starts a short ffmpeg run).
  ipcMain.handle('stream:audioInputs', async (e, fresh: unknown) => {
    operatorOnly(e)
    return network.soundInputs(fresh === true)
  })
  // Round 164: listen to one input for a few seconds (levels come back as 'stream:inputLevel'); the stream keeps its own input.
  ipcMain.handle('stream:testInput', (e, device: unknown) => {
    operatorOnly(e)
    if (typeof device !== 'string' || !device || device.length > 200 || /[\u0000-\u001f\u007f"]/.test(device)) return { ok: false, message: 'Not a sound input.' }
    return ctx.inputTest?.start(device) ?? { ok: false, message: 'Not available.' }
  })
  ipcMain.handle('stream:stopTestInput', (e) => { operatorOnly(e); ctx.inputTest?.stop() })

  // ---- Slide list for the phone remote (published by the operator window) ----
  ipcMain.handle('remote:setOutline', (e, raw: unknown) => {
    operatorOnly(e)
    const slides = parseOutline(raw, isSlideLook)
    if (!slides) throw new Error('Invalid slide list')
    network.setOutline(slides)
  })
  ipcMain.handle('remote:setNav', (e, raw: unknown) => { // round 158
    operatorOnly(e)
    if (!isRemoteNavInfo(raw)) throw new Error('Invalid navigation')
    network.setNav(raw)
  })
  ipcMain.handle('remote:setService', (e, raw: unknown) => {
    operatorOnly(e)
    if (!isRemoteServiceInput(raw)) throw new Error('Invalid service clock')
    network.setService({ name: raw.name, startsAt: raw.startsAt, startedAt: raw.startedAt, endedAt: raw.endedAt, ...(raw.item ? { item: { title: raw.item.title, totalMs: raw.item.totalMs, spentMs: raw.item.spentMs, since: raw.item.since } } : {}) })
  })

  // ---- System check (takes about 15 seconds: it encodes a few seconds of test picture) ----
  ipcMain.handle('selfCheck:run', (e) => { operatorOnly(e); return ctx.selfCheck() })

  // ---- Recording ----
  ipcMain.handle('record:status', () => record.controller.get())
  ipcMain.handle('record:start', async (e) => { operatorOnly(e); await record.start() })
  ipcMain.handle('record:stop', (e) => { operatorOnly(e); record.stop() })
  ipcMain.handle('record:defaultFolder', () => record.defaultFolder())
  // Reveals only the file LeurCast itself recorded; the window cannot ask for any other path.
  ipcMain.handle('record:reveal', (e) => {
    operatorOnly(e)
    const file = record.controller.get().file
    if (!file || !existsSync(file)) throw new Error('There is no recording to show yet.')
    shell.showItemInFolder(file)
  })
  ipcMain.handle('record:chooseFolder', async (e) => {
    operatorOnly(e)
    const owner = BrowserWindow.fromWebContents(e.sender)
    const r = await (owner ? dialog.showOpenDialog(owner, { properties: ['openDirectory', 'createDirectory'], defaultPath: record.defaultFolder() }) : dialog.showOpenDialog({ properties: ['openDirectory', 'createDirectory'], defaultPath: record.defaultFolder() }))
    return r.canceled || r.filePaths.length === 0 ? null : r.filePaths[0]
  })

  // ---- Lip sync (round 178). The window never names a file: it is the last recording, or one chosen in the dialog.
  let checked: import('./lipCheck').LipCheckResult | null = null
  ipcMain.handle('sync:status', (e) => { operatorOnly(e); return ctx.sync.status() })
  ipcMain.handle('sync:check', async (e, last: unknown) => {
    operatorOnly(e)
    let file = last === true ? record.controller.get().file : null
    if (last === true && (!file || !existsSync(file))) throw new Error('There is no recording since LeurCast started. Choose the file instead.')
    if (!file) {
      const r = await dialog.showOpenDialog(win(), { title: 'Choose a video of someone speaking', defaultPath: record.defaultFolder(), properties: ['openFile'], filters: [{ name: 'Videos', extensions: ['mkv', 'mp4', 'mov', 'm4v', 'webm', 'avi', 'ts', 'mts', 'wmv'] }] })
      if (r.canceled || !r.filePaths[0]) return null
      file = r.filePaths[0]
    }
    checked = null
    return (checked = await ctx.sync.check.check(file))
  })
  ipcMain.handle('sync:cancel', (e) => { operatorOnly(e); ctx.sync.check.cancel() })
  ipcMain.handle('sync:fix', async (e) => {
    operatorOnly(e)
    if (!checked?.found) throw new Error('Check a file first.')
    return basename(await ctx.sync.check.fix(checked.file, checked.ms))
  })

  // ---- Chat with phones, and quick overlays (operator window only) ----
  ipcMain.handle('chat:state', (e) => { operatorOnly(e); return ctx.chat.snapshot() })
  ipcMain.handle('chat:send', (e, text: unknown) => { operatorOnly(e); if (typeof text !== 'string') throw new Error('Type a message first.'); return ctx.chat.fromOperator(text) })
  ipcMain.handle('chat:markRead', (e) => { operatorOnly(e); ctx.chat.markRead() })
  ipcMain.handle('chat:clear', (e) => { operatorOnly(e); ctx.chat.clear() })

  // ---- Network (phone remote and browser sources) ----
  ipcMain.handle('network:info', () => network.info())
  ipcMain.handle('network:regeneratePin', (e) => { operatorOnly(e); network.regeneratePin(); return network.info() })
  ipcMain.handle('network:regenerateKey', (e) => { operatorOnly(e); network.regenerateOutputKey(); return network.info() })
  // Round 52: the Control API (Pro). The key is shown only to the operator window.
  ipcMain.handle('network:control', (e) => { operatorOnly(e); return network.controlInfo() })
  // Round 154: the technician desk: the operator answers a computer's pairing question, sees who is waiting, removes a computer.
  ipcMain.handle('network:deskAsks', (e) => { operatorOnly(e); return network.desk.waiting() })
  ipcMain.handle('network:deskAnswer', (e, id: unknown, allow: unknown) => { operatorOnly(e); if (typeof id !== 'string' || typeof allow !== 'boolean') throw new Error('Invalid request'); return network.answerDesk(id, allow) })
  ipcMain.handle('network:deskRemove', (e, id: unknown) => { operatorOnly(e); if (!isDeskDeviceId(id)) throw new Error('Invalid request'); network.removeDeskDevice(id); return network.info() })
  ipcMain.handle('network:regenerateControlKey', async (e) => { operatorOnly(e); network.regenerateControlKey(); await network.apply(); return network.controlInfo() })
  // Round 85: whether Windows Firewall lets phones in, and the one-click fix (Windows asks for an administrator's permission).
  const firewall = new Firewall({ exe: process.execPath, port: () => network.info().port })
  ipcMain.handle('network:firewall', (e, fresh: unknown) => { operatorOnly(e); return firewall.check(fresh === true) })
  // Round 87: Remote › Check the connection: why a phone cannot reach this computer, with the phone's address if typed.
  const netCheck = new NetCheck({ firewall, server: () => network.serverStatus(), address: () => network.info().addresses[0] ?? null })
  let lastCheck: NetCheckReport | null = null
  ipcMain.handle('network:check', async (e, phone: unknown) => {
    operatorOnly(e)
    lastCheck = await netCheck.run(typeof phone === 'string' ? phone.slice(0, 40) : null)
    log('info', `Connection check: ${lastCheck.findings.filter((f) => f.level === 'bad' || f.level === 'warn').map((f) => f.id).join(', ') || 'nothing wrong found'}${lastCheck.raw.phone ? ` (phone ${lastCheck.raw.phone.ping ? 'answers' : 'does not answer'})` : ''}`)
    return lastCheck
  })
  // Round 149 (user: "Phone Remote works when the Wi-Fi has 2.4 GHz but not on a 5 GHz-only Wi-Fi"): when this computer moves to
  // another network (another Wi-Fi name or band, a cable), its address and Windows' view of the network can change: the QR code
  // then names another address, and a network Windows has not seen before is "Public". The change is written to the log with the
  // new address, the Wi-Fi band, and the connection check's findings, at once (not when someone next opens Remote).
  let netSig = ''
  const netWatch = setInterval(() => {
    const info = network.info()
    const sig = info.running ? `${info.addresses[0] ?? ''}:${info.port}` : ''
    if (sig === netSig) return
    const first = netSig === ''
    netSig = sig
    if (!sig) return
    void netCheck.run(null).then((r) => {
      lastCheck = r
      const wifi = r.raw.win?.wifi
      const bad = r.findings.filter((f) => f.level === 'bad' || f.level === 'warn')
      log(bad.length ? 'warn' : 'info', `${first ? 'Phone remote' : 'Network changed: phone remote'} at http://${info.addresses[0]}:${info.port}${wifi ? ` (Wi-Fi ${wifiLine(wifi)})` : ''}; connection check: ${bad.map((f) => f.id).join(', ') || 'nothing wrong found'}`)
      for (const f of bad) log('warn', `Connection check: ${f.text}`)
    }).catch(() => {})
  }, 15_000)
  netWatch.unref?.()
  ipcMain.handle('network:fix', async (e, id: unknown) => {
    operatorOnly(e)
    if (id !== 'firewall' && id !== 'inboundRules' && id !== 'private') throw new Error('Unknown fix.')
    await netCheck.fix(id, lastCheck?.raw ?? null)
    log('info', `Connection fix applied: ${id}`)
    lastCheck = await netCheck.run(lastCheck?.raw.phone?.ip ?? null)
    return lastCheck
  })
  ipcMain.handle('network:allowFirewall', async (e) => {
    operatorOnly(e)
    const r = await firewall.allow()
    log('info', `Windows Firewall rule for phones added (now: ${r.status})`)
    return r
  })
}

function unwrapSong<T>(r: { ok: true; song: T } | { ok: false; error: string }): T {
  if (!r.ok) throw new Error(r.error)
  return r.song
}
