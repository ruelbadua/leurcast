import type { Key } from './i18n'
import type { HelpTopic } from './help'

/**
 * Round 210: the Help Center. The topics themselves stay in help.ts; this file says which group each one is in, where in the app its
 * subject is ("Show me"), which topics belong to which screen (the ? in the bar), and how the search forgives spelling and Tagalog.
 * "Show me" opens a screen and points. It never presses a button, so it is safe while a service is running.
 */

// ---------------------------------------------------------------- places

/** A name in the app: a translated one (so it reads as on the screen) or plain words. */
export type PlaceName = { key: Key } | { text: string }
const k = (key: Key): PlaceName => ({ key }), t = (text: string): PlaceName => ({ text })

const CONTROL: PlaceName[] = [k('mod.more'), k('nav.control')], SETTINGS: PlaceName[] = [k('settings.title')]
/** Every place Help can open, and what it is called on the screen. */
export const PLACES = {
  top: [t('The bar at the top')],
  bottom: [t('The bar at the bottom')],
  rail: [t('The right column')],
  songs: [k('nav.songs')],
  playlists: [k('nav.playlists')],
  'playlists:services': [k('nav.playlists'), t('Services')],
  presentations: [k('nav.presentations')],
  announcements: [k('mod.more'), k('nav.announcements')],
  bible: [k('nav.bible')],
  media: [k('nav.media')],
  'media:motion': [k('nav.media'), k('mod.motion')],
  themes: [k('mod.more'), k('nav.themes')],
  scratch: [k('mod.more'), k('nav.scratch')],
  recent: [k('mod.more'), k('nav.recent')],
  'overlays:countdown': [k('mod.overlays'), t('Countdown')],
  'overlays:timers': [k('mod.overlays'), t('Timers')],
  'overlays:messages': [k('mod.overlays'), t('Messages')],
  'overlays:props': [k('mod.overlays'), t('Props')],
  'overlays:schedule': [k('mod.overlays'), t('Schedule')],
  audience: [k('mod.audienceLayout')],
  stage: [k('mod.stageLayout')],
  streaming: [k('mod.streamLayout')],
  'control:macros': [...CONTROL, t('Macros')],
  'control:looks': [...CONTROL, t('Looks')],
  'control:audio': [...CONTROL, t('Audio')],
  'control:camera': [...CONTROL, t('Camera')],
  'control:stream': [...CONTROL, t('Streaming')],
  'control:network': [...CONTROL, t('Phone, OBS and vMix')],
  'settings:general': [...SETTINGS, k('settings.general')],
  'settings:displays': [...SETTINGS, t('Screens')],
  'settings:appearance': [...SETTINGS, t('Look')],
  'settings:playback': [...SETTINGS, t('Live')],
  'settings:audio': [...SETTINGS, t('Audio')],
  'settings:bible': [...SETTINGS, t('Bible')],
  'settings:ccli': [...SETTINGS, k('settings.ccli')],
  'settings:data': [...SETTINGS, t('Backup & import')],
  'settings:license': [...SETTINGS, t('Licence')],
  'settings:performance': [...SETTINGS, t('Performance')],
  'settings:whatsnew': [...SETTINGS, t('What’s New')],
  'settings:application': [...SETTINGS, t('Application')]
} satisfies Record<string, PlaceName[]>
export type PlaceId = keyof typeof PLACES

/** Where a topic's subject is: the screen, the exact part (the first of these CSS selectors that shows), and what to do when it does not show. */
export interface HelpSpot { place: PlaceId; at?: string[]; need?: string }

// ---------------------------------------------------------------- groups and spots

export type HelpGroupId = 'start' | 'songs' | 'service' | 'slides' | 'bible' | 'media' | 'timers' | 'screens' | 'phone' | 'stream' | 'sound' | 'connect' | 'settings' | 'trouble'
export interface HelpGroup { id: HelpGroupId; title: string; blurb: string; topics: Record<string, HelpSpot | null> }

const at = (place: PlaceId, sel?: string | string[], need?: string): HelpSpot => ({ place, ...(sel ? { at: typeof sel === 'string' ? [sel] : sel } : {}), ...(need ? { need } : {}) })
const anchor = (n: string): string => `[data-anchor="${n}"]`
const SONG = 'Open a song first; it then shows above its slides.', SERVICE = 'Open a service first; it then shows above its items.', PRES = 'Open a presentation first; it then shows above its slides.'
const GO = ['[data-go-live]', '[data-show]', '[data-end-live]'], STAGE_BUTTONS = ['[data-stage-quick]', '[data-stage-auto]']
const ADD = '[data-add-row]', DESIGN = '[data-help="slide-designer"]'
const HIDDEN = 'This button is hidden. Settings › Look › Screen layout brings it back.'
const PHONE = '[data-help="phone-switches"]', NEEDS_PHONE = 'Turn on the phone remote or Web pages for OBS here first; the rest then shows below.'

