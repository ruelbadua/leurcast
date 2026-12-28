import { plainMessage } from '@shared/plainError'
import type { WallOpen, WallShot } from '@shared/cameraWall'
import type { GpuSample, SystemInfo } from '@shared/systemInfo'
import type { SongCheckResult, SongFixResult } from '@shared/songCheck'
import type { StreamProgramCommand, StreamProgramState } from '@shared/streamProgram'
import type { CustomCountdownDesign } from '@shared/countdownCustom'
import type { MotionDesign } from '@shared/motionDesigns'
import type { MediaMarker } from '@shared/markers'
import type { VideoInfo } from '@shared/smoothVideo'
import type { ContactRequest } from '@shared/contact'
import type { Hardware, PerfSample } from '@shared/performance'
import type { DeskPairRequest } from '@shared/desk'
import type { UpdateState } from '@shared/updates'
import type { LicenseState } from '@shared/license'
import type { AppInfo, StorageUse } from '@shared/appInfo'
import type { LocalListing } from '@shared/localFiles'
import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type {
  AudienceStatus, DisplayEvent, DisplayInfo, DuplicateMatch, DuplicateQuery, LiveCommand, LiveState, Settings,
  OverlayCommand, OverlayState, StageFeed, BibleHit, BibleImportMeta, BibleImportPreview, BiblePassage, BibleTranslation, ImportPreview, ImportResult, PresentationFull, PresentationInput, PresentationListQuery, PresentationSummary, MediaAsset, MediaCommand, MediaType, MediaImportResult, MissingMedia, MediaSmoothResult, MediaListQuery, MediaMeta, MediaReport, MediaState, MediaUsage, Theme, ThemeData, ItemPatch, NewItem, PlaylistFull, PlaylistImportPreview, PlaylistImportResult, PlaylistPackagePreview, PlaylistPackageResult, RecentItem, SampleResult, TransferOutcome, PlaylistMeta, PlaylistSummary, SongFull, SongInput, SongListQuery, SongSummary
} from '@shared/types'
import type { AudioBinState, AudioPlayerReport, AudioRequest } from '@shared/audioBin'
import type { RunResult } from '@shared/macros'
import type { LayeredSlides, PptxImportOptions, PptxImportResult, PptxStartResult, SlideRenderer } from '@shared/importSlides'
import type { PcoImportResult, PcoPlan, PcoPreview, PcoReply, PcoServiceType, PcoStatus } from '@shared/planningCenter'
import type { ReadResult } from '@shared/lyricsImport'
import type { LyricsOptions, LyricsPage, SearchEngine } from '@shared/lyricsSearch'
import type { VmixAction, VmixSettings, VmixState } from '@shared/vmix'
import type { ObsCommand, ObsSettings, ObsState } from '@shared/obs'
import type { PexelsKind, PexelsPage, PexelsReply, PexelsSaveResult, PexelsStatus } from '@shared/pexels'
import type { BackupModule, BackupPreview, BackupResult, RestoreResult } from '@shared/backup'
import type { AutoBackupFile, AutoBackupStatus } from '@shared/autoBackup'
import type { CleanupStatus, CleanupSummary } from '@shared/storageCleanup'
import type { NetworkInfo, OutlineSlide } from '@shared/remote'
import type { FirewallReport } from '@shared/firewall'
import type { FixId, NetCheckReport } from '@shared/netcheck'
import type { ControlInfo } from '@shared/controlApi'
import type { ChatMessage } from '@shared/chat'
import type { RecordStatus } from '@shared/record'
import type { CheckItem } from '@shared/selfCheck'
import type { StreamStatus } from '@shared/stream'
import type { UsageReport } from '@shared/ccli'
import type { RunSheetOptions } from '@shared/runSheet'
import type { ChordChartOptions } from '@shared/chordChart'
import type { PtzCommand } from '@shared/ptz'
import type { FontFile } from '@shared/fonts'
import type { SermonNotes } from '@shared/sermonNotes'
import type { ViewerChatState } from '@shared/viewerChat'
import type { RecoveryOffer } from '@shared/session'
import type { WebControlCommand, WebControlResult, WebSnapshot } from '@shared/webControl'

/** Round 203: every answer of the main process comes through here, so an error reads as a sentence everywhere. */
const invoke = (channel: string, ...args: unknown[]): Promise<any> => // eslint-disable-line @typescript-eslint/no-explicit-any
  ipcRenderer.invoke(channel, ...args).catch((e: unknown) => { throw new Error(plainMessage(e instanceof Error ? e.message : String(e))) })

const on = <T>(channel: string, cb: (v: T) => void): (() => void) => {
  const h = (_e: unknown, v: T): void => cb(v)
  ipcRenderer.on(channel, h)
  return () => ipcRenderer.removeListener(channel, h)
}

