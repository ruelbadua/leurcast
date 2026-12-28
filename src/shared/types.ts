import type { SongArrangement } from './arrangements'
import type { TextMotion } from './textMotion'
import type { StreamSchedule } from './streamSchedule'
import type { ViewerChatSettings } from './viewerChat'
import type { RemoteDesign } from './remoteDesign'
import type { ElementAnimation } from './animation'
import type { AudioGenres, AudioPlaylist } from './audioBin'
import type { LineStyle, ElementFx, Fill, ShapeKind } from './design'
import type { Look, Macro, SlideCues } from './macros'
import type { Timelines } from './timeline'
import type { DmxSettings } from './dmx'
import type { NetworkSettings } from './remote'
import type { CameraSettings } from './camera'
import type { RecordSettings } from './record'
import type { StreamSettings } from './stream'
import type { CcliSettings } from './ccli'
import type { MidiSettings } from './midi'
import type { Output2Settings } from './output2'
import type { AudienceLayout } from './audienceLayout'
export interface TextFormat {
  fontFamily: string
  fontScale: number // percent of the default size
  bold: boolean
  align: 'left' | 'center' | 'right'
  color: string // #rrggbb
  lineHeight: number
  shadow: boolean
  vAlign: 'top' | 'middle' | 'bottom'
  margin: number // percent of the screen, keeps text inside projector overscan
  // More styling (all optional; missing means off):
  italic?: boolean
  underline?: boolean
  strike?: boolean
  letterSpacing?: number // hundredths of the font size, -10..50
  caps?: 'none' | 'upper' | 'lower' | 'title'
  boxColor?: string // a coloured background behind the text ('' or missing = none)
  boxOpacity?: number // 0..100
  boxRadius?: number // corner rounding, hundredths of the font size, 0..100
  boxPad?: number // space around the text, hundredths of the font size, 0..100
  boxStyle?: 'block' | 'lines' // one panel behind the whole text, or a highlight behind each line
  weight?: number // 100..900; overrides bold when set
  noWrap?: boolean // lines never wrap (PowerPoint's "Wrap text in shape" turned off); long lines run past the box
  // Round 44 (Canva-style text options):
  opacity?: number // 10..100, how solid the words are (100 = fully)
  dir?: 'ltr' | 'rtl' // Round 44 only: read as `orient` when that is missing
  vertical?: boolean // Round 44 only: read as orient 'ttb' when `orient` is missing
  orient?: TextOrient // Round 45: text direction and angle
  justify?: boolean // lines stretched to both edges
  effect?: TextEffect
  effectColor?: string // #rrggbb for the effects that use a second colour
  list?: 'none' | 'bullet' | 'number' // each line starts with a bullet or its number
}

/** Round 45: which way the words run. ltr/rtl force the reading order (any script); ttb/btt run the lines down or up the box; stacked and
 * vertical put upright letters one under another (columns left to right, or right to left); the angles and rotations turn the whole text. */
export type TextOrient = 'ltr' | 'rtl' | 'ttb' | 'btt' | 'stacked' | 'vertical' | 'angleCcw' | 'angleCw' | 'up' | 'down'

export type TextEffect = 'none' | 'lift' | 'hollow' | 'splice' | 'outline' | 'echo' | 'glitch' | 'neon' | 'background' | 'glow' | 'block' | 'cast' | 'sticker' | 'press'


/** An image or video behind the text. Videos are muted and loop. */
export interface BackgroundMedia {
  assetId: number // 0 for a built-in motion loop
  kind: 'image' | 'video' | 'motion'
  motion?: string // built-in motion loop id (shared/motionLoops), when kind is 'motion'
  dim: number // 0..80, percent of black laid over the media so text stays readable
  fit: 'cover' | 'contain'
  // Round 179, pictures and videos (missing = as before). `tint` also works on motion loops: the colour laid over with `dim`.
  posX?: number // 0..100, which part shows when it is cut to fit
  posY?: number
  zoom?: number // 100..300 percent
  blur?: number // 0..40, pictures only
  flip?: boolean
  tint?: string // #rrggbb; black when missing
}

export interface MediaRef { id: number; kind: 'video' | 'audio'; title: string }

/** A box on a slide: positioned text or a picture. Positions and sizes are percentages of the slide. */
export interface SlideElement {
  id: string
  kind: 'text' | 'image' | 'web' | 'shape' | 'camera' // 'web': a web page, its https address is in `text`. 'shape': a filled shape. 'camera': the live camera (video input)
  x: number
  y: number
  w: number
  h: number
  text: string // text elements
  format: Partial<TextFormat> | null // overrides of the slide's text format (text elements)
  assetId: number | null // image elements
  fit: 'cover' | 'contain'
  crop?: { l: number; t: number; r: number; b: number } // pictures: share hidden on each side; the rest is stretched to the box (as PowerPoint does)
  animation?: ElementAnimation | null // how the box builds in when its slide goes live
  shape?: ShapeKind // shape objects
  fill?: Fill // shape objects: colour, gradient, picture, video or the live camera
  fx?: ElementFx // effects on this object (see shared/design)
  input?: CameraInput // camera objects: which camera (and its sound) to show; the camera in Settings when absent
  icon?: string // Round 179, shape 'icon': which drawing (shared/slideIcons)
  line?: LineStyle // shape 'line': thickness, dashes and ends; shape 'icon': the thickness of its strokes
  // Round 179: for the slide designer only; liveSlideOf leaves them out, and a hidden object with them.
  name?: string // the name in the Layers list
  groupId?: string // objects that move together
  locked?: boolean // cannot be picked or moved on the slide by accident
  hidden?: boolean // not shown on any screen
}
/** A camera chosen for one camera object or item: the device, a name for it, and whether its own sound is heard. */
export interface CameraInput { deviceId: string; deviceLabel: string; label: string; audio: boolean; mirror?: boolean }
/** A slide that starts playback (video on the audience screen, or audio) instead of changing the picture. */
export interface MediaAction { type: 'playMedia'; asset: MediaRef }