export const HELP_GROUPS: HelpGroup[] = [
  { id: 'start', title: 'Getting started', blurb: 'The first service, Go Live and finding your way', topics: {
    'first-service': at('bottom', GO),
    'one-place': at('top', '[data-help-menu]'),
    'setup-checklist': at('top', '[data-help-menu]'),
    'service-mode': at('top', '[data-service-mode]'),
    'show-end-live': at('bottom', GO),
    rehearsal: at('top', '[data-tour="rehearsal"]', HIDDEN),
    blank: at('bottom', '[aria-label="What is on the screen"]'),
    monitors: at('rail', 'section[aria-label="Live"]'),
    zoom: at('bottom', ['[data-zoom]', '[data-look-menu]']),
    transitions: at('bottom', '[data-look-menu]'),
    shortcuts: at('top', '[data-help-menu]'),
    clicker: at('bottom', '[aria-label="Navigation"]'),
    'back-to-service': at('bottom', ['[data-return-to-flow]', '[aria-label="Navigation"]'], 'The Back button shows here after you leave a live service for a verse or a song.'),
    'quick-show': at('bottom', '[data-tool="quick"]', HIDDEN),
    confirmations: null
  } },
  { id: 'songs', title: 'Songs and lyrics', blurb: 'Adding, editing, chords, languages and copyright', topics: {
    songs: at('songs', 'section[aria-label="Songs"]'),
    'online-lyrics': at('songs', '[data-online-lyrics]'),
    'import-songs': at('settings:data', anchor('songs')),
    'song-editor': at('songs', '[data-edit-song]', SONG),
    'song-edit-delete': at('songs', '[data-help="song-row"]', 'Add a song first; the pencil and the bin show when you point at its row.'),
    'lines-per-slide': at('songs', '[data-lines-per-slide]', SONG),
    'song-tags': at('songs', '[data-edit-song]', SONG),
    arrangements: at('songs', 'section[aria-label="Arrangements"]', SONG),
    chords: at('songs', '[data-help="song-chords"]', SONG),
    'chord-charts': at('songs', '[data-help="song-print"]', SONG),
    'second-language': at('settings:playback', anchor('second-language')),
    'check-songs': at('songs', '[data-check-songs]'),
    ccli: at('settings:ccli', anchor('your-license'))
  } },
  { id: 'service', title: 'Services and playlists', blurb: 'The running order, times, run sheets and sharing', topics: {
    service: at('playlists:services', 'section[aria-label="Services"]'),
    'planning-center': at('playlists:services', '[data-help="new-service"]'),
    groups: at('playlists', 'section[aria-label="Playlists"]'),
    'send-slide': at('presentations', '[aria-label="Slides"]', PRES),
    'design-text-slide': at('playlists', ADD, SERVICE),
    'web-link-popup': at('playlists', 'section[aria-label="Playlists"]'),
    'bulk-background': at('playlists', 'section[aria-label="Playlists"]'),
    'run-sheet': at('playlists', '[data-help="run-sheet"]', SERVICE),
    'service-start': at('playlists', '[data-service-start]', SERVICE),
    'service-timing': at('rail', 'section[aria-label="Service clock"]', 'The service clock shows here while a service is open.'),
    'service-clock-end': at('rail', 'section[aria-label="Service clock"]', 'The service clock shows here while a service is open.'),
    'sermon-notes': at('playlists', '[data-help="sermon-notes"]', SERVICE),
    hotkeys: at('playlists', '[aria-label="Properties"]', 'Pick an item of a service first; its Hotkey is in its details in the right column.'),
    'timeline-cues': at('playlists', ['[data-timeline]', '[aria-label="Properties"]'], 'Pick an item of a service first; its timeline is in its details in the right column.'),
    'playlist-export': at('settings:data', [anchor('playlists'), anchor('backup')])
  } },
  { id: 'slides', title: 'Slides and presentations', blurb: 'Presentations, the slide designer, PowerPoint and themes', topics: {
    presentations: at('presentations', 'section[aria-label="Presentations"]'),
    'slide-designer': at('audience', DESIGN),
    'designer-keys': at('audience', DESIGN),
    'text-styling': at('audience', DESIGN),
    'text-options': at('audience', DESIGN),
    'text-motion': at('audience', DESIGN),
    'edit-content': at('presentations', '[aria-label="Slides"]', PRES),
    'slide-colours': at('presentations', '[aria-label="Slides"]', PRES),
    'reorder-mode': at('presentations', '[data-help="reorder-lock"]', PRES),
    transparent: at('presentations', '[aria-label="Slides"]', PRES),
    'transparent-slides': at('presentations', '[aria-label="Slides"]', PRES),
    'slide-music': at('presentations', '[aria-label="Properties"]', PRES),
    'import-slides': at('presentations', '[data-help="import-slides"]'),
    'pptx-fonts': at('presentations', '[data-help="import-slides"]'),
    themes: at('themes', 'section[aria-label="Themes"]'),
    'cuedeck-background': at('themes', 'section[aria-label="Themes"]'),
    'text-too-long': at('songs', '[data-lines-per-slide]', SONG)
  } },
  { id: 'bible', title: 'Bible', blurb: 'Finding verses, translations and comparing versions', topics: {
    bible: at('bible', 'section[aria-label="Books"]', 'Add a Bible here first; the books then show on the left.'),
    'download-bible': at('settings:bible', anchor('import-a-bible-file')),
    'two-translations': at('bible', '[aria-label="Slide options"]', 'Add a Bible here first; Slide options then shows above the verses.'),
    usfm: at('settings:bible', anchor('import-a-bible-file')),
    'bible-import-xml': at('settings:bible', anchor('import-a-bible-file'))
  } },
  { id: 'media', title: 'Media, motion loops and web pages', blurb: 'Pictures, videos, moving backgrounds and Canva', topics: {
    media: at('media', '[data-help="media-import"]'),
    'local-media': at('media', '[data-help="media-import"]'),
    'convert-video': at('media', '[data-help="media-import"]'),
    'media-rename': at('media', 'section[aria-label="Media library"]'),
    'media-delete': at('media', 'section[aria-label="Media library"]'),
    stock: at('media', '[data-help="media-stock"]'),
    markers: at('media', 'section[aria-label="Media library"]'),
    'motion-loops': at('media:motion', 'section[aria-label="Built-in motion loops"]'),
    'motion-designs': at('media:motion', 'section[aria-label="Built-in motion loops"]'),
    'import-motion-loops': at('media:motion', '[data-import-motion-toolbar]'),
    'motion-everywhere': at('media:motion', 'section[aria-label="Built-in motion loops"]'),
    'add-motion-right-click': at('media:motion', 'section[aria-label="Built-in motion loops"]'),
    'web-content': at('playlists', ADD, SERVICE),
    'web-edit-link': at('playlists', ADD, SERVICE),
    'web-steer': at('playlists', 'section[aria-label="Web page controls"]', 'Show a web page on the audience screen first; Control the audience screen is then under its preview.')
  } },
  { id: 'timers', title: 'Timers, countdowns and messages', blurb: 'Before the service, for the speaker and over the slides', topics: {
    'timers-messages': at('overlays:timers', 'section[aria-label="Timers, messages and props"]'),
    timers: at('overlays:messages', 'section[aria-label="Timers, messages and props"]'),
    'countdown-item': at('playlists', ADD, SERVICE),
    'countdown-look': at('overlays:countdown', '[data-help="countdown-screen"]'),
    'countdown-templates': at('overlays:countdown', '[data-help="countdown-screen"]'),
    'countdown-designer': at('overlays:countdown', '[data-help="countdown-screen"]'),
    scoreboards: at('overlays:props', 'section[aria-label="Timers, messages and props"]'),
    'announcement-loop': at('overlays:props', 'section[aria-label="Timers, messages and props"]'),
    schedule: at('overlays:schedule', 'section[aria-label="Timers, messages and props"]'),
    'floating-tools': at('bottom', ['[data-floating-tools]', '[data-tool="overlays"]', '[data-tool="chat"]'], HIDDEN),
    'sticky-notes': at('top', '[aria-label="New sticky note"]', HIDDEN)
  } },
  { id: 'screens', title: 'Screens and the stage', blurb: 'The projector, the stage display, LED walls and more outputs', topics: {
    audience: at('top', '[data-tour="audience"]'),
    'audience-editor': at('audience', '[data-help="audience-layout-editor"]'),
    'screen-editors': at('audience', '[data-help="audience-layout-editor"]'),
    'screen-names': at('settings:displays', anchor('screen-names')),
    'screen-sizes': at('settings:displays', '[data-help="shape-tab"]'),
    'second-screen': at('top', '[aria-label="Screen 2"]', HIDDEN),
    'extra-outputs': at('audience', '[data-help="extra-outputs"]'),
    stage: at('stage', '[data-screen-panel="stage"]'),
    'stage-framed': at('stage', '[data-help="stage-layout-editor"]'),
    'stage-auto': at('rail', STAGE_BUTTONS),
    'stage-quick': at('rail', STAGE_BUTTONS),
    'stage-media': at('stage', '[data-screen-panel="stage"]'),
    logo: at('settings:displays', anchor('section-logo')),
    'key-fill': at('settings:displays', '[data-help="second-tab"]'),
    'output-mapping': at('settings:displays', '[data-help="shape-tab"]'),
    'edge-blend': at('settings:displays', '[data-help="blend-tab"]')
  } },
  { id: 'phone', title: 'Phone, tablets and technician desk', blurb: 'Control and watch the service from another device', topics: {
    phone: at('control:network', PHONE),
    'remote-button': at('top', '[data-remote-button]', HIDDEN),
    'phone-tabs': at('control:network', PHONE),
    'remote-people': at('control:network', ['[data-remote-users]', PHONE]),
    'presenter-qr': at('control:network', ['[data-add-presenter]', PHONE], NEEDS_PHONE),
    'remote-design': at('control:network', '[data-help="remote-design"]'),
    'phone-web': at('control:network', PHONE),
    'phone-fill': at('control:network', PHONE),
    'stage-qr': at('control:network', ['[data-stage-qr]', PHONE], NEEDS_PHONE),
    'desk-cameras': at('control:network', ['[data-desk-card]', PHONE], NEEDS_PHONE),
    'desk-microphone': at('control:network', ['[data-desk-card]', PHONE], NEEDS_PHONE)
  } },
  { id: 'stream', title: 'Cameras, streaming and recording', blurb: 'YouTube, Facebook, scenes, cameras and backup recordings', topics: {
    cameras: at('control:camera', 'section[aria-label="Named cameras"]'),
    'add-camera': at('playlists', ADD, SERVICE),
    'camera-preview': at('control:camera', 'section[aria-label="Named cameras"]'),
    'green-screen': at('control:camera', 'section[aria-label="Green screen"]'),
    ptz: at('control:camera', 'section[aria-label="Moving the camera"]'),
    'slides-corner': at('control:camera', '[aria-label="On the stream, recording and web pages: layout"]'),
    'stream-destinations': at('control:stream', '[aria-label="More destinations"]'),
    'stream-schedule': at('control:stream', '[aria-label="Stream schedule"]'),
    'stream-scenes': at('streaming', '[data-streaming-open-scenes]'),
    'stream-backup': at('control:stream', ['[data-stream-backup]', 'section[aria-label="Recording"]']),
    'viewer-chat': at('control:stream', '[aria-label="Viewer chat settings"]'),
    'chat-setup': at('control:stream', '[aria-label="Viewer chat settings"]'),
    'stream-reconnect': at('control:stream', 'section[aria-label="Stream status"]'),
    'stream-network': at('control:stream', '[aria-label="YouTube connection"]')
  } },
  { id: 'sound', title: 'Sound and music', blurb: 'Speakers, background music and the stream’s sound', topics: {
    'audio-settings': at('settings:audio', anchor('where-each-sound-goes')),
    'sound-outputs': at('settings:audio', anchor('where-each-sound-goes')),
    'background-music': at('top', '[data-help="music"]', HIDDEN),
    ducking: at('top', '[data-help="music"]', HIDDEN),
    'camera-audio': at('control:audio', 'section[aria-label="Sound outputs"]'),
    'stream-mixer': at('control:stream', '[data-stream-mixer]'),
    'stream-sound': at('control:stream', '[data-stream-sound]')
  } },
  { id: 'connect', title: 'OBS, vMix, lights and control desks', blurb: 'Working together with other programs and equipment', topics: {
    'program-feed': at('control:network', ['[data-program-feed]', PHONE], NEEDS_PHONE),
    'audience-page': at('control:network', ['[data-browser-sources]', PHONE], NEEDS_PHONE),
    'obs-control': at('control:network', '[data-obs-card]'),
    vmix: at('control:network', '[data-vmix-card]'),
    'control-api': at('control:network', '[data-control-api]'),
    midi: at('settings:playback', anchor('section-midi')),
    'lighting-dmx': at('settings:playback', anchor('section-lighting')),
    looks: at('control:looks')
  } },
  { id: 'settings', title: 'Settings, licence and backup', blurb: 'The look, the language, updates and keeping your work safe', topics: {
    backup: at('settings:data', anchor('backup')),
    'auto-backup': at('settings:data', anchor('automatic-backups')),
    'export-import': at('settings:data', anchor('presentations')),
    'storage-cleanup': at('settings:data', anchor('storage-cleanup')),
    'delete-permanently': at('songs', 'section[aria-label="Songs"]'),
    language: at('settings:general', anchor('section-language')),
    appearance: at('settings:appearance', anchor('size')),
    'icon-colours': at('settings:appearance', anchor('icon-colours')),
    'brand-look': at('settings:appearance', anchor('interface-style')),
    'logo-theme': at('settings:appearance', anchor('interface-style')),
    layout: at('settings:appearance', anchor('section-screen')),
    toolbars: at('settings:appearance', anchor('section-screen')),
    'nav-buttons': at('settings:appearance', anchor('navigation')),
    'right-column': at('rail', '[aria-label="Hide the right column"]'),
    previews: at('settings:appearance', anchor('layout')),
    performance: at('settings:performance', anchor('operator-window')),
    'speed-check': at('settings:performance', anchor('speed-and-quality-check')),
    splash: at('settings:general', anchor('starting-and-closing')),
    updates: at('settings:application', anchor('updates')),
    'update-available': at('settings:application', anchor('updates')),
    'about-app': at('settings:application', anchor('about')),
    'licence-plan': at('settings:license', anchor('licence')),
    'licence-activate': at('settings:license', anchor('licence')),
    'saved-keys': null,
    'support-project': at('settings:application', anchor('about')),
    website: at('settings:application', anchor('about')),
    renamed: null
  } },
  { id: 'trouble', title: 'When something goes wrong', blurb: 'Stream, phone, sound and picture problems, step by step', topics: {
    recovery: at('settings:general', anchor('starting-and-closing')),
    'support-report': at('settings:application', anchor('diagnostics')),
    'phone-reach': at('control:network', PHONE),
    'phone-connection': at('control:network', ['[data-connection-check]', PHONE], NEEDS_PHONE),
    'stream-stops': at('control:stream', 'section[aria-label="Stream status"]'),
    'stream-stalled': at('control:stream', 'section[aria-label="Stream status"]'),
    'stream-no-picture': at('control:stream', 'section[aria-label="Stream status"]'),
    'stream-smooth': at('control:stream', '[data-help="stream-encoder"]'),
    'stream-delay': at('control:stream', 'section[aria-label="Stream status"]'),
    'stream-ipv4': at('control:stream', '[data-ipv4]'),
    'youtube-ends': at('control:stream', 'section[aria-label="Stream status"]'),
    'lip-sync': at('control:stream', '[data-lip-sync]'),
    'smoke-test': null
  } }
]

