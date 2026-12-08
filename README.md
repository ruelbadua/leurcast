# CueDeck

Offline church presentation app for Windows (Electron + React + TypeScript + SQLite).

## Status
Written without network access, so `npm install`, the Electron build, the UI and the Windows installer have
**not** been run by me. What HAS been run (in a sandbox, against Node's built-in SQLite): about 420 unit, database,
network and real-ffmpeg tests covering migrations (including 001 -> 002 with existing data), lyric splitting, song operations, text formats,
undo history, live state and transitions, media files and playback state, themes, Bible references and import, scripture slides, presentations, timers and overlays, stage feed and layouts, stage display placement, display placement, keyboard shortcuts, the XML reader, OpenLyrics and native import/export, validation, and the song, playlist, transfer,
sample-content and recent-items repositories, plus the show-control layer (macros and looks, audio bin, animations, the web server on a real socket,
PIN login and lockout, streaming command line, progress and failure handling, and a fake-ffmpeg run of the stream controller). The logic layer, the store and the UI components also pass a TypeScript
check against minimal React/Electron type stubs.
The React/Electron code has not been compiled yet: expect a few typecheck errors on first run and send them back.

## Run it (Windows)
Requirements: Node.js 20 or newer. The included `.npmrc` makes `npm install` download a prebuilt
Electron binary of better-sqlite3, so Visual Studio Build Tools are not needed.
If you hit a native-module error, delete `node_modules` and run `npm install` again.

    npm install
    npm test          # unit + database tests (uses Node's built-in node:sqlite, Node 22.13+)
    npm run typecheck
    npm run dev       # start the app
    npm run dist      # Windows installer in dist/

If the app starts with a `better-sqlite3` / `NODE_MODULE_VERSION` error: `npm run rebuild`.

## What works in Phase 1
- Operator window: toolbar, library sidebar, preview + live panes, properties panel, bottom controls.
- Audience window (Open from the toolbar). Extra display present: fullscreen on it. One display: a normal window.
- Live engine in the main process: Go Live, Next/Previous (live navigation once something is on air),
  Black screen (overrides Freeze), Clear text / background / all, Freeze, fade transition.
- Clicking a slide only previews it. Only Go Live or live navigation changes the audience.
- Display unplugged: audience moves to a window on the main display, warning shown, live state kept.
- SQLite with versioned migrations (001 holds the full core schema), persisted settings, error log
  at `%APPDATA%/worship-presenter/logs/app.log`.
- Security: context isolation, sandbox, no Node in renderers, strict CSP, validated IPC, operator-only mutations.
- Scratch slides (typed test slides) are still available under Scratch slides.

## Phase 2: song library
- Songs list with instant search across titles, authors, tags and lyrics (Ctrl+F). New song from pasted lyrics.
- Lyric splitting: blank line = new slide; `[Verse 1]`, `[Chorus]` (or bare `Chorus:`) lines start sections;
  header-less paragraphs become Verse 1, 2, ...; long verses split evenly at your Max lines setting. No lyric line is dropped.
- Editing: Lyrics text tab (round-trips sections and your manual slide breaks), Slides tab with thumbnails,
  Split at cursor, Merge with next, Move earlier/later, Duplicate, Delete, section rename/type/reorder/delete.
- Song color plus per-slide background color. Autosave (600 ms) and Ctrl+S. Edits never change what is live.
- Duplicate song (copy), soft delete to Deleted songs with Restore, duplicate detection on create (title or opening lyrics).
- Imported/pasted text is kept untouched (`Load original pasted text`).
- Double-click a slide, or Enter, to go live; Next/Previous follow the open song.

## Phase 3: playlists and service planning
- Unlimited playlists: create, rename, edit event and service date, duplicate ("copy last Sunday"), soft delete and restore.
- Service order with songs and custom text slides (Welcome, Opening prayer, Sermon title, Offering, ...).
  The same song can appear more than once. Removing an item never deletes the song.
- Reorder by drag and drop, or keyboard: Up/Down select, Alt+Up/Alt+Down move, Delete removes (with confirmation).
- Operator notes per item. They live only in the operator UI and are never part of a live slide.
- Templates: Save as template, create a new service from a template (also from New playlist), templates are listed separately.
- Preview first: selecting an item or slide only previews it. Go Live (Enter, or double-click) sends it out.
  Next/Previous flow across items; Page Down / Page Up jump between items (buttons in the control bar too).
- Progress: the last item sent live is remembered per playlist ("Last on air"). It is a marker only and
  never puts anything on the audience screen when you reopen the app.
- Songs edited later are picked up when you return to the playlist. A song moved to Deleted still plays and is flagged;
  a song that no longer exists shows MISSING and is skipped by item navigation.
- "Add to service" button in the song editor adds the open song to the open playlist.

## Added to close out Phases 2 and 3
- **Text formatting:** font, size, bold, alignment, color, line spacing, shadow, vertical position and safe margin.
  Set for the whole song, or customize one slide; "Apply to the whole song" promotes a slide's look. Previews update immediately,
  and the audience screen uses the same renderer.
- **Song import/export:** OpenLyrics 0.8 (.xml), Worship Presenter (.json, lossless) and plain text (.txt) import;
  OpenLyrics and Worship Presenter export for one song or the whole library. Import shows a review step: nothing is saved
  until you confirm, likely duplicates are flagged and unchecked, existing songs are never overwritten, and the original
  pasted/imported text is kept. OpenLyrics is tested with this app's own files and sample documents, NOT yet with other programs.
- **Playlist import/export:** one self-contained, versioned file with songs and operator notes. Import creates a new playlist,
  reuses songs you already have, and never overwrites anything.
- **Undo / redo** for song edits (Ctrl+Z, Ctrl+Shift+Z, toolbar buttons). Rapid typing in one field counts as one step.
- **Recently used:** songs and playlists you opened, newest first.
- **Sample content:** three original songs, a demo Sunday service and a template (Import / Export dialog). Safe to run twice.
- **Toolbar:** Import / Export button, Undo and Redo.

## Phase 4: live presentation engine
- **Transitions:** Cut, Dissolve (crossfade) and Fade (old slide fades out, then the new one fades in). Pick from the control bar;
  duration is in Settings. **Cut** button / Shift+Enter changes instantly for one slide. Black is always a fast 120 ms overlay.
- **Test pattern:** color bars, grayscale ramp, grid, and 5% / 10% safe-area boxes for lining up a projector. Go Live or Clear all removes it.
- **Identify displays:** shows a number on each screen for 3 seconds (asks first if the audience screen is full screen).
- **Full screen control:** toolbar button to leave or return to full screen; Esc on the audience screen leaves full screen only.
- **Display changes:** a pure, unit-tested placement rule handles single display, extra display, chosen display, unplug and replug.
  Live state is never touched by any of it.
- **Remappable shortcuts** (Help, then Customize shortcuts): add or remove keys per action, conflicts and reserved keys rejected,
  dangerous actions (Clear everything, Test pattern) require Ctrl or Alt. Plain keys never fire while typing.
- **Progress and warnings:** "On air: slide N of M" in the control bar; a warning when you go live while the audience screen is closed.
- **Import safety:** large imports yield to the event loop every few songs so live commands are not held up.
- See `docs/displays-and-live-testing.md` for a hardware checklist to run before a service.

## Phase 5: media, backgrounds, themes and playback
- **Media library:** import by button or drag and drop (JPG, PNG, WebP, GIF, MP4, M4V, WebM, MP3, WAV, OGG, M4A, FLAC). Files are checked by
  contents, copied into a managed folder, de-duplicated by content, given thumbnails, durations and sizes, and can be renamed, categorized
  (backgrounds, logos), searched, deleted to a recoverable list, checked for missing files, replaced without breaking anything that uses them,
  and cleaned up (only files nothing uses). Unplayable files are flagged with the reason.
- **Backgrounds:** a song or a single slide can have an image or looping silent video, with Darken and Fit. Motion backgrounds keep playing
  when only the lyrics change.
- **Theme editor:** nine built-in presets (all contrast-tested) plus your own themes; apply to a song, or set a theme for new songs.
- **Playback:** image, video and audio playlist items; a playback bar with play, pause, seek, stop, volume, mute and loop; the operator
  sees progress and any codec error. Video never restarts by itself, and Black silences video.
- See `docs/media-and-themes.md` for details and a hardware checklist.

## Phase 6: Bible, sermons, announcements and per-slide backgrounds
- **Bible:** import a translation you are licensed to use (Worship Presenter .json, Zefania .xml, or one-verse-per-line .txt) with a review step and a
  rights confirmation; nothing is bundled except a tiny King James test sample. Typed references, book/chapter/verse pickers, word search, recent passages,
  verses-per-slide and length limits (long verses are split, never cut), reference formatting, and a themeable look. Works offline.
- **Presentations:** slides with positioned text boxes and pictures (drag to move and resize), per-box text format, video/audio slides, notes,
  built-in templates (sermon, announcements, welcome, scripture reading, prayer and offering, special event), save-as-template, undo/redo, autosave.
- **A different background on every slide:** songs, presentation slides and service text slides can each have their own color and image or video,
  with "apply to all" shortcuts and visible markers on slides that differ.
- Playlists can now hold presentations and Bible passages. See `docs/bible-and-presentations.md`.

## Phase 7: stage display and overlays
- **Stage display:** an optional third screen for the worship leader and musicians. Choose its display in Settings; it never takes the audience's display
  and falls back to a window (with a warning) if its display is missing. It is read-only: nothing on it can change the audience output.
- **Stage layouts:** three built-in layouts plus your own. Choose exactly which items appear (title, section, current lyrics, next slide, next song,
  timer, clock, position, message, status), their position, size, color and alignment, with automatic fit and a high-contrast option.
  Musicians keep seeing the lyrics even if you Clear text on the audience screen.
- **Timers:** countdown, count up, countdown to a time of day, and a clock; start/pause/reset from the control strip.
- **Messages:** text for the audience screen, the stage, or both, with auto-hide and scrolling; plus one-off quick messages.
- **Props:** logos, text, timers and clocks over the slides, independent of slide changes. Black covers all overlays on the audience screen.
- See `docs/stage-and-overlays.md` for a hardware checklist.

## Show control: macros, looks, audio, phone remote, OBS sources, streaming
Open **Macros, audio, streaming** in the sidebar. Full guide: `docs/show-control.md`.
- **Macros:** one button that runs several steps in order (black, clear, timers, messages, props, a look, audio, stage layout, transition, start/stop stream, wait N seconds).
  Run from the macro strip above the controls, from a phone, or attach one to a slide (**Properties > Cue**) so it runs when that slide goes live.
- **Looks:** a saved arrangement of props, stage layout and transition. "Save the current screen as a look" captures what is on screen now.
- **Transitions and animation:** seven slide transitions (cut, dissolve, fade, push, rise, zoom, wipe) and per-box build animations on presentation slides
  (fade, slide, zoom, pop, with wait and duration), plus "build in order".
- **Audio bin:** playlists of audio files with repeat (off/all/one), shuffle, fade-out, seek, volume, and a skip-over for files that will not play. Plays from the operator window.
- **Phone and tablet remote:** a PIN-protected web page on your network (with a QR code to open it): next/back, **pick any slide from the current list**, black, clear, macros, timers, messages, props, audio, and (if you allow it) start/stop streaming and recording.
  Off by default. A phone can only run a fixed list of commands; it cannot edit or delete anything, and cannot start the stream unless you allow that.
- **OBS and vMix browser sources:** `/output` (the live picture) and `/output?mode=lyrics` (words only, transparent, for lower thirds). Protected by a secret key in the address.
- **Recording:** records the audience output to a Matroska (.mkv) file in a folder you choose, independent of streaming. Refuses to start on a nearly full disk, never overwrites an earlier file, and finishes the file properly on stop.
- **Stage display on a tablet:** the stage layout as a web page (timers, clock, stage messages, next slide), with text that shrinks to fit.
- **System check:** tests the encoder, how fast this computer can encode, the audio input, the key store, folders and the network in about 15 seconds, and gives a report to copy. Run it before the first service.
- **Camera / capture card:** a live picture with the slides on the projector and/or the stream: in a corner, side by side, full screen, or with the slides' words over it. Switch from a strip in the main window, a macro, or the phone. Falls back to the slides if the camera fails; the camera is only open while a layout needs it.
- **Streaming:** sends the audience output to YouTube, Facebook, Twitch, Resi or any RTMP(S) address by running ffmpeg. The stream key is stored encrypted (Electron safeStorage) and is never sent back to the window.
  Reconnects automatically (five tries) on a dropped connection and stops with a plain message when the service refuses the key.

## Structure
    src/main      windows, live engine, db + migrations runner, settings, IPC, log
    src/preload   typed, minimal API exposed to renderers
    src/shared    types, pure live reducer, validation (unit tested)
    src/renderer  operator UI, audience view, scaled slide renderer
    migrations    SQL schema files, bundled into the app at build time
    tests         vitest unit tests

## Decisions and known gaps
- shadcn/ui is deferred: Phase 1 uses plain Tailwind components; it can be added with Phase 2's editor.
- Electron 33 is pinned for stability; plan an upgrade before production.
- Not yet built (later phases): backups that include media files, the session-restore prompt and the database-in-a-worker change (Phase 8);
  app icon and installer verification (Phase 9). The last live slide is saved for the restore prompt but never auto-shown.
- Stage limits: layouts are edited with numeric fields and a live preview (no dragging boxes on the preview yet); the stage shows chords as plain fixed-width text (no chord diagrams or capo);
  overlays are part of macros and looks, but a look cannot yet remember which messages are showing (only to hide them).
- Bible limits: USFM, OSIS, OpenSong, Beblia, USFX and Zefania are read; a second translation can be shown beside the first (round 16); one translation at a time (no side-by-side); Bible passages in playlists are not included in playlist export
  files (the translation text stays on the computer it was imported on); a very large Zefania file is parsed in one step, which can pause the window briefly.
- Presentation limits: boxes can be nudged and resized with the arrow keys (round 16). Text is typed directly on the canvas (double-click a box), and words can animate in and out (Motion tab).
- Media limits: the audio output can be chosen for room media and for background music (round 16); no built-in video converter (convert unusual codecs to MP4/H.264
  first), MOV and MKV are not accepted, and a full-screen video is not affected by Freeze. Media backgrounds are not carried in song or playlist export files.
- The `media://` file protocol, thumbnail capture and autoplay are Electron features I could not run here. They are the first things to check.
- Undo/redo covers song edits only. Playlist edits are not undoable, but deleted playlists and songs are recoverable from Deleted.
- Database integration tests need a Node-ABI build of better-sqlite3 (the install builds it for Electron); planned for Phase 8 (the sandbox tests use Node's built-in SQLite instead).
- Multi-monitor placement and fullscreen behavior must be verified on real hardware.
- Show-control limits (read `docs/show-control.md` before relying on these):
  - **Streaming and recording need ffmpeg**, which is not bundled (it is a large, separately licensed program). Put `ffmpeg.exe` in `resources/ffmpeg/` or next to Shepherd, or set its path in the streaming settings.
    One destination at a time, RTMP/RTMPS only (no SRT, WebRTC or Resi's own protocol), no adaptive bitrate. Recording while streaming encodes twice, so it uses more CPU.
  - **Stream sound is not mixed by Shepherd.** The picture is sent from the app; the audio comes from an audio input you choose (listing inputs works on Windows only). The audio bin is heard online only if it reaches that input.
  - **Camera:** one camera at a time (no switcher, no PTZ), no camera sound (use the mixer input), and not shown in OBS/vMix web pages (a page on another computer may not open the camera; add the camera in OBS/vMix directly). The camera in the **stream** is opened by the hidden stream window, which could not be run here (only the same page logic was, in Chromium with a fake camera).
  - Browser sources and the stream carry no sound from videos or the audio bin; they show a full-screen video's **picture** (muted, following play/pause/seek/loop). The room sound must reach the stream's audio input.
  - The phone remote uses plain HTTP on your local network (no HTTPS). Use a network you trust; the PIN is throttled but is not a substitute for a private network.
  - Slide cues are keyed by the slide's id, so copies of a slide share its cue, and sample songs with simple numbered ids can collide.
  - **What has and has not been run.** Verified here: the web pages in a real Chromium (output, lyrics, stage, phone), the stream and recording pipeline against a real ffmpeg (including a real RTMP loopback), the QR encoder with a real decoder, and all logic by tests. **Not run (needs Windows + Electron):** the hidden offscreen window that draws frames for ffmpeg, the audio bin player, safeStorage key encryption, Windows audio-device listing, the folder picker, and the Electron UI itself. Use the System check and `docs/hardware-checklist.md`, and test privately before a service.

## Rehearsal, auto-advance, aspect ratio, live zoom, logo (added)
- **Rehearsal mode** (toolbar): the operator works as normal, but the audience screen, stage display and OBS/vMix/phone screens stop following. Messages and props are hidden from them and video/audio will not start. Leaving rehearsal puts the operator back on what the screens still show.
- **Auto-advance:** presentation slides have a "Go to the next slide by itself after (seconds)" field. Black, Freeze and the test pattern hold the timer.
- **4:3:** Settings > Screen shape switches 16:9 / 4:3 everywhere at once.
- **Live zoom:** zoom buttons in the control bar; drag the live preview to choose the part that shows. A new slide resets zoom. Applies to the audience screen and the operator's live preview.
- **Logo / watermark:** Settings > Logo and watermark (corner, size, opacity, optional on the stage display). Black screen hides it.

## Remote chat and Quick Overlay (added)

- **Phone chat:** the phone remote has a "Chat with the operator" box. Messages show up in the operator window under **Phone chat** (unread count on the header). Reply there and the phone shows your answer at the top of its screen. Each phone message has **To audience** and **To stage** buttons that put its text over that screen for a short time. The chat is kept in memory only (last 200 messages) and is cleared when Shepherd closes or when you press **Clear chat**. A phone can send 6 messages per 10 seconds, so a stuck button cannot flood you.
- **Quick overlay:** in the Timers, messages and props strip, type a short announcement (up to 200 characters), pick how long it stays (5–60 s) and where it sits (lower third, top, centre), then send it **to the audience, the stage or both**. Each one hides itself; a red chip lets you hide it sooner. Overlays never reach the audience screen while you are rehearsing.
- **Announcements from a phone** are off by default. Turn them on in Settings → Phone and OBS ("Let the phone remote show announcements on the screens"). Chat to the operator needs no extra switch, because it cannot change what the audience sees.
- Text from phones is cleaned (control characters removed, length cut) before it is shown, and is always drawn as plain text.

## Presenter notes, zoom controls, song key and stage chords (added)
- **Presenter notes on the stage display:** the notes you type for a presentation slide show in a "Presenter notes (stage only)" box. Use the built-in layout *Lyrics with presenter notes*, or add the box to your own layout. Notes are removed from a slide when it goes live, so the audience screen never receives them. Song slides do not have notes yet.
- **Zoom from the phone:** the phone remote has Zoom +, Zoom − and Reset buttons, plus arrows to move around once zoomed. OBS and other browser sources follow the zoom of the audience screen.
- **Song key and chords:** each song has a key (Song editor > Key and chords). Type chords in the lyrics as `[G]Amazing [C]grace`; the audience never sees them. The built-in stage layout *Lyrics with chords* draws them above the words. Tablets and phones on the stage page get a Chords: Letters / Numbers button, remembered on each device. Transpose and "Chords → numbers" rewrite the song itself (Undo brings it back). Searching the lyrics and spotting duplicate songs ignore chords.

## Chord Editor and transposing for one service (added)
- **Chord Editor:** Song editor > Key and chords > *Open the Chord Editor*. Click the word or letter where a chord changes, then pick one of the song's seven chords or type another. Click a chord to change or remove it. A *Letters / Numbers* switch shows the whole song as chord letters or Nashville numbers; chords are always saved as letters, so you can switch at any time.
- **Key for this service:** select a song in the service order and use *Key for this service* (−1, +1, *Play in…*, *Original key*). Only the chords the band sees on the stage display change. The words and the song in your library are not touched, and the same song can be played in two keys in one service. The setting is copied when you duplicate a playlist, but it is not included in exported playlist files yet.

## Backups with media, Help panel and Getting Started tour (added)
- **Backup and restore:** Import and export (the arrows button) > *Backup and restore*. Choose what to include (songs, presentations, themes, service orders, media files) and press *Create backup…*. Everything goes into one `.shepbackup` file. On the same or another computer, *Restore from backup…* shows what is inside, lets you choose what to restore, and skips anything that matches what is already there (songs by title and opening lyrics, media files by their content, presentations, themes and service orders by name and content), so you never get doubles and nothing is replaced. A service order brings the songs and presentations it uses. Media is matched by content, so pictures are reused, not copied twice. A damaged, cut-short or changed file is refused or skipped with a message, and the library is never left half-written. Media is only included when *Media files* is ticked; a song or slide whose picture is in neither the backup nor the library gets a plain background and a note.
- **Help:** press `?` (or the Help button) to search every feature in plain words; the *Keyboard shortcuts* tab lists every key. The presentation editor also has a *Keyboard shortcuts (?)* button.
- **Getting Started tour:** shown once to a new operator, then from Help > *Take the Getting Started tour*. It points at the library, the preview, the Audience button, the playback controls, Rehearsal and Help.

## Presenter notes on the stage display (added)

- The notes you type for a presentation slide (Properties → Notes) can now appear on the stage display, in the app's stage window and on stage tablets. Add a **Presenter notes** box to a layout in Show setup, or pick the new built-in layout **Presenter notes (lyrics, notes, next)**, which puts the notes in yellow beside the lyrics.
- Notes show for the slide that is live, and follow it as you move through the presentation (also when the presentation is an item in a service). They update on the stage if you edit them while the slide is live.
- Notes never appear on the audience screen, the OBS/vMix page or the phone remote. They are removed from a slide when it goes live, so the audience side never holds them. A stage layout without a Notes box never receives them, which means the existing layouts and any tablet using them are unchanged.
- Song lyrics and the service item notes (Playlist → Operator notes) are not shown on the stage; only the per-slide notes of presentations are.

## Live Zoom on every screen (added)

- **Stage display:** while the live slide is zoomed, the slide's words on the stage display (the app's stage window and stage tablets) are magnified the same way, around the same point. Only the slide text zooms; the title, section, timer, notes and next-slide boxes stay put. A new slide, or returning to the whole slide, puts it back.
- **OBS / vMix page and the stream:** the output page magnifies the slides just like the audience screen. Messages, the logo and the camera stay where they are, and the "lyrics only" caption mode is not affected.
- **Phone remote:** a new **Zoom** card (shown while something is live) has **− Out**, **+ In** and **Whole slide**, and once zoomed in, arrows to move the view. Each tap is one step (0.5× or 10% of the slide), up to 4×. The phone shows the current zoom, and it follows changes made at the operator's computer too.
- A phone can only ask for a step, never for a number, and nothing happens (with a short message) when nothing is live.

## Chord settings: stage key and stage display (added)

- **Chords in songs:** write them inside the words, like `[G]Amazing [C]grace`. The audience screen, the OBS page and the phone never show them; they are removed when a slide goes live. Section labels such as `[Chorus]` or `[Bridge]` are no longer mistaken for chords.
- **Chord settings:** open a song and press **Chords…** (it shows the key once set). Pick the key the chords are written in (or press *Guess the key*), edit each slide's text with a palette of the key's chords that inserts at the cursor, and see exactly what the stage and the audience will show. One-step tools change the written chords for the whole song: ± 1 semitone, *Move to key*, *Rewrite as numbers / letters*, and *Remove all chords*. Each is a single Undo.
- **Per-song key:** *The band plays it in* sets the key the stage shows today, without changing the stored chords (G written, A on stage). *The stage shows* chooses letters (G C D) or Nashville numbers (1 4 5). Songs written in numbers are read in the song's key. The key is saved with the song, and in song exports and duplicates.
- **On the stage:** use the new built-in layout **Chords (chords over the words, next)**, or add a **Chords over the words** box to your own layout in Show setup. Chords sit above the right words in a fixed-width font, left-aligned so the columns stay lined up, and follow Live Zoom. A song without chords simply shows its words there. Stage layouts without that box never receive chords, so existing tablets are unchanged.

## How the two chord tools fit together (merged)

- **Chords…** (chord settings) and **Open the Chord Editor** (click-to-place editor, under Key and chords) work on the same song key and the same inline `[G]` chords. Use either.
- A song's stage chords go through three steps: written key → the key the band plays in (*The band plays it in*) → this service's *Key for this service*. The stage shows letters or numbers (the song's choice, or the button on each tablet).
- Phone zoom accepts both the older `op` wording and the newer `step` wording. The built-in stage layouts *Lyrics with presenter notes* and *Presenter notes (lyrics, notes, next)* are both kept.

## Stock backgrounds from Pexels (added)
- **Where:** Media library > *Stock backgrounds…*, and a *Stock…* button next to every background chooser (songs, slides, presentations, themes, Bible, service items).
- **First time:** the app asks for a free Pexels key (*Open the Pexels API page*, request a key, paste it). The key is kept by the main process only, encrypted with the system keychain the same way as the streaming key; the screen never holds it. If the computer cannot store it securely, it is kept until the app closes and the screen says so.
- **Searching:** Photos or Videos, landscape results only, 24 at a time with *Show more*. Previews are fetched by the app itself, so the window's security rules are unchanged. Your own Pexels allowance is shown under the results.
- **Saving:** *Save to library* puts the file under Backgrounds, named with its creator ("Pexels photo 123 by Jane Doe"). From a background chooser, *Use as background* saves and applies it in one step. A photo is the 1880 px version; a video is the mp4 closest to 1080p (never 4K). The same file is never added twice.
- **Safety limits:** the app only downloads files whose addresses came back in its own last search and sit on pexels.com over https, follows redirects only to other pexels.com addresses, and stops a download that grows past 30 MB (photos) or 250 MB (videos). The key is only ever sent to api.pexels.com.
- **Credit:** Pexels asks apps to link back to them; the panel does, and each result shows its creator.

## Import PowerPoint, PDF and photos; 14 languages (added)
- **Import…** (Presentations list). *PowerPoint or PDF file…* and *Photos as a slideshow…*.
  - **.pptx:** read from the file itself (PowerPoint does not need to be installed). Text boxes, pictures, backgrounds (including the theme's colors through the layout and master) and speaker notes become editable slides; speaker notes become the slide's private notes. Shapes without their own position take it from their layout. Grouped shapes keep their relative place. Pictures are saved to the media library once. Not brought across, and reported: animations, slide transitions, tables, charts, SmartArt, embedded video, and pictures that are not PNG, JPEG, GIF or WebP. Colors that PowerPoint lightens or darkens are used as the base color. Old `.ppt` files must be saved as `.pptx` first.
  - **Safety:** the file is unzipped with limits (8,000 parts, 150 MB per part, 1 GB in all, 400 MB file), only the presentation parts are read, and links to the outside are never followed.
  - **PDF:** drawn page by page by the app's own window (up to 300 pages, about the output width), each page saved as a JPEG picture and shown full screen. Text in a PDF cannot be edited.
  - **Photos:** many pictures at once, one per slide, in file-name order, with an optional seconds-per-photo auto-advance.
- **Languages:** Settings > Language. English, Spanish, Italian, Portuguese, Tagalog, Korean, French, Chinese (Simplified), Hindi, Arabic, Indonesian, Tamil, Russian and Ukrainian. Arabic switches the window to right-to-left. A new operator starts in the computer's language when it is one of these. Translated so far: the library list, top bar, playback controls, live badges, rehearsal screens and Settings' language picker (about 67 phrases per language, in `src/shared/i18n/`). Everything else, including Help articles and the tour, falls back to English. To translate more: add the key to `en.ts`; the tests then require it in every language file and check the `{placeholders}`. These translations were written by an AI and should be reviewed by a native speaker before wider use.
- **Fonts for other scripts:** the font list now has an *Other scripts* group (Nirmala UI for Tamil, Telugu, Hindi and Bengali, Mangal, Latha, Gautami, Traditional Arabic, Sakkal Majalla, Malgun Gothic, Microsoft YaHei, Leelawadee UI). They are Windows fonts; slide text falls back to a font that has the script if one is missing.

## PowerPoint clicks and slide transitions (added)

Importing a `.pptx` now brings across what PowerPoint recorded, and the app plays it by itself. PowerPoint is **not** needed on the computer.

- **Clicks.** Each click in PowerPoint becomes one press of Next. Boxes stay hidden until their click; Next plays the next click first and only then moves to the next slide. Previous takes a click back. The control bar shows `· 2/3` next to "On air" while a slide has clicks. A box can also start by itself when the slide appears.
- **Effects read from the file:** Appear, Fade, Fly In (4 directions), Wipe (4 directions), Zoom, and exits (the box leaves on its click). Bullets that come in one at a time become one box each, stacked inside the original box. Effects with no exact match play as a fade and are counted in the import notes.
- **Slide transitions:** Fade, Dissolve, Morph (as a dissolve), Push, Cover/Pull (as push), Wipe, Zoom and Cut, with PowerPoint's speed or exact length. A slide's own transition replaces the default one. The "After 00:05" time becomes the slide's auto-advance.
- **Not imported (counted in the import notes):** emphasis effects, motion paths, sounds, triggers, and the second and later effects on the same box.
- **Edit them yourself.** In the presentation editor, pick a box and choose its animation, whether it starts by itself or on a click, the click number, and "Leaves instead of arriving". For a slide, choose its own transition and length.

Not tested against real decks from PowerPoint itself, only against hand-built files that follow its file format; try your own decks and report anything that plays differently.

## Settings tabs, Language, Theme and a new look (added)

- **Settings is now General / Screens / Playback.** Language is the first item on General. It was always in Settings, but at the bottom of a dialog that could not scroll, so on a normal window it was cut off. Every dialog now has a fixed header and scrolling content.
- **Theme:** Dark, Light or Match system, plus the accent colour (text on the accent switches between dark and white automatically so it stays readable). The operator window only; the audience, stage and browser screens are never affected.
- **New look:** colour tokens (CSS variables) behind every colour, Inter font, rounder controls, a grouped library list with Media and Tools folding away, quieter scrollbars, icon-only secondary buttons on narrower windows.
- Only about 85 phrases per language are translated (menus, toolbar, controls, Settings tabs). Other dialogs, Help articles and the tour are still English. The translations were written without a native review.

## Workspace layout (redesign)

- **Top bar:** church name, save status, global search, playlist picker, Audience / Stage / Rehearsal chips, LIVE badge, Undo/Redo, Import/Export, Settings, Help.
- **Modules:** Playlists, Presentations, Songs, Bible, Media library (Images, Videos, Audio, Backgrounds, Motion loops, Logos), Countdown, Audience display, Stage display.
- **Add Content** bar (song, text, presentation, Bible, image, video, audio, import PPTX/PDF, web page, photo slideshow) works in both Playlists and Presentations.
- **Grouping:** services, service items, presentations and slides can be grouped by name (migration `006_grouping.sql`); drag and drop reorders and regroups.
- **Up Next** rail shows live/next markers, reorder and quick jump. The control bar is a single row with a confirmed Clear All.
- **Web content** is https-only, shown in a sandboxed frame on the audience screen (some sites refuse framing).
- **Appearance:** 5 window styles × 13 accent themes (plus custom), set independently in Settings.
- **Prism Slate** colours icons by function with the rainbow (red = live/stop/delete, orange = video/timers, yellow = settings/help, green = music/add, blue = screens/search/layout, indigo = Bible/text, violet = images/groups/undo). Same function, same colour everywhere.
- **Backups** keep service, service-item and presentation groups.

## Known limitations / outstanding

- **Backup and restore** keep service, service-item and presentation groups (done; covered by tests).
- **Group folding and short screens:** group folds are remembered; the Preview/Live monitors shrink with window height and stay pinned while the slide area scrolls (done).
- **Translations:** the strings added for the redesign exist in all 14 languages but have not been reviewed by native speakers.
- **Web content** appears only on the live audience screen. The operator monitors show an address card instead, on purpose, so a page can never load or play on the operator side.
  - Sites that forbid framing (Canva, Google Docs and similar) used to show a blank white box. Shepherd now removes `X-Frame-Options` and CSP `frame-ancestors` from framed pages only (`src/main/frameHeaders.ts`).
  - Pages that need you to sign in, or that block embedding by script, may still not display. For Canva use the public "view" link of a design, or its Present mode link.


## Editors (Countdown, Slide designer, Stage display)
- **Countdown editor** (Countdown workspace): duration, target time or clock; text, design and background; show on audience, stage or both; Go Live.
- **Slide designer** (Audience workspace, Presentations toolbar): text, shapes, pictures and live camera objects with fills (solid, gradient, image, video, camera) and effects (shadow, glow, outline, blur, opacity, rotation); in-app generated background images; apply a theme to every slide.
- **Stage display editor** (Stage workspace): drag and resize layouts (copy a built-in first), auto-fit text, high contrast, timers, video time left, a stage-only custom message and quick messages.
- Limits: camera objects show on the audience screen only; video time is not available on the web/tablet stage; new editor strings are English only.


## Sunday-safety and compliance tools (added)

- **Song credits on screen (CCLI):** Settings → *Song credits & CCLI*. Enter your CCLI License number once and choose where the credit appears: never, first slide, last slide, first and last, or every slide, with a size slider and a live example. The line reads `“Title” Author · © Copyright · CCLI Song #1234 · CCLI License #5678` and is built from the song's own details, so a song with no author, copyright or number shows nothing. It moves with the words (transitions, Freeze), *Clear text* hides it, and it appears on the audience screen, the operator's live monitor, OBS/vMix `/output` and the stream (not in lyrics-only caption mode). The song editor shows exactly what will appear under *Copyright, license, language and tags*.
- **CCLI usage report:** each song is counted once per day it goes live on the audience screen; rehearsal never counts (migration `007_song_usage.sql`). Open it from Settings → Song credits & CCLI → *Open the usage report*: last 6 or 3 months, this year or custom dates, songs missing a CCLI number are flagged, a use shown by mistake can be removed, and *Save as spreadsheet (CSV)* writes a file Excel opens correctly (formula injection is defused). The title, author, copyright and number are copied at the time of use, so the report stays right after a song is renamed or deleted.
- **Run sheet:** *Run sheet* button on every playlist. Saves a printable A4 PDF of the service order (groups, item types, song keys including *Key for this service*, operator notes, optionally every slide's words) and opens it ready to print. It is rendered in a hidden window with JavaScript turned off.
- **Restore after a crash or power cut:** if Shepherd did not close normally while something was on air (within the last 6 hours), a banner names the slide and offers *Show it again* or *Dismiss*. Nothing is put on screen until the operator chooses.
- **Diagnostics:** Settings → General → *Troubleshooting*: *Open log folder* and *View diagnostics…* (versions, screens, folders, library counts and the latest warnings and errors; no songs, keys or PINs), with *Copy*. The log now rotates at 5 MB (`app.log` → `app.old.log`).
- **Search everything:** the top-bar search also finds Bible references (type `John 3:16` or `ps 23`, Enter opens it in Scripture) and media files.
- **Fix:** *Next item / Previous item* (Page Down / Page Up) while live sent only the first slide's words and background colour, dropping its text format, background picture or video, text boxes and chords. It now sends the full slide.

## Round 2: usage history in backups, SongSelect and .pro6 song import, two-language lyrics, MIDI control (added)

- **CCLI usage history in backups:** a new *CCLI usage history* choice in Backup and restore. Songs still in the library travel with their history; a use of a deleted song is matched by title (and CCLI number) on the other computer, or left out with a note. Restoring twice never doubles a use.
- **Import from SongSelect and .pro6 files:** *Import songs…* now reads SongSelect lyrics downloads (`.txt` with the CCLI footer) and `.usr` files, and `.pro6` song files (words from the PlainText store, or from RTF in older files). Title, sections, authors, copyright and the CCLI song number come across; the SongSelect footer never becomes a slide; slides with no words are counted in the notes. `.pro` song files are binary and are refused with instructions to export as text.
- **Lyrics in two languages:** each song slide has a *Second language* box; on the Lyrics tab, a `---` line in a slide puts the translation under it (round-trips both ways). The translation is drawn under the main words on the audience screen, the previews, thumbnails, Up Next and OBS/vMix, with its own size, colour and italics (Settings → Playback & Themes → *Second language*), and can be turned off for everyone at once. Stored inside the slide's existing JSON, so no database change; included in backups and Worship Presenter exports. OpenLyrics export writes it as a second `<verse lang>` and reads it back (round 15).
- **MIDI control:** Settings → *MIDI control*. *Learn a new trigger*, press a key, pad or button, then choose Next/Previous slide, Go Live, Next/Previous item, Black, Clear text, Clear everything or any macro; limit it to a device or channel and *Test* it. Controllers fire once when pushed past half way. Uses Web MIDI in the operator window (no extra install); system-exclusive messages are always refused.
- **Help** has new topics for all of the above and the round-1 features.

## Round 3: second audience screen and the Scripture browser (added)

- **Second audience screen (Screen 2):** a third output window for another projector, a TV in the lobby or an overflow room. **Screen 2** in the top bar opens and closes it (green when it is full screen, amber with the reason when it had to fall back to a window); Settings → Displays & Output → *Second audience screen* chooses its display and what it shows:
  *Same as the audience screen*, *Slides only* (no messages, props or logo) or *Words only, large* (white on black, with a size slider; second-language lines included).
  It never covers the main, audience or stage display (a pure, tested placement rule), follows unplug/replug like the others, follows rehearsal and Black, keeps the computer awake, and plays a full-screen video in step but **muted**: the sound comes only from the main audience screen, and only the main screen reports playback back to the operator.
- **Scripture browser** (Bible module), built to the supplied design:
  - **Toolbar:** translation (with *Manage translations…*), *Search by reference or verse text…* (a reference offers *Go to*; words list matching verses), *Slide options* and *Look* popovers, and *Standard / Browser*.
  - **Breadcrumb** Books › John › Chapter 3, and a **history** button with the recent passages.
  - **Books:** find-as-you-type (names, abbreviations, aliases like “1 jn”, or the number), *All / Old Testament / New Testament* with counts, rows with number, name and tag (JOHN, 1JOHN).
  - **Chapters:** a grid; **Verses:** numbered rows with ‹ John 3 › chapter arrows.
  - **Click = send, Ctrl+Click = multi, Shift+Click = range** (Ctrl+Shift adds a range). A single click shows one verse per slide for the whole chapter, so Next / Previous continue verse by verse; picked verses use your *verses per slide* setting. The live verses are marked LIVE in red.
  - **Footer:** “N verses selected (John 3:16–18, 20)”, *Clear*, *Add to service*, *Add to presentation*, *Send to Output*.
  - **Right rail in Scripture:** LIVE with *End Live*, the live picture, Previous / Black / Hide the words / Next, *Up next*, and the *Service flow* of the open playlist.
- Verified here by driving the built operator window in Chromium with a stand-in for the desktop API (book filter, chapter, click-to-send, Ctrl+Click, Shift+Click, Send to Output, slide options), and by rendering the second screen's looks. The real Electron windows on real displays still need the hardware checklist.

## Round 4: motion loops, combined verses, monitors in the right column, transition lengths (added)

- **20 built-in motion loops** (`src/shared/motionLoops.ts`): Sunset Horizon, Emerald Mesh, Ocean Depths, Aurora, Royal Velvet, Midnight Stars, Golden Hour, Crimson Grace, Morning Mist, Heavenly Light, Deep Space, Calm Waters, Lavender Fields, Warm Embers, Glacier, Forest Canopy, Rose Dawn, Holy Fire, Graphite Flow, Cross of Light.
  They are drawn by the app (soft lights drifting over a gradient, plus stars, light rays, bokeh, embers or waves), so there are no video files to ship or import, they are sharp at any resolution, loop without a seam, and only use GPU-friendly transforms.
  A new background kind (`kind: 'motion'`) works everywhere a background does: songs, slides, presentations, themes, Scripture, service text slides. **Motion…** in every background chooser opens a grid of live previews; they also appear in *Media library → Motion loops*.
  Drawn on the audience screen, Screen 2, the operator monitors and thumbnails (frozen there, to keep the operator window light) and the OBS/vMix page (built through the CSSOM, so the page's strict style policy is kept). Backups carry them with no file.
- **Picked verses on one slide:** Ctrl/Shift-picked verses are sent as one passage on one slide (flowing paragraph, verse numbers kept if on, reference like *John 3:1–3 (ADB)*), with the text size worked out to fit. *Slide options → Put picked verses together on one slide* turns it off.
- **Preview and Live in the right column** (as in the reference design): Live on top with *End Live* and Previous / Black / Hide the words / Next, then Preview with *Go Live*, then Up Next and the properties. The middle area is all slides and service order. The column is wider (380 px) and scrolls as a whole. *Settings → Appearance → Layout* puts the monitors back above the slides.
- **A length for each transition:** a length picker sits next to the transition in the control bar, and *Settings → Playback & Themes* lists every transition with its own length. Choosing a transition (control bar, Settings, macro or look) brings back its length; an existing single length is kept for the transition that was chosen.

## Round 5: Playlist and Presentation redesign (grouping, Edit Content, colour-coded slides) (added)

Built to the supplied reference: the service order on the left with numbers, coloured type icons and collapsible groups; slide cards with a number, a coloured section badge and a coloured bar; the Live column on the right.

- **Service order in the left column** (Playlists): *Service order* / *Services* switch at the top (opening a service from Services shows its order). Numbered rows with a drag handle, a type icon in its colour, the title and slide count, LIVE / MISSING / last-on-air badges; double-click goes live; Up/Down, Alt+Up/Down and Delete still work. The middle shows the selected item's slides.
- **Collapsible, draggable groups** (service order, Services, Presentations, and presentation slides in Group view), one shared component (`GroupedList`) and one tested rule (`planDrop` in `src/shared/organize.ts`):
  drop *above* an entry (joins its group), *onto* a group heading (into the group, at its end), *above* a heading or on the *end* zone (out of any group), or drag a *heading* to move the whole group (never splitting another). A line, a highlighted heading or the end zone shows where it lands. Several Ctrl-picked rows move together. *Remove from group* keeps the content. Folded groups keep their colours visible as dots; folds are remembered per service.
  A service's new order and groups are saved in **one** step (`playlists:arrange`), shown at once and put back if the save fails.
- **Edit Content for every slide**: pencil and picture buttons on each card (on hover), and a right-click menu (Edit content, Change background, Go Live, colour labels); also *Edit content…* in each service item's menu.
  Song slide: words with chords, second language, colour, background, text format, with a live preview, saved to the song (every service using it updates). Text slide: title, words, colour, background. Scripture item: another passage or translation, same look. Media item: another file, same place, notes and group. Presentation slide: opens the slide designer on that slide, then returns to the service and the slide.
- **Colour-coded slides**: seven colour labels (the app's icon colours, so they follow every accent theme and window style) plus *Auto*. Song sections are coloured automatically (verse green, chorus red, pre-chorus orange, bridge violet, tag yellow, intro/ending blue, interlude indigo); service items use their type colour. Shown on cards (badge and bottom bar), in list view, on folded groups and as the type icons. Saved inside each slide's existing JSON, so **no database migration** and no change to existing data; colours never reach the audience screen, stage, OBS or stream.
- **Slides per row**: Auto / 3 / 4 / 5 / 6 next to the view switch in Grid and Group view (remembered).

## Round 6: slide toolbar, Reorder mode, pager (added)

- **Key toolbar above a song's slides** (service): guitar button (*Play in…* any key, *Original key*), **−** / **+** half step, and the key it is played in with the change (*A +2*), highlighted when moved. For this service only, the band's chords only.
  Fixed on the way (it also affected the older *Key for this service* panel): a key change now shows at once and the moved chords reach the stage as soon as it is saved; before, quick repeated clicks saved the same value and the slides kept the old chords until the service was reopened.
- **Reorder mode (the lock)**: slides are locked by default, so nothing can be dragged by accident during a service. Unlocking shows *Reorder mode ON* (with *Original order* and *Done*). In a service, a song's, presentation's or Scripture item's slides are rearranged **for this service only** (stored with the item next to its key change, copied with the service, the library content untouched; kept by position because songs and presentations get new slide ids when saved, and ignored if the number of slides changes). In Presentations, it rearranges the presentation itself, including dragging into and out of groups in Group view.
- **Pager under the slides**: big Previous / Next buttons, *N / M* across the whole service, song or presentation, and a keyboard button for the shortcuts. They behave like the arrow keys (they move the audience screen once something is live).

## Round 7: Audience display editor, slider fix, folded labels, playing previews (added)

- **Audience display editor** (*Audience display → Open the audience editor*), built like the stage editor: a list of what is on the audience screen (lyrics and text, the song credit, the logo, every prop), a live preview where each box is dragged to move and its blue corner to resize (arrow keys nudge, Shift for bigger steps), and an inspector with exact numbers, lyrics presets (whole screen, lower third, upper third, middle band, left or right half), credit placement, size and when it shows, logo image, size, opacity and corner, prop opacity and size, and *Reset the layout*. Dragging changes the preview at once and saves when let go.
  The lyrics and credit areas (`settings.audienceLayout`, `src/shared/audienceLayout.ts`) and the free logo position apply to songs and text slides everywhere the slide is drawn: audience screen, Screen 2, the operator's monitors and cards, and the OBS / vMix page. Presentation and Scripture slides keep their own boxes.
- **Sliders fixed**: *Interface scale* saved on every step and rescaled the window under the pointer, so it jumped; it now follows the pointer, shows the value while dragging and applies when let go. Every settings-backed slider (Settings, Scripture options, messages and props, darken, text format, the editors) now uses one component (`RangeInput`) that keeps its own position while the save catches up, so none of them stutter.
- **Folded side bar**: shows the list's name written down the strip (*SERVICE ORDER*, *SONGS*, *PRESENTATIONS*…) and its count; clicking anywhere on it unfolds it.
- **Playing previews** (on by default; *Settings → Appearance → Layout*): motion loops move on every slide card and on the Preview and Live monitors; background videos play on the monitors and on the card being previewed or pointed at (not on every card, to keep the operator computer light); a video item shows a large preview with play / pause, stop, loop, mute and position for the audience screen (or *Play on the audience screen* before it is on), following the audience screen's playback without sound. The Live monitor now shows the playing video instead of a still. Web pages and the camera stay pictures in the operator window, as before.

## Round 8: folding right column, background music widget, preview sound, Up Next in place of Preview, see-through pager (added)

- **Right column folds away** like the left list: the button at its top (Playlists, Presentations, Songs, Scripture…) folds it to a 44 px strip that reads **LIVE** in red with a pulsing dot while something is on air (*NOTHING LIVE* / *REHEARSAL* otherwise); clicking the strip brings it back. Remembered between runs.
- **Up Next instead of Preview** in the right column: Live (with End Live and Previous / Black / Hide the words / Next) and then Up Next. The previewed slide is the one shown large in the middle (the tour's Preview step points there). *Settings → Appearance → Layout → Above the slides* still gives both monitors on top.
- **Background music widget**: a **Music** button in the top bar on every screen, showing the track and a pause button while it plays. It opens a player with the audio-bin transport (play/pause, previous, next, stop, fade out, shuffle, repeat, position, volume), every audio file in the library (search, click to play, *Add files…*) and the audio playlists. It plays through the operator computer's sound output, independent of the slides, using the existing audio bin.
- **Sound in the preview**: a headphones button on a video item's preview plays its sound on this computer (remembered); it is silenced automatically while the same video is on the audience screen, so it is never heard twice. Audio items get a small listen player before they are sent.
- **See-through pager**: the Previous / Next bar under the slides has no background; only its buttons catch the mouse, half transparent until pointed at, so the slide or video under it stays visible.

## Round 9: responsive toolbars, playlist picker, music library tools, countdown animations, automatic colours, in-app questions (added)

- **Toolbars that fit** (`operator/useFit.ts`): the top bar, the workspace tabs and the control bar measure their own row (not the window width, so the interface size, language and church name are taken into account) and give up labels step by step for icons with tooltips and accessible names. Pop-ups (search results, menus, the music player) are ignored by the measurement, so they are never clipped. No overlapping, no sideways scrolling.
- **Choose a playlist** in the top bar now opens Playlists with that service's running order in the left column (the sidebar tab lives in `layoutStore.usePlaylistTab`, unfolded if it was folded) and its first item's slides in the middle (`navigation.openPlaylistView`, also used by search).
- **Opens maximized**: the operator window is maximized on launch; 1440×860 is what it restores to.
- **Music widget**: Ctrl+Click, Shift+Click and Ctrl+A pick tracks; *Add to playlist* (new or existing, no duplicates) and *Genre…* act on the picked tracks; files are grouped by genre (fold a genre, or filter to one), and can be renamed inline (double-click, F2 or the pencil). Genres are a new setting, `audioGenres` (asset id → genre), validated like every other setting.
- **Countdown**: built-in **motion loops** as its background (`bgMotion`) as well as pictures and videos, and an **Animation** tab: Progress ring, Pulse, Heartbeat, Tick, Flip, Glow, Breathe or None, plus *Hurry in the last 10 seconds*. The keyframes travel with the countdown (`shared/countdownFx.ts`), so the audience, stage and preview windows all animate. Countdowns saved before this keep working (the new fields are optional).
- **Automatic colour labels**: each verse number has its own colour, choruses are always red, custom sections and presentation groups are coloured by name (a stable hash, so the same name is always the same colour), and ungrouped slides take turns so neighbours differ. A colour you pick still wins.
- **Questions and messages**: every `window.confirm` (43 of them) is replaced by `confirmAsk()` — an animated in-app dialog with the question as the title, the detail underneath and a button named for the action (red, with Cancel focused, when it destroys something; Escape cancels without closing the dialog underneath). Notices and confirmations of done work are animated toasts in the bottom-right corner instead of banners that pushed the workspace down.
- **No sideways scrolling**: every workspace, the Settings, Help and Import / Export dialogs and the music player were checked at 1366×768 and 1100×680; the slide toolbars, the stage display setup and the props list now wrap instead of overflowing.

## Round 10: toolbars that never stick, real font previews, more Bible formats, backgrounds for many things at once, text styling and inline editing (added)

- **Toolbars**: `useFit` now starts again from full labels whenever the bar's width or content changes (and once fonts have loaded), stepping down only while the row does not fit — all before the screen is painted. The old version could stay on icons-only after a moment of narrow width (a window that opens small and is then maximized). **Shepherd Presenter** always shows in the top bar, with the church name under it while there is room.
- **Font picker** (`FontPicker.tsx`): every name drawn in its own font, with search and keyboard choice; recommended fonts, other scripts, then every font installed on the computer (Windows registry via `reg query`, fontconfig elsewhere, plus the browser's Local Font Access when allowed). Font names are now any safe family name (`isFontName`: letters, digits, spaces and `. _ - & ( ) +`) instead of a fixed list.
- **Bible import**: Zefania, **OSIS**, **USFX**, **OpenSong** (how NIV/NKJV/ESV files are usually shared) and **Holy Bible XML / Beblia**, recognised by content (`parseBibleXml`), with footnotes and headings left out, details filled in from the file where present.
- **Backgrounds for many things at once**: Ctrl/Shift+Click in the service order, the song list, presentation slides; Background… under the Scripture verses. Service items get a per-service background (`ItemPatch.background`, stored with the item's other per-service settings; songs and presentations in the library are untouched). Every picker offers Motion loops; the per-slide control has a Motion loop… button.
- **Default look**: Prism Slate.
- **Edit text slide**: the form column can shrink (`minmax(0,1fr)`), the background picker's buttons wrap, the dialog is wider; dialogs now render in a portal, so a dialog opened from another (Motion…, Stock…) sits above it instead of being trapped inside it.
- **Toasts**: a queue in the bottom-right corner; every message fades by itself (3–7 s, with a progress bar); saves of songs, presentations and services, and changes in Settings and the editors, show "saved" toasts (merged into one while typing).
- **Timers & messages** workspace tab with Timers, Messages and Props (they were tucked under Countdown and Audience display).
- **Templates and designs** (and service Templates) fold away from their heading; remembered.
- **Designer text**: double-click a text box to type on the slide with a formatting toolbar (bold, italic, underline, strike, word colour, highlight, clear). Formatting of parts of the text is stored as a small markup (`shared/richText.ts`: `<b>`, `<i>`, `<u>`, `<s>`, `<color #hex>`, `<mark #hex>`), always drawn as text (never HTML); the stage display and search get the plain words. New box styles for songs and boxes: weight, italic, underline, strike, letter spacing, capitals and a text background (panel or per-line highlight with colour, transparency, corners and padding). The OBS/browser-source page renders all of it with the same parser.

## Round 11: core fixes and live-production features (added)

- **One timer list** (`shared/overlays.allTimers`): the Countdown screen's timer (from the Countdown editor) is listed first everywhere a timer is chosen: props, stage layouts, the overlay strip, macros and phones. Timers & messages shows it with the same settings as the editor (one source of truth, `settings.countdown`), plus Start/Pause/Reset on every timer and Show/Hide for the countdown screen. A new timer prop starts on the countdown timer instead of "Choose…".
- **Go Live** opens the audience screen when it is closed (except in Rehearsal), for slides, songs, Scripture, the countdown and props, so what is sent is seen at once.
- **Transparent backgrounds**: `isBgColor` accepts `transparent` for slides, presentations, songs, text slides and backups; a Transparent button sits next to every slide background colour; new presentations, web presentations and text slides are transparent by default.
- **Audience display designer**: every slide in the list has its own Duplicate and Delete, and slides can be dragged into a new order (saved with the presentation, undoable).
- **Media**: Restart in the video/audio transport (with Play, Pause, Stop, seek, loop and volume).
- **Presentations**: filter by kind and sort (your order, name, recently changed, most slides); drag-to-reorder only in your own order.
- **Web content**: share links are turned into embeddable players (`shared/web.embedUrl`: YouTube incl. youtu.be and Shorts, Vimeo, Figma, Canva, Google Slides, Loom, Adobe Express); offline state shows a message and reloads when the connection returns.
- **Lower thirds and scoreboards**: new prop kinds (`PropDef.kind` `lowerThird` / `scoreboard`, optional fields validated), drawn on the audience screens and — like every prop now — on OBS/vMix browser sources (`BrowserOutput.props`, re-sent every second while a timer or clock changes). Quick score buttons in the overlay strip. Clock props can show seconds.

## Round 12: web page control, transparency checkerboard, phone remote designer (added)

- **Control live web pages** (`main/webControl.ts`, `shared/webControl.ts`, `operator/WebControls.tsx`): while a web slide is live, controls under Live send sound on/off, reload, back/forward, previous/next (arrow keys), scroll, and video play/pause to the page on the audience screens. **Control** shows a live picture of the page (captured from the audience window a few times a second) on which clicks, scrolling and keys are replayed through Chromium's input protocol, so they count as real input while the operator keeps focus. Web pages in the operator's own previews are always muted.
- **Transparency checkerboard**: a transparent slide is drawn on a grey checkerboard everywhere in the operator window (`ShowTransparencyContext`); the audience screen still shows black and OBS/vMix see through.
- **Phone remote designer** (More → Phone remote design, or Network settings): theme, main button colour, button and text size, sign-in title, and show/hide/reorder of every section (`shared/remoteDesign.ts`, setting `remoteDesign`). The real phone page applies it (`remotePage(…, design)`); the designer shows that same page in an iPhone, Android or iPad frame (portrait or landscape, remote or sign-in) through the app-only `remote-preview://` address, filled with the current live state, with the QR code and address to try it on a real phone.

## Round 13: send slides to playlists, pager position, framed stage layouts, themed toasts, timer sync, interactive web preview (added)

- **Send to playlist** (right-click a presentation slide): adds a presentation item holding only the chosen slides (`NewItem.slides`, stored as `pick` positions next to the item's other per-service settings), to any playlist, open or not. If those slides are later deleted, the item falls back to the whole presentation.
- **Pager in Songs**: the song editor could shrink inside the scrolling middle column, which put the Previous/Next pager in the middle with content spilling under it. Where slides can be paged, the content now keeps its full height and the pager stays on the bottom edge.
- **Framed stage layouts**: stage boxes can have an outline with a caption set into the bottom edge (`frame`, `frameColor`, `caption`), a new **Live screen** box shows what the audience sees, and two built-in layouts follow the multiview style. The stage editor edits frame, colour and caption, and nudges boxes with the arrow keys (Shift, Alt to resize). Tablet stage pages draw the same frames.
- **Toasts follow the window style**: colours come from the theme tokens, with a shadow for light or dark windows (`data-scheme` on the root) and a coloured strip and tinted icon per kind.
- **Timers**: one `TimerButtons` control (Start/Pause/Resume, Reset) used in the Countdown editor, Timers, timer props and scoreboards, and the overlay strip, all reading the same running state. **Countdown background** pictures now show on the audience screen (they were drawn as video there); the picked file's kind is saved (`bgKind`), and older countdowns try the file as a picture first.
- **Web slides**: the selected web slide is shown live above the slide cards, usable with the mouse (toggle), with reload and its own sound switch (operator previews are otherwise silent).

## Round 14: song editor, IN/OUT text animations, presentation motion, song tags, icons (added)

- **Song editor** (`SongStudio.tsx`, opened by double-clicking a song or the Song editor button): details bar (title, author, CCLI, Chords), tags row, left Style / Motion / Notes tabs with Apply to all slides (Style, Alignment, Animation), centre slide view with colour label, section kind/name, undo/redo, "x of N" and Previous/Next, bottom Background / Applies to / Template bar, right slide list with duplicate, add-after, New, + Section and delete. It edits the same store as the inline editor, so autosave, undo and the live service all stay in step.
- **Text motion** (`src/shared/textMotion.ts`): one model (`TextMotion { in?, out? }`, each `MotionFx` with effect, speed, length, delay, easing, loop) and 29 effects plus None (Fade, Slide, Zoom, Word Fade, Word Rise, Line Reveal, Type On, Character Cascade, Pulse, Shimmer, Blur In, Shake, Bounce, Roll, Skate, Clarify, Ascend, Shift, Merge, Drop, Flip, Swing, Glow, Wipe…). `motionCss` staggers lines/words/letters; OUT plays the movement in reverse while the old words are kept on screen for `outDurationMs`. One `MotionPanel` serves both the song editor and the slide designer; `OutputView` (`MotionWords`) renders it on every app screen, and the browser source page plays it on the whole block.
- **Saved and reopened**: `motion` (and song-slide `notes`) are validated and stored in each slide's JSON by `songRepo` and `presentationRepo`, carried through playlists, `liveSlideOf`, `computeView` and `buildBrowserOutput`. Tests: `tests/round14.test.ts`.
- **Song tags**: `src/shared/songTags.ts` + `SongTags.tsx` (chips, suggestions, remove), tag filter with counts in the song list. **Icons**: music note beside each song title, playlist icon beside each service (template icon for templates).

## Round 15: chord charts and lyric sheets, .pro song import, OpenLyrics chords and languages, several stream destinations and SRT (added)

- **Chord charts and lyric sheets** (`src/shared/chordChart.ts`, `ChordChartDialog.tsx`): *Print* in the song details and the song editor, *Chord charts* in a service. Chords sit above the words in a monospace layout, moved to the stage key and the service's transpose, optionally written as capo shapes (capo 1–9) or Nashville numbers; one or two columns, three text sizes, credits on or off, each service song on a new page. The preview is the same self-contained HTML the main process turns into the PDF (sandboxed iframe, no scripts; the PDF window has JavaScript off). The PDF is always made from the saved song.
- **.pro song files** (`src/shared/pro7.ts`): a bounded, schema-light protocol-buffers reader using the published field numbers (cue groups, cues, arrangements, CCLI). Words come from the RTF in each text box; the selected arrangement sets the order and repeats. If a file is laid out differently, every RTF text is read in file order with a warning. Tested with files built to that layout, **not yet with files saved by the original presentation software itself**.
- **OpenLyrics**: inline chords are written as `<chord name="G"/>` and read back (0.9 `<chord root structure bass>` too); the second language is written as a second `<verse name lang="und">` and read back slide by slide, matched by `<lines>` position so a slide without a translation does not shift the rest. Only two languages are kept on import (a warning names the others).
- **Several stream destinations and SRT** (`src/shared/stream.ts`, `streamController.ts`, Streaming tab → *Also send to*): up to three more destinations besides the main one, each RTMP, RTMPS or `srt://host:port` (an SRT key becomes the `streamid`). The picture is encoded once and sent with ffmpeg's `tee` muxer: the main destination stops the stream when it fails (and the reconnect logic takes over), an extra one that fails is dropped with a warning in the status while the others continue. Extra keys are encrypted like the main key (`SecretMap`, `stream-extra.keys`), go in through IPC and never come back out; logs and messages hide every key, SRT stream id and passphrase. The main address may also be SRT (preset *SRT receiver*). Verified with the real ffmpeg here: one run fed an RTMP listener and an SRT listener at once (both received H.264 + AAC) while a third, unreachable destination was dropped and the stream stayed live.
- Test fix: the two older real-ffmpeg tests had no time limit of their own and always hit vitest's 5-second default; they now have 60 seconds, like the new one. The whole ffmpeg file passes here (6 tests).

## Round 16: USFM Bibles, two translations together, keyboard in the slide designer, several cameras, sound outputs (added)

- **USFM** (`parseUsfm` in `src/shared/bibleImport.ts`): the plain-text format Bible societies publish, one file per book; several `.usfm`/`.sfm` files can be chosen at once. Footnotes, cross references, headings, introductions, alternate numbers and word attributes (`\w grace|lemma…\w*`) are left out; combined verses (`\v 18-19`) go under the first number; books outside the 66 are skipped with a warning.
- **Two translations together**: `BibleOptions.parallel` (+ `parallelLayout` side/stacked). Each verse carries the second translation's words as `BibleVerse.alt` (`attachParallel`), so every existing builder (passages, picked verses, combined verses, chapter slides, service items) passes it through and only `buildScriptureSlides` lays it out: two boxes (`parallelBoxes`), one text size sized to fit both, reference "(KJV · WEB)", verses never split so both sides match. Box order stays [words, reference, second] so code that reads the reference is unchanged. The main process attaches the second translation for service items; if it was uninstalled, the item shows the first.
- **Slide designer keyboard** (`SlideCanvas`): arrows nudge 0.5% (Shift 5%), Alt+arrows resize, Delete removes, Ctrl+D copies; in the designer and the Presentations screen; all through the existing undo.
- **Several cameras** (`CameraSettings.sources`, `withSource`, `activeSource`): up to four named cameras; switching copies the device and mirroring into the active camera, which the projector, offscreen stream page and web pages already follow, so there is no second rendering path. Quick buttons in the camera strip and a macro step *Switch camera* (`cameraSource`, skipped with a warning if that camera was removed). The phone remote still switches layouts only, not cameras.
- **Sound outputs** (`audioOutput` setting, `useAudioOutput`): room media (audience window) and background music can each go to a chosen output with `setSinkId`; an unplugged device falls back to the default output. **Device routing itself could not be heard here** (no sound hardware in this sandbox): the choice, saving and the fallback path were checked; try it on the church computer.

## Round 17: PowerPoint fidelity, cameras (green screen, Live monitor, phone switching, PTZ), scheduled streams, viewer chat, sermon notes (added)

- **PowerPoint import (Morph and designer decks)** (`src/shared/pptx.ts`): pictures used as shape fills (photos in rectangles, rounded boxes, circles), shapes inside `mc:AlternateContent`, coloured and gradient shapes (including theme-styled ones), the layout's and master's own graphics (honouring *Hide background graphics*), theme colour shading (lumMod/lumOff/tint/shade) and transparency, rotation, cropped pictures, `bgRef`/gradient backgrounds, text sizes and colours inherited from the placeholder and master styles, *Shrink text on overflow*, and bottom/middle anchoring. Shapes parked outside the slide (Morph staging) and hidden shapes are left out, with a note. Slides may now hold 60 boxes and text as small as 15%. Tested with decks built in that layout (`tests/pptxMorph.test.ts`), **not yet with the reporter's own file**.
- **Green screen** (`src/shared/chromaKey.ts`): one self-contained WebGL keyer used by the projector, the operator's Live monitor and the stream page (injected as text, like the rich-text parser). Verified in Chromium: the key colour comes out fully transparent and other colours untouched. A keyed *Camera only* layout shows the slides behind the person.
- **Camera in the Live monitor** (`useCameraPlacement`, shared with the audience window), on by default.
- **Phone remote**: buttons for each named camera, and a PTZ pad (hold to move; the pad is built once and any finger lift stops the camera, so a refresh can never leave it moving).
- **PTZ** (`src/shared/ptz.ts`, `src/main/ptz.ts`, `src/renderer/src/lib/ptzUsb.ts`): VISCA over IP (UDP with Sony framing on 52381, plain UDP/TCP for PTZOptics and others) with presets, and USB cameras through the browser's pan/tilt/zoom constraints with positions saved by the app. Macro step *Camera position*. VISCA verified against local UDP/TCP test sockets; **no physical PTZ camera was available**, and USB PTZ could not be tried here.
- **Scheduled streams** (`src/shared/streamSchedule.ts`, scheduler in `src/main/index.ts`): weekly or one-off, start time and length; late starts up to 5 minutes after sleep; a manually started stream is never stopped by a schedule.
- **Viewer chat** (`src/shared/viewerChat.ts`, `src/main/viewerChat.ts`, `ViewerChatBar.tsx`): Twitch read anonymously over TLS IRC; YouTube through the Data API with an encrypted key, polled at YouTube's pace (at least every 8 s). Messages can go *To audience* / *To stage* through the existing quick messages. Tested against a local fake Twitch server and a fake YouTube API; **the real services could not be reached from this sandbox**.
- **Sermon notes** (migration `008_sermon_notes.sql`, `SermonNotes.tsx`, `sermonStore.ts`): one document per service, pages split by `---`, shown on the stage display (new *Sermon notes* box and built-in layout) through the operator's stage feed, page turning from the operator, the strip under the slides and the phone (which also shows the page), PDF export, copied with the service and included in backups.
- Fixes found on the way: the phone page's camera section used inline `style=` attributes, which its security policy blocks (moved to classes); `mergeMessages` no longer refreshes the chat bar for repeats.

## Round 18: control a live web page from the big preview, with no pointer on the audience screen (added)

- **Control the audience screen** (`WebSlidePreview.tsx`): when the selected web slide is the one live, the big preview can switch from the operator's own copy of the page to a live picture of the audience's page (larger, refreshed every 200 ms). Clicks, scrolling and keys there go to the audience page through Chromium's input protocol (`src/main/webControl.ts`), the same path as the control pad under Live, which now shares the component (`WebControlPad`, with a large mode).
- **No pointer on the audience screen**: after every click or scroll the synthetic pointer is moved off the page (`mouseMoved` to -1,-1), so the page gets `mouseleave` and players hide their hover bars and tooltips (verified in Chromium that an embedded page receives `mouseout`/`mouseleave`). Alt+click keeps pointing (`keepHover`), for menus that open on hover. The audience and second-screen windows also inject `cursor: none !important` into every web page frame as it loads (`hideCursorInFrames`; verified in Chromium against a page that sets its own pointer), so a mouse that strays onto the projector shows nothing either.
- Not tried with Canva itself or in the Electron app here; Canva's own behaviour on `mouseleave` is assumed from how its player hides its bar.

## Round 19: Media library icons, PowerPoint fonts and big titles, 13 motion graphics loops (added)

- **Media library menu** (`ModuleBar.tsx`): an icon in its colour for each part (all, images, videos, audio, backgrounds, motion loops).
- **PowerPoint fonts** (`src/shared/pptx.ts`, `src/shared/fonts.ts`, `src/main/fontLibrary.ts`, `AddedFonts.tsx`): each text box keeps its font (run, box, placeholder, master, or the theme's heading/body font for `+mj-lt`/`+mn-lt`). At import, fonts that are neither Windows/Office fonts nor installed (the app's installed-font list) are downloaded once from Google Fonts (Latin subsets, woff2, regular and bold when available), kept in the media folder's `fonts/` with an index, served as `media://font/…` to every window (CSP `font-src` added) and as `/fonts/…` (behind the output key) to the stream/OBS page, which loads them with the FontFace API. Fonts that cannot be found are named in the import notes. Verified here against the real Google Fonts service (Italiana, Outfit regular and bold) and with a fake service in tests.
- **Big titles**: text size may now reach 600% (was 250%), so a 138 pt title on a 540 pt slide keeps its ~332%.
- **Titles parked at the edge**: a text box mostly outside the slide (less than 60% of its width or half its height showing), as Morph decks place the next slide's title, is left out instead of being squeezed into the visible sliver one letter per line. Pictures partly off the slide are kept (cropped).
- **13 new motion loops** with new effects (`src/shared/motionLoops.ts`): Silk Ribbons, Golden Dust, Neon Grid, Light Streaks, Halo Rings, Soft Clouds, Prism Lattice, Light Leaks, Winter Snow, Stained Glass, Cosmic Nebula, Gold Shimmer, Easter Sunrise (33 in all). Drawn in CSS like the others: no files, no outside resources, seamless loops (repeating patterns move by exactly one period).
- **Not verified with the reporter's deck**: its exact layout (and whether Canva-specific effects remain) can only be confirmed by importing it again.

## Round 20: PowerPoint pictures at the slide edge, one-line titles, font weights; toasts in the theme's colour (fixed)

- **Pictures from neighbouring slides**: Morph decks park the next slide's pictures just outside the slide. A picture partly on the slide used to be squeezed (or "covered") into the visible strip, and every box was forced to at least 4% of the slide, so a hairline became a strip. Now a picture is cut exactly where the slide ends and keeps PowerPoint's own crop (new `SlideElement.crop`, drawn by `cropCss` in the app and in the stream/OBS page); slivers under 1.5% at the edge are left out; turned shapes are judged by where they land after turning (`rotatedBounds`), and non-picture shapes mostly outside are left out. Imported boxes keep 0.1% precision.
- **Titles on one line**: PowerPoint's "Wrap text in shape" off (`bodyPr wrap="none"`) becomes `TextFormat.noWrap` (no wrapping in the app or the stream page). Words are no longer broken in the middle when a box is a little narrow (`overflow-wrap: break-word`).
- **Weights**: text is regular unless the deck says bold (titles were made bold before, which widened them). A font named with its weight ("Raleway Light", "Montserrat SemiBold Italic") becomes the family plus `weight`/`italic` (`splitFontStyle`), and that weight is downloaded from Google Fonts along with regular and bold.
- **Toasts**: the background already followed the theme; done/info toasts now also use the theme's accent colour (they were always green). Warnings keep the warning colour.
- Not verified with the reporter's deck itself (not available here); please import it again.

## Round 21: the right "deleted" message, delete/rename/reorder in background music, a draggable mini player

- **Deleted items in a service** (`trashNote` in `src/shared/organize.ts`, used by `PlaylistBody.tsx`): the note now names where the item really is: Deleted songs for a song, Deleted presentations for a presentation, the media library's Deleted list for a media file, and a plain "This item has been deleted" for text slides and anything else. It always said "Deleted songs" before.
- **Audio files** (`AudioWidget.tsx`): each file has a pencil (rename, as before) and a bin; with files picked there is a Delete button, and the Del key works. Deleting moves the files to Media library → Deleted (restorable), stops one that is playing, and takes them out of every audio playlist (`forgetTracks`). The confirmation says how many playlists are affected.
- **Playlists**: each playlist can be opened to list its tracks; click a track to play the playlist from there, move tracks up/down (`moveTrack`), take one out (`removeTracks`). Rename (pencil or double-click) and delete (the files stay) per playlist, and New playlist.
- **Mini player** (`MusicMiniPlayer`, mounted in `Operator.tsx`): a small floating card turned on from the music player's header. Drag by its top strip (pointer capture, kept inside the window, arrow keys to nudge); its position and whether it is shown are remembered in this computer's local storage. Shows the track, playlist and time with a thin progress bar; previous / play-pause / next, mute and volume; + opens Audio files, the expand icon opens the full player, × hides it (music keeps playing). Play with nothing loaded opens the files to pick from.
- Tests: `tests/audioManage.test.ts`. Checked in the browser build with a mock back end (delete, Del key, playlist reorder/remove/rename/delete/new, mini player drag/position/mute/expand/close). Not checked in the packaged Electron app with real audio files.

## Round 22: exact-copy PowerPoint import, quick transitions, PowerPoint label, music dock

- **Exact copy** (`src/main/slideRender.ts`, `importSlidePictures`/`createPictureDeck` in `src/main/pptxImport.ts`, `pictureDeckInput` in `src/shared/importSlides.ts`): the import dialog now asks for the PowerPoint look. *Exact copy* (default) has Microsoft PowerPoint draw each slide (Windows: a PowerShell script drives `PowerPoint.Application`, opening the file read-only and windowless and calling `Slide.Export(…, 'PNG', width, height)`; the file and folder are passed as script parameters, never pasted into the script) at the output width (1280–3840). Without PowerPoint, LibreOffice (found in its usual install places or on the PATH) writes a PDF with hidden slides included, in a private profile, which the screen turns into pictures with the existing PDF route. Each slide is one picture (`fit: contain`, black behind), with the slide's name, speaker notes and auto-advance time from the file; if the picture count differs from the slides read, the pictures are used alone. Without either program, the deck is rebuilt as editable boxes with a note saying so. *Editable* is the previous rebuild.
- **Transitions**: *Quick* (default) drops PowerPoint's own transitions, so slides use the app's transition (Morph decks carried two-second-plus dissolves, which is the delay reported). *As in PowerPoint* keeps them. For decks imported earlier, the slide panel in Presentations has **Use the default transition on every slide**.
- **PowerPoint label**: new presentation category `powerpoint` (set by both import modes). The service order shows a PowerPoint file icon and "PowerPoint · N slides"; the Presentations list shows the icon and can filter by PowerPoint.
- **Music dock** (`MusicMiniPlayer` in `AudioWidget.tsx`): a redesign of the mini player. Folded: grip, +, play/pause, sound (click mutes, wheel sets volume), unfold. Unfolded: title, position "n / total · time", previous, next, repeat (off/all/one), shuffle, start again, clear queue, fold; seek bar and volume with accent-filled sliders (`.music-range`); the queue with an equalizer on the current track, click to play, drag to reorder, × to remove. + opens a quick picker (play a playlist, tick files and Add to queue, Import…). Sits under dialogs.
- **Queue editing** (`src/shared/audioBin.ts`, `audioController.ts`): new requests `enqueue`, `removeAt`, `moveTo`, `clear` (also accepted from phones); the playing track keeps playing unless it is the one removed.
- Tests: `tests/pptxExact.test.ts` (including a real LibreOffice render of `tests/fixtures/two-slides.pptx`, skipped where LibreOffice is not installed), `tests/audioManage.test.ts`. Checked in the browser build with a mock back end. **Not verified here:** the PowerPoint (Windows) path, which needs Windows with PowerPoint; and the reporter's own deck.

## Round 23: camera items, resizable sidebars, slide pictures out of the library, icon colours, countdown backgrounds, media library, movable pager, performance engine, saved layout, sticky notes

- **Camera in Add content** (`AddCameraDialog.tsx`, `cameraSlide` in `contentSlides.ts`): device list (refreshes on plug-in), live preview, name, mirror, use the camera's sound, start muted. A camera object can now carry its own device (`SlideElement.input: CameraInput`; the Settings camera when absent). In a service it is its own item (`PlaylistItem.source: 'camera'`, camera icon); in a presentation a full-screen camera slide. The camera's own microphone (same device group) plays only on the main audience window through the media sound output (`OutputSoundContext`, `LiveInput.tsx`), and only while the new `cameraAudioMuted` setting is off: **Camera sound** in the control bar appears while such a camera is live.
- **Sidebars** (`SidebarFold.tsx`, `Operator.tsx`, `RightRail.tsx`): the fold button sits in the list heading row (Service order, Services, Presentations; at the search row in Songs and Themes). Both side columns have a drag handle (pointer, arrow keys, double-click to reset); widths are per workspace for the left column. The grid's `grid-template-columns` glides (`.app-shell`), the list slides in.
- **Slide pictures stay with presentations** (migration `009_slide_pictures.sql`, `importFile(…, forSlides)`, `mediaRepo.setOwner/allLiveAssets`): pictures from PowerPoint (both import modes) and PDF pages get `owner = 'slides'` and are not listed in the media library. Importing the same picture yourself puts it back in the library. Backups include the slide pictures presentations use; *Check for missing files* and *Remove unused files* cover them too. Pictures imported in earlier versions stay in the library.
- **Icon colours** (Settings > Appearance > Icon colours): as the theme / by what they do (any theme) / all in the accent, plus your own colour per kind of icon with Vivid, Pastel, Warm and Cool starting points (`ui.icons`, applied as `--ic-*` variables).
- **Countdown**: background kinds Colour, Gradient (2–3 colours, straight with angle or radial, 10 presets, slow drift), Picture/video, Motion loop and Camera (`bgGradient`, `bgCamera`, `countdownBackground`); 8 more animations: Bounce, Zoom, Slide up, Focus, Swing (per second), Neon, Float, Colour shift (loops).
- **Media library** (`MediaViews.tsx`, `src/main/localFiles.ts`, `src/shared/localFiles.ts`): Library / This computer tabs; sort Newest, Oldest, Type, Name; Grid and List views; a full-area drop overlay for drag-and-drop import. *This computer* lists folders you add (folder dialog) with breadcrumbs, filter and search; pictures and videos preview through `media://local/?p=…`, which the main process serves only inside an added folder and only for media files. Import by double-click or by ticking several.
- **Movable Previous/Next pager**: drag its grip; the position is saved per place (service, presentation, songs); arrow keys nudge, double-click resets.
- **Performance engine** (`src/shared/performance.ts`, `src/main/perfMonitor.ts`, `SettingsPages.tsx`, `PerfMeter.tsx`): Settings > Performance shows live processor (system and app), memory and app memory with 2-minute sparklines, the hardware (CPU, cores, RAM, GPU and whether it is accelerated), profiles (Auto, Best quality, Balanced, Light), switches (play previews, reduce window animations, adapt by itself, top-bar meter, use the graphics card with restart), and recommendations with one-click actions (hardware video encoder for NVIDIA/Intel/AMD, Light when busy or low on memory, 1080p instead of 4K on weaker machines, GPU back on). Auto sets previews once for the computer on first run and lightens them if the system stays at 85%+ for ~30 s (once, with a message). The audience screen is never changed.
- **Saved layout** (`src/shared/uiPrefs.ts` as the `ui` setting, `uiPrefs.ts` with a debounced `updateUi` that flushes on close): sidebar widths and fold state (moved from window storage, migrated once), right column width, pager places, icon colours, hidden screen parts, strip order, sticky notes, media library view/sort/folders. Everything is validated (`normalizeUiPrefs`) and is part of the settings file and backups. Other small conveniences (music dock position, last import choices, presentation sort) stay in the app's own storage, which also survives restarts.
- **Screen layout** (Settings > Screen layout): show or hide the Add content bar, the pager, Up next, item details, the web page controls, each strip under the slides, the Music and Notes buttons; order the strips; reset widths/pager or the whole layout (notes, icon colours and folders are kept).
- **Sticky notes** (`StickyNotes.tsx`): Notes button in the top bar (with a count); paper-coloured notes (six colours) that drop in with a little wobble, sit slightly tilted and straighten while you work; drag by the strip, resize from the corner, pin, fold to a tab, delete (asks if it has text), add another; autosave with a "Saved" tick and "Edited … ago"; up to 12 notes.
- Tests: `tests/uiPrefs.test.ts`, `tests/localFiles.test.ts`, `tests/pptxExact.test.ts` (slide pictures not in the library), `tests/pptx.test.ts`. Checked in the browser build with a mock back end and Chromium's fake camera: notes, pager drag, Add camera (preview, name, sound), Performance, Screen layout, icon colours, countdown gradient, media list view and This computer. **Not verified here:** real camera sound, the GPU switch and hardware readings on Windows, and the local-folder previews through the real `media://local` protocol (served by the main process, unit-tested for its folder checks).

## Round 24: fold button placement, menus beside their buttons, a calmer header

- **Fold button** next to the Service order / Services switch (Playlists) and the search box (Presentations, Songs); list headings no longer carry it. Folding is smoother: the list keeps its width and slides and fades away while the column glides shut (`.sidebar-out`), the folded strip fades in after, and opening slides the list back in. Easing `cubic-bezier(.32,.72,0,1)`, 0.3 s.
- **⋯ menus fixed** (`FloatingMenu.tsx`): menus are drawn in their own layer (a portal), so no panel clips or covers them, and open right beside the ⋯ button (flipping left or up near the edges). Two causes were fixed: the list's slide-in animation kept a transform that made it the frame for "fixed" menus (now `backwards` fill only), and the interface scale (CSS zoom) double-scaled positions (on-screen positions are now divided by the zoom). Measured in the browser build at 100% and 125%: the menu's left edge is 6–8 px right of the button and level with it, and nothing covers it. The same component is used for the slide cards' right-click menu. Menus are roomier: a heading with the item's name, icons in soft badges, a line before Delete, arrow-key navigation.
- **Header** (`WorkHeader.tsx`) for services and presentations: a card with the name as a large editable title, the date and event (or kind and slide count) as compact fields underneath, Run sheet / Chord charts / Sermon notes (or Undo / Redo / Add to service) as small buttons that turn icon-only when the card is narrow (measured, not by window size), and ⋯ for Duplicate, Save as template / New from template, Run sheet, Keyboard shortcuts and Delete. A chevron folds it to one slim line (saved as `ui.compactHeader`).
- **Add content**: one **Add** button opens every kind of content, grouped (Words, Media, Bring in) with a line explaining each; Song, Text slide, Bible and Image stay one click away.

## Round 25: service timing, song arrangements, hotkeys, announcement loop, music ducking, video conversion

- **Service clock and timing** (`src/shared/serviceTiming.ts`, `ServiceTiming.tsx`, migration `010_item_timing_hotkeys.sql`): per-item planned time (`playlist_items.planned_sec`, `PlaylistItem.plannedSec`), shown in the service order and as a total in the header. A right-column panel (hideable in Screen layout) shows the time, the service's running time, ahead/behind (time since start against the planned time of the items before the current one, plus the current item's overrun), the current item's time against its plan with an amber/red bar, and the expected end. The clock starts with the first Go Live of a service item (not in Rehearsal) or with Start, adds up each item's time across visits, and is kept per service in the window's storage (a clock from another day starts afresh).
- **Song arrangements** (`src/shared/arrangements.ts`, `ArrangementBar.tsx`): named orders of section labels saved with the song (in its settings JSON, so no schema change). Labels are used rather than section ids because a song save recreates its sections. A repeated section gets `~2`, `~3` ids; editing such a slide edits the song's own slide (`baseSlideId`). A song item can use one (`ItemPatch.arrangement`, kept with the item's per-service settings; choosing another clears the item's own slide order).
- **Hotkeys**: service items (`playlist_items.hotkey`, one key per service) and presentation slides (`PresSlide.hotkey`). A key press that is not an app shortcut (and not while typing) puts the matching slide in the open list live, otherwise the matching item's first slide. The key recorder refuses the app's own shortcuts and reserved keys; keys are normalised (`shift+g` → `Shift+G`).
- **Announcement loop**: a new prop kind `slideshow` (presentation + seconds per slide) drawn by `OverlayLayer`: the presentation's slides fade one into the next on the prop's own layer, full screen or in its box, independent of the slides; the turn comes from the clock so every screen shows the same slide. Not drawn on the OBS/stream web page yet (that page draws props separately).
- **Music ducking** (`src/shared/ducking.ts`, `AudioPlayer.tsx`): background music glides to a set share of its volume (default 25 %, 0.8 s fade) while a video or sound file plays with sound on the audience screen, or a camera's sound is on; control in the music player. New setting `ducking`.
- **Video and sound conversion** (`src/main/mediaConvert.ts`, `CONVERTIBLE`/`convertArgs` in `src/shared/media.ts`): MOV, MKV, AVI, WMV, FLV, MPG, M2TS, TS, 3GP, VOB, OGV become MP4 (H.264 yuv420p, AAC, fast start, at most 4K wide); AAC, WMA, AIFF, OPUS, M4B, AMR become M4A, on import (dialog, drag-and-drop, This computer), with progress in the library. A library file that cannot play has **Convert to MP4**, which replaces its file in place so everything using it keeps working. Uses the same ffmpeg as streaming; without it, the import says so.
- Tests: `tests/round25.test.ts` (including a real MOV → MP4 conversion with ffmpeg, skipped where ffmpeg is missing). Checked in the browser build with a mock back end: planned time, hotkey recording (with the taken-key warning) and pressing it, arrangement choice and editing, the clock panel with a service in progress (9 min behind = 5 min late + 4 min over), the ducking control and the announcement loop editor and preview. **Not verified here:** ducking against real playback in the desktop app.

## Round 26: scheduled actions, video markers, Bible downloads

- **Scheduled actions** (`src/shared/schedule.ts`, `Scheduler.tsx`, setting `schedule`): Timers & messages > Schedule. Each action has a time, days of the week or one date, and what to do: start the countdown, go live with a service item (it opens the service if needed), show/hide a prop (for example the announcement loop), play an audio playlist, fade the music, black screen, or run a macro (stream, recording, cameras, looks…). The operator window checks every 15 s and runs what is due at its minute, up to two minutes late, once per day (`shepherd.scheduleRuns` in the window's storage, so a restart does not repeat it), with a message. Try now runs one at once. The service clock shows the next one. Checked in the browser build: an action set for the current minute ran on load, and did not run again after a reload.
- **Video markers** (`src/shared/markers.ts`, migration `011_media_markers.sql`, `media:setMarkers`): named points on a video or sound file (at most 50, kept in time order). The playback bar shows them as diamonds on the seek bar and as buttons (click to jump), with previous/next marker, and **Marker here** at the current position; the file's details list them (rename, retime, remove, play from, add at a typed time).
- **Bible downloads** (`src/shared/bibleCatalog.ts`, `src/main/bibleCatalog.ts`, `BibleCatalog.tsx`): 23 public-domain translations in 16 languages from the Beblia Holy Bible XML collection, each one whose file states it is public domain. The URLs are pinned to commit `61622da…`, so the text cannot change; only catalogue entries can be fetched, from one host, with a 40 MB limit; the text goes through the normal importer and must hold at least 5,000 verses. Installing twice reuses the installed one. Reached from the translation picker in Bible (Download a Bible…) and from translation management. Every catalogue file was downloaded here at the pinned commit and installed through the real importer (KJV 31,102 verses … Textus Receptus 7,957, New Testament only).
- Also fixed while testing: the service clock's "next scheduled" line selected a new empty list on every render when no schedule was saved, which looped React; it now uses a fixed empty list.
- Tests: `tests/round26.test.ts`.

## Round 27: LED walls, shaped screens, edge blending, fill and key

- **Custom output size** (Settings > Displays & Output > Shape and size): any size from 640 × 360 to 7680 × 4320, for an LED wall's own pixel size or a wide fill-and-key canvas.
- **Output mapping** (`src/shared/outputMap.ts`, `components/MappedOutput.tsx`, `OutputMappingCards.tsx`, setting `outputMapping`): for the audience screen and Screen 2 separately, the picture's area in the signal (presets or exact percentages; the picture keeps its shape inside it), its shape (rounded corners, oval, or a black-and-white mask picture from the Media Library), soft edges, and mirroring left–right / upside down for rear or ceiling projection. A screen with nothing set is drawn exactly as before.
- **Edge blending**: one wide picture across two projectors. The audience screen shows the left part and Screen 2 the right part, overlapped by 5–40 % of one projector, each fading out over the overlap with a gamma-corrected ramp (alpha = (1 − t)^(1/γ), so the light of the two adds to an even level). Turning it on sets the output width to the whole picture (e.g. 1920 → 3552 at 15 %); turning it off puts it back. While blending, Screen 2 shows the right part whatever look is chosen.
- **Fill and key** (`src/shared/output2.ts`, `Audience.tsx` `KeyGraphics`): three new Screen 2 looks for a vision mixer: Fill (words, and if chosen lower thirds, messages and props, on black), Key (the same shapes turned white on black, keeping how see-through each part is: a 70 % band gives a 70 % grey key), and Fill and key side by side (one double-width output). Layout lower third or middle, band on/off and strength, text size.
- Checked in the browser build against the mock: each look and mapping drawn and measured (an LED area of 60 × 40 % on a 960 × 540 window placed a 384 × 216 picture centred in it; the two blended halves continue across the overlap), and the Settings cards saved what was changed. Not checked here: real LED processors, projectors and mixers.
- Tests: `tests/round27.test.ts`.

## Round 28: back to the service, countdown items, bulk media delete, inline song edit/delete, automatic updates

- **Back to the service** (`store.ts` `returnTo`/`detour`, `navigation.ts` `returnToFlow`, `ControlBar.tsx`, shortcut **R**): every slide sent live from a service or presentation is remembered; when something else goes live (a Bible verse during the sermon, a library song, a quick slide) a **Back to …** button appears in the control bar. It (or R) reopens that service or presentation at the remembered slide and puts it back on screen (a video slide is only selected, not restarted). Rehearsal does not change it.
- **Countdown as a service item** (`src/shared/countdownItem.ts`, `CountdownItem.tsx`): Add > Countdown in a service, or **Add to a service** in the Countdown editor (any service, the open one first). Stored as a text-slide item with a `countdown` cue (length or time of day, optional caption; no migration needed), kept when the item is edited as a slide. Going live saves the timing into the countdown screen, resets, starts and shows it, without changing the slide underneath; the next slide sent from anywhere hides it again. Timing can be changed in the item details.
- **Media library: pick several and delete** (`src/shared/multiSelect.ts`, `MediaViews.tsx`, `mediaStore.ts`): click, Ctrl/⌘+click, Shift+click (follows the shown sort and filter), tick boxes, Select all / Select none (Ctrl+A), Esc clears, Delete key. A bar shows the count with Delete (to Deleted) or, in Deleted, Restore and Delete for good. Delete for good still goes through the existing purge, which only removes files nothing uses; the rest are reported and kept.
- **Songs: inline edit and delete**: each song row has a pencil (opens the song editor) and a bin (to Deleted songs, with a confirmation); Deleted songs have Restore. Picked songs (Ctrl/Shift+click) can be deleted together. Each slide card of the open song has a pencil (that slide in the song editor) and a bin (deletes the slide; Undo brings it back).
- **Automatic updates from GitHub Releases** (`electron-updater` 6.6.2, `src/main/updater.ts`, `src/shared/updates.ts`, `UpdatesCard.tsx`, setting `updates`): checks 45 s after start and every 6 hours, downloads in the background and installs on quit (`autoInstallOnAppQuit`); **Restart and update** installs at once (asks first when something is on air). Settings > General > Updates shows the state, release notes, Check now / Download, automatic on/off, test versions (pre-releases), and the repository (owner/name or a github.com address; empty = the one written into the installer). Only the installed app updates.
  - **Publishing a release**: `.github/workflows/release.yml` builds the Windows installer on a tag `vX.Y.Z` (it must match `version` in package.json), runs the type check and tests, and publishes the installer, its blockmap and `latest.yml` as a GitHub Release with the built-in `GITHUB_TOKEN`; the repository is taken from the checkout, so the installer's `app-update.yml` points at it. Locally: `GH_TOKEN=… npm run release`. Without code signing, Windows SmartScreen warns on first install; updates still verify the download's SHA-512.
- Checked in the browser build against the mock: a Bible verse sent during a service showed "Back to Rock of Ages", and R put the service slide back and returned to Playlists; Add > Countdown and the editor's Add to a service sent a countdown item; going live with it saved the 10-minute timing and sent reset, start and show, and the next slide hid it; media Ctrl+click, Shift+click and Select all picked 2, 3 and 4 files and Delete moved them to Deleted; song row and slide card icons edited and deleted; the Updates card showed a ready update and saved a repository typed as a github.com address. Not checked here: a real update (it needs an installed, published build) and the release workflow on GitHub.
- Tests: `tests/round28.test.ts`.

## Round 29: CueDeck name, logos and slide background

- **The app is now CueDeck**: every name the operator, phones and OBS see (top bar, window and page titles, Help, messages, backups, recordings `CueDeck-….mkv` in "CueDeck Recordings", the installer `productName`). Kept on purpose: `appId` (so CueDeck installs over earlier installs and auto-updates reach them), the backup format id and `.shepbackup` extension (old backups still open), and the saved-preference keys. `src/main/appIdentity.ts` (imported first) names the app and keeps using the earlier data folder ("Worship Presenter", or "worship-presenter" from development) when it holds a library, so nobody loses songs, services or media (`src/shared/appName.ts`, tested).
- **Logos** (`src/renderer/src/assets/brand/` holds the three files as given; `components/Brand.tsx`): `BrandIcon` and `BrandLockup` drawn from them as inline SVG. The lockup's words take `--brand-cue` / `--brand-deck`, set by `styleVars` from the appearance (`BRAND_WORD_COLORS`: white / #a9bbd0 on dark looks, #0f141c / #1e88d9 on Daylight, as in the dark- and light-background lockups), so the logo changes with the theme at once. Shown in the top bar (icon only when the bar is tight, the church name under it when there is room), on the first tour step and in Help. App icon: `build/icon.png` (1024 px, rendered from the SVG) and `build/icon.ico` (16–256 px) for the installer; the SVG is the window favicon, and the phone remote / OBS / stage pages carry it as favicon and on the remote's PIN screen.
- **CueDeck slide background**: the first style in **Generate** (slide designer and Countdown editor), drawn at any size to match cuedeck-slide-background-1920x1080 (navy edges, blue halo, warm centre, rings at radius 300/470/660 px of 1920); pixel-checked against the original within a few levels. Saved as "CueDeck slide background". Also the first **motion loop** (`cuedeck`): the same design with the three rings breathing out of step and a slow ripple.
- Checked in the browser build: the top-bar logo words are white / #a9bbd0 on the dark look and #0f141c / #1e88d9 on Daylight; the window title is CueDeck with the icon as favicon; Generate lists CueDeck first and previews it; the audience screen plays the CueDeck loop. Not checked here: the Windows installer icon in a real build.
- Tests: `tests/round29.test.ts` (and the record/backup/permission tests now expect the new name).

## Round 30: zoom steps, brand kit, favicon, splash screen

- **Live zoom − / +** (`liveReducer.ts` `zoomStepFrom`, `MAX_ZOOM` 2, `ZOOM_SCALE_STEP` 0.05; `ControlBar.tsx`): 100%, 105%, 110% … 200%, with the amount shown between the buttons; a zoom between steps (dragging) goes to the next step. The phone remote's buttons use the same steps and show the zoom in percent. Older zoom commands above 200% are held at 200%.
- **Brand kit** (the kit's files are in `brand/`: svg masters, PNG icons/logos/marks, favicons, splash, brand sheet, README): installer icons from the kit (`build/icon.png` 1024, `build/icon.ico` 16–256, `build/icon.svg`); logo masters in `src/renderer/src/assets/brand/`. Brand colours as the default look: **CueDeck Night** window style (App Night #0f141c, Mist #a9bbd0 text, Cue Orange warnings) and **CueDeck Blue** accent (Cue Blue #1e88d9, Sky #3aa0ee → Deep Blue #1768b4 gradient, icons coloured by function). The operator window opens on App Night. Settings keeps every other style and accent.
- **Favicon**: `src/renderer/public/` holds the kit's favicon.ico, favicon.svg, favicon-32, apple-touch and Android icons and site.webmanifest, linked from `index.html` as in the kit's head snippet (relative paths, so they work from the installed files); theme-color #0f141c. The phone remote / OBS / stage pages use the kit's favicon.svg.
- **Splash screen** (`src/main/splash.ts`, `src/main/splash.html` = the kit's splash animation without its script): a frameless window covering the main display's work area (maximized), App Night background, CSS-only animation (scripts are off in it; reduced-motion respected). It opens right after the settings are read; the operator window appears when it is ready and at least 3.2 s after the splash showed, then the splash (kept in front) fades out over it; it never stays longer than 15 s. Setting `splashScreen` (Settings > General > Starting CueDeck).
  - Checked in Electron 33 under a virtual display with the real `Splash` class and a stand-in main window ready at 2 s: the splash filled the 1600 × 900 screen and played (tile and rings, the C drawing in, "Cue" and "Deck" sliding in, dot and glow); the main window appeared at 3.7 s and the splash was gone 0.15 s later.
- Checked in the browser build: the favicon links resolve; the default look is App Night with Cue Blue; zoom + went 100 → 105 → 110 → 115 → 120% and − back to 115%, sending exactly those scales; Appearance lists CueDeck Night and CueDeck Blue first; the splash toggle is on by default.
- Tests: zoom expectations updated (`liveReducer`, `network`, `rehearsal`), appearance tests for the brand look, and `tests/round30.test.ts`.

### Round 30 follow-up: window icon and full-screen splash

- **CueDeck icon on every window, the title bar and the taskbar** (`src/main/appIcon.ts`): each window (operator, audience, stage, second screen, splash) gets the kit icon (`icon.ico` on Windows, `icon.png` elsewhere): from `build/` when running from source, from the installed app's resources folder otherwise (`electron-builder.yml` > `extraResources`). `app.setAppUserModelId` uses the installer's appId, so Windows gives CueDeck its own taskbar button and icon, also with `npm run dev` (where the Electron icon used to show). Checked in Electron: the icon loads (1024 × 1024) from `build/`.
- **Splash without bands**: the animation now covers the whole window on any screen shape (`preserveAspectRatio="xMidYMid slice"`), keeping the logo centred; only the far edges of the outer ring are trimmed on screens that are not 16:9. Checked in Electron on a 1440 × 1000 screen: no bands top or bottom.

## Round 32: streaming that keeps going, and an easier Streaming tab

Why streams stopped, and what changed:
- **A still slide never came back after a dropped connection** (`FramePacer.pause`, `StreamController.onExit`, `CaptureHandle.refresh`). On a reconnect the frame pacer was stopped, which threw away the last picture; the hidden output page only paints when something changes, so on a still slide ffmpeg got no frames, never connected again, and the stream sat in "Reconnecting…" for good. Now the last picture is kept and the page is asked to repaint on every (re)connect. Reproduced and checked with real ffmpeg and a real RTMP receiver (`tests/ffmpeg.integration.test.ts` "a still slide streams again…": it times out with the old code and passes with the new).
- **A hung connection looked Live forever**: a stall watchdog (`STALL_MS` 25 s without ffmpeg progress) kills ffmpeg so the normal reconnect takes over ("stopped moving … CueDeck reconnected").
- **Gave up after about a minute**: reconnects now back off 2, 4, 8 s, then every 15 s, for about ten minutes (`MAX_RECONNECTS` 40); a stream that comes back starts counting again.
- **Sleep**: `powerSaveBlocker` ('prevent-app-suspension') while a stream is active, even with no audience screen open.
- **Audio**: silence is generated at real-time pace (`-re` before `anullsrc`), and a sound card gets a 64 MB capture buffer (`-rtbufsize`) against "real-time buffer too full" drops.
- **The hidden output page crashing** is reloaded (`render-process-gone`), instead of freezing the stream on its last picture.
- **Clear reasons**: an ffmpeg older than 4.4 is named as such; the last lines ffmpeg wrote (stream keys removed) are kept in the status (`detail`) and shown under "What the encoder said" with Copy; a stream that dropped and came back says so (`recovered`).

Easier to use (`StreamViews.tsx`):
- A status card at the top: state, running time, fps and bitrate, a plain health line (`streamHealth`: healthy, computer too slow, upload too slow), what is happening while reconnecting, and one big Start / Try again or Stop button.
- "Ready to stream?" checklist (where, key, sound, encoder) before starting.
- Numbered sections: 1 Where to stream, 2 Sound, 3 Quality with three choices (Light 480p 1.5 Mbps, Standard 720p 3 Mbps, High 1080p 5 Mbps; `QUALITY_PRESETS`); the detailed numbers, encoder and ffmpeg location are under Advanced. Extra destinations, schedule, viewer chat, recording and the system check follow. A pasted key is trimmed of spaces.
- Tests: `tests/round31.test.ts`, updated `stream`, `streamController` and integration tests. Not checked here: YouTube or Facebook themselves, and Windows sound devices.

## Round 33: streaming that YouTube keeps, working chat, slides over the camera, Application and Backup pages

**Streaming (why YouTube ended streams while CueDeck stayed Live).** Measured with CueDeck's own ffmpeg command into a file and over real RTMP:
- *Cause*: no constant bitrate. A still slide encoded to about 13 kbit/s against a 1,500 kbit/s setting (4 kbit/s against 800 over RTMP). YouTube reports "not receiving enough video" and can end the broadcast while the encoder keeps sending. OBS sends constant bitrate, which is why OBS stayed up.
- *Fix* (`constantBitrateArgs`): `-b:v = -minrate = -maxrate`, `-bufsize 2×`, and for x264 `nal-hrd=cbr` (filler data), AMF `-filler_data`. Measured after: exactly the set rate every second (3,001 kbit/s at 3,000), 30 fps, keyframes exactly every 2 s (`-sc_threshold 0`), no B-frames.
- *Delay* (`lowDelayArgs`): x264 `-tune zerolatency`, NVENC `-zerolatency 1 -bf 0`, AMF `-usage lowlatency`. CueDeck adds under a second; YouTube's own latency (Normal ≈ 15–20 s) is set in YouTube Studio: the YouTube hint and Help say to choose Ultra-low and to turn Auto-stop off.
- Audio 48 kHz (YouTube's recommendation); `-flvflags no_duration_filesize`.
- *Lighter*: an unchanged picture is re-sent every 100 ms instead of 30 times a second (ffmpeg repeats it to the full frame rate): 263 instead of 902 frames for 30 s of a still slide, identical output.
- When the viewer chat (following the channel) sees that YouTube ended the broadcast while CueDeck is live, the Streaming tab says so and what to change.
- Tests: `tests/ffmpeg.integration.test.ts` "a still slide keeps the full bitrate over RTMP" (fails with the old settings, passes now), `tests/round33.test.ts`.

**Viewer chat** (`src/main/viewerChat.ts`, `src/shared/viewerChat.ts`): YouTube Studio links, `m.` links and addresses without https are understood; a channel (`@name`, its address or `UC…` id) is followed: its `/live` page gives the live video (no API allowance), with a fallback API search at most every 5 minutes; a new broadcast is picked up after one ends. Waiting checks every 20 s (was 60). Requests go through Electron's `net.fetch` (Chromium's network stack: system proxy and certificates; Node's fetch fails behind some antivirus HTTPS scanning). Clear messages for a key without the YouTube Data API, a chat turned off, a chat that ended. The chat bar shows the waiting message. Tests: `tests/round33chat.test.ts`.

**Slides in a corner over the camera** (`CameraLayout` `'slides'`): camera full, slide small (same shape as the output) in top left/right or bottom left/right, size adjustable, rounded with a shadow; on the stream page, the projector, the previews, the layout drawing, macros and the phone remote. Checked on the real stream page with a browser test camera.

**Application** (Settings > Application; `src/shared/appInfo.ts`, `src/main/appInfo.ts`): version, build date and commit (stamped at build), Electron/Chromium, What's new, Updates (moved here), storage used (media, library, logs, other) with Open folder, Open log / log folder / system report, Developer, Support this project (the GitHub repository set for updates: Report a problem, Project page), Terms and copyright, Privacy policy (what is stored and every connection CueDeck can make). The version also shows under the logo.

**Backup & import** (Settings > Backup & import): Back up everything (one file), Backup and restore, Import songs, Import slides, data folder. Backups now include **Settings and layouts** (everything except stream keys, display assignments and the output key; the second screen's display resets to automatic; logo, countdown, prop and mask pictures are re-linked) and **Installed Bibles**; restored settings go through the settings store. Tests: `tests/round33backup.test.ts`.

**Go Live / End Live**: a stream button in the top bar: Go Live → a pulsing red End Live with the running time (asks before ending) → Reconnecting… in amber; a problem opens the Streaming tab.

**Navigation**: the selected tab is in the accent colour (words and icon) with an underline that slides in; tabs light up softly under the pointer and press down slightly; Settings sections likewise; reduced-motion respected. Right-click a workspace button to hide it (Settings > Screen layout > Navigation brings it back; hidden ones are in More, with Choose buttons…).

**Quit confirmation**: closing CueDeck asks first and says what would stop (the stream, a recording, the audience screen); installing an update or a requested restart does not ask; Settings > General > Starting and closing can turn it off.

**UI/UX review: done in this round** — one wording for an empty output (**Off air**: top bar, Live monitor, control bar), the Live monitor heading shortened to LIVE, the rehearsal banner shortened, the duplicate "Import, export and backup" button now opens Backup & import, a stream status that is visible from every workspace, consistent selected states. **Recommended next** — fold the two "Go Live" meanings into the wording people use (e.g. "Show" for slides) only after asking the team; merge the many small cards in Displays & Output into tabs (Screens / Second screen / Mapping); a first-run checklist (screens, stream, chat) instead of the tour; trim long help texts in Streaming and Camera to one line each with "More" links to Help.

Not checked here: YouTube itself (no access from this machine), hardware encoders (NVENC/QSV/AMF), the quit dialog in a running Windows app.

## Round 34: streaming over a weak internet, people on the phone remote, quick stage layouts

**Streaming (the log showed: "Failed to resolve hostname a.rtmp.youtube.com", 13 fps at 499 of 3,000 kbps, "dropped 8 times").** Two separate problems, both on the network side: the computer intermittently could not look up YouTube's address (DNS), and the upload carried a sixth of the set bitrate (the "cannot encode fast enough" message blamed the computer; it now names the upload).
- YouTube defaults to the secure address `rtmps://a.rtmps.youtube.com:443/live2` (port 443 passes filters that block 1935). Streaming > Connection chooses Secure or Classic. Saved settings keep their address.
- Before each start and reconnect CueDeck looks the address up itself (`StreamController` `lookup`); on failure it says "could not look up the streaming address (DNS)" and retries on the normal backoff instead of letting ffmpeg fail. ffmpeg's own Windows message is recognised too.
- `adaptBitrate`: three progress reports in a row below 0.85× speed and under 75% of the set bitrate lower the bitrate to 80% of what gets through (in 100 kbps steps, never under 500), restarting the encoder in place without counting a drop. Off with "Lower the quality by itself".
- **Test connection** (`stream:testConnection`, `src/main/streamCheck.ts`): DNS look-up plus a TCP connect to the address (both YouTube addresses), with times.
- `-sc_threshold` is now passed only to x264 (the log's "Codec AVOption sc_threshold … has not been used" came from a hardware encoder).
- Tests: `tests/round34stream.test.ts` (upload message, adapt steps and restart, DNS wait-and-retry, a real TCP server, a closed port and an unresolvable name).

**Bottom bar**: Go Live while off air; a red **End Live** (clears, asks first) while something is on screen, plus **Show** when a different slide is selected. **Version** right-aligned under "Deck". **Displays & Output** in tabs (Screens / Second screen / Shape & mapping / Edge blending). **Setup checklist** (screens, stream, sound, chat, backup; reads the real state; after the tour until dismissed; Help and Settings > General). Streaming and Camera hints shortened to one line.

**Edit link** for web slides: card menu and the web preview; works in a presentation (one undo step) and in a service (saves the presentation behind the item); automatic "Web: site" names follow; a live slide is re-sent. `relinkWebSlide` + `tests/webLink.test.ts`.

**Quick stage layouts**: Stage buttons under the Live monitor (default Lyrics / Chords / Sermon, choose up to six; setting `stageQuick`; hideable in Screen layout). Phones get the same buttons (`stageLayout` remote command).

**People on the phone remote** (`src/shared/remoteUsers.ts`): up to 8 people, each with a name, role (Technical Head, Off-Stage Media Technician, Stage Manager, Band / Technical Area, Custom), permissions (slides, screen, overlays, macros, audio, camera, stream, announce, stage, chat), a 6-digit access code and a QR code that signs in by itself (`/#code=…`; the code is removed from the address bar). The server checks every command, announcement and chat against the person's permissions (`commandPermission`); turning someone off, a new code or removal signs their phone out; codes are unique and never equal the PIN. The main PIN keeps full access. Chat messages carry the person's name. Verified on the real web server with an iPhone 13 browser profile (`tests/remoteUsers.test.ts` plus a Playwright run).

**NDI: not done in this round.** A real NDI sender needs the NDI SDK/runtime (libndi): its download site is blocked from this build machine, and the FFI route (koffi 3.4) ships no prebuilt binaries, so nothing could be run or tested here. Rather than ship an untested sender, the existing outputs cover the need today: the **Lyrics only** (transparent), **Full output** and **Stage** pages under Phone and OBS can be added to OBS and published as NDI with the DistroAV (obs-ndi) plugin. A native sender can be added once the SDK can be downloaded for testing.

Not checked here: YouTube itself (no access from this machine), the bitrate lowering against a real slow upload, hardware encoders, iOS Safari on a real device (checked with Chromium's iPhone profile).

## Round 35: OBS-style streaming, floating tools, update link, fixes

**Streaming (the log: "Error number -10053", "Error writing trailer", the DNS message, "dropped 4 times").** -10053 is Windows' WSAECONNABORTED: the connection was cut on the computer's side (Wi-Fi, VPN, firewall or antivirus). Until now one ffmpeg did everything, so every drop restarted the encoder, the audio clock and the connection together. Now it works like OBS:
- **One encoder** (`buildEncoderArgs`) runs for the whole stream: capture and sound in, constant-bitrate H.264 + AAC out as MPEG-TS on stdout, with SPS/PPS on every keyframe (`-flags +global_header -bsf:v dump_extra`). It never waits for the network.
- **One sender per destination** (`buildSenderArgs`): `-c copy` to FLV (RTMP/RTMPS) or MPEG-TS (SRT). Only the sender restarts after a drop: 1, 2, 3, then every 4 s, for about ten minutes.
- **`TsRelay`** (`src/shared/tsRelay.ts`) hands the encoder's packets to each sender. A sender that (re)joins first gets the latest PAT/PMT and then starts exactly at the next video keyframe (read from the random-access flag), so the service gets a decodable picture at once.
- **No growing delay**: a sender more than 4 s behind (the upload cannot keep up) is restarted at the live point; the bitrate lowering from round 34 now uses what really went out (the sender's size between reports).
- Watchdogs: a sender with no data moving for 15 s reconnects; an encoder with no progress for 25 s restarts while the senders stay connected. Extra destinations fail and retry on their own and never stop the main one.
- Measured here with real ffmpeg over RTMP: the stream was back on air 3.8 s after the server accepted connections again, the encoder ran on (one encoder process for the whole test), constant bitrate, keyframes every 2 s and no B-frames still hold through the copy. `tests/tsRelay.test.ts` checks a mid-stream join starts on a keyframe and decodes without errors.

**Top bar**: the logo back at its full size with the version beside it; the save status is the check icon alone (words only for Unsaved, Saving or a failed save); **Update available** (Updating N% / Update ready) opens Settings > Application, where **Update now** downloads with the percentage and restarts to install (asking first if something is on screen).

**Quit**: the question is asked in CueDeck's own dialog (`app:confirmQuit` → `confirmAsk` → `app:quitAnswer`); if the window cannot answer within 1.5 s, the system dialog asks instead so CueDeck can always be closed.

**Backup**: "Back up everything" failed with "Choose what to include." because the check allowed at most 6 parts and there are now 8 (settings and Bibles were added in round 33). `parseBackupModules` (shared, tested) allows every part.

**Developer**: Ruel Badua (About and package.json).

**Floating tools**: Timers, Chat, Viewers and Camera are buttons beside Black screen (badges for new chat messages and overlays showing); each opens its panel floating above the control bar (Esc or × folds it). Macros and sermon notes stay as strips. **Add row**: key, slides per row, Tile/Grid/Group/List and the lock sit on the same row as Add, Song, Text slide, Bible and Image; when space is short, names give way to icons, slides per row becomes a list, then the quick add buttons fold into the Add menu (checked at 1280, 1366 and 1920 wide: one row each).

Not checked here: YouTube itself, a real Wi-Fi drop on Windows, the built Windows app's close button and installer update (the in-app question, the fallback and the update flow were checked in a browser with the app's own code).

## Round 36: congestion handled like OBS, video sound in the stream, smoother stream video

**What the log showed** ("The stream stopped unexpectedly", `CUEDECK_BEHIND` five times): round 35 restarted a connection whenever it fell 4 s behind. On an upload slower than the chosen quality (round 34's log measured about 500 of 3,000 kbps) that happens over and over, and while a sender is still connecting too, so the stream kept dropping until it gave up. OBS never disconnects for being slow; now neither does CueDeck:
- **Frame dropping, not hanging up** (`TsRelay`): a congested sender gets no video until it has caught up and the next keyframe comes, while sound, PAT and PMT keep flowing. Tested on real encoder output: sound has no gap at all, the picture resumes exactly on a keyframe, the result decodes without errors.
- **Seeing congestion early**: a sender is "behind" when its own queue holds more than 1.5 s (back under 0.5 s to resume), or when the stream time it has sent trails the clock by 1.5 s (`time=` from progress every second). RTMP senders use a 64 KB network send buffer (`-send_buffer_size`) so seconds of video cannot hide in the system's buffer (before this, a test link held about 20 s). A sender is only restarted when its queue reaches 64 MB (a connection that takes nothing) or nothing moves for 15 s.
- **Dynamic bitrate** (`congestionBitrate`): when 10% or more of frames were skipped over 10 s, the bitrate goes straight to 80% of what the connection really carried, less the sound (at least 30% lower, never under 400 kbps); after two minutes without skips it steps back up by 25% towards the chosen quality. The encoder restarts with `-output_ts_offset`, so its timestamps continue and the connections stay up (they carry on at its first keyframe).
- Measured with real ffmpeg through a 1 Mbit/s throttle at a 3 Mbit/s setting (`tests/streamCongestion.integration.test.ts`): live throughout, never reconnecting, one sender process, frames skipped, the bitrate lowered to 700–1,100 kbps in one or two steps, the sound continuous (only ~0.2 s at each encoder restart), and everything that was on air arrived. Before the change, the same link received 9.5 s of 28 s.

**Video sound in the stream**: the stream window has its own small preload (`src/preload/capture.ts`, only `cuedeckCapture.audio`). In that window only, the stream page taps the playing video with Web Audio (to the stream, never the speakers) and sends 48 kHz stereo to CueDeck; `PcmPump` (`src/shared/appAudio.ts`) gives it to the encoder at wall-clock pace through a local port (silence when nothing plays, at most 300 ms buffered), mixed with the audio device (`amix`). OBS and vMix browser sources stay muted as before. Setting: Streaming › "Include the sound of videos played in CueDeck" (on). Checked in real Electron with the app's capture code and a 440 Hz test video: the tone arrived at its exact level (RMS 0.088), 7.85 s of sound in 8 s; and end to end with real ffmpeg (−9 dB tone in what the service received).

**Smoother stream video**: the stream page used to jump its video back whenever it was 1.5 s away from the room's, checked every second, so a slower renderer could keep seeking. Now it plays 4% faster or slower to close small gaps and only jumps for more than 4 s, at most every 10 s (positions carry the time they were read). The hidden window was measured painting about 50 times a second for a 30 fps stream; frames are now taken at most 30 times a second, always keeping the newest picture.

Not checked here: YouTube itself, a real slow home connection (the router buffer was imitated with a userspace proxy), Windows, and background music in the stream (not included yet).

## Round 37: streaming fixes from the 10054 log, web link popup, lines per slide, review

**Streaming** (the log: Windows error -10054 on port 1935, "slow, hanging, reconnecting" on a good line). Three changes, two of them undoing round 36 mistakes:
- **"Behind" is measured in stream time, not wall time.** Round 36 compared what a connection had sent with the clock, so an encoder running slightly slower than real time (a busy computer) looked like a slow internet and frames were skipped for nothing. Now `TsRelay.fedSeconds` reads the PTS of what each sender was given, and the lag is that minus the time the sender reports as sent.
- **Network send buffer sized from the bitrate** (`sendBufferBytes`: about 0.75 s, 128 KB to 1 MB). Round 36 fixed it at 64 KB; on Windows that switches the automatic tuning off and caps the upload at 64 KB per round trip (under 3 Mbit/s to a far server). Removing it entirely let Linux hide over 10 s of backlog in a test, so it is sized instead: 290 KB at 3 Mbit/s still allows over 11 Mbit/s at a 200 ms round trip.
- **Dynamic bitrate is opt-in** (`dynamicBitrate`, off as in OBS). When on, a new bitrate also starts fresh connections, so the service never sees the picture settings (SPS) change in the middle of one; that is not reported as a drop.
- **10054 is told apart from 10053**: 10054 is the service closing the connection (most often another encoder using the same key, or the YouTube event ended); 10053 is this computer cutting it.
- Tested with real ffmpeg through `tests/tools/throttle.py` (a 1 Mbit/s link with small buffers, like a real upload rather than a router with a big buffer): by default one connection throughout, frames skipped, the sound without a single gap, and 20–22 s of 21 s on air received (no backlog); with dynamic bitrate the quality steps down below the link's speed with a fresh connection per change.

**Web content**: the service order's … menu offers **Edit link…** for a web page item (the link popup); **Edit content** on a web slide opens the same popup; web and video slides no longer offer **Change background**.

**Songs: Lines per slide** (1, 2, 3, 4, All) next to the Slides / Lyrics text tabs: `relineSections` re-flows each section's stanza at once (one Undo step), keeps section ids (arrangements), names, the first slide's look and the notes, leaves sections with a translation alone, and sets the default for new songs.

**Review**: `docs/REVIEW-ROUND-37.md` lists the duplicated controls, colliding names and crowded areas, with a suggested order of improvements.

Not checked here: YouTube itself and Windows (the 10054 cause cannot be reproduced without them).

## Round 58: Countdown designer, screen names, new screen editors, vMix control

- **Countdown designer (Pro)**: Countdown editor › **Countdown designer…** (or **New** under *My designs*) makes your own countdown designs and edits them later. Start blank, from one of the starters (Classic centre, Glass card, Lower bar, Minutes and seconds, Ring), or duplicate a design. Add **text, timer, shape and progress** boxes (up to 30); drag to move (snaps to the middle, Alt to stop), drag the corner to resize, arrow keys nudge, Delete removes, Ctrl+D copies, and layers can be reordered, hidden and renamed. Each box has font, size, colour, bold, italic, underline, capitals, letter spacing, line height, left/centre/right and top/middle/bottom alignment, shadow, outline, opacity, rotation, fill, corners and border. A timer box shows 4:59, 04:59, 0:04:59, minutes, seconds or words, with your own words around `{time}`; boxes can show always, while counting, or only at zero. Words too big for their box shrink to fit it. The background can be a colour, gradient, picture, motion loop or none, with dimming. **Use for the countdown** makes it the countdown's design: it shows on the audience screen, the stage display and the browser sources, and appears under **My designs** beside the 12 built-in designs. Designs are kept in `settings.countdownDesigns` (`src/shared/countdownCustom.ts`, checked when loaded; a deleted design falls back to the plain countdown).
- **Screen names**: every screen (Audience, Stage, Second Screen) has a name you choose (Settings › Displays › Screen names, or click the name at the top of each editor). The name shows in large letters on that screen for 5 seconds when it opens and whenever you press **Identify** (one screen or all of them), is the window title (`CueDeck · Main projector`), and is used in the top bar's screen buttons and their tooltips. Never shown on the stream.
- **New Audience, Stage and Second Screen editors**: one layout for all three: the screen's name, what it is and whether it is open at the top (Identify, Open/Close screen), the items on the left, the preview in the middle with *Where it shows* under it, and the picked item's settings in cards on the right. **Guides** draws the safe margins and centre lines on the preview (never on the screen). On a narrow window the panels move above and below the preview. The Second Screen now has its own editor (Audience workspace › Second Screen, or Settings › Displays): a card with a preview for each look (same picture, slides only, big words, fill, key, fill + key), the text size and the key style beside it.
- **vMix control** (Network tab, now **Phone, OBS and vMix**): vMix computer and Web Controller port, user name and password (kept encrypted when the computer allows it), CueDeck's input name, overlay channel and fade length. **Test connection** reads vMix's `/api` (version, edition, inputs, program and preview). **Add CueDeck to vMix** adds the audience page as a Browser input (turning on the browser-source pages if they were off), names it, and finds it again later by name. Buttons: CueDeck overlay on/off, CueDeck to preview, CueDeck to program, Cut, Fade, Fade to black, start/stop vMix stream and recording. The same actions are on the **phone remote** (a vMix section with program and preview; stream and recording also need the phone's stream permission, the others the camera permission), in **macros** ("vMix: …"), and in the **Control API** (`do/vmix/overlay-toggle`, `do/vmix/cut`, …). The browser-source card has OBS and vMix steps.
- Help: new topics "Countdown designer: make your own countdown", "Screen names and Identify", "The screen editors" and "vMix: control vMix from CueDeck"; "Phone and OBS" is now "Phone, OBS and vMix" everywhere.
- Tests: `tests/round58.test.ts` (design validation and limits, time formats, `{time}`, show-when rules, screen names, vMix XML parsing, URLs and Basic auth, input lookup, action mapping, phone permissions, macros and the Control API).

The request mentioned an attached sample for the countdown designer; no attachment arrived, so the 12 built-in countdown designs were used as the visual reference. Checked here (Linux): type check, unit tests (1,176), the build and the end-to-end suite (its first run failed 6 of 8 the same way as in Round 57, and the later runs passed 8 of 8). In the real app with a fresh profile: a design made in the designer (text and timer boxes changed, the at-zero view), chosen for the countdown and shown counting on the audience screen (this found words spilling out of their box, now fixed by shrinking to fit); a screen renamed and identified on the audience window; the stage and Second Screen editors, including a narrow window; and vMix against a stand-in vMix Web API (connect, add CueDeck as input 3, overlay, cut, fade to black, and Cut from the phone; starting the stream from a phone without the stream permission was refused). Not checked: a real vMix (its site could not be reached from here, so the API calls follow vMix's documented Web API from memory and should be tried on a real vMix first), real projectors, and Windows or macOS. The top bar shows screen names only when there is room; otherwise they are in the tooltips.

## Round 57: Companion module ready for Bitfocus, Twitch viewer counts, camera layout in a Look, plan list for the website, licence server deploy kit

- **Companion module ready to publish**: `tools/companion-module` now follows Bitfocus's JavaScript module template: id `cuedeck-presenter` (repository `bitfocus/companion-module-cuedeck-presenter`), yarn 4 with a lock file, prettier, MIT `LICENSE`, Bitfocus's check and release workflows in `.github/`, and `version`/`apiVersion` `0.0.0` in the manifest (filled in by the build). `companion-module-check` passes, `yarn package` makes `cuedeck-presenter-1.0.0.tgz`, and prettier finds nothing to change. **`docs/COMPANION-PUBLISHING.md`** has the message to post in Bitfocus's Slack (#module-development) to get the repository, how to push and tag `v1.0.0`, and how to submit the version in the Bitfocus Developer Portal.
- **Twitch viewer counts**: Streaming › Viewer chat › **Twitch viewer count**: paste a Twitch app's Client ID and Client Secret (dev.twitch.tv › Your Console › Applications). CueDeck checks them with Twitch before saving (kept encrypted; the secret travels only in the token request's body), gets an app token, and asks Helix `streams?user_login=` at most every 30 seconds while the chat is on; the count appears beside YouTube and Facebook in the chat bar. On a 401 the token is renewed once. The Twitch chat itself still needs nothing.
- **Camera layout in a Look (Pro)**: a look can also set the camera layout (slides only, camera only, camera in a corner, slides in a corner, side by side, words over the camera) on the stream, the projector or both. "Leave as it is" keeps looks saved before this round as they were. The layout is applied with the rest of the look, from a macro, Stream Deck, MIDI, the phone or a schedule.
- **Plan list for the website**: `src/shared/plans.ts` holds what Free, Pro and Studio include (paid items come from the features the app really checks). `npm run website:plans` writes `docs/website/cuedeck-plans.json`, `.md` and `.html` (prices, the items each plan adds, and notes), and a test fails when they are out of date. The Licence card's Free list uses the same text.
- **Licence server deploy kit**: `tools/license-server/README.md` (API, a Linux guide with a service user, key folder, env file, systemd and Caddy for HTTPS, connecting the shop's webhook, manual sales and revoking), `deploy/cuedeck-license.service` and `deploy/Caddyfile`. `node tools/license.mjs purchase --plan pro --name "…"` makes an activation key without the server.
- Help: "Viewer chat and viewer counts" (how to make a Twitch app) and a new topic "Looks: props, stage layout, camera and transition in one click (Pro)".
- Tests: `tests/round57.test.ts` (Twitch parsing and errors, counting against a stand-in that answers 401 first, the secret never in a URL, the app check; look camera validation, effects and macros) and `tests/websitePlans.test.ts`.

Checked here (Linux): type check, unit tests, the build and the end-to-end suite (its first run failed 6 of 8 and the next three passed 8 of 8; the failures were not kept). In the real app: a look with a camera layout saved and applied, and the Twitch fields against a stand-in Twitch (a wrong secret refused, the right app saved, 87 viewers shown in the chat panel). The module passes Bitfocus's `companion-module-check` and builds. The licence server ran from a copy with only `tools/` and `package.json`. Not checked: real Twitch (not reachable from here), the module inside a real Companion, Bitfocus's review, a deployed licence server with HTTPS, and Elvanto import (its API could not be reached, so it is not built).

## Round 56: Bibles included, Facebook chat, camera sound, timelines, stage lighting, online activation

- **Bibles that come with CueDeck**: KJV, ASV, Reina-Valera 1909, Louis Segond 1910 and the World English Bible are built in (`resources/bibles`, 6.4 MB gzip, made by `tools/bundle-bibles.mjs` from pinned commits, each checked against its SHA-256 and size in `manifest.json` before it is read). A new library's Bible page offers **Add the King James Version** (no internet needed), **More Bibles…** (the catalogue, now titled *Add a Bible*, marks the included ones) and **Import translation…**. The catalogue uses the copy in the app first and downloads only what is not included; the WEB is included only (its source is not on the catalogue's site). The installed-copy smoke test checks the files.
- **Facebook live comments and viewer counts**: Streaming › Viewer chat › Facebook Page: a Page access token (checked with the Graph API, then kept encrypted, sent in a header, never in a URL). CueDeck finds the Page's live video by itself and shows its comments with a Facebook badge beside YouTube and Twitch. **Viewer counts**: the chat bar shows the total and each platform (YouTube `concurrentViewers` and Facebook `live_views`, at most every 30 s). Graph errors (expired token, missing permission, rate limit) are explained in plain words.
- **Camera sound**: a fourth mixer row, **Camera sound** (off by default): the microphone of the camera shown on the stream (a USB webcam or capture card; matched by its device group), with level and mute, mixed in the capture page. Only the capture page may ask for a microphone; every other page still cannot.
- **Timeline cues (Pro)**: under each service item (Service order), **Record timing**: go live on the item's first slide and press Next with the music; every change is kept at its time. When the first slide goes live again, the slides move on by themselves; a cue can instead run a macro. Cues can be edited (minutes:seconds.tenths) or added by hand. The timeline stops when another item goes live, the screen is cleared, or with Stop.
- **Stage lighting over DMX (Pro)**: Settings › Live › **Lighting (DMX)**: Art-Net or sACN (E1.31) to a lighting node or desk, one universe; scenes written like `1=255, 2-4=128, 10@50%`, tried with a fade, plus Blackout. Macros gain **Lights (DMX scene)** with a fade (so slide cues, timelines, Stream Deck, MIDI and the phone can change the lights). Levels are sent again every second; nothing is sent while it is off.
- **Online licence activation**: `tools/license-server/server.mjs` (`npm run license-server`, no dependencies): the shop's webhook makes a purchase (`POST /v1/purchases`, admin token) and gets an activation key, `CDKEY-XXXXX-XXXXX-XXXXX-XXXXX`, for the buyer; **Activate online** on the Licence card sends the key and the Hardware ID and installs the signed licence that comes back (same checks as a pasted one, seat limit kept); removing the licence gives its seat back online. Same key and ledger as the manual tools. The server address (`LICENSE_SERVER` in `src/shared/license.ts`) is **empty in this build**, so nothing changes for users until a server is deployed and the address is set. See `docs/FEATURES-AND-LICENSING.md` §3.6a.
- Help: "Add a Bible (included or downloaded)", "Viewer chat and viewer counts" (Facebook), "Sound for the stream: the mixer" (camera sound), new "Timeline cues: slides and lights on time (Pro)" and "Stage lighting (DMX over Art-Net or sACN)", and "Activate, move or remove a licence" (activation keys).
- Tests: `tests/round56.test.ts` (bundled Bibles, camera sound), `tests/round56chat.test.ts` (Facebook parsing, errors, token in a header, viewer counts), `tests/round56cues.test.ts` (scene levels, fades, Art-Net and sACN packets received over real UDP, timelines) and `tests/round56license.test.ts` (the licence server end to end and the app's online activation against it).

Checked here (Linux): unit and server tests, the build and the end-to-end suite; in the real app: adding the included KJV in a new library (31,102 verses, no network), a lighting scene arriving as Art-Net on UDP 6454 (channel 1 at 255), online activation against a local licence server (Studio, including a key typed in lower case with spaces, which this found and fixed), the Facebook token check against a stand-in Graph API, the mixer's camera row, and a recorded timeline replaying on the audience screen at its times. Not checked: a real Facebook Page or live YouTube viewer counts, a real camera's microphone (matching by device group differs on Windows and macOS), real DMX hardware, and a deployed licence server.

## Round 55: a sound mixer for the stream, Planning Center import

- **Stream sound mixer** (Streaming tab, usable while live): three rows with their own level (−30 to +12 dB, double-click for 0 dB) and mute: **Microphone / desk** (the audio device), **Video sound** (videos played on the audience screen) and **Background music** (the audio bin and audio files from the media bar; off by default, as many streaming licences differ from performance licences). Video sound and music are mixed in the hidden capture page (WebAudio) and sent to the encoder over a local port; the microphone level is an ffmpeg filter (`audioPlan` in `src/shared/streamMix.ts`), so changing it restarts only the encoder (700 ms after the last change) while the destinations stay connected and the timeline continues. Video and music levels change without a restart. A **level meter** (from ffmpeg's `astats`, ten readings a second) shows what the stream carries, and after 20 seconds of silence while the room sound is expected, the stream status warns. The old "app sound" checkbox becomes the Video sound row (old settings are read as before). Recording still uses only the audio device.
- **Planning Center Services import (Pro)**: New playlist › **From Planning Center…** asks once for a Personal Access Token (kept encrypted, checked before it is saved), then lists service types and plans (coming up and recent) and previews what each item becomes: a song already in the library (by CCLI number, then title), a new song made from the arrangement's words (tagged Planning Center), or a blank slide holding the place of anything else (welcome, sermon, media). Headers, keys, arrangement names and descriptions go into each item's notes. Only GET requests to `api.planningcenteronline.com`, redirects not followed, answers size-limited, pages followed only on that host; an error part-way leaves the library as it was.
- Help: new topics "Sound for the stream: the mixer" and "Import a service from Planning Center (Pro)"; "Sound in the stream" updated.
- Tests: `tests/round55.test.ts` (mix settings, encoder filter plan, meter, silence warning, restart only for the microphone, real ffmpeg levels) and `tests/round55pco.test.ts` (parsing, page links, lyrics, import steps, a stand-in Planning Center server, a full import).

Checked here (Linux): unit and server tests; the music and mute in Chromium with a stand-in capture bridge; the mixer in the real app (saved and kept after a restart); the Planning Center dialog in the real app against a stand-in server (wrong token, types, plans, preview, import). Not checked: a real Planning Center account, a real microphone or desk on Windows or macOS, and the stream's music matching the room's fades exactly.

## Round 54: live Stream Deck feedback, Companion module, end-to-end tests

- **Live Control API feedback (Pro)**: `ws://…/api/v1/ws` (WebSocket, `src/main/controlSocket.ts`: RFC 6455 text frames, ping/pong, close; masked client frames, 16 KB messages, slow readers dropped, 45 s silence timeout) pushes the status on every change (checked four times a second, sent only when different) and runs `{"type":"do"|"command",…}` with replies by id (`parseControlMessage` in `src/shared/controlApi.ts`, same whitelist as the phone). `GET /api/v1/events` sends the status as server-sent events. Key in a header or `?key=`, the same lockout, at most 20 live connections, and every connection is closed (4001) when the key changes or the API is turned off. Settings shows the WebSocket address and how many are connected.
- **Companion module** (`tools/companion-module`, module API 2.1, Companion 5.0+): actions for slides, items, black, freeze, clear, overlays, macros, timers, messages, props, stage layouts, audio, Bible passages, stream and recording; boolean feedbacks; variables (title, section, position, words, stream, timers); presets per macro, timer, prop and layout; reconnects by itself and reports a wrong or changed key. Type-checked against `@companion-module/base` 2.1.3 and its manifest validated; not yet run inside Companion itself.
- **End-to-end tests** (`e2e/app.e2e.mjs`, `npm run e2e`, Node's test runner + `playwright-core`'s Electron driver, no browser download): a fresh library (`--profile-dir=<folder>`, new) → skip the tour → create a song → open the audience screen → Go Live and Next (checked on the audience window) → black on and off (checked by the audience window's pixels; button and B key) → Help search → Settings › Licence shows Free → restart keeps the song → no errors in the log. Runs in `windows.yml` on Windows and in a new Linux job (xvfb), and in `release.yml` before publishing; screenshots of failures are kept.
- Docs: `docs/missing-modules.md` refreshed (updates and installer checks done; next candidates listed), `docs/REVIEW-ROUND-52.md` recommendations closed.
- Tests: `tests/round54.test.ts` (frames, handshake, message parsing, the WebSocket and events on a real server, key change, the Companion client, logic and module class against the real server, the profile flag, CI wiring).

Checked here (Linux): unit and server tests, the end-to-end suite three times in a row (8/8 each, about 13 s), the module type check and manifest. Not checked: the module inside a real Companion with a real Stream Deck, and the CI runs themselves (no GitHub remote here).

## Round 53: Windows checks, code signing, sealed Licence Maker, clean build audit

Closes the remaining issues from `docs/REVIEW-ROUND-52.md` except NDI.

- **Build-time advisories**: `overrides` in `package.json` move electron-builder's packaging dependencies to patched versions (tar 8, @electron/asar 4, @electron/universal 3, minimatch 11, glob 14 under rimraf). `npm audit` (full, dev included): **0**. The packaged app was rebuilt and checked.
- **Licence Maker fuses**: `tools/license-maker/build.mjs` sets the same fuses as CueDeck (no run-as-node, `NODE_OPTIONS` or `--inspect`, ASAR integrity, only load from ASAR); `--dir` builds an unpacked copy.
- **Windows checks** (`.github/workflows/windows.yml`, every push and pull request, on `windows-latest`): audit, typecheck, tests, build, the NSIS installer, then `scripts/check-packaged.mjs`:
  - `scripts/verify-package.mjs`: fuses, and the ASAR integrity hash embedded in `CueDeck.exe` matches `app.asar`;
  - **smoke test** (`--smoke-test=<file>.json`, `src/main/smokeTest.ts`, throw-away profile): DPAPI key store with a saved key read back, `node:sqlite` with WAL and migrations, licence key and Windows MachineGuid, built-in designs, running from app.asar;
  - silent install (`/S /D=`), smoke test of the installed copy, silent uninstall; a copy with one bit changed in `app.asar` must refuse to start; Authenticode signatures when signed;
  - the Licence Maker build and its fuses.
- **Code signing** (`scripts/signing.mjs`, `docs/CODE-SIGNING.md`): Azure Trusted Signing or a `.pfx` (`CSC_LINK`) from GitHub secrets; with a publisher name, `verifyUpdateCodeSignature` so updates must come from the same publisher. Secrets never go on a command line; half-done set-ups are reported. `release.yml` builds, checks, then publishes **exactly the checked files**; repository variable `REQUIRE_SIGNED_RELEASES=true` refuses unsigned releases.
- **Linux key store**: `safeStorage`'s `basic_text` backend (a fixed password) is no longer treated as protection (`src/main/osCrypto.ts`). Keys stay in memory; an old weakly saved file is read and removed only after a successful read. The log names the key store at start-up.
- npm scripts: `verify:package`, `check:package`, `signing`. Help: *Where stream keys and passwords are kept*, *Checking an installed copy (smoke test)*.
- Tests: `tests/round53.test.ts` (signing plan, smoke verdict and arguments, overrides, Licence Maker fuses, workflows) and two in `tests/secretMap.test.ts`.

Checked here (Linux): the fuses and archive hash of `win-unpacked` (built with `--win dir`), the Linux and Licence Maker builds, a tampered archive detected, the smoke test in dev and packaged (and a failing one when designs are missing). **Not run here**: the NSIS installer (Wine is broken in this sandbox), DPAPI, install/uninstall and the tamper refusal on Windows; these run in the Windows workflow once the repository is pushed to GitHub. Signing needs a certificate or Azure account.

## Round 52: stack upgrade, QA audit, Control API (Pro), backup recording (Studio)

The full assessment, findings and remaining issues are in `docs/REVIEW-ROUND-52.md`.

- **52a, stack**: Electron 33 (end of life) → **45.6.1**; electron-builder 26, electron-updater 6.8.11 (runtime `npm audit`: 0); Vite 8, electron-vite 6, Vitest 5, React 19, Tailwind 4 (`@theme` in `index.css`, no PostCSS), TypeScript 7, pdf.js 6, lucide 1.x. **better-sqlite3 → `node:sqlite`** (no native module, no rebuild, no C++ toolchain on Windows). Renderer libraries are dev dependencies: app.asar 9.8 MB instead of 82 MB. `engines >= 22.12`, `.nvmrc` 24. Fixed: slide PDFs ignored "no margins" (removed `marginType`).
- **52b, stability and security**: error boundaries per operator column, quiet self-retrying boundaries on output windows, renderer errors to the log (`src/shared/rendererError.ts`, rate-limited and sanitised); Electron **fuses** (no run-as-node, `NODE_OPTIONS` or `--inspect`; ASAR integrity; only load from ASAR); async `safeStorage` with re-encryption; code splitting per window and pdf.js on demand; WAL checkpoint on quit; LAN socket cap.
- **52c, features**:
  - **Control API (Pro)**, `src/shared/controlApi.ts` and `/api/v1/*` in `src/main/webServer.ts`: `GET status`, `POST command` (phone-remote JSON), `GET|POST do/<path>` short addresses for Stream Deck / Companion. A 128-bit key (Bearer, `X-CueDeck-Key` or `?key=`), constant-time check, lockout on wrong keys, the phone remote's command whitelist, stream/record behind their switch, 404 while off or unlicensed. Settings card under Remote › Phone and OBS.
  - **Backup recording with the stream (Studio)**: `recording.withStream`; `backupStep` in `src/shared/record.ts` starts a recording with the stream and stops only the one it started.
  - Fixed while testing: a licence change before the web server existed stopped start-up (caught by the real-app run).
- Tests: `tests/round52.test.ts` (address mapping, key parsing, lockout, the API on a real socket, backup rules, renderer error lines) and `tests/secretMap.test.ts`. 1,071 tests pass, plus a Playwright run of the real app (API status, black on/off over HTTP, refused commands, API closing when turned off; screenshots).

Not checked here: Windows (installer, DPAPI, fuses), a physical Stream Deck or Companion, and NDI (needs the proprietary SDK).

## Round 50: Licence tab, website links, GCash

- **Settings › Licence** is its own tab (moved out of Application). Every link to it (Pro/Studio prompts, Help menu, Support dialog) opens it.
- **Get Pro or Studio licence** on the Licence tab opens **https://cuedeck.badua.uk/** (becomes *Get a Studio licence* on Pro; hidden on Studio). The order step links there too.
- **About**: *Developer* shows **Ruel Badua** as a link to **https://ruel.badua.uk/**; *Website* opens **https://cuedeck.badua.uk/**. Main opens only these two sites and the developer's e-mail (`src/shared/contact.ts`, `app:contact`).
- **Support this project**: PayPal removed. It shows the developer's **GCash QR code**, bundled from `src/renderer/src/assets/gcash-qr.png` (or `.jpg`/`.webp`). Without that file it offers e-mail for the GCash details; drop the image in and build to show it. The developer's InstaPay QR (works with GCash, Maya and bank apps) is now bundled.

## Round 49: signing key IDs, Licence Maker for Windows

- **Why a licence can show "Genuine" in the Licence Maker but be refused by CueDeck**: CueDeck accepts licences signed with the key it was *built* with (`src/main/licenseKey.ts`). Making a new key (Licence Maker's *Make a new key…* or `npm run license -- keygen`) changes that file, but copies of CueDeck already built or installed still accept only the old key. The Licence Maker compared against the project file, so it said "genuine".
- **Key IDs** (`K-XXXX-XXXX`, SHA-256 of the public key): the Licence card shows the one this copy of CueDeck accepts; the Licence Maker shows its key and CueDeck's; each new licence records its key (`kid`). A refused licence now names both keys.
- **Licence Maker**: *Make a new key…* only from the project (never in the packaged app), with a warning that CueDeck must be rebuilt; the Check tab shows the licence's signing key.
- **Windows app**: `npm run license-maker:dist` makes `dist-licence-maker/CueDeck Licence Maker <version>.exe`, a portable app (no install), plus an installer when built on Windows. It carries only CueDeck's public key; the private key stays in the folder chosen in the app (default `Documents\CueDeck Licences`). Build it on Windows for the CueDeck icon on the .exe.
- Fixed: the Licence Maker core could not read a key's ID from a public key object (`tools/licenseCore.mjs`).

## Round 48: ordering, Support this project, Licence Maker

- **Ordering** (`src/shared/contact.ts`): prices Pro **$20** (regular $25) and Studio **$25** (regular $30). The Licence card's step 2 picks the plan and opens an order e-mail to the developer (mail app or Gmail) with the plan, price and request code filled in. Main builds every link itself (`app:contact`), so only the developer's address and PayPal can be opened.
- **Support this project**: a dialog from the Help menu, About and the Licence card. Amounts $5–$50 or any other; *Send with PayPal* opens PayPal's page for the developer's address with the amount; *E-mail* / *Gmail* ask for other ways (bank, GCash).
- **Licence Maker** (`npm run license-maker`, `tools/license-maker/`): a small desktop app for the issuer, in CueDeck's colours. Paste a request code, pick Pro or Studio, make the licence, copy/save/e-mail it; free a seat from a release code and move a licence to a new computer; check any licence; list everything issued with notes. It shows whether the signing key matches CueDeck's. It shares `tools/licenseCore.mjs` with `npm run license`.
- Tests: `tests/round48.test.ts`.

## Round 47: licensing (Free, Pro, Studio)

- **Plans** (`src/shared/license.ts`): Free runs a whole service; **Pro** adds a second audience screen, stock media, macros/looks/MIDI/scheduled actions, remote users with roles, the motion loop editor and all countdown designs; **Studio** adds built-in streaming and PTZ. One-time licences per major version; 30-day trial with every feature on first run; term licences get 14 days of grace.
- **Licences** are `CDLIC1.<payload>.<Ed25519 signature>`, made for one computer's Hardware ID and checked offline at start and hourly (`src/main/license.ts`, public key in `src/main/licenseKey.ts`). A clock turned back does not restart the trial.
- **Enforced in the main process**: Screen 2, stock search/save, macros and looks, PTZ (also from macros and the phone), stream start, and remote-user logins. The operator asks first for MIDI, scheduled actions, the motion loop editor and countdown designs, with *See licence options* opening the Licence card.
- **Settings › Application › Licence**: status, Hardware ID, request code, paste/load a licence, remove with a release code, and the plan comparison.
- **Issuing tool** (not shipped): `npm run license -- keygen | issue --request CDREQ1… --plan pro|studio --name "…" | release CDREL1… | verify | list`. The private key and ledger stay in the git-ignored `keys/` folder. Keep the key backed up and secret.
- Plan and design: `docs/FEATURES-AND-LICENSING.md`. Tests: `tests/round47.test.ts`.

## Round 46: delete permanently, smart navigation, update source, Service naming, Free/Pro plan

1. **Delete permanently** (`purgeSong`/`purgePlaylist`/`purgePresentation` in the repos, IPC `songs:purge`, `playlists:purge`, `presentations:purge`, preload `purge(id)`, store `purgeSongById`/`purgePlaylist`, presentation store `purge`): a button beside every Restore (song editor, each deleted song row, deleted service, deleted presentation, deleted media file in the detail panel and its right-click menu; the media multi-select button is now called the same). Each asks first (`confirmAsk` with `danger`). The repos only erase rows that are already deleted (`deleted_at IS NOT NULL`), never built-in presentations; foreign keys cascade sections, slides, items and sermon notes. CCLI usage rows are kept. Media files still in use stay in Deleted, as before.
2. **Update source** (`UPDATE_REPO = 'ruelbadua/cuedeck-releases'`, `updateSource()` in `shared/updates.ts`; `updater.ts` always sets the feed; `electron-builder.yml` `publish`; migration `013_update_source.sql`): checks, downloads and version detection read that repository's GitHub Releases. A repository saved in Settings before this version is cleared once (empty = the official releases); another repository can still be set afterwards. The Project page / Report a problem links use it too.
3. **Smart navigation** (`operator/jumpTo.ts`, `openSettingsAt(section, anchor?)`, `settingsUi.tsx` `Card`): every titled Settings card is a link target named after its title, and every settings part has `section-<id>`. Links scroll the target to the top of the page, flash it and focus its first button. The **Update ready / Update available** link opens Settings › Application › Updates with *Restart and update* / *Update now* focused. The gear's *Application and updates…*, Help › *What's new*, the performance meter (Performance), *Choose buttons…* (Screen layout), *Display settings…* and the two *Song credits & CCLI* links now go to their exact section rather than the page's top (or, for the CCLI links, General).
4. **Splash**: *Developed by Ruel Badua*. The words are outlined in Poppins Light 19 px with the same 5.2 px letter spacing (identical glyph paths to the old ones, generated with fontTools), and the line is re-centred under the logo.
5. **Service, not Sunday**: built-in names and texts (sample service "Sample Service", template "Standard Service order (template)", sample event "Worship service", new playlist "Service", new scheduled stream "Weekly service", the event placeholder, the scheduler button, the updates hint, the setup checklist and help texts). Adding the samples again does not double the old "Sunday" samples. Your own services, songs and settings are not changed. Weekday names (Sunday … Saturday) stay as they are.
6. **Plan**: `docs/FEATURES-AND-LICENSING.md` has the complete feature inventory, a proposed Free/Pro split, and the licensing design (Ed25519-signed licence certificates, online and offline activation, device limits, expiry with grace, renewal, deactivation, and how it fits the main process). Nothing is gated yet.

Tests: `tests/round46.test.ts`. Checked in the browser: the Update ready link lands on the Updates card with Restart and update focused, and Delete permanently on a deleted song asks first and then erases it.

## Round 45: text directions, right-click Add to, new splash

1. **Text direction** (`TextFormat.orient`; `format.ts` `TEXT_ORIENTS`, `orientCss`, `orientRotation`, `isVerticalOrient`; `OutputView.tsx` `FormattedText`; `InlineTextEditor.tsx`; `pages.ts` `xStyle`/`orientBox`): Automatic, Left to right, Right to left, Top to bottom, Bottom to top, Stacked, Vertical text, Angle counterclockwise/clockwise (±45°), Rotate text up/down. Left/right to left now force the order with `unicode-bidi: bidi-override`, so they visibly work for any script (Round 44's `plaintext` did nothing to English text, which is why Left to right seemed broken). Vertical directions run along the box height and sit in its middle; 45° text is drawn at 72 % width so it stays in its box. Round 44's `dir`/`vertical` are still read. `parseFormatPatch` skips cleared (undefined) fields.
2. **Right-click Add to** (`AddToMenu.tsx`, `contentSlides.ts` `motionTarget`/`assetTarget`, `MediaViews.tsx`): every motion loop tile and every library file has *To this playlist / To this presentation* (the open ones) and *Add to a playlist › / Add to a presentation ›* (any, open or not; closed presentations are saved through the normal validated save). Loop tiles also have Preview… and Customise…/Edit design…. The Add row shows **Motion loop** as a quick button beside Image.
3. **Splash** (`src/main/splash.html`, `brand/splash/*`): the supplied design, without its script (the splash window runs none) and with the no-network CSP. Its background gradient is extended past the 16:9 frame so 16:10, 4:3 and ultrawide screens show no bands. The app appears after 3.6 s, when the footer has faded in.

## Round 44: motion designs and editor, countdown templates, slide music, text effects

1. **Motion loop editor** (`MotionDesignEditor.tsx`, `MotionDesignView.tsx`, `shared/motionDesigns.ts`): any loop becomes *your design*: name, label, each colour, colour shift, saturation, brightness, speed (25–400 %), mirror, slow zoom and an extra moving layer in your colours. Designs are `Settings.motionDesigns` (ids `u-…`, validated, at most 300), so backups and settings exports carry them; backup import remaps imported-loop ids.
2. **Motion loops everywhere** (`motionCatalog.ts`, `BackgroundPicker.tsx`, `CountdownEditor.tsx`, `AddContentBar.tsx`): one catalogue (your designs, motion designs, built-in loops, imported loops) in every Motion… chooser, the Media library and the countdown. Imported loops are `a-<assetId>` (SVG/GIF as pictures, video loops as muted videos). *Add content › Motion loop* adds a loop as a service item or a presentation slide.
3. **Countdown templates** (Round 44a, `resources/countdowns`, `CountdownTemplates.tsx`, `CountdownDesign.tsx`): 12 animated designs grouped Modern/Scenes, one template per design for any length (quick 1/3/5/10/15 min), SMIL clock synced to the real timer, editable colours and words. `scripts/build-countdown-designs.mjs` turns the per-length SVGs into templates (seven-segment digits completed by shape).
4. **Built-in motion designs** (`resources/motion`, 22 SVGs + thumbnails; `scripts/build-motion-designs.mjs` refuses scripts, event handlers, foreignObject, outside links and entities). Served on `media://builtin-motion/` and `/builtin-motion/` (web/OBS page). SVGs are recoloured and retimed as text and shown through a blob URL in an `<img>`, so nothing in them can run. Renderer CSP gains `connect-src media:`.
5. **Slide background music** (`SlideMusic` on presentation slides, playlist text slides and custom items; `SlideMusicControl.tsx`; `store.ts` `slideMusic`): going live plays the track in the background music player (looping, optional volume) unless it is already playing; *Stop the music* fades it out. Stripped from what goes to the screens.
6. **Text options** (`TextFormat`: `opacity`, `dir`, `vertical`, `justify`, `effect`, `effectColor`, `list`; `format.ts` `extraTextCss`/`effectCss`/`listText`; `FormatControls.tsx`; `pages.ts` `xStyle`/`fx`/`listText`): transparency, right-to-left and vertical text, justify, bulleted/numbered lists, and the effects Lift, Hollow, Splice, Outline, Echo, Glitch, Neon and Background, on every screen and the web/OBS page.
7. Tests: `countdownDesigns`, `motionDesigns`, `slideMusic`, `textOptions`.

Known limits: your edited designs (`u-…`) and the countdown templates are drawn in the app's windows; the web/OBS page shows built-in and imported loops and the plain countdown.

## Round 43b: separate motion loop import (SVG, GIF)

- **Import motion loop…** is a new, separate button in the Media library toolbar (the **Import files…** button is unchanged). It accepts moving SVG designs and animated GIFs only and files them under the new **Motion loops** category.
- **Motion loops** (chip and the Media library menu entry) shows the built-in loops, then *Your motion loops*: every imported SVG/GIF loop plus the existing video backgrounds, so nothing that was there before disappears. Re-importing a file already in the library moves it to Motion loops instead of storing it twice.
- **Motion…** in every background chooser lists your imported loops under the built-in ones, with its own import button; the large preview stays in view while you scroll the list.
- **Settings › Backup & import** has an *Import motion loops (SVG, GIF)* row next to the unchanged *Import media* row.
- Database: migration 012 rebuilds the `media_assets` table to allow the `motion` category (foreign keys are switched off just for the rebuild and checked afterwards, so slides, songs and themes keep their pictures).

## Round 43: motion loops, whole-app full screen on the phone, streaming root cause, export/import, Audio and Bible settings

1. **Motion loops play on screen and in previews**: the operator's Preview and Live monitors and the active slide card always animate their loop (`Monitors.tsx`, `SlideCollection.tsx`); the audience Backdrop always moves (`OutputView.tsx`); the Light/reduce-motion rule no longer freezes `.ml-root` layers (`index.css`).
2. **Phone remote full screen** (`src/main/web/pages.ts`, `webServer.ts`): double-tap any non-button area toggles the Fullscreen API on the whole document (not just the picture); a Full screen button sits in the ☰ sheet. A web app manifest (`/app.webmanifest`, `display: fullscreen`) and `/app-icon.png` let iPhone (no Fullscreen API) open it full screen from Add to Home Screen. Keep-awake: the silent video now covers the viewport at 1% opacity, which Chromium requires before it holds a wake lock for a muted video.
3. **Streaming root cause** (`streamController.ts`, `streamCapture.ts`, `tsRelay.ts`, `index.ts`): reproduced the exact message by stopping the hidden stream page from painting — no frames reach the encoder, no bytes leave, and the sender watchdog reconnected forever. Fixes: Chromium's native occlusion and renderer backgrounding are switched off (Windows pauses covered windows); a black frame and a repaint request when the page has not painted in 1.5 s; the encoder watchdog tells "no picture" from "pictures in, nothing out" (a silent dshow device: restart without it); a sender that is simply not being fed is no longer killed; the relay starts a joining sender after 3 s even without a recognised keyframe; a `diag()` log line (page pictures, to encoder, skipped, encoded KB, keyframes) says which stage stopped; ffmpeg output is split on `\r` too.
4. **Settings › Backup & import** (`SettingsExtra.tsx`, `src/main/exchange.ts`, `PrintSlides.tsx`): presentations export/import (`.shepbackup` with only the files they use), presentation → PDF (slides drawn by `SlideFrame` in a print-only layer, `printToPDF` with the CSS page size), songs as `.txt` or JSON, media export by kind, built-in motion designs as animated SVG (`motionSvg`, foreignObject, no script), SVG accepted as an image on import (content-sniffed; served with a no-script CSP).
5. **Settings › Audio**: audio output and audience output pickers with a Web Audio test chime (left/right/both) through `setSinkId`, a level meter, and Show output names.
6. **Settings › Bible**: import (Zefania and any XML: new `parseAnyXml` fallback reading book/chapter/verse elements in several languages or references like `Gen.1.1`; XML with any extension), download, installed list with remove.
7. Tests: `tests/round43.test.ts` (line splitting, stall markers, relay time limit, black first frame, device fallback, generic XML Bibles, SVG sniffing, motion SVG, song text round trip, manifest).

## Round 42: streaming stall fix, full-screen phone remote, keep awake, top bar, screen sizes, media rename

1. **Streaming "stopped moving" fix** (`src/shared/stream.ts`, `src/main/streamController.ts`)
   - Root cause: the encoder and sender stall watchdogs were re-armed only when ffmpeg's human stats line (`frame= … size= …`) was parsed. When that line is missing or written differently (reproduced with real ffmpeg 6.1 using `-nostats`), a healthy stream reconnected every 15 s with exactly the message in the report.
   - Now both processes run with `-stats_period 1 -progress pipe:2`; `ProgressBlocks` reads ffmpeg's machine-readable `key=value` blocks (`encoderBlock`, `senderBlock`), and the stats line stays as a fallback. The encoder watchdog is also re-armed by bytes on its stdout, and a sender's by bytes the sender actually accepts (stdin not backed up). The log line "ffmpeg stats and -progress period set to 1." is ffmpeg's normal notice.
   - Verified with real ffmpeg: a still-slide stream to a local RTMP/TCP sink went live and stayed live with and without the stats line.
2. **Phone remote: double-tap to fill the screen** (`src/main/web/pages.ts`): double-tap (or double-click) the screen picture; it fills the phone or tablet (fullscreen where the browser allows), with time and timers along the bottom. Double-tap again, the corner button, Back or Escape returns.
3. **Keep the phone/tablet awake** (`src/main/web/keepAwake.ts`, `/nosleep.mp4` in `webServer.ts`): the Screen Wake Lock API needs https, which the LAN pages are not, so the fallback is a 3 KB silent looping video kept playing out of sight (served with Range support). It starts on the first tap and again when the page comes back, on both the remote and the stage display.
4. **Top bar** (`TopBar.tsx`): root cause was one compaction step that removed the logo and five labels at once, so a wide window jumped from cramped to a big gap. It now shrinks in seven small steps (screen labels, then Notes/Remote, Music, Rehearsal, Stream/mode/save, then the logo, then search).
5. **Screen sizes** (`src/shared/screenSizes.ts`, `SettingsDialog.tsx`): 16:9 from 480p to 4K, 5K and 8K; 16:10, 4:3, 21:9, 32:9 and 9:16 shapes, each with its own sizes.
6. **Motion loops page**: since round 41 the cards only moved on hover; they now play while on screen (`IntersectionObserver`, paused off screen).
7. **Rename media** (`MediaViews.tsx`): right-click → Rename… (small dialog) or Rename here (inline); double-click the name; Delete/Restore in the same menu.
8. **Songs** (`SongEditor.tsx`, `SongList.tsx`): Lines per slide is one segmented group without borders per number. Delete was hidden with one song because the bar needed more than one Ctrl+click pick; the open song now counts as the selection, so Delete shows for one song (and likewise for one picked media file).

Tests: `tests/round42.test.ts` (progress blocks, args, live on blocks alone, screen sizes, remote/stage pages, keep-awake video).

Not verified here: the Electron app itself, real phones and tablets (checked in Chromium with iPhone 13 and iPad profiles), iOS keep-awake behaviour, and the user's Windows ffmpeg build (tested with ffmpeg 6.1 on Linux).

## Round 41: phone remote, stage tablets, Remote button, motion loop preview, smooth resizing

1. **Phone remote** (`src/main/web/pages.ts`, `src/shared/slideLook.ts`, `src/main/webServer.ts`)
   - The header, the audience screen and one compact line of time (clock, service time, running timers) are pinned at the top of every tab. The screen is the real output page in a frame (`/output?t=TOKEN`), so videos and motion loops play smoothly and in step; web pages, cameras and the test pattern fall back to still pictures (`needsSnapshot`). A button shrinks it; hidden or shrunk, the frame is removed so the phone does no work.
   - One icon set (SVG, `ICONS`) for every button; tighter spacing and sizes, no touch target under 40 px.
   - Flow → tapping an item opens its slides on the Slides tab; an item with one slide goes on screen straight away.
   - Slides shows real thumbnails, drawn by the same code as the browser output (`SLIDE_JS`) from each slide's look (`lookOf`, checked with `isSlideLook`): words in their format, pictures, designed slides, shapes, Bible, video posters (`/media/ID?thumb=1`), placeholders for web and camera.
   - Bible: compact search row; Preview shows the chapter with the picked verses, a tap extends the range; verses on the screen get a Bible mark and a LIVE line says what is showing.
   - Chat: an icon header; the quick phrases on one swipeable line.
2. **Stage display QR code for tablets** (`StreamViews.tsx` `StageQrCard`): a button shows the QR code; scanning it opens the stage display with no PIN. The card shows the state (off / not reachable / waiting / *N tablets connected*, from the new `stageClients`). On the tablet a badge says Connected, Reconnecting or that the address expired (it checks the address with a HEAD request after a dropped connection). *New address key* now hangs up every tablet and OBS page that used the old key (`WebServer.dropKeyed`); phones keep their own token.
3. **Remote button** in the top bar (`TopBar.tsx` `RemoteButton`): opens Macros, audio, streaming on the Phone and OBS tab; a green dot when a phone or tablet is connected; it compacts with the rest of the bar and can be hidden (Customise the screen > Top bar).
4. **No third-party product names** in code, comments and docs: the song importer now speaks of `.pro6` / `.pro` song files from other presentation software. File formats, parsers, tests and the import itself are unchanged.
5. **Motion loops: preview before applying** (`BackgroundPicker.tsx` `MotionLoopDialog`): click a loop and it plays large with sample words and Darken; *Use this loop* / double-click / Enter applies it, Cancel keeps what you had; arrow keys move, Pause stops the preview. Only the selected loop and the one under the pointer move, the rest are paused frames. In the Media library a click on a built-in loop opens the same preview. Root cause of the jank: every loop added its own copy of the keyframes as a `<style>`, and each one made the whole window recompute its styles; they now go into each document once.
6. **Smooth sidebar resizing**
   - Root cause 1: each slide card measured itself with its own ResizeObserver and re-rendered through React state, which lands after the frame is painted, so cards were drawn one frame behind (25 of 30 and 28 of 28 frames stale during a drag). Now one shared observer writes the scale straight onto the canvas before paint: 0 stale frames.
   - Root cause 2: the sidebar width was an inherited CSS variable on the app root, so every drag step restyled the whole tree. It is registered with `@property … inherits: false` and the sidebar follows it with its own min-width. Style time during a drag went from about 340 ms to 40 ms; frames from about 51 ms to 35 ms apart (software rendering in a headless browser; a real GPU is faster).

Tests: `tests/round41.test.ts` (looks, outline, snapshot rule, phone token for output/media/posters, stage tablet count, new key hang-up, HEAD check).

Not verified here: the Electron app itself and real phones/tablets on Wi-Fi (checked in Chromium with an iPhone 13 profile and a 1180×820 tablet viewport, with a real local web server).

## Round 40: streaming delay, grips, service start and clock, stage media

1. **Streaming**
   - Root cause of the 13–14 s delay: measured with real ffmpeg against a local RTMP server, CueDeck's own screen-to-server delay is 0.3–0.4 s (480p/720p/1080p at 30 fps), so most of the delay is the platform's latency mode and the viewer's player buffer. Help explains how to set YouTube to Ultra-low latency.
   - Root causes of the uneven frames:
     - The frame pacer sent frames on its own timer instead of when the page painted, which doubled and dropped frames at 60 fps.
     - The audience, stage and Screen 2 windows were throttled when hidden.
   - The fix:
     - The pacer now sends each painted frame at once (and repeats a still picture every 100 ms).
     - The encoder uses constant frame rate (`-vsync cfr`), a short input queue and packet flushing, and the sender flushes packets.
     - The rate buffer equals the bitrate, as OBS uses it.
     - Background throttling is off on output windows.
   - Smooth-frame ratio at 720p60 went from 0.68 to 0.96–0.98, and at 30 fps it is 1.0.
2. **Resize grips**: the grips sat under the sidebar's clipping box. They are now wider and above it, and the sidebar clips only while folding.
3. **Service start time** (`settings.serviceStarts`, `settings.autoCountdown`): set a time next to the service date.
   - The countdown starts by itself: its own length before a fixed-length countdown, otherwise 5 minutes before a countdown to the start time. `timerStart` takes `startedAt`, so it shows the true remaining time.
   - The service clock starts at the start time.
   - Phones show the computer's time, "Starts in" and the elapsed service time. They correct for the phone's own clock by using the server time sent with each push.
4. **Service clock**:
   - End Live ends it ("Ended · time", Resume).
   - Going live within 3 minutes resumes it. After that, or on another day, a new service starts from 0:00.
5. **Stage media**: the current-slide box (and the chords box when there are no chords) of every stage layout shows the live slide's picture, video or web page.
   - Videos play muted and follow the audience screen, correcting drift over 0.5 s.
   - The tablet stage page does the same.
   - The per-box option "Show pictures, videos and web pages" turns it off.

Checked in the browser: the grip hit-test and drag, the start line and automatic countdown, End Live and Resume, 9 stage layouts × picture/web/video, the tablet stage page, and the phone clock with a phone clock 7 minutes off. Tests: `tests/round40.test.ts`.

## Round 39: previews, clickers, streaming, and a new phone remote

1. **Web content icon**: a service item or presentation whose slides hold a web page shows a globe icon.
2. **Streaming**: on scaled Windows displays (125%, 150%, 200%) the offscreen stream page painted at the display scale, so every frame was resized on the CPU in the main process, which also feeds ffmpeg. That made the stream laggy and late. The window is now sized so it paints at the output size, and any small excess is cropped instead of resized. Measured main-process CPU at 720p with 150% scaling: 97% before, 33% after. Classic RTMP now connects to the server's IPv4 address and still names the server (tcUrl); this can be switched off with **Connect over IPv4**.
3. **Video, web content and motion loops on Preview and Live**: the Preview monitor plays videos and motion loops (it showed still frames before). While a web page is live, the Live monitor shows a picture of the audience screen (about four times a second) instead of the "Web page · host" placeholder.
4. **Resize grips**: three dots in the middle of each column edge.
5. **Presentation clickers**: Page Down / Page Up (and the arrows) move slides, also while live. Period or B toggle black. Service items move with Ctrl+Page Down / Ctrl+Page Up. Clicker keys also work while the audience or stage window has focus.
6. **Key** shows only when a song is selected in the playlist.
7. **Slide toolbar groups**: cards-per-row and view-mode pills separated by vertical dividers, as in the reference.
8. **Preview motion**: see 3.
9. **Transparent by default**: new song, text and Bible slides and imported songs start transparent. The old default Bible background is moved to transparent once.
10. **Phone remote redesign**: a header with name, LIVE badge and settings; a picture of the audience screen; tabs **Actions** (Previous/Next slide, Back to / Next item, Blank output, Hide lyrics, Zoom), **Stage**, **Flow**, **Slides** (numbered cards, floating Previous/Next), **Bible** (translation, reference or word search, book/chapter/verse, Preview, Send to Output) and **Chat** (bubbles, quick phrases, unread count). The state is pushed over server-sent events, so a change reaches the phone in about 0.25 s; polling takes over if the push connection drops. Permissions, the QR sign-in and the remote designer still work.
11. **Presenter QR**: a new **Presenter (pastor, presider, guest speaker)** role (slides + chat) with a one-tap **Presenter QR** button. The phone opens on **Stage**: clock, timers, a picture of the screen, now / next, notes, sermon notes, and big Previous / Next buttons. A Bluetooth clicker paired with the phone works too.

## Round 38: the nine review points applied

1. **One way to clear the screen**: the control bar's Clear all and the Live column's End Live are gone; the red **End Live** in the control bar remains, and its shortcut is now Shift+C (asks first).
2. **Previous / Next twice, not three times**: under the slides (pager) and in the control bar; the Live monitor keeps Black and Hide the words.
3. **One word, one meaning**: the top bar stream button says **Start stream / Stop stream**; Go Live / End Live are the audience screen's.
4. **One route each**: a **?** menu (Help topics, Keyboard shortcuts, tour, setup checklist, what's new) replaces the help buttons in Settings, the Help panel, the pager and a presentation menu; Phone remote design is only in Phone and OBS; the backup page has one transfer button; logs and the data folder are only under Application.
5. **One Timers area, one Chat**: Countdown is the first tab of Timers & messages (old links open it there; it is no longer in the navigation); the floating **Chat** has Phones and Viewers tabs.
6. **One song editor**: the song page shows the title line, actions, arrangements, Lines per slide and the slides; **Edit song** (Song Studio) now also holds a **Song** tab (colour, copyright, licence, language, key and chords, background and theme, text format) and a **Lyrics text** view.
7. **Names**: the navigation editors are **Audience layout** and **Stage layout** (14 languages); the top bar keeps Audience display / Stage display for the screens.
8. **Less crowded**: zoom and transition sit behind one **Look** button; the gear is a menu (Settings, Backup & import, Application); Settings has 7 pages (General, Screens, Look, Live, CCLI, Backup & import, Application), each grouping the old pages; links to any old page open its new one.
9. **Prepare / Service modes** (`ui.serviceMode`, remembered): Service hides the Add row, slide edit/background/colour/send/move, song editing and Lines per slide, the presentation's inline editor and properties, the service order's drag, menu and Delete key, and Undo/Redo; going live, End Live, Black, screens, stream, timers, chat and stage layouts work as usual.

Checked in the browser on every point (`r38` run: the counts and menus listed in the summary), 944 tests passing.