/**
 * Round 44: background music a slide starts (or stops) when it goes live. It plays in the background music player, so it keeps
 * going under the next slides until another slide changes it, and the operator can pause or fade it there as always.
 */
export interface SlideMusic { assetId: number; title: string; action: 'play' | 'stop'; volume?: number /* 0..100, the player's volume when it starts */ }

export interface Slide {
  id: string
  text: string
  background: string // #rrggbb
  format?: TextFormat // resolved formatting; default look when absent
  media?: BackgroundMedia | null
  elements?: SlideElement[] // when present, these are drawn instead of `text`
  action?: MediaAction
  transition?: { type: TransitionType; durationMs: number } | null // this slide's own way of arriving; overrides the default transition
  advanceSec?: number | null // when set, the next slide goes live by itself this many seconds after this one
  notes?: string // private presenter notes. Only the operator's lists carry them: they are removed when a slide goes live, and reach the stage display (never the audience) through the stage feed
  chords?: string // the slide's lyrics with inline chords as the band plays them, for the stage display. Operator side only: removed when the slide goes live
  chordKey?: string // the key those chords are in, used to show them as Nashville numbers. Removed when the slide goes live
  chordMode?: 'letters' | 'numbers' // how the song wants the stage to show its chords. Removed when the slide goes live
  label?: string // the section or slide name (shown to the stage display)
  group?: string // the song or presentation it belongs to (shown to the stage display)
  footer?: string // a small credit line at the bottom of the slide (song copyright / CCLI)
  alt?: string // second-language lyrics, drawn smaller under the main text
  color?: string // colour label on the slide card (operator only, never shown on a screen)
  motion?: TextMotion // how the words arrive and leave (shared/textMotion)
  songId?: number // the library song this slide comes from, for the CCLI usage count. Operator side only: removed when the slide goes live
  hotkey?: string // a key that puts this slide on screen (from a presentation slide)
  countdown?: import('./countdownItem').CountdownCue // a countdown service item: going live starts the countdown screen instead of changing the slide
  music?: SlideMusic // background music this slide starts or stops (operator side: removed when the slide goes live)
}

/** What the audience screen shows. `black` is an independent override. */
export interface OutputFrame {
  text: string
  background: string
  format: TextFormat
  media: BackgroundMedia | null
  elements: SlideElement[] | null
  black: boolean
  test: boolean // show the alignment test pattern
  build: number // clicks played on this slide: elements with animation.step <= build are shown
  transition: { type: TransitionType; durationMs: number } | null // the slide's own transition, when it has one
  footer?: string // the credit line under the text ('' or missing = none)
  alt?: string // second-language lyrics under the main text (missing = none)
  motion?: TextMotion // how the words arrive and leave (missing = with the slide transition)
}

export interface LiveState {
  current: Slide | null
  black: boolean
  textCleared: boolean
  bgCleared: boolean
  frozen: { text: string; background: string; format: TextFormat; media: BackgroundMedia | null; elements: SlideElement[] | null; build: number; transition: { type: TransitionType; durationMs: number } | null; footer?: string; alt?: string } | null
  testPattern: boolean
  cut: boolean // the last command asked for an instant change (no transition)
  back?: boolean // round 222: the operator went back to the live slide, so a web presentation on it shows the page it was left on
  build: number // animation clicks played on the live slide; reset by every new slide
  zoom: ZoomState // magnification of the live slide; reset by every new slide
  rehearsal: boolean // true only in the operator's view: outputs are not following the operator
  stageToo?: boolean // round 224: rehearsing, and the stage display follows the operator (the audience and browser screens do not)
  revision: number
}

/** Zoom into the live slide. x and y are the point (percent of the slide) that stays in view. */
export interface ZoomState { scale: number; x: number; y: number }

export type LiveCommand =
  | { type: 'goLive'; slide: Slide; cut?: boolean; /** Round 222: the operator went back to it (Previous, or back to the service). */ back?: boolean }
  | { type: 'black' } // toggles
  | { type: 'clearText' }
  | { type: 'clearBackground' }
  | { type: 'clearAll' }
  | { type: 'freeze' } // toggles
  | { type: 'testPattern' } // toggles
  | { type: 'zoom'; scale: number; x: number; y: number }
  | { type: 'build'; delta: 1 | -1 } // play the next animation click, or step one back

export type TransitionType = 'cut' | 'fade' | 'dissolve' | 'push' | 'rise' | 'zoom' | 'wipe' | 'cover' | 'drop' | 'circle'
  | 'back' | 'lift' | 'split' | 'diagonal' | 'diamond' | 'blur' | 'far' | 'turn' // Round 193