const spots = new Map<string, HelpSpot | null>(), groups = new Map<string, HelpGroup>()
for (const g of HELP_GROUPS) for (const [id, s] of Object.entries(g.topics)) { spots.set(id, s); groups.set(id, g) }
export const spotOf = (topicId: string): HelpSpot | null => spots.get(topicId) ?? null
export const groupOf = (topicId: string): HelpGroup | null => groups.get(topicId) ?? null

// ---------------------------------------------------------------- the ? on each screen

/** What the operator is looking at, as Help names it. */
export interface ScreenNow { mode: string; view: string; timersTab: string; controlTab: string; announcements: boolean; settingsPage?: string | null; editor?: string | null; motion?: boolean }
export type ScreenId = PlaceId | 'editor:song' | 'editor:slide' | 'editor:countdown' | 'editor:audience' | 'editor:stage' | 'editor:second' | 'editor:extra' | 'editor:phone' | 'home'

const EDITORS: Record<string, ScreenId> = {
  songStudio: 'editor:song', chordEditor: 'editor:song', designSlide: 'editor:slide', editCountdown: 'editor:countdown', designCountdown: 'editor:countdown',
  editAudience: 'editor:audience', editStage: 'editor:stage', editOutput2: 'editor:second', editExtras: 'editor:extra', remoteDesign: 'editor:phone'
}
export function screenIdOf(s: ScreenNow): ScreenId {
  if (s.settingsPage) return `settings:${s.settingsPage}` in PLACES ? `settings:${s.settingsPage}` as PlaceId : 'settings:general'
  if (s.editor && EDITORS[s.editor]) return EDITORS[s.editor]
  switch (s.mode) {
    case 'songs': case 'playlists': case 'bible': case 'themes': case 'scratch': case 'recent': return s.mode
    case 'presentations': return s.announcements ? 'announcements' : 'presentations'
    case 'media': return s.motion ? 'media:motion' : 'media'
    case 'control': return `control:${s.controlTab}` as PlaceId
    case 'show': return s.view === 'overlays' || s.view === 'countdown' ? `overlays:${s.timersTab}` as PlaceId : s.view as PlaceId
    default: return 'home'
  }
}
const TIMERS = ['timers-messages', 'timers', 'floating-tools', 'service-timing']
const SCREEN_TOPICS: Record<Exclude<ScreenId, 'playlists:services'>, string[]> = {
  home: ['first-service', 'service', 'songs', 'bible', 'audience', 'setup-checklist'],
  top: ['one-place', 'audience', 'second-screen', 'rehearsal'], bottom: ['show-end-live', 'blank', 'transitions', 'zoom'], rail: ['monitors', 'stage-quick', 'right-column'],
  songs: ['first-service', 'songs', 'song-editor', 'online-lyrics', 'lines-per-slide', 'arrangements', 'chords', 'song-tags', 'import-songs'],
  playlists: ['service', 'groups', 'web-content', 'design-text-slide', 'service-start', 'service-timing', 'run-sheet', 'sermon-notes', 'hotkeys'],
  presentations: ['presentations', 'import-slides', 'slide-designer', 'edit-content', 'reorder-mode', 'send-slide', 'web-content', 'slide-music'],
  announcements: ['presentations', 'announcement-loop', 'slide-designer', 'edit-content'],
  bible: ['bible', 'back-to-service', 'two-translations', 'download-bible', 'bible-import-xml', 'usfm'],
  media: ['media', 'local-media', 'convert-video', 'stock', 'media-rename', 'media-delete', 'markers', 'background-music'],
  'media:motion': ['motion-loops', 'motion-designs', 'import-motion-loops', 'motion-everywhere', 'add-motion-right-click'],
  themes: ['themes', 'text-options', 'cuedeck-background', 'bulk-background'],
  scratch: ['quick-show', 'first-service', 'design-text-slide'],
  recent: ['first-service', 'songs', 'service'],
  'overlays:countdown': ['countdown-templates', 'countdown-look', 'countdown-designer', 'countdown-item', 'service-start'],
  'overlays:timers': TIMERS, 'overlays:messages': ['timers', 'timers-messages', 'quick-show', 'floating-tools'],
  'overlays:props': ['scoreboards', 'announcement-loop', 'logo', 'timers-messages'], 'overlays:schedule': ['schedule', 'service-start', 'stream-schedule'],
  audience: ['audience', 'audience-editor', 'screen-names', 'screen-sizes', 'second-screen', 'extra-outputs', 'logo'],
  stage: ['stage', 'stage-auto', 'stage-quick', 'stage-framed', 'stage-media', 'stage-qr', 'sermon-notes'],
  streaming: ['stream-scenes', 'slides-corner', 'cameras', 'stream-reconnect'],
  'control:macros': ['midi', 'schedule', 'hotkeys', 'control-api'], 'control:looks': ['looks', 'stage-quick', 'cameras'],
  'control:audio': ['background-music', 'sound-outputs', 'ducking', 'camera-audio'],
  'control:camera': ['cameras', 'slides-corner', 'green-screen', 'ptz', 'camera-preview', 'add-camera', 'lip-sync'],
  'control:stream': ['stream-reconnect', 'stream-mixer', 'viewer-chat', 'stream-destinations', 'stream-schedule', 'stream-backup', 'stream-stops', 'stream-smooth', 'lip-sync'],
  'control:network': ['phone', 'phone-reach', 'phone-connection', 'remote-people', 'presenter-qr', 'stage-qr', 'program-feed', 'obs-control', 'vmix', 'control-api'],
  'settings:general': ['language', 'splash', 'recovery'], 'settings:displays': ['audience', 'screen-names', 'screen-sizes', 'second-screen', 'key-fill', 'output-mapping', 'edge-blend', 'logo'],
  'settings:appearance': ['appearance', 'layout', 'icon-colours', 'nav-buttons', 'previews', 'toolbars'], 'settings:playback': ['transitions', 'midi', 'lighting-dmx', 'second-language'],
  'settings:audio': ['audio-settings', 'stream-sound', 'ducking'], 'settings:bible': ['download-bible', 'bible-import-xml', 'usfm', 'two-translations'],
  'settings:ccli': ['ccli'], 'settings:data': ['backup', 'auto-backup', 'import-songs', 'export-import', 'playlist-export', 'storage-cleanup'],
  'settings:license': ['licence-plan', 'licence-activate', 'support-project'], 'settings:performance': ['performance', 'speed-check', 'stream-smooth'],
  'settings:whatsnew': ['updates', 'update-available', 'one-place'], 'settings:application': ['about-app', 'updates', 'support-report', 'website'],
  'editor:song': ['song-editor', 'lines-per-slide', 'chords', 'arrangements', 'second-language', 'text-motion', 'text-options', 'text-too-long'],
  'editor:slide': ['slide-designer', 'designer-keys', 'text-styling', 'text-options', 'text-motion', 'slide-music'],
  'editor:countdown': ['countdown-templates', 'countdown-look', 'countdown-designer', 'countdown-item'],
  'editor:audience': ['audience-editor', 'screen-editors', 'logo', 'screen-sizes'], 'editor:stage': ['stage-framed', 'screen-editors', 'stage', 'stage-media'],
  'editor:second': ['second-screen', 'key-fill', 'screen-editors'], 'editor:extra': ['extra-outputs', 'output-mapping', 'screen-editors'], 'editor:phone': ['remote-design', 'phone-tabs', 'phone-fill']
}
const EDITOR_NAMES: Record<string, string> = {
  'editor:song': 'Song editor', 'editor:slide': 'Slide designer', 'editor:countdown': 'Countdown editor', 'editor:audience': 'Audience editor', 'editor:stage': 'Stage editor',
  'editor:second': 'Second screen editor', 'editor:extra': 'Extra outputs', 'editor:phone': 'Phone remote design', home: 'LeurCast'
}
export const topicIdsFor = (s: ScreenId): string[] => SCREEN_TOPICS[s as keyof typeof SCREEN_TOPICS] ?? SCREEN_TOPICS.home
export const namesOf = (s: ScreenId): PlaceName[] => (PLACES as Record<string, PlaceName[]>)[s] ?? [{ text: EDITOR_NAMES[s] ?? EDITOR_NAMES.home }]
export const SCREEN_IDS = Object.keys(SCREEN_TOPICS) as ScreenId[]