const api = {
  live: {
    get: (): Promise<LiveState> => invoke('live:get'),
    dispatch: (c: LiveCommand): Promise<LiveState> => invoke('live:dispatch', c),
    setRehearsal: (on: boolean, stageToo?: boolean): Promise<LiveState> => invoke('live:rehearsal', on, stageToo),
    onState: (cb: (s: LiveState) => void) => on<LiveState>('live:state', cb)
  },
  /** Round 142: the stream's own content ("Send to stream", Follow audience). */
  streamProgram: {
    get: (): Promise<StreamProgramState> => invoke('streamProgram:get'),
    dispatch: (c: StreamProgramCommand): Promise<StreamProgramState> => invoke('streamProgram:dispatch', c),
    onState: (cb: (s: StreamProgramState) => void) => on<StreamProgramState>('streamProgram:state', cb)
  },
  settings: {
    get: (): Promise<Settings> => invoke('settings:get'),
    set: (key: keyof Settings, value: unknown): Promise<Settings> => invoke('settings:set', key, value),
    onChanged: (cb: (s: Settings) => void) => on<Settings>('settings:changed', cb)
  },
  web: {
    /** Clicks, scrolling, keys, reload, back, sound and video play/pause on the web page live on the audience screens. */
    control: (c: WebControlCommand): Promise<WebControlResult> => invoke('web:control', c),
    /** Round 196: Next / Previous on a live web slide show: whether it turned, or has no further page. */
    turn: (dir: 1 | -1): Promise<{ result: 'turned' | 'end' | 'maybe'; message?: string }> => invoke('web:turn', dir),
    /** A picture of that page as the audience sees it (null when no web page is live). */
    snapshot: (large = false): Promise<WebSnapshot | null> => invoke('web:snapshot', large ? 1600 : 960),
    /** Sound for web pages in this window's own previews (off unless turned on). */
    previewSound: (on: boolean): Promise<void> => invoke('web:previewSound', on),
    /** Round 222: from an audience screen: the web presentation in this frame is kept open out of sight, or on screen again. */
    aside: (name: string, on: boolean): void => ipcRenderer.send('web:aside', name, on),
    // Round 86: the live page's sound state, shared with the phone remote.
    muted: (): Promise<boolean> => invoke('web:muted'),
    onMuted: (cb: (muted: boolean) => void): (() => void) => on<boolean>('web:mutedChanged', cb),
    /** Round 195: the live web page as the audience screen shows it (stage and extra outputs): pictures, or why there is none. */
    follow: (cb: (p: { jpeg: Uint8Array } | 'wait' | 'none') => void): (() => void) => {
      const off = on<{ jpeg: Uint8Array } | 'wait' | 'none'>('web:picture', cb)
      ipcRenderer.send('web:follow', true)
      return () => { off(); ipcRenderer.send('web:follow', false) }
    },
    /** Round 102: a web page on a slide did not load, and why. */
    onProblem: (cb: (p: { url: string; message: string }) => void): (() => void) => on<{ url: string; message: string }>('web:problem', cb)
  },
  /** Round 198: only for the hidden window behind the technician desk's camera pictures (main/cameraWall.ts). */
  cameraWall: {
    onPlan: (cb: (p: { n: number; cams: WallOpen[] }) => void) => { const off = on<{ n: number; cams: WallOpen[] }>('cameraWall:plan', cb); ipcRenderer.send('cameraWall:ready'); return off },
    onPace: (cb: (ms: number) => void) => on<number>('cameraWall:pace', cb),
    done: (n: number): void => ipcRenderer.send('cameraWall:done', n),
    picture: (key: string, jpeg: Uint8Array): void => ipcRenderer.send('cameraWall:picture', key, jpeg),
    failed: (key: string, why: string): void => ipcRenderer.send('cameraWall:failed', key, why),
    /** Round 200: for the operator window: every camera, with the pictures newer than `seen` ("c1.12,c2.7"). */
    shots: (seen: string): Promise<WallShot[]> => invoke('cameraWall:shots', seen)
  },
  system: {
    /** Font families installed on this computer (Windows: from the registry; elsewhere: fontconfig). */
    fonts: (): Promise<string[]> => invoke('system:fonts')
  },
  displays: {
    list: (): Promise<DisplayInfo[]> => invoke('displays:list'),
    identify: (): Promise<void> => invoke('displays:identify'),
    onEvent: (cb: (e: DisplayEvent) => void) => on<DisplayEvent>('display:event', cb)
  },
  songs: {
    list: (q: SongListQuery): Promise<SongSummary[]> => invoke('songs:list', q),
    get: (id: number): Promise<SongFull | null> => invoke('songs:get', id),
    create: (s: SongInput): Promise<SongFull> => invoke('songs:create', s),
    save: (id: number, s: SongInput): Promise<string> => invoke('songs:save', id, s),
    duplicate: (id: number): Promise<SongFull> => invoke('songs:duplicate', id),
    remove: (id: number): Promise<void> => invoke('songs:delete', id),
    restore: (id: number): Promise<void> => invoke('songs:restore', id),
    /** Erases a song that is already in Trash. */
    purge: (id: number): Promise<boolean> => invoke('songs:purge', id),
    /** The same for many songs; answers how many were changed. */
    batch: (op: 'delete' | 'restore' | 'purge', ids: number[]): Promise<number> => invoke('songs:batch', op, ids),
    duplicates: (q: DuplicateQuery): Promise<DuplicateMatch[]> => invoke('songs:duplicates', q),
    /** What the audience sees that it should not (chord lines, repeat notes). Only `fix` changes songs, and `unfix` puts them back. */
    check: (): Promise<SongCheckResult> => invoke('songs:check'),
    fix: (songs: { id: number; updatedAt: string }[]): Promise<SongFixResult> => invoke('songs:fix', songs),
    unfix: (): Promise<SongFixResult> => invoke('songs:unfix')
  },
  about: {
    info: (): Promise<AppInfo> => invoke('app:info'),
    storage: (): Promise<StorageUse> => invoke('app:storage'),
    openLog: (): Promise<void> => invoke('app:openLog'),
    openDataFolder: (): Promise<void> => invoke('app:openDataFolder'),
    openProject: (repo: string, page: 'home' | 'issues' | 'releases'): Promise<void> => invoke('app:openProject', repo, page),
    /** Opens an order or support e-mail to the developer, or LeurCast's or the developer's website. */
    contact: (req: ContactRequest): Promise<void> => invoke('app:contact', req)
  },
  /** A presentation clicker's key, pressed while a screen window (audience, second or stage) has the focus. */
  clicker: (action: 'next' | 'previous' | 'black'): void => ipcRenderer.send('screen:clicker', action),
  quit: {
    onAsk: (cb: (detail: string) => void) => on<string>('app:confirmQuit', cb),
    shown: (): void => ipcRenderer.send('app:quitShown'),
    answer: (yes: boolean): void => ipcRenderer.send('app:quitAnswer', yes === true)
  },
  updates: {
    state: (): Promise<UpdateState> => invoke('updates:state'),
    check: (): Promise<UpdateState> => invoke('updates:check'),
    download: (): Promise<UpdateState> => invoke('updates:download'),
    install: (): Promise<void> => invoke('updates:install'),
    onState: (cb: (s: UpdateState) => void) => on<UpdateState>('updates:state', cb)
  },
  /** Round 47: this computer's licence (Free, trial, Pro or Studio). */
  license: {
    state: (): Promise<LicenseState> => invoke('license:state'),
    requestCode: (name: string): Promise<string> => invoke('license:requestCode', name),
    install: (text: string): Promise<LicenseState> => invoke('license:install', text),
    openFile: (): Promise<LicenseState | null> => invoke('license:openFile'),
    remove: (): Promise<{ state: LicenseState; code: string | null; releasedOnline: boolean }> => invoke('license:remove'),
    activateOnline: (key: string): Promise<LicenseState> => invoke('license:activateOnline', key),
    onState: (cb: (s: LicenseState) => void) => on<LicenseState>('license:state', cb)
  },
  perf: {
    hardware: (): Promise<Hardware> => invoke('perf:hardware'),
    sample: (): Promise<PerfSample> => invoke('perf:sample'),
    /** Round 162: CPU and memory of each LeurCast window and process. */
    processes: (): Promise<import('@shared/processBreakdown').ProcBreakdown> => invoke('perf:processes'),
    system: (fresh = false): Promise<SystemInfo> => invoke('perf:system', fresh),
    gpu: (): Promise<GpuSample | null> => invoke('perf:gpu'),
    /** Round 167: the moving pictures on LeurCast's own stream window, and whether each plays its video or is drawn. */
    streamLoops: (): Promise<import('@shared/loopReport').LoopReport | null> => invoke('perf:streamLoops'),
    setGpu: (on: boolean): Promise<boolean> => invoke('perf:setGpu', on),
    restart: (): Promise<void> => invoke('perf:restart')
  },
  slides: {
    choose: (): Promise<{ kind: 'pptx' | 'pdf' | 'ppt'; name: string } | null> => invoke('slides:choose'),
    renderer: (): Promise<SlideRenderer> => invoke('slides:renderer'),
    pptx: (o: PptxImportOptions): Promise<PptxStartResult> => invoke('slides:pptx', o),
    pptxFinish: (drawn: number[] | LayeredSlides): Promise<PptxImportResult> => invoke('slides:pptxFinish', drawn),
    pdfData: (): Promise<Uint8Array> => invoke('slides:pdfData'),
    personMask: (rgba: Uint8Array, w: number, h: number): Promise<Uint8Array> => invoke('slides:personMask', { rgba, w, h }),
    savePicture: (name: string, bytes: Uint8Array): Promise<{ asset: MediaAsset; duplicate: boolean }> => invoke('slides:savePicture', { name, bytes }),
    pictures: (): Promise<{ assets: (MediaAsset & { nameForSlide: string })[]; problems: string[] } | null> => invoke('slides:pictures')
  },
  // Round 55: Planning Center Services import (Pro). The token is checked and kept in the main process.
  /** Round 181: the browser panel for finding lyrics (Songs). `place`: where it lies on the window, null = out of sight; gives a still picture of it. */
  lyrics: {
    search: (engine: SearchEngine, query: string): Promise<boolean> => invoke('lyrics:search', engine, query),
    go: (where: 'back' | 'forward' | 'reload' | 'stop'): Promise<void> => invoke('lyrics:go', where),
    place: (rect: { x: number; y: number; width: number; height: number } | null, dark: boolean): Promise<string | null> => invoke('lyrics:place', rect, dark),
    selection: (): Promise<string> => invoke('lyrics:selection'),
    copied: (): Promise<string> => invoke('lyrics:copied'),
    /** Round 182: finds the song on the open page; `wait`: read the result that is opened next. */
    read: (): Promise<ReadResult> => invoke('lyrics:read'),
    wait: (on: boolean): Promise<void> => invoke('lyrics:wait', on),
    options: (o: LyricsOptions): Promise<void> => invoke('lyrics:options', o),
    onRead: (cb: (r: ReadResult) => void) => on<ReadResult>('lyrics:read', cb),
    onWaiting: (cb: (on: boolean) => void) => on<boolean>('lyrics:waiting', cb),
    outside: (): Promise<void> => invoke('lyrics:outside'),
    close: (): Promise<void> => invoke('lyrics:close'),
    onPage: (cb: (p: LyricsPage) => void) => on<LyricsPage>('lyrics:page', cb),
    onPicked: (cb: (text: string) => void) => on<string>('lyrics:picked', cb)
  },
  planningCenter: {
    status: (): Promise<PcoStatus> => invoke('pco:status'),
    setToken: (token: { appId: string; secret: string } | null): Promise<PcoReply<PcoStatus & { organisation: string }>> => invoke('pco:setToken', token),
    serviceTypes: (): Promise<PcoReply<PcoServiceType[]>> => invoke('pco:serviceTypes'),
    plans: (serviceTypeId: string): Promise<PcoReply<PcoPlan[]>> => invoke('pco:plans', serviceTypeId),
    preview: (serviceTypeId: string, planId: string): Promise<PcoReply<PcoPreview>> => invoke('pco:preview', serviceTypeId, planId),
    importPlan: (serviceTypeId: string, planId: string): Promise<PcoReply<PcoImportResult>> => invoke('pco:import', serviceTypeId, planId)
  },
  pexels: {
    status: (): Promise<PexelsStatus> => invoke('pexels:status'),
    setKey: (key: string | null): Promise<PexelsStatus> => invoke('pexels:setKey', key),
    search: (req: { kind: PexelsKind; query: string; page: number }): Promise<PexelsReply<PexelsPage>> => invoke('pexels:search', req),
    save: (req: { kind: PexelsKind; id: number }): Promise<PexelsReply<PexelsSaveResult>> => invoke('pexels:save', req),
    openPage: (url: string): Promise<void> => invoke('pexels:openPage', url)
  },
  backup: {
    create: (modules: BackupModule[]): Promise<BackupResult | null> => invoke('backup:create', modules),
    preview: (): Promise<BackupPreview | null> => invoke('backup:preview'),
    restore: (modules: BackupModule[]): Promise<RestoreResult> => invoke('backup:restore', modules),
    // Round 69: automatic backups
    autoStatus: (): Promise<AutoBackupStatus> => invoke('autoBackup:status'),
    autoRunNow: (): Promise<AutoBackupFile | null> => invoke('autoBackup:runNow'),
    autoOpenFolder: (): Promise<void> => invoke('autoBackup:openFolder'),
    autoChooseFolder: (): Promise<string | null> => invoke('autoBackup:chooseFolder'),
    autoCloudFolders: (): Promise<{ label: string; path: string }[]> => invoke('autoBackup:cloudFolders'),
    autoPreview: (name: string): Promise<BackupPreview> => invoke('autoBackup:preview', name),
    onAutoChanged: (cb: () => void): (() => void) => { const h = (): void => cb(); ipcRenderer.on('autoBackup:changed', h); return () => ipcRenderer.removeListener('autoBackup:changed', h) }
  },
  cleanup: {
    status: (): Promise<CleanupStatus> => invoke('cleanup:status'),
    run: (): Promise<CleanupSummary> => invoke('cleanup:run')
  },
  transfer: {
    previewSongs: (): Promise<ImportPreview | null> => invoke('transfer:previewSongs'),
    exportSongs: (ids: number[] | 'all', format: import('@shared/types').SongFileFormat): Promise<TransferOutcome | null> => invoke('transfer:exportSongs', ids, format),
    exportPresentations: (): Promise<TransferOutcome | null> => invoke('transfer:exportPresentations'),
    exportDesigns: (ids: number[], name: string): Promise<TransferOutcome | null> => invoke('transfer:exportDesigns', ids, name),
    importPresentations: (): Promise<{ added: number; existing: number; media: number; warnings: string[] } | null> => invoke('transfer:importPresentations'),
    printPdf: (title: string): Promise<TransferOutcome | null> => invoke('transfer:printPdf', title),
    exportMedia: (types: MediaType[]): Promise<TransferOutcome | null> => invoke('transfer:exportMedia', types),
    exportMotion: (ids: string[] | 'all'): Promise<TransferOutcome | null> => invoke('transfer:exportMotion', ids),
    previewPlaylist: (): Promise<PlaylistImportPreview | PlaylistPackagePreview | null> => invoke('transfer:previewPlaylist'),
    commitPlaylistPackage: (): Promise<PlaylistPackageResult> => invoke('transfer:commitPlaylistPackage'),
    commitPlaylist: (p: PlaylistImportPreview['playlist']): Promise<PlaylistImportResult> => invoke('transfer:commitPlaylist', p),
    exportPlaylist: (id: number): Promise<TransferOutcome | null> => invoke('transfer:exportPlaylist', id),
    importSongs: (songs: SongInput[]): Promise<ImportResult> => invoke('songs:importMany', songs),
    addArrangements: (songs: SongInput[]): Promise<{ added: number; notes: string[] }> => invoke('songs:addArrangements', songs)
  },
  sample: { add: (): Promise<SampleResult> => invoke('sample:add') },
  activity: {
    record: (type: 'song' | 'playlist', id: number): Promise<void> => invoke('activity:record', type, id),
    list: (): Promise<RecentItem[]> => invoke('activity:list')
  },
  overlay: {
    state: (): Promise<OverlayState> => invoke('overlay:state'),
    command: (c: OverlayCommand, real?: boolean): Promise<OverlayState> => invoke('overlay:cmd', c, real === true),
    onState: (cb: (s: OverlayState) => void) => on<OverlayState>('overlay:state', cb)
  },
  chat: {
    state: (): Promise<{ messages: ChatMessage[]; unread: number }> => invoke('chat:state'),
    send: (text: string): Promise<ChatMessage> => invoke('chat:send', text),
    markRead: (): Promise<void> => invoke('chat:markRead'),
    clear: (): Promise<void> => invoke('chat:clear'),
    onUpdate: (cb: (s: { messages: ChatMessage[]; unread: number }) => void) => on<{ messages: ChatMessage[]; unread: number }>('chat:update', cb)
  },
  macros: {
    run: (id: string): Promise<RunResult> => invoke('macros:run', id),
    cancel: (): Promise<void> => invoke('macros:cancel'),
    applyLook: (id: string): Promise<RunResult> => invoke('macros:applyLook', id),
    /** Next/previous from a phone. Only the operator window has this, because it owns the playlist position. */
    onRemote: (cb: (c: RemoteNav) => void) => on<RemoteNav>('remote:command', cb)
  },
  remote: {
    /** The slide list a phone can pick from (the operator window publishes it). */
    setOutline: (slides: OutlineSlide[]): Promise<void> => invoke('remote:setOutline', slides),
    setNav: (v: { cueId: string | null; back: string | null }): Promise<void> => invoke('remote:setNav', v), // round 158
    /** The open service's clock and start time, for the phones and the stage display (round 40). */
    setService: (s: Omit<import('@shared/serviceStart').RemoteService, 'serverNow'>): Promise<void> => invoke('remote:setService', s)
  },
  audio: {
    state: (): Promise<AudioBinState> => invoke('audio:state'),
    request: (r: AudioRequest): Promise<AudioBinState> => invoke('audio:request', r),
    report: (r: AudioPlayerReport): Promise<void> => invoke('audio:report', r),
    onState: (cb: (s: AudioBinState) => void) => on<AudioBinState>('audio:state', cb)
  },
  stream: {
    testConnection: (): Promise<import('../main/streamCheck').ConnectionCheck[]> => invoke('stream:testConnection'),
    status: (): Promise<StreamStatus> => invoke('stream:status'),
    start: (): Promise<void> => invoke('stream:start'),
    stop: (): Promise<void> => invoke('stream:stop'),
    keyInfo: (): Promise<{ hasKey: boolean; persistent: boolean }> => invoke('stream:keyInfo'),
    setKey: (key: string | null): Promise<{ hasKey: boolean; persistent: boolean }> => invoke('stream:setKey', key),
    extraKeys: (): Promise<Record<string, boolean>> => invoke('stream:extraKeys'),
    setExtraKey: (id: string, key: string | null): Promise<Record<string, boolean>> => invoke('stream:setExtraKey', id, key),
    ffmpeg: (): Promise<{ found: boolean; path: string | null }> => invoke('stream:ffmpeg'),
    audioDevices: (): Promise<string[]> => invoke('stream:audioDevices'),
    audioInputs: (fresh = false): Promise<{ id: string; label: string }[]> => invoke('stream:audioInputs', fresh),
    /** Round 163: an input chosen while live could not be opened, so the previous one was put back. */
    onMicRejected: (cb: (n: { device: string; back: string }) => void): (() => void) => on<{ device: string; back: string }>('stream:micRejected', cb),
    /** Round 164: the microphone stopped during the stream (`using` is the backup or ''), or came back (`back`). */
    onMicLost: (cb: (n: { device: string; using: string; back: boolean }) => void): (() => void) => on<{ device: string; using: string; back: boolean }>('stream:micLost', cb),
    /** Round 171: no sound comes from the microphone while the stream, feed or recording runs, or that is over (`heard`: it is heard again). */
    onMicSilent: (cb: (n: { device: string; silent: boolean; sec: number; heard: boolean; before?: true }) => void): (() => void) => on<{ device: string; silent: boolean; sec: number; heard: boolean; before?: true }>('stream:micSilent', cb),
    /** Round 164: listens to a sound device for a few seconds without touching the stream; levels arrive with onInputLevel. */
    testInput: (device: string): Promise<{ ok: boolean; message?: string }> => invoke('stream:testInput', device),
    stopTestInput: (): Promise<void> => invoke('stream:stopTestInput'),
    onInputLevel: (cb: (n: { device: string; db: number | null; done?: boolean; message?: string }) => void): (() => void) => on<{ device: string; db: number | null; done?: boolean; message?: string }>('stream:inputLevel', cb),
    onStatus: (cb: (s: StreamStatus) => void) => on<StreamStatus>('stream:status', cb)
  },
  selfCheck: {
    run: (): Promise<{ items: CheckItem[]; report: string }> => invoke('selfCheck:run')
  },
  record: {
    status: (): Promise<RecordStatus> => invoke('record:status'),
    start: (): Promise<void> => invoke('record:start'),
    stop: (): Promise<void> => invoke('record:stop'),
    defaultFolder: (): Promise<string> => invoke('record:defaultFolder'),
    reveal: (): Promise<void> => invoke('record:reveal'),
    chooseFolder: (): Promise<string | null> => invoke('record:chooseFolder'),
    onStatus: (cb: (s: RecordStatus) => void) => on<RecordStatus>('record:status', cb)
  },
  /** Round 178: lip sync: what is measured and corrected, and the check of a video file. */
  sync: {
    status: (): Promise<import('@shared/liveSync').LiveSyncStatus> => invoke('sync:status'),
    /** The last recording, or a file the operator chooses (null: none chosen). */
    check: (last: boolean): Promise<import('../main/lipCheck').LipCheckResult | null> => invoke('sync:check', last),
    cancel: (): Promise<void> => invoke('sync:cancel'),
    /** Writes the corrected copy of the file checked last; its name. */
    fix: (): Promise<string> => invoke('sync:fix'),
    onProgress: (cb: (p: import('../main/lipCheck').LipProgress) => void) => on<import('../main/lipCheck').LipProgress>('sync:progress', cb)
  },
  network: {
    info: (): Promise<NetworkInfo> => invoke('network:info'),
    regeneratePin: (): Promise<NetworkInfo> => invoke('network:regeneratePin'),
    regenerateKey: (): Promise<NetworkInfo> => invoke('network:regenerateKey'),
    firewall: (fresh?: boolean): Promise<FirewallReport> => invoke('network:firewall', fresh === true),
    allowFirewall: (): Promise<FirewallReport> => invoke('network:allowFirewall'),
    check: (phone?: string): Promise<NetCheckReport> => invoke('network:check', phone ?? null),
    fix: (id: FixId): Promise<NetCheckReport> => invoke('network:fix', id),
    control: (): Promise<ControlInfo> => invoke('network:control'),
    regenerateControlKey: (): Promise<ControlInfo> => invoke('network:regenerateControlKey'),
    // Round 154: the technician desk.
    deskAsks: (): Promise<DeskPairRequest[]> => invoke('network:deskAsks'),
    deskAnswer: (id: string, allow: boolean): Promise<boolean> => invoke('network:deskAnswer', id, allow),
    deskRemove: (id: string): Promise<NetworkInfo> => invoke('network:deskRemove', id),
    onDeskAsks: (cb: (waiting: DeskPairRequest[]) => void) => on<DeskPairRequest[]>('desk:asks', cb)
  },
  stage: {
    open: (): Promise<AudienceStatus> => invoke('stage:open'),
    close: (): Promise<AudienceStatus> => invoke('stage:close'),
    status: (): Promise<AudienceStatus> => invoke('stage:status'),
    setFullscreen: (on: boolean): Promise<AudienceStatus> => invoke('stage:setFullscreen', on),
    requestWindowed: (): Promise<AudienceStatus> => invoke('stage:requestWindowed'),
    setFeed: (f: StageFeed): Promise<void> => invoke('stage:setFeed', f),
    getFeed: (): Promise<StageFeed> => invoke('stage:getFeed'),
    onFeed: (cb: (f: StageFeed) => void) => on<StageFeed>('stage:feed', cb),
    onStatus: (cb: (s: AudienceStatus) => void) => on<AudienceStatus>('stage:status', cb)
  },
  bible: {
    translations: (): Promise<BibleTranslation[]> => invoke('bible:translations'),
    preview: (): Promise<BibleImportPreview | null> => invoke('bible:preview'),
    commit: (token: string, meta: BibleImportMeta, confirmed: boolean): Promise<BibleTranslation> => invoke('bible:commit', token, meta, confirmed),
    cancel: (): Promise<void> => invoke('bible:cancel'),
    install: (id: string): Promise<BibleTranslation> => invoke('bible:install', id),
    onInstallProgress: (cb: (p: { id: string; pct: number } | null) => void) => on<{ id: string; pct: number } | null>('bible:installProgress', cb),
    sample: (): Promise<BibleTranslation> => invoke('bible:sample'),
    remove: (id: number): Promise<void> => invoke('bible:delete', id),
    passage: (abbreviation: string, reference: string): Promise<{ ok: true; passage: BiblePassage } | { ok: false; error: string }> => invoke('bible:passage', abbreviation, reference),
    chapters: (abbreviation: string, book: number): Promise<{ chapter: number; verses: number }[]> => invoke('bible:chapters', abbreviation, book),
    books: (abbreviation: string): Promise<number[]> => invoke('bible:books', abbreviation),
    search: (abbreviation: string, query: string): Promise<BibleHit[]> => invoke('bible:search', abbreviation, query)
  },
  presentations: {
    list: (q: PresentationListQuery): Promise<PresentationSummary[]> => invoke('presentations:list', q),
    get: (id: number): Promise<PresentationFull | null> => invoke('presentations:get', id),
    create: (p: PresentationInput): Promise<PresentationFull> => invoke('presentations:create', p),
    save: (id: number, p: PresentationInput): Promise<string> => invoke('presentations:save', id, p),
    duplicate: (id: number, o?: { title?: string; asTemplate?: boolean }): Promise<PresentationFull> => invoke('presentations:duplicate', id, o),
    remove: (id: number): Promise<void> => invoke('presentations:delete', id),
    restore: (id: number): Promise<void> => invoke('presentations:restore', id),
    /** Erases a presentation that is already in Deleted. */
    purge: (id: number): Promise<boolean> => invoke('presentations:purge', id),
    setGroup: (id: number, group: string): Promise<void> => invoke('presentations:setGroup', id, group),
    reorder: (ids: number[]): Promise<void> => invoke('presentations:reorder', ids)
  },
  media: {
    list: (q: MediaListQuery): Promise<MediaAsset[]> => invoke('media:list', q),
    importDialog: (): Promise<MediaImportResult | null> => invoke('media:importDialog'),
    importPaths: (paths: string[]): Promise<MediaImportResult> => invoke('media:importPaths', paths),
    importMotion: (): Promise<MediaImportResult | null> => invoke('media:importMotion'),
    convert: (id: number): Promise<MediaAsset> => invoke('media:convert', id),
    smooth: (id: number): Promise<MediaSmoothResult> => invoke('media:smooth', id),
    videoInfo: (id: number): Promise<{ info: VideoInfo; reasons: string[] } | null> => invoke('media:videoInfo', id),
    setMarkers: (id: number, markers: MediaMarker[]): Promise<MediaAsset> => invoke('media:setMarkers', id, markers),
    onConvertProgress: (cb: (p: { name: string; pct: number } | null) => void) => on<{ name: string; pct: number } | null>('media:convertProgress', cb),
    /** Real file paths for files dropped onto the window (the page itself cannot read them). */
    pathsFor: (files: File[]): string[] => files.map((f) => webUtils.getPathForFile(f)),
    addLocalFolder: (): Promise<string | null> => invoke('local:addFolder'),
    listLocal: (path: string): Promise<LocalListing> => invoke('local:list', path),
    setMeta: (id: number, m: MediaMeta): Promise<MediaAsset> => invoke('media:setMeta', id, m),
    update: (id: number, patch: { name?: string; category?: string }): Promise<MediaAsset> => invoke('media:update', id, patch),
    trash: (id: number): Promise<void> => invoke('media:trash', id),
    restore: (id: number): Promise<void> => invoke('media:restore', id),
    usage: (id: number): Promise<MediaUsage> => invoke('media:usage', id),
    checkMissing: (): Promise<number[]> => invoke('media:checkMissing'),
    replace: (id: number): Promise<MediaAsset | null> => invoke('media:replace', id),
    /** Round 176: library files replaced since LeurCast started, with how many times (see components/mediaScheme.ts). */
    replacedFiles: (): Promise<Record<number, number>> => invoke('media:replacedFiles'),
    onReplaced: (cb: (all: Record<number, number>) => void) => on<Record<number, number>>('media:replaced', cb),
    missingDetails: (): Promise<MissingMedia[]> => invoke('media:missingDetails'),
    relinkFromSource: (id: number): Promise<MediaAsset> => invoke('media:relinkFromSource', id),
    pickFromComputer: (kinds: (MediaType | 'motion')[]): Promise<MediaImportResult | null> => invoke('media:pickFromComputer', kinds),
    importMotionPaths: (paths: string[]): Promise<MediaImportResult> => invoke('media:importMotionPaths', paths),
    unused: (): Promise<MediaAsset[]> => invoke('media:unused'),
    purge: (ids: number[]): Promise<number> => invoke('media:purge', ids),
    openFolder: (): Promise<string> => invoke('media:openFolder'),
    state: (): Promise<MediaState> => invoke('media:state'),
    command: (c: MediaCommand): Promise<MediaState> => invoke('media:cmd', c),
    onState: (cb: (s: MediaState) => void) => on<MediaState>('media:state', cb),
    // used by the audience screen only
    report: (r: MediaReport): Promise<void> => invoke('media:report', r),
    audienceReady: (): Promise<MediaState> => invoke('media:audienceReady')
  },
  themes: {
    list: (): Promise<Theme[]> => invoke('themes:list'),
    get: (id: number): Promise<Theme | null> => invoke('themes:get', id),
    create: (name: string, category: string, data: ThemeData): Promise<Theme> => invoke('themes:create', name, category, data),
    update: (id: number, name: string, category: string, data: ThemeData): Promise<Theme> => invoke('themes:update', id, name, category, data),
    duplicate: (id: number): Promise<Theme> => invoke('themes:duplicate', id),
    remove: (id: number): Promise<void> => invoke('themes:delete', id)
  },
  playlists: {
    list: (trashed: boolean): Promise<PlaylistSummary[]> => invoke('playlists:list', trashed),
    get: (id: number): Promise<PlaylistFull | null> => invoke('playlists:get', id),
    create: (m: PlaylistMeta): Promise<PlaylistFull> => invoke('playlists:create', m),
    update: (id: number, m: PlaylistMeta): Promise<PlaylistFull> => invoke('playlists:update', id, m),
    duplicate: (id: number, o?: { name?: string; asTemplate?: boolean }): Promise<PlaylistFull> => invoke('playlists:duplicate', id, o),
    remove: (id: number): Promise<void> => invoke('playlists:delete', id),
    restore: (id: number): Promise<void> => invoke('playlists:restore', id),
    /** Erases a playlist that is already in Deleted. */
    purge: (id: number): Promise<boolean> => invoke('playlists:purge', id),
    addItem: (id: number, item: NewItem, at?: number): Promise<PlaylistFull> => invoke('playlists:addItem', id, item, at),
    removeItem: (id: number, itemId: number): Promise<PlaylistFull> => invoke('playlists:removeItem', id, itemId),
    moveItem: (id: number, itemId: number, to: number): Promise<PlaylistFull> => invoke('playlists:moveItem', id, itemId, to),
    updateItem: (id: number, itemId: number, patch: ItemPatch): Promise<PlaylistFull> => invoke('playlists:updateItem', id, itemId, patch),
    /** Round 190: a text slide of a service becomes a slide the designer can open. */
    designSlide: (id: number, itemId: number): Promise<{ playlist: PlaylistFull; presentationId: number; slideId: string }> => invoke('playlists:designSlide', id, itemId),
    setActive: (id: number, itemId: number | null): Promise<void> => invoke('playlists:setActive', id, itemId),
    setGroup: (id: number, group: string): Promise<void> => invoke('playlists:setGroup', id, group),
    reorder: (ids: number[]): Promise<void> => invoke('playlists:reorder', ids),
    setItemGroup: (id: number, itemIds: number[], group: string): Promise<PlaylistFull> => invoke('playlists:setItemGroup', id, itemIds, group),
    arrange: (id: number, order: number[], groups: Record<string, string>): Promise<PlaylistFull> => invoke('playlists:arrange', id, order, groups)
  },
  output2: {
    open: (): Promise<AudienceStatus> => invoke('output2:open'),
    close: (): Promise<AudienceStatus> => invoke('output2:close'),
    status: (): Promise<AudienceStatus> => invoke('output2:status'),
    setFullscreen: (on: boolean): Promise<AudienceStatus> => invoke('output2:setFullscreen', on),
    requestWindowed: (): Promise<AudienceStatus> => invoke('output2:requestWindowed'),
    onStatus: (cb: (s: AudienceStatus) => void) => on<AudienceStatus>('output2:status', cb)
  },
  usage: {
    record: (songId: number): Promise<boolean> => invoke('usage:record', songId),
    report: (from: string, to: string): Promise<UsageReport> => invoke('usage:report', from, to),
    remove: (songId: number, day: string): Promise<void> => invoke('usage:remove', songId, day),
    exportCsv: (from: string, to: string): Promise<TransferOutcome | null> => invoke('usage:exportCsv', from, to)
  },
  /** Rounds 211 and 213: the operator handbook or the user manual as a PDF: a chapter by its id, or all of it (null). */
  book: { export: (book: 'handbook' | 'manual', chapter: string | null): Promise<TransferOutcome | null> => invoke('book:export', book, chapter) },
  runSheet: {
    export: (playlistId: number, o: RunSheetOptions): Promise<TransferOutcome | null> => invoke('runSheet:export', playlistId, o)
  },
  // Round 58: Identify shows a screen's name on the screen itself for a few seconds.
  /** Round 163: built-in motion loops that have their seamless video (id → file name). */
  loopVideos: (): Promise<Record<string, import('@shared/loopVideo').LoopVideoEntry>> => invoke('motion:loopVideos'),
  /** Round 190: extra outputs. Every call answers with the state of all of them, by id. */
  extra: {
    open: (id: string): Promise<Record<string, AudienceStatus>> => invoke('extra:open', id),
    close: (id: string): Promise<Record<string, AudienceStatus>> => invoke('extra:close', id),
    status: (): Promise<Record<string, AudienceStatus>> => invoke('extra:status'),
    setFullscreen: (id: string, on: boolean): Promise<Record<string, AudienceStatus>> => invoke('extra:setFullscreen', id, on),
    requestWindowed: (): Promise<void> => invoke('extra:requestWindowed'),
    onStatus: (cb: (s: Record<string, AudienceStatus>) => void) => on<Record<string, AudienceStatus>>('extra:status', cb)
  },
  screens: {
    identify: (role: 'audience' | 'stage' | 'output2' | 'all'): Promise<string[]> => invoke('screens:identify', role),
    onIdentify: (cb: (role: string) => void): (() => void) => on<string>('screens:identify', cb)
  },
  // Round 61: share countdown designs as files (with their background inside).
  countdownFile: {
    export: (design: CustomCountdownDesign): Promise<(TransferOutcome & { note?: string }) | null> => invoke('countdownFile:export', design),
    /** Round 63: several designs in one file. */
    exportPack: (designs: CustomCountdownDesign[]): Promise<(TransferOutcome & { note?: string }) | null> => invoke('countdownFile:exportPack', designs),
    /** One design, or every design in a pack. */
    import: (): Promise<{ design: CustomCountdownDesign; notes: string[]; motionDesign: MotionDesign | null }[] | null> => invoke('countdownFile:import'),
    /** Round 65: how far the smaller copy of a large background has come while a design is exported. */
    /** Round 66: stops the smaller copy being made (the background is then left out). */
    cancelShrink: (): Promise<boolean> => invoke('export:cancelShrink'),
    onShrinkProgress: (cb: (p: { label: string; attempt: number; percent: number; done: boolean }) => void) => on<{ label: string; attempt: number; percent: number; done: boolean }>('export:shrinkProgress', cb)
  },
  vmix: {
    state: (): Promise<VmixState | null> => invoke('vmix:state'),
    onState: (cb: (s: VmixState) => void): (() => void) => on<VmixState>('vmix:state', cb),
    run: (action: VmixAction): Promise<VmixState> => invoke('vmix:run', action),
    addInput: (): Promise<VmixState> => invoke('vmix:addInput'),
    check: (s: VmixSettings, password?: string): Promise<{ version: string; edition: string; inputs: number }> => invoke('vmix:check', s, password),
    passwordInfo: (): Promise<{ hasPassword: boolean; canBeStored: boolean }> => invoke('vmix:passwordInfo'),
    setPassword: (pw: string | null): Promise<{ hasPassword: boolean; canBeStored: boolean }> => invoke('vmix:setPassword', pw)
  },
  // Round 59: OBS over obs-websocket.
  obs: {
    state: (): Promise<ObsState | null> => invoke('obs:state'),
    onState: (cb: (s: ObsState) => void): (() => void) => on<ObsState>('obs:state', cb),
    run: (c: ObsCommand): Promise<ObsState> => invoke('obs:run', c),
    addSource: (): Promise<ObsState> => invoke('obs:addSource'),
    check: (s: ObsSettings, password?: string): Promise<{ version: string; scenes: number }> => invoke('obs:check', s, password),
    passwordInfo: (): Promise<{ hasPassword: boolean; canBeStored: boolean }> => invoke('obs:passwordInfo'),
    setPassword: (pw: string | null): Promise<{ hasPassword: boolean; canBeStored: boolean }> => invoke('obs:setPassword', pw)
  },
  dmx: {
    status: (): Promise<{ on: boolean; scene: string | null; fading: boolean; error: string | null }> => invoke('dmx:status'),
    run: (sceneId: string, fadeMs: number): Promise<{ on: boolean; scene: string | null; fading: boolean; error: string | null }> => invoke('dmx:run', sceneId, fadeMs)
  },
  viewerChat: {
    state: (): Promise<ViewerChatState> => invoke('viewerChat:state'),
    clear: (): Promise<void> => invoke('viewerChat:clear'),
    keyInfo: (): Promise<{ hasKey: boolean; persistent: boolean }> => invoke('viewerChat:keyInfo'),
    setKey: (key: string | null): Promise<{ hasKey: boolean; persistent: boolean }> => invoke('viewerChat:setKey', key),
    facebookInfo: (): Promise<{ hasKey: boolean; persistent: boolean }> => invoke('viewerChat:facebookInfo'),
    setFacebookToken: (token: string | null): Promise<{ hasKey: boolean; persistent: boolean; page: string }> => invoke('viewerChat:setFacebookToken', token),
    twitchInfo: (): Promise<{ hasKey: boolean; persistent: boolean }> => invoke('viewerChat:twitchInfo'),
    setTwitchApp: (app: string | null): Promise<{ hasKey: boolean; persistent: boolean }> => invoke('viewerChat:setTwitchApp', app),
    onUpdate: (cb: (s: ViewerChatState) => void) => on<ViewerChatState>('viewerChat:update', cb)
  },
  app: {
    onMessage: (cb: (m: { kind: 'info' | 'notice'; text: string }) => void) => on<{ kind: 'info' | 'notice'; text: string }>('app:message', cb)
  },
  fonts: {
    list: (): Promise<FontFile[]> => invoke('fonts:list'),
    pickOwn: (): Promise<{ token: string; fileName: string; size: number; guess: { family: string; weight: number; style: 'normal' | 'italic' }; from?: 'file' | 'name'; faces?: { index: number; family: string; weight: number; style: 'normal' | 'italic'; fullName?: string }[] } | null> => invoke('fonts:pickOwn'),
    addOwn: (token: string, o: { family: string; weight: number; style: 'normal' | 'italic'; share: boolean; index?: number }): Promise<FontFile> => invoke('fonts:addOwn', token, o),
    removeOwn: (file: string): Promise<boolean> => invoke('fonts:removeOwn', file),
    onChanged: (cb: (f: FontFile[]) => void) => on<FontFile[]>('fonts:changed', cb)
  },
  ptz: {
    command: (cmd: PtzCommand): Promise<void> => invoke('ptz:command', cmd),
    onUsb: (cb: (r: { cmd: PtzCommand; speed: number }) => void) => on<{ cmd: PtzCommand; speed: number }>('ptz:usb', cb)
  },
  sermon: {
    get: (playlistId: number): Promise<SermonNotes> => invoke('sermon:get', playlistId),
    save: (playlistId: number, n: { title: string; body: string }): Promise<string> => invoke('sermon:save', playlistId, n),
    exportPdf: (playlistId: number): Promise<TransferOutcome | null> => invoke('sermon:exportPdf', playlistId)
  },
  chordChart: {
    export: (kind: 'song' | 'playlist', id: number, o: ChordChartOptions): Promise<TransferOutcome | null> => invoke('chordChart:export', kind, id, o)
  },
  diagnostics: {
    get: (): Promise<string> => invoke('diagnostics:get'),
    copy: (): Promise<void> => invoke('diagnostics:copy'),
    /** Round 175: the report, the settings for the stream and the log of the last day in one file; its path, or null. */
    save: (): Promise<string | null> => invoke('diagnostics:save'),
    openLogs: (): Promise<void> => invoke('diagnostics:openLogs'),
    /** Round 52: writes an error from this window to the log file (fire and forget). */
    report: (r: { where: string; message: string; stack?: string }): void => ipcRenderer.send('diagnostics:report', r)
  },
  session: {
    recovery: (): Promise<RecoveryOffer | null> => invoke('session:recovery'),
    dismissRecovery: (): Promise<void> => invoke('session:dismissRecovery')
  },
  audience: {
    open: (): Promise<AudienceStatus> => invoke('audience:open'),
    close: (): Promise<AudienceStatus> => invoke('audience:close'),
    setFullscreen: (on: boolean): Promise<AudienceStatus> => invoke('audience:setFullscreen', on),
    requestWindowed: (): Promise<AudienceStatus> => invoke('audience:requestWindowed'),
    status: (): Promise<AudienceStatus> => invoke('audience:status'),
    /** What the audience screen shows now, as a small JPEG data URL (null when it is closed). */
    snapshot: (): Promise<string | null> => invoke('audience:snapshot'),
    onStatus: (cb: (s: AudienceStatus) => void) => on<AudienceStatus>('audience:status', cb)
  }
}

contextBridge.exposeInMainWorld('api', api)
type RemoteNav = { type: 'next' | 'previous' | 'black'; clicker?: boolean; move?: boolean } | { type: 'back' } | { type: 'goto'; slideId: string } | { type: 'streamSend'; slideId: string } | { type: 'sermon'; op: 'next' | 'previous' } | { type: 'item'; op: 'next' | 'previous' } | { type: 'scripture'; version: string; reference: string } | { type: 'quickShow'; text: string } | { type: 'quickPhoto'; assetId: number; name: string } | { type: 'quickVideo'; assetId: number; name: string } | { type: 'quickLoop'; motion: string; name: string } | { type: 'note'; text: string } | { type: 'quickClear' }
export type Api = typeof api