export interface Settings {
  churchName: string
  audienceDisplayId: number | null // null = automatic (first non-primary display)
  outputWidth: number
  outputHeight: number
  language: string // operator interface language: one of the 14 codes in shared/i18n
  appearance: import('./appearance').AppearanceId // the window style: surfaces, lines and text
  accentTheme: string // the accent theme id (see shared/appearance); independent of the window style
  uiScale: number // percent; makes the operator interface larger or smaller (70..160)
  accentColor: string // #rrggbb: the colour used when the accent theme is 'custom'
  transitionMs: number
  transitionType: TransitionType
  transitionDurations: Partial<Record<TransitionType, number>> // each transition's own length in ms (transitionMs is the chosen one's)
  shortcuts: Record<string, string[]> // overrides of the default key bindings
  songMaxLines: number // lines per slide when auto-splitting lyrics
  stageDisplayId: number | null // null = automatic (a display that is not the main or audience one)
  stageLayoutId: string // the layout chosen by hand
  stageAuto: import('./stageAuto').StageAuto // round 190: a layout for each kind of slide, switched by itself
  stageQuick: string[] // the stage layouts offered as quick buttons under the Live monitor (ids, at most six)
  stageLayouts: StageLayout[] // your own stage layouts (the built-in ones are always available)
  timers: TimerDef[]
  countdown: CountdownScreen // the full-screen countdown (edited in the Countdown window)
  messages: MessageDef[]
  props: PropDef[]
  /** Round 145: pre-service scenes the stream plays on its own (shared/streamScenes.ts). */
  streamScenes: import('./streamScenes').StreamScene[]
  /** Round 146: the stream's own layout: background, the program in a box, logo and words (shared/streamLayout.ts). */
  streamLayout: import('./streamLayout').StreamLayout
  /** Round 147: saved stream layouts to switch between (streamLayout is the one in use; shared/streamLayout.ts). */
  streamLayouts: import('./streamLayout').SavedStreamLayout[]
  /** Round 149: the stream's program transition (camera, layout, scenes; shared/streamTransition.ts). */
  streamTransition: import('./streamTransition').StreamTransition
  /** Round 151: named transitions (shared/presets.ts), picked from the stream bar and scene steps. */
  transitionPresets: import('./presets').TransitionPreset[]
  /** Round 151: named camera layouts (the whole layout: kind, size, place, background), for the stream or the projector. */
  cameraPresets: import('./presets').CameraPreset[]
  /** Round 152: the last two-camera check on this computer (shared/twoCamera.ts), or null: never run. */
  twoCameraCheck: import('./twoCamera').TwoCameraCheck | null
  bible: BibleSettings
  videoAutoplay: boolean // a file picked in the Media library starts at once (Go Live on a video item always starts it, Round 81)
  advanceAfterMedia: boolean // move to the next slide when a video or audio file finishes
  defaultThemeId: number | null // theme applied to newly created songs
  scratchSlides: Slide[] // Phase 1 only; replaced by songs/presentations in Phase 2+
  macros: Macro[] // one-button sequences of actions
  looks: Look[] // saved arrangements of props, stage layout, camera layout and transition
  slideCues: SlideCues // slide -> macro that runs when the slide goes live
  timelines: Timelines // round 56: service item -> timed cues after its first slide goes live
  dmx: DmxSettings // round 56: stage lighting over Art-Net / sACN
  audioPlaylists: AudioPlaylist[]
  audioGenres: AudioGenres // audio file id -> genre, for grouping background music
  remoteDesign: RemoteDesign // how the phone remote looks (shared/remoteDesign)
  network: NetworkSettings // phone remote and OBS/vMix browser sources
  outputKey: string // secret in browser-source addresses; created the first time it is needed
  controlKey?: string // Round 52: the Control API's secret key (Stream Deck, Companion); created when the API is first turned on
  stream: StreamSettings // where and how to stream (the stream key itself is kept apart, encrypted)
  recording: RecordSettings // where and how to record the service to a file
  camera: CameraSettings // a camera or capture card shown with the slides
  streamSchedule: StreamSchedule[] // streams that start (and stop) by themselves
  viewerChat: ViewerChatSettings // reading the online audience's chat (YouTube, Twitch)
  audioOutput: AudioOutputSettings // which speakers or sound card plays the room's media and the background music
  watermark: WatermarkSettings // church logo or watermark on the audience output
  ccli: CcliSettings // song credits on screen and the CCLI usage count
  secondLanguage: SecondLanguageSettings // second-language lyrics under the main words
  midi: MidiSettings // MIDI notes and controllers that run macros and live commands
  extraOutputs: import('./extraOutputs').ExtraOutput[] // round 190: LED side walls and more audience screens
  output2: Output2Settings // the second audience screen (another projector, the lobby, an overflow room)
  audienceLayout: AudienceLayout // where lyrics and the song credit sit on the audience screen (Audience display editor)
  performance: import('./performance').PerformanceSettings // the performance profile and what it turns on and off
  ui: import('./uiPrefs').UiPrefs // the operator's own arrangement of the app (sidebars, pager, icon colours, notes…)
  outputMapping: import('./outputMap').OutputMapping
  updates: import('./updates').UpdateSettings
  splashScreen: boolean // the LeurCast splash screen while the app starts
  readyMessages: string[] // round 206: the operator's ready-made messages in Chat
  setupChecklistDone: boolean // the first-run checklist was dismissed (it stays in Help)
  confirmQuit: boolean // ask before LeurCast closes // automatic updates from GitHub Releases // where the picture goes on each screen, its shape, and edge blending
  schedule: import('./schedule').ScheduledAction[] // actions that run by themselves at set times (countdown, macros, go live…)
  ducking: import('./ducking').DuckingSettings // background music gets quieter under videos and camera sound
  cameraAudioMuted: boolean // a camera object's own sound is off until the operator turns it on
  livePreviews: boolean // play videos and motion loops in the operator's previews and slide cards (off = still pictures, lighter)
  /** Round 77: the playing video on the stage display and the operator's Live monitor. 'auto': plays, and turns to a still picture
   *  when the audience screen struggles; 'always': always plays; 'still': only the audience screens play it. Older settings: 'auto'. */
  videoCopies?: 'auto' | 'always' | 'still'
  /** Round 84: heavy videos (bigger than 1920 × 1080, not H.264, 10-bit, above 60 frames a second) get a 1080p H.264 copy on import. */
  smoothVideos?: boolean
  monitorDock: 'rail' | 'top' // where the Preview and Live monitors sit: the right column, or above the slides
  serviceStarts: import('./serviceStart').ServiceStarts // each service's start time (service id → "HH:MM"), for the automatic countdown
  autoCountdown: boolean // start the countdown by itself before a service's start time, and the service clock at it
  motionDesigns: import('./motionDesigns').MotionDesign[] // round 44: the operator's own motion loops (the motion loop editor)
  countdownDesigns: import('./countdownCustom').CustomCountdownDesign[] // round 58: countdown designs made in the Countdown designer
  screenNames: import('./screenNames').ScreenNames // round 58: the operator's names for the audience, stage and second screens
  vmix: import('./vmix').VmixSettings // round 58: the vMix connection (switching, overlays, stream and recording)
  autoBackup: import('./autoBackup').AutoBackupSettings // round 69: automatic backups (how often, how many, folder)
  storageCleanup: import('./storageCleanup').CleanupSettings // round 69: remove unused internal files after 30 days
  liveCountdowns: 'auto' | 'full' | 'light' // round 65: how hard the premium live countdowns work (light: 30 fps, fewer sparks)
  obs: import('./obs').ObsSettings // round 59: the OBS connection over obs-websocket (scenes, LeurCast's source, stream and recording)
}

