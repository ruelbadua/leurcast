/**
 * What Settings > Application shows about CueDeck itself: what is new, who makes it, the terms and the privacy policy.
 * Kept in one place so the wording is easy to review and change.
 */

export const APP_DEVELOPER = 'Ruel Badua' // package.json "author"
export const COPYRIGHT_YEAR = 2026

export interface AppInfo {
  version: string
  build: { commit: string; date: string }
  electron: string
  chrome: string
  node: string
  platform: string
  arch: string
  dataFolder: string
}

export interface StorageUse { library: number; media: number; logs: number; other: number; total: number }

/** The newest changes first; each line says what it means for the operator. */
export const WHATS_NEW: { title: string; items: string[] }[] = [
  {
    title: 'Countdown designs share their motion backgrounds',
    items: [
      'An exported countdown design now takes its motion background with it: your own motion design (colours, speed, effects) and an imported SVG or GIF loop are added on the other computer, instead of falling back to a gradient.',
      'The Stream Deck (Companion) module is ready as version 1.1.0 with the vMix and OBS buttons.'
    ]
  },
  {
    title: 'Countdown words that change, and designs you can share',
    items: [
      'A box in the Countdown designer can show for part of the countdown only, such as “Grab a coffee” until 2:00 and “Please take your seats” after it, with its entrance as it appears. Try the new Changing message starter.',
      'Export a countdown design to a file, picture included, and import it on another computer or at another church.'
    ]
  },
  {
    title: 'Animated countdown designs, and built-in countdowns made your own',
    items: [
      'Countdown designer: every box can come in with an animation (fade, rise, slide, zoom, pop, focus, flip) after a delay you choose, and move while it is shown (glow, pulse, flip on each second, float…). A timer box can turn red and beat in the last ten seconds. Replay and Last seconds show it in the preview.',
      'Built-in countdowns can now be customised: press Customise in the designer on any built-in design to add your own text boxes, shapes and progress bar over it, change its colours and words, darken it, or hide its digits for a timer box of your own. Add text box sits right above the preview.',
      'OBS control follows OBS’s own events, so a scene switched in OBS lights up in CueDeck and on the Stream Deck at once.'
    ]
  },
  {
    title: 'OBS control, vMix and OBS on Stream Deck',
    items: [
      'OBS control (OBS 28 or later, over its WebSocket server): switch scenes, use Studio Mode’s preview and transition, show or hide CueDeck’s source over the camera, add CueDeck to a scene in one click, and start OBS’s stream and recording, from the Network tab, the phone remote, macros and the Control API.',
      'The Stream Deck (Companion) module gets vMix and OBS buttons that light up: CueDeck overlay, cut, fade, fade to black, OBS scenes (red on program, green in preview), the CueDeck source, and their stream and recording.'
    ]
  },
  {
    title: 'Countdown designer, screen names, new screen editors, vMix control',
    items: [
      'Countdown designer (Pro): make your own countdown designs or start from five starters. Add text, timer, shape and progress boxes and set their font, size, colour, style, alignment and position; timers show the time in six formats with your own words around it.',
      'Name your screens (Main projector, Band monitor, Lobby TV). The names show in the editors, on the top bar and, with Identify, big on the screen itself for five seconds.',
      'The Audience Display, Stage Display and a new Second Screen editor share a cleaner layout: the screen\'s name and status at the top, guides for the safe area, and panels that stack on narrow windows.',
      'vMix: Phone, OBS and vMix can add CueDeck to vMix as an input and run overlay, cut, fade, fade to black, stream and recording, from the app, the phone remote, macros and the Control API.'
    ]
  },
  {
    title: 'Twitch viewer counts, camera layouts in looks, Companion module',
    items: [
      'Twitch viewer counts: add a Twitch app\'s Client ID and Secret under Streaming › Viewer chat, and the count shows in the chat bar next to YouTube and Facebook.',
      'Looks (Pro) can set the camera layout too, on the stream, the projector or both, so one click switches the camera with the props, stage layout and transition.',
      'The Bitfocus Companion module is ready to be published in Companion\'s module list (Stream Deck buttons that light up as things change).',
      'The licence server has a deployment guide, so activation keys can come straight from the shop.'
    ]
  },
  {
    title: 'Bibles included, Facebook chat, timelines and stage lighting',
    items: [
      'Five Bibles come with CueDeck (King James, ASV, Reina-Valera 1909, Louis Segond and the World English Bible): add one without internet from the Bible page.',
      'Viewer chat shows Facebook Page comments next to YouTube and Twitch, and how many people are watching on each.',
      'The stream mixer has a Camera sound row, for the microphone of the camera on the stream.',
      'Timeline cues (Pro): record the timing of a song once, and its slides move on by themselves next time.',
      'Stage lighting (Pro): send scenes to a DMX node or desk over Art-Net or sACN, from macros, slide cues and timelines.',
      'Licences can be activated online with an activation key, when your copy of CueDeck offers it.'
    ]
  },
  {
    title: 'A sound mixer for the stream, and Planning Center import',
    items: [
      'Streaming has a sound mixer: set the level of the microphone or desk, the videos and the background music for the stream, each with its own mute, even while you are live.',
      'A level meter shows what the stream is sending, and CueDeck warns you if the stream has had no sound for 20 seconds.',
      'Background music can now go into the stream too (off until you turn it on; check your streaming licence).',
      'Pro: import a service from Planning Center (New playlist › From Planning Center). Songs you already have are used; others are made from Planning Center\u2019s words; everything else gets a blank slide in the right place.'
    ]
  },
  {
    title: 'Stream Deck buttons that light up',
    items: [
      'Pro: Stream Deck buttons now light up the moment something changes: black, frozen, stream live, recording, a timer running, a prop showing. CueDeck sends every change over one live connection.',
      'A CueDeck module for Bitfocus Companion, with ready-made buttons for slides, the screen, the stream, macros, timers, props and stage layouts, and variables such as the section and slide number.',
      'Every change to CueDeck is now tested by a robot that runs the real app on Windows and Linux: it makes a song, goes live, blacks the screen, searches Help and restarts, before anything is released.'
    ]
  },
  {
    title: 'Safer installs and keys',
    items: [
      'Every Windows build is now installed, checked and uninstalled on a real Windows computer before release, and a copy whose files were changed refuses to start.',
      'Ready for signed installers: once a signing certificate is set up, Windows shows CueDeck’s publisher instead of an unknown-app warning, and updates must come from the same publisher.',
      'On Linux without a keyring, stream keys are no longer saved with weak protection: they stay in memory until CueDeck closes.',
      'The Licence Maker is sealed like CueDeck, and the build tools have no known security advisories.'
    ]
  },
  {
    title: 'Stream Deck control, backup recording, a sturdier app',
    items: [
      'Pro: a Control API for Stream Deck, Bitfocus Companion, hardware panels and scripts (Remote › Phone, OBS and vMix). Buttons run slides, black, macros, timers, props, stage layouts and Bible passages with a secret key.',
      'Studio: Record a backup whenever the stream is on (Streaming › Recording), so a dropped stream never loses the service.',
      'Built on Electron 45, React 19 and Vite 8: current security fixes, a much smaller install, and no native modules to rebuild.',
      'A fault on one part of the screen no longer blanks the whole window; the screens stay dark and recover, and errors are written to the log.',
      'Audience, second screen and stage windows load about four times less code. Slide PDFs now really have no margins.'
    ]
  },
  {
    title: 'GCash QR code',
    items: [
      'Support this project shows the GCash QR code: scan it with GCash, Maya or most bank apps (InstaPay).'
    ]
  },
  {
    title: 'Licence tab, website, GCash',
    items: [
      'Licence has its own tab in Settings, with Get Pro or Studio licence opening cuedeck.badua.uk.',
      'Support this project takes gifts by GCash QR code. About links to the CueDeck website and to the developer, Ruel Badua.'
    ]
  },
  {
    title: 'Clearer licence checks',
    items: [
      'The Licence card shows the ID of the signing key this copy of CueDeck accepts (K-XXXX-XXXX).',
      'A licence made with a different key is refused with both key IDs named, so it is clear which key to use.'
    ]
  },
  {
    title: 'Order a licence, support the project',
    items: [
      'Pro is $20 (was $25) and Studio $25 (was $30), one-time. Settings › Licence shows the prices and opens an order e-mail with your request code filled in.',
      'Support this project in the Help menu and under About: send a gift with GCash, or e-mail for other ways.'
    ]
  },
  {
    title: 'Free, Pro and Studio',
    items: [
      'CueDeck Free keeps everything a service needs. Pro adds a second screen, automation, remote users, stock media, the motion loop editor and all countdowns; Studio adds streaming and PTZ cameras.',
      'Every computer starts with a 30-day trial of everything. Activate a one-time licence in Settings › Licence, without internet.',
      'Your songs, services and media are never locked, and a running service is never stopped.'
    ]
  },
  {
    title: 'Delete permanently, exact links, new update source',
    items: [
      'Delete permanently beside Restore in Deleted songs, services, presentations and media files, with a question first.',
      'Links go to the exact place: Update ready opens the Updates card itself, the performance meter opens Performance, and the CCLI links open Song credits & CCLI.',
      'Updates now come from ruelbadua/cuedeck-releases. Built-in names say Service instead of Sunday, and the splash reads Developed by Ruel Badua.'
    ]
  },
  {
    title: 'Text directions, right-click to add loops, new splash',
    items: [
      'Ten text directions: left to right, right to left, top to bottom, bottom to top, stacked, vertical text, both 45° angles, rotate up and rotate down.',
      'Right-click a motion loop (or any media file) to add it to the open playlist or presentation, or to any other one. Motion loop now has its own button in the Add row.',
      'A new splash screen.'
    ]
  },
  {
    title: 'Motion designs, countdown templates, slide music and text effects',
    items: [
      '22 built-in motion designs, and a motion loop editor: colours, name, speed, mirror, zoom and an extra moving layer. Save them as your own designs.',
      'Every motion loop, including imported ones, works on slides, songs, presentations, playlists, themes and the countdown; Add content › Motion loop adds one as a slide.',
      '12 animated countdown templates for 1, 3, 5, 10 or 15 minutes (or any length), with their colours and words editable.',
      'Background music on a slide: it starts when the slide goes on screen and keeps playing until a slide stops it.',
      'Text transparency, direction (right to left, vertical), justify, lists, and effects such as Neon, Hollow, Splice, Echo and Glitch.'
    ]
  },
  {
    title: 'Import your own motion loops',
    items: [
      'New Import motion loop… button in the Media library (Import files… is unchanged): moving SVG designs and animated GIFs go straight to Motion loops.',
      'Motion loops shows the built-in loops plus Your motion loops, and Motion… in every background chooser lists them too, with a large preview.'
    ]
  },
  {
    title: 'Motion loops, full-screen remote, streaming, export and import, Audio and Bible settings',
    items: [
      'Motion loops move on the audience screen, in Preview and Live and on the active slide, even with the light performance profile.',
      'Phone remote: double-tap any empty spot to make the whole remote full screen (iPhone: Add to Home Screen). The phone stays awake more reliably.',
      'Streaming: a stream whose picture or audio device stops no longer reconnects forever. CueDeck finds the stage that stopped, fixes it and says so.',
      'Settings › Backup & import: export and import presentations, save a presentation as PDF, songs as text or JSON, media files, and motion designs as SVG.',
      'Settings › Audio: choose the audio output and the audience output, with a test sound (left, right or both).',
      'Settings › Bible: import Zefania and any XML Bible file, download Bibles, and manage installed translations.'
    ]
  },
  {
    title: 'Streaming fix, full-screen phone remote and bigger screens',
    items: [
      'Streaming no longer reconnects with "stopped moving" while data is going out: CueDeck reads ffmpeg\'s progress report and counts the bytes itself.',
      'Double-tap the screen picture on the phone remote to fill the phone or tablet; double-tap again to return.',
      'Phones and tablets stay awake while the remote or the stage display is open.',
      'The top bar shows the full logo and the button labels whenever there is room, and shrinks one step at a time.',
      'Screen sizes from 480p to 4K, 5K and 8K, plus 16:10, ultrawide, super wide and portrait shapes.',
      'Motion loops play again on the Motion loops page.',
      'Right-click a media file to rename it (in a small box or right on the card); double-click the name works too.',
      'Songs: Lines per slide is one neat group, and Delete shows with a single song selected.'
    ]
  },
  {
    title: 'Phone remote, stage tablets and smoother screens',
    items: [
      'The phone remote keeps the screen and the time at the top of every tab; videos and motion loops play there in step.',
      'Slides on the phone show real thumbnails, and tapping a service item opens its slides.',
      'Bible on the phone: pick verses in the chapter, see what is live, send in one tap.',
      'Remote in the top bar opens Phone, OBS and vMix at once.',
      'Stage display QR code for tablets, with how many are connected.',
      'Motion loops play large as a preview before you use them.',
      'Resizing the sidebars is smooth: slides follow the edge without lag.'
    ]
  },
  {
    title: 'Service start, smoother stream, media on stage',
    items: [
      'Set a start time next to the service date: the countdown starts by itself and the service clock starts on time.',
      'End Live ends the service clock (Resume if it was a mistake); the next service starts from 0:00.',
      'Phones show the service time next to the computer\'s clock, always in step with CueDeck.',
      'The stage display shows pictures, videos and web pages from the live slide in every layout.',
      'Smoother stream at 60 fps, and less delay inside CueDeck (about 0.3 s). See Help: Why the stream is 10+ seconds behind.',
      'The column resize grips are fully visible and easier to grab.'
    ]
  },
  {
    title: 'A new phone remote',
    items: [
      'Tabs for Actions, Stage, Flow, Slides, Bible and Chat, a picture of the screen, a LIVE badge, and changes pushed to the phone at once.',
      'Presenter QR: the pastor or guest speaker gets the stage display and a clicker on their phone.'
    ]
  },
  {
    title: 'Screens, stream and clickers',
    items: [
      'Previews play videos, motion loops and web pages; the Live monitor shows web pages as they really are on screen.',
      'Clickers: Page Down / Page Up move slides (also live), period or B blanks.',
      'Steadier stream on scaled Windows displays and over classic RTMP (IPv4).',
      'New slides are transparent; Key shows only for songs; web content has its own icon; column edges have a grip.'
    ]
  },
  {
    title: 'Service mode',
    items: ['Prepare and Service at the top: Service locks editing during worship, while going live, screens, stream, timers and chat work as usual.']
  },
  {
    title: 'Simpler and tidier',
    items: [
      'One End Live (Shift+C), Previous/Next under the slides and in the control bar.',
      'Start stream / Stop stream for the stream; Go Live / End Live for the screen.',
      'One ? menu for help, one gear for Settings (7 pages), Backup and Application; Look holds zoom and transition.',
      'Countdown inside Timers & messages; one Chat with Phones and Viewers; Edit song holds every song tool.'
    ]
  },
  {
    title: 'From the last updates',
    items: ['Steadier streaming (stream time, sized buffers, 10054 explained).', 'Lines per slide; Edit link for web pages.']
  }
]