// ---------------------------------------------------------------- search

/** Words people type → the words Help uses. Tagalog first, then other English words for the same thing. */
const SAME: Record<string, string[]> = {
  kanta: ['song'], kantahin: ['song'], awit: ['song'], awitin: ['song'], letra: ['lyrics'], liriko: ['lyrics'], koro: ['chorus'], kuwerdas: ['chords'], tono: ['key'],
  tunog: ['sound'], musika: ['music'], mikropono: ['microphone'], boses: ['voice'], ispiker: ['speakers'],
  bibliya: ['bible'], biblia: ['bible'], talata: ['verse'], kasulatan: ['scripture'], salin: ['translation'], saling: ['translation'],
  larawan: ['picture'], litrato: ['photo'], bidyo: ['video'], kamera: ['camera'],
  orasan: ['clock', 'timer'], oras: ['time', 'clock'], minuto: ['minutes'], mensahe: ['message'], anunsyo: ['announcement'], paalala: ['announcement', 'message'],
  telepono: ['phone'], selpon: ['phone'], entablado: ['stage'], tabing: ['screen'], iskrin: ['screen'], tagapagsalita: ['speaker', 'preacher'], pastor: ['preacher', 'pastor'], mangangaral: ['preacher'],
  itim: ['black'], kulay: ['colour'], wika: ['language'], lengguwahe: ['language'], salita: ['words'], titik: ['lyrics', 'text'], laki: ['size'], malaki: ['larger', 'size'], maliit: ['smaller', 'size'],
  simula: ['start'], simulan: ['start'], magsimula: ['start'], tigil: ['stop'], itigil: ['stop'], tumigil: ['stops', 'stop'], huminto: ['stops', 'stop'], hinto: ['stop'],
  burahin: ['delete'], bura: ['delete'], tanggalin: ['remove'], alisin: ['remove'], ibalik: ['restore'], bumalik: ['back'], dagdag: ['add'], dagdagan: ['add'], magdagdag: ['add'], idagdag: ['add'],
  gumawa: ['make'], gawa: ['make'], baguhin: ['change', 'edit'], palitan: ['change'], kopya: ['copy', 'backup'], hanapin: ['search', 'find'], hanap: ['search', 'find'], buksan: ['open'], isara: ['close'],
  ilipat: ['move'], ayusin: ['arrange', 'fix'], ipakita: ['show'], itago: ['hide'], imprenta: ['print'], iimprenta: ['print'],
  mabagal: ['slow'], bagal: ['slow'], putol: ['stops', 'drops'], naputol: ['stops', 'drops'], sira: ['problem'], problema: ['problem'], mali: ['problem'], lisensya: ['licence'], serbisyo: ['service'], gawain: ['service'], simbahan: ['church'], ilaw: ['lighting', 'lights'], ilawan: ['lighting'],
  projector: ['projector', 'audience'], tv: ['tv', 'screen'], color: ['colour', 'color'], colors: ['colours', 'colors'], license: ['licence'], mic: ['microphone', 'mic'], wifi: ['wi-fi'], preacher: ['preacher', 'speaker', 'pastor'], sermon: ['sermon', 'preacher'], cellphone: ['phone'], mobile: ['phone'], smartphone: ['phone'], ipad: ['tablet', 'ipad'],
  ppt: ['powerpoint'], pptx: ['powerpoint', 'pptx'], hymn: ['hymn', 'song'], pictures: ['picture'], photos: ['photo'], images: ['image'], videos: ['video'], songs: ['song'], verses: ['verse'], fb: ['facebook'], yt: ['youtube'], laggy: ['lags', 'jerky', 'smooth'], lag: ['lags', 'jerky', 'smooth'], lagging: ['lags', 'jerky', 'smooth'], jerky: ['jerky', 'smooth'], stopped: ['stopped', 'stops'], switch: ['switch', 'change'], blank: ['blank', 'black'], freeze: ['freeze', 'freezes'], hdmi: ['hdmi', 'screen'], subtitle: ['second language', 'lower third'], ticker: ['message', 'announcement'], timer: ['timer', 'countdown'], undo: ['undo'], erase: ['delete'], trash: ['deleted', 'delete']
}
/** Small words that say nothing about the subject (they are left out when something else was typed). */
const SMALL = new Set(('a an the to of for in on at is are be do does did how what where when why which who i my me we our you your it its and or with from this that can cannot should would will please help need want get not showing isn\'t doesn\'t won\'t can\'t isnt doesnt wont cant '
  + 'ang ng sa mga si ni kay na ay at o ko mo ka ako ikaw namin natin nila niya paano papaano ano saan kailan bakit alin po ba yung yun ung ito iyon hindi di wala walang may mayroon meron para kung lang din rin nang gusto pwede puwede mag nag maka').split(' '))