/** How second-language lyrics look on the audience screen. */
export interface SecondLanguageSettings {
  show: boolean // turn every song's second language on or off at once
  scale: number // percent of the main text size (40..100)
  color: string // #rrggbb
  italic: boolean
}

export interface WatermarkSettings {
  enabled: boolean
  assetId: number | null // an image from the media library
  corner: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'
  sizePct: number // width as a percent of the screen, 3..40
  opacity: number // percent, 10..100
  showOnStage: boolean
  x?: number // free position (percent of the screen, top-left of the logo), set in the Audience display editor; missing = the corner
  y?: number
}

export interface DisplayInfo {
  id: number
  label: string
  primary: boolean
  width: number
  height: number
}

export interface AudienceStatus {
  open: boolean
  mode: 'closed' | 'fullscreen' | 'windowed'
  displayLabel: string | null
  warning: string | null
}

export interface DisplayEvent {
  type: 'added' | 'removed' | 'changed'
}

// ---------- Songs (Phase 2) ----------
export interface SongSlide {
  id: string
  body: string
  background: string | null // null = use the song's background
  media: BackgroundMedia | 'none' | null // null = use the song's media, 'none' = no media on this slide
  format: Partial<TextFormat> | null // per-slide overrides of the song's text format
  alt?: string // the same words in a second language, shown under the main lyrics ('' or missing = none)
  color?: string // colour label (shared/slideColors); missing = the section's colour
  motion?: TextMotion // how this slide's words arrive and leave
  notes?: string // presenter notes for this slide (stage display only)
}

export interface SongSection {
  id: string
  kind: string // intro, verse, pre-chorus, chorus, bridge, tag, ending, interlude, custom
  label: string // user-customizable display name
  slides: SongSlide[]
}

export interface SongInput {
  title: string
  author: string
  copyright: string
  licenseInfo: string
  ccliNumber: string
  language: string
  tags: string
  key?: string // the key the chords are written in: G, Bb, Em. Empty when not set
  stageKey?: string // the key the band plays in today. Empty or missing = the written key. The stored chords are never changed by this
  chordMode?: 'letters' | 'numbers' // whether the stage shows chords as letters or as Nashville numbers. Missing = letters
  background: string // #rrggbb default slide background
  backgroundMedia: BackgroundMedia | null
  format: TextFormat // default text formatting for every slide in the song
  originalImport: string | null // untouched pasted text, kept for imported songs
  sections: SongSection[]
  arrangements?: SongArrangement[] // named orders of the sections (see shared/arrangements)
}

export interface SongFull extends SongInput {
  id: number
  createdAt: string
  updatedAt: string
}

export interface SongSummary {
  id: number
  title: string
  author: string
  tags: string
  updatedAt: string
  slideCount: number
}

export interface SongListQuery { query: string; trashed: boolean }
export interface DuplicateQuery { title: string; firstSlide: string; excludeId?: number }
export interface DuplicateMatch { id: number; title: string; reason: 'title' | 'lyrics' }

