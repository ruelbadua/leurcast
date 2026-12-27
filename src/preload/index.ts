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

const on = <T>(channel: string, cb: (v: T) => void): (() => void) => {
  const h = (_e: unknown, v: T): void => cb(v)
  ipcRenderer.on(channel, h)
  return () => ipcRenderer.removeListener(channel, h)
}

const api = {
  live: {
    get: (): Promise<LiveState> => ipcRenderer.invoke('live:get'),
    dispatch: (c: LiveCommand): Promise<LiveState> => ipcRenderer.invoke('live:dispatch', c),
    setRehearsal: (on: boolean): Promise<LiveState> => ipcRenderer.invoke('live:rehearsal', on),
    onState: (cb: (s: LiveState) => void) => on<LiveState>('live:state', cb)
  },
  /** Round 142: the stream's own content ("Send to stream", Follow audience). */
  streamProgram: {
    get: (): Promise<StreamProgramState> => ipcRenderer.invoke('streamProgram:get'),
    dispatch: (c: StreamProgramCommand): Promise<StreamProgramState> => ipcRenderer.invoke('streamProgram:dispatch', c),
    onState: (cb: (s: StreamProgramState) => void) => on<StreamProgramState>('streamProgram:state', cb)
  },
  settings: {
    get: (): Promise<Settings> => ipcRenderer.invoke('settings:get'),
    set: (key: keyof Settings, value: unknown): Promise<Settings> => ipcRenderer.invoke('settings:set', key, value),
    onChanged: (cb: (s: Settings) => void) => on<Settings>('settings:changed', cb)
  },
  web: {
    /** Clicks, scrolling, keys, reload, back, sound and video play/pause on the web page live on the audience screens. */
    control: (c: WebControlCommand): Promise<WebControlResult> => ipcRenderer.invoke('web:control', c),
    /** Round 196: Next / Previous on a live web slide show: whether it turned, or has no further page. */
    turn: (dir: 1 | -1): Promise<{ result: 'turned' | 'end' | 'maybe'; message?: string }> => ipcRenderer.invoke('web:turn', dir),
    /** A picture of that page as the audience sees it (null when no web page is live). */
    snapshot: (large = false): Promise<WebSnapshot | null> => ipcRenderer.invoke('web:snapshot', large ? 1600 : 960),
    /** Sound for web pages in this window's own previews (off unless turned on). */
    previewSound: (on: boolean): Promise<void> => ipcRenderer.invoke('web:previewSound', on),
    // Round 86: the live page's sound state, shared with the phone remote.
    muted: (): Promise<boolean> => ipcRenderer.invoke('web:muted'),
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
    done: (n: number): void => ipcRenderer.send('cameraWall:done', n),
    picture: (key: string, jpeg: Uint8Array): void => ipcRenderer.send('cameraWall:picture', key, jpeg),
    failed: (key: string, why: string): void => ipcRenderer.send('cameraWall:failed', key, why),
    /** Round 200: for the operator window: every camera, with the pictures newer than `seen` ("c1.12,c2.7"). */
    shots: (seen: string): Promise<WallShot[]> => ipcRenderer.invoke('cameraWall:shots', seen)
  },
  system: {
    /** Font families installed on this computer (Windows: from the registry; elsewhere: fontconfig). */
    fonts: (): Promise<string[]> => ipcRenderer.invoke('system:fonts')
  },
  displays: {
    list: (): Promise<DisplayInfo[]> => ipcRenderer.invoke('displays:list'),
    identify: (): Promise<void> => ipcRenderer.invoke('displays:identify'),
    onEvent: (cb: (e: DisplayEvent) => void) => on<DisplayEvent>('display:event', cb)
  },
  songs: {
    list: (q: SongListQuery): Promise<SongSummary[]> => ipcRenderer.invoke('songs:list', q),
    get: (id: number): Promise<SongFull | null> => ipcRenderer.invoke('songs:get', id),
    create: (s: SongInput): Promise<SongFull> => ipcRenderer.invoke('songs:create', s),
    save: (id: number, s: SongInput): Promise<string> => ipcRenderer.invoke('songs:save', id, s),
    duplicate: (id: number): Promise<SongFull> => ipcRenderer.invoke('songs:duplicate', id),
    remove: (id: number): Promise<void> => ipcRenderer.invoke('songs:delete', id),
    restore: (id: number): Promise<void> => ipcRenderer.invoke('songs:restore', id),
    /** Erases a song that is already in Trash. */
    purge: (id: number): Promise<boolean> => ipcRenderer.invoke('songs:purge', id),
    /** The same for many songs; answers how many were changed. */
    batch: (op: 'delete' | 'restore' | 'purge', ids: number[]): Promise<number> => ipcRenderer.invoke('songs:batch', op, ids),
    duplicates: (q: DuplicateQuery): Promise<DuplicateMatch[]> => ipcRenderer.invoke('songs:duplicates', q),
    /** What the audience sees that it should not (chord lines, repeat notes). Only `fix` changes songs, and `unfix` puts them back. */
    check: (): Promise<SongCheckResult> => ipcRenderer.invoke('songs:check'),
    fix: (songs: { id: number; updatedAt: string }[]): Promise<SongFixResult> => ipcRenderer.invoke('songs:fix', songs),
    unfix: (): Promise<SongFixResult> => ipcRenderer.invoke('songs:unfix')
  },
  about: {
    info: (): Promise<AppInfo> => ipcRenderer.invoke('app:info'),
    storage: (): Promise<StorageUse> => ipcRenderer.invoke('app:storage'),
    openLog: (): Promise<void> => ipcRenderer.invoke('app:openLog'),
    openDataFolder: (): Promise<void> => ipcRenderer.invoke('app:openDataFolder'),
    openProject: (repo: string, page: 'home' | 'issues' | 'releases'): Promise<void> => ipcRenderer.invoke('app:openProject', repo, page),
    /** Opens an order or support e-mail to the developer, or LeurCast's or the developer's website. */
    contact: (req: ContactRequest): Promise<void> => ipcRenderer.invoke('app:contact', req)
  },
  /** A presentation clicker's key, pressed while a screen window (audience, second or stage) has the focus. */
  clicker: (action: 'next' | 'previous' | 'black'): void => ipcRenderer.send('screen:clicker', action),
  quit: {
    onAsk: (cb: (detail: string) => void) => on<string>('app:confirmQuit', cb),
    shown: (): void => ipcRenderer.send('app:quitShown'),
    answer: (yes: boolean): void => ipcRenderer.send('app:quitAnswer', yes === true)
  },
  updates: {
    state: (): Promise<UpdateState> => ipcRenderer.invoke('updates:state'),
    check: (): Promise<UpdateState> => ipcRenderer.invoke('updates:check'),
    download: (): Promise<UpdateState> => ipcRenderer.invoke('updates:download'),
    install: (): Promise<void> => ipcRenderer.invoke('updates:install'),
    onState: (cb: (s: UpdateState) => void) => on<UpdateState>('updates:state', cb)
  },
  /** Round 47: this computer's licence (Free, trial, Pro or Studio). */
  license: {
    state: (): Promise<LicenseState> => ipcRenderer.invoke('license:state'),
    requestCode: (name: string): Promise<string> => ipcRenderer.invoke('license:requestCode', name),
    install: (text: string): Promise<LicenseState> => ipcRenderer.invoke('license:install', text),
    openFile: (): Promise<LicenseState | null> => ipcRenderer.invoke('license:openFile'),
    remove: (): Promise<{ state: LicenseState; code: string | null; releasedOnline: boolean }> => ipcRenderer.invoke('license:remove'),
    activateOnline: (key: string): Promise<LicenseState> => ipcRenderer.invoke('license:activateOnline', key),
    onState: (cb: (s: LicenseState) => void) => on<LicenseState>('license:state', cb)
  },
  perf: {
    hardware: (): Promise<Hardware> => ipcRenderer.invoke('perf:hardware'),
    sample: (): Promise<PerfSample> => ipcRenderer.invoke('perf:sample'),
    /** Round 162: CPU and memory of each LeurCast window and process. */
    processes: (): Promise<import('@shared/processBreakdown').ProcBreakdown> => ipcRenderer.invoke('perf:processes'),
    system: (fresh = false): Promise<SystemInfo> => ipcRenderer.invoke('perf:system', fresh),
    gpu: (): Promise<GpuSample | null> => ipcRenderer.invoke('perf:gpu'),
    /** Round 167: the moving pictures on LeurCast's own stream window, and whether each plays its video or is drawn. */
    streamLoops: (): Promise<import('@shared/loopReport').LoopReport | null> => ipcRenderer.invoke('perf:streamLoops'),
    setGpu: (on: boolean): Promise<boolean> => ipcRenderer.invoke('perf:setGpu', on),
    restart: (): Promise<void> => ipcRenderer.invoke('perf:restart')
  },
  slides: {
    choose: (): Promise<{ kind: 'pptx' | 'pdf' | 'ppt'; name: string } | null> => ipcRenderer.invoke('slides:choose'),
    renderer: (): Promise<SlideRenderer> => ipcRenderer.invoke('slides:renderer'),
    pptx: (o: PptxImportOptions): Promise<PptxStartResult> => ipcRenderer.invoke('slides:pptx', o),
    pptxFinish: (drawn: number[] | LayeredSlides): Promise<PptxImportResult> => ipcRenderer.invoke('slides:pptxFinish', drawn),
    pdfData: (): Promise<Uint8Array> => ipcRenderer.invoke('slides:pdfData'),
    personMask: (rgba: Uint8Array, w: number, h: number): Promise<Uint8Array> => ipcRenderer.invoke('slides:personMask', { rgba, w, h }),
    savePicture: (name: string, bytes: Uint8Array): Promise<{ asset: MediaAsset; duplicate: boolean }> => ipcRenderer.invoke('slides:savePicture', { name, bytes }),
    pictures: (): Promise<{ assets: (MediaAsset & { nameForSlide: string })[]; problems: string[] } | null> => ipcRenderer.invoke('slides:pictures')
  },
  // Round 55: Planning Center Services import (Pro). The token is checked and kept in the main process.
  /** Round 181: the browser panel for finding lyrics (Songs). `place`: where it lies on the window, null = out of sight; gives a still picture of it. */
  lyrics: {
    search: (engine: SearchEngine, query: string): Promise<boolean> => ipcRenderer.invoke('lyrics:search', engine, query),
    go: (where: 'back' | 'forward' | 'reload' | 'stop'): Promise<void> => ipcRenderer.invoke('lyrics:go', where),
    place: (rect: { x: number; y: number; width: number; height: number } | null, dark: boolean): Promise<string | null> => ipcRenderer.invoke('lyrics:place', rect, dark),
    selection: (): Promise<string> => ipcRenderer.invoke('lyrics:selection'),
    copied: (): Promise<string> => ipcRenderer.invoke('lyrics:copied'),
    /** Round 182: finds the song on the open page; `wait`: read the result that is opened next. */
    read: (): Promise<ReadResult> => ipcRenderer.invoke('lyrics:read'),
    wait: (on: boolean): Promise<void> => ipcRenderer.invoke('lyrics:wait', on),
    options: (o: LyricsOptions): Promise<void> => ipcRenderer.invoke('lyrics:options', o),
    onRead: (cb: (r: ReadResult) => void) => on<ReadResult>('lyrics:read', cb),
    onWaiting: (cb: (on: boolean) => void) => on<boolean>('lyrics:waiting', cb),
    outside: (): Promise<void> => ipcRenderer.invoke('lyrics:outside'),
    close: (): Promise<void> => ipcRenderer.invoke('lyrics:close'),
    onPage: (cb: (p: LyricsPage) => void) => on<LyricsPage>('lyrics:page', cb),
    onPicked: (cb: (text: string) => void) => on<string>('lyrics:picked', cb)
  },
  planningCenter: {
    status: (): Promise<PcoStatus> => ipcRenderer.invoke('pco:status'),
    setToken: (token: { appId: string; secret: string } | null): Promise<PcoReply<PcoStatus & { organisation: string }>> => ipcRenderer.invoke('pco:setToken', token),
    serviceTypes: (): Promise<PcoReply<PcoServiceType[]>> => ipcRenderer.invoke('pco:serviceTypes'),
    plans: (serviceTypeId: string): Promise<PcoReply<PcoPlan[]>> => ipcRenderer.invoke('pco:plans', serviceTypeId),
    preview: (serviceTypeId: string, planId: string): Promise<PcoReply<PcoPreview>> => ipcRenderer.invoke('pco:preview', serviceTypeId, planId),
    importPlan: (serviceTypeId: string, planId: string): Promise<PcoReply<PcoImportResult>> => ipcRenderer.invoke('pco:import', serviceTypeId, planId)
  },
  pexels: {
    status: (): Promise<PexelsStatus> => ipcRenderer.invoke('pexels:status'),
    setKey: (key: string | null): Promise<PexelsStatus> => ipcRenderer.invoke('pexels:setKey', key),
    search: (req: { kind: PexelsKind; query: string; page: number }): Promise<PexelsReply<PexelsPage>> => ipcRenderer.invoke('pexels:search', req),
    save: (req: { kind: PexelsKind; id: number }): Promise<PexelsReply<PexelsSaveResult>> => ipcRenderer.invoke('pexels:save', req),
    openPage: (url: string): Promise<void> => ipcRenderer.invoke('pexels:openPage', url)
  },
  backup: {
    create: (modules: BackupModule[]): Promise<BackupResult | null> => ipcRenderer.invoke('backup:create', modules),
    preview: (): Promise<BackupPreview | null> => ipcRenderer.invoke('backup:preview'),
    restore: (modules: BackupModule[]): Promise<RestoreResult> => ipcRenderer.invoke('backup:restore', modules),
    // Round 69: automatic backups
    autoStatus: (): Promise<AutoBackupStatus> => ipcRenderer.invoke('autoBackup:status'),
    autoRunNow: (): Promise<AutoBackupFile | null> => ipcRenderer.invoke('autoBackup:runNow'),
    autoOpenFolder: (): Promise<void> => ipcRenderer.invoke('autoBackup:openFolder'),
    autoChooseFolder: (): Promise<string | null> => ipcRenderer.invoke('autoBackup:chooseFolder'),
    autoCloudFolders: (): Promise<{ label: string; path: string }[]> => ipcRenderer.invoke('autoBackup:cloudFolders'),
    autoPreview: (name: string): Promise<BackupPreview> => ipcRenderer.invoke('autoBackup:preview', name),
    onAutoChanged: (cb: () => void): (() => void) => { const h = (): void => cb(); ipcRenderer.on('autoBackup:changed', h); return () => ipcRenderer.removeListener('autoBackup:changed', h) }
  },
  cleanup: {
    status: (): Promise<CleanupStatus> => ipcRenderer.invoke('cleanup:status'),
    run: (): Promise<CleanupSummary> => ipcRenderer.invoke('cleanup:run')
  },
  transfer: {
    previewSongs: (): Promise<ImportPreview | null> => ipcRenderer.invoke('transfer:previewSongs'),
    exportSongs: (ids: number[] | 'all', format: import('@shared/types').SongFileFormat): Promise<TransferOutcome | null> => ipcRenderer.invoke('transfer:exportSongs', ids, format),
    exportPresentations: (): Promise<TransferOutcome | null> => ipcRenderer.invoke('transfer:exportPresentations'),
    exportDesigns: (ids: number[], name: string): Promise<TransferOutcome | null> => ipcRenderer.invoke('transfer:exportDesigns', ids, name),
    importPresentations: (): Promise<{ added: number; existing: number; media: number; warnings: string[] } | null> => ipcRenderer.invoke('transfer:importPresentations'),
    printPdf: (title: string): Promise<TransferOutcome | null> => ipcRenderer.invoke('transfer:printPdf', title),
    exportMedia: (types: MediaType[]): Promise<TransferOutcome | null> => ipcRenderer.invoke('transfer:exportMedia', types),
    exportMotion: (ids: string[] | 'all'): Promise<TransferOutcome | null> => ipcRenderer.invoke('transfer:exportMotion', ids),
    previewPlaylist: (): Promise<PlaylistImportPreview | PlaylistPackagePreview | null> => ipcRenderer.invoke('transfer:previewPlaylist'),
    commitPlaylistPackage: (): Promise<PlaylistPackageResult> => ipcRenderer.invoke('transfer:commitPlaylistPackage'),
    commitPlaylist: (p: PlaylistImportPreview['playlist']): Promise<PlaylistImportResult> => ipcRenderer.invoke('transfer:commitPlaylist', p),
    exportPlaylist: (id: number): Promise<TransferOutcome | null> => ipcRenderer.invoke('transfer:exportPlaylist', id),
    importSongs: (songs: SongInput[]): Promise<ImportResult> => ipcRenderer.invoke('songs:importMany', songs),
    addArrangements: (songs: SongInput[]): Promise<{ added: number; notes: string[] }> => ipcRenderer.invoke('songs:addArrangements', songs)
  },
  sample: { add: (): Promise<SampleResult> => ipcRenderer.invoke('sample:add') },
  activity: {
    record: (type: 'song' | 'playlist', id: number): Promise<void> => ipcRenderer.invoke('activity:record', type, id),
    list: (): Promise<RecentItem[]> => ipcRenderer.invoke('activity:list')
  },
  overlay: {
    state: (): Promise<OverlayState> => ipcRenderer.invoke('overlay:state'),
    command: (c: OverlayCommand): Promise<OverlayState> => ipcRenderer.invoke('overlay:cmd', c),
    onState: (cb: (s: OverlayState) => void) => on<OverlayState>('overlay:state', cb)
  },
  chat: {
    state: (): Promise<{ messages: ChatMessage[]; unread: number }> => ipcRenderer.invoke('chat:state'),
    send: (text: string): Promise<ChatMessage> => ipcRenderer.invoke('chat:send', text),
    markRead: (): Promise<void> => ipcRenderer.invoke('chat:markRead'),
    clear: (): Promise<void> => ipcRenderer.invoke('chat:clear'),
    onUpdate: (cb: (s: { messages: ChatMessage[]; unread: number }) => void) => on<{ messages: ChatMessage[]; unread: number }>('chat:update', cb)
  },
  macros: {
    run: (id: string): Promise<RunResult> => ipcRenderer.invoke('macros:run', id),
    cancel: (): Promise<void> => ipcRenderer.invoke('macros:cancel'),
    applyLook: (id: string): Promise<RunResult> => ipcRenderer.invoke('macros:applyLook', id),
    /** Next/previous from a phone. Only the operator window has this, because it owns the playlist position. */
    onRemote: (cb: (c: RemoteNav) => void) => on<RemoteNav>('remote:command', cb)
  },
  remote: {
    /** The slide list a phone can pick from (the operator window publishes it). */
    setOutline: (slides: OutlineSlide[]): Promise<void> => ipcRenderer.invoke('remote:setOutline', slides),
    setNav: (v: { cueId: string | null; back: string | null }): Promise<void> => ipcRenderer.invoke('remote:setNav', v), // round 158
    /** The open service's clock and start time, for the phones and the stage display (round 40). */
    setService: (s: { name: string; startsAt: number | null; startedAt: number | null; endedAt: number | null }): Promise<void> => ipcRenderer.invoke('remote:setService', s)
  },
  audio: {
    state: (): Promise<AudioBinState> => ipcRenderer.invoke('audio:state'),
    request: (r: AudioRequest): Promise<AudioBinState> => ipcRenderer.invoke('audio:request', r),
    report: (r: AudioPlayerReport): Promise<void> => ipcRenderer.invoke('audio:report', r),
    onState: (cb: (s: AudioBinState) => void) => on<AudioBinState>('audio:state', cb)
  },
  stream: {
    testConnection: (): Promise<import('../main/streamCheck').ConnectionCheck[]> => ipcRenderer.invoke('stream:testConnection'),
    status: (): Promise<StreamStatus> => ipcRenderer.invoke('stream:status'),
    start: (): Promise<void> => ipcRenderer.invoke('stream:start'),
    stop: (): Promise<void> => ipcRenderer.invoke('stream:stop'),
    keyInfo: (): Promise<{ hasKey: boolean; persistent: boolean }> => ipcRenderer.invoke('stream:keyInfo'),
    setKey: (key: string | null): Promise<{ hasKey: boolean; persistent: boolean }> => ipcRenderer.invoke('stream:setKey', key),
    extraKeys: (): Promise<Record<string, boolean>> => ipcRenderer.invoke('stream:extraKeys'),
    setExtraKey: (id: string, key: string | null): Promise<Record<string, boolean>> => ipcRenderer.invoke('stream:setExtraKey', id, key),
    ffmpeg: (): Promise<{ found: boolean; path: string | null }> => ipcRenderer.invoke('stream:ffmpeg'),
    audioDevices: (): Promise<string[]> => ipcRenderer.invoke('stream:audioDevices'),
    audioInputs: (fresh = false): Promise<{ id: string; label: string }[]> => ipcRenderer.invoke('stream:audioInputs', fresh),
    /** Round 163: an input chosen while live could not be opened, so the previous one was put back. */
    onMicRejected: (cb: (n: { device: string; back: string }) => void): (() => void) => on<{ device: string; back: string }>('stream:micRejected', cb),
    /** Round 164: the microphone stopped during the stream (`using` is the backup or ''), or came back (`back`). */
    onMicLost: (cb: (n: { device: string; using: string; back: boolean }) => void): (() => void) => on<{ device: string; using: string; back: boolean }>('stream:micLost', cb),
    /** Round 171: no sound comes from the microphone while the stream, feed or recording runs, or that is over (`heard`: it is heard again). */
    onMicSilent: (cb: (n: { device: string; silent: boolean; sec: number; heard: boolean; before?: true }) => void): (() => void) => on<{ device: string; silent: boolean; sec: number; heard: boolean; before?: true }>('stream:micSilent', cb),
    /** Round 164: listens to a sound device for a few seconds without touching the stream; levels arrive with onInputLevel. */
    testInput: (device: string): Promise<{ ok: boolean; message?: string }> => ipcRenderer.invoke('stream:testInput', device),
    stopTestInput: (): Promise<void> => ipcRenderer.invoke('stream:stopTestInput'),
    onInputLevel: (cb: (n: { device: string; db: number | null; done?: boolean; message?: string }) => void): (() => void) => on<{ device: string; db: number | null; done?: boolean; message?: string }>('stream:inputLevel', cb),
    onStatus: (cb: (s: StreamStatus) => void) => on<StreamStatus>('stream:status', cb)
  },
  selfCheck: {
    run: (): Promise<{ items: CheckItem[]; report: string }> => ipcRenderer.invoke('selfCheck:run')
  },
  record: {
    status: (): Promise<RecordStatus> => ipcRenderer.invoke('record:status'),
    start: (): Promise<void> => ipcRenderer.invoke('record:start'),
    stop: (): Promise<void> => ipcRenderer.invoke('record:stop'),
    defaultFolder: (): Promise<string> => ipcRenderer.invoke('record:defaultFolder'),
    reveal: (): Promise<void> => ipcRenderer.invoke('record:reveal'),
    chooseFolder: (): Promise<string | null> => ipcRenderer.invoke('record:chooseFolder'),
    onStatus: (cb: (s: RecordStatus) => void) => on<RecordStatus>('record:status', cb)
  },
  /** Round 178: lip sync: what is measured and corrected, and the check of a video file. */
  sync: {
    status: (): Promise<import('@shared/liveSync').LiveSyncStatus> => ipcRenderer.invoke('sync:status'),
    /** The last recording, or a file the operator chooses (null: none chosen). */
    check: (last: boolean): Promise<import('../main/lipCheck').LipCheckResult | null> => ipcRenderer.invoke('sync:check', last),
    cancel: (): Promise<void> => ipcRenderer.invoke('sync:cancel'),
    /** Writes the corrected copy of the file checked last; its name. */
    fix: (): Promise<string> => ipcRenderer.invoke('sync:fix'),
    onProgress: (cb: (p: import('../main/lipCheck').LipProgress) => void) => on<import('../main/lipCheck').LipProgress>('sync:progress', cb)
  },
  network: {
    info: (): Promise<NetworkInfo> => ipcRenderer.invoke('network:info'),
    regeneratePin: (): Promise<NetworkInfo> => ipcRenderer.invoke('network:regeneratePin'),
    regenerateKey: (): Promise<NetworkInfo> => ipcRenderer.invoke('network:regenerateKey'),
    firewall: (fresh?: boolean): Promise<FirewallReport> => ipcRenderer.invoke('network:firewall', fresh === true),
    allowFirewall: (): Promise<FirewallReport> => ipcRenderer.invoke('network:allowFirewall'),
    check: (phone?: string): Promise<NetCheckReport> => ipcRenderer.invoke('network:check', phone ?? null),
    fix: (id: FixId): Promise<NetCheckReport> => ipcRenderer.invoke('network:fix', id),
    control: (): Promise<ControlInfo> => ipcRenderer.invoke('network:control'),
    regenerateControlKey: (): Promise<ControlInfo> => ipcRenderer.invoke('network:regenerateControlKey'),
    // Round 154: the technician desk.
    deskAsks: (): Promise<DeskPairRequest[]> => ipcRenderer.invoke('network:deskAsks'),
    deskAnswer: (id: string, allow: boolean): Promise<boolean> => ipcRenderer.invoke('network:deskAnswer', id, allow),
    deskRemove: (id: string): Promise<NetworkInfo> => ipcRenderer.invoke('network:deskRemove', id),
    onDeskAsks: (cb: (waiting: DeskPairRequest[]) => void) => on<DeskPairRequest[]>('desk:asks', cb)
  },
  stage: {
    open: (): Promise<AudienceStatus> => ipcRenderer.invoke('stage:open'),
    close: (): Promise<AudienceStatus> => ipcRenderer.invoke('stage:close'),
    status: (): Promise<AudienceStatus> => ipcRenderer.invoke('stage:status'),
    setFullscreen: (on: boolean): Promise<AudienceStatus> => ipcRenderer.invoke('stage:setFullscreen', on),
    requestWindowed: (): Promise<AudienceStatus> => ipcRenderer.invoke('stage:requestWindowed'),
    setFeed: (f: StageFeed): Promise<void> => ipcRenderer.invoke('stage:setFeed', f),
    getFeed: (): Promise<StageFeed> => ipcRenderer.invoke('stage:getFeed'),
    onFeed: (cb: (f: StageFeed) => void) => on<StageFeed>('stage:feed', cb),
    onStatus: (cb: (s: AudienceStatus) => void) => on<AudienceStatus>('stage:status', cb)
  },
  bible: {
    translations: (): Promise<BibleTranslation[]> => ipcRenderer.invoke('bible:translations'),
    preview: (): Promise<BibleImportPreview | null> => ipcRenderer.invoke('bible:preview'),
    commit: (token: string, meta: BibleImportMeta, confirmed: boolean): Promise<BibleTranslation> => ipcRenderer.invoke('bible:commit', token, meta, confirmed),
    cancel: (): Promise<void> => ipcRenderer.invoke('bible:cancel'),
    install: (id: string): Promise<BibleTranslation> => ipcRenderer.invoke('bible:install', id),
    onInstallProgress: (cb: (p: { id: string; pct: number } | null) => void) => on<{ id: string; pct: number } | null>('bible:installProgress', cb),
    sample: (): Promise<BibleTranslation> => ipcRenderer.invoke('bible:sample'),
    remove: (id: number): Promise<void> => ipcRenderer.invoke('bible:delete', id),
    passage: (abbreviation: string, reference: string): Promise<{ ok: true; passage: BiblePassage } | { ok: false; error: string }> => ipcRenderer.invoke('bible:passage', abbreviation, reference),
    chapters: (abbreviation: string, book: number): Promise<{ chapter: number; verses: number }[]> => ipcRenderer.invoke('bible:chapters', abbreviation, book),
    books: (abbreviation: string): Promise<number[]> => ipcRenderer.invoke('bible:books', abbreviation),
    search: (abbreviation: string, query: string): Promise<BibleHit[]> => ipcRenderer.invoke('bible:search', abbreviation, query)
  },
  presentations: {
    list: (q: PresentationListQuery): Promise<PresentationSummary[]> => ipcRenderer.invoke('presentations:list', q),
    get: (id: number): Promise<PresentationFull | null> => ipcRenderer.invoke('presentations:get', id),
    create: (p: PresentationInput): Promise<PresentationFull> => ipcRenderer.invoke('presentations:create', p),
    save: (id: number, p: PresentationInput): Promise<string> => ipcRenderer.invoke('presentations:save', id, p),
    duplicate: (id: number, o?: { title?: string; asTemplate?: boolean }): Promise<PresentationFull> => ipcRenderer.invoke('presentations:duplicate', id, o),
    remove: (id: number): Promise<void> => ipcRenderer.invoke('presentations:delete', id),
    restore: (id: number): Promise<void> => ipcRenderer.invoke('presentations:restore', id),
    /** Erases a presentation that is already in Deleted. */
    purge: (id: number): Promise<boolean> => ipcRenderer.invoke('presentations:purge', id),
    setGroup: (id: number, group: string): Promise<void> => ipcRenderer.invoke('presentations:setGroup', id, group),
    reorder: (ids: number[]): Promise<void> => ipcRenderer.invoke('presentations:reorder', ids)
  },
  media: {
    list: (q: MediaListQuery): Promise<MediaAsset[]> => ipcRenderer.invoke('media:list', q),
    importDialog: (): Promise<MediaImportResult | null> => ipcRenderer.invoke('media:importDialog'),
    importPaths: (paths: string[]): Promise<MediaImportResult> => ipcRenderer.invoke('media:importPaths', paths),
    importMotion: (): Promise<MediaImportResult | null> => ipcRenderer.invoke('media:importMotion'),
    convert: (id: number): Promise<MediaAsset> => ipcRenderer.invoke('media:convert', id),
    smooth: (id: number): Promise<MediaSmoothResult> => ipcRenderer.invoke('media:smooth', id),
    videoInfo: (id: number): Promise<{ info: VideoInfo; reasons: string[] } | null> => ipcRenderer.invoke('media:videoInfo', id),
    setMarkers: (id: number, markers: MediaMarker[]): Promise<MediaAsset> => ipcRenderer.invoke('media:setMarkers', id, markers),
    onConvertProgress: (cb: (p: { name: string; pct: number } | null) => void) => on<{ name: string; pct: number } | null>('media:convertProgress', cb),
    /** Real file paths for files dropped onto the window (the page itself cannot read them). */
    pathsFor: (files: File[]): string[] => files.map((f) => webUtils.getPathForFile(f)),
    addLocalFolder: (): Promise<string | null> => ipcRenderer.invoke('local:addFolder'),
    listLocal: (path: string): Promise<LocalListing> => ipcRenderer.invoke('local:list', path),
    setMeta: (id: number, m: MediaMeta): Promise<MediaAsset> => ipcRenderer.invoke('media:setMeta', id, m),
    update: (id: number, patch: { name?: string; category?: string }): Promise<MediaAsset> => ipcRenderer.invoke('media:update', id, patch),
    trash: (id: number): Promise<void> => ipcRenderer.invoke('media:trash', id),
    restore: (id: number): Promise<void> => ipcRenderer.invoke('media:restore', id),
    usage: (id: number): Promise<MediaUsage> => ipcRenderer.invoke('media:usage', id),
    checkMissing: (): Promise<number[]> => ipcRenderer.invoke('media:checkMissing'),
    replace: (id: number): Promise<MediaAsset | null> => ipcRenderer.invoke('media:replace', id),
    /** Round 176: library files replaced since LeurCast started, with how many times (see components/mediaScheme.ts). */
    replacedFiles: (): Promise<Record<number, number>> => ipcRenderer.invoke('media:replacedFiles'),
    onReplaced: (cb: (all: Record<number, number>) => void) => on<Record<number, number>>('media:replaced', cb),
    missingDetails: (): Promise<MissingMedia[]> => ipcRenderer.invoke('media:missingDetails'),
    relinkFromSource: (id: number): Promise<MediaAsset> => ipcRenderer.invoke('media:relinkFromSource', id),
    pickFromComputer: (kinds: (MediaType | 'motion')[]): Promise<MediaImportResult | null> => ipcRenderer.invoke('media:pickFromComputer', kinds),
    importMotionPaths: (paths: string[]): Promise<MediaImportResult> => ipcRenderer.invoke('media:importMotionPaths', paths),
    unused: (): Promise<MediaAsset[]> => ipcRenderer.invoke('media:unused'),
    purge: (ids: number[]): Promise<number> => ipcRenderer.invoke('media:purge', ids),
    openFolder: (): Promise<string> => ipcRenderer.invoke('media:openFolder'),
    state: (): Promise<MediaState> => ipcRenderer.invoke('media:state'),
    command: (c: MediaCommand): Promise<MediaState> => ipcRenderer.invoke('media:cmd', c),
    onState: (cb: (s: MediaState) => void) => on<MediaState>('media:state', cb),
    // used by the audience screen only
    report: (r: MediaReport): Promise<void> => ipcRenderer.invoke('media:report', r),
    audienceReady: (): Promise<MediaState> => ipcRenderer.invoke('media:audienceReady')
  },
  themes: {
    list: (): Promise<Theme[]> => ipcRenderer.invoke('themes:list'),
    get: (id: number): Promise<Theme | null> => ipcRenderer.invoke('themes:get', id),
    create: (name: string, category: string, data: ThemeData): Promise<Theme> => ipcRenderer.invoke('themes:create', name, category, data),
    update: (id: number, name: string, category: string, data: ThemeData): Promise<Theme> => ipcRenderer.invoke('themes:update', id, name, category, data),
    duplicate: (id: number): Promise<Theme> => ipcRenderer.invoke('themes:duplicate', id),
    remove: (id: number): Promise<void> => ipcRenderer.invoke('themes:delete', id)
  },
  playlists: {
    list: (trashed: boolean): Promise<PlaylistSummary[]> => ipcRenderer.invoke('playlists:list', trashed),
    get: (id: number): Promise<PlaylistFull | null> => ipcRenderer.invoke('playlists:get', id),
    create: (m: PlaylistMeta): Promise<PlaylistFull> => ipcRenderer.invoke('playlists:create', m),
    update: (id: number, m: PlaylistMeta): Promise<PlaylistFull> => ipcRenderer.invoke('playlists:update', id, m),
    duplicate: (id: number, o?: { name?: string; asTemplate?: boolean }): Promise<PlaylistFull> => ipcRenderer.invoke('playlists:duplicate', id, o),
    remove: (id: number): Promise<void> => ipcRenderer.invoke('playlists:delete', id),
    restore: (id: number): Promise<void> => ipcRenderer.invoke('playlists:restore', id),
    /** Erases a playlist that is already in Deleted. */
    purge: (id: number): Promise<boolean> => ipcRenderer.invoke('playlists:purge', id),
    addItem: (id: number, item: NewItem, at?: number): Promise<PlaylistFull> => ipcRenderer.invoke('playlists:addItem', id, item, at),
    removeItem: (id: number, itemId: number): Promise<PlaylistFull> => ipcRenderer.invoke('playlists:removeItem', id, itemId),
    moveItem: (id: number, itemId: number, to: number): Promise<PlaylistFull> => ipcRenderer.invoke('playlists:moveItem', id, itemId, to),
    updateItem: (id: number, itemId: number, patch: ItemPatch): Promise<PlaylistFull> => ipcRenderer.invoke('playlists:updateItem', id, itemId, patch),
    /** Round 190: a text slide of a service becomes a slide the designer can open. */
    designSlide: (id: number, itemId: number): Promise<{ playlist: PlaylistFull; presentationId: number; slideId: string }> => ipcRenderer.invoke('playlists:designSlide', id, itemId),
    setActive: (id: number, itemId: number | null): Promise<void> => ipcRenderer.invoke('playlists:setActive', id, itemId),
    setGroup: (id: number, group: string): Promise<void> => ipcRenderer.invoke('playlists:setGroup', id, group),
    reorder: (ids: number[]): Promise<void> => ipcRenderer.invoke('playlists:reorder', ids),
    setItemGroup: (id: number, itemIds: number[], group: string): Promise<PlaylistFull> => ipcRenderer.invoke('playlists:setItemGroup', id, itemIds, group),
    arrange: (id: number, order: number[], groups: Record<string, string>): Promise<PlaylistFull> => ipcRenderer.invoke('playlists:arrange', id, order, groups)
  },
  output2: {
    open: (): Promise<AudienceStatus> => ipcRenderer.invoke('output2:open'),
    close: (): Promise<AudienceStatus> => ipcRenderer.invoke('output2:close'),
    status: (): Promise<AudienceStatus> => ipcRenderer.invoke('output2:status'),
    setFullscreen: (on: boolean): Promise<AudienceStatus> => ipcRenderer.invoke('output2:setFullscreen', on),
    requestWindowed: (): Promise<AudienceStatus> => ipcRenderer.invoke('output2:requestWindowed'),
    onStatus: (cb: (s: AudienceStatus) => void) => on<AudienceStatus>('output2:status', cb)
  },
  usage: {
    record: (songId: number): Promise<boolean> => ipcRenderer.invoke('usage:record', songId),
    report: (from: string, to: string): Promise<UsageReport> => ipcRenderer.invoke('usage:report', from, to),
    remove: (songId: number, day: string): Promise<void> => ipcRenderer.invoke('usage:remove', songId, day),
    exportCsv: (from: string, to: string): Promise<TransferOutcome | null> => ipcRenderer.invoke('usage:exportCsv', from, to)
  },
  runSheet: {
    export: (playlistId: number, o: RunSheetOptions): Promise<TransferOutcome | null> => ipcRenderer.invoke('runSheet:export', playlistId, o)
  },
  // Round 58: Identify shows a screen's name on the screen itself for a few seconds.
  /** Round 163: built-in motion loops that have their seamless video (id → file name). */
  loopVideos: (): Promise<Record<string, import('@shared/loopVideo').LoopVideoEntry>> => ipcRenderer.invoke('motion:loopVideos'),
  /** Round 190: extra outputs. Every call answers with the state of all of them, by id. */
  extra: {
    open: (id: string): Promise<Record<string, AudienceStatus>> => ipcRenderer.invoke('extra:open', id),
    close: (id: string): Promise<Record<string, AudienceStatus>> => ipcRenderer.invoke('extra:close', id),
    status: (): Promise<Record<string, AudienceStatus>> => ipcRenderer.invoke('extra:status'),
    setFullscreen: (id: string, on: boolean): Promise<Record<string, AudienceStatus>> => ipcRenderer.invoke('extra:setFullscreen', id, on),
    requestWindowed: (): Promise<void> => ipcRenderer.invoke('extra:requestWindowed'),
    onStatus: (cb: (s: Record<string, AudienceStatus>) => void) => on<Record<string, AudienceStatus>>('extra:status', cb)
  },
  screens: {
    identify: (role: 'audience' | 'stage' | 'output2' | 'all'): Promise<string[]> => ipcRenderer.invoke('screens:identify', role),
    onIdentify: (cb: (role: string) => void): (() => void) => on<string>('screens:identify', cb)
  },
  // Round 61: share countdown designs as files (with their background inside).
  countdownFile: {
    export: (design: CustomCountdownDesign): Promise<(TransferOutcome & { note?: string }) | null> => ipcRenderer.invoke('countdownFile:export', design),
    /** Round 63: several designs in one file. */
    exportPack: (designs: CustomCountdownDesign[]): Promise<(TransferOutcome & { note?: string }) | null> => ipcRenderer.invoke('countdownFile:exportPack', designs),
    /** One design, or every design in a pack. */
    import: (): Promise<{ design: CustomCountdownDesign; notes: string[]; motionDesign: MotionDesign | null }[] | null> => ipcRenderer.invoke('countdownFile:import'),
    /** Round 65: how far the smaller copy of a large background has come while a design is exported. */
    /** Round 66: stops the smaller copy being made (the background is then left out). */
    cancelShrink: (): Promise<boolean> => ipcRenderer.invoke('export:cancelShrink'),
    onShrinkProgress: (cb: (p: { label: string; attempt: number; percent: number; done: boolean }) => void) => on<{ label: string; attempt: number; percent: number; done: boolean }>('export:shrinkProgress', cb)
  },
  vmix: {
    state: (): Promise<VmixState | null> => ipcRenderer.invoke('vmix:state'),
    onState: (cb: (s: VmixState) => void): (() => void) => on<VmixState>('vmix:state', cb),
    run: (action: VmixAction): Promise<VmixState> => ipcRenderer.invoke('vmix:run', action),
    addInput: (): Promise<VmixState> => ipcRenderer.invoke('vmix:addInput'),
    check: (s: VmixSettings, password?: string): Promise<{ version: string; edition: string; inputs: number }> => ipcRenderer.invoke('vmix:check', s, password),
    passwordInfo: (): Promise<{ hasPassword: boolean; canBeStored: boolean }> => ipcRenderer.invoke('vmix:passwordInfo'),
    setPassword: (pw: string | null): Promise<{ hasPassword: boolean; canBeStored: boolean }> => ipcRenderer.invoke('vmix:setPassword', pw)
  },
  // Round 59: OBS over obs-websocket.
  obs: {
    state: (): Promise<ObsState | null> => ipcRenderer.invoke('obs:state'),
    onState: (cb: (s: ObsState) => void): (() => void) => on<ObsState>('obs:state', cb),
    run: (c: ObsCommand): Promise<ObsState> => ipcRenderer.invoke('obs:run', c),
    addSource: (): Promise<ObsState> => ipcRenderer.invoke('obs:addSource'),
    check: (s: ObsSettings, password?: string): Promise<{ version: string; scenes: number }> => ipcRenderer.invoke('obs:check', s, password),
    passwordInfo: (): Promise<{ hasPassword: boolean; canBeStored: boolean }> => ipcRenderer.invoke('obs:passwordInfo'),
    setPassword: (pw: string | null): Promise<{ hasPassword: boolean; canBeStored: boolean }> => ipcRenderer.invoke('obs:setPassword', pw)
  },
  dmx: {
    status: (): Promise<{ on: boolean; scene: string | null; fading: boolean; error: string | null }> => ipcRenderer.invoke('dmx:status'),
    run: (sceneId: string, fadeMs: number): Promise<{ on: boolean; scene: string | null; fading: boolean; error: string | null }> => ipcRenderer.invoke('dmx:run', sceneId, fadeMs)
  },
  viewerChat: {
    state: (): Promise<ViewerChatState> => ipcRenderer.invoke('viewerChat:state'),
    clear: (): Promise<void> => ipcRenderer.invoke('viewerChat:clear'),
    keyInfo: (): Promise<{ hasKey: boolean; persistent: boolean }> => ipcRenderer.invoke('viewerChat:keyInfo'),
    setKey: (key: string | null): Promise<{ hasKey: boolean; persistent: boolean }> => ipcRenderer.invoke('viewerChat:setKey', key),
    facebookInfo: (): Promise<{ hasKey: boolean; persistent: boolean }> => ipcRenderer.invoke('viewerChat:facebookInfo'),
    setFacebookToken: (token: string | null): Promise<{ hasKey: boolean; persistent: boolean; page: string }> => ipcRenderer.invoke('viewerChat:setFacebookToken', token),
    twitchInfo: (): Promise<{ hasKey: boolean; persistent: boolean }> => ipcRenderer.invoke('viewerChat:twitchInfo'),
    setTwitchApp: (app: string | null): Promise<{ hasKey: boolean; persistent: boolean }> => ipcRenderer.invoke('viewerChat:setTwitchApp', app),
    onUpdate: (cb: (s: ViewerChatState) => void) => on<ViewerChatState>('viewerChat:update', cb)
  },
  app: {
    onMessage: (cb: (m: { kind: 'info' | 'notice'; text: string }) => void) => on<{ kind: 'info' | 'notice'; text: string }>('app:message', cb)
  },
  fonts: {
    list: (): Promise<FontFile[]> => ipcRenderer.invoke('fonts:list'),
    pickOwn: (): Promise<{ token: string; fileName: string; size: number; guess: { family: string; weight: number; style: 'normal' | 'italic' }; from?: 'file' | 'name'; faces?: { index: number; family: string; weight: number; style: 'normal' | 'italic'; fullName?: string }[] } | null> => ipcRenderer.invoke('fonts:pickOwn'),
    addOwn: (token: string, o: { family: string; weight: number; style: 'normal' | 'italic'; share: boolean; index?: number }): Promise<FontFile> => ipcRenderer.invoke('fonts:addOwn', token, o),
    removeOwn: (file: string): Promise<boolean> => ipcRenderer.invoke('fonts:removeOwn', file),
    onChanged: (cb: (f: FontFile[]) => void) => on<FontFile[]>('fonts:changed', cb)
  },
  ptz: {
    command: (cmd: PtzCommand): Promise<void> => ipcRenderer.invoke('ptz:command', cmd),
    onUsb: (cb: (r: { cmd: PtzCommand; speed: number }) => void) => on<{ cmd: PtzCommand; speed: number }>('ptz:usb', cb)
  },
  sermon: {
    get: (playlistId: number): Promise<SermonNotes> => ipcRenderer.invoke('sermon:get', playlistId),
    save: (playlistId: number, n: { title: string; body: string }): Promise<string> => ipcRenderer.invoke('sermon:save', playlistId, n),
    exportPdf: (playlistId: number): Promise<TransferOutcome | null> => ipcRenderer.invoke('sermon:exportPdf', playlistId)
  },
  chordChart: {
    export: (kind: 'song' | 'playlist', id: number, o: ChordChartOptions): Promise<TransferOutcome | null> => ipcRenderer.invoke('chordChart:export', kind, id, o)
  },
  diagnostics: {
    get: (): Promise<string> => ipcRenderer.invoke('diagnostics:get'),
    copy: (): Promise<void> => ipcRenderer.invoke('diagnostics:copy'),
    /** Round 175: the report, the settings for the stream and the log of the last day in one file; its path, or null. */
    save: (): Promise<string | null> => ipcRenderer.invoke('diagnostics:save'),
    openLogs: (): Promise<void> => ipcRenderer.invoke('diagnostics:openLogs'),
    /** Round 52: writes an error from this window to the log file (fire and forget). */
    report: (r: { where: string; message: string; stack?: string }): void => ipcRenderer.send('diagnostics:report', r)
  },
  session: {
    recovery: (): Promise<RecoveryOffer | null> => ipcRenderer.invoke('session:recovery'),
    dismissRecovery: (): Promise<void> => ipcRenderer.invoke('session:dismissRecovery')
  },
  audience: {
    open: (): Promise<AudienceStatus> => ipcRenderer.invoke('audience:open'),
    close: (): Promise<AudienceStatus> => ipcRenderer.invoke('audience:close'),
    setFullscreen: (on: boolean): Promise<AudienceStatus> => ipcRenderer.invoke('audience:setFullscreen', on),
    requestWindowed: (): Promise<AudienceStatus> => ipcRenderer.invoke('audience:requestWindowed'),
    status: (): Promise<AudienceStatus> => ipcRenderer.invoke('audience:status'),
    /** What the audience screen shows now, as a small JPEG data URL (null when it is closed). */
    snapshot: (): Promise<string | null> => ipcRenderer.invoke('audience:snapshot'),
    onStatus: (cb: (s: AudienceStatus) => void) => on<AudienceStatus>('audience:status', cb)
  }
}

contextBridge.exposeInMainWorld('api', api)
type RemoteNav = { type: 'next' | 'previous' | 'black'; clicker?: boolean; move?: boolean } | { type: 'back' } | { type: 'goto'; slideId: string } | { type: 'streamSend'; slideId: string } | { type: 'sermon'; op: 'next' | 'previous' } | { type: 'item'; op: 'next' | 'previous' } | { type: 'scripture'; version: string; reference: string } | { type: 'quickShow'; text: string } | { type: 'quickPhoto'; assetId: number; name: string } | { type: 'quickVideo'; assetId: number; name: string } | { type: 'note'; text: string } | { type: 'quickClear' }
export type Api = typeof api