const plain = (s: string): string => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[’‘]/g, "'")
interface Row { t: HelpTopic; title: string; titleWords: string[]; keys: string[]; keyText: string; body: string; order: number }
interface Index { rows: Row[]; vocab: Map<string, number> }
const indexes = new WeakMap<HelpTopic[], Index>()
const wordsOf = (s: string): string[] => plain(s).split(/[^a-z0-9'-]+/).filter(Boolean)
/** Each topic's text in the form the search needs, made once. */
function indexOf(topics: HelpTopic[]): Index {
  let ix = indexes.get(topics)
  if (ix) return ix
  const vocab = new Map<string, number>()
  const rows = topics.map((t, order): Row => {
    const row = { t, order, title: plain(t.title), titleWords: wordsOf(t.title), keys: plain(t.keywords).split(/\s+/).filter(Boolean), keyText: plain(t.keywords), body: plain(t.body.join(' ')) }
    for (const w of [...row.titleWords, ...row.keys]) if (w.length > 3) vocab.set(w, (vocab.get(w) ?? 0) + 4)
    for (const w of wordsOf(row.body)) if (w.length > 3) vocab.set(w, (vocab.get(w) ?? 0) + 1)
    return row
  })
  ix = { rows, vocab }
  indexes.set(topics, ix)
  return ix
}

/** How far apart two words are: letters missing, extra, wrong or swapped. Stops counting past `max`. */
export function wordDistance(a: string, b: string, max = 2): number {
  if (Math.abs(a.length - b.length) > max) return max + 1
  let two: number[] = [], one = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(one[j] + 1, row[j - 1] + 1, one[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], two[j - 2] + 1)
    }
    if (Math.min(...row) > max) return max + 1
    two = one; one = row
  }
  return one[b.length]
}
/** The nearest word Help knows, for one that is found nowhere. Short words are left as typed (too many look alike). */
function nearest(word: string, ix: Index): string | null {
  if (word.length < 4) return null
  const max = word.length >= 7 ? 2 : 1
  let best: string | null = null, bestD = max + 1, bestN = 0
  for (const [v, n] of [...ix.vocab, ...Object.keys(SAME).map((s): [string, number] => [s, 1])]) {
    const d = wordDistance(word, v, max)
    if (d < bestD || (d === bestD && d <= max && n > bestN)) { best = v; bestD = d; bestN = n }
  }
  return best
}