// ---------- Playlists (Phase 3) ----------
export interface PlaylistSlide {
  id: string; text: string; background: string; label: string; format: TextFormat
  media: BackgroundMedia | null
  elements?: SlideElement[]
  motion?: TextMotion // how the words arrive and leave
  hotkey?: string // a key that puts this slide on screen
  action?: MediaAction
  countdown?: import('./countdownItem').CountdownCue // a countdown item
  music?: SlideMusic // round 44: background music the slide starts or stops
  advanceSec?: number | null
  transition?: { type: TransitionType; durationMs: number } | null // the slide's own transition
  notes?: string // the slide's presenter notes (presentation slides)
  chords?: string // a song slide's chords (inline) as the band plays them, for the stage display
  chordKey?: string // the key those chords are in
  chordMode?: 'letters' | 'numbers' // how the song wants the stage to show them
  alt?: string // song slides: the words in a second language
  color?: string // colour label shown on the slide card (operator only)
  colorAuto?: string // song slides: the section's colour, used when no label is chosen
}

export interface PlaylistItem {
  id: number
  type: 'song' | 'slide' | 'media' | 'presentation' | 'bible'
  refId: number | null // song id for song items, media asset id for media items
  title: string
  subtitle: string
  notes: string // operator-only; never part of any live slide
  transpose: number // song items: half steps the chords are moved for this service only (-11..11); the library song is not changed
  baseKey: string // song items: the key the song is saved in
  missing: boolean // referenced song no longer exists
  inTrash: boolean // referenced song is in Deleted songs (still playable)
  group: string // the service group this item sits in ('' = none)
  slides: PlaylistSlide[] // ids are `${itemId}:${slideId}` so the same song can appear twice
  slideOrder?: number[] // the item's own slide order for this service (positions in the original), when it has one
  credit?: string // song items: the song's credit (title, author, copyright, CCLI song number); '' when it has none
  custom: { title: string; text: string; background: string; media: BackgroundMedia | null; color?: string; countdown?: import('./countdownItem').CountdownCue; music?: SlideMusic } | null
  serviceBackground?: BackgroundMedia // songs and presentations: the background set for this service only (every slide shows it)
  source?: 'powerpoint' | 'camera' // presentations brought in from a PowerPoint file, or a live camera item
  plannedSec?: number | null // service timing: how long it is planned to take
  hotkey?: string | null // the key that puts it on screen
  arrangement?: { id: string; name: string; short: string } | null // songs: the arrangement used in this service
  arrangements?: { id: string; name: string }[] // songs: the arrangements the song has
}

export interface PlaylistMeta { name: string; eventName: string; serviceDate: string | null; isTemplate: boolean }

export interface PlaylistFull extends PlaylistMeta {
  id: number
  activeItemId: number | null
  updatedAt: string
  items: PlaylistItem[]
}

export interface PlaylistSummary extends PlaylistMeta { id: number; itemCount: number; updatedAt: string; group: string }

export type NewItem =
  | { type: 'song'; songId: number }
  | { type: 'slide'; title: string; text: string; background: string; media?: BackgroundMedia | null; countdown?: import('./countdownItem').CountdownCue; music?: SlideMusic }
  | { type: 'media'; assetId: number }
  | { type: 'presentation'; presentationId: number; slides?: number[] } // slides: only these (positions), e.g. one slide sent from a presentation
  | { type: 'bible'; translation: string; reference: string; options: BibleOptions }

export interface ItemPatch {
  notes?: string; transpose?: number
  slide?: { title: string; text: string; background: string; media?: BackgroundMedia | null; color?: string; countdown?: import('./countdownItem').CountdownCue; music?: SlideMusic }
  bible?: { translation: string; reference: string } // a Bible item: a different passage or translation, same look
  slideOrder?: number[] | null // song, presentation and Scripture items: the slides' order for this service only (positions); null = the original order
  assetId?: number // a media item: a different file from the library
  /** A background for every slide of this item in this service (songs, presentations, Scripture, text slides); null takes it away again. */
  background?: BackgroundMedia | null
  plannedSec?: number | null // how long the item is planned to take (service timing); null = not planned
  hotkey?: string | null // a key that puts this item on screen ("G", "Shift+1"); null = none
  arrangement?: string | null // a song item: which of the song's arrangements this service uses; null = the song as written
}
export interface DuplicateOptions { name?: string; asTemplate?: boolean }

// ---------- Import / export, sample content, recent items ----------
export interface ImportItem { name: string; song: SongInput; duplicates: DuplicateMatch[]; warnings: string[]; adds?: number /* arrangements the same song here does not have */ }
export interface ImportPreview { items: ImportItem[]; errors: string[] }
/** The most songs one import takes (Round 188: a whole library; it was 500). */
export const MAX_IMPORT_SONGS = 5000
export interface ImportResult { created: number; failed: { title: string; error: string }[] }

export type ExportItem =
  | { type: 'song'; song: SongInput; notes: string }
  | { type: 'slide'; title: string; text: string; background: string; notes: string }
export interface PlaylistExport {
  format: 'worship-presenter/playlist'
  version: number
  exportedAt: string
  playlist: PlaylistMeta
  items: ExportItem[]
}
/** Round 112: a playlist export with its files (.shepbackup), before it is brought in. */
export interface PlaylistPackagePreview {
  kind: 'package'; names: string[]; items: number; songs: number; presentations: number; mediaWithFiles: number; mediaMissing: number; bytes: number
}
export interface PlaylistPackageResult { playlistIds: number[]; songs: number; presentations: number; media: number; missing: number; warnings: string[] }
export interface PlaylistImportPreview {
  kind?: 'json'
  playlist: PlaylistExport
  slideItems: number
  songsMatched: number
  songsNew: number
}
export interface PlaylistImportResult { playlist: PlaylistFull; songsCreated: number; songsReused: number; notes?: string[] }