/** The privacy policy: what CueDeck stores and every connection it can make, in plain words. */
export const PRIVACY: { title: string; text: string }[] = [
  { title: 'Everything stays on this computer', text: 'Songs, services, presentations, media, Bibles, settings and logs are kept in CueDeck’s data folder on this computer. CueDeck has no account, sends no usage statistics and shows no advertising.' },
  { title: 'Keys and passwords', text: 'Stream keys and API keys are stored encrypted with this computer’s own protection (Windows: DPAPI) and are never shown again or written to the logs.' },
  { title: 'Connections CueDeck makes', text: 'Only for features you turn on: your streaming service (YouTube, Facebook, Twitch or the address you enter), GitHub to check for updates, YouTube and Twitch to read the viewer chat, Pexels for stock pictures, and the Bible download library. The phone remote and browser sources listen on your local network only, behind a PIN or key.' },
  { title: 'Logs', text: 'The diagnostic log records what CueDeck did and any errors, to help solve problems. It never contains keys, and it stays on this computer unless you send it to someone.' }
]

/** Terms of use and copyright. */
export const TERMS: string[] = [
  `CueDeck © ${COPYRIGHT_YEAR} ${APP_DEVELOPER}. All rights reserved.`,
  'CueDeck is provided “as is”, without any warranty. Test your service, stream and screens before you rely on them.',
  'You are responsible for having the rights to the songs, Bible translations, pictures, videos and other material you show or stream (for example a CCLI licence for song lyrics and a streaming licence for live streams).',
  'CueDeck is built with open-source software, including Electron, Chromium, React and SQLite, each under its own licence. ffmpeg, used for streaming and recording, is a separate program under its own licence.'
]

/** "1.2 GB", "340 MB", "12 KB" */
export function formatBytes(n: number): string {
  if (n >= 1024 ** 3) return `${(n / 1024 ** 3).toFixed(1)} GB`
  if (n >= 1024 ** 2) return `${Math.round(n / 1024 ** 2)} MB`
  return `${Math.max(0, Math.round(n / 1024))} KB`
}

/** The version as shown under the logo: "v0.1.0". */
export const versionLabel = (v: string): string => (v ? `v${v.replace(/^v/i, '')}` : '')