const scoreOne = (r: Row, w: string): number =>
  (r.titleWords[0] === w || r.titleWords[0] === w + 's' ? 12 : r.titleWords.includes(w) || r.titleWords.includes(w + 's') ? 9 : r.title.includes(w) ? 6 : 0) + (r.keys.some((x) => x.startsWith(w)) ? 4 : r.keyText.includes(w) ? 2 : 0) + (r.body.includes(w) ? 1 : 0)

export interface HelpFound {
  topics: HelpTopic[]
  /** Set when a word was not known and its nearest spelling was used: what was searched instead. */
  corrected?: string
  /** True when no topic has every word: these have most of them. */
  close?: boolean
}
/** The Help Center's search: every word first; then the nearest spelling; then the topics with most of the words. An empty search finds nothing. */
export function findHelp(topics: HelpTopic[], query: string): HelpFound {
  const typed = wordsOf(query)
  if (!typed.length) return { topics: [] }
  const ix = indexOf(topics)
  const matter = typed.filter((w) => !SMALL.has(w)), words = matter.length ? matter : typed
  let fixed = false
  const used: string[] = []
  const sets = words.map((w) => {
    const known = (x: string): boolean => ix.rows.some((r) => scoreOne(r, x) > 0)
    const same = SAME[w]
    if (same) { used.push(w); return [...new Set(same)] }
    if (known(w)) { used.push(w); return [w] }
    const n = nearest(w, ix)
    if (n) { fixed = true; used.push(n); return SAME[n] ?? [n] }
    used.push(w)
    return [w]
  })
  const scored = ix.rows.map((r) => {
    let score = 0, hits = 0
    for (const alts of sets) { const s = Math.max(...alts.map((a) => scoreOne(r, a))); if (s > 0) { hits++; score += s } }
    return { r, score, hits }
  })
  const order = (a: typeof scored[number], b: typeof scored[number]): number => b.hits - a.hits || b.score - a.score || a.r.order - b.r.order
  const corrected = fixed ? used.join(' ') : undefined
  // Every word; and beside them a topic whose very name is one of the words ("change language" is about Language, whatever it calls changing).
  const all = scored.some((x) => x.hits === sets.length)
  const every = all ? scored.filter((x) => x.hits === sets.length || (x.score >= 13 && x.hits * 2 >= sets.length)).sort((a, b) => (b.score + b.hits * 4) - (a.score + a.hits * 4) || a.r.order - b.r.order) : []
  if (every.length) return { topics: every.map((x) => x.r.t), corrected }
  // Most of the words: at least half of them, the best dozen.
  const some = scored.filter((x) => x.hits > 0 && x.hits * 2 >= sets.length).sort(order).slice(0, 12)
  return some.length ? { topics: some.map((x) => x.r.t), corrected, close: true } : { topics: [] }
}

/** Up to `n` topics about nearly the same thing: the ones that share the most unusual title words and keywords. */
export function relatedTo(topics: HelpTopic[], id: string, n = 4): HelpTopic[] {
  const ix = indexOf(topics), me = ix.rows.find((r) => r.t.id === id)
  if (!me) return []
  const terms = (r: Row): Set<string> => new Set([...r.titleWords, ...r.keys].filter((w) => w.length > 2 && !SMALL.has(w)))
  const all = ix.rows.map(terms), count = new Map<string, number>()
  for (const s of all) for (const w of s) count.set(w, (count.get(w) ?? 0) + 1)
  const mine = terms(me), group = groupOf(id)
  return ix.rows.map((r, i) => {
    let s = 0
    for (const w of all[i]) if (mine.has(w)) s += Math.log(ix.rows.length / (count.get(w) ?? 1))
    return { r, s: s * (groupOf(r.t.id) === group ? 1.4 : 1) / Math.sqrt(all[i].size + 6) }
  }).filter((x) => x.r !== me && x.s > 0.8).sort((a, b) => b.s - a.s).slice(0, n).map((x) => x.r.t)
}