export interface RecentItem { type: 'song' | 'playlist'; id: number; title: string; subtitle: string; at: string }
export interface SampleResult { songsAdded: number; playlistsAdded: number }
export type SongFileFormat = 'native' | 'openlyrics' | 'text' | 'chordpro'
export interface TransferOutcome { oneLanguage?: number /* songs whose second language the format has no place for */; count: number; location: string; skipped?: number; media?: number; missing?: number }

// ---------- Media library, playback, themes (Phase 5) ----------
export type MediaType = 'image' | 'video' | 'audio'
export type MediaCategory = 'image' | 'video' | 'audio' | 'background' | 'motion' | 'logo' | 'other' // motion: imported motion loops (round 43b)

export interface MediaAsset {
  id: number
  category: MediaCategory
  type: MediaType
  mime: string
  name: string
  fileName: string // inside the managed media folder
  sha256: string
  sizeBytes: number
  width: number | null
  height: number | null
  durationMs: number | null
  hasThumbnail: boolean
  probeError: string | null // set when the file could not be read by the player
  createdAt: string
  deleted: boolean
  markers?: import('./markers').MediaMarker[] // named points to jump to (videos and sound files)
}

export interface MediaListQuery { query: string; type: MediaType | null; category: MediaCategory | null; trashed: boolean }
export interface MediaMeta { width: number | null; height: number | null; durationMs: number | null; thumbnail: string | null; probeError: string | null }
export interface MediaUsage { songs: string[]; themes: string[]; playlists: string[]; presentations: string[]; total: number }
/** Round 84: a video's smooth copy: why it was heavy (empty when it already played easily) and the library entry afterwards. */
export interface MediaSmoothResult { asset: MediaAsset; reasons: string[]; changed: boolean }
export interface MediaImportResult {
  added: MediaAsset[]; duplicates: { name: string; existing: string }[]; errors: string[]
  /** Round 112: the library file for each path that came in (new or already there), in the order given. */
  picked?: MediaAsset[]
}
/** Round 112: a missing library file, where it was brought in from, and whether a file is there now. */
export interface MissingMedia { id: number; name: string; type: MediaType; sourcePath: string | null; sourceFound: boolean }

export interface MediaState {
  asset: MediaRef | null
  playing: boolean // what the operator asked for
  volume: number // 0..1
  muted: boolean
  loop: boolean
  seek: { ms: number; token: number } | null
  // reported back by the audience screen
  positionMs: number
  durationMs: number
  status: 'idle' | 'loading' | 'playing' | 'paused' | 'ended' | 'error'
  error: string | null
  // Round 77: how the audience screen copes. `heavy`: it dropped many frames two seconds in a row while playing this file, so the
  // stage display and the operator's monitors show a still picture instead of decoding more copies (until the file is stopped or changed).
  dropRate?: number
  heavy?: boolean
  /** Round 162: no audience screen is showing it (closed, or reloading after a crash): LeurCast keeps its time running. */
  detached?: boolean
}
export type MediaCommand =
  | { type: 'load'; asset: MediaRef; autoplay: boolean }
  | { type: 'play' } | { type: 'pause' } | { type: 'stop' }
  | { type: 'seek'; ms: number }
  | { type: 'volume'; value: number }
  | { type: 'mute'; muted: boolean }
  | { type: 'loop'; loop: boolean }
export interface MediaReport { positionMs: number; durationMs: number; status: MediaState['status']; error: string | null; dropRate?: number } // Round 77: share of frames the audience screen dropped in the last second (0–1)

export interface ThemeData { background: string; media: BackgroundMedia | null; format: TextFormat }
export interface Theme { id: number; name: string; category: string; builtin: boolean; data: ThemeData; updatedAt: string }

// ---------- Bible and presentations (Phase 6) ----------
export interface BibleTranslation {
  id: number
  abbreviation: string
  name: string
  language: string
  copyright: string
  license: string
  verseCount: number
  importedAt: string
}
export interface BibleVerse { book: number; chapter: number; verse: number; text: string; alt?: string; alts?: Record<string, string> } // alts: round 190, in any further versions, by short name. alt: the same verse in the second translation, when one is shown
export interface BibleHit extends BibleVerse { reference: string }
/** Inclusive range. v2 = 999 means "to the end of the chapter". */
export interface BibleRange { c1: number; v1: number; c2: number; v2: number }
export interface BibleRef { book: number; ranges: BibleRange[] }

export interface BibleOptions {
  combinePicked?: boolean // several picked verses go on one slide, sized to fit (missing = yes)
  parallel?: string // a second translation (its short name) shown with the first; missing = none
  parallelMore?: string[] // round 190: further versions to compare (four in all, with the first)
  parallelLayout?: 'side' | 'stacked' // the two translations side by side (default) or one above the other
  versesPerSlide: number // 1..6
  maxChars: number // longest text on one slide; longer verses are split, never cut
  showVerseNumbers: boolean
  showReference: boolean
  referenceStyle: 'full' | 'short'
  showTranslation: boolean
  background: string
  media: BackgroundMedia | null
  format: TextFormat
}
export interface BibleSettings {
  translation: string | null // abbreviation last used
  recents: { translation: string; reference: string }[]
  options: BibleOptions
}
export interface BiblePassage {
  translation: BibleTranslation
  reference: string // formatted, e.g. "John 3:16–18"
  verses: BibleVerse[]
  missing: string[] // parts of the request that do not exist in this translation
}
export interface BibleImportMeta { abbreviation: string; name: string; language: string; copyright: string; license: string }
export interface BibleImportPreview {
  token: string
  meta: BibleImportMeta
  verseCount: number
  bookCount: number
  warnings: string[]
  needsMeta: boolean // plain text files carry no details: the operator must fill them in
}

export type PresCategory = 'sermon' | 'announcements' | 'scripture' | 'welcome' | 'worship' | 'powerpoint' | 'other' | 'lyrics' | 'events' | 'offering' | 'countdown' | 'prayer'
export interface PresSlide {
  id: string
  name: string
  background: string | null // null = the presentation's color
  media: BackgroundMedia | 'none' | null // null = the presentation's media, 'none' = no media on this slide
  elements: SlideElement[]
  playback: MediaRef | null // a video or audio slide: starts playback when you go live
  notes: string // operator-only
  group?: string // the slide group this slide belongs to ('' or missing = none)
  advanceSec?: number | null // go to the next slide by itself after this many seconds (1..3600)
  transition?: { type: TransitionType; durationMs: number } | null // this slide's own transition; null = the default
  color?: string // colour label (shared/slideColors)
  motion?: TextMotion // how this slide's words arrive and leave
  music?: SlideMusic // round 44: background music it starts or stops when it goes live
  hotkey?: string // a key that puts this slide on screen
}
export interface PresentationInput {
  title: string
  category: PresCategory
  isTemplate: boolean
  background: string
  backgroundMedia: BackgroundMedia | null
  format: TextFormat
  slides: PresSlide[]
}
export interface PresentationFull extends PresentationInput { id: number; builtin: boolean; createdAt: string; updatedAt: string }
export interface PresentationSummary { id: number; title: string; category: PresCategory; isTemplate: boolean; builtin: boolean; slideCount: number; updatedAt: string; group: string }
export interface PresentationListQuery { query: string; templates: boolean; trashed: boolean }

// ---------- Overlays and stage display (Phase 7) ----------
export interface TimerDef {
  id: string
  name: string
  kind: 'countdown' | 'countup' | 'toTime' | 'clock'
  durationSec: number // countdown length
  toTime: string // "HH:MM", for toTime timers: counts down to that o'clock and stops at zero
  overrun: 'stop' | 'continue' // a countdown at zero: stay at 0:00, or keep counting below zero
}
export interface TimerRuntime { status: 'stopped' | 'running' | 'paused'; startedAt: number | null; elapsedMs: number }

export interface MessageDef {
  id: string
  name: string
  text: string
  target: 'audience' | 'stage' | 'both'
  position: 'lower' | 'top' | 'center'
  autoHideSec: number // 0 = stays until hidden
  scroll: boolean // scrolling ticker
  fontScale: number
  color: string
  background: string
  opacity: number // percent, background opacity
  attention?: 'big' | 'flash' // round 206: how the stage shows it: large across the middle, or large and flashing
}
export interface ShownMessage { key: string; def: MessageDef; shownAt: number; hideAt: number | null }

export interface PropDef {
  id: string
  name: string
  kind: 'image' | 'text' | 'timer' | 'clock' | 'lowerThird' | 'scoreboard' | 'slideshow'
  assetId: number | null
  text: string
  timerId: string | null
  x: number
  y: number
  w: number
  h: number
  opacity: number
  color: string
  fontScale: number
  seconds?: boolean // clocks: show the seconds
  text2?: string // lower thirds: the second line (a title, a role)
  accent?: string // lower thirds and scoreboards: the accent colour (#rrggbb)
  teams?: ScoreTeam[] // scoreboards: the teams and their scores
  period?: string // scoreboards: "Q2", "2nd half", "Round 3"
  presentationId?: number // slideshows: the presentation whose slides loop (announcements)
  interval?: number // slideshows: seconds on each slide (3..600)
  target?: 'both' | 'audience' | 'stream' // round 142: where it shows (missing = both): 'stream' = the stream's own graphics
}
export interface ScoreTeam { name: string; score: number; color: string }

export interface OverlayState {
  timers: Record<string, TimerRuntime>
  messages: ShownMessage[]
  props: string[] // ids of props that are showing
  screen?: CountdownScreen // Round 227: only while practising: the countdown item shown there, instead of the countdown screen in the settings
  revision: number
}
export type OverlayCommand =
  | { type: 'timerStart'; id: string; startedAt?: number } | { type: 'timerPause'; id: string } | { type: 'timerReset'; id: string }
  | { type: 'showMessage'; message: MessageDef }
  | { type: 'hideMessage'; id: string } | { type: 'hideAllMessages' }
  | { type: 'showProp'; id: string } | { type: 'hideProp'; id: string } | { type: 'toggleProp'; id: string }
  | { type: 'hideAll' }
  | { type: 'practiceScreen'; screen: CountdownScreen } // Round 227: a countdown item in a rehearsal

/** The full-screen countdown: a caption, a big time, and a look. Shown on the audience screen, the stage display or both. */
export interface CountdownScreen {
  caption: string
  endText: string // shown instead of the time when a countdown reaches zero
  mode: 'duration' | 'toTime' | 'clock'
  durationSec: number
  toTime: string // "HH:MM"
  overrun: 'stop' | 'continue'
  captionScale: number // percent
  timeScale: number // percent
  color: string
  fontFamily: string
  bold: boolean
  shadow: boolean
  showOn: 'both' | 'audience' | 'stage'
  bgColor: string
  bgColor2: string | null // a second colour makes a gradient
  bgAssetId: number | null // a picture or video behind
  bgKind?: 'image' | 'video' // which of the two bgAssetId is (missing in countdowns saved before it was recorded)
  bgDim: number // 0..80
  /** A built-in motion loop behind (shared/motionLoops), instead of a picture or video. Missing in settings saved before it existed. */
  bgMotion?: string | null
  /** How the time moves. Missing = 'none'. */
  animation?: CountdownAnimation
  /** In the last ten seconds the time turns red and beats faster. */
  finalAlert?: boolean
  /** How the two (or three) colours blend: a straight fade at an angle, or from the centre out; `animate` lets the colours drift slowly. */
  bgGradient?: CountdownGradient
  /** A live camera behind the countdown (instead of a picture, video or motion loop). */
  bgCamera?: CameraInput | null
  /** Round 44: a built-in countdown design (shared/countdownDesigns) drawn instead of the caption, time and background above. Round 58: or "custom:<id>", a design from the Countdown designer (settings.countdownDesigns). */
  design?: string | null
  /** This countdown's own colours and words for the design. */
  designLook?: import('./countdownDesigns').DesignLook
}
export interface CountdownGradient { type: 'linear' | 'radial'; angle: number; color3: string | null; animate: boolean }

export type CountdownAnimation = 'none' | 'pulse' | 'heartbeat' | 'ring' | 'glow' | 'breathe' | 'tick' | 'flip' | 'bounce' | 'zoom' | 'slide' | 'blur' | 'swing' | 'neon' | 'float' | 'rainbow'

export type StageElementKind = 'title' | 'section' | 'current' | 'next' | 'nextItem' | 'timer' | 'clock' | 'message' | 'position' | 'status' | 'notes' | 'chords' | 'videoTime' | 'livePreview' | 'sermon' | 'fullSong'
export interface StageElement {
  id: string
  kind: StageElementKind
  x: number
  y: number
  w: number
  h: number
  fontScale: number // percent of the base size
  color: string
  align: 'left' | 'center' | 'right'
  bold: boolean
  timerId: string | null // timer elements: null = automatic (planned time, else the first timer), PLAN_TIMER = planned time only
  showLabel: boolean // small caption such as NEXT
  /** A rounded outline around the box, with its caption set into the bottom edge ("CURRENT SLIDE", "CLOCK"…). */
  frame?: boolean
  frameColor?: string // #rrggbb; the caption takes the same colour
  caption?: string // the caption on the frame ('' or missing = the box's usual name)
  /** Round 198: a notes box with nothing in it is left out, and the box above it or to its left takes its place. */
  hideEmpty?: boolean
  /** Current / Chords boxes: show the live picture, video or web page when the slide on screen is one (missing = yes; false = words only). */
  media?: boolean
}
export interface StageLayout { id: string; name: string; background: string; highContrast: boolean; autoFill?: boolean; elements: StageElement[] } // autoFill: text grows as well as shrinks to fill its box

/** Everything the stage display needs to know about what is live and what is coming. */
export interface StageFeed {
  hasLive: boolean
  title: string // song or presentation
  section: string // verse, chorus, slide name
  current: string
  next: string
  nextSection: string
  nextItem: string // the next song or presentation in the list
  /** Round 104: the next slide itself (operator-only parts removed), so a Next box can draw a picture, web page or designed slide as Current does. */
  nextSlide?: Slide
  position: string // "2 / 5" within the current item
  notes: string // the live slide's private presenter notes (stage display only, never the audience; drawn only by a layout that has a Notes box)
  chords: string // the live slide's lyrics with inline chords (stage display only; drawn only by a layout that has a Chords box)
  key: string // the key those chords are in, so they can be shown as Nashville numbers
  chordMode?: 'letters' | 'numbers' // what the song asks the stage to show first (a stage tablet can still choose)
  zoom?: ZoomState // present only while the live slide is zoomed in; the stage's slide text follows it
  /** Round 190: what kind of slide is live, so the stage can pick its layout by itself. */
  kind?: import('./stageAuto').StageKindNow
  /** Round 190: the whole song, part by part, for a Full song box. */
  song?: import('./stageAuto').StageSong
  /** Round 204: the planned time of the service item on screen, for the Timer box. */
  plan?: import('./serviceTiming').ItemPlan
  sermon?: string // the sermon notes page showing on the stage (stage display only)
  sermonPage?: string // "2 / 5" and the notes' title
  black: boolean
  frozen: boolean
  textCleared: boolean
}

/** Where sound goes. '' = the computer's default output. Labels are kept to show the choice when the device is unplugged. */
export interface AudioOutputSettings {
  media: string; mediaLabel: string // videos on the screen (and, unless set apart, audio files and the camera)
  music: string; musicLabel: string // background music (the Audio panel)
  /** Round 67: their own outputs. Missing or '@videos' = same as videos (shared/audioRoutes). */
  audio?: string; audioLabel?: string
  camera?: string; cameraLabel?: string
  /** Round 67: the operator's preview sound ('' or missing = the default output). */
  preview?: string; previewLabel?: string
}
