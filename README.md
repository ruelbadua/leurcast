# LeurCast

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
Requirements: Node.js 22.12 or newer (the version in `.nvmrc` is the one CI uses). There are no native
modules to compile (the library uses the SQLite built into Electron), so Visual Studio Build Tools are not needed.
If an install goes wrong, delete `node_modules` and run `npm install` again.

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
  - **Publishing a release**: `.github/workflows/release.yml` builds the Windows installer on a tag `vX.Y.Z` (it must match `version` in package.json), runs the type check and tests, and publishes the installer, its blockmap and `latest.yml` as a GitHub Release with the built-in `GITHUB_TOKEN`; the repository is taken from the checkout, so the installer's `app-update.yml` points at it. Locally: `GH_TOKEN=… npm run release` (Round 201 says how to set it on Windows). Without code signing, Windows SmartScreen warns on first install; updates still verify the download's SHA-512.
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

## Round 233: patched packaging tools

- `npm audit` on GitHub stopped the build: new advisories for **tar** (up to 8.2.0) and **minimatch** (11.0.0 to 11.0.24). Both are used only while the installer is made; they are not part of LeurCast. The `overrides` in `package.json` now ask for tar 8.2.3 and minimatch 11.0.31. Do not run `npm audit fix --force`: it puts back an electron-builder from years ago.

## Round 232: two rows in the media library

- **`MediaViews.tsx`** stands in `WorkPage` (`floating={false}`: no room for the Previous / Next buttons) with two `ToolsRow`s. Row 1: Library, This computer, Deleted (tabs), search, imports, Tools. Row 2: kinds, Select all, the picked number, Restore / Delete, sort and view. `LocalBrowser` has the same two rows for a folder.
- **`MediaNote`**: what an import or delete did floats over the bottom of the page, so no file moves under the mouse. Good news leaves after 8 seconds; an error stays until it is closed.
- **Timers & messages** and **Show control** use `WorkPage` too: their tabs stay in place. The Bible page already kept its tools in place; the layout pages (Audience, Stage, Streaming) are unchanged.

## Round 231: two rows in Presentations and Songs too

- **`SlideTools.tsx`**: Pick several, Background… (also used by a service) and one **Slides** menu, on the tools row of a presentation (`AddContentBar`) and of a song (`ToolsRow`). The rows for picking slides are gone.
- **Songs** use `WorkHeader` (title, author, everyday buttons, ⋯ with Duplicate and Delete song). The arrangements open from a button on the tools row; **Lines per slide** becomes a list where there is little room.
- **Follow**: a song keeps the selected slide in view; a presentation does so only while that slide is on the audience screen, so editing never jumps. Esc clears the picks from the tools row too.

## Round 230: two rows above the slides, and only the slides scroll

- **Playlists**: the title row of the open item is gone. `WorkHeader` shows it after the name of the service (`now`), and **Background…** moved to the tools row, with the number of picked slides on it.
- **`WorkPage.tsx`**: a fixed head and its own scroll area for the slides, used by services, presentations and songs. In the last two the head is only the name and the main tools; the pick buttons stick while the cards scroll. It starts at the top for another item and keeps the selected slide of a service in view (never the card under the mouse, so a double-click always lands).
- **Little room**: `useFit` has two more steps, the view as one menu and the key without − and + (they are in its list). Below about 200 px of width the tools still wrap.

## Round 229: the damaged library, in the operator's language

- **`libraryQuestion.ts`** asks in the language chosen in the app, kept in `language.txt` beside the library (which cannot be read then), else in the computer's. New `lib.*` texts in all 14 languages; made without native readers.

## Round 228: motion loops from the desk

- **Media › Motion loops** on the technician desk lists own, imported and built-in loops (`deskLoops.ts`, only those of the plan) as still pictures. A click shows the loop full screen, off the service order (`quickLoop`), like a photo. The server checks the plan again.

## Round 227: two sets of overlays while rehearsing

- **`OverlayController`** keeps what the screens had when Rehearsal began (`forAudience()`): timers, messages, props. What is practised (`get()`) is another set, thrown away at the end. A countdown item in a rehearsal has its own screen (`OverlayState.screen`) and does not change the settings. The countdown that starts by itself goes to both (`real`).
- **The rehearsal's clock** goes to the phone remote and the technician desk (`RemoteService.rehearsal`).

## Round 226: long slides in the service order

- **A yellow triangle** (`LongSlidesMark` in `TextFit.tsx`) on each row of the service order with slides whose words do not fit, from the same measuring as the mark on the cards. The Flow lists of the phone remote and the technician desk count them ("2 too long").

## Round 225: long words on every screen

- **"Text too long" on the phone remote and the technician desk:** `OutlineSlide.tooLong`, set in `remoteOutlineSync.ts` with `tooLongNow` (`TextFit.tsx`), so it is the very answer behind the mark on the operator's cards. The list goes out at once and a second time when all is measured. It is now only built when something it is made of has changed.
- **Second screen (Words only, Fill, Key):** `components/PlainWords.tsx` draws the words for the screen and for its editor's preview. Words that would be cut off get the largest size that fits (`largestFit` in `shared/textFit.ts`); all others keep the chosen size, as before. The other looks draw the audience screen's own picture, so its mark holds there too; extra outputs already fit their words.

## Round 224: a rehearsal with its own clock

- **Rehearsal clock:** `useRehearsalClock` (`ServiceTiming.tsx`) is a second clock, in memory only, empty at each start. The service clock panel shows it while rehearsing, and says so. It starts with the first item practised; video and countdown items are known from `cue`, because they do not play. `rehearsalText` says at the end how long it took.
- **Stage display too:** `LiveState.stageToo`, set with `live.setRehearsal(true, true)`. The stage reads `LiveEngine.stage()`; the audience, the second screen, extra outputs, OBS and the stream still read `output()`. `stageFeedSync` keeps the feed from before the rehearsal and gives it back. A practised web page is a card on the stage: it is not on the audience screen, so there is no picture of it.
- **Corrected:** stage tablets were given the picture or web page of a practised slide; a screen opened during a rehearsal got the practised messages; after a rehearsal, Next went on from what was practised (`servicePlace` in `store.ts`); Next on a practised web slide show sent its key to the page on the audience screen.

## Round 223: web slide shows follow quick presses

- **Lost first key** (a defect of Round 222): with one web presentation kept out of sight, the first key for the next one was lost now and then. `pageHasKeys` (`src/main/webControl.ts`) waits until the page itself says that it has the keyboard, at most 0.25 s, before the key is sent.
- **Quick presses:** `WebTurner.learn` (`src/main/webTurn.ts`) compares the page a press finds with the page before the last unjudged press. If its content or counter is another, that press turned the page, so the end is known at the last page. A changed picture alone is no proof, because a page may move by itself.
- **Open list:** every entry of `docs/missing-modules.md` that was marked Open is now closed, By design, in the church PC list (`docs/hardware-checklist.md`, section 9) or still Open.

## Round 222: presentation slides, and web slide shows that keep their place

- **Pick several, Duplicate and Delete** on a presentation's page work on all picked slides, each as one step for Undo (`src/shared/presSlides.ts`: `duplicatePresSlides`, `deletePresSlides`).
- **Make two slides** for a presentation slide whose words do not fit: `useLongBoxes` (`TextFit.tsx`) measures each text box alone, and `halvePresSlide` shares the words of the long ones over two slides. The cut is at an empty line, between lines, after a sentence or between words, whichever is near the middle; bold, colors and list numbers go on. The other boxes stand on both slides and do not come in again. Not offered for slides with click animations or a playing file. Also in the menu of the designer's row of slides.
- **Previous into a web presentation** shows the page that was left. The audience windows do not throw the frame away: `keptWeb.tsx` moves it out of sight with `moveBefore`, which keeps a page as it is, and moves the same frame back when the operator goes back (`back` on the `goLive` command and in `LiveState`; Previous and Back to the service set it). One page is kept, for 15 minutes, and none after live has ended. While it is out of sight its videos are paused (`holdScript`), and it gets no keys, sound or page controls (`webAside` in `src/main/webControl.ts`). `WebTurner` remembers what it had learned of the page, so Next on the last page goes on at once.
- Two web pages on one slide were left out: a second live page on every screen costs much memory and processor time, and it is rarely needed.

## Round 221: what was still open

- **Songs:** `duplicateSlides`, `deleteSlides` and `splitInHalf` (`src/shared/songOps.ts`) work on all picked slides, or cut a long one, as one step for Undo. **Pick several** (`data-pick-several`) picks with plain presses, for touch screens, on the song's page and in the song editor. After a delete, the slide that follows is selected (before, the song jumped to its first slide).
- **Tutorials:** five new ones (`10-design-slide` to `14-obs`); none goes online or puts anything on the audience screen. The step where a tutorial was left is in `localStorage` (`leurcast.tutorialsAt`); `resumeStep` and `goOnAt` choose where to go on, so that Rehearsal is on and the window of the step can be reached.
- **Media library:** Play on audience screen, and Play from a marker, open the audience screen for a video.
- **Curved words** draw every text effect. A shadow without blur is the words drawn again beside themselves (`curveShadows` in `src/shared/elementDraw.ts`), because a CSS shadow turns with each letter.
- **Stream bar:** Send to stream and Follow audience go under each other in a narrow column, so their names are never cut off.
- **Technician desk:** 5,000 music files by name instead of 500 (`DESK_MUSIC_MAX`), and a line that says when the list shows only the first 200.
- **Help:** PowerPoint import, countdown designer and performance are short steps now.

## Round 220: a red Quit button

- The question before LeurCast closes has a red **Quit LeurCast** button (`red` in `confirmAsk`). Enter still quits and Escape still cancels.

## Round 219: a countdown to a time of day stops at zero

- `msUntilTime` (`src/shared/overlays.ts`) is zero or negative for `TIME_HOLD_MS` (six hours) after the time, then counts to the next day. It uses only the clock, so all windows, phones and stream pages agree, also after a restart and past midnight.
- `countdownEnded` is the one rule for showing the end text; the app's screens use it, and the stream page (`tickCountdown` in `src/main/web/pages.ts`) follows the same one.
- A stream scene that ends with the countdown no longer looks for the jump to the next day (`checkZero`).
- The Countdown editor and countdown items say so when the chosen time has just passed (`TimePassed`).

## Round 218: the User Manual is complete

- **The last nine chapters** in `src/guide/manual` (16 to 24): sound, phones and tablets, the technician desk, OBS / vMix / Stream Deck and lights, settings, performance, backup, licence and updates, help and troubleshooting. All 24 chapters are there.
- `tests/manual.test.ts` now watches these screens too, and `LATER` is gone: every button and setting that the test finds in the operator window is in a chapter. Names that only a screen reader says are listed under `HIDDEN`; the chapters use the words that show beside the field.
- **21 new pictures** from `scripts/manual-pictures.mjs`. The addresses, people and OBS scenes in them are made up, and the script writes over keys, the Hardware ID and folders of the computer it runs on.
- **The PDF is 15 MB in place of 34 MB** (190 pages): the operator window draws the pictures as JPEG, which a PDF keeps as they are (`asJpeg` in `src/main/bookPdf.ts`).
- Fixed: the PDF’s contents and index had no page numbers since Round 217: `pdfPages` took the chapter address `streaming-and-recording` for the start of picture data.
- Fixed: on the Themes page there was no picture of the theme with the monitors in the right column (as at the start), while the text spoke of a “Preview above”. The picture is now on the page.
- Fixed: the design window of the phone remote named a page “Settings → Network”; it is the Phone, OBS and vMix tab.

## Round 217: the User Manual, Cameras and Streaming

- **Three more chapters** in `src/guide/manual`: Cameras, Streaming and recording, The picture of the stream. `tests/manual.test.ts` now also watches their screens. The switches for phones, OBS and vMix, SRT and the Control API are in the same source file; the test lists them under `LATER`, for their own chapter.
- **Ten new pictures** from `scripts/manual-pictures.mjs`. The camera in them is a short film that the script draws itself (someone at a pulpit); no real camera, stream key or account is used.
- Fixed: hints pointed to “Settings › Camera” and “Settings › Streaming”. These pages are in More › Macros, audio, streaming; the hints, the Technician Desk and the System page now say Camera tab and Streaming tab.
- Fixed: the scenes window named a button “Stop scene” (it is Stop), and a “Countdown window” (it is the countdown editor).
- Fixed: Help called the setting “Change the quality by itself to match the internet” by an old name, in two articles.

## Round 216: the User Manual, Screens, Timers and Countdowns

- **Three more chapters** in `src/guide/manual`: Screens and stage, Timers and messages, Countdowns. `tests/manual.test.ts` now also watches their screens.
- **Fifteen new pictures** from `scripts/manual-pictures.mjs`, with practice timers, messages, props and scheduled actions made by the script.
- Fixed: Identify said “5 seconds”, but the name shows for 2.5 (`ScreenPanel.tsx`).
- Fixed: the audience layout editor labelled lower thirds, scoreboards and announcement loops “Clock prop”, and pointed to “Audience display → Props”, which does not exist; they are under Timers & messages (`AudienceEditor.tsx`).
- Fixed: after closing the audience screen, LeurCast could still count it as open (23 of 249 closes in a test under load), and then Go Live did not open it. Closing the audience, stage, second screen or an extra output now answers when the window is really gone (`closeAndWait` in `src/main/windows.ts`).
- Fixed: two Help articles used old button names, and said that the OBS page shows only the plain countdown; it shows the countdown design too.

## Round 215: the User Manual, Media library and Live control

- **Two more chapters** in `src/guide/manual`: Media library and Live control. `tests/manual.test.ts` now also watches their screens.
- **Ten new pictures** from `scripts/manual-pictures.mjs`. The practice pictures, video and sound are made by the script itself; the web page in the picture is its own practice page, so nothing is fetched from the internet.
- **Macro steps in plain words** (`describeAction` in `src/shared/macros.ts`): “Audio: fade out”, “Clear everything”, “Transition: Dissolve” in place of the names used in the code.
- Fixed: Motion loops, opened from the Media library, marked a loop as “In use” that was only being looked at (`BackgroundPicker.tsx`).
- Fixed: a Help article said “More tools” for the button **Tools** in the Media library.

## Round 214: the User Manual, Presentations and Bible

- **Three more chapters** in `src/guide/manual`: Presentations, The slide designer, Bible. `tests/manual.test.ts` now also watches their screens, among them all panels of the slide designer.
- **Help search**: the part that explains a button or setting with exactly the typed name comes first (`findInBook` in `src/shared/book.ts`).
- **Sixteen new pictures** from `scripts/manual-pictures.mjs`, with a practice presentation. Taking some again: `npm run manual:pictures -- designer bible`.
- Fixed: All, Old Testament and New Testament on the Bible page ran over each other when the window was narrow; they now go on over a second line (`ScriptureBrowser.tsx`).

## Round 213: the User Manual, first four chapters

- **Manual** (tab in Help, help menu, Help search): The LeurCast window, Songs, The song editor, Services. One text file each in `src/guide/manual`, with tables (`= Name | what it does | at the start`) and pictures. How to write one: `src/guide/README.md`.
- **One reader for both books** (`BookView.tsx`, `src/shared/book.ts`): the handbook and the manual share the page, the PDF, the search and Show me.
- **PDF** (`book:export`, `src/main/bookPdf.ts`): contents and index with page numbers. The book is laid out twice; the first time tells on which page each part starts. A book with pictures goes through a temporary file, removed afterwards.
- **Pictures come from the app**: `npm run build`, then `npm run manual:pictures`. It uses an empty library with practice songs, never your own.
- **`tests/manual.test.ts`** reads the screens a chapter covers and names every button and setting the manual does not explain, every name that is no longer in the app, and missing or unused pictures.

## Round 212: guided tutorials

- **Tutorials** (tab in Help, help menu, end of the tour, **Practise this** on articles, `{try:…}` in the handbook): nine lessons in `src/guide/tutorials`, one text file each. How to write one: `src/guide/README.md`.
- **The card** (`TutorialCard.tsx`): a frame around the part, and a card that keeps out of its way. It looks at the app about eight times a second, only while a tutorial runs, and goes on when the step is done. It never presses anything, and takes no keys and no focus. When the part is not there it says why, and can open the page.
- **What it can point at and notice** is one table in `src/shared/tutorials.ts`; `tests/tutorials.test.ts` fails when a text names something that is not in it, or puts something live outside Rehearsal.
- Fixed: what was put up in Rehearsal (messages, props, the countdown) appeared on the projector when Rehearsal ended (`afterRehearsal`). A countdown that the service started by itself stays.
- Fixed: Space and own keys for Next and Previous did nothing since Round 130 (`plainStep`). Clicker keys are as they were.

## Round 211: the Live Event Operator Handbook

- **Handbook** (`HandbookView.tsx`, tab Handbook in Help, and in the help menu): nine chapters from preparing to shutting down, with checklists, Show me and links to help topics. Ticks are kept for one day. The Help search finds its headings too.
- **PDF** (`handbook:export`, `handbookHtml`): all of it with a cover, or one chapter. A4, no scripts, page numbers.
- **All words are now in plain text files** in `src/guide`: the handbook and the 187 help topics (they were in `help.ts`). How to write them: `src/guide/README.md`.
- **Names are filled in by the app**: `{key:next}` is the key set on that computer, `{ui:ctl.goLive}` a button in the app's language, `{at:settings:audio}` a page, `{show:…}` a Show me button, `{read:…}` a link. They follow every later change.
- **`tests/guide.test.ts`** compares the words with the app: a button in `**…**` that is no longer in the program, an unknown key, page or topic fails with the name of the file.
- Fixed on the way: failed checks on the Streaming page were green; the tips for the next and previous service item named the old keys; Show me for the right column did not work from the Bible page.

## Round 210: the Help Center

- **Help opens at the screen you are on**: a ? beside More, in Settings and in every editor, and the ? key. That screen's topics come first, then all 187 in 14 groups. Over an editor or Settings, Help opens on top and nothing is closed (`HelpPanel.tsx`, `helpStore.ts`).
- **Show me** (`HelpPointer.tsx`): opens the screen a topic is about and puts a frame around the part. It never presses a button and sends nothing live; clicks go through the frame, and it ends with a click anywhere or Escape. When the part does not show (no song open, for example), the card says what to do first. Four topics about no particular place have no Show me.
- **Search** (`findHelp` in `src/shared/helpCenter.ts`): forgives spelling and says what it searched for, leaves out small words, understands common Tagalog words, and offers the closest topics when none has every word. The articles themselves are in English.
- Groups, places and the topics of each screen are one table in `helpCenter.ts`; `tests/round210.test.ts` fails when a topic is missing from it. The handbook and the manual can use the same table.
- **Help text corrected**: names of older menus (Settings > Displays & Output, "the library on the left") are now the present ones, and round numbers are gone.

## Round 209: ready-made messages on the phone and the desk, and several slides at once in the song editor

- **Ready-made messages** (`readyMessages`): under Announce on screen on the phone remote and the technician desk, for the stage, the audience screen or both. They are sent only to devices that may announce (`WebServer.quickFor`); a changed list arrives by itself.
- **Large or flashing** from there too: `look` in `QuickRequest`, checked in `parseQuickRequest`. It is left out for the audience alone and for a full screen.
- **Several slides in the song editor** (`SongStudio.tsx`): Ctrl+Click, Shift+Click, then the grip or its arrow keys move them all in one step (one Undo). Slides let go on themselves stay. Escape ends picking first, then closes the editor.
- **Icon colours:** seven rules named classes that the icons do not have, two named icons that do not exist. `tests/round209.test.ts` now checks every name.

## Round 208: slides move in the song editor, and the technician desk shows what the audience sees

- **Drag slides in the song editor** (`SongStudio.tsx`): by the grip, with mouse, pen or finger; the line shows the place and names the section. The list scrolls near its ends, Escape cancels, the arrow keys on the grip do the same. `placeAt` and `stepSlide` in `src/shared/songOps.ts` decide; one move is one Undo.
- **Delete icons are red** in every icon colour setting. The old rule named a class the icon does not have. On a red or accent-coloured button the icon keeps the button's text colour.
- **Web pages on the desk** (Q208-01): the monitor (`/output?…&desk=1`) and the live slide card show the audience screen's own picture of the page (`/api/stage/web.jpg` with the desk's sign-in), at most about 4 a second while only desks look.
- **Videos on the desk** (Q208-02): the monitor plays a small muted copy (`/media/ID?small=1`, desks only) in step with the audience. Before, it showed the poster, taken 1 second in. Posters now skip pictures of one plain colour (`src/shared/plainPicture.ts`); an old plain one is made again when it is next needed.
- **Camera pictures** (Q208-04): 66 ms apart for a desk (33 ms for one camera without a stream) instead of 200, and sent after 8 ms instead of 40. `wallPace` slows down when pictures are not fetched. While streaming, the stream's page rests at least twice as long as the pictures took. Phones and the operator's panel stay at 5 a second.
- **Music library on the desk** (Q208-03): 8 pixels under the search box, and both headings on one line.

## Round 207: a warning for slides with too much text, and the memory question answered

- **"Text too long"** (Q206-05): `TextFitMeter` in `src/renderer/src/operator/TextFit.tsx` draws each slide's words once, out of sight, with the audience screen's own renderer and words area, and measures the lines; `src/shared/textFit.ts` decides. Six slides at a time, and the answer is kept until the words, the style or the layout change. The mark is on slide cards and lists; the editors say what to do. Text is never made smaller by itself.
- **Song search** (`listSongs`): every typed word must be in the title, author, tags or lyrics, in any order; songs with the exact words come first, and chords inside words do not get in the way.
- **Memory of the audience window** (Q206-08): the rise came from the network recorder of the test tool, which LeurCast never uses. No code was changed. The measurements are in `docs/qa-defects.md`.

## Round 206: ready-made messages, attention on the stage, and a full quality check

- **Ready-made messages** (`readyMessages` in the settings, `ReadyMessages` in `ScreenMessage.tsx`): a row in Chat, one click to the stage, the audience screen or both. Edit changes the list, one message on each line (up to 20).
- **Large or flashing on the stage** (`MessageDef.attention`): such a message lies over every stage layout, also one without a message box, in the stage window and on tablets. `stageMessages` and `ATTENTION_BOX` in `src/shared/stage.ts` decide for both. It changes colour once a second, its words never go away, and a screen set to less motion does not flash. The audience always gets the ordinary strip.
- **Quality check** of the whole app: `docs/QA-REPORT-ROUND-206.md` and the lasting defect register `docs/qa-defects.md`. The fixes are in a commit of their own.
- **Fixes from that check:** Next presses that arrive together (`onTheWay` in `store.ts`), presentations up to 500 slides (`MAX_PRESENTATION_SLIDES`), one-chapter books (`ONE_CHAPTER_BOOKS`), presentations in "Used in", a video error that stays visible (`mediaReducer.ts`), and a steady upload speed (`sentKbps`).

## Round 205: messages from the operator to the screens

- **Why the operator could not send one from Chat:** the list drew To audience and To stage only beside messages from phones. The operator's way was Timers › Quick overlay, which nobody looks for in the chat.
- **Chat** now has the buttons on every message and under the typing box (To audience, To stage, To both). They work with the phone remote off. `ScreenMessage.tsx` holds the buttons, the time and the list of what is showing, for both chats and the Timers panel.
- **"Until I hide it"** (`quickSeconds: 0`) keeps an announcement; messages over 200 characters are cut with an ellipsis.
- **Phone remote and technician desk:** the planned time left of the item on screen (`RemoteService.item`), counted on the main computer's clock.

## Round 204: planned time on the stage display

- **Why TIME REMAINING showed the time of day:** a Timer box with no timer chosen shows the first timer of Timers & messages, which was a clock there. The planned time of an item was only used by the service clock beside the service order; the stage never got it.
- **Now** the stage feed carries the plan of the item on screen (`StageFeed.plan`: planned, spent, since when), and `stageTimerText` in `src/shared/stage.ts` decides for the stage window and the tablets alike: a timer chosen for the box; else the planned time left (unless the first timer was started by hand); else the first timer. A clock is not shown in a box that says TIME REMAINING.
- **Which timer** in the stage editor also offers "Planned time of the item on screen" (`PLAN_TIMER`).
- **Service clock:** a video item is timed too, and an item already on screen starts counting when the clock is started by hand.

## Round 203: a check for system faults (full drive, damaged library, wrong clock)

- **Damaged library (`src/main/libraryStart.ts`):** LeurCast ran without a window and without a word. It now checks the file at the start (`quick_check`, about 30 ms for 30 MB) and asks: the newest automatic backup, another backup, an empty library, or quit. The damaged file is only renamed ("library damaged DATE.db"). Files in the media folder that the new library does not know are listed again (`adoptFiles`); automatic backups now carry the names of all media, also without the files.
- **Backups (`writeBackupFile`) and media copies (`copyWithHash`)** go through one `pipeline`. A full or unplugged drive made a backup wait forever, with every later automatic backup behind it; space ending in the last piece gave a cut-off file that was taken for a whole one.
- **Full drive under the library:** the failing `ROLLBACK` hid the real reason (`tx`). Errors of the main process pass once through `src/shared/plainError.ts` in the preload, without "Error invoking remote method…".
- **Clock:** file names used the UTC date (yesterday's, before 8 am in the Philippines). A last backup or cleanup dated in the future no longer blocks the next one.
- **Small window, large interface:** Black screen stays in view while the bottom bar scrolls; at the last step the top bar leaves out its search, the version and Undo/Redo (Ctrl+Z and Ctrl+Shift+Z still work).
- **Checked without a fault:** wrong values into every operator call and setting, about 2,100 random clicks, wrong requests to the phone and desk server, damaged files at every import, a hard stop while saving, backup and restore into a new library, songs and services deleted while live, a crashed audience window.

## Round 202: publishing without a collision; more words translated

- **"422 Published releases must have a valid tag":** electron-builder uploads the installer and its blockmap at the same moment, and each made the release `v0.9.8`; GitHub refused the second. (`PublishManager.getOrCreatePublisher` waits before it remembers the publisher, so two are made.) The tag was pushed as well, so the Release workflow published 0.9.8 completely a few minutes later; its installer and `latest.yml` were compared and match.
- **`scripts/publish-release.mjs`** replaces that upload in `npm run release` and in the Release workflow: a draft, one file after the other, `latest.yml` last, then shown. It finishes a half release, tries again after a broken upload, checks the installer against `latest.yml` first, and never replaces a published installer with another.
- **How to release:** raise the version, commit, push, push the tag `vX.Y.Z`. That is all: GitHub tests, builds and publishes, and no token is needed on the computer. `npm run release` now stops when it sees that tag (`$env:RELEASE_HERE = "1"` overrides it, for when the workflow failed).
- **Release notes** come from What's New (`scripts/release-notes.mjs`). A `build/release-notes.md` kept by hand is no longer read.
- **Translations:** 18 more texts (`ui.*` in `src/shared/i18n`), among them the hints that name a button.
- **Top bar:** in a small window at 125% and more, the playlist chooser covered the screen buttons. It now leaves the bar when nothing else can shrink; the Playlists page has the same list.

## Round 201: a look before the installer is built; camera pictures on the phone

- **`npm run release` stopped after the whole build** because no GitHub token was set (`GH_TOKEN`), and **the installer was not complete**: `@mediapipe/tasks-vision` was not installed on that computer, which electron-builder only notes ("file source doesn't exist"). The lip sync check of a video file and Cut out the person need it.
- **`scripts/release-check.mjs`** runs first in `npm run dist` and `npm run release`: every package in the version of `package-lock.json`, every file of `extraResources`; for a release also the token (GitHub accepts it, it can see the releases repository) and that the version is not published yet. It says what to do. Without internet the token is only looked for. `scripts/check-packaged.mjs` looks for the same files in the finished app.
- **To release**, one of the two: push a tag `vX.Y.Z` (GitHub builds, checks and publishes; needs the secret `RELEASES_TOKEN`), or `npm run release` on Windows with `GH_TOKEN` set in that window. Not both for one version.
- **Phone remote:** Camera on the stream › Show the camera pictures (`GET /api/cameras`, the desk's `CameraWall`, a phone's sign-in, permission `camera`, setting `network.deskPictures`). Off until asked for on that phone; asked only while that part is in view.
- `src/main/visionFiles.ts`: a clear message when the face files are missing.

## Round 200: camera pictures for the operator; a test that failed on a busy computer

- **Camera pictures (`CameraPictures.tsx`):** the operator's Camera panel can show what the technician desk shows, from the same `CameraWall` (IPC `cameraWall:shots`, operator window only). Off until asked for (`ui.cameraPictures`); closing the panel or hiding the pictures lets go of the cameras a few seconds later.
- **The failing check on GitHub (`tests/round148.test.ts`):** "no step of a whole check takes long" measured single steps with the clock, and a busy computer can pause the process inside any of them (52 ms instead of the 40 allowed). Each step now counts with its shortest time of three runs; the limit is the same. The longest step was real, though: all pictures were prepared at once. `probeFramesSteps` pauses there too, so a lip sync check gives way to the OBS/vMix feed from its first moment.
- `vitest.config.ts` is now `vitest.config.mts`: no more warning about the coming default of Vite.
- **Slide designer:** one side panel at a time when the slide would have less than 360 px (`noRoomForBoth`). **Arabic:** `unicode-bidi: plaintext` on cut-off names.

## Round 199: text, lengths and buttons

Every page, Settings page, menu and editor was opened with very long names (a 110-letter title, a 49-letter word without spaces) and checked for cut-off words, faint words, and controls that overlap, leave their card or leave the window: 1100x680 to 1440x900, 100 to 160% scale, dark and Daylight, eight languages; the phone remote (360 and 768 wide), the technician desk (360, 768, 1280) and the stage tablet.

- **Readable words:** `accentInk` (the accent as words, at least 4.5:1 on cards and tints) is what `text-preview` uses; white words on red use `--c-live-fill`. Tags, Pro and Save badges, section badges and the phone's green and red buttons follow the same rule.
- **Classes that did not do what they said:** `*-accent` did not exist (the picked OBS and vMix step was white on nothing), `text-base` is a colour here and not a size, and `bg-raised` won from `bg-preview` on the same button.
- **`autoTitle.ts`:** one listener for the window gives cut-off names and icon-only buttons a tip.
- **Right to left:** `rowOverflows` looked only at the right edge, so in Arabic no bar ever became compact and Black screen and Settings were outside the window. Menus and column edges use start/end; `Stage` (every slide preview) is left to right like the real screen.
- **Small windows:** slide toolbar, song slide header, designer bottom bar, Settings rows, What's New, quick stage messages, desk header and stage timers wrap or shorten instead of running out.

## Round 198: live cameras on the technician desk; Framed with notes

**Live cameras (`src/main/cameraWall.ts`, `src/shared/cameraWall.ts`, `src/renderer/src/cameraWall.ts`)**

- Technician desk › Cameras shows a small live picture (480 wide, about 5 a second) of each named camera. Tap one to choose it; Full on stream also sets the stream to that camera alone. The buttons stay behind Hide pictures.
- Windows gives a camera to one program at a time, and the stream is drawn by a process of its own. So cameras the stream has give their picture from the stream page (`window.lcCams`, messages `q`/`Q`), and only the others are opened by LeurCast, in a hidden window that exists only while a desk looks.
- The stream comes first: when it is to show a camera the hidden window has, the output pages keep their settings until that camera is let go (`CameraWall.forStream`), at most 1.5 s. If a page still finds a camera in use, every camera is let go for 15 s.
- Cameras are opened at the size set in LeurCast and made small afterwards. Chromium keeps the size of whoever opens a camera first: a small preview would have made the audience screen's camera small too (measured: 640x480 instead of 1920x1080).
- One question for all cameras (`GET /api/desk/cameras`), answered when there is a newer picture; needs a paired desk and the camera permission. `network.deskPictures: false` turns it off.
- Measured here with three 720p test cameras: 0.3 to 0.5 of one processor core while a desk looks, nothing otherwise; the stream's own drawing did not change.

**Framed with notes (`builtin:framed-notes`)**

- Framed, with the notes of the live slide beside the next slide. Without notes the box is left out and Next has its full width; the other boxes never move (`stageBoxes`, element setting `hideEmpty`, also for your own layouts). Stage window and tablets.
- Auto uses it for PowerPoint, web slides, presentations and pictures. Choices that stood on Framed since round 197 follow; Framed chosen from now on stays.

## Round 197: Auto stage layout by content

- **Before:** Auto only knew where the live slide came from (Songs, a PowerPoint file, another presentation, the rest). A web link in a service is a presentation of one slide, so Canva and YouTube were both a "slide deck" and got the speaker-notes layout; pictures, videos and loops were "the rest" and got the lyrics layout.
- **Now** (`src/shared/stageAuto.ts` `slideContent`, `stageKindOf`): a playing video first, then songs, then what is on the slide (web slides, other website, video, picture, motion loop), then where it came from.

| On screen | Layout |
|---|---|
| PowerPoint, Canva and other web slides, other presentations, pictures | Framed |
| Videos, websites (YouTube, Vimeo and others), motion loops | Large |
| Songs, Bible, text, countdown, camera | Lyrics, as before |

- Words over a picture, video or loop stay text. A picture or video box counts when it covers at least half of the slide, or when there are no words. One deck keeps one layout, except for a web page, video or loop in it.
- Each of the nine kinds has its own choice under Stage layout. Saved choices from before are kept; only the old standard for PowerPoint and presentations becomes Framed (`stageAutoFull`). The same goes for backups.
- The line under the stage buttons says what Auto sees ("Web slides → Framed"), and the layout on the stage is always among the buttons.
- The stage display never drew motion loops; it now shows a still of them, also in Next slide. A stage tablet names them. A coming web page is named in Next slide.
- Stage tablets: a picture no longer covers the frame and caption after the layout changed.

## Round 196: Next goes on after the last page of a web presentation

- While a web slide show was live, every Next and Previous (keyboard, clicker, phone, Control API) went to the page, also when it had no further page. The clicker seemed dead at the end. Now LeurCast looks whether the page on the audience screen turned, and **goes on to the next slide by itself** when it is at its last page; Previous on the first page goes back (`src/shared/webTurn.ts`, `src/main/webTurn.ts`, `store.ts` `leaveWeb`).
- How it knows: the page's picture on the audience screen, the words and pictures on it, and its own counter ("3 / 10") once that has moved with a turn. The key is sent at once, so turning is as quick as before; the end is known about a second after the press (half a second with a counter).
- It does not leave too early: animations inside a page play first, a press within three seconds of going live or while pictures load never leaves, and of several quick presses only the last is judged. When it cannot be sure (a last page that moves all the time, a design of one page, no audience screen open) it says so, and one more press goes on (two more on a page that has moved all the time from the start).
- Next item (Ctrl+Page Down) still leaves the web page at any time.

## Round 195: the stage follows the web page

- A web page on a slide (a presentation made online, for example) showed only its first page on the stage display. The stage window and stage tablets each loaded **their own copy** of the page, and turning pages only reached the audience screen's copy. They now show a **live picture of the page on the audience screen**, so they are always on the same page, whether it was turned with the controls under Live, the phone, a clicker or a mouse on the audience screen (`src/main/webPictures.ts`, `components/WebPicture.tsx`).
- The stage window: the Current, Chords, Full song and Live screen boxes. Stage tablets: the same boxes, the Live screen box included. The page's sound no longer plays a second time from the stage window.
- **Extra outputs** show the web page too (they left it out before). Live cameras still stay on the audience screen.
- One capture of the audience window serves the stage, tablets, extra outputs and the stream. It runs only while something shows the page, and about four times a second while the page stands still. The stream's picture and rate are unchanged.
- While no audience screen is open there is nothing to follow: the stage loads the page itself, as before, and extra outputs show a card with the site's name.

## Round 194: old words leave with the transition
- **Audience screen:** with Crossfade, Wipe, Cover, Drop and Circle the old words now go as the new slide arrives. Before, they stayed whole until the transition ended and then vanished (`words` in `transitionAnimations`, `src/shared/animation.ts`). The stream page already looked right and is unchanged.
- Tests: `tests/round194.test.ts`; each transition compared between the audience window and the stream page, early and late, with the same and with a new background. Not tried on Windows.

## Round 193: more designs, elements, styles and animations
- **Designs:** 53 more ready slides (88 in all) and new groups for Christmas, Easter, baptism and communion, and children and youth (`src/shared/designsMore.ts`, helpers in `designParts.ts`). All drawn for LeurCast; Bible words are from the World English Bible and the King James Version.
- **Elements:** 45 more shapes, 9 more lines (wavy, zigzag, double, dash and dot), 14 more picture frames, 41 more ready blocks and 186 more icons. Buttons at the top show one kind at a time; the search looks through all of them.
- **Styles:** 12 **Looks** change colours, fonts and the heading's effect in one press. 14 more sets of colours, 10 more pairs of fonts, 10 more backgrounds and 5 more letter effects (glow, block, long shadow, sticker, pressed). Words on a card or label stay readable when the colours change (`readable` in `slideEdit.ts`).
- **Animate:** 16 more ways to arrive, 13 to leave, 9 repeating attention effects, 5 paths, 11 one-press sets and 8 slide transitions, the same on the audience screen and the stream page.
- **A slide holds up to 60 objects.** The designer now says so when you add one more; before, the slide could no longer be saved.
- Tests: `tests/round193.test.ts`; every new effect compared between the audience window and the stream page in the built app. Not tried on Windows.

## Round 192: every editor at the slide designer's size
- **One size for every editor window:** songs, countdown, countdown designer, audience layout, stage layout, second screen, extra outputs and the phone remote design open at the size of the slide designer (`EditorShell`, which no longer has a second size).
- **The picture takes the room there is** (`.fit-room` and `.fit-box` in `index.css`): as large as the window allows in its own shape, and whole. The side columns take a share of the window, so a large interface scale leaves room for it. At the smallest window (1100 x 680) with a 125% interface scale, the song editor's picture still needs a short scroll.
- **Stage layout editor:** the sample words are back. The sample video used for "Video time" was hiding them since Round 190. A built-in layout no longer shows a row of Add buttons that cannot be pressed.
- **Extra outputs can open when LeurCast starts** (`atStart`, a tick for each output), only when more than one display is connected.
- **The turned frame around objects at different angles is remembered** after a restart, on this computer.
- Tests: `tests/round192.test.ts`; each editor measured in the built app at three window sizes, at 100% and 125%. Not tried on Windows or with real extra displays.

## Round 191: handles that turn with everything you pick
- **Turn handle at the bottom** for one object and for several, on the object's own bottom side at every angle. If it cannot be reached there, it goes to the right side, then left, then top (`turnHandle` in `src/shared/slideEdit.ts`). It used to jump to the top near the bottom of the slide.
- **The frame around several objects turns with them** (`commonTurn`, `frameOf`), and `scaleMany` resizes along the turned sides with the opposite side staying where it is. Objects at a slant to the frame cannot be stretched one way without becoming skewed, so such a selection keeps its proportions.
- **Handles never cover each other:** an object too small for eight handles has them further out. The row of quick buttons and the size label keep off them.
- Tests: `tests/round191.test.ts`; checked in the built app with text, line, picture, icon, camera and shape, alone and together.

## Round 190: extra outputs, a stage that follows, larger compared Bibles, Find lyrics without ads
- **Extra outputs (Pro, `extraOutputs`).** Up to four windows beyond the audience, stage and second screen (`src/shared/extraOutputs.ts`, `windows.ts`, `audience/ExtraOutput.tsx`, `operator/ExtraOutputsEditor.tsx`). Own shape, text place, width and size, background, messages and videos. "Exact pixels" is a frameless window at its own pixels, so several walls can share an LED processor's display. They never take the operator's display or one in use; an automatic audience, stage or second screen leaves a wall's chosen display alone while another is free.
- **Find lyrics.** `src/shared/adRules.ts`: requests to known advertising networks are not made and marked advertising is hidden, only in the lyrics browser, with a switch. Opening a result reads the song at once (with a switch); the check window still comes before anything is saved. Nothing is done against pages that refuse or ask for ads.
- **Smarter stage.** `src/shared/stageAuto.ts`: a layout per kind of content, `stageLayoutId: 'auto'` from phone, desk and macros. New layouts "Full song in two columns" and "Slides and PowerPoint with speaker notes", in the app and on tablets.
- **Compared Bibles.** `src/shared/compareFit.ts` works out the largest text size for two to four versions, side by side or stacked.
- **Text slides in the designer.** `designTextSlide` turns a playlist text slide into a designed slide in the same place, with its notes, time, hotkey and cue.
- Tests: `tests/round190.test.ts`. Checked in the built app with stand-in web pages and simulated displays; not on a real LED wall, on Windows or with the live search engines.

## Round 189: Nothing quietly left out

- **Fixed: Songs showed only the first 1,000 songs**, without saying so. The others could be found only by searching. Now every song is listed, in Songs and in Add songs. Only the rows in view are drawn.
- **Deleted songs** can be picked (Ctrl+Click, Shift+Click or Select all) and restored or deleted permanently together. It was one song at a time.
- **Quick show on the phone and the desk** finds any photo or video by name. Only the newest 120 could be reached; the pages now say how many there are.
- **Presentations** were listed up to 500 and are now all listed. **Media files** come in up to 5,000 at a time (500 before, the others were dropped without a word). A photo slideshow says which photos did not fit in its 300 slides.
- **Faster saving in a big library.** Each time a song was saved, the database read every slide of every song. A small database update (an index) ends that; nothing in your library changes.

## Round 188: Big song libraries

- **Fixed: a whole library could be saved but not imported.** The import stopped at 5 MB, 500 songs or 200 files. LeurCast's own song file may now be 64 MB, and one import takes 5,000 songs or files.
- **Fixed: checking for songs you already have held up the controls**, longer with every song in the library. The library is now read once for a whole import, restore or playlist instead of once for each song.
- **Song files add arrangements to songs you already have**, as backups and playlists do since Round 187. In the review window it is one tick; Settings › Backup & import does it by itself.
- **Importing a playlist** says which arrangements or items were left out, and why. Before, the window simply closed.
- **Fixed: a replaced video stayed the old one** under a countdown design on the stream, the feed and recordings, until the stream was started again.

## Round 187: Songs for the musicians, and arrangements that travel

- **Save songs as ChordPro** (`.cho`), one song or the whole library, for the chord apps musicians use. Chords, part names, slides, key, author, copyright, CCLI number and tags are in the file and come back when it is imported. ChordPro has no place for a second language, backgrounds or arrangements; LeurCast says so when a translation is left out.
- **Arrangements are added to songs you already have** when a backup or playlist holds the same song. Yours are never changed; one with the same name but another order comes in as "Short (2)". A service in the file keeps the arrangement chosen for it. One that uses parts your song does not have is left out, and a restored backup tells you which.
- **Fixed:** importing some ChordPro files said that chords were put into the words when nothing had been changed.

## Round 186: Quieter start

- **Fixed:** the terminal showed "MaxListenersExceededWarning: 11 will-quit listeners" when LeurCast started. Nothing was leaking: every part of the app had its own closing step. They now run from one place, in the same order, and one that fails no longer stops the others.
- **Good to know:** "handshake failed" and "Failed to load URL" lines while a lyrics page is open come from adverts on that page.

## Round 185: Settings stay in place, and backups are complete

- **Fixed: macro cues moved to other slides.** Adding, removing or moving a slide in a song or presentation could move its macro cues to a neighbouring slide, or lose them. A cue now stays with its own slide, also after Undo.
- **Fixed: one cue for all text slides.** A cue on a text slide or media file in a service ran on every text slide or media file, and a Bible slide shared its cue with other passages. Each now has its own. A cue set on one of these earlier is kept only if there is a single slide it can belong to; otherwise set it again.
- **Fixed: deleted items passed on their settings.** A new service item could take over the timeline of one just deleted, and a new service the start time of one deleted for good.
- **Copying a service** (or making one from a template) now copies the timelines and the cues of its items.
- **Song files (JSON), playlist files and backups** now keep song arrangements. Song files also keep built-in motion loops as backgrounds.
- **Backups** also keep the named points in videos and sound, the order you gave services and presentations, and which pictures belong to imported slides, so these no longer turn up in the media library.
- **Restoring settings on another computer.** Music playlists, stream layouts and scenes, camera backgrounds, countdown designs, the Bible look, slideshow props, the default theme, timelines, cues, start times and scheduled items point at the right file, slide or service there. What cannot be found is left out and the result says so. Before, they could show another file or presentation.
- **Good to know:** backups made before this round do not contain song arrangements. Make a new one after updating. Older backups can still be restored.

## Round 184: Check songs, and chords in song files

- **Check songs** (Songs, the list button next to Deleted) looks through the whole library for lines the audience would read as words: chords above the words, "(Repeat Chorus)", and parts left empty although their words are in the song. It shows every slide now and afterwards. Only the songs you tick are corrected, after a question, and **Put them back** undoes it until LeurCast is closed. Backgrounds, text style, notes and arrangements stay. A song edited in the meantime is left alone.
- **Song files** get the same care as web pages: chord lines go over the right letters, and a part that is only named again gets its words. The import review says what was done.
- **ChordPro files** (`.cho`, `.chordpro`, `.chopro`, `.crd`, and `.txt` or `.pro` files written that way) can be imported with title, author, key, copyright, CCLI number and parts. Guitar tabs are left out.
- **German and Do-Re-Mi chords** (H7, Fis, Sol, Lam) are understood and kept as B7, F#, G and Am. B means B flat only in a song where an H or a Fis shows it is written the German way. "La la la" and "Do Re Mi" stay words.
- **Pages with a box for every word** and its chord on top now come in line by line.
- **Good to know:** when a correction changes the number of slides of a song, a slide order made for one service starts again, as with any edit of the song.

## Round 183: Chords and repeats in imported songs

- **Chords from a page or a pasted chord sheet.** Chords in a line above the words, or inside them, are put over the right letters and kept the way LeurCast keeps them: the musicians see them on the stage screen, the audience does not. Untick **Keep the chords** to leave them out. Presentations never get them.
- **New song and the Lyrics text tab** notice pasted chord lines too and offer to put them into the words.
- **Parts that come again.** Where a page only says "[Chorus]" or "(Repeat Chorus)", **Write them out** fills in the words. A part without any words makes no blank slide, and the window names it.
- **Corrected words are safe.** Escape, a click beside the import window or Cancel asks first when you changed something.
- **Fixed:** "Chorus x2" was imported as a line to sing. It is now the name of the part.

## Round 182: Import a song from the web, and free buttons around the slide

- **Import this song** in Songs → Search online lyrics. Search, open a result, press the button (or press it on the results and then press the result you want). LeurCast finds the words on that page, leaves menus and other site text out, and opens them for checking. Three small steps at the top of the panel show where you are.
- **The import window** has the words on the left, free to edit, and the finished slides on the right. Choose the most lines on a slide, text size, alignment, line spacing, place on the slide and look; the slides change at once. Lines that belong together stay together, and one line is not left alone where that can be avoided.
- **Import as** a new song, a new presentation, slides added to a presentation, or the words of the open song. Nothing is replaced without a question, and a song you already have is reported first.
- **Honest about gaps.** The source is shown and kept with the song. If a part looks folded away, cut off or shortened ("repeat chorus"), the window says so. Pages that do not allow copying are left alone; you can paste or type the words instead. Before importing from a page you confirm that your church may use the song.
- **Fixed:** on the Presentations page an object larger than the slide lay, unseen, over the buttons around it and took their clicks. Its handles now wait at the edge of the slide.
- **Fixed:** pressing Enter on an object in the slide editor, to pick it or edit its text, also put the slide live.
- **Fixed:** wide windows ran off the side of a small app window, and tall ones off the bottom when Interface scale is above 100 %.

## Round 181: Online lyrics, and animations you can see first

- **Songs → Search online lyrics.** Google's own results page (or Bing or DuckDuckGo) in a panel beside the songs. Google refuses to be put in a frame, so the panel is a browser view of its own (`src/main/lyricsBrowser.ts`): nothing is scraped, no page is changed, no search API or key is needed. It has its own cookies, no access to LeurCast, no permissions, downloads, pop-ups or sound, and it is closed with the panel.
- **From page to song.** Select the words, press **Use selected text** (or paste copied text), check title, author and sections, then create the song or, after a question, replace the words of the open one.
- **Animate shows effects live** on the picked object in the slide designer: pointing, choosing and every setting plays it at once, with Replay, Cancel and Apply. The root cause of "nothing happens" was the rule that reduces window animations, which also stopped the designer's preview; Light mode and the automatic performance engine switch it on.
- **Also fixed:** objects that leave on a click missing while editing, grown objects drawn too large, settings for several objects flattening their effects, a hidden wait on exits changed to a click, and curved paths that stopped at every point (designer, audience and stream alike).
- **New:** Move paths in the Animate panel, drawn and dragged on the slide.

## Round 180: The designer checked, and cameras that stay on

- Tour: measurements are divided by the interface scale (`pageZoom()`), so the frame sits on the part it describes.
- Ctrl+A: `allObjects` in `src/shared/slideEdit.ts`, `picksAll` in `SlideCanvas.tsx`; with objects picked, the arrows belong to the slide being edited, Page Up / Page Down to the live slides.
- Cutting out a person: `src/main/cutOut.ts` runs a small model (`resources/lips/selfie_segmenter.tflite`, Apache 2.0) in a hidden window without internet access; `src/shared/cutOut.ts` moves the cut onto the edges of the picture. It needs a working graphics driver (WebGL 2).
- My designs can be saved to and opened from a `.shepbackup` file.
- Stream page: a camera that does not open leaves the one before it on the stream; a camera placed on a slide shows while no audience or second screen has it (`slideCamera`, `objCams`); letters are sized as on the audience screen (`textPx`).

## Round 179: The new slide designer

- What was there, what was missing, the bugs found, the limits and the structure: [docs/slide-editor-round179.md](docs/slide-editor-round179.md).
- One drawing of objects for every screen (`src/shared/elementDraw.ts`), one timeline of effects (`makeTimeline` in `src/shared/animation.ts`): the audience, stage, previews, stream page and designer use the same code.
- Editing is plain functions on a list of objects (`src/shared/slideEdit.ts`), tested without a screen; the designs are data (`src/shared/designLibrary.ts`).
- The designer is in `src/renderer/src/operator/design/`, started by `SlideDesigner.tsx`.
- Stream page: clicks move the objects of the slide that is up, a slide's own transition is used, and `bg=transparent` is clear.
- Icons: Lucide (ISC). Designs, shapes and backgrounds are LeurCast's own.

## Round 178: Lip sync, and a check of the whole app

- One timeline for everything that is sent (`src/shared/liveSync.ts`): LeurCast's own sound begins on it when the microphone's did, the picture's place no longer follows the waiting sound, and the microphone waits as long as that sound does.
- A recording follows the microphone's clock as the stream does (`DEVICE_CLOCK_FILTER`), so it stays in sync in a long service.
- The stream page measures how old each camera picture is (`LCCAM` notes); `CameraDelay` moves the picture by that, slowly.
- Check of a video file (`src/main/lipCheck.ts`, `src/shared/lipLag.ts`): a face tracker (MediaPipe Face Landmarker, Apache 2.0, in `resources/lips`) runs in a hidden window without network access. The corrected copy is made without encoding again.
- The audit, its tests and what could not be tested here: [docs/AUDIT-ROUND-178.md](docs/AUDIT-ROUND-178.md).

## Round 177: Warnings and log lines from a church test

- The feed for OBS and vMix (and a recording of it) gives the "no sound for 20 seconds" warning a stream to a service gives (`feedSilent` in `src/main/streamController.ts`).
- A microphone that was heard before and is then silent for 3 minutes gives a message that names noise suppression (`micSilentText`).
- `src/shared/pictureGap.ts`: a log line when a camera or a playing video on the stream stood still for 0.5 s or more, with the change of program at that moment, the time its steps took, and the size of a new picture. It only measures; the drawing is unchanged.
- `npm run dev` first builds the countdown frame of the stream page (`scripts/countdown-frame.mjs`, into `node_modules/.cache`), so designed countdowns show on the stream.

## Round 176: Fixes for replaced videos and for music on the stream

- A video player keeps a file by its address, so a replaced, relocated or smoothed video stayed the old one on the audience screen. Every way a file is replaced now goes through `putFile` in `src/main/ipc.ts`, which gives it another address in all windows (`setReplacedFiles` in `components/mediaScheme.ts`) and on the stream page. A player on a live screen keeps its file until it is shown again (`useSteadySrc`).
- Music on the stream follows the room: lower while a video is heard on the stream (`videoHeardOnStream` in `src/shared/streamMix.ts`, the room's `ducking` setting), jumps at once, and no gap with Repeat one. Camera sound does not lower the music on the stream.
- `/media/<id>` on phones: checked again after 5 minutes with an ETag.
- The report file: saved keys, passwords and the PIN are taken out by value (`redactReport`), and more forms of addresses are covered.

## Round 175: One report file, and the stream on the technician desk

- Memory and processor use in the log while a stream, the feed or a recording runs (`src/main/usageLog.ts`): after a minute, then every 5 minutes, per window, with the process that draws the stream (it answers over the capture link) and ffmpeg (memory only).
- Report for support › Save with the log (`src/shared/serviceReport.ts`): diagnostics, stream settings and the log of 24 hours in one file. Keys, passphrases, stream addresses after the server name, and the home folder are taken out.
- Technician desk: the stream's own picture (`/api/desk/stream.jpg`, made only when a desk asks, at most every 1.5 s) and a level for video, music and camera sound (`src/shared/streamLevels.ts`). Both are read beside the stream's picture and sound, not in their path.
- A media file replaced during a stream gets a new address on the stream page (`replaced` in `browserOutput.ts`), because the browser keeps a video by its address. Browser sources also check with an ETag.
- Fixed: `/media/<id>` refused sound files, so background music switched on in the stream mixer was never heard on the stream. Phones still cannot fetch them.

## Round 174: The desk's microphone, more for scenes, and safer media

- Technician desk: the microphone's level (measured before the mix, as for the warning), "silent for N seconds", and the choice of another microphone, which is used at once during a stream (`DeskMic` in `src/shared/deskSound.ts`).
- Pre-service scenes: steps for one picture or one motion loop, and `times` for a video (1 to 20). See `src/shared/streamScenes.ts` and `StreamProgramEngine.videoDone`.
- Saved transitions are one-click buttons in the stream bar, with Save beside the transition (`TransitionChips`, `SaveTransition`).
- The outline sent to phones says which slides cannot go to the stream alone (`OutlineSlide.noStream`). A tap shows the reason; the Control API answers 409 with it.
- Unused files (Media library) now uses the same search as the storage clean-up (`usedMediaIds`), so a file used only in a presentation, scene, countdown, prop or layout is not offered for deletion.
- The process that draws the stream begins with an empty cache. It kept media files for an hour under their number, and mixed an old file with a new one that had the same number.
- The sound decoder of a video is ended for certain (Mac and Linux). Memory over a long run: `docs/performance-round174.md`.

## Round 173: A clean start of the feed, and complete recordings

- OBS and vMix join the feed at the first keyframe that is on time (`FreshStart` in `src/shared/tsRelay.ts`). While ffmpeg opens the microphone and the encoder, one to three seconds of pictures become late and arrive together; readers no longer start with those. The stream to YouTube and the recording are unchanged.
- An own-size recording next to a running stream or feed also saves the program for its first two minutes (`<name>.program.mkv`, no second encoder). If it goes over to the program, that file becomes the recording. Otherwise it is deleted.
- A change of microphone in a recording drawn by LeurCast itself keeps the old part running until the new microphone is open.
- Announcement loops are drawn on the stream page and in browser sources: `/api/output/slideshow` gives the slides of a loop that is on, and the page turns them by the clock.
- Measurements: `docs/performance-round173.md`.

## Round 172: The camera keeps moving when a video starts or ends

- Under a program transition the camera stood still for as long as a new video took to load (0.9 s in a user's recording). The live camera in the copy of the old picture was laid out below its still, out of sight; it now lies over it. A video that ends goes into the copy as it is and plays on while it fades, and is let go after the transition. Measurements: `docs/performance-round172.md`.
- A video put live while no audience screen is open runs by LeurCast's own time (`MediaController`), so the stream plays it. A screen opened within 5 seconds shows it from the beginning; one opened later joins it.
- With the OBS connection on, frames OBS loses while it streams or records go to the log once a minute with their place (network, encoder, graphics), and a total at the end (`src/shared/obsDrops.ts`).
- The log line about the camera's speed separates a slow camera from a busy computer (`src/shared/camRate.ts`).

## Round 171: Microphone warning

- The microphone's own sound is measured before the mix, so a playing video no longer hides a muted microphone. Nothing under -80 dB for 30 seconds (3 minutes when it was heard before) gives a message and a mark on the Mic button, during a stream, the feed for OBS and vMix, and both kinds of recording.
- See `src/shared/micWatch.ts`. The measuring only reads the sound; the samples and their times are unchanged.

## Round 170: Recording next to the feed for OBS

- Motion loop videos and preview copies are no longer made while OBS or vMix reads the feed.
- Windows lets one program use a camera at a time. When the stream or the feed shows the camera, a recording with its own size saves the program (the same picture, sound and size as the feed) instead, and a message says so.
- When such a recording cannot keep up next to the stream or the feed, it goes on in a new file with the program.
- See [docs/performance-round170.md](docs/performance-round170.md).

## Round 169: Picture and sound stay together in recordings with their own size
- A video's sound is made from its file by one clock with the picture, as in the stream since Round 132, instead of coming from the page's browser player.
- The picture no longer starts ahead of the sound, at the start and after a change of microphone, and such a change no longer leaves a gap (about 2 seconds still when LeurCast draws the recording itself, see item 315).
- A computer that keeps up is no longer taken for a slow one: the recording stays at 30 pictures a second.
- The recording's drawing process is listed in Settings > Performance.
- Nothing in the stream, the OBS and vMix feed or the camera code was changed. Measurements and what is still to be confirmed: `docs/performance-round169.md`.

## Round 168: Recordings with their own size keep their full length, and their picture and sound stay together

Full report: `docs/performance-round168.md`.

- **Fixed: a recording with its own size could lose much of its length.** A church PC saved 319.6 s of a 662.2 s recording. Every picture (8 MB at 1920 × 1080) went through LeurCast's main process; when that could not pass on 30 a second, pictures were left out, and since a file's time is its number of pictures, the file came out short, with its sound cut to match. Now such a recording is drawn by its own process, which hands the pictures straight to ffmpeg, as the stream has done since Round 90. If that process cannot start or ends, LeurCast draws the recording itself, as before.
- **Fixed: its picture could run ahead of its sound** (1.7 s, measured here with a microphone). ffmpeg opened the picture first and then waited for the microphone. It now opens the sound first, and the picture is lined up with it, as on the stream.
- **A computer that still cannot keep up** goes on with half, then a third of the pictures a second, in a new part (joined at the end), and the operator is told.
- **A file much shorter than the recording is reported** in the log. Before, it was logged as normal.
- **LeurCast's processor share was shown far too low** (2 % for a real 22.7 %): it was divided by the number of cores twice.
- **Cameras stay shared.** Windows lets one program use a USB camera at a time, so while the audience screen shows the camera too, the recording is drawn inside LeurCast as before (also when the camera comes on during the recording, or turns out to be busy). On a busy PC such a recording may still go down to fewer pictures a second.
- The stream, the "program" recording and the camera settings are unchanged.

## Round 167: Every built-in motion loop has its video, no more dark flash at the loop's start, and "Loop on stream" on the System card

Full report: `docs/performance-round167.md`.

- **C3: the last two built-in loops get their video.** Event Motion uses CSS animation, which the video maker could not stop and set frame by frame; it now can, and LeurCast reads CSS animation timings (only plain, endlessly repeating ones; anything else stays drawn). Its loop is 64 s (8 MB, made in 88 s here). Worship Sunrise had six very slow layers whose timings only lined up after 143 hours; they were retimed to 120 s and 240 s so the whole picture repeats every 4 minutes (25 MB, made in 350 s). **This changes how fast those six layers move**: the cloud band 25 % slower, the light rays 17 % slower and 8 % faster, the wave lines 17 % and 8 % slower and 8 % faster. Everything else, and the first picture, is unchanged. Say so if you want the old timings back (the loop is then drawn, as before).
- **Found while checking C3: every loop video made since Round 163 started with a dark frame.** The first picture was taken before the loop's embedded pictures had finished decoding, so screens, previews and the stream showed a one-frame dark flash every time a loop came round (every 20 s for most). The video maker now decodes them first, takes the first moment until two pictures in a row agree, and refuses a video whose first frame differs from the loop's start. The videos are made again by themselves (new names); until then the loops are drawn, as before. Measured: the step at the loop's start went from 47–84 to 1.0–1.1 (an ordinary frame step is 0.1–0.5).
- **C4: "Loop on stream" on Settings › Performance (System card, under "What slows it down right now").** While the stream or an own-size recording runs, the stream window reports every 2 s which loops it plays from their video and which it draws; the line says "Video: Event Motion" (green) or "Drawn: Obsidian Waves" (amber, with the reason), and "No stream or recording is running" when it stops (after up to 25 s). Checked in a real 1280 × 720 stream in the dark and light window styles.
- **C5: the church PC check.** A 10-minute own-size recording was run here with a microphone switch at 5:00, reading CPU as the System card does, as the baseline; the steps to repeat it on the church PC are in the report.

## Round 166: A recording's microphone comes back by itself, countdowns play the loop videos on the stream, and four fixes (Settings, tour, Help picture, song backgrounds)

Full report: `docs/performance-round166.md`.

- **C1: a recording with its own size gets its microphone back by itself.** Since Round 165 such a recording goes on with the backup microphone when the chosen one stops (unplugged). Now, like the stream (Round 164), it looks every 5 seconds whether the stopped microphone is listed again; when it is, the recording starts a new part with it, and the operator sees "The microphone … is back and is used again". If it is listed but still does not open, that try is dropped (no empty part is kept), the backup goes on, and it tries again 15 seconds later. Choosing another microphone, or stopping the recording, ends the waiting. The parts are joined at the end as in Round 165.
  - Tested with unit tests using the Windows (dshow) error texts. A real unplug cannot be shown on this Linux test machine: PulseAudio lets ffmpeg end without an error when a source goes away.
- **C2: countdowns on a motion loop during a live stream, checked for real.** A 1280 × 720, 30 fps stream to a local receiver, with a plain countdown on a motion loop and then an own countdown design with a motion loop background. This found a real gap: for the first minute and a half after LeurCast opened, every screen (and the stream page) drew the loops although their videos were already made, because the list of made videos was only read when the video maker started (90 s after launch). Now the made videos are listed at once when LeurCast opens; making new ones still waits.
  - With that, the stream page played the loop video for the plain countdown, and the countdown design's own frame played it too, while the countdown ran (4:48 … on the stream). Pictures in the report.
- **Settings: no scroll bar on the page list.** Its 12 rows were 48 px each (620 px), so on a window under about 760 px tall, or with a larger Interface scale, the list got its own scroll bar. Now the rows share the height (46 px at most, 30 px at least); checked at 1920 × 1040, 1366 × 768 and 1280 × 720 in the dark and light styles: no scroll bar, all 12 pages visible. The page itself still scrolls when its content is longer than the window, as before.
- **The tour card is never cut off.** The step “Preview before anyone sees it” points at the tall preview column under the top bar; there was no room below it, so the card was put "above" it, where there was no room either, and only its last line and buttons showed at the top of the window. The card is now measured and placed below, above, beside or over the highlighted area, always inside the window (narrower on a small window, scrolling inside itself on a very short one). All 7 steps checked at 1366 × 768 in both styles; Back, Next, Finish, Skip tour and Escape work.
- **The Help & Shortcuts button shows the angel robot picture** (the two attached files): the dark version on the dark window styles, the light one on Daylight, changing with the style at once. Shown as a picture (no script can run in it); it floats and flaps its wings and holds still when Windows is set to show fewer animations. 20 px tall (22 wide, its own proportions), so the button keeps its size; drawn from the vector file, sharp at any scale. The files are used as they came (their content-credentials metadata included).
- **Songs › Background… in the selected bar works on every song.** The cause: a slide with its own background covers the song's, so on a song whose slides all have their own (the song editor's "All slides…", or an import) Apply changed nothing that could be seen, and the button looked dead. Now the dialog says how many slides have their own background and offers to put the new one on them too (ticked when every slide has one); it starts on the song's current background; the open song's waiting edits are saved first so they cannot overwrite it; and the note after Apply says what changed. Choose, change and remove checked in the real app.

## Round 165: The stream page plays the motion loop videos, and a recording with its own size switches microphone while it runs

Full report with the measurements: `docs/performance-round165.md`.

- **The stream page plays the loop videos** (A5 from the Round 164 plan). Since Round 163 LeurCast draws the built-in SVG motion loops once into seamless 1280 × 720 videos for the audience screens; the page that makes the built-in stream (and the OBS / vMix page, the address with key=) still drew the SVG itself, which kept its painter busy.
  - Now it plays the same video when one exists: built-in loops, and own designs whose video was made for their current look (an edited design is drawn until its new video exists).
  - The loop is drawn as before until the video really plays, then the video fades in over 0.6 seconds at the same point of the loop and the drawing stops. A video that fails brings the drawing back, so the background is never blank. Mirror, slow zoom and the design's extra layer stay as they were.
  - Measured here with a 1280 × 720, 30 fps, 4500 kbps stream to a local receiver: the stream page process used **130 % of a core while drawing and 59 % while playing the video** (71 % for an own design); the whole app went from 227 % to 161 %. The stream stayed at 30 fps with no gaps in both cases; the picture is the same, slightly sharper.
  - Phone remotes and the technician desk never ask for the videos (they show stills). The videos are served only to the stream page key, with the file name checked.
- **A recording with its own size and quality switches microphone while it runs** (B3). Before, it kept its input until it stopped.
  - Now a new choice starts a new part of the file with the new input at once; the pictures go to the new part straight away and the old part finishes its file by itself. When the recording stops, LeurCast joins the parts into the recording's own name without re-encoding (`-c copy`, seconds even for long recordings) and removes the parts.
  - A microphone that stops during such a recording (unplugged) no longer ends it either: the next part uses the backup microphone, or none (LeurCast's own sound still goes in). A choice that cannot be opened is dropped and the recording goes on without a microphone.
  - If joining ever fails, every part is kept next to the recording and the log names them; nothing is lost.
  - Tested in the real app with two virtual microphones (440 Hz and 880 Hz): the joined 18.7 s file changes tone at the switch, with no gap in the picture (none over 50 ms) or in the sound (none over 100 ms).
  - A program recording (the default, the same encoder as the stream) already followed the stream's input; it is unchanged.

## Round 164: A backup microphone, listening before switching, video sound with no audience screen, more motion loops as videos

Full report with the measurements: `docs/performance-round164.md`.

- **A microphone that stops during a stream or a recording of the program (unplugged, switched off).**
  - Before: if the encoder could not open the sound device again, LeurCast treated it like a wrong choice at the start, and the stream ENDED.
  - Now a device that worked earlier in the same stream and then fails never ends the stream. It goes on with the **backup microphone** chosen under the Mic picker ("Backup microphone and listening test"), or without a microphone when there is none (LeurCast's own sound, videos and music, still goes out). The operator sees a notice; viewers stay connected.
  - LeurCast looks every 5 seconds whether the device is listed again and then tries it. If it opens, the stream uses it again by itself ("is back"); if not, it stays on the backup and tries again 15 seconds later.
  - A device that stays connected but sends nothing (it held the stream up) is replaced by the backup too, but is not tried again by itself: it would hold the stream up again. Choose it again when it works.
  - The setting keeps the operator's choice, so the next stream starts with the usual microphone. Choosing another microphone ends the waiting.
- **Listen before switching.** In the same panel, "Listen" opens one input for 8 seconds with a short ffmpeg run and shows its level (dB) with a meter, then offers "Use …". It never touches the stream or the recording, and the input in use is not opened a second time (some drivers allow one user only). One test at a time.
- **Video sound while no audience screen is open** (open item 283). Since Round 162 the video's time runs on when the audience screen is closed or crashes, but its sound stopped. Now the operator window plays the sound only (no picture is decoded) at LeurCast's time, on the output chosen for videos in Settings › Audio, with the operator's volume and mute; Black screen silences a video as on the audience screen. When a screen shows the video again, the operator window stops at once, so the sound never plays twice.
- **Motion loops as videos, continued** (Round 163 made videos for 16 of the 22 built-in loops):
  - **A video that becomes ready while its loop is on screen** now fades in over 0.6 seconds at the same point of the loop, then the drawing is removed. Before, the drawing stayed until the slide changed.
  - **Own designs** built on a built-in loop: a design that is only faster plays the built-in video faster (nothing new to make); a design with its own colours, hue, saturation or brightness gets its own video with that look drawn in. Mirror and slow zoom are added on top, as before. A slower design gets a video only when its timing comes out in whole frames. An edited design is never shown from its old video: its old file is removed and the new one made later.
  - **Long loops** up to 4 minutes now get videos too (Light Pillars, Light Tunnel 120 s, Galaxy Vortex 160 s, Neural Network 240 s). Short built-in loops are made first, then own designs, then the long ones. Videos are still made only while nothing is live or the screen is on Black, and making stops at once when the service needs the computer.
  - **The operator's small monitors** play a small copy (512 × 288) instead of the full 1280 × 720 video or the drawing. When Settings › Performance keeps previews still (the automatic profile does that on a slow computer), nothing changes there.
  - Measured here with Worship Soft live and moving previews (Quality profile): audience screen 62.7 → 13.4 % of a core, operator window 40.1 → 7.6 %, whole app 140 → 55 %. This container has no graphics card; the church PC will differ, so check it there.
- **Not done, as asked:** the stream page still draws its loops itself (A5), and a recording with its own size and quality still keeps its microphone until it stops (B3). See the end of the round report for what each would change.

## Round 163: The LeurCast logo on the screen names, choosing the microphone from the main screen, motion loops as seamless videos

Full report with every number: `docs/performance-round163.md`.

- **Screen name popup with the LeurCast logo.** When the Audience Display, Stage Display or Second Screen opens (or with Identify), a card shows the official horizontal LeurCast logo (`logo-mark-horizontal-on-dark`), a thin orange line and the screen's name, with its role underneath when the screen has an own name ("Band monitor" / STAGE DISPLAY).
  - It shows for 2.5 seconds (it was 5) and fades out by itself; nothing has to be clicked.
  - The card is dark and slightly see-through with a light edge, so the logo stays clear over white slides as well as dark ones.
  - The same component on all three screens. Checked in the real app: shown on open and on Identify on each screen, gone after 3.4 seconds on each.
- **Microphone selection: why it was missing, and what changed.**
  - It was not missing but hidden: the microphone was the "Audio input" in Settings › Streaming. LeurCast's windows never open a microphone (the room sound goes to the speakers through the sound desk, and a microphone in a window would feed back). Only the encoder (ffmpeg) listens to it, for the stream, recordings and the OBS / vMix feed.
  - Three things kept it from working as a microphone picker: the list of inputs only existed on Windows; it was never listed again when something was plugged in; and it could not be changed while live (the setting was locked, and a change was ignored until the next start).
  - Now there is one setting, shown in three places: a **Mic** button beside Black screen (it shows the chosen input and whether it is in use), a **Microphone / sound input** card at the top of Settings › Audio, and the same picker in Settings › Streaming. The list is ffmpeg's own (what the encoder can really open), on Windows (DirectShow) and Linux (PulseAudio). It is looked at again when a device is plugged in or out, when the picker opens, and with its refresh button.
  - **Switching while live.** Choosing another input while streaming or recording restarts only the encoder's sound (about a second): viewers stay connected, the picture carries on, and a recording of the program keeps writing the same file. An input that cannot be opened (unplugged, in use) puts the previous one back instead of ending the stream, and the operator is told. A recording with its own size and quality keeps its input to the end; the new one is used from the next.
  - **Verified with real sound.** Two virtual microphones played different tones (440 Hz and 1000 Hz). During a recording, and during a live stream received by a local RTMP server, the input was changed from the Mic panel, then to a missing device, then back. The received sound went 440 → 1000 → (missing device rejected, still 1000) → 440 Hz, in one file and over one connection.
- **Motion loops drawn once into seamless videos.** 16 of the 22 built-in SVG motion loops repeat every 20 seconds. Each of them is now drawn once, frame by frame at exact times, into a 1280×720 H.264 video of exactly one period, which the audience, stage and second screen play in a loop instead of drawing the SVG 30 times a second.
  - The same loop on the audience screen (software drawing here): the screen's process 59 → 12 % of a core, the whole app 94 → 47 %.
  - Made only while nothing is live, no video plays and no stream or recording runs, one loop at a time at the lowest priority; it stops at once when that changes and nothing half made is ever played. Here a loop took 37 to 131 seconds to make.
  - Left as they were: loops with own colours, speed or look; the 6 loops whose animations only line up after 2 to 4 minutes or use CSS animation (Galaxy Vortex, Light Pillars, Light Tunnel, Neural Network, Event Motion, Worship Sunrise); previews in the operator window; the stream page.

## Round 162: Screens that come back where they were, countdowns that draw faster, an automatic governor, a per-window breakdown

Measured first (full report with every number: `docs/performance-round162.md`).

- **Closing or crashing a screen no longer stops or restarts the video (root cause).** Playback was tied to the audience window. When it closed, LeurCast's clock for the video stopped, and the next audience window started the video again from the start (a paused video came back at 0:00).
  - Now LeurCast keeps the video's time running by itself while no audience screen shows it. The stage display and the second screen keep following it.
  - A reopened (or crashed and reloaded) audience screen carries on at the current time, playing or paused as it was. The slide, motion background, countdown and web page come back with it.
  - Each screen recovers on its own: closing the stage display does not touch the audience screen, and the other way round.
  - Tested in the real app, old build 5 of 10 checks, this build 12 of 12 (video, both screens closed and reopened, paused video, slide changed while closed, loop, countdown, web slide, crash, recording running).
- **Drawn countdowns cost less to draw, with the same picture.**
  - The blur on moving dots (snow, bokeh, the coloured lights) is now drawn into soft gradients ahead of time, worked out to match the blur exactly, so the screen no longer blurs them every frame. Still, blurred parts (trees, clouds, glows) are drawn once into a picture.
  - Old and new timed side by side here (software drawing, 1920×1080): Christmas 6.2 → 14.4 frames a second, Classic 8.0 → 15.3, Aurora 8.0 → 28.6, Hex 10.1 → 20.4, Liquid 8.3 → 23.3, Sunrise 3.8 → 7.2. Every design was checked pixel by pixel (average difference under half a step of 255).
  - Live countdowns: the digit that is changing is blurred on a small canvas of its own instead of the whole picture. Nebula 11 → 14.4 (Full) and 17.6 → 22.4 (Lighter); Aurora 11.6 → 16.3 and 19.1 → 26.8. Same pixels (at most 4 of 255 apart).
  - Operator-changeable colours and the photo colour still work.
- **Automatic performance governor (Settings › Performance, Auto).** When the computer stays overloaded for 20 seconds (processor above 85%, memory almost full, or the audience screen dropping a video's frames), the operator window gets one step lighter: still previews, then no window animations. After 2 minutes of calm it goes back one step.
  - Each level is kept at least a minute, it never acts in the seconds after a slide or video goes live, and it gives back exactly what it changed (a setting you changed yourself is left alone).
  - The audience screens, the stage display, the stream and recordings are never changed. A card shows what it is doing now and its last changes.
- **System page: "What each window uses".** Processor and memory for each window (operator, audience, stage, second screen, stream picture, web pages, graphics, core), plus which ffmpeg jobs are running, so Task Manager's single "LeurCast" line can be split.
- **Honest limits:**
  - measured here without a graphics card or Windows; the church PC will show its own numbers;
  - the sound of a video stops while the audience screen is closed (its time keeps running and it carries on when the screen comes back);
  - the built-in SVG motion loops are not changed: their blurred parts are the moving ones, and pre-rendered video loops are still open.

## Round 161: Video plays decoded once at full size, hidden slides rest, the speed check names the cause

Measured first, in the real app (full report with every number: `docs/performance-round161.md`).

- **One full-size decode per video (root cause of the extra load).** With a video live, the Live monitor, the stage display and the second screen each decoded the full original file again. Each copy cost as much as the audience screen itself (~30% of a core and ~250 MB here).
  - Now each large video gets one small preview copy (640 wide, same frame rate and timeline). ffmpeg makes it in the background at the lowest priority, and only while nothing plays and no stream or recording runs.
  - The Live monitor, Preview monitor, slide cards and stage display play that copy. The audience screens always play the original.
  - Full-screen video plus stage display: 131% → 81% of a core, 1278 → 1080 MB.
- **A slide nobody sees rests.** Under a full-screen video or Black screen, an SVG motion loop kept drawing (~66–73% of a core).
  - Now its loops, moving text and background video pause, and carry on where they would be when seen again (no restart).
  - SVG loop under Black screen: 85% → 36%. Full-screen video over an SVG-loop slide: 137% → 94%.
- **The speed check names the cause of dropped frames.** It now says:
  - whether this computer decodes the tested video with the graphics card or the processor (for the file's real codec, bit depth, size and frame rate);
  - whether a video was playing on the audience screen during the test.

  Each comes with its own advice and one button.
- **Settings › Performance:** the circled row is fixed. A long list takes at most half the row, so the label keeps its room. The options and explanation are shorter.
- **Tried and rejected:** sending pictures of the audience screen's video to the other windows measured worse here (+520 MB, more processor time), so it was removed.
- **Honest limits:**
  - no Windows, graphics card, G-Presenter or EasyWorship here, so the comparison is LeurCast before and after, on the same machine and file;
  - SVG loops are still drawn by the processor while seen;
  - the streaming window still decodes the video once more (built-in streaming not changed).

## Round 160: Previews that show the real slide, the desk keeps phone screens on

- **Moving backgrounds in previews (root cause).** Desk and phone remote previews loaded each built-in moving picture as its full animated SVG. Light Ribbon is 1.9 MB with 217 animations and two blur filters, so a phone often painted only its dark first frame: the black "Light Ribbon" card. A preview now shows the loop's still picture (480 × 270 JPEG, 8 to 19 KB), falling back to the SVG only if the still cannot load. The same applies wherever the loop is used: plain slides, song slides with a moving background, presentation slides and own designs that keep the original colours. Phones download about 100 times less per card, and neither phones nor the main computer play extra animations. The audience screen, stream and operator still show the moving loop.
- **Web pages in previews (Canva, Vimeo, any site).** Those pages refuse to run inside another page, and phones may have no internet, so a preview cannot simply show the page. Instead, the main computer keeps a picture of a web page when it is live on the audience screen. It takes the picture (with the same shared screen picture the phone remote already uses, so no extra rendering or video decoding) only when a desk or phone asks, after the page has been up for 2.5 seconds, at most once a minute, and keeps up to 40. That card then shows the page itself, now and later. YouTube still shows YouTube's picture first, and Vimeo's picture is used when no kept picture exists. A page that has never been on screen shows its site card. The desk redraws a web card 3.5 seconds after its page goes live, so the picture appears without you having to change slides.
- **Technician desk keeps the screen on (phones and tablets).** It uses the browser's Screen Wake Lock where the page is allowed to (secure https pages). On the desk's usual http address it uses the same silent looping video as the phone remote. It starts when you sign in on a phone or tablet and stays on as you move between sections. It comes back when you return to the browser or tab, and lets go when you sign out, leave the page, or the window becomes desktop-sized. A pill in the header says "Screen stays on", "Tap to keep screen on" or "Screen may sleep" (with advice to set a longer screen timeout). Nothing changes on computers. The phone remote now says when it cannot keep the screen on instead of always showing a tick.
- **Phone remote:** the countdown's time on its live slide card, as on the desk.
- **Not done (honest):** per-channel sound meters. The stream measures only its mixed sound, so separate meters would mean changing the built-in streaming's sound chain, which was asked to stay as it is. The overall stream meter remains. Nothing here was tried on real phones or tablets, only in Chromium emulation (Pixel 7, Galaxy Tab S4), with Canva and Vimeo blocked from this test machine.

## Round 159: Stream sound on the technician desk, the countdown on its live card, Vimeo pictures

Asked: "Do Round 159" (the four suggestions after Round 158). Checked in the real app with a fresh profile: a service with songs, a presentation with motion loop, YouTube, Canva and two Vimeo slides, a countdown item and a video item; the desk on a computer, an iPhone 13 and an iPad (Playwright's device emulation).

**1. Stream sound box on the desk (Streaming tab).**
- Four channels as on the main computer's Streaming page: Sound desk / microphone, Video sound, Background music, Camera microphone. Each has − / + (1 dB steps, −30 to +12 dB) and On / Off.
- The desk changes the same stream settings as the Streaming page, so they behave the same way: video, music and camera levels change at once. A microphone level change while live restarts the stream's sound for about a second (the stream stays up; quick presses make one restart). The built-in streaming code itself is not changed.
- Sound device on the main computer: Find devices asks the main computer for its own list (ffmpeg on the main computer, names only, kept 30 seconds). The browser never sees or opens the main computer's microphones. The main computer accepts only a name from its own list, or "No device" (the stream sends silence).
- The device can be changed only while the stream and recording are off, because the encoder opens it when it starts. While either runs, the desk says why and the main computer refuses the change. The new device is used from the next start.
- Needs the Streaming permission. The Control API follows the same "stream from a phone" switch for these commands.
- In the real app: + three times on the microphone gave +3 dB in the settings; − on video gave −1 dB; music On / Off toggled. A name the main computer does not have was refused ("That sound device is not on the main computer now"); "No device" was accepted; a level of 40 dB was refused. With a recording running, the desk showed "A recording is using the sound device…", the picker was disabled and the main computer refused a change. Phone and tablet: rows fit, no sideways scrolling.
- Here (Linux) ffmpeg gives no device list (DirectShow is Windows only), so the list was empty and the desk said so. **Not tried**: the list on a Windows PC with real microphones, and a microphone level change while really streaming.

**2. The countdown on the desk's live card.** While a countdown item is live, its card shows the countdown as it runs (the Countdown screen timer, "Paused · 4:12" when paused), updated with every state update. The desk's monitor already showed the audience screen's own countdown. In the real app the card read 4:58, then 4:55 three seconds later.

**3. Vimeo pictures in previews (desk and phone remote).** A Vimeo slide shows the video's own picture, like YouTube. The browser asks Vimeo's public oEmbed address once per video, keeps the answer for the session, and uses the picture only if it is on Vimeo's picture server (i.vimeocdn.com); otherwise the site card stays. The pages allow exactly vimeo.com (that answer) and i.vimeocdn.com (pictures); the output page allows neither. Unlisted videos (with their hash) work too. vimeo.com cannot be reached from the test machine, so Vimeo's answers were mocked in the browser: the good answer gave the picture, and an answer pointing elsewhere was ignored (no request went out). **Not tried**: real Vimeo answers.

**4. Real iPhone and Android tablet test: not done.** There is no real phone or tablet here; only Playwright's device emulation (iPhone 13, iPad). Full screen, double-tap and Add to Home Screen still need a try on real devices.

Checks: tsc, 1976 unit tests (round159.test.ts: commands, permissions, mix and device rules, the desk box, the countdown card, the Vimeo addresses, every page script compiles), build, end-to-end 8/8.

## Round 158: technician desk navigation, Back to, real slide previews, Bible double-tap, one-line times, double-tap full screen, microphone feasibility

Asked: "LeurCast – Technician Desk Improvements, Navigation & Bug Fixes" (nine items). Everything was checked in the real app: a service with songs, a presentation with a motion loop slide, a YouTube slide, a Canva slide, a Vimeo slide and a text slide, a countdown item and a video item, with a desk signed in from a browser (desktop 1280 × 860, iPhone 13, iPad portrait and landscape).

**1. Next / Previous on the desk got stuck on web slides, countdowns and videos (fixed).**

- Cause 1: since Round 129, Next and Previous on a live slide-show web page (Canva, Google Slides, …) turn the page's own slides, and never leave it. From the desk that read as "stuck on the Canva slide". The desk now sends Next / Previous with `move`: they always go to the next or previous LeurCast slide, whatever it shows. The operator's own keys, clickers and the phone remote keep the Round 129 page turning.
- Cause 2: countdown and video items start the countdown or the video without changing the slide on screen, so the next Next went on from the slide before them. The countdown or video item is now where Next and Previous carry on from, and the desk shows it as live.
- A countdown reached from a video item takes the video off (its sound no longer plays under the countdown).
- In the real app: 12 × Next went song → song → motion loop → YouTube → Canva → Vimeo → text → countdown → video → last song; 12 × Previous came back the same way.
- While a web page is live the desk shows a **Web page** box (Page back, Page on, play, pause, sound, reload — the phone remote's `/api/web` controls) and Page back / Page on under the live picture.

**2. Back to … on the desk.** The same as the operator's own "Back to …" button: shown on the desk only while the operator's button shows (after a detour: a Bible passage, an announcement or a slide outside the service), with the same title. It puts the service back where it was. Tested: a Bible verse sent from the desk → "Back to Mixed content" → the motion loop slide live again.

**3. Slide previews on the desk.** The desk draws its slide cards with the phone remote's own thumbnail code (one copy, moved into a shared module): backgrounds, pictures, motion loops (still, moving on the live card only), designed objects and text. Videos show their poster with a play mark, YouTube slides their own picture (from i.ytimg.com, pictures only), other web pages a card with the site name, countdown items their caption and length on their own background. No extra video decoding; nothing is drawn by the main PC.

**4. Bible on the desk.** Double-click (double-tap) a verse or a search hit to send it to the output; one click still picks. "Preview" reads "Prev" on phones.

**5. Audio and video times** stay on one line beside the position bar on every screen size.

**6. Double-tap full screen on phones and tablets**, the phone remote's own code: double-tap an empty part of the page to fill the screen, again to leave; a Full screen button in the header does the same (icon only on phones). Buttons, fields, slides and verses keep their own taps, so a Bible double-tap never toggles full screen. Where a browser has no full screen (iPhone Safari) the page says how to add it to the Home Screen instead.

**7. Review of the desk (fixed):** the play mark on video cards, the header on phones, and a bug found on the way: a lost backslash in the new shared YouTube code broke the phone remote's and the desk's scripts — now a test compiles every script of both pages.

**8. Microphone assignment — feasibility (not built, as asked).**

- How it works now: the built-in stream's microphone is a Windows sound device chosen in Streaming settings on the main PC (`audioDevice`); the main PC lists its devices itself with ffmpeg (`-list_devices`, DirectShow) and ffmpeg captures it. Camera sound uses the camera's own microphone in the operator window. The phone remote and the desk have no microphone controls.
- Feasible on the **main / operator PC** (where LeurCast streams): the desk asks the main PC for its list of sound devices (names only), the technician picks one, the main PC checks the name is in its own list and saves it. A browser cannot see or open the main PC's microphones itself, so all choosing happens on the main PC. ffmpeg opens the device when it starts, so a change mid-stream needs the encoder restart LeurCast already does for a microphone level change (a gap of about one to two seconds on the stream); before the stream starts it is free. Mic level and mute can be offered first (they already exist in the stream sound mixer).
- On a **separate streaming PC** running OBS: through the OBS connection LeurCast already has (OBS WebSocket can list and change an audio input's device). vMix: not known from the API (written from memory, not checked).
- The technician's own phone or tablet microphone sent to the main PC would need a live audio link (WebRTC over HTTPS); much more work, not recommended now.
- Recommended: Stream sound box on the desk (mic level, mute, device list) with the device change allowed off air, or on air after a "short gap" confirmation, under the Streaming permission.

**Checks:** type check, 1961 unit tests (new `tests/round158.test.ts`; Round 155/156 page rules now allow the one YouTube picture host), build, end-to-end 8/8, the real-app runs above with screenshots, the Round 157 layout check.

**Honest notes:** Canva, Vimeo and YouTube pages themselves cannot load in this test machine (blocked hosts), so their slides were tested as LeurCast slides, not the pages' own content; a Vimeo slide shows the site card (no Vimeo picture). Full screen was tested in Chromium with phone and tablet emulation, not on a real iPhone or Android phone.

## Round 157: layout check on the phone remote and stage display, Reconnecting banner, hold to confirm, desk Home Screen icon, lighter sync

Asked: "Do all suggested next round (157)". Honest note first: the three streaming items suggested again (per-step scene transitions, the Equal layout with a background, the Streaming layout button next to Stage layout) were **already done in Rounds 150–152**; the suggestion came from an out-of-date task list. They were re-checked in the real app this round instead of being built twice (below).

**1. Layout check on the phone remote and the stage display (with data made to break layouts).**

- The same check as the desk's (every visible box against the card or screen that holds it, sideways scrolling, buttons off screen, buttons covered by something else), at six sizes for the phone remote (Pixel 7, iPhone 13 in light, 320×640, iPhone 13 sideways, iPad, 1280×800) and five for the stage display, with a song whose title is 190 characters long and whose lines contain a 100-character word with no spaces (like a pasted link).
- What it found, and fixed:
  - **A song with a long title could not go live** ("Invalid live command"): slide labels and groups were limited to 120 characters while song titles allow 200. Now 200 for both.
  - **One long word widened the whole phone page** by up to 796 px on every phone and tablet: the browser zoomed out and the Flow, Slides, Bible and Chat tabs went off screen and could not be tapped. Long words now wrap on the phone remote and on the desk.
  - The chat's quick replies scrolled off the right edge: they now wrap onto more lines.
  - On short screens (a phone sideways) the Bible's sticky bar covered the Search button: it no longer sticks below 560 px of height.
  - Sideways, the small live picture had "SLIDE 1" and the title drawn over the lyrics: both are hidden or smaller there. "Now ·" no longer breaks into one letter per line next to a long title.
- After the fixes: no overflow, no sideways scrolling and no button that cannot be tapped, at every size, on the phone remote (all six tabs and the settings sheet), the stage display, and the desk (110 size and tab combinations, again with the long song).

**2. Reconnecting banner, keeping the last picture.**

- Phone remote and desk: when the connection drops, a banner says **Reconnecting…** after two seconds (a short blip shows nothing). The last picture stays on screen, greyed; the desk's monitor is labelled "Last picture (reconnecting)". Everything comes back by itself.
- Fixed on the desk: when the main computer had signed the desk out while it was away (the operator turned the phone remote or the desk off), the desk stayed on "Reconnecting…" for ever. It now asks the main computer, goes back to the sign-in with the reason, and while the desk is turned off says so in the banner.
- Checked in the real app: the phone remote's banner after 2.2 s and gone 0.4 s after the server was back; the desk through a relay that the test cut like Wi-Fi: banner after 2.0 s, monitor kept, connected again 1.0 s after the network returned; desk turned off and on: banner, then the sign-in with the reason 1.2 s after.

**3. Hold to confirm on phones.**

- On a phone (desk in its phone layout; phone remote on a touch screen), **Start stream, Stop stream and Blank** need a press held for one second, with a bar filling across the button. A tap says "Press and hold to confirm" and does nothing. Showing the output again after Blank is one tap. A mouse and keyboard work as before (the desk's click-twice confirm, the remote's Stop question).
- The press is followed on the page, not on one button, so a button rebuilt by a new state during the hold keeps its bar.
- Checked in the real app: a tap does nothing, a 1.3 s hold blanks, a 0.3 s press does nothing (remote and desk).

**4. The desk on the Home Screen.**

- The desk has its own icon file (`/desk.webmanifest`, "LC Desk", opens `/desk` in its own window without the address bar) and the iPhone/iPad tags. The sign-in card says how: iPhone and iPad: Share → Add to Home Screen; Android: the browser menu → Add to Home screen.
- Honest limit: on a plain-http LAN address Android Chrome adds a shortcut rather than "installing" the page as an app; it still opens without the address bar from the icon in most cases. Not tried on a real phone.

**5. Lighter sync for phones and desks.**

- A page now gets the whole state once when it connects and then **only the parts that changed** (`event: patch`; a part that is gone is sent as null). The whole state still goes every minute so a page cannot drift. A desk's extras (stream health, the main computer's load) are sent **at most once a second** when nothing else changed.
- Older pages left open (they do not ask with `&d=1`) get whole states as before.
- Measured: in the unit test with music playing and a slide change, 2,175 bytes of patches against 12,561 bytes of whole states (17%), ending in the same state; in the real app an idle desk received 6.5 KB instead of 16.6 KB in 10 seconds.

**6. Re-check of Round 150 in the real app.** The Streaming layout button sits next to Stage layout; its workspace has the Equal preset, which previews ("Preview: not on the stream yet") until Apply; a pre-service scene step has its own "Into this step" transition. Nothing was changed in streaming or camera code (Rounds 139 and 154).

**Not done / not checked:** none of this was tried on a real phone in the hand (the checks use the browser's device profiles); the Home Screen icon in particular needs a real iPhone and Android phone.

## Round 156: the technician desk on phones, and coloured icons

**Phone, tablet or computer, chosen automatically.** The desk looks at the screen when it opens and again when the window is resized or the device is turned: under 700 px wide, or a touch screen whose short side is under 500 px, is a phone; under 1 100 px is a tablet; anything wider is a computer (`deviceOf` in `deskPage.ts`; the page sets `data-device` and `data-orient` on the page and the styles follow them). Computer layout: unchanged.
- **Phone, upright (its own layout, not a shrunk desktop):** a bottom tab bar with four sections (the first allowed of Actions, Slides, Streaming, Cameras, …) and **More**, which opens all ten sections as a grid; when a section from More is open it takes the fourth place. A live bar above the tab bar shows what is on the audience screen with Previous and Next, on every section but Actions (which has its own, with the audience screen on top). The status pills scroll in a row under the title; Sign out and the theme switch are icon buttons. Controls are at least 44 px high; the three output buttons stand as tiles with the icon over the word; lists, Bible and chat rows wrap instead of running off the side.
- **Phone, sideways:** icons only in the tab bar, the title hidden and the header scrolls away, so the room goes to the controls; in Actions the audience screen sits beside the buttons.
- **Tablet:** all ten sections fit across the top (icon over the name), so the bar no longer scrolls sideways; 40 px controls.
- A tap on a touch screen no longer leaves a hover highlight (hover styles only for a real mouse).

**Coloured icons, light and dark.** Each icon has a colour by what it does, from seven tones: blue moves through the service (previous, next, flow, slides, layouts), red is what goes out live (stream, record, blank, clear, stop, sign out), green starts or sends (play, send, connect), amber is quick actions and words on screen (actions, timers, messages, Bible, zoom), violet is the stage, sound and effects, cyan is pictures and cameras, grey the rest (`ICON_TONES`, `TONED_ICONS`). Every tone has a lighter version for the dark theme and a deeper one for the light theme. Filled buttons (Next, Start stream, confirm) draw their icon in their own text colour for contrast. The desk follows the device’s light or dark setting; the sun/moon button in the header switches and is remembered on that device.

**Fix after the first check on a real computer (Audio lists running past the card).** The Playlists and Music library lists ran past the right edge of the Audio card, with the Play and + buttons cut off. Cause: the two-column grid used plain `1fr` columns, which never shrink below the longest unbroken line, so a long track name (“Cody Carnes – Firm Foundation (He Won’t) (Official Lyric Video)”) widened the whole column; the search box in the heading had no way to shrink either. On a phone the same box spread so far it covered the More button. My first check missed it: it had no music in the library and skipped what was inside lists. Now every grid column on the desk can shrink (`minmax(0,1fr)`), grid children may be narrower than their content, the search box shrinks, list buttons keep their size, and names wrap to two lines with … after that (the full name shows on hover). The check now has four long track names and three playlists, compares every element with its own card or scroll box (not only the screen), and flags any box that scrolls sideways; run on the old code it reports the bug on a tablet, a 900 px window and a 1280 px laptop (the page scrolled sideways by up to 276 px), and on the new code nothing in 11 sizes × 10 sections.

**Tested** (`$S/r156/app/devices.mjs`, a browser beside the real app): Pixel 7 and iPhone 13 upright, a 360 × 740 phone, iPhone 13 sideways, iPad upright and sideways, a 900 px window, 1280 × 720, 1440 × 900 and 1920 × 1080 computers, each in dark and/or light; all ten sections on each: no sideways scrolling, no control outside the screen, no button under 40 px on a phone, the tab bar at the bottom edge, the live bar’s Next moving the operator’s slide, no page errors. The Round 155 desktop check (slides, Bible to output, chat both ways) passes unchanged. `tests/round156.test.ts` (5). Not tested on a real phone in the hand; the sizes are the browser’s device profiles.

## Round 155: Settings pages for Performance and What’s New, a fuller technician desk, and what remote devices cost the main computer

**Settings.** Performance and What’s New have their own pages in Settings (green gauge and violet sparkle icons, same layout as the other pages); Application keeps the version, updates, the update repository and the developer details. The performance meter opens Settings › Performance, the top bar’s “What’s new” opens Settings › What’s New. Nothing was removed; only the place changed (`SettingsDialog.tsx` SECTIONS, `WhatsNewPage` in `ApplicationPages.tsx`).

**Technician desk.** Every button has an icon from the phone remote’s own set (same 24 × 24 line icons, `DESK_ICONS` = the phone’s `ICONS` plus sign out, refresh, home, plus, shuffle, repeat, image, film, layout, check, scissors, sign in). The page has ten sections in two groups, one shown at a time and remembered on that computer: **Presentation** (Actions, Stage, Flow, Slides, Bible, Chat, as on the phone remote) and **Production** (Streaming, Cameras, Audio, Media, as in Round 154). A live rail (the audience screen, what is on it, what comes next, Previous/Next, Blank, Hide lyrics) stays in view on a wide screen and goes to the top on a narrow one (under 1000 px).
- Actions: Previous/Next slide and item, Blank, Hide lyrics, Clear all (second click confirms), zoom, sermon notes pages, macros, timers, messages, props, announce on screen and Take it down.
- Stage: what the stage display shows now and next, notes, timers, stage layouts, the main computer’s clock.
- Flow and Slides: the service items, then the item’s slides with their thumbnails; click to show, or send to the stream only.
- Bible: translation, book, chapter and verse, or a reference or words; pick verses, Send to output.
- Chat: both ways with the operator, quick phrases, an unread badge on the tab.
- Each section appears only with its permission (Slides for Actions/Flow/Slides/Bible, Chat for Chat, Macros, Overlays, Announce, Stage for their parts), and the server checks every command again. Round 154’s “no slide controls” is lifted on purpose: the request asked for these sections; a person without Slides still sees none of them.
- Measured in the real app (a fresh profile, a browser beside the app): the desk’s Next moved the operator’s live slide in 77–95 ms; the operator’s change reached the desk in 130–273 ms; a chat message reached the desk in ~170 ms; Bible “Send to output” put John 3:16 live; no page errors; every visible button has an icon (slide thumbnails, verses and chat bubbles are content, not buttons with words).

**What remote devices cost the main computer (measured, not assumed).** Harness: the built app under xvfb with software drawing, a 40-slide song live on the audience window, a slide change every 500 ms from a remote, N event streams (half phones, half desks) signed in, and three measures: the main process’s event-loop lag (a 20 ms timer), its processor use (Electron’s own metrics), and the audience window’s frame times (requestAnimationFrame).
- Slides only, 0 → 20 clients: main process 1.5–2.5 % → 1.5–1.7 % of one core; event-loop lag p99 ≤ 1.5 ms, max ≤ 6 ms; audience frames 16.7 ms median, none over 50 ms; 11.5 KB/s and 5 messages/s to 20 clients. The state is ~1.7 KB, sent only when it changes.
- With every phone also asking for the screen picture every 500 ms (what a phone does while a web page or a camera is live): 4.3–4.8 % at 20 clients; lag p99 ≤ 3.3 ms. A first run showed one-off lag spikes of 0.3–1 s right after start; two full repeats and two isolation runs did not reproduce them (start-up work, not the remotes).
- Full workflow (motion-loop background on every slide, a camera in the corner of the audience screen and the stream, recording to a file, 20 clients, phones fetching the picture): before the change below, 20 clients raised frames over 50 ms from 1 to 5 of ~1 090 in 20 s and the largest lag to 13 ms; after it, 1 140 vs 1 141 frames, 1 over 50 ms in both, lag max 7.2 ms (single runs each). The recording was a valid 1280 × 720 30 fps H.264 + AAC file.
- Conclusion: the remotes are cheap; the one real cost is the screen picture (a capture of the audience window, resize and JPEG: about 5 ms of main-process work, 6–18 ms of capture), and only while a web page or a camera is live and phones are open.

**Optimizations (Round 155).**
- One serialization per push for all clients: the shared part of the state is turned into JSON once per 250 ms tick; each client adds only its own small part (permissions, stream/record allowance, chat position, desk extras), cached per permission set. A client is skipped when neither part changed (`pushPhones`, `stateTail`, `joinState`).
- The desk extras (stream statistics, cameras, processor) are built once per tick, not once per desk (`deskExtras` memo, 200 ms).
- The chat is no longer fetched every 2 seconds by every phone: the state carries a chat position (`chatRev`, epoch:last id, empty without the Chat permission); phones and desks fetch the chat when it changes, with a 15-second fallback on phones.
- The screen picture: never two captures at once (everyone who asks while one is being taken waits for it), and one picture serves for 450 ms instead of 200 (phones ask every 500 ms, so each still gets a new one; ten phones cost about two captures a second instead of five).
- The slide list (outline) was already fetched only when its revision changes; the desk does the same.

**Separate streaming computer (architecture, not a change).** Presentation drawing and AV work are separate processes already: the audience window draws the slides; built-in streaming and recording draw a second copy in a hidden capture window and encode it with ffmpeg, both on this computer. With OBS or vMix on a second computer using the `/output?key=` browser source, that computer draws its own copy and encodes it; this computer then only serves the state (kilobytes a second) and the media files the page asks for (a video or a motion-loop file is read from this computer’s disk once per play). What does not move: cameras plugged into this computer are decoded here for the audience screen; a stream of this computer’s camera needs that camera on the streaming computer instead; the phones’ screen picture is still captured here. So a separate streaming computer removes the encoder and the second drawing, which are the heaviest parts, but not the camera work for the audience screen. (The OBS/vMix steps in this README were written from memory of those programs.)

**Tests.** `tests/round155.test.ts` (9): the shared/own JSON equals the old state; one state read per push for every client and only real changes sent; chat position changes with a message; seven picture requests within the window share one capture; Settings pages; desk sections, icons on every button, page policy (no inline styles, no outside addresses, no backslashes in the script), permissions and commands. `round154.test.ts` updated for the slide sections.

## Round 154: the technician desk (a second computer in a web browser) and Recommended for this computer

**Technician desk.** An off-stage media technician runs the stream, cameras, sound and media from another laptop or desktop on the same network, in Chrome, Edge or Firefox, at `http://<this computer's address>:<port>/desk`. Nothing is installed on that computer.

- *Architecture.* The desk is served by the phone remote's own web server (same port, same firewall rule, same IP addresses), so it works over wired LAN and 2.4 or 5 GHz Wi-Fi alike (Round 149's 5 GHz fixes apply). Changes reach every desk and phone within 250 ms through the existing event stream (measured here: a camera layout changed on the operator's side showed on the desk in 110–160 ms). Commands go through the same `/api/command` path, the same permission check and the same code as the phone remote, so nothing is duplicated.
- *Security.* The desk is off until the operator turns it on (Phone, OBS and vMix › Technician desk; it needs the phone remote). Sign-in uses the PIN or a person's access code, with the phone remote's lock-out after wrong codes. Each computer then makes its own random secret (kept in its browser); LeurCast keeps only a hash of it. The first time a computer signs in, the operator is asked (Allow / Don't allow, with the computer's name, the person and the address); after that it connects by itself until it is removed. Removing a computer, or turning the desk off, signs it out at once. A desk can do only what its person's role allows (Technical Head includes the stream; Off-Stage Media Technician does not).
- *No conflict with the operator.* The desk has no slide controls (the presentation stays with the operator) and no camera device choice: it picks among the cameras already set up, and the layouts and transitions, through the existing commands. Every stream, recording and camera change from a desk shows the operator a note ("Ana (Sound desk laptop) changed the camera on the stream."). The audience screen, stage display, stream output and phone remote are not affected; turning the desk off leaves the phone remote on.
- *Sections.* Streaming (start/stop stream and recording with a second-click confirm, frames, bitrate, encoder speed, dropped frames, reconnects, destinations, the main computer's processor and memory, stream sound meter, what the stream shows, pre-service scenes, stream layouts, OBS and vMix). Cameras (live picture of the audience screen, camera switching, layouts on the stream and on the audience screen including Camera off, saved camera layouts, stream transition with its length, PTZ). Audio (transport, position, volume, repeat, shuffle, playlists, music library with search). Media (the screen video's transport, sound and volume; the stream's own video or motion loop; photos and videos shown full screen; Take it down).

**Recommended for this computer** (Settings › Performance; Round 155 gave Performance its own page).

- *Detection* runs once, 8 seconds after start, in the background, one step at a time: operating system; processor model, cores, threads and speed; memory; every graphics card with its memory and driver version and date (Windows: one PowerShell query of Win32_Processor, Win32_VideoController and the display-adapter registry key for 64-bit memory sizes); whether drawing is accelerated; video decoding of H.264, HEVC, VP9 and AV1 (graphics card or processor, from the browser engine); each graphics-card stream encoder tested with a short real encode (the same test as "Automatic"); displays with resolution, scale and refresh rate. Graphics-card use and graphics memory are read only while the page is open, every 5 seconds (Windows performance counters, or nvidia-smi). Anything the system does not report is shown as "Not available", not guessed. The summary goes to the log.
- *Profiles.* Recommended for this computer, High Performance (1080p, moving previews), Balanced (720p, still previews), Performance Saver (720p, or 540p when the processor must encode; no window animations). Each shows the stream size, bitrate and encoder it would use.
- *Recommendations come from measurement:* threads, memory, acceleration and a working graphics-card encoder set the starting point; the speed check, the two-camera check and a live stream's encoder speed can only lower it. High Performance is recommended only after the speed check confirms it, so nothing picks the maximum by itself.
- *Applying* lists every change first and asks; it is refused while the stream or a recording runs; it keeps "Automatic" encoder, destinations and keys; and it never changes the cameras or the two-camera setup. Everything stays changeable by hand.
- *What slows it down right now*: processor, memory, graphics card, graphics memory, stream encoder (below real time), internet upload (encoder fine but bitrate low), dropped frames, acceleration off or not working, Windows' basic display driver, and graphics drivers two years old or more, each with a fix. *Suitability* per task: presentations, videos and loops, several cameras, outputs together, OBS or vMix on the same computer, streaming and recording at once.

Not tested here: Windows (PowerShell, performance counters, nvidia-smi and the hardware encoders are covered by unit tests on sample output only); real Wi-Fi bands; OBS and vMix through the desk.

## Round 153: the stream bar's transition row fits, and the Windows end-to-end check reports why the tour stayed open

**Transition row.** In a narrow right column, the row ran off the edge, and the effect list was squeezed to nothing. Changes:
- The separate "Transition" label is gone. The effect list now carries the name: it reads "Transition: Crossfade".
- The length list is narrow and fixed ("500 ms").
- The saved list takes what is left.
- Checked in the real app with the window at 1024, 1366 and 1680 pixels wide: nothing spills out of the panel.

**Windows end-to-end check.** On the Windows runner, the getting started tour stayed open after "Skip tour", and every later step was blocked behind it. It could not be reproduced on Linux at any window size (800×600 to 1680×1000), and the page was not busy. The test now handles it:
- if the tour is still open 5 s after Skip, it saves a screenshot and `tour-still-open.txt`, then closes the tour with Escape;
- the text file records the window size, where the button is, what is under it and whether the tour was marked as seen;
- the Windows workflow uploads that file with the reports.

The cause is not known yet. The next Windows run will show it.

## Round 152: saved layouts in macros, two cameras in Equal, a live picture of the draft

**Saved layouts and transitions in macros.** A macro step can now switch to a saved camera layout (stream, projector or both) or set a saved stream transition. Like the other steps, it uses the saved item as it is when the macro runs. If the item has been removed, that step is skipped with a note, and the rest of the macro still runs.

**Equal with two cameras.** In the Equal layout, the other picture can now be a second named camera instead of the slides. You choose it under "The other picture" in the Equal settings, for the stream, the projector or both.
- Choosing a second camera is locked until **Two cameras at once** has run on this computer (Settings › Camera). The check:
  - opens the first camera alone for 6 s, then both for 10 s;
  - counts the pictures each camera really sends, and samples LeurCast's and the computer's processor use;
  - keeps the result with the date: smooth, usable with care, or not recommended.
- A result of "not recommended" keeps the choice locked.
- The second camera is shown only once it plays. Until then, or if it fails, stops sending pictures or turns out to be the camera already in use, the slides stay in that picture. The stream never shows an empty box. After a failure it is tried again every 5 s, and the stream log says why.
- Two cameras cost twice the camera work, so run the check on the church computer itself, with the real cameras and ideally with the stream running. Here it was only tested with Chromium's fake cameras.

**A live picture of the draft.** Streaming layout now draws the layout you are arranging for real, before you apply it. It shows the live camera, the slide the audience screen shows now, the Equal background and the stream layout's box. "Show the diagram" switches back to the plain diagram. The camera is drawn only when the Live monitor may show it (Settings › Camera).

## Round 151: saved transitions and saved camera layouts

Asked after Round 150: the two recommendations at the top of its list, "Transition presets" and "Camera layout presets".

**1. Saved transitions.**

- A saved transition is a name for an effect and its length.
- Three come ready (Soft: Crossfade 1 s, Quick: Crossfade 300 ms, Glide: Move 750 ms). They can be renamed, changed or deleted like any other, up to 24.
- Where you pick one:
  - **the stream bar**, next to Transition: a "Saved…" list, plus a bookmark button that saves the transition in use when it is not saved yet;
  - **each scene step**, next to "Into this step".
- **Streaming layout › Saved transitions** lists them: rename, change the effect or length, **Use** (makes it the stream bar's transition; "In use" when it already is), delete, and **Save the stream bar's transition**.
- Picking one **copies** the effect and length. So renaming, changing or deleting a saved transition never changes a scene that already uses it, or breaks it. The list shows the saved name while the transition in use is the same.

**2. Saved camera layouts.**

- A saved camera layout is the whole layout:
  - the kind (Corner, Side by side, Equal…);
  - the size and the corner;
  - for Equal: the side, size, space and height;
  - the background.
- **Streaming layout › Saved camera layouts**: **Save this layout** saves what you are arranging (the button says "Saved as …" when it already is). Each saved layout has a small drawing, its name (rename in place), **Load** (puts it in the arranging area, so you check it and press Apply), replace with what you are arranging, and delete. Up to 24.
- **The camera strip** (Camera on, in the bottom bar) shows a **Saved** group. One click puts the whole saved layout on the stream, the projector or both (the strip's "Camera on" choice). The one in use is lit.
- **The phone remote** shows the saved layouts under "Camera on the stream"; a tap puts one on the stream. It needs the Camera permission, like the other camera buttons.
- **Control API and Companion**:
  - `/do/camera-preset/<id>` (the stream);
  - `/do/camera-preset/<id>/screen` (the projector);
  - `/do/camera-preset/<id>/both`.
- A saved layout put on the stream is a camera change, so it uses the stream's transition (Move glides it).

**Checked**:

- 11 new tests, covering:
  - validation of both settings;
  - copies, not references;
  - matching whatever the field order;
  - the phone command and its permission, the Control API paths, the phone state;
  - the phone page script still parses.
- In the real app (fresh profile, a fake camera), each of these worked with no page errors:
  - saved Equal and Corner, loaded Equal and applied it (stream: equal);
  - clicked Corner in the camera strip (stream: pip, projector unchanged, Corner lit);
  - picked Glide in the stream bar (move/750);
  - changed to Wipe and saved it with the bookmark (the list then showed "Wipe, 750 ms");
  - picked Soft in a scene step (crossfade/1000).
- Full test suite, build and e2e passed.

**Not tested here**: the phone buttons on a real phone (the page and the command are tested), and a real camera, OBS or projector.

## Round 150: a transition for each scene step, two equal pictures on a background, and a Streaming layout workspace

Asked after Round 149, with two pictures: an OBS preview of "side by side" (the video in a tall slot with black bars above and below it) and the module bar with room next to Stage layout. The 5 GHz Wi-Fi fix is provisionally resolved by the user; nothing changed there.

**1. A transition for each step of a scene.**

- In **Pre-service scenes**, each step has its own **Into this step** choice: the stream's own (the stream bar's transition, as before) or Crossfade, Move, Fade through black, Cut, Slide, Wipe or Zoom, with its own length (250 ms to 3 s). For a presentation step it is used **into each slide** of it.
- How it works: the step's transition travels with the step's content in the same change (`SceneInfo.transition` is set by the engine in the same reducer step as the slide, the video or the countdown). The stream page uses it only when the step changes, so a camera or layout change in the middle of a step keeps the stream bar's transition.
- Old scenes without a transition load and play as before.
- Measured on the stream page (Round 149 method): no black frame, the copy of the old picture is gone by 1 s, sound untouched (transitions never touch sound).

**2. Two equal pictures on a background (the reference picture).**

- New camera layout **Equal** ("Two equal pictures on a background"), next to Side by side.
- The slides (or a video in their place) and the camera are two boxes of **the same size, each in its 16:9 shape**: nothing is stretched or cut, and a 16:9 video fills its box with **no black bars**. On a 4:3 output the boxes keep 16:9 too.
- You set:
  - which side the camera is on;
  - **the size of both** (the width they take together, 50–100%; resizing one resizes the other);
  - **the space between them** (0–10%);
  - **up and down** (0 top, 50 middle, 100 bottom).
- A **background** around them: a colour, a blend of two colours, a picture, a silent looping video or a motion loop, with darkening. It uses the same picker as the stream layout (one shared `BackgroundFields`, not a copy). Both pictures get rounded corners and a soft shadow.
- It works on **the stream** (and so the feed for OBS and vMix and the recording) and, optionally, on **the audience screen** (Settings › Camera › On the projector), each with its own settings. The camera strip, the phone remote and the Live monitor know it.
- A change of size, place or background on the stream is a camera change, so it uses the stream transition (Move glides it).
- Checked:
  - On the stream page in Chromium, with a fake camera and a test video: Side by side shows the old black bars; Equal shows two 512×288 boxes (16:9, equal) on the background. Pictures in `r150-equal-*.png`.
  - In the real app on the projector path (the Live monitor draws like the audience screen): the gradient and two equal boxes, the fake camera on the right, the stream left alone.

**3. Streaming layout (new button next to Stage layout).**

- A workspace for what online viewers, the feed for OBS and vMix and the recording see. It reuses what the stream already has rather than a second copy:
  - **Camera on the stream** with preset cards (Slides, Camera, Corner, Slides in corner, Side by side, Equal, Words on camera), a large drawing and all the size, place and background controls. Changes are a **preview** ("Preview: not on the stream yet") until you press **Apply to the stream**; **Back to what is on the stream** throws the preview away. Changes made elsewhere meanwhile (the camera strip, the phone, a macro) are followed while nothing is waiting to be applied.
  - **The stream now**: the stream bar itself (send to stream, own videos, scenes, layout switch, transition, monitor).
  - **Stream layouts** (background, the program in a box, logo, words with {time}, {date}, {church}) and **Pre-service scenes**, each opening its editor.
- It changes **only the stream**: the camera layout it applies is the stream's (`camera.stream`); the projector's (`camera.screen`), the audience layout and the stage layouts are not touched. Checked in the real app: before Apply the stream setting stayed "off", after Apply it was "equal", the projector's setting was unchanged, and no page errors.
- Named in all 14 languages. It can be hidden like the other tabs (Settings › Screen layout).
- **Scenes can be copied** (Copy, next to Delete), with their steps, layouts and transitions.

**4. Recommendations (evaluated; not built this round unless said).**

- **Already there**:
  - Scene presets: save, rename, now copy.
  - Saved stream layouts, with duplicate.
  - Layout preview before applying: new here, for the stream camera.
  - Smooth camera switching: Round 141 keeps the old camera open while the new one starts; Round 149 crossfades between them.
  - Independent outputs: the audience, stage and second screens and the stream each have their own content and layout.
  - Automatic recovery: camera stall watchdog, reconnecting senders, camera retries.
- **Worth doing next, in this order:**
  1. **Transition presets**: name and save a transition (type and length) and pick it from the stream bar and scene steps. Small and safe.
  2. **Camera layout presets**: save several "Equal"/"Corner" setups by name (as stream layouts are saved), switchable from the camera strip and the phone.
  3. **Equal with more than one camera** (two cameras side by side, or slides plus two cameras) once named cameras can be open at the same time. Opening two cameras at once doubles the camera work, so it should come after measuring CPU on the church PC.
  4. **A preview monitor for the stream** that shows a draft layout drawn live (today the draft is drawn as a diagram, and the stream monitor shows what is live).
- **Not recommended now**: a free-form scene compositor like OBS's (any number of sources anywhere). It duplicates OBS, costs CPU and GPU on the church PC, and adds many ways to get the stream wrong during a service; the fixed layouts with backgrounds cover the reference picture.

**Not tested here**: a real camera (a fake camera device was used), a real OBS or vMix reading the feed, and a real projector. The OBS and vMix steps elsewhere in this README were written from memory.

## Round 149: scenes that play on, smooth stream transitions, the phone remote on 5 GHz Wi-Fi, and the camera on other PCs

Asked after Round 148, with the logs of v0.6.3, v0.6.7 and v0.7.0: continuous playback in scenes with two videos, the phone remote on 5 GHz-only Wi-Fi, transitions between camera layouts, camera and slides, sources and scenes, and the camera on other PCs.

**Scenes and continuous playback: what the logs show, and what was fixed.**

- **The two-video scene itself plays continuously.** At 14:59 (v0.7.0) the scene "YFAN Videos" played the first video to its end (213.3 s). It started the second 7 ms later, played that to its end (195.2 s), then went back to the first. Tested the same way here (two videos, then round again).
- **The scene that stopped in the middle (13:41:05, v0.6.7).** It ended 128 s into a 213 s video with "ended: the stream follows the audience screen". Nothing else was logged at that moment. Only two things send that: **Follow audience** in the stream bar, and **End Live** (the button, its shortcut or a clicker's "clear all"). End Live also brought the stream back to the audience screen (Round 142), and so it ended a running pre-service scene. **Now** End Live clears the audience screen and leaves a running scene alone, and the log says so ("End Live cleared the audience screen; the scene … plays on on the stream"). Stop scene and Follow audience in the stream bar still end it. With no scene playing, End Live still brings the stream back to the audience screen, as before.
- **The log names who ended a scene**: the operator window, or a phone, the Control API or Companion.
- **A misleading log line.** When the scene moved to its next video, the log said "The stream shows its own content: … Phil Wickham …", naming the video *before*, which read as if the first video was played again. That line is now left out when a new video starts; the next line names the new video.
- **The start of the next video.** At 15:05:58 the log had "could not decode the video picture fast enough (3 short waits)" right as the next video started. The stream page now loads the scene's next video in advance (the step's video is known), and takes that loaded copy when the step comes. The old picture stays on until the new video shows its first picture (at most 4 s), so there is no black frame between videos.
- **The picture late behind the sound (v0.6.7, 0.7–1.1 s).** Root cause: after each short stop of LeurCast's main thread (about 1 s, during the lip sync check that Round 148 split up), the stream's sound gave up all but 1 s of what it owed. From then on the sound timeline was behind for good, and ffmpeg held the pictures back to match it. **Now** the sound catches up a gap of up to 10 s in the next calls. Only a longer gap (a computer asleep) is skipped, and then the picture's clock and the video's sound skip the same time, so they stay together. Tested with a 1.4 s hold-up, three 1.4 s hold-ups in a row, and a 60 s gap.

**Transitions on the stream (new).** The stream bar has a **Transition** row: Crossfade, Move, Fade through black, Cut, Slide, Wipe and Zoom, from 250 ms to 3 s (default Crossfade, 500 ms). It is used on the stream, the feed for OBS and vMix and the recording, whenever the program changes:

- camera layouts and positions: slides only, camera in a corner, camera only, side by side, lower;
- camera to slides and slides to camera;
- another camera;
- the stream's own content: slides, videos, the countdown, scenes, Follow audience;
- a stream layout turned on, off or changed.

How it works:

- The old picture is copied and laid over the new one, which is put in place underneath; the copy then fades, wipes, slides or zooms away.
- A video or camera in the old picture is copied as its last picture. The same camera stays live in the copy, with its last picture under it so the copy is never an empty box.
- When the new picture is a video or another camera, the copy waits until it shows its first picture (at most 4 s). That is the no-black-screen rule.
- **Move:** a change of camera layout or position, or a layout's program box, glides to the new place instead of crossfading. With Crossfade chosen, those changes glide too.
- **Cut** is immediate, as before Round 149.
- Sound is not touched by a transition (video sound, microphone and music go on as they are), so there is no audio gap.

Measured here on the real stream page, with Chromium's test camera and two test videos:

- slides → camera in a corner;
- the corner moving (Move);
- corner → camera only (Wipe, 0.8 s);
- camera only → slides (Fade through black, 1 s);
- video 1 → video 2 (Crossfade): the brightness went smoothly from 119 to 103, never towards black;
- video 2 → video 1 (Cut);
- a layout turned on.

No script errors. The pictures are attached.

**Phone remote on 5 GHz-only Wi-Fi.** The phone remote is plain HTTP and server-sent events on port 8686, to the computer's IPv4 address. Nothing in that depends on the Wi-Fi band: a phone on 5 GHz reaches it the same way as on 2.4 GHz. The firewall rules (Round 86/87) cover all network profiles. So when it works only with 2.4 GHz turned on, the cause is almost certainly in the router or the Wi-Fi network, not in LeurCast:

- the 5 GHz network has its own name, which Windows may mark Public;
- the router keeps 5 GHz clients apart ("client/AP isolation", "private Wi-Fi", guest mode);
- the 5 GHz network gives another address range than the computer's.

This could not be tested here (no Wi-Fi). What LeurCast now does:

- The connection check shows the computer's Wi-Fi, band and channel (read from Windows in any language; the band from the channel when Windows does not say it).
- The advice for "not on the same network" and "does not answer" names the 5 GHz case and where to look in the router.
- LeurCast watches the network every 15 s. When the address changes (switching Wi-Fi, 2.4 ↔ 5 GHz, a new address), it logs the new phone link and runs the connection check again, with every problem in the log. Phones need the new link (or the QR code) only when the address changed.

**The camera on other PCs (v0.6.3 log).** The camera failed to open for about 6 minutes with NotReadableError (another program, or the projector window, holding it). The retries were not in the log, because the same message was shown only once. Now:

- When the camera's asked mode is refused (OverconstrainedError, NotReadableError, AbortError), it is opened again in the camera's own default mode.
- After a stall it is closed and opened again 1.5 s later, which gives the driver time to let go.
- It is tried every 5 s, then every 10 s after 12 failures.
- The log shows the 1st and every 12th failure with the count and advice, and "(after N tries)" when it opens.
- 10 s after it opens, the log shows the frame rate the camera really sends. 15–20 a second instead of 30 is usually the camera's own low-light setting in a dim room, which LeurCast cannot change; more light, or turning off low-light compensation in the camera's settings, gives the full rate.
- Not tested on other hardware here (one test camera). The new log lines show how it goes on another PC.

- Tests: 1,852 unit tests pass (23 new), 8 of 8 end-to-end tests.

## Round 148: the OBS/vMix feed smooth with videos, layouts in pre-service scenes, and the layout in the stream bar's monitor

Asked after Round 147: "check the OBS feed link why it is hanging or laggy when I play any video and camera to Stream follows audience. The start Layouts in scenes + Bar monitor shows layout."

**The feed for OBS and vMix: two causes found and fixed.** Measured here the way OBS reads it: one connection to the feed link, the bytes timed every 100 ms and the pictures decoded with ffmpeg, the stream following the audience screen, with a 1080p 30 fps test video whose every picture carries its own number as a bar code, then the video with the camera in a corner, then the camera alone (Chromium's test camera).

- **Lag (the video stuttering).** The video kept its speed (1.00x) but moved unevenly: in a 5 s stretch up to 33 of the 150 frames repeated the picture before and 33 jumped two pictures (0, 2, 0, 2: the look of 15-20 fps), in waves. A log of every picture the stream page painted showed why. The page was fine: every picture of the video was painted, none missed. But Chromium paints each video picture twice, 2-5 ms apart. The second copy was held back 20 ms by the capture's paint limiter and then reached the stream's clock as a picture of its own. The clock keeps one unsent picture so none is lost (Round 127), and this copy pushed out the real next picture, so that one was lost and the copy went out instead. **Now** a paint within 8 ms of the one before counts as the same moment and only refreshes that picture. Measured again: 146-149 of 150 frames step exactly one picture, the rest at most 3 repeats or 1 jump in a 5 s stretch, with the camera too.
- **Hanging (the feed stopping).** Every 20 s while a video with sound played, the feed sent nothing for 0.8 s (OBS sees that as the source freezing), at the moment LeurCast's lip sync check (Round 135) compared the stream with the video file. The comparison ran on LeurCast's main thread, which also hands the feed to OBS: about 1 s of work in one block here (13 sound comparisons of about 80 ms, plus the pictures), longer on a slower PC. **Now** the comparison runs in slices of at most 6 ms, giving way to the feed between them. Measured again: no gap at all, also while the check ran. The check's results are the same (tested).
- Not measured on your PC: the 2-5 ms double paint was seen on Linux here; on Windows the 8 ms window covers the same, and a paint 8 ms or more after the one before still counts as new, as before. With a real camera and your video, the log line "Stream drawing, last 5 s" shows how it goes there.

**Layouts in pre-service scenes.** In *Pre-service scenes*, each scene now has **Stream layout while it plays** and **When it ends** (Leave as it is, No layout, or a saved layout). The first is used when the scene starts. The second is used when it ends: stopped, other content sent to the stream, Follow audience, or the countdown at zero. Starting another scene uses that scene's own layout instead. A layout deleted since is written to the log and the scene plays on. Phones, the Control API and Companion start scenes as before, so their scenes change the layout too. Checked in the real app: a scene with "Before service" while it plays and "Sermon" when it ends; the feed showed the countdown in the red "Before service" layout; at zero the stream followed the audience screen in "Sermon"; stopped by hand, the same.

**The stream bar's monitor shows the layout.** With a layout on, the monitor under the stream bar shows the stream's whole picture: the background, the program in its box, the logo and words. It also shows while the stream follows the audience screen; the slide is shown still there, because the Live monitor plays it. Checked on screen during a scene and after it (pictures above).

- Tests: 1,829 unit tests pass (13 new), 8 of 8 end-to-end tests.

## Round 147: saved stream layouts, and the camera behind the countdown on the stream

Asked after Round 146: "Several saved layouts + Camera behind countdown".

- **Saved stream layouts.** The Layout editor now keeps several layouts by name (up to 20): pick one from the list, rename it, **New**, **Duplicate** or delete it. Tick **Use this layout on the stream** on the one the stream should show and Save. A layout made in Round 146 becomes "Layout 1" by itself (still on the stream if it was).
- **Switching** is one step from anywhere: the list next to the stream bar's **Layouts** button (a layout, or *Layout: off*), the phone remote's "What the stream shows" card (Off and a button for each layout, the Screen permission as for the rest of that card), the Control API (`/api/v1/do/stream-layout/<id>` and `/api/v1/do/stream-layout/off`; `streamContent.layouts` and `streamContent.layout` in the status) and **Companion module 1.5.0** (the action "Use a stream layout", the feedback "A stream layout is on the stream", the variable `stream_layout` and a preset for each layout and Off). The stream changes at once; the audience screen never changes.
- **The camera behind the countdown is now on the stream too.** A countdown with a camera background (Countdown › Background › Camera) showed the camera on the projector but only the countdown's colour on the stream. The stream page now opens that camera itself, with the same code as the stream's camera scene (found by its name, opened again if it stops sending pictures, the countdown's colour until it plays), draws it darkened as on the projector and puts the countdown over it. It shows inside a stream layout's box too. The camera's microphone is never used for it. OBS's audience page and phones still show the countdown's colour (they never open a camera). A countdown with a design has no camera, on the projector as on the stream (the design draws its own background).
- **Checked in the real app**, reading the feed with ffmpeg as OBS would, with a blue verse on the audience window: two layouts made by clicks in the editor ("Sermon": program at the right, words; "Before service": a dark red background, program in the middle, "Welcome to Grace Church · 1:31 PM"); the feed showed the one in use, then the other after switching from the stream bar, the full verse after `stream-layout/off` from the Control API, then the other again; an unknown id was refused (409); the phone's buttons switched to Sermon and Off. Then a countdown with the computer's test camera behind it (Chromium's fake camera, a moving green picture with a frame counter): the feed showed the camera moving behind the ring and the words, as the audience window did, also inside the "Before service" box; after the countdown, the verse again. A real USB camera was not tried here; on Windows a camera that only one program at a time may open can fail on the stream while the projector has it (the stream then shows the countdown's colour, and the log says so), as with the stream's camera scene.
- Tests: 1,816 unit tests pass (8 new; two older tests updated for the camera now on the stream), 8 of 8 end-to-end tests.

## Round 146: countdown designs on the stream, the stream layout and a stream background

Asked after Round 145: "Stream countdown designs + Stream layout design + Stream background layer".

- **Countdown designs on the stream.** Until now the stream page (the stream, the feed for OBS and vMix and the recording) drew a countdown design in its plain look. It now draws the design itself: the built-in designs, the premium photo and live (canvas) designs, the scenes, and your own designs from the Countdown designer, with their fonts, motion backgrounds and text that changes during the countdown. It is the same drawing code as the projector, in a small page of its own (`/stream-countdown`) that the stream page holds in a frame; the time comes from the same timer. The countdown button no longer warns that the design is missing. **Still not on the stream:** a camera behind the countdown (the design shows without it, and the button says so). In a development run without a build (`npm run dev`), the stream keeps the plain look.
- **Stream layout** (new **Layout** button in the stream bar): a canvas the size of the stream with
  - **a background**: a colour, a blend of two colours, a picture or a silent looping video from the media library, or a motion loop, with Darken;
  - **the program** (everything the stream shows: slides, the camera scene, web pages, videos and the countdown) in a box that you size and move by dragging, or with Full / Left / Centre / Right, with rounded corners, a border and a shadow;
  - **layers over it**: a logo or picture, and words (font, size, colour, bold, align, shadow, a plate behind them) with `{church}`, `{time}` and `{date}` filled in; show/hide, see-through, order, up to 12.
  Tick **Use this layout on the stream** and Save. It changes only the stream page: the audience screen, the stage display, the phone remote and the OBS audience page stay as they are. Props, messages and Black still cover the whole stream. The bar shows **Layout on** while it is used.
- **Checked in the real app**, reading the feed with ffmpeg as OBS would: the ring, a premium photo design, a live design, a scene, a design of your own and the stream's own countdown with a live design while the audience window showed black, each against the audience window's picture; a running countdown read from the feed at one frame a second (4:56, 4:52, 4:48 while the audience showed 4:44: the feed's usual delay of about 3 s). Then a layout made by clicks in the editor (a blend, the program at the right, the church's name with the time, a logo dragged into place): the feed showed it with the blue verse in the box while the audience window stayed full-screen blue; the countdown with the ring design inside the box; and the full program again when the layout was turned off.
- Not measured: how much extra work the frame and a video background add to the capture on a slow PC (a video background is one more video to decode).
- Tests: 1,808 unit tests pass (11 new), 8 of 8 end-to-end tests.

## Round 145: pre-service scenes on the stream, and the countdown screen on the stream

Asked after Round 144: "Pre-service scenes", from the stream layout plan: a saved scene (a countdown, a promo video, an announcements rotation) that plays on the stream while the audience screen shows something else.

- **Found first: the countdown screen had never reached the stream.** LeurCast's stream page (the stream, the feed for OBS and vMix and the recording) and the OBS audience page did not draw it at all. With the countdown on the projector, the feed showed only the slide under it (checked before any change: the audience window red with 5:00, the feed black). Only timer props reached the stream, as text.
- **The stream page now draws the countdown screen** in its plain look: the background (colour, blend, picture, video or motion loop, darkened), the caption, the big time with its movement (progress ring, pulse, flip and the others) and the last-ten-seconds alert, and the end words. The time is counted on the page between updates, so the seconds turn over on time. It shows on the stream while the audience screen shows the countdown (as the projector does), and as the stream's own content (below). **Not drawn on the stream:** a countdown design (built-in, premium or your own) and a camera behind the countdown; the stream then shows the plain look with the countdown's colours and words, and the countdown button says so.
- **Countdown on the stream only:** a timer button in the stream bar (and on the phone, in the Control API and in Companion) shows the countdown screen on the stream while the audience screen goes on as it is.
- **Pre-service scenes.** In the stream bar, the gear opens *Pre-service scenes*: make scenes from the countdown screen (for some seconds), a video from the media library (to its end, with its sound on the stream) and the slides of a presentation (some seconds each, for announcements), in any order. **Play** runs the scene on the stream, round and round; the bar shows where it is (*Welcome · 2/4 · Promo*) with **Stop**.
- **When it stops:** when you send something else to the stream, press Follow audience or Stop (the stream keeps what it shows), and, with the box ticked, by itself when the countdown reaches zero: the stream then follows the audience screen, ready for the service. Playing a scene starts the countdown if it had not been started. Black and the video buttons do not stop it. A deleted video or presentation, and slides with a web page, are left out (named in the log and on the bar's tooltip).
- **Phone remote:** the "What the stream shows" card has **Countdown**, a **Play** button for each saved scene and, while one plays, where it is and **Stop scene** (the Screen permission, as before).
- **Control API:** `/api/v1/do/stream-content/countdown`, `…/stop-scene` and `/api/v1/do/stream-scene/<scene id>`; `streamContent` in the status has `countdown`, `scene` (name, step, label) and `scenes` (the ids to start one).
- **Companion module 1.4.0:** the action "Play a pre-service scene on the stream" (pick from the list), Countdown and Stop scene in "What the stream shows", feedbacks "Stream shows the countdown screen" and "A pre-service scene plays", the variable `stream_scene`, and presets: Countdown, Stop scene and one button per scene. Checked by the module's tests against the server's parser; not run inside Companion itself.
- **Checked in the real app**, reading the feed with ffmpeg as OBS would, with a blue verse live on the audience window: the countdown on the feed while following the audience screen and as the stream's own (pictures above: red, the ring, 4:55 then 4:45); then a scene of the countdown (6 s), a 20 s test video and two green announcement slides (4 s each), with the countdown set to 50 s. Read from the feed at two frames a second: countdown, then the video (its flash every 2 s), then the slides for 8 s, the countdown again, the video again, and the audience screen's blue at about 50 s when the countdown reached zero. The audience window stayed blue the whole time. The scene was then started, read and stopped from the Control API, and played, shown and stopped from the phone page; the editor saved a scene made by clicks. The sound of a scene's video uses the Round 143 path and was not measured again.
- Tests: 1,797 unit tests pass (13 new), 8 of 8 end-to-end tests.

## Round 144: what the stream shows, from the phone, the Control API and Companion

Asked after Round 143: step 4 of the stream layout plan, the phone remote and Companion buttons for the stream's own content.

- **Phone remote, Actions tab: "What the stream shows".** It says whether the stream follows the audience screen or shows its own content (and what), with **Follow audience** and **Stream black**. While the stream plays its own video: the name and time, **play / pause**, **from the start** and **loop**. The audience screen is never touched from this card.
- **Phone remote, Slides tab: "Audience screen | Stream only".** With Stream only chosen, a tap sends that slide to the stream alone (the same as Send to stream in LeurCast; a web page is refused in LeurCast with a toast giving the reason; that case was not tried in the real app). The choice goes back to Audience screen when the page is reloaded.
- **Who may use it:** the Screen permission, like Black and the audience video. A person with only Slides gets "Your access does not include that". The church can hide or move the card in the phone remote designer ("What the stream shows", after "Video on the screen").
- **Control API (Stream Deck, Companion, anything that can send a web request):** `/api/v1/do/stream-content/follow`, `…/black`, `…/play-pause`, `…/play`, `…/pause`, `…/restart`, `…/loop`, and `/api/v1/do/stream-send/<slide id>`. `/api/v1/status` (and the live WebSocket and event stream) has `streamContent`: mode, black, label and the video's name, playing, loop, place and length. The place is in whole seconds, so buttons are told at most once a second.
- **Companion module 1.3.0:** the action "What the stream shows" (the seven choices above); feedbacks for following, own content, stream black, own video playing and looping; variables `stream_content`, `stream_video` and `stream_video_time`; and presets: Follow (green while following), Black (red while black), the video's play / pause with its time, from the start, and loop.
- Black and the video buttons need the stream to show its own content. If it is following the audience screen, they answer "The stream follows the audience screen. Send something to the stream first." rather than doing something unexpected.
- **Checked in the real app** with a song live on the audience screen and the phone page in a phone-sized browser. The phone's Stream only tap put the Chorus on the stream while the audience screen kept the Verse. Stream black and Follow audience worked from the phone. Play / pause worked from the phone, the Control API and the Companion module's own client against the running app, as did loop, from the start and Follow. The status and the Companion lights and variables followed. A slides-only person got 403. The audience screen showed the Verse from start to end.
- Tests: 1,784 unit tests pass (10 new), 8 of 8 end-to-end tests.

## Round 143: videos on the stream alone, in step with their sound

Asked after Round 142: play videos on the stream without the audience screen, as the next step of the separate streaming layout.

- **What it does.** Pick a video (in the media library, or a video slide) so it shows in Preview, then **Send to stream**. It plays on the stream, the feed for OBS and vMix and the recording, with its sound. The audience screen goes on with whatever it shows, including its own video.
- **The Stream strip** shows "Stream: own video" with the video's poster and name, a progress bar, the time, and **play / pause**, **from the start** and **loop**. The video ends on its own and holds its last picture; play starts it again. Another slide sent to the stream, **Follow audience** or End Live takes it off.
- **How the sound stays in step.** Since Round 132, a video's sound on the stream is not the browser's. LeurCast decodes it from the file with ffmpeg and places it by one clock, and the stream page's picture follows the same clock. For the audience screen's video, that clock follows the audience window's playback. For the stream's own video, nothing else plays it, so the clock is kept in main: it starts at 0 when the video is sent and moves with play, pause, from the start and loop. The rest is the same code. The picture and the sound read one clock, so they cannot drift apart.
- **Sound rules.** While the stream plays its own video, only that video's sound is on the stream: the audience screen's video is not heard there. Music and the microphone go on as before. Back on Follow audience, the audience video's sound returns.
- **Length.** A video the library has not measured yet (just imported) gets its length from the file (ffmpeg), so it still ends on time and shows its progress.
- **Web pages** are still refused on the stream alone (they are a picture of the audience window).
- **Checked in the real app** with the audience window playing a blue clip with a 300 Hz tone, and the stream sent a black clip with a white flash and a 1 kHz beep together every 2 s. The feed for OBS was recorded and measured:
  - The audience window stayed blue and kept playing its video throughout.
  - The feed showed the stream's clip, with no trace of the audience's tone (300 Hz level 6 against 7,269 while following). The tone came back after Follow audience.
  - **Sound against picture** (flash to beep) over three runs: the stream's own video measured +60 to +77 ms, then −40 to −14 ms, then −4 to +20 ms (median 17 ms). The same clip played the usual way, on the audience screen, through the same feed: −14 to +29 ms, then +6 to +37 ms (median 22 ms). LeurCast's own lip sync check on the stream said 36 and 38 ms for the stream's own video, 25 and 34 ms for the audience video. One frame is 33 ms. The two paths are the same within about one frame; the spread between runs comes from this test machine's software drawing.
  - Pause held the place (17.0 s), play went on from it, the video ended by itself at 20.0 s, and from the start played it again.
- Tests: 1,774 unit tests pass (6 new), 8 of 8 end-to-end tests.

## Round 142: what the stream shows on its own (Send to stream), stream-only graphics, and the OBS recording and log checked

Reported: OBS streaming now works; please check the recording (MKV) and the log for stability, quality, A/V sync, dropped frames and performance, and fix what remains. Then build the separate Streaming Layout, carefully, without changing what works.

- **The recording (LeurCast-2026-12-22-1528.mkv), checked frame by frame.**
  - 1280×720, 30 fps H.264 and 48 kHz stereo AAC. 230.64 s long, which matches the log ("230.6 s, recorded for 231.7 s"). The 26,113-minute problem of Round 141 did not come back.
  - Video: 6,919 frames, exactly 30 per second, no gap over 34 ms, a keyframe every 2 s, and the whole file decodes with no error. Audio: 10,810 packets, none missing, no gap over 22 ms. Video and audio start together (0.005 s apart).
  - The long still parts are black slides (fades in the film) and a slide held on screen. The repeated single frames are the 24 fps film shown at 30 fps, as expected.
  - The camera corner repeated 234 of its frames, in bursts at about 68–70 s, 104–108 s and 140–143 s. It sent about 6 pictures a second for a moment there. That is the laptop's webcam slowing down in low light (it lengthens its exposure), not LeurCast: the rest of the picture kept a full 30 fps in the same seconds. More light on the room, or a camera with manual exposure, avoids it.
  - Sound: silence for the first 8.4 s (a countdown with no sound) and the last 24.6 s (after the video ended; the log says the stream's sound was LeurCast's own, with no microphone chosen). Peak −1.4 dB, average −17 dB: no clipping.
- **The log.**
  - The encoder (Intel Quick Sync) kept up at 1× speed with 0 frames repeated or dropped, and no frame was skipped for the network.
  - Lip sync measured on the stream: the picture was 18–29 ms from the sound (good: under one frame).
  - The feed reader on the other PC (OBS) lost 1 frame, then 302 frames in the 50 ms before it "stopped reading". That is OBS closing its Media Source (a scene change or OBS restarting the source), not a network or LeurCast problem. It came back at 11:25:31.
  - "maxPaintGapMs 611754" was a mistake in the statistics: ten minutes on one still slide counted as a gap in the drawing. **Fixed**: a still page is no longer counted.
  - The feed message for a reader that falls behind told the operator to raise OBS's Network Buffering, which is wrong for most cases. **Fixed**: it now says to check OBS for "Encoding overloaded" (on this PC) or the network between the two computers (cable instead of Wi-Fi). Frames lost in the last seconds before a reader leaves are reported once, as normal, instead of as a warning.
- **New: the stream can show its own content.** A **Stream** strip under the Live monitor:
  - **Send to stream** puts the Preview slide on the stream, the feed for OBS and vMix and the recording only, while the audience screen goes on with the service. Use it for announcements, a countdown, a promo picture, a motion loop, a "we'll be right back" slide.
  - While it shows its own content, the strip turns amber ("Stream: own content") with a small monitor of what the stream shows, a black button for the stream alone, and **Follow audience** to bring the stream back to what the room sees. End Live does the same.
  - Videos and web pages are refused for now, with the reason: a video's sound is made on the stream in step with the audience screen's playback (Rounds 130–136), and web pages are a picture of the audience window. Playing them on the stream alone needs a player of its own and its own A/V sync tests (next step).
  - While the stream shows its own content, the audience screen's video is not heard on the stream. Music and the microphone go on.
  - Nothing is saved: after a restart the stream follows the audience screen, as always.
- **New: Show on for props.** Each prop (logo, text, clock, timer, lower third, scoreboard) has **Show on**: Audience and stream (as before), Audience screen only, or **Stream only**. A stream-only logo or LIVE badge appears on the stream, the OBS and vMix feed and the recording, never on the projector or the Live monitor.
- **Checked in the real app** with the audience window open and a reader of the feed for OBS (colours sampled from both):

  | Step | Feed for OBS | Audience window |
  |---|---|---|
  | Audience red, stream follows | red | red |
  | Send green to stream | **green** | red |
  | Audience goes blue | **green** | blue |
  | Stream black | **black** | blue |
  | Send a video to stream | refused, with the reason | blue |
  | Follow audience (button) | blue | blue |
  | Prop "Stream only" | prop shown | no prop |
  | Prop "Audience screen only" | no prop | prop shown |
  | Prop with no choice | prop shown | prop shown |
- Tests: 1,768 unit tests pass (8 new), 8 of 8 end-to-end tests. The plan and what is still open are in `docs/STREAM-LAYOUT-PLAN.md` (videos on the stream alone, pre-service scenes, a stream background layer, phone and Companion buttons).

## Round 141: camera switching without gaps, a microphone delay for lip sync, a check of every recording, and the OBS findings

Reported before Saturday's service: the OBS feed lags and drops frames; the camera glitches when changing slides, cameras or positions; the voice comes before the lips on YouTube, with freezes of about a second; a recording of a few seconds showed as 26,113 minutes; and a request for a separate streaming layout.

- **Camera switching: the causes.**
  - The stream page (it draws the stream, the OBS and vMix feed and the recording) closed the camera whenever the stream's layout went to Slides, and opened it again on Camera. On Windows, opening a camera is slow, and another program can take the camera in between.
  - Choosing another camera closed the old one before the new one was open, so the slides flashed. The audience screen did the same.
  - The audience screen also reopened a working camera whenever any device was plugged in or out.
- **Camera switching: the fix.**
  - While the projector does not need the camera, the stream page now keeps it open (hidden) for up to 15 minutes after Slides (`browserCameraKeepOf`, `keepCam`). Back to Camera, the picture is there at once.
  - Choosing another camera keeps the old picture until the new one is ready, both on the stream page and on the audience screen (`useCameraStream`). A camera that fails to open still falls back to the slides and says so, as before.
  - A plugged-in device no longer reopens a working camera.
- **Camera switching: checked in the real app** with two fake cameras, with the audience screen and a feed reader open. On the audience screen, the camera opening was slowed by 1.5 s, as a Windows camera can be:

  | | Before | After |
  |---|---|---|
  | Audience screen while switching camera 0 → 1 | 0.97 s with no camera (29 samples) | none (camera 0 until camera 1 shows) |
  | Stream page: opens of the camera for Camera → Slides → Camera → cam 1 → cam 0 | 3 | 3 (the return from Slides opens nothing) |
  | Feed: slide-only frames after the camera showed | 0 | 0 |

- **Lip sync.** The microphone reaches ffmpeg almost at once, but a camera's picture passes through the camera, its USB driver, Chromium and the drawing page first. That is typically 100–250 ms for a USB camera, so the voice came before the lips. LeurCast's own videos were already in step (Rounds 130–136); this applies only to the room microphone against the camera. New: **Microphone delay (lip sync)** in the Stream mixer, 0–1000 ms in steps of 10. It works like OBS's Sync Offset: `adelay` on the audio device's branch, after its clock is evened out. LeurCast's own sound is not delayed. It applies to the stream, the OBS and vMix feed and the recording, whether the recording is read from the program or drawn on its own. Changing it while live restarts the encoder, as the mic level does. Checked with the real ffmpeg: a click on the "microphone" at 1.0 s comes out at 1.2 s with 200 ms, and LeurCast's click at 2.0 s stays at 2.0 s. The value can't be measured from here, because it depends on the church's camera. Test: clap in front of the camera and raise the delay until the sound meets the hands.
- **The OBS feed: where the lag comes from.** Measured in the real app with an ffmpeg reader set up as OBS's Media Source:
  - from a slide change to a decoded picture at the reader: 0.42–0.53 s (median 0.45 s; 12 changes);
  - frames arrived every 36 ms (p50), 64 ms (p99), 71 ms at worst, at 30 fps;
  - no gaps.

  LeurCast's part is therefore under half a second and smooth. The user's OBS screenshot (Round 140) showed **Encoding overloaded** at 18/30 fps, with a Display Capture and a browser source on the same PC. That is OBS's own encoder falling behind, and on YouTube it shows exactly as reported: frozen and skipped pictures, with the sound running ahead (OBS keeps the sound and drops video). The OBS steps in the app now say what to do. This part is written from memory of OBS, not tested here:
  - use a hardware encoder;
  - set Common FPS to the feed's;
  - keep the output no larger than the feed;
  - remove Display Capture or Window Capture of LeurCast;
  - leave Network Buffering at 2 MB. My Round 138 advice of "2 MB or more" is withdrawn: more buffering does not cure drops.
- **The 26,113-minute recording.** Not reproduced. That figure is 435 hours, about 18 days, which looks like a timestamp taken from the computer's uptime somewhere. Checks:
  - an ~8 s program recording made here is 7.5 s long and starts at 0 (ffmpeg exits with code 0);
  - an encoder run whose audio clock started 1,566,794 s (18 days) ahead still made a correct file, because ffmpeg evens each input to zero.

  Every recording is now read back when it is saved (`ffmpeg -i`, which reads only the header and index; the file is never changed), and its real length goes in the log. A recording whose length is far from the time it recorded, or whose timestamps don't start near 0, is logged as a warning that asks for the file's details (`parseSavedFile`, `savedFileProblem`). Checked in the real app: "The saved recording is 7.5 s long (recorded for 8.1 s …)".
- **Independent streaming layout.** This is feasible without touching the existing presentation and streaming paths: a second "stream program" live state that follows the audience by default, plus a stream layout document drawn by the same stream page. It is not for Saturday. The plan and its risks are in `docs/STREAM-LAYOUT-PLAN.md`.
- **Not changed:** the built-in streaming's encoder, senders and relay. The audience, stage and phone remote paths are untouched except for the audience screen's camera switch described above.

## Round 140: camera on the audience screen, the OBS feed's source and camera, and Round 139's timeline steps taken out

Reported with screenshots of the Camera on bar, OBS 33 and Task Manager and the v0.6.0/v0.6.1 log: the camera stayed on the audience display over songs, pictures and web pages with the camera layout "not enabled"; OBS did not show the cameras; CPU over 40% and 2.4 GB; and a request to confirm OBS gets LeurCast's own stream output, not the audience display.

- **Why the camera stayed on the audience screen.** LeurCast keeps two camera settings: one for the projector (audience screen) and one for the stream, which also covers the feed for OBS and vMix, the recording and the web pages. The Camera on bar changes the output picked in its list, which is "the stream" each time the bar opens, and it showed only that output's layout. A camera put on the projector ("both" or "the projector" in the bar, a look, a macro, the phone, Settings › Camera "On the projector") stayed on, over every slide, while the bar said "Slides". The audience window opens the camera only when the projector setting uses it (`sceneUsesCamera(cam.screen)`); slides with a camera box or camera background are the other case, and they show it on purpose. The log has no camera layout lines, so I can't say which of these the user's projector setting came from.
- **The fix.** The bar now shows both outputs: "Projector: Camera · Stream: Slides" (`cameraOutputs`). An output with its camera on that the list isn't changing is marked, with a **Camera off** button next to it. Clicking an output's name picks it in the list. Each change of either layout is logged, naming the output ("Camera: the projector (audience screen) now shows "Camera only" (was "Slides only (no camera)")", `cameraChanges`).
- **Checked in the real app** with a fake camera, the audience window open and an ffmpeg reader on the feed as OBS reads it:

  | Projector | Stream | Audience window: camera pictures shown | Feed for OBS: slide colour / camera |
  |---|---|---|---|
  | Slides | Slides | 0 | 98% / 0% |
  | Camera | Slides | 1 | 98% / 0% |
  | Slides | Camera | 0 | 0% / 100% |
  | Corner | Corner | 1 | 90% / 8% |
  | Camera (picture slide) | Slides | 1 | 99% / 0% |
  | Slides (picture slide) | Slides | 0 | 99% / 0% |

  The bar said "Projector: Camera [Camera off] · Stream: Slides". The Camera off button set the projector to Slides, and the audience window then had no camera.
- **OBS gets the stream output, not the audience display.** The feed (`/feed/program.ts`) is drawn by its own process from the stream page (`/output`, `captureProcess`). It is not a capture of the audience window: it follows the stream's camera setting, and its picture size and transitions are the stream's. The table above shows the projector's camera never reaches the feed.
- **Why OBS showed no camera.**
  - On Windows, a USB camera can usually be used by one program at a time. At 07:12:30 the log says "The stream could not open the camera HP 5MP Camera (04f2:b7e9): NotReadableError Device in use". OBS's own Video Capture Device had it, so LeurCast's feed showed the slides. LeurCast now tells the operator once in 10 minutes (`cameraBusyNotice`), with the two ways out: remove the camera from OBS and let LeurCast put it in the feed, or set the stream's camera to Slides and leave the camera to OBS.
  - In the screenshot, OBS's Media source (LeurCast's feed) is at the top of the list at full canvas. OBS draws the top source in front, so it covers the Video Capture Device listed below it.
- **Round 139's timeline steps taken out.**
  - In the v0.6.1 log, while the feed ran alone, Round 139's `FrameClock.forgive` moved the picture later by 0.2 s steps up to 2.2 s ("went out 223 → 414 → 1054 → 1608 → 2169 ms"). The lip sync check then measured the picture 0.5-2.8 s off its sound.
  - Here, with the encoder held up 4 s three times:
    - with the steps: the picture stayed 1.2-1.8 s late, and lip sync ranged −489 to +433 ms (std 165);
    - without them: it came back to 7 ms, and lip sync stayed −74 to +140 ms (std 47).
  - The clock, the 'G' message and its tests are gone. The feed uses Round 138's rule again, like LeurCast's own stream. Round 139's lower-priority lip check stays.
  - Round 139's reading of the log was also wrong. The "repeats" in the v0.6.1 log come with "painted 0-120". The page draws a new picture only when something on it moves, so a still slide repeats the last picture, as it should. These repeats aren't a fault.
- **CPU and memory with the camera**, measured here in 10 s windows with the feed read and the audience window open (% of one core, all of LeurCast's processes; Linux, software encoding):
  - no camera: 110%, 1.43 GB;
  - camera on the projector only: 128%;
  - camera on the stream only: 165-186%;
  - camera on both: 211%, 1.58 GB.

  Each output that shows the camera decodes and draws it, so a camera on both costs the most. The user's 35-40% of a whole PC and 2.2-2.4 GB on Windows with QSV and a real camera fit this; they don't show a leak. Task Manager's Details tab, sorted by memory, would show which process grows if one does.
- *Not verified here:* Windows, a real USB camera held by OBS, OBS itself, QSV. The OBS source-order and Windows one-camera-per-program notes are written from memory.

## Round 139: OBS feed freezing and jumping, and the audience screen on the same PC

*Round 140 took the frame clock's timeline steps (`FrameClock.forgive`) back out: in the field they left the picture up to 2.8 s off its sound. The lip sync check's lower priority stays.*

Reported after a stream through OBS (LeurCast's own stream was off; the feed carried an audio device mixed with LeurCast's sound): the picture in OBS froze and jumped, the audience display stuttered, and LeurCast used about 2.3 GB (40% of the memory). LeurCast's own stream to YouTube and other destinations is not changed by this round: everything new is switched on only while the drawing runs for the feed alone.

- **What the log showed.** From 05:38 on, the "Stream drawing" lines said `repeats 110-140` of every ~150 frames sent and `waits 150-310`: about five new pictures a second reached OBS; the rest were copies of the one before. ffmpeg takes the pictures in step with its sound, and with the audio device the sound reached it about 1.7 s after its place on the timeline (the speed fell to 0.992x at 05:38 and stayed there). The connection and ffmpeg's queue hold about 1.3 s of pictures, so the connection was full whenever a frame was due; frames went out in bursts when ffmpeg made room, and two of them with no new picture between them repeat it.
- **Reproduced here** with the real frame clock and ffmpeg and the sound 2 s late: 76-82% of the encoded frames repeated (0% with the sound 0.2 s late).
- **The fix (`FrameClock.forgive`).** While the feed runs alone, when the connection was full at most due times of a 1 s window while the encoder took frames at the normal rate, the clock's timeline moves 0.2 s later (up to 3 s); a stuck backlog (Round 94's rule) is given up the same way. Each picture is then taken when the encoder can take it, so each one is new. The picture is then that much newer than its place; the picture offset reports it, so the video's own sound follows it (Round 133). Lining up again (81 times in the log) keeps the shift. Measured: 0 repeated frames with the sound 2 s late (up to 6% with the whole test suite running beside it); in the real app, an encoder held up 2 s recovered with one step and no repeats after it (84 repeats over the run, 126 before). LeurCast tells the drawing process with a new one-byte message ('G') when the feed starts alone, and again when its own stream starts (off) or stops (on).
- **The lip sync check on the feed.** Every 12-20 s while a video plays, the check decodes 8 s of the program and the file with four ffmpeg processes at once: 6.7 s of CPU in 2.4 s for a 1080p video, measured here. In the log, two of four checks could not measure (other sound mixed in). While the feed runs alone, its decoders now run at the lowest priority, and after two failed checks in a row the next waits 60 s.
- **Memory.** Measured here over 6 minutes with the feed read like OBS reads it and a video playing on the audience screen: LeurCast's processes together used 1.6-1.8 GB with no rise (0.8 GB without the feed): the drawing process with its own copy of the page, the encoder and the main process. 2.3 GB on a PC with a camera, the QSV encoder and an audio device is in line with that; one reading cannot tell a leak. Task Manager's Details tab, sorted by memory, would show which process grows if it does.
- **Audience display stutter.** No change to the audience window. With OBS, LeurCast's drawing, two encoders and the camera on one integrated GPU, the audience screen shares the machine; the fix above takes the repeated work out of the feed, and the lip check no longer competes at normal priority.
- *Not verified here:* Windows, QSV, OBS itself, and an audio device (all runs here are Linux with libx264 and an ffmpeg reader standing in for OBS).

## Round 138: offline recording of the program, audience page, SRT, and feed frame drops

Asked for after Round 137: "small issue with the video and audio synchronization and some frame drops", an offline recording while OBS is used (LeurCast did not record then), the audience page, and SRT.

- **Offline recording of the program.** Start recording now saves the encoded program by default (Settings › Recording › "The program (recommended)"): the same picture and sound as the feed for OBS and vMix and the stream, copied into an `.mkv` with no second drawing or encoder (`RecordController` kind `program`, `buildCopyRecordArgs`). It is one more reader of the relay; it starts the program in feed-only mode when nothing else runs it. If the program stops (new streaming size, an error), the file is finished and saved and recording continues in a new file 3 s later. "Its own size and quality" keeps the separate recording (its own drawing and encoder) as before. Older settings record the program (`recordsProgram`: `source !== 'own'`).
- **Frame drops on the feed.** A reader counted as behind at a fixed 3 MB, about 6 s at 4000 kbps but under 2 s at 12000 kbps, so OBS skipped pictures whenever the computer was busy for a moment at high bitrates. `FeedBehind` now measures the program's rate and allows 4 s of it (at least 2 MB) before skipping video, and resumes under 1 s (at least 256 KB). Each reader's skipped frames go to the log with who it is ("the program at 192.168.1.20 did not take the program as fast as it came, so N video frame(s) were left out for it"), at most every 10 s and when it leaves, so a drop can be traced to OBS, the network or LeurCast. OBS advice: Network Buffering 2 MB or more.
- **Audience page.** `/output?view=audience&key=…` is the audience screen for a Browser source: the slide and the screen's own layout, without the stream's camera layout. Remote › Phone, OBS and vMix lists it next to "Stream picture" and "Lyrics only".
- **SRT.** Program feed card › "Also send it over SRT" (UDP port, default 9710; latency 120-2000 ms, default 200; the passphrase is the first 16 characters of the output key). OBS or vMix call LeurCast (`srt://<address>:<port>?mode=caller&latency=…&passphrase=…`). One caller at a time. A copy-only ffmpeg sends the same encoded program (`SrtOutput`, `buildSrtArgs`).
  - *A bug found and fixed while building it:* an ffmpeg SRT listener probes its input first and only then listens. Started ahead of time and left waiting, it held the program from before the wait and then went on from much later; the caller got a jump in its timestamps and its sound came out 0.19 to 1 s away from the picture (measured three times, different every time). Now LeurCast itself holds the UDP port until a caller's first handshake packet (the "doorbell", `udpDoorbell`); then a fresh ffmpeg gets the program at once from its last keyframe (`TsRelay.keepGop` / `addFromLastKeyframe`), probes it in about 0.4 s (`-analyzeduration 500000`) and listens, and the caller's handshake retry connects. While SRT is on, the program keeps running so a caller is answered at once. A knock that does not connect in 10 s (a wrong passphrase) is let go.
- **OBS/vMix SRT steps from memory.** OBS: Media Source, Local File off, Input = the SRT address, Input Format `mpegts`. vMix: Add Input › Stream / SRT › SRT (Caller), hostname, port, latency, passphrase, key length 16. Not checked against a real OBS or vMix here.

Checked here with the built app and `/usr/bin/ffmpeg` 6.1.1: the recording, an OBS-like HTTP reader and an SRT caller (ffmpeg) at once, on a flash-and-beep video with the camera corner. The SRT caller connected 0.25 s after its knock and received 40 s, 1200 frames at 30 fps; the recording 42.1 s, 1264 frames; no frames left out, no decode errors. CPU about 154% for all three. With the doorbell, the SRT copy, the HTTP feed and the recording measured exactly the same lip offset (before it, the SRT copy was about 1 s off); three SRT callers in a row on a looped test program: sound 8-11 ms after the picture. The lip offset of the program itself differed between app starts: -8, -3, 17, 91 and once 248 ms (sound after the picture). The built-in lip sync check (Round 135) corrects this on real videos but cannot match the flash test video, so it did not correct it here; this variation is not solved in this round.

## Round 137: program feed for OBS and vMix

The recommended output from Round 136's audit (`docs/OBS-VMIX-OUTPUTS.md`). OBS and vMix read LeurCast's own encoded stream (the one that goes to YouTube) as live MPEG-TS over HTTP: `http://<address>:<port>/feed/program.ts?key=<output key>`. Camera layout, real web pages, videos with their sound on the stream's clock, motion loops, transitions, props and music come through as LeurCast composed them; OBS or vMix only decode it.

- **No second drawing or encoding.** The feed is one more reader of the stream's relay (`TsRelay`), like a destination or the backup recording. A reader joins at the next keyframe after the PAT/PMT; a reader more than 3 MB behind skips video until it catches up (sound continues), and one 48 MB behind is disconnected.
- **On demand.** No new setting: the feed exists while "Web pages for OBS, vMix and stage tablets" is on, with the output key. The first reader starts the drawing process, sound pump and encoder in a feed-only mode (no destinations; the stream status stays idle and problems go to the log, not to the stream's status). They stop 20 s (`FEED_LINGER_MS`) after the last reader leaves.
- **With the stream.** Starting the stream while the feed runs adds the destinations to the running encoder (no break for OBS). A new bitrate or audio device restarts only the encoder on the same timeline (readers continue at its first keyframe); a new size, frame rate, encoder or ffmpeg restarts everything and the readers are disconnected so they reconnect. Stopping the stream while the feed is read ends only the senders. A main destination that refuses the stream also ends only the senders.
- **HTTP.** `GET /feed/program.ts` (and `HEAD`) answers `video/mp2t` with no length and no chunked encoding (a plain live stream until either side closes), 404 without the output key or with the web pages off, 503 with the reason when the feed cannot start (no ffmpeg).
- **UI.** Remote › Phone, OBS and vMix › "Program feed for OBS and vMix (recommended)": the address for this computer (127.0.0.1) and for the network, copy buttons, the OBS and vMix steps, the quality used and a warning that the streaming settings' audio input goes into the feed, and how many programs read it now. Help topic "Program feed".
- **OBS/vMix steps from memory.** OBS: Media Source, Local File off, Input = the address, Input Format = `mpegts`. vMix: Add Input › Stream / SRT with a URL. Not checked against a real OBS or vMix here.

Checked here with the built app and `/usr/bin/ffmpeg` 6.1.1 reading the feed the way OBS's Media Source does (`-f mpegts -i http://…`): two readers at once (identical bytes), the stream status idle in feed-only mode, the stream started and stopped while the feed ran (no break in the reader, the RTMP copy received the stream), a video with sound plus the camera corner, the real YouTube page, a motion loop, and the linger stop. Lip sync measured on the feed with a flash-and-beep video: sound 23-30 ms after the picture (median), the same as the RTMP copy.

- **Long run.** One reader for 10 minutes: 600.0 s of picture (exactly 18,000 frames at 30 fps) and 600.0 s of sound, no gap and no decode error; LeurCast's memory flat (all its processes about 1.65-1.78 GB, the main process 204-239 MB, sampled every 30 s).
- **A slow reader.** The first build let a reader slower than the stream fall further and further behind: it went back to the picture as soon as its backlog was under the limit, so the backlog never emptied (a reader limited to 60 KB/s got 14 s of stream in 120 s). Now a reader with more than 2 MB waiting skips video until under 256 KB (the sound goes on), and one still behind after 20 s is disconnected, so OBS reconnects at the live point. Measured: a reader limited to 300 KB/s on a 4000 kbps feed got continuous sound and 76% of the pictures, and was about 17 s behind after 75 s, most of it data held in the system's network buffers, which LeurCast cannot see. On a link slower than the feed, lower the bitrate or use a cable.

## Round 136: LeurCast, not CueDeck, in OBS and vMix; the OBS/vMix outputs audited

**Lip sync on the user's PC.** The v0.5.5 recording and log: the stream measured itself at 573 and 567 ms (picture ahead), moved the
video's sound 570 ms, and the recording, measured separately, has the picture 0.61-0.62 s ahead before and 0.04-0.05 s after (the
offline tool reads 42 ms high, so about 0.57 s before and 0-10 ms after). One check in between could not match the sound (an audio
device was mixed in) and was tried again.

**Why OBS and vMix showed CueDeck.** obs-websocket does not send an app name; what OBS shows is the name of LeurCast's Browser
source. It was added as "CueDeck" before the rename (Round 99), and the name saved in LeurCast's settings stayed "CueDeck", so every
later "Add to scene" kept using it. The same for the vMix input.

- Migration 016 changes a saved OBS source name or vMix input name of "CueDeck" to "LeurCast" (a name the operator chose is kept).
- When LeurCast connects and OBS has a source "CueDeck" but none called "LeurCast", it renames it (`SetInputName`); the scenes keep
  it. vMix's input is renamed the same way (`SetInputName`). Each is logged; a source the operator named themselves is never touched.
- The Companion module is now `leurcast-presenter` 1.2.0, with `legacyIds: ["cuedeck-presenter"]` so connections made with the old id
  carry over (Companion's mechanism, from memory). Presets use the connection's own name, so old connections ("cuedeck") and new ones
  ("leurcast") both work. The OBS preset reads "OBS LEURCAST".
- Names people could see were renamed: the stream process's command-line switch (`--leurcast-capture`, shown in Task Manager), its
  temporary profile and other temporary files (`leurcast-…`), the page bridge (`leurcastCapture`), the web mirror's boundary, the
  installer script (`build/leurcast-installer.nsh`), internal markers, CI artefact names, and the "Leave … running" checks in
  docs/missing-modules.md.
- `LEURCAST_STREAM_IN_PROCESS=1` works, and so does the older `CUEDECK_STREAM_IN_PROCESS=1`.

**Kept on purpose (renaming them would break existing installs, files or licences).** Saved ids: the accent theme, the slide
background style and the motion loop `cuedeck` (shown as "LeurCast"), vMix action ids `cueDeckToProgram`/`cueDeckToPreview` (stored in
macros and buttons). File formats: `cuedeck-countdown`, `cuedeck-countdown-pack`, `cuedeck/bundled-bibles`, `cuedeck/plans`.
Licences: the `cuedeck-license-v1` and `cuedeck-activation-v1` hash prefixes (machine ids and activation keys), the licence server's
`CUEDECK_LICENSE_DIR`/`CUEDECK_ADMIN_TOKEN` and its deployment names, the Licence Maker's app id. Compatibility: the old data folder
`CueDeck`, the `X-CueDeck-Key` header, the firewall clean-up of "CueDeck (ping)", the app id `org.church.worshippresenter` and package
name `worship-presenter` (so updates install over old copies), the migration marker `-- cuedeck: foreign-keys-off`. Test-only switches
`CUEDECK_E2E` and the stand-in service addresses. Help and What's new say "CueDeck is now LeurCast" on purpose; older README rounds
are history. A test (`tests/round136.test.ts`) fails if any other "CueDeck" appears in `src/`.

**OBS and vMix outputs.** Audited before building anything, as asked; the findings and the recommendation are in
`docs/OBS-VMIX-OUTPUTS.md`. In short: a Browser source redraws the production in OBS's or vMix's own browser, often on another
computer, where the camera cannot be opened (not a secure address, or the camera already held by OBS), most websites refuse to be
shown (so they appear as the audience screen's moving picture, only while it shows them), and there is no sound by design. The
recommendation is a program feed: OBS and vMix read the production LeurCast already composes and encodes once (camera, real web
pages, videos with their sound in step, loops, transitions) as a live MPEG-TS feed from LeurCast's web server, plus an audience-only
Browser source address. Not built in this round.

**Checked.** Unit tests (the OBS rename against the stand-in OBS, the vMix rename, migration 016, the Companion manifest, and a scan
for any CueDeck left in `src/`), the end-to-end tests, and a real stream with the renamed stream process: the page's reports arrive,
and the lip-sync check corrected a 250 ms offset put in on purpose (241 and 268 ms measured, then 18 ms). Not checked against a real
OBS or vMix (none here).

## Round 135: lip sync measured on the stream itself, and corrected

The v0.5.4 recording still had the stream's picture ahead of its sound, now by 0.19-0.20 s, with an audio device mixed in. The log
said what all logs since round 131 said: the stream page's picture within 7-19 ms of the video clock, pictures going to the encoder
8-9 ms late. So the part that moves the picture on the user's PC is one none of LeurCast's own reports can see (the graphics-card
encoder, the browser's video drawing on that PC, or something else). It could not be reproduced here.

**What changed.** LeurCast now does on the stream what was done by hand with the user's recordings (`src/shared/lipProbe.ts`,
`src/main/lipProbe.ts`, `StreamController.lipTick`). While a video with sound plays in the stream:

- About 8 s of what the encoder sends (MPEG-TS) are kept every 20 s (every 68 s once two checks in a row found it in step).
- ffmpeg decodes them, with their own times (`-copyts`), into 64x36 grey pictures and 8 kHz sound. The video file is decoded the same
  way around the moment that was playing (its sound from the file start, because a seek into AAC sound was 42 ms off here).
- The picture: each moving frame of the file is looked for in the stream (correlation at least 0.9, matched in one place only), and
  the largest group of matches agreeing within 20 ms is taken. It must be at least 12 frames and three times any other group,
  because frames of the file from outside the kept stream find look-alikes somewhere (this was why most checks failed at first).
- The sound: 2 s pieces of the stream's sound found in the file's sound (`findInFile`, score at least 0.6), half of them agreeing
  within 20 ms.
- The lead is the sound's offset minus the picture's. Two checks in a row agreeing within 60 ms and over 40 ms move the video's sound
  by their middle value (`LipFix`, at most ±1.5 s), and that is kept while LeurCast runs.

Every check is logged: "Stream lip sync measured on the stream itself: the picture was N ms ahead of its sound (… pictures matched
with the video file, sound match …)", with "; the video's sound was moved earlier by N ms to match" when it corrects. A failed check
is logged at most every 2 minutes ("Stream lip sync check: …").

**Checked here.** The video's sound was put 250 ms early on purpose (`LEURCAST_TEST_LIP_MS=-250`, a test hook). In the real app with
real ffmpeg: checks read 247 and 240 ms, the sound was moved 243 ms 47 s into the stream, and the next three checks read 20, 24 and
29 ms. The stream's recording, measured separately: 0.25-0.29 s before, 0.01-0.04 s after (that tool reads 42 ms high, see below).
The same code on the user's recordings gives 0.19-0.21 s, matching the hand measurement.

**A correction to rounds 131-134.** The offline tool used for the user's recordings decoded the stream's picture without
`-fps_mode passthrough`, which doubled one frame and made the picture read 42 ms more ahead than it was. Round 134's "0.27 s" was
about 0.23 s; the v0.5.4 lead was 0.19-0.20 s, not 0.23 s. The direction and the conclusions are unchanged.

**Limits.** Not run on the user's PC. A check needs a video that moves and fills enough of the stream picture, and its sound clearly
heard (with a loud microphone over it a check can fail; it is tried again). The correction comes 30-50 s into the first video, and
the video's sound jumps once when it is made. The cause on the user's PC is measured and corrected, not found.

## Round 134: the steady 0.27-0.44 s picture lead came from the audio device's clock

**What the user sent.** A new recording and log with round 133.

**Measured against the original video.**
- The start was smooth, and there was no drift.
- The picture was still a steady **0.24-0.31 s ahead** of the sound, the whole song.
- The new log line said the pictures went to the encoder **8-9 ms** after their place on the timeline. So frames going out late (round 133's guess for the 0.44 s) was not the cause. That measurement stays; it costs nothing.

**Cause.** With an audio device chosen in the stream settings, the encoder mixed the device (first) with LeurCast's own sound, then evened out the device's clock on the *mixed* sound (round 125, against the crinkle on YouTube). The mix's timestamps were the device's. The device stamps its sound with the computer's clock as it arrives, and when such timestamps jump by more than 0.1 s, as they can while a device starts, `aresample` fills the gap with silence. That silence went in front of *everything*, LeurCast's sound and the video's sound included. Every sound in the stream then stayed that much behind its picture until the stream ended, by a different amount each stream (0.44 s, then 0.27 s). The tests here never had an audio device, so they never saw it.

**Reproduced here with the app's own filter, AAC and MPEG-TS.**
- A device whose timestamps jump 0.3 s 0.2 s after it starts, and a click in LeurCast's sound at 1.000 s of picture time.
- Before: the click came out at 1.307 s.
- After: 1.005 s (the limiter's 5 ms look-ahead).
- In both, the sound's timestamps stay exactly 1024 samples apart, so round 125's fix is kept.

**Fix.**
- LeurCast's sound goes first in the mix, so the mix keeps LeurCast's timeline, counted in samples like the pictures.
- The device's clock is evened out on the device's own branch, before the mix. A device that starts late or jumps now only shifts the microphone, not the video or the music.
- A recording made on its own already worked this way.
- "Streaming started" in the log now says whether an audio device is mixed in.
- A new log line, "Stream page timing", says how far ahead the browser expects each video picture to be on screen (about 30 ms here).

**Not checked here.**
- The user's PC and its audio device. This container has no sound device, so the device was simulated in ffmpeg (timestamps with a jump and random jitter).
- If the user streams with **no** audio device chosen, this was not the cause, and the next log line "Streaming started (…; sound: …)" will show that.

## Round 133: a smooth start for the stream's video, and the sound placed where the pictures really went out

**What the user sent.** "Looks good now but small thing I noticed in the video from 0:17 to 0:19", with the recording and log (v0.5.2, graphics-card encoder).

**Measured against the original video.** Lip sync now held all song long, with no drift and no growing gap, but the picture was a steady **0.41-0.47 s ahead** of the sound. At 0:17-0:19, where the video starts, the sound had two holes (90 ms at 18.23 and 100 ms at 18.73), and the picture moved at 5-15 new pictures per second instead of 24-30. The log said the page kept to the clock within 12-26 ms, so both problems came after the page.

**Cause 1, the start (0:17-0:19).** The stream's video clock started as soon as the video was *told* to play, while the audience screen was still loading it. The sound began on that clock; when the video really started, the clock was set back to it twice. Each time, the sound jumped (the two holes) and the picture waited and then caught up (the choppy second). Reproduced here: in round 132's test the sound started 0.7 s before the picture moved, with a 0.1 s hole. **Fix:** the clock now starts only once the audience screen reports the video as *playing*. A small difference (under 0.25 s, before 0.15 s) during the first 3 s is no longer set back. Measured here after the fix: while the video loads, the picture is still and the sound silent for about 1 s, then both start together with no hole and at 20-25 pictures per second.

**Cause 2, the steady 0.44 s.** The drawing process gives the encoder frame *n* at its place on the stream's timeline (start + n/30 s), with the newest picture. If the encoder takes frames late, as the log suggests on the user's PC ("waits 197", the picture up to 3.6 s late at the start), each frame goes out late but still carries the newest picture. It shows a moment later than its timestamp says, so the picture runs ahead of the sound by however late the frames go out. **Fix:** the drawing process now measures how late the frames went to the encoder, sending the middle of each second's values. The video's sound is then placed by the same amount, so it follows the pictures. The log line "Stream lip sync" now adds "the pictures went out X ms after their place on the timeline and the sound follows them".

**A wrong first try, found by the real-app test.** At first, the measurement counted the age of each picture. The page's own delay is already on the timeline, so that counted it twice and put the picture 70-90 ms ahead in a test stream. It now counts only how late the frame went to the encoder, which is 6-9 ms here.

**Checked here.**
- Real-app streams (Song.mp4, 75 s, libx264):
  - picture 0.02-0.07 s from the sound;
  - an ffmpeg stand-in that holds the sound back 0.44 s: -0.03 to -0.01 s.
- Unit tests:
  - the offset reads about 0 with an encoder that takes every frame on time;
  - it reads 380-480 ms with one that holds frames 0.44 s.

**Not checked here.**
- The user's PC and its graphics-card encoder. The stand-in did not make frames go to the encoder late, so the correction itself was only run in the unit test.
- Whether the 0.44 s on the user's PC comes from frames going out late. If the new log line shows the pictures going out on time (a few ms) while the recording is still ahead, the cause is elsewhere.

## Round 132: the stream's video sound is made by LeurCast, not the browser; picture and sound share one clock

**What the user sent.** A new recording made with round 131 and its log: "same issue as before or became worse".

**Measured against the original video.** The picture was **1.7-1.9 s ahead** of the sound from the start. At 2:56 in the song there was a **1.1 s silence** after which the sound went on from where it stopped, so from there the picture was **3.0 s ahead**. Small silences (0.1 s) added to it on the way. The picture itself kept perfect time with the clock all along: only the video's sound arriving through the stream page fell behind, and by more after every hiccup. The log has no "Stream lip sync" line: round 131's measurement never ran on that PC (the page's frame times were compared with LeurCast's clock using a different clock, performance.timeOrigin, which on Windows can be far from Date.now), so nothing was corrected. "ran dry 0-5, dropped 0": LeurCast's own sound pump kept perfect time; the delay is before it, in Chromium's player → Web Audio → audio thread path on that PC.

**Fixed: the browser no longer gives the stream a video's sound** (shared/videoClock.ts, main/videoSound.ts).
- One clock for the room's video: which moment of the video belongs to which moment of the wall clock. It starts again at a new video, play, pause, seek or loop change; it follows the audience screen closely in the first 3 s (while that video finds its feet), afterwards only for a drift over 5 s.
- LeurCast decodes the video file's sound with ffmpeg (48 kHz stereo, decoding up to 20 s ahead, started again only after a jump) and makes every stream sample from the clock at that sample's own place on the stream's timeline, at the stream mixer's video level. Sound is made when it is due, so it cannot fall behind, and a hiccup of the computer cannot shift it.
- The stream page plays no video sound in the stream's own drawing process (`vsnd=1`) and its muted picture follows the same clock (a little faster or slower for small differences, one jump for more than 0.75 s). A slow picture catches up with the clock; the sound never waits for it.
- Every 30 s while a video plays, the log says how close the page's picture kept to the clock and whether the sound decoder ever had to be waited for ("Stream lip sync: …").
- Page frame times are now taken in Date.now() time (round 131 used performance.timeOrigin).
- Background music, the camera's sound and the microphone go the way they did. When LeurCast has to draw the stream itself (the fallback) and for a recording without a stream, the page still gives the video's sound as before.

**Checked here.** The user's original video streamed through the real app into a local receiver and analysed frame by frame and by sound against the original:
- Normal load: picture **0.001-0.030 s** from its sound over the song; the app's own log: picture within 11-25 ms of the clock; sound gaps only in the first 7 s (the video starting).
- With the computer overloaded (8 busy processes on 4 cores for 40 s, software encoder) during the song: the sound stayed exact the whole time; the picture stuttered and was 0.3-1.4 s off while the overload lasted, and 0.02 s again after it. The software encoder could not keep up, LeurCast switched it to a faster setting and restarted it, which left a 3.5 s hole in the stream (picture and sound alike; on the user's PC the graphics-card encoder is used).
- Unit tests for the clock, the room following, the reader (exact reading, small changes evened out, fades instead of clicks, silence) and the page; type check, build and e2e pass.

**Not proven / still open.** Not run on the user's Windows PC. If the video file cannot be read by ffmpeg the stream has no video sound (the log says so once). A seek or a new video starts its sound up to about 0.1-0.3 s late (ffmpeg starting). Round 131's measurement (avSync) is no longer used by the stream; the page's old sound player remains only for the fallback drawing.

## Round 131: lip sync measured against the video itself; no more jumps to follow the audience screen

**What the user sent.** The original music video (the reference), LeurCast's recording of the stream and the log (YouTube's copy is the same as the recording, as measured in round 130). Playback was much smoother; the picture was about a second ahead of the sound, and at 2:55-2:57 picture and sound cut out and repeated.

**Measured against the original.** The recording's sound is a perfect copy of the video's sound: its offset to the original held to 1 ms over two minutes. Frame by frame, the picture was **1.01-1.10 s ahead of the sound for the whole song**. The recording made with the round 129 build (same song) was already **0.38-0.45 s** ahead. So the fault is older than round 130, and round 130's larger audio buffer made it bigger. The stream lined its picture up with its sound by how long the sound takes from the page's player to the stream, and the page's share of that was a fixed guess (20 ms). On this Linux test machine that is about right (every earlier lip-sync test passed here); on the user's Windows PC the sound needs about a second longer. At 2:58 of the recording (2:55-2:57 as the user saw it) the picture jumped back 1.7 s and the sound had a 0.9 s silence and then repeated 1.73 s. The stream's own sound had kept perfect time; the audience screen's video had fallen 1.7 s behind on the busy PC, and the stream's 1.5-second "follow the room" rule jumped back to meet it.

**Fixed.**
- Lip sync is measured while streaming (shared/avSync.ts). Every 2 s the stream page says which frame of the video it actually put on screen and when (requestVideoFrameCallback; `currentTime` alone was 0.1 s off). Every few seconds LeurCast takes the last 3 s of the sound it really sent, decodes 9 s of the video file's sound around that moment with ffmpeg, and finds exactly which moment of the video was heard. The difference is how far the picture is ahead. Three measurements in a row that agree (within 80 ms) move the hold-back, when they say more than 45 ms. The stream page then holds its muted copy of the picture back by that much (the sound player and the picture have been separate since round 130, so the picture can be delayed without touching the sound). It keeps measuring, so it follows any computer. A line in the log says what it measured and how far the picture is held back.
- The stream only jumps to the audience screen's video for a gap of more than 5 s (it was 1.5 s). Starting, pausing and seeking a video still line the stream up at once.

**Checked here.** The user's original video streamed through the real app into a local receiver, then analysed with the same frame and sound matching against the original:
- With 1 s of extra sound delay (a test-only switch that does in the page what the user's PC does): 0.94-1.05 s ahead before the correction, **0.03-0.08 s** after it (corrected about 30 s into the song). The app's own measurement agreed with the analysis within about 50 ms.
- Without extra delay: −0.03 to +0.06 s, and no correction made.
- No sound gaps while the song played; the only gaps were in the first 8 s, while the video loaded and started.
- Unit tests for the matching, the report checks and the hold-back rule; type check, build and e2e pass.

**Not proven / still open.** The correction was proven with an artificial 1 s delay here, not on the user's PC. It needs a video with sound in the stream mix (a muted or silent video has nothing to measure, and its picture is not held back). The first measurement takes about 15-30 s from the start of a video, and the hold-back is not kept after LeurCast closes. A microphone loud over the video lowers the match; below 50% a measurement is not used. Only the stream's own drawing process (the default) measures; the in-process fallback does not. After a gap larger than 5 s the stream still jumps to the audience screen.

## Round 130: the stream keeps normal speed on a busy computer; clickers and the phone work over dialogs and search boxes

**What the user sent.** LeurCast's own recording of a stream (`LeurCast-2026-12-20-0836.mkv`) and YouTube's copy of it, no log. Stutters, slow video, dropped frames and jumps of several seconds; and clicker / phone Next and Previous stopped working with a menu, dialog or pop-up open or with the cursor in a search box.

**Where the faults come from.** YouTube's sound is the recording's sound shifted by a constant 1.99 s (drift 6 ms over 97 s); every freeze and jump in YouTube's copy is in the recording 2 s earlier. So the faults were made inside LeurCast, not on the way to YouTube. In 106-122 s and 157-192 s of the recording the 24 fps music video showed only 15-18 new pictures a second, played at about two thirds of its speed (matched frame by frame against an earlier recording of the same video), jumped ahead 1.6-3.4 s every 10 s (the stream page's 10-second catch-up), and its sound had 0.22-0.31 s silences about every 0.85 s (57 of them, none elsewhere).

**Reproduced and measured here.** Playing a video into a local RTMP receiver while 8 busy processes loaded the 4-core test machine gave the same signature (silences of 0.2-0.27 s every 0.7-1.3 s, speed 0.77-0.86, jumps of 1 and 2.2 s). Stalling the main process on a cycle did not. A measurement inside the stream page showed why: under load the page's AudioContext itself ran at 0.74-0.87 of real time. Its sound is made in ~10 ms pieces on an audio thread that must be served on time; a busy computer missed many of those turns, each missed turn was lost, and the video element plays by that clock. The stream's sound pump (which needs 48,000 samples every second) then ran dry ("ran dry 16" in Stream health) and refilled with silence.

**Fixed.**
- The stream page's AudioContext now works in 0.1 s pieces (`latencyHint: 0.1`; nothing is heard from that page, so the longer buffer costs nothing). Same load: clock 0.97-1.02, "ran dry 0", one 0.14 s gap at the moment the load started (was 22 gaps), playback speed 0.97-1.02 outside that moment. Lip sync measured with the Round 128 flash/beep clip: within about ±45 ms, as before.
- The stream copy of a video takes its sound from its own audio-only player; the muted picture follows that player (0.85-1.25× speed, a jump only beyond 0.75 s, at most every 3 s), so a slow picture decoder cannot hold the sound up. Status line in the log when the picture had to wait.
- Clickers and the phone: one decision in the capture phase, before any menu, dialog or the confirm question can keep the key (`clickerAction` in `shared/liveNav.ts`). Page Down / Page Up turn the slides from anywhere, also from a one-line text field; the arrows turn them from an empty one-line field (not when held), move the caret once there are words; multi-line boxes, sliders, lists, tabs and menus keep their keys; the shortcut editor records the key instead. The older key handler no longer runs Next/Previous on its own (it turned the slide from a list box). The phone remote always turns the slides.

**Checked.** 40/40 real-app checks (`Settings` dialog, menu, confirm question, empty and filled search boxes, a field in Settings, textarea, slider, list box, held arrow, shortcut editor, phone relay, real key path through the main process) and the 28/28 Round 129 checks (pages, embedded-page focus, stage, audience window, a live Canva slide). Unit tests, type check, build and e2e pass.

**Not proven / still open.** What loads the user's PC is not known without a log (likely three decoders of the same video: audience, stream page, and the Live monitor unless Settings › Performance has it on "still"; plus the camera and the encoder). The fix was proven under artificial load here, not on that PC. The stream picture still freezes for 3-4 s at the moment a heavy load starts (in every load run, before and after). An open native drop-down keeps the keys, and a clicker reaches LeurCast only when one of its windows is active.

## Round 129: a complete sound header for YouTube; clickers, the phone and Next/Previous work from every page; Canva and other web slide shows turned by the clicker

**What the user sent.** LeurCast's own backup recording of a stream (`LeurCast-2026-12-19-1241.mkv`), YouTube's copy of the stream and the log. The crinkle had got worse, and it was there with the microphone too. They also asked for presentation clickers on every slide, for clickers to turn Canva and other web slide shows without the mouse, and for Next/Previous to work from any page (keyboard, clicker and phone), with the operator screen, audience screen and stage screen kept in step.

**The crinkle: what LeurCast sends is clean; one thing in how it starts the sound was not as it should be (fixed).**
- LeurCast's recording is the same stream that goes to YouTube (one encoder feeds both). It is clean. Its sound frames follow each other exactly (within 0.33 ms, no jumps). Sound and picture end within 4 ms of each other. Two separate AAC decoders (ffmpeg's and FAAD2) decode it without an error, and there are no clicks that repeat with the sound frames, with or without the microphone.
- YouTube's copy has clicks every 21.333 ms. That is one AAC frame at 48 kHz, but these frames are YouTube's own re-encode: the clicks follow its frames, not ours. In speech they are about 36 dB louder than anything at those high frequencies in what we sent.
- The only fault found in what LeurCast sends YouTube: the sender began the FLV stream with an **empty** AAC sequence header (the sound settings with no settings inside) and only then sent the real one. A direct ffmpeg encode and OBS send one complete header. A server that reads the first header can set up its decoder wrongly.
- Fix: the sender now writes the header from the sound itself (`-flvflags no_duration_filesize+aac_seq_header_detect`, `SENDER_FLV_FLAGS` in `src/shared/stream.ts`). Checked with the user's own recording sent through the sender, both from the start and joining partway. The first header is now complete, and every sound and video packet and time is the same as before. SRT is unchanged.
- This is the best fix the evidence supports. Only a stream to YouTube can confirm it. If YouTube's copy still crinkles, the cause is in YouTube's re-encode, and the next step is to try the sound at 44.1 kHz or a different bitrate there.
- Also seen: music is mixed hot against the limiter (half of the frames at or above 0.70, peaks at 1.0). That is not the crinkle, but leaving a little more room in the Stream sound mixer is kinder to YouTube's encoder.

**Clickers and Next/Previous from every page.**
- Before: Next/Previous moved the list on the page that was open. On Bible, Media, Themes, Control and other pages there was nothing to move, so a clicker or the phone did nothing, and a page could carry on from its first slide instead of from the live one.
- Now LeurCast remembers the list the live slide came from (the service or presentation on air). Next/Previous from any page moves that list: keyboard, clicker, phone remote, Control API, MIDI and the Audience/Stage window clickers. Animation build steps still play first. Next item (Ctrl+Page Down) works the same way. A page that holds the live slide opens on it, so Next carries on from there. Slides chosen from another page (a Bible verse, for example) still use Back to the service as before.
- Page Down / Page Up (what clickers send) work over an open menu or dialog, and in a one-line box such as a search field, where they would do nothing anyway. Multi-line text keeps them.
- A key pressed while the focus is inside a web page shown in a LeurCast window never reached LeurCast. The main process now catches Page Down/Up and the arrow keys there (`src/main/clickerKeys.ts`, `before-input-event`) and passes them on as Next/Previous. It ignores keys with Ctrl, Alt, Shift or Cmd, auto-repeat, and keys LeurCast itself typed into a page in the last 400 ms, so it cannot loop.

**Canva and other web slide shows.**
- While a web slide show is live (Canva designs, Google Slides, PowerPoint for the web, OneDrive and SharePoint decks, Figma slides, Adobe Express, Pitch, Prezi, Slides.com, Gamma, Beautiful.ai, Speaker Deck, SlideShare, Sway; `isWebPresentationUrl` in `src/shared/liveNav.ts`), Next/Previous send Right/Left to it. This goes to the audience screen, stage screen and stream copies, through the same trusted-key path the phone's "Control the audience screen" uses. Focus never leaves LeurCast and no mouse is needed. The first press shows how to move on (Next item, or pick a slide). Other web pages (YouTube, news sites) keep moving the service as before.

**Checked in the real app** (built app, fresh profile, under xvfb): 28 of 28 checks.
- A song live, then Bible and Presentations pages: Page Down, Page Up, Right and Left moved the audience one slide each.
- Phone Next/Previous from the Bible and Songs pages.
- Page Down with the cursor in the Bible search box, and with the Help menu open.
- Clicker keys sent the real way (`sendInputEvent`) with the focus inside an embedded page, in the operator's main page (one slide per press, not two) and on the Audience window.
- Back on the Songs page, Next carried on from the live slide.
- The stage display showed the same slide.
- A live Canva slide: Next kept it on air, showed the note once, made no loop and wrote no errors.
- A local HTTPS slide-show page on the audience screen received → → ← → and showed slide 3.
- Canva itself cannot load here (no internet to it), so turning real Canva slides was not seen here. Canva's own viewer turns with the arrow keys.
- A clicker sends keys to the active window. If another program is in front, the keys go there; LeurCast does not take keys from other programs.

**Tests.** `tests/round129.test.ts` covers the sender flag (rtmp/rtmps, not srt), real ffmpeg output (old flags: empty first header; new: complete, same packets), web slide-show recognition, list stepping, clicker key mapping and its loop guard. `tests/round35.test.ts` was updated for the flag. 1673 unit tests pass, plus the e2e suite.

## Round 128: the stream's sound kept with its video after a PC stall; camera corner buttons in the bottom bar

**What the user sent.** YouTube Studio's own download of a 4-minute stream (the music video again), the log of that stream, and a screenshot of the bottom bar's Camera panel. They noticed a slight delay between picture and sound.

**The crinkle: not in YouTube's copy (closed).** YouTube's own download has none of it. Its 30 strongest sharp sounds in a minute of music are all in LeurCast's backup recording at the same moment and strength (they are drum hits). Its spectrum has none of the dense thin lines the earlier screen capture had. So the crinkle came from playing YouTube back while capturing the screen on the same PC, not from LeurCast or YouTube.

**The picture: Round 127's fix confirmed.** The music video shows 24 of its 24 pictures in nearly every second (before: 20–24, with gaps). The one dip is at the moment the log shows the PC itself stalled (18:46:00–06: "maxPaintGapMs 186").

**Lip sync: half a second slip after the PC stalled (fixed).**
- Measured on YouTube's copy against the backup recording, by matching the sound and the picture's motion separately: until the stall, sound and picture kept their places. After it, the sound ran about 0.5 s later than its picture for the rest of the stream. Around the stall, YouTube's copy has about 0.55 s of silent gaps while the picture froze only about 0.23 s.
- Cause: on the stalled PC, the stream page's sound processing (Chromium's AudioContext, which takes the video's sound) stopped longer than the video itself. Afterwards the video's sound waiting for it was played late instead of being dropped, and nothing pulled it back.
- Fix: the stream page now watches every playing video and music track (every 250 ms). It compares how far the video's own clock moved with how far the sound processing moved. When the sound has fallen more than 80 ms behind its video for a whole second, the video is re-seated at its own position (a seek to where it is), which makes Chromium restart its sound exactly with its picture. The log then says "Stream sound had fallen N ms behind its video … lined up again". Loops, seeks, pauses, waiting for data, normal clock jitter and slow drift between the two clocks are all left alone (at most once every 5 s).
- Tests: the watch's decision logic was tested against normal play for 10 minutes, a looping video, 0.1% clock drift, ±20 ms jitter, a whole-page freeze and a 60 ms hiccup (no action), and the user's stall (one correction of 450–600 ms, within 1.5 s). In the real app here, freezing only the page's audio process for 0.6 s (twice) during a stream did not leave a lasting slip on Linux (Chromium recovered by itself), and the watch correctly did nothing. The Windows case itself could not be reproduced here.
- The steady timing (a flash-and-beep video through real local streams, every flash checked): in 8 runs the sound always came after its picture, 5–80 ms (about 40 ms on average), varying from run to run. The allowance for the page's sound is now 20 ms (it was 0), which takes each picture 20 ms earlier. In 3 new runs the sound came 0–43 ms after its picture (about 25 ms on average), never ahead of it. Sound up to about 125 ms after its picture is not noticed; sound ahead of it is noticed from about 45 ms, so it is deliberately not pushed further.
- A new log line after the stream starts gives the page's sound timing ("Stream sound timing: output latency N ms, worked on M ms ahead of what is heard"), for comparing with your PC.

**The video pictures: one safety limit.** Round 127 sends a picture the stream clock would otherwise have lost on the next tick. A picture kept that way is now never older than two frames. Choosing between the kept and the newest picture by time was tried and lost 20% of the pictures again under Windows-like timing, so it was not used.

**Camera panel in the bottom bar (new).**
- Every named camera shows there as soon as it is added in Settings › Camera. The camera chosen in Settings shows too, before it has a name. The Camera button appears as soon as there is a camera.
- New Position buttons: Top left, Top right, Bottom left, Bottom right, each with a small corner icon. They move the camera's picture in the stream (or the projector, or both, as chosen at the start of the panel) at once. From a layout without a corner picture they switch to Corner. With Slides in corner they move the slides instead.
- Moving the camera only changes where its box is drawn: the camera stays open, the video keeps playing, and the stream and recording carry on.

## Round 127: no video pictures lost between the stream page and the encoder; where the YouTube crinkle comes from

**What the user sent.** The backup recording of a whole stream (LeurCast-2026-12-18-2142.mkv, 4 min 53 s, the same music video as the earlier YouTube capture) and the log of that stream, with Round 126's new sound details.

**The sound: clean as it leaves LeurCast.**
- The log: "LeurCast sound: waiting 157–237 ms, speed 99.91–100.06%, ran dry 0, dropped 0" on every line. The stream's own sound never ran short and was never cut.
- The recording carries exactly the bytes that went to YouTube. Its sound timestamps are perfectly even (13,747 AAC frames, none off the 1024-sample step, at most 0.3 ms from an even timeline).
- The same music, lined up between the recording and the earlier YouTube capture (it matches 53.1 s later in the recording): the strongest clicks in the YouTube capture are not in the recording at the same moment where the two line up well (for example 12.7 times the usual level in the capture, 3.3 in the recording, on an ordinary passage). The capture also has about 8 times as many sharp bursts above its top frequency (627 a minute against 74).
- Conclusion: the crinkle is added after the stream leaves LeurCast: in YouTube's own processing, or in playing the YouTube video back and capturing the screen on the same PC. Only YouTube's own download (YouTube Studio, Download) can tell those two apart; a screen capture cannot.

**The picture: video pictures lost on Windows (fixed).**
- The recording plays the 24 fps music video with 22–24 of its pictures each second, but in many seconds 1–5 are missing, which shows as small stutters. The YouTube capture showed the same.
- Root cause: the stream page paints 30 times a second, and the stream's 30 fps clock takes the newest painted picture. The two are not in step. On Windows, whose timers fire in steps of about 16 ms, two paints often land between two ticks: the first was replaced before its turn (lost), and the following tick had nothing new (the picture repeated). The user's log shows this as "repeats 7–24" every 5 s while the page painted exactly 150 pictures in 5 s.
- Fix: the clock now keeps one picture that was not sent yet. When two paints land between two ticks, the earlier one goes out on this tick and the newer one on the next tick (which would otherwise have repeated a picture). Only the newest two pictures are kept (3.7 MB more at 720p), and only the stream's drawing process uses this; the recording of the screens and every other use of the clock are unchanged.
- Measured: with Windows-like timing (paints jittering ±12 ms around the tick, the timer in 15.6 ms steps), 299 of 300 pictures reached the stream instead of 233, with 1 repeat instead of 67, and no added delay (54 ms at most, as before). In the real app here, the lip sync test (a flash and a beep every 2 s) measured −2 ms (old version −53 ms, both one run each). This computer's timers are fine-grained, so its runs never had a collision either way ("repeats 0" with both versions) and cannot show the gain; the user's Windows PC can.
- The log line "Stream drawing" now also has "kept": how many pictures were saved this way in 5 s.

**Also in the log.** Several "Failed to execute 'removeChild'" errors in the operator window at 13:25, before this stream, from the development build (npm run dev). They are not related to streaming. What the user did at that moment is not known, so they are noted and not changed.

Checked: type check, 1656 unit tests, build, 8 app tests, and real-app streams with recording (tone and lip sync videos).

## Round 126: finding the YouTube crinkle (log details, no change in behaviour)

**What the user found.** The crinkle on YouTube was still there after Round 125, and the YouTube video also looked uneven at times. The user sent a new log and a screen capture of the YouTube playback.

**Why Round 125 did not help here.** The log says "The stream has been silent for a while" during the slides and "Sound is reaching the stream again" when the music video starts. No audio device (sound desk) is set for the stream, so the stream's sound is LeurCast's own (the music video playing in the stream page). Round 125 changed only the device sound path, so it had no effect on this setup. LeurCast's own sound path already numbers its sound by counting samples, so its timestamps are even.

**What was checked here.**
- The user's set-up was reproduced: a video playing with sound from the media bar, the camera over it, stream and recording together, 60 s. A 1 kHz test tone was used in the video so that every cut can be counted. Result: 0 clicks in the stream received over RTMP and 0 in the recording, both idle and with three processor cores kept busy.
- The user's capture of YouTube: the music has many thin, irregular broadband clicks, sometimes two about 30 ms apart. There are no silent gaps, so these are cuts in the waveform rather than missing sound. In some seconds the picture has the clean 24 fps pattern of the music video, in others only 20–22 new pictures; there is a 15-frame freeze near the end. A screen recording made on the same computer while YouTube plays can add its own stutter and crackle, so this capture cannot tell apart what YouTube received and what the capture added.

**Not yet found.** The cause did not show on this Linux computer. What remains possible on the user's Windows PC: the stream page's video player running short of time under load (Quick Sync, a 5 MP camera, several windows), sound arriving from the stream page in bursts so the handover buffer runs dry or overflows, or the picture being lined up again with the sound too often.

**What changed (logging only).** The "Stream health" line every 30 s now ends with LeurCast's own sound: how much sound waited in the handover buffer (lowest–highest since the last line), the speed correction, how many times it ran dry or had to drop sound, and how many times the picture was lined up again with the sound. The line that says the stream takes its sound on the audio thread now also gives the sound's sample rate and the output latency. Example from a 60 s run here: "LeurCast sound: waiting 130–221 ms, speed 99.98%, ran dry 0, dropped 0; picture lined up again 7 times." Nothing in how the sound or picture is handled was changed.

**Next step.** The backup recording of the same stream (it carries the same bytes as YouTube), YouTube's own download from YouTube Studio instead of a screen capture, and a log from this version.

Checked: type check, 1652 unit tests, build, 8 app tests, and a 60 s real-app stream with recording showing the new line.

## Round 125: no more crinkle in the sound on YouTube

**What the user found.** After Round 124 the recording sounded clean, but the same stream on YouTube had a recurring crinkle, like crumpled paper. The log showed nothing wrong (no lost frames, encoder speed 1.0x, nothing skipped for the network).

**Why the recording was clean but YouTube was not.** The backup recording and the YouTube sender copy exactly the same encoded sound (`-c copy` from the same MPEG-TS). So the sound itself was not damaged. What differed was how it was played back:
- A player of the recording plays the AAC frames one after another.
- YouTube re-encodes the stream and places each frame at its **timestamp**.

**Root cause.** An audio device (DirectShow on Windows, PulseAudio here) stamps each piece of sound with the computer's clock as it arrives, not by counting samples. Those stamps reached the encoder as they were, so the AAC frames' timestamps were uneven, although each frame is exactly 1024 samples (21.3 ms). Placed by timestamp, frames overlap or leave gaps: a cut in the waveform each time, heard as crinkling. Earlier tests here used LeurCast's own sound only, whose timestamps count samples, so this never showed.

**Measured before the fix:**
- With a device-like input (stamped by the clock as it arrives), many frames shared a timestamp and others jumped up to 70 ms. A 1 kHz test tone had 0 clicks played in order, and about 800 clicks in 20 s placed by timestamp.
- With a real PulseAudio device through the encoder's sound chain: 65 clicks in 20 s placed by timestamp.
- In the real app, streaming to a local receiver with the PulseAudio "desk" as the sound input: the sound timeline wandered and jumped 26 ms in one minute. Each jump is a cut on YouTube.

**The fix** (`src/shared/streamMix.ts`, `DEVICE_CLOCK_FILTER`). The device's sound, alone or mixed with LeurCast's own sound, now goes through `aresample=async=48:flags=res` before the limiter.
- This makes one even run of samples: every frame's timestamp is exactly 1024 samples after the last.
- It follows the device's clock against the computer's by stretching or squeezing at most 48 samples a second (0.1%). That pitch change is far too small to hear, and the sound stays in step with the picture.
- `flags=res` keeps the resampler running from the start, so beginning a correction never cuts the sound.
- It fills or trims only past 0.1 s, which a working device does not reach.
- LeurCast's own sound alone, and the silent case, are unchanged (their timestamps already count samples).

**Measured after the fix:**
- Device-like input: every step exactly 21.3 ms. 0 clicks played in order and 0 placed by timestamp.
- Real PulseAudio device: every step 21.3 ms. The only clicks are in the first half second while the device starts.
- With a device clock 700 ppm fast, over 200 s: 0 clicks. Fill/trim alone (`async=1`) would make one audible jump each time the drift reaches 0.1 s.
- Real app, stream plus recording with the desk input: 0 uneven steps in either file, within 0.7 ms of an even timeline (the FLV/MKV timestamps are rounded to whole ms). Before, it jumped 26 ms.

**Files:**
- `src/shared/streamMix.ts`
- `tests/round125.test.ts` (new)
- `tests/round101.test.ts` and `tests/round95.test.ts`: they pinned the filter order; they still check that the limiter and the 1024-sample meter come after the mix.

**Checked:** tsc; vitest (188 files, 1648 tests); electron-vite build; `npm run e2e` (8/8); the encoder's sound chain with simulated and real (PulseAudio) devices; the real app streaming and recording with a PulseAudio device, before and after the fix.

**Not tested:** Windows DirectShow and the user's sound device (PulseAudio stood in for it here); real YouTube ingest. "Placed by timestamp" is a model of what YouTube does with the timestamps, not YouTube itself.

## Round 124: motion loops and the camera in the stream, and a lighter Audience Screen

**How this was checked.** Every fix below was first reproduced in the real app (Playwright `_electron`, a fake camera, streaming to a local RTMP receiver with the backup recording on). A matrix script put slides, songs, built-in loops, own designs, imported loops, videos and website slides live, each with the camera off, full, in a corner, split, lower, slides-in-corner, stream-only and screen-only. Each step saved a frame from the Audience Screen, the received stream and the MKV recording side by side.

**Root causes found and fixed**
1. **Own motion designs (made in the motion loop editor) showed only a plain colour in the stream and recording.** The stream page (`/output`, drawn by the separate capture browser) knew only built-in loops. Now it receives the design: base, colours, speed, mirror, slow zoom and overlays (`src/shared/streamDesign.ts`, `BrowserOutput.design`). A design with a changed SVG base gets its own recoloured, retimed copy from the new `/motion-design/u-….svg` route, which needs the key and is sent with a strict CSP.
2. **Imported loops (`a-N`) never showed in the stream.** The stream page script is a normal (not raw) template string, so the `\d` in `/^a-(\d+)$/` reached the browser as `d`, and no imported loop ever matched. Round 123's camera-name regexes had the same lost escapes. All are fixed, and a test now parses every page script and checks the escapes.
3. **The camera disappeared behind website slides (YouTube, Canva…) in the stream.** The website layer's `z-index` escaped the slide box and painted above the camera. `#slides` is now its own stacking context. The stream also used the Audience window's live copy of the website, which already had the *Audience's* camera baked in, so with different camera layouts it showed the wrong camera or none. That copy is now used only when the camera on the Audience Screen sits where the stream wants it, and no other camera box covers the page. Otherwise the stream plays its own copy of the website with its own camera on top.
4. **A camera that stops sending pictures stayed frozen.** If the shown camera sends no frame for 4 s, the stream page now reopens it (at most every 15 s) and logs why.
5. **Memory: snow, dust, streak and cloud loops** were drawn with tiled CSS gradients (`background-size` + `repeat`). Chromium turns each tiled gradient into its own bitmap: snow alone had 135 of them, about 500 MB per window. They are now plain, untiled gradient dots, and snow's blur filters are replaced by soft edges.
6. **Audience Screen frame rate with own designs.** Colour, mirror and slow zoom were CSS filters and transforms over the whole screen, on top of an animating canvas, so the whole screen was filtered again each frame. They are now painted inside the loop's own canvas (`ctx.filter`, translate and scale), in both the Audience Screen and the stream.
7. **Processor use with a website live.** The website copy for the stream used `beginFrameSubscription`, which copies every frame of the whole Audience window. It now captures only the page's area, 12 times a second, and skips pictures that did not change.

**Measured here** (4 cores, no graphics card, software drawing; the same scenarios on the Round 123 build and this build, each run twice):
- Audience Screen only, without the stream: same or better frame rate everywhere. For a colour-changed own SVG design, 33 → 42–48 fps; for snow, 22–29 → 29–34 fps. App memory 1310 → 1000 MB with a colour-changed design, and 1290 → 930–1030 MB with snow.
- Soak (3 cycles of all loops): the capture renderer stays at 240–320 MB (it went up to 736 MB and spiked to 1.8 GB before) and the Audience renderer at about 250 MB (was about 530 MB).
- While streaming and recording, the stream page painted 170–220 times every 5 s in all 21 scenarios, and the camera opened every time.
- Honest trade-off: own designs are now really drawn in the stream too (before, the stream showed a plain colour). On this machine, without a graphics card, streaming the heaviest design (SVG base + colour change + mirror + zoom + snow) lowers the Audience Screen from about 30 to about 18 fps, because both windows draw it in software. With a graphics card this drawing is done on the card.

**About the attached log.** "painted 0" for 13–35 s and the long stretches with 45–60 repeats match a stream page that did not draw. That happens with a website slide (the copy of the website with no picture changes), a frozen camera, or a loop the stream page could not draw (causes 1–4). Startup `waits 127/171, maxLateMs 3133` is the first seconds while the encoder starts and is unchanged. "stream silent" means no sound came in from the chosen input, not a fault in drawing.

**Files:** `src/main/web/pages.ts`, `src/shared/streamDesign.ts` (new), `src/shared/browserOutput.ts`, `src/main/network.ts`, `src/main/webServer.ts`, `src/main/webControl.ts`, `src/main/webMirror.ts`, `src/main/index.ts`, `src/renderer/src/components/CameraLayer.tsx`, `src/renderer/src/components/MotionDesignView.tsx`, `src/shared/motionLoops.ts`, `tests/round124.test.ts` (13 tests), `tests/round98.test.ts`.

**Checked:** tsc; vitest (187 files, 1645 tests); electron-vite build; `npm run e2e` (8/8); the real app streaming and recording with the scenario matrix (Audience Screen, received stream and MKV matched in all 21 combinations); before/after runs on the same machine; soak runs over 3 cycles; no false camera reopen with a working camera.

**Not tested:** the user's Windows PC, Intel graphics, Quick Sync and the real HP camera; real YouTube ingest (here an RTMP receiver on this machine); YouTube playback itself (video servers are blocked here, so YouTube pages are still pictures); sessions longer than about 5 minutes; the camera reopen with a camera that really stalls (there is no way to stall the fake camera); this machine has no graphics card, so drawing costs are higher here than on a PC with one. The second streaks layer still uses a 1 px blur.

## Round 123: clean stream sound, sound and picture together, and the camera in the stream

**What the attached recording and log show.** The file (152.9 s, 1280×720, 30 fps, AAC) was saved again by a video editor on Windows, so its sound went through one more encode, but the faults are in it:
- **Distortion:** the sound peaks at 1.085 of full scale, with 92 samples at or over 0.999. LeurCast's own sound reached the encoder as 16-bit, and every sample over full scale was cut off hard. The page-only sound path had no limiter at all (`anull`).
- **The crinkle:** only 22 coarse clicks, so the noise is not dropouts. It is made of fine splices in the waveform.
- **The log:** `uncaughtException RangeError: Array buffer allocation failed at PcmPump.pull` right at the start of the stream.

**Root causes, each reproduced here before it was fixed.** Each was reproduced in the real app, streaming to a local RTMP receiver, with a 1 kHz test tone and a flash/beep sync clip.

1. **The crinkle (main cause).** The stream's copy of the screen kept its video in step with the Audience Screen by playing it at 0.96× or 1.04×. At any rate other than 1, Chromium keeps the pitch with a time-stretch (WSOLA) that cuts the sound into pieces and stitches them back together. Each stitch is a tiny jump in the waveform, heard as crinkling paper. With the tone: **106 glitches a minute**, and the tone's period was 0.27% off.
2. **The crinkle (second cause).** The page took its sound with a ScriptProcessorNode, which runs on the page's busy main thread. When that thread was late, Chromium handed over stale 128-sample pieces. The glitches sat exactly on those piece boundaries. With cause 1 removed, **25 glitches a minute** remained.
3. **Distortion.** 16-bit hand-over with a hard cut at ±1, and no limiter when only LeurCast's own sound was streamed.
4. **The crash at the start of a stream.** The sound pump from the previous stream was reused with that stream's clock. Before ffmpeg had even connected, the pump was asked for every sample "due" since then (hours of sound), and the allocation failed.
5. **The camera missing from the stream and its recording.** The stream is drawn by a separate browser process with its own profile. It loads the page from `http://127.0.0.1`. Browsers give each profile and each site its own camera ids, so the camera id saved by the operator window never matches there. `getUserMedia({deviceId: exact})` failed (OverconstrainedError) and the page silently showed slides only. A second fault: the full-screen video layer sat above the whole picture, so even an open camera was hidden while a video played.

**The fixes.**
- **The stream page never changes the video's speed.** It starts the video at the Audience Screen's position. It makes one small correction once the video is playing. After that it seeks only when the two drift more than 1.5 s apart (at most once every 10 s). OBS and vMix browser sources keep the old gentle following, because they take no sound from it.
- **The sound is taken on the audio thread**, with an AudioWorklet (`/output/sound-tap.js`, 1024-frame pieces). The output page's Content-Security-Policy allows exactly that one script. If a worklet cannot start, the old processor takes over, and the log says which one is in use.
- **The sound goes to ffmpeg as 32-bit float**, with nothing cut off. Every sound path, including the page's sound alone and the recording, ends in a limiter at −2 dBFS (0.794), which leaves room for the AAC encoder's overshoot. On the user's own music (peaks of 1.085) through AAC at 160 kb/s: at −1 dBFS the decoded sound still reached 1.017; at −2 dBFS it reached 0.898, with nothing over full scale. That follows AES TD1004 (−2 dBTP for codecs under 256 kb/s).
- **A fresh sound pump for every stream.** It runs on a monotonic clock, asks for nothing before ffmpeg connects, and never makes more than 1 s of sound at once.
- **The stream finds the camera by its name**: first by id, then by exact label, then by label without the USB "(xxxx:xxxx)" suffix. The log says "The stream shows the camera …", or why it could not open it and that it tries again in 5 s. The video layer now takes exactly the slides' place, so the camera stays over it (corner), beside it (split) or under it ("slides on top"), as in the layout.

Files:
- `src/main/web/pages.ts` (video following, worklet, camera lookup, layers);
- `src/main/webServer.ts` (worklet script and CSP);
- `src/shared/appAudio.ts` (float, clock, limits);
- `src/shared/streamMix.ts`, `src/shared/stream.ts` and `src/shared/record.ts` (f32le input, limiter);
- `src/main/streamController.ts` (fresh pump, sound delay by piece size);
- the capture helper's status messages: `src/preload/capture.ts`, `src/main/streamCapture.ts`, `src/main/captureHelper.ts`, `src/main/captureProcess.ts` and `src/main/index.ts`;
- Help, What's new;
- `tests/round123.test.ts`, plus updated tests.

**Measured here (real app, ffmpeg 6.1.1, libx264 in software, local RTMP receiver, backup recording on):**

| | Before | After |
|---|---|---|
| Glitches in a 1 kHz tone, 60 s | 106 | 0 in the page's sound (the 5 found in the received stream and in the recording are all at the tone's start) |
| Tone period (speed) | 0.27% off | 0.004% off |
| Sound after picture, 60 s | −43 ms median (sound **ahead**, −10 to −65) | +16 to +47 ms |
| Sound after picture, 5-minute loop | (not measured) | median +22 ms, −22 to +61 ms (stream), −23 to +61 ms (backup recording); the ±33 ms steps are one frame at 30 fps |
| Memory, 5-minute stream | | 1606–1763 MB, no growth |
| Drawing, 5-minute stream | | 0 waits, 0 lost frames |
| Glitches in a 1 kHz tone, 5-minute loop | | 0 apart from the clip's own start and loop points (every 70 s, the clip's length), in the stream and in the recording; tone period 48.002 samples |
| The user's own music (peaks 1.085, already clipped) | peaks cut hard at full scale | stream and recording peak at 0.85, 0 samples at or over 0.99 |
| A second stream in the same session | crash risk (old pump) | live at 1.0x, sound present, no error in the log |
For reference (ITU-R BT.1359): sound ahead of the picture becomes noticeable at about 45 ms, sound behind it at about 125 ms.

Camera (Chromium's fake camera, saved with a different id and only its name matching, layout "Camera in a corner over the slides"): the log said "The stream shows the camera fake_device_0". The camera showed bottom right over the slide, and still showed over a full-screen playing video, in both the received stream and the backup recording.

**Checked:**
- tsc;
- the full unit tests (186 files, 1632 tests; 1 file skipped as before);
- the production build;
- e2e 8/8;
- the real-app runs above.

**Not tested:**
- the user's PC: Intel Quick Sync, a real camera on Windows, Windows sound timing;
- a real YouTube ingest;
- sessions longer than 5 minutes.

The sync calibration (no extra delay for the worklet) was measured on this Linux machine only.

## Round 122: streaming no longer makes the computer do everything twice

**What was wrong (root cause).** With the Studio "backup recording" turned on (Settings › Stream › "Record while streaming"), every stream ran **two complete video pipelines**. The stream had its own drawing of the output page and its own encoder. The backup recording added a **second drawing of the same page** (a second decode of every playing video) and a **second encoder** (the recording settings' encoder; on a PC set to Intel Quick Sync, the same iGPU the stream uses). It moved about 110 MB of raw pictures a second through LeurCast's main process, which also feeds the stream's sound. On the logs sent with this round:
- around 18:28 and again at 18:40 the stream's encoder fell behind ("waits" of about 300 frames per 5 s, frames up to 5 s late, encoder speed 0.86x);
- the page drew only 17–19 pictures a second.

That matches the attached recording: a 10 s freeze at 19–28 s, then about 15 new pictures a second until 52 s. Note: the first 9 s still is probably just a still slide before the video was played. "painted 0" in the log means "nothing new to draw", not always a stall.

**The fix (as OBS does when a recording uses the stream encoder).** The backup recording now saves **the stream itself**. It takes the stream encoder's output and writes it into an MKV file with `-c copy`: no second drawing, no second encoder, no second sound port. Details:
- If the stream is not running, it falls back to the old way.
- If the recording drive cannot keep up (more than 64 MB waiting), it leaves part out with one warning instead of slowing the stream.
- A manual recording (Record button, no stream) is unchanged and still uses the recording settings.
- Trade-off: the backup recording now has the stream's picture size and quality, not the recording settings'. Settings and Help say so.

Files:
- `src/main/streamController.ts`: `tap()`; taps survive an encoder restart.
- `src/main/recordController.ts`: copy mode, backlog drop, and the status from a copy's progress lines (which have no frame count).
- `src/shared/record.ts`: `buildCopyRecordArgs`.
- `src/main/index.ts`: the backup uses the copy.
- Settings text, Help and What's new.
- `tests/round122.test.ts`.

**Measured here (real app, real ffmpeg 6.1.1, libx264 in software, 1080p, 60 s stream with backup recording, local RTMP receiver):**

| | Before (Round 121) | After (Round 122) |
|---|---|---|
| Processor (app + its ffmpegs) | 198% of one core | 119–130% |
| Memory (all LeurCast processes) | 1964 MB | 1581–1632 MB |
| New pictures in the received stream | 77.6% | 92.3–97.0% |
| New pictures in the backup file | 88.0% | 92.4–96.8% |

**Extended run (5 minutes, After):**
- the stream stayed live at encoder speed about 1.0x;
- 0 frames lost, and 61 of 62 drawing reports had no encoder waits;
- processor 72% of one core over the 5 minutes;
- memory 1738 MB at 1 minute, then steady at 1564–1573 MB (no growth, so no leak seen);
- the backup file was saved and the status showed "recording" throughout.

**Checked:**
- tsc;
- the full unit tests (185 files, 1622 tests);
- the production build;
- e2e 8/8;
- the real-app stream and backup runs above.

**Not tested:**
- the user's PC, Intel Quick Sync and the iGPU;
- a real YouTube ingest;
- sessions longer than 5 minutes;
- the operator window's React "removeChild" errors in the logs (not investigated in this round).

The logs show `npm run dev` (the React development build, which is noticeably slower). Please judge smoothness on the installed app or a built app (`npm run build` then `npm run start`).

## Round 121: operator previews put back as they were (still pictures)

After Round 120 the user still found the stream and the audience screen not smooth, and asked for the fully working version back.

**What the new recording and the log (16:59–17:02) show.**
- **The stream's own path was steady.** In the steady part, the drawing process sent 150 frames every 5 s with 5–25 repeats. Nothing was skipped for the network, the bitrate never changed, and the encoder ran at 1.0x. In the recording, from 16 s to 53 s, 19–23 of every 30 frames were new (the video is 24 fps): smooth.
- **The page itself stalled.** The stalls (0–2 s and 9–14 s in the recording) come from the stream's copy of the audience screen not moving: "painted 0" for 15 s, and gaps of 21 s and 23.5 s between pictures. The video was not playing on the page at those moments. The encoder and the internet were not the cause.
- **Round 117 did the same.** The earlier stream that day (10:46, before Rounds 118–120) shows the same thing, with "painted 0" for about two minutes. So Round 117 was not the fully working version; it already had this problem.

**What changed for the screens since the last version the user called good (12 December, Rounds 96–98).** The streaming code changed little after that: the rename (Round 99), the recording and crackling fixes (Round 101) and YouTube (Round 103). The biggest change in video work for the computer came on 17 December: the slide in Preview started playing its video or motion loop by itself on Balanced and Best quality, and a picked video item started playing in Preview by itself with the whole file loaded. During a service, the same video then plays in the operator's Preview as well as on the audience screen, the stage screen and the stream's copy. That load falls on the same graphics chip that draws the audience screen.

**What was done.** That behaviour is back exactly as it was before the "Videos and motion loops play in Preview" change (Round 115) and Round 116. That covers the Preview monitor, the slide cards, the video item panel, the performance profiles and their texts and help, and the two rounds' tests. In Preview a slide shows a still picture unless the profile is Best quality, or the slide is pointed at with moving previews on. A video item can still be played in Preview with its own button (Round 110). The streaming and recording code stays as in Round 120.

**Also seen in the log.**
- The app was running with `npm run dev` (version v0.1.0, from localhost:5173). That is React's development build, which is slower and checks everything twice. Smoothness should be judged on the installed app, or on `npm run build` followed by running the built app.
- The operator window logged React "removeChild" errors at times (15 Dec 09:27, 17 Dec 07:29 and 10:24). On two of those occasions its renderer was killed shortly after. That has not been looked into yet.

Checked here: `tsc`; vitest (1618 passed, 3 skipped); electron-vite build; e2e (8 passed); a 30 s stream plus recording of the test clip in the real app (stream 84.4% new pictures for a 25 fps clip at 30 fps, recording 92.9%, never more than 2 repeats in a row; drawing process lost 0 and was never late).

**Not tested here:** the user's PC and its graphics chip, Intel Quick Sync, the user's videos, or YouTube.

## Round 120: streaming and recording put back to Round 117

The user's latest test (a recording of the YouTube stream, plus the log) was worse than ever, and the audience screen was not smooth either. The user asked me to start from the version that worked and compare.

**What the clip and the log show.**
- Between stalls, the picture moved at the video's own 24 frames a second, as expected.
- The picture froze for 1, 2, 4 and 7 seconds, mostly while the sound carried on. That matches LeurCast skipping pictures because it judged the connection too slow ("the connection is 2.8 s behind; skipping the picture", "27% of frames were skipped").
- The log also shows a cascade:
  - LeurCast lowered the bitrate to 800 kbps and restarted the encoder, reconnecting to YouTube.
  - The new encoder took about 7 s to start taking pictures (encoder frame 14 after 10 s, speed 0.159x).
  - The drawing process meanwhile owed frames up to 5 s late (*maxLateMs 4967*).
- The audience screen is drawn by the app window, not by the stream or the encoder, and its code did not change in Rounds 118 and 119. So its stutter came from the extra load or memory that those rounds' streaming and recording changes put on the computer.

**What was done.** Every runtime file that Rounds 118 and 119 changed is back exactly as it was in Round 117: the stream and recording controllers, the drawing process, the sound pump, the stream's output page, the media position state and the web server. Their tests went back too (`round96`, `streamController`), and `round118` and `round119` were removed. `git diff 10b589b -- src tests` now shows only the *What's new* text.

**Why Rounds 118 and 119 went wrong (my mistake).** I tested them behind my own stand-in for how ffmpeg 7 reads picture and sound, because a real ffmpeg 7 and Windows were not available here. That stand-in said Round 117 would repeat many pictures and that Round 119 was smooth. On the user's PC it was the other way round. Its measurements cannot be relied on for this, so the Round 118 and 119 results in this README should not be trusted.

**What this brings back.** Whatever Round 117 did on the user's PC comes back too. That includes the crackling sound the user reported before Round 118, and the recording sound running behind the picture. Any future change to streaming should be made one change at a time, each tried on the user's PC before the next.

Checked: `tsc`; vitest (1626 passed, 3 skipped); electron-vite build; e2e (8 passed); and a stream plus recording of the test videos in the real app here, with ffmpeg 6.1 and no stand-in: the stream had 83.7% new pictures (the 25 fps clip at 30 fps), the recording 86.3%, never more than 2 repeats in a row; the drawing process lost 0 frames and was never late; sound sat 39 ms ahead of the picture in the stream (median). This is the same picture as Round 117 had here, which only shows the revert is complete, not how it behaves on the user's PC.

**Not tested here:** the user's Windows PC, their ffmpeg, Intel Quick Sync (h264_qsv), their microphone, and YouTube itself.

## Round 119: the picture moves smoothly again (fixing the Round 118 regression)

Round 118 made the stream and recordings worse, and that was my fault. The attached clip (*Streaming issue8.mp4*) was checked frame by frame. Its sound has no dropouts, but the picture changes only about once every 24 frames (0.8 s), and the frames in between are copies. The cause was found in the code and reproduced here before fixing it.

**What went wrong.** The user's ffmpeg (7 or newer, on Windows) reads the picture in step with the sound: it takes a picture only while that picture is at most about 0.1 s ahead of the sound it has read. When the sound comes in large pieces (a sound card that ignores the small buffer asked for) or late (a microphone mixed in), ffmpeg takes the pictures in bursts. LeurCast's video clock copes with that only when it knows where the sound's timeline starts and when enough frames can wait for ffmpeg. Round 118 broke both:
1. **The line-up came too late.** Round 118 told the clock where the sound's timeline starts only once the page's sound was actually playing. On slides, or with only a microphone, that never happened, so the clock had no shared timeline.
2. **The recorder let only one frame wait.** Round 118 lined the recorder up with its sound. That turned off its older catch-up rule, while only one frame could wait in ffmpeg's input. Every burst ffmpeg read was then filled with copies of one picture.
3. **The stream's queue was too small.** It held 0.8 s (24 frames at 30 fps). With a microphone holding the mix back, it overflowed, and the clock repaid the frames it owed with copies. That matches the clip exactly: one new picture per 24 frames.

**The fix.**
- The picture is lined up with the sound as soon as the sound pump runs, for both the stream and the recorder, whether or not anything is playing. It starts from the 200 ms the pump is built to hold. It is corrected at most once, if the measured figure differs by more than 12 ms after a few seconds of sound, and once more if the page uses the old sound tap. Each move of the line-up costs a frame or so, so it no longer chases small changes.
- 2 s of frames may wait for the encoder (the stream had 0.8 s, the recorder 1 frame). It is capped at 400 MB, and at least 6 frames. For example: 720p30 is 60 frames (221 MB); 1080p30 and 1080p60 are 50 frames. This memory is used only while the encoder holds frames back.
- If the encoder keeps the queue full anyway (it holds the picture back for more than 2 s), the clock makes room. It does this a third of the queue at a time, at most one queue in all. The frames then go out on time with their own pictures instead of in bursts of copies. Short or rare overflows are left alone, so picture and sound stay lined up.
- The log says *Stream picture lined up with its sound (…)* and *Recording picture lined up with its sound (…)* each time the line-up is set.

**How it was tested.** Running a real ffmpeg 7 in this container was not allowed, and Windows was not available. So I put a stand-in in front of ffmpeg 6.1: a small program that hands the picture to ffmpeg only while it is at most 0.1 s ahead of the sound, with the sound delivered in pieces of 85 ms or 500 ms, and optionally held back another 500 ms (like a microphone in the mix). How ffmpeg 7 schedules its inputs is written from memory, not checked against its source here. The real app ran on Xvfb at 1280x720 30 fps. The test video changed its picture every frame and started 10 s after the stream or recording began (so the start was on a still slide, as in the clip). The stream went to a local RTMP receiver, and the file was analysed frame by frame.

| Case (behind the ffmpeg 7 stand-in) | Round 118 | Round 119 |
|---|---|---|
| Stream, sound in 500 ms pieces, held back 500 ms (like the clip) | 34% new pictures, runs of up to 16 copies, 56 runs of 3+ | no runs of copies (longest: 1 copy), 0 runs of 3+ (two runs) |
| Stream, 85 ms pieces | 89% new, no runs | no runs (longest: 1 copy) |
| Recording, 85 ms pieces | 60% new (708 of 1326 frames copies) | 99–100% new, no runs |
| Recording, 500 ms pieces | 47% new, runs of 4 | 99% new, no runs |
| Recording, 500 ms pieces held back 500 ms | not run | 89–92% new, longest 1–2 copies, no runs of 3+ (three runs) |
| Stream and recording at once, 500 ms held back 500 ms | not run | stream: no runs of 3+ (four runs); recording 89–99% new. In one of the four runs the recording had one run of 10 copies, at the moment the test video loaded (the page painted only once in those 5 s on this software-rendered container); there were none during play |

(*New pictures* counts the frames that differ from the one before, in the middle of each file; the recordings' figures include about 2 s of the still slide before the video. In the stream the share of new pictures varied from 65% to 98% between runs of the same build, also in Round 118: the test video changes 30 times a second and the clock samples it 30 times a second without being locked to it, so neighbours sometimes repeat or skip one picture. *Runs* of 3 or more copies are what a viewer sees as a stall, and that is what the clip showed.)

In the stream's own log, with the stand-in holding the sound back 500 ms: Round 118 repeated 72–98 frames in every 5 s (*repeats*), with frames up to 867 ms late. Round 119 repeats 0–5 frames in 5 s, and none are late.

**Picture and sound in step** (a flash with a beep every 2 s; *sound after picture*, median of 17 flashes; within ±45 ms is not noticeable):

| | no stand-in | stand-in, 85 ms pieces | stand-in, 500 ms + 500 ms held back |
|---|---|---|---|
| Stream, Round 119 | +33 ms | −26 ms | +49 ms |
| Recording, Round 119 (stream running too) | −2 ms | −24 ms | −16 ms |
| Recording only, Round 119 | −8 ms | | |
| Stream, Round 118 | +3 ms | −29 ms | |
| Recording, Round 118 | | +71 ms (copies made the picture early) | |

The flash is found to the nearest frame (33 ms), so a single run moves by a frame either way. A minus sign means the sound comes first. The ITU's threshold of detection (BT.1359) is 45 ms with the sound first and 125 ms with the sound late; every figure above is inside it.

Two adjustments came out of these measurements. Once frames could wait for the encoder, they went out exactly on time. That showed the picture each frame carries is on average half a frame old, and in the recorder, whose capture runs in the app's main process, about a whole frame. The first Round 119 builds put the sound 30 to 60 ms ahead in recordings. The line-up now allows half a frame for the stream and a whole frame for the recorder. Its one correction now also applies when the measured waiting is 12 ms off (the pump here waits 170 to 190 ms against the 200 ms assumed).

The test setup itself was checked by feeding the same flash and beep straight into LeurCast's encoder, sender and receiver commands: 0.7 ms. While measuring, I found and fixed an error in my own sync script: it decoded at a constant frame rate, which padded the stream file's first 0.95 s with copies and made every stream look 1 s off. All the figures above use the corrected script.

Checked: `tsc`; vitest (new `tests/round119.test.ts`, 10 tests: a model of the ffmpeg 7 input gate showing the cause and the fix; the clock making room under long hold-ups and leaving short ones alone; the queue sizes; the line-up given before any sound and corrected only once; the recorder and the stream telling it with no page sound; `streamController` test updated; 1647 passed, 3 skipped); electron-vite build; e2e 8 of 8; and the real-app runs above.

**Not tested here:** Windows; a real sound card or USB microphone (dshow); a real ffmpeg 7 or 8 (only the stand-in); a real YouTube or Facebook ingest; a service longer than a few minutes; and the memory the queue uses on a busy PC (up to 221 MB at 720p30 while the encoder holds frames). Comparing with OBS and vMix was done by design, not by measurement: OBS also runs a fixed-rate video clock and lets frames queue for its encoder (written from memory). If the stream still shows repeated pictures on your PC, the log lines *Stream drawing, last 5 s: … repeats …, resynced …* and *Stream picture lined up …* tell which stage holds it up; please send the log with the recording.

## Round 118: clean sound, steady picture and picture and sound in step (stream and recording)

The attached clip (*Streaming issue7.mp4*, 1280x720 30 fps, AAC 48 kHz) was analysed frame by frame and sample by sample. It showed four separate faults, all found in the code and reproduced here before fixing them. They were measured with test videos: a 1 kHz tone with a frame counter, and a flash with a numbered beep every 2 s.

**1. The video jumped back and froze, and the sound crinkled: the stream's copy of the video chased a stale position.**
- In the clip, the picture jumped back 5.07 s at 28.27 s, then 10.23 s three times to the same spot, with 400–467 ms freezes: the stream repeated the same 10 s.
- The stream page plays its own copy of the video and follows the audience screen's position. That position comes from the audience screen's reports, but its timestamp was the moment the output was *sent* (every second), not the moment it was *measured*.
- When the audience screen stops reporting (closed, or not open), the copy saw an old position as fresh. It played at 0.96 speed (the browser time-stretches the sound, heard as crinkling) and jumped back to the old spot every 10 s. Reproduced here: jumps of −142 and −289 frames every 300 frames, and tone distortion of −20 dB.
- **Fix**:
  - The state keeps when the audience screen last reported (`positionAt`); the stream page only follows a report under 3 s old. With no recent report, the copy simply plays on.
  - It never changes the playback speed. It corrects only a real difference (over 1.5 s, at most every 15 s) with a 30 ms fade around the jump.
  - Background music follows the same rule.

**2. Dropped and repeated sound blocks: the sound was taken on the page's busy main thread.**
- A ScriptProcessor (2048-sample blocks) ran on the same thread as the page's drawing. The 1 kHz tone showed phase jumps of exactly ±16 samples, which is a whole block lost or repeated.
- **Fix**: an AudioWorklet (`/output/sound-tap.js`, served only with the output key and named in the page's script policy) takes the sound on the audio thread in 1024-sample pieces. The old processor stays only as a fallback.

**3. Gritty top end and warble: the pump between the page and ffmpeg.**
- It read between samples with a straight line (linear interpolation) and nudged its speed on every burst of sound. The tone's pitch wobbled 1.5 times more than in the file.
- **Fix**: a 16-point windowed-sinc resampler (flat to about 19 kHz).
  - The buffer level is taken as the peak of each half second, so bursts and short hold-ups are not mistaken for clock drift.
  - Speed corrections are at most 0.2% and change by at most 0.1% a second.
  - The pump starts with its full 200 ms waiting, so it no longer plays slow for its first half minute.

**4. In recordings the sound was 1.1 s behind the picture.**
- The recorder's picture timeline began when ffmpeg first read a picture, and its sound timeline when ffmpeg connected for the sound. Measured on the flash-and-beep video: 1.07 to 1.17 s late in every recording, old build and new.
- **Fix**: the recorder now lines the picture up with the sound, as the stream has done since Round 96 (`PictureSoundLineUp`, shared). It does this only once the sound really plays, and it allows for which sound tap the page uses (25 ms for the worklet, 85 ms for the old processor, recognised by the piece size).
- The log says *Recording picture lined up with its sound*, and at the end *Recording frames: … sent, … repeated*.

**Measured here (real app, Xvfb, software rendering, 4 cores):**

| | before | after |
|---|---|---|
| Recording, no audience screen (as in the clip): jumps back | 4 in 39 s | 0 |
| — repeated frames | 90 | 3 |
| — distortion + noise next to the tone (1020–1100 Hz) | −25.5 dB | −50.3 dB |
| — noise 1.1–3 kHz / 3–10 kHz | −30.9 / −43.7 dB | −63.4 / −70.3 dB |
| — sound blocks lost/repeated (phase jumps) after the first second | 142 | 0 |
| — pitch (tone period, 48.000 = exact) | 48.205 | 48.015 |
| Recording, audience screen open: distortion + noise next to the tone | −38.2 dB | −49.9 dB |
| Recording with a page re-drawing every 5 s: noisy 10 ms blocks | 8 | 1 (the fade-in at 0.12 s) |
| Recording: sound after picture | +1107 to +1142 ms | −1 to −16 ms (median), within one frame |
| Stream (RTMP to a local receiver): sound after picture | −91 ms | −29, −13, +18 ms (three runs), within one frame |
| Stream, steady state | | 30 new frames a second, 0 repeats |

The stream and the recording were also run at the same time (1280x720 30 fps stream and a 640x360 recording) without affecting each other: the stream sent 150 frames each 5 s with 0 repeats, and both were in sync. At 1920x1080 60 fps (stream) with a recording at the same time, the sound stayed clean in both (−49.4 dB stream, −53.8 dB recording next to the tone; pitch exact). This container could only paint about 38–46 new pictures a second at 1080p, with no graphics card, so the 60 fps stream repeated frames. It still sent a steady 60 a second and lost none.

Checked: `tsc`, vitest (new `tests/round118.test.ts`, 11 tests: resampler distortion and clicks under drift and bursty delivery, steady speed, the stale-position rule, the worklet tap and its script policy, the recorder's line-up; `round96` updated; 1637 passed, 3 skipped), electron-vite build, e2e 8 of 8, and the real-app measurements above.

**Not tested here**: Windows, a real sound card and graphics card, and a busy church PC. A long service (over 1 hour) was not run; the drift handling was tested over 2 minutes in unit tests. A real YouTube or Facebook ingest was not tested (only a local RTMP receiver). Comparing against OBS and vMix was done by design, not by measurement: the same jitter buffer with a sinc resampler, and audio taken off the drawing thread, which is how OBS's browser source works as far as I know (written from memory). Some frame repeats remain on this software-rendering container when the audience screen also plays the video (about 6–9%; 0 in the stream's steady state): that is the 4-core container running two videos and the encoder with no graphics card.

## Round 117: no more npm config warnings

- **Removed `.npmrc`.** It told npm to fetch an Electron 33 build of `better-sqlite3`, which the app has not used since Round 52 (the library uses `node:sqlite`). It did nothing any more except print *Unknown project config "runtime" / "target" / "disturl"* on every npm command, which the next major npm version will treat as an error.
- **README**: Node.js 22.12 or newer (as `package.json` `engines` and `.nvmrc` say), not 20; no native modules to compile.
- The *install scripts blocked* note for `electron-winstaller` (from npm's allowScripts) needs nothing: that package only serves Squirrel installers, and LeurCast builds NSIS (`npm run dist`). It was left as it is.

Checked: fresh `npm ci` without `.npmrc` (no config warnings), `tsc`, vitest, electron-vite build, e2e, and the Windows installer config still targets NSIS only. Not tested here: `npm install` on Windows itself.

## Round 116: the Light profile keeps the Preview still

- **Why**: Round 115 made the slide in Preview move on every profile. On an older computer that costs a little CPU (measured here: about +1–2% for a motion loop, +5–7% and +35 MB for a 720p video), and the Light profile is meant to keep such a computer quick.
- **Now** one rule decides (`previewMoves` in `src/shared/performance.ts`, hook `usePreviewMoves` in `perfStore.ts`):
  - **Light** (also **Auto** when it picks Light: 4 cores or fewer, 8 GB or less, or no graphics acceleration): the slide in Preview shows a still picture; a video item waits for Play in preview.
  - **Balanced** and **Best quality** (also Auto when it picks one of them): the slide in Preview moves as in Round 115.
  - With Auto, the Preview stays still until the computer's hardware has been read (a moment after start), so a slow computer never starts a video first.
- Used by the Preview slide card (`SlideCollection.tsx`), the Preview monitor (`Monitors.tsx`) and the video item page (`PlaylistBody.tsx`: `autoPlay` and `preload` follow it; its note says to press play with Light). The audience screens are unchanged on every profile.
- Light profile blurb, the *Play videos and motion loops in previews* hint, help and What's new updated.

Checked: `tsc`, vitest (new `tests/round116.test.ts`, 5 tests; `round115` updated; 1626 passed, 3 skipped), electron-vite build, e2e 8 of 8. Real app (Xvfb, fresh profile, Auto, which picks Light here: 4 cores, no graphics acceleration), playlist with a 20 s video and a Sunset Horizon loop slide. Auto/Light: the video stayed paused (0 s in 1.5 s), the loop's Preview card and monitor had 0 running animations. After switching to Balanced in the running app: the video played (1.5 s in 1.5 s), the card and monitor had 3 running animations each.

Not tested here: pressing Play in preview under Light (Round 110 button, unchanged); a real older laptop.

## Round 115: videos and motion loops play in Preview

- **Cause**: the operator's previews followed one setting, *Play videos and motion loops in previews* (`livePreviews`). The Auto performance profile picks Balanced or Light on most computers (6 cores or fewer, 12 GB or less, or no graphics acceleration), and both turn that setting off; Auto also turns it off by itself when the computer stays very busy. With it off, the slide in Preview showed a still picture, and a video item stood still until Play in preview was pressed. A fresh profile here had it off too.
- **Now the slide in Preview always moves**, whatever the profile:
  - the slide card marked PREVIEW plays its motion loop or video (`SlideCollection.tsx`: `previewed || (livePreviews && pointed)`);
  - the Preview monitor plays its video or loop (`Monitors.tsx`);
  - a video item starts playing in the preview as soon as it is picked (`autoPlay`, on this computer only, without sound unless the headphones button is on). Pause, back to the start, loop and the position bar from Round 110 still work, and nothing reaches the audience screen until Play on the audience screen or Go Live.
- The setting now only decides whether the other slide cards (when pointed at) and the Live monitor move. That keeps the lighter profiles light: one preview copy instead of every card. When the video in Preview is also on the audience screen, the preview still shows its still picture (Round 77, to avoid judder).
- Settings hint and help updated.

Checked: `tsc`, vitest (new `tests/round115.test.ts`, 3 tests; 1621 passed, 3 skipped), electron-vite build, e2e 8 of 8. Real app (Xvfb, fresh profile, Auto, `livePreviews` off), playlist with a 20 s video and a slide with the Sunset Horizon loop. Before: the video in Preview was paused (moved 0 s in 1.5 s), and the loop's Preview card had 0 running animations. After: the video played (1.5 s in 1.5 s), and the Preview card had 3 running animations; no other card moved.

Not tested here: a weak computer's speed with the moving preview (one copy, as with Best quality); a presentation slide with a video background in Preview (same card code).

## Round 114: text size up to 2000%, a value box on every text and effect slider

- **Text size up to 2000%** (`MAX_FONT_SCALE`). The Size slider has 1% steps up to 200%, 5% steps up to 1000% and 10% steps up to 2000% (445 positions, `SIZE_BANDS` in `src/shared/format.ts`).
- **A box to type the exact value** beside Size, Line spacing, Safe margin, Letter spacing and Transparency (text panel), and beside Opacity, Rotate, Shadow, Glow, Outline, Border, Corner roundness, Blur and Brightness (object effects). One shared box (`NumberBox.tsx`, `src/shared/numberInput.ts`), also used by the Countdown designer's Rotation:
  - Typing changes nothing until Enter is pressed or the box is left; Escape puts the old value back (and does not close the designer).
  - Up/Down change the value by one step (Shift: ten steps).
  - It reads `-12°`, `0,25 em`, `75 %` and the − sign; a value outside the range is brought inside it; text that is not a number is ignored.
  - A typed value is kept exactly (for example Brightness 123%), not rounded to the slider's steps.
  - The box shows the value under the knob while the slider is dragged.
  - Where a saved format allows more than the slider shows, the box can go further: line spacing 0.8–2.5 (slider 1–2), safe margin up to 25% (slider 20%).
- **Rotate** now moves in 1° steps and clicks into 0°, ±45°, ±90°, ±135° and ±180° within 3° while dragged, with a 0° button to put it straight (it moved in 5° steps). Opacity moves in 1% steps.
- **Layout**: in the text panel, each slider with a box takes a whole row (label and box on one line, a long slider under it), so labels no longer wrap and the sliders are longer and smoother. Text position and Capitals share a row, and Text direction has its own.
- Fix found while testing: Escape in a box used to apply the typed value when the box lost focus.

Checked: `tsc`, vitest (new `tests/round114.test.ts`, 3 tests; `round113` updated to 2000%; 1618 passed, 3 skipped), electron-vite build, e2e 8 of 8. Real app (Xvfb), slide designer with a new text box: typed Size 1500, Line spacing 1.6, Safe margin 10 then Up twice (12), Letter spacing 0.2, Transparency 30, Opacity 70, Rotate −12, Shadow 10, Glow 8, Outline 3; Rotate 400 became 180; Glow "abc" kept 8; Escape on Line spacing kept 1.60 and the designer open. The saved slide held exactly these values (`fontScale 1500, lineHeight 1.6, margin 12, letterSpacing 20, opacity 70`; `fx opacity 70, rotate 180, shadow 10, glow 8, outlineW 3`).

Not tested here: touch dragging; the other editors that use the same text controls (song, Bible, theme) were not opened on screen.

## Round 113: text size up to 1000%, with a box to type it

- **Bigger text**: the Size of a text box (slide designer, song, Bible, theme and slide editors, everything that uses the shared text controls) now goes from 15% to 1000%. Before, the slider stopped at 200% and the saved limit was 600% (`MAX_FONT_SCALE`, now 1000).
- **A slider you can still aim with**: a plain 15–1000% slider moves about 6% per pixel. This one has 1% steps up to 200%, where most text sits, and 5% steps from 200% to 1000% (`sizeToSlider` / `sliderToSize` in `src/shared/format.ts`), so the knob moves smoothly and every position is a different size. The arrow keys move one step.
- **Type the size**: the box next to Size takes an exact percentage. Enter or leaving the box applies it, Escape cancels, Up/Down change it by 1% (Shift: 10%). Values outside 15–1000% are capped, and text that is not a number is ignored.
- Text bigger than its box overflows it, as before; drag the handles to make the box bigger.

Checked: `tsc`, vitest (new `tests/round113.test.ts`, 4 tests; 1615 passed, 3 skipped), electron-vite build, e2e 8 of 8. Real app (Xvfb), slide designer: dragging the Size slider to the right end showed 120, 153, 186, 290 … 940, 1000 on the way; typing 250 put the knob at the 250 place; one arrow key from 250 gave 255; 55 left keys from 255 gave 156; "abc" was ignored; 2000 became 1000; 420 and 1000 showed on the slide.

Not tested here: touch dragging of the slider; a 1000% title on a real projector.

## Round 112: media from the Local Library or this computer, missing files, playlist export and import

**Can a playlist use a file where it is, without the media library? (feasibility)** Not reliably, so LeurCast does not play files from their original place. Everything in LeurCast points to a media library entry, and files are served only from the media folder (`assetPath`), on purpose:
- Delete permanently and storage cleanup remove the file of an entry. Pointing entries at your own folders would let them delete your originals.
- Videos a screen cannot play, or that judder, need the converted or 1080p smooth copy (Round 84), which lives in the media folder.
- A USB stick or network drive can be unplugged in the middle of a service.
- Backups, exports, the phone remote and the stream all need a file LeurCast manages.

What this round does instead: picking a file no longer needs a separate upload. The picker brings it into the library in the same step, and the original path is remembered.
- **Picker with three places**: Add › Picture / Video / Audio, presentation media and the background pickers now show Media library, **Local Library** (the folders added in the Media library, with Up, search and multi-pick) and **From this computer…**. A picked file is checked, converted or given a smooth copy when needed, deduplicated (the same file is never stored twice) and added to the playlist or presentation at once; several can be picked in one go. Motion loops keep Import motion loop (SVG, GIF)… in the motion loop picker.
- **Where each file came from**: a new `source_path` on each media entry (migration 015) records the original path. It is kept when the same file is picked again.
- **Missing or moved files**: a strip above a playlist or presentation says when a file it uses is gone (checked when it opens and when the window comes back to the front). Find missing files… lists them: **Relink** takes the file again from its original place when it is still there, **Locate…** lets you pick where it is now (converted when needed). Everything that uses the entry follows, because the entry keeps its id. Media library › More tools › Find missing files… covers the whole library.
- **Playlist export and import** (Settings › Backup & import › Playlists): the export is one `.playlist.shepbackup` file built on the backup container that presentation export already uses (`collectBackup` limited to one playlist). It holds every item in order with its group, notes, colour, song key and arrangement, slide order, countdown look, background, music, planned time and hotkey, plus the songs, presentations and media files used (also those inside item settings, such as a countdown background). Import shows what is in the file first, then adds it as a new playlist ("(imported)" when the name is taken), with new ids for everything and no doubled songs, presentations or files (by content). A file missing from the export comes in as a missing entry instead of dropping the item; the Missing media files dialog opens so it can be located. Old `.json` playlist files still import.

Checked: `tsc`, vitest 182 files (1611 tests, 3 skipped; new `tests/round112.test.ts`, 9 tests: picked list and source path, a moved original keeps working, relink, export one playlist with files and import it back with order, groups, key, planned time, hotkey, colour, countdown background and music kept, a missing video as a placeholder then located, a second import named "(imported)" without doubled files, an older manifest still read), electron-vite build, e2e 8 of 8. Real app (Xvfb): Add › Image › Local Library › Add a folder showed the folder's picture, Use added it; a video and an audio file came in with From this computer…; Export wrote `T.playlist.shepbackup` with 3 files; Import showed 3 items and 3 files and made "T (imported)" with the same 3 items; after deleting a library file the strip appeared, the dialog showed "Found at …" and Relink cleared it.

Not tested here: Windows paths and drive letters, a network drive that is slow to answer, a very large video picked from a USB stick (it is converted or copied as on import), importing the playlist file on another computer.

Limits: the copy uses disk space (a file is stored once however often it is picked). A file edited at its original place is not picked up again automatically; use Relink. Export and import of a playlist include the songs and presentations it uses, but not your themes or stage layouts.

## Round 111: the selection frame turns with the object

- **Handles that did not follow a turned object (root cause)**: the slide designer (Audience display designer, presentations) drew an object turned with Object › Rotate, but its selection frame and the eight handles were drawn level. Dragging a handle also resized the object as if it were level, so the corner under the pointer and the corner you grabbed did not match. Now the frame and its handles turn with the object (`SlideCanvas.tsx`), and resizing works along the object's own sides: the handle follows the pointer and the opposite corner stays in place (the same `resizeBox` rotation maths the Countdown designer uses since Round 105). Cursors match the turn.
- Typing in a turned text box: the editing box is turned too (`InlineTextEditor.tsx`), so the words you type sit where the slide shows them.
- The dashed outlines on a slide are the frames of the other objects, such as the empty title and subtitle text boxes of a Title slide. They are not part of the selected object.

Checked: `tsc`, vitest (new `tests/round111.test.ts`, 3 tests), electron-vite build, e2e 8 of 8. Real app (Xvfb): a gradient rectangle turned −35°: the frame and all eight handles sit on its turned edges; dragging the bottom-right handle 40×24 px grew it, the handle stayed within 3 px of the pointer and the top-left corner moved 2 px (rounding).

Not tested here: typing in a turned text box on screen (the same frame code; the editor turn is checked by a unit test), touch on a turned object.

Limits: while a turned object is resized it does not snap to the guides (its sides are not level); moving it still snaps.

## Round 110: countdowns keep their own design, one web page, video preview

- **Countdowns in a playlist are independent (root cause)**: a countdown item stored only its time and caption; its look (design, font, colours, background, animation, end text) came from the one shared countdown screen. Picking a design while editing one countdown changed that shared screen, so every countdown in every service changed with it. Now each countdown item keeps its own look (`look` in the item's cue, `src/shared/countdownItem.ts`):
  - A new countdown takes the countdown screen's current look and caption, then keeps them.
  - The Countdown editor and the Countdown designer, opened from a countdown in a service, change only that item (`saveCountdownChange`, and the designer's Use / delete now go through it). Opened on their own (Timers), they change the shared countdown as before.
  - Edit on a countdown opens the editor or designer for that item's own design.
  - The card, Up Next, Preview and Go Live show the item's own look (`applyCue` puts the look in; a key the item's look leaves out is not taken from the shared screen).
  - Countdowns saved before this round get, once at start-up, the look and caption they show today (`freezeCountdownLooks`, main process), so they stop following the shared screen.
- **Website items: one page, no repeated card**: a web item showed the live page and, under it, a slide card with a grey "Web page · canva.com" placeholder of the same page. The card did nothing the page and its toolbar do not (Edit link, Reload, sound, Control the audience screen). A playlist item (or presentation) that is one web page now shows only the page, with a PREVIEW / LIVE badge on it, a Put in Preview button when another slide is in Preview, and the card's right-click menu on the page. Items with several slides keep their cards.
- **Play a video in the preview**: a video item now has Play in preview / Pause, Back to the start, Loop and the position bar for the preview copy, with sound on the preview speakers when the headphones button is on. The audience screen shows and hears nothing until Play on the audience screen (or Go Live), which pauses the preview copy. Once on air, the controls work the audience screen as before.
- The floating Previous/Next pager no longer covers the web page toolbar or the video controls (room below them).

Checked: `tsc`, vitest (new `tests/round110.test.ts`), electron-vite build, e2e 8 of 8. Real app (Xvfb): two countdowns added; the first set to the Ring design in its editor; the second stayed plain (saved items, cards and Up Next); the shared countdown was not touched. A YouTube web item showed one page with the PREVIEW badge and no card. A video item: Play in preview ran it 2.5 s in the preview while the audience screen had nothing, Pause stopped it.

Not tested here: a Canva page (this machine's network blocks it), Preview sound through real speakers, a library with countdowns made in an older version (covered by a unit test of the start-up step).

Limits: going live with a countdown item still sets the shared countdown screen (Timers) to that countdown, as it did for the time before; the other countdown items are not affected. A countdown item whose caption is cleared shows the shared countdown's caption. The vMix and OBS protocols were written from memory.

## Round 109: Free, Pro and Studio as on the website

The app's locks now follow the plan list from the website (`cuedeck-plans.md` as edited by the developer), with these decisions: Bible downloads and imports are Pro; all audio routing and the MP3 player are Pro; the premium groups are Studio; and the new rules apply to every licence.

- **Plans** (`FEATURES` in `src/shared/license.ts`, in website order):
  - **Pro**: second audience screen, websites and YouTube on screen (new), stock, the 34 built-in motion loops (new), MP3 player with background music and audio routing (new), remote users, motion loop editor, more countdown designs and the Countdown designer (the 9 Modern and Scenes designs past the free 3), Planning Center (moved from the automation item), more Bibles (downloads and every Bible format, new).
  - **Studio**: macros, looks, timelines, lighting, MIDI and schedules (moved from Pro), premium motion loops and premium countdowns (the 22 motion designs and the 17 Premium and Live countdowns, new), built-in streaming, PTZ, backup recording, Stream Deck and Companion (moved from Pro).
  - **Free**: services, songs and chords (Nashville too), stage display, presentations, the five included Bibles, pictures and videos with your own imported loops, 3 countdown designs, Quick Show, one audience screen and the phone remote, cameras with OBS and vMix, viewer chat, backups.
- **Existing Pro licences**: a licence names its plan, not a list of features, so every Pro licence now works as the new Pro: macros, looks, timelines, lighting, MIDI, schedules and Stream Deck/Companion need Studio. Everything else a Pro licence had stays in Pro or Free.
- **Where it is checked** (renderer asks first; the main process checks again where it can):
  - Web content in Add content (Pro mark on the menu item).
  - Built-in and premium loops in the motion loop picker (tier mark on each locked tile), a new design based on a premium loop, Export motion designs.
  - Countdown designs (tier mark per design and per group), Customise a premium design, a built-in background in the Countdown designer.
  - Bibles: download of a non-included Bible, Import Bible file (renderer and main: `bible:preview`, `bible:commit`, `bible:install`).
  - Audio: playing from the MP3 player (renderer and main `audioController`), saving a speaker other than the default (renderer and main `settings:set`).
  - New `src/shared/planGates.ts` says which plan each loop and countdown design needs.
- Licence card plan blurbs, Licence Maker blurbs, help, `docs/FEATURES-AND-LICENSING.md` and the website files (`npm run website:plans`) updated.

Checked: `tsc`, vitest (new `tests/round109.test.ts`; round 47 and 52 tests changed on purpose because their features moved), electron-vite build, e2e 8 of 8. Real app (Xvfb) with an ended trial: the Licence card shows Free and the three lists; Add content › Web content shows the Pro mark and asks for a LeurCast Pro licence.

Not tested here: every lock on screen one by one (loops, countdowns, Bibles, music were covered by unit and source checks), a real Pro or Studio licence after the change.

Limits: what is already made keeps working (web slides, loops and countdowns already on slides, a speaker route saved during a trial stays until it is changed). A whole-settings import is not checked. On Free, a slide's background music does not start and a notice says so, because it uses the MP3 player. The vMix and OBS protocols were written from memory.

## Round 108: Free, Pro and Studio line-up for the website

- **Free list brought up to date** (`FREE_ITEMS` in `src/shared/plans.ts`): 9 items became 12. New: Websites and YouTube on screen; Quick Show, lower thirds and announcements; Cameras, OBS and vMix. Existing items now mention what was added since Round 57: Prepare and Service modes, hotkeys, song backgrounds per slide, second language, OpenLyrics and ProPresenter import, stage on any tablet by QR code, the eight-handle and touch-screen slide designer, PowerPoint click animations, two Bible translations side by side, 56 built-in moving backgrounds, phone remote Quick Show and video control, sound routing, automatic backups and storage cleanup.
- **Paid descriptions** (`FEATURES` in `src/shared/license.ts`, also shown in the app's Licence card): the countdown item names all 29 designs, scenes in any colour, changing words, animations, own fonts and design files; the motion loop editor says what it changes; Stream Deck and Companion mentions vMix and OBS. The Pro tagline names the countdown designs. Prices, plans and which features each plan unlocks are unchanged.
- Checked that every paid feature is really locked in the app (renderer and main process) and that everything in the Free list needs no licence. Counts come from the code: 29 countdown designs (3 free), 34 built-in loops plus 22 motion designs.
- `docs/website/cuedeck-plans.{md,json,html}` regenerated (`npm run website:plans`); names and the JSON format are unchanged so the website can read them as before. Checked: `tsc`, vitest, and the Licence card on screen.

## Round 107: Handles with a finger, GitHub checks fixed

- **Slide designer boxes and touch (root cause)**: a slide box had no `touch-action`, so on a touch screen the browser took a finger drag on the box as a scroll and cancelled it partway (on screen the box moved 16 px of a 30 px drag). The boxes now set `touchAction: 'none'` when they can be edited (`SlideCanvas.tsx`), as the countdown, stage and audience boxes and all handles already did. The slide, countdown and stage boxes also end a drag on `pointercancel` now (the audience editor and the handles already did), so a drag the system cancels does not stay attached.
- **GitHub, Windows check (`npm audit`)**: semver 7.0.0–7.8.5 has a ReDoS advisory (GHSA-rfgr-cjwv-66j6), and `app-builder-lib` and `electron-updater` each brought their own copy (7.7.x). `package.json` `overrides` now force `semver ^7.8.6` inside both, and the lockfile has one semver 7.8.6 for all. `npm audit --audit-level=moderate` reports 0 vulnerabilities. The two semver 6.3.2 copies left are outside the advisory.
- **GitHub, Linux check (UI tests, root cause)**: after the welcome tour is skipped, the "Before your first service" checklist opens 1.2 s later by itself. On the slower GitHub machine it opened before the test clicked New song, and its backdrop took every later click (6 of 8 failed, "intercepts pointer events"). This was reproduced here by adding a 2.5 s pause: the same 6 failures. The test now waits for the checklist, closes it, and checks later that it does not open a second time (it is shown once per session). With and without the pause: 8 of 8.
- The npm lines "Unknown project config runtime / target / disturl" are warnings from `.npmrc` (they tell native modules to build for Electron) and do not fail the check. They were left as they are.

Checked: `tsc`, vitest (new `tests/round107.test.ts`), electron-vite build, e2e 8 of 8, `npm audit` 0, `npm ls --all` clean. Real app (Xvfb) with real touch input (Chromium touch events; the app saw `pointerType` touch):
- **All four editors** (slide designer, countdown designer, stage layout, audience layout): a tap picks the box and shows 8 handles; each of the 8 handles dragged 24 px inward with a finger moved only its own sides, within 1 px; a finger 7 px off the corner handle still resized; a finger on the box moved it without changing its size.
- **Turned countdown box at 30°**: each of the 8 handles dragged with a finger along the turned sides; the opposite corner or side stayed within 2.4 px and the handle landed within 2.4 px of the finger.
- **Rotation slider**: a finger slid from 20° across the middle went through 0°, and tapping the 0° button set 0°.
- 54 of 54 after the fix (the slide designer's box drag failed before it).

Not tested here: a physical touch screen, pen, Windows touch; pinch-to-resize (not supported: one finger at a time).

Limits: on the Rotation slider, Chromium ignores the first few pixels of a finger slide and then jumps to the finger, so a short slide can pass 0°; the 0° button and the number field are exact. A box picked in an editor no longer lets a finger scroll the page from on top of it; scroll from outside the canvas. The vMix and OBS protocols were written from memory.

## Round 106: Turned boxes on screen, rotation back to 0°

- **Rotation could not be set to 0° with the mouse (root cause)**: the countdown designer's Rotation slider has 361 steps (−180° to 180°) in under 300 px, so one pixel is one to three degrees and a drag can jump over 0° (the screenshot showed 1°). The slider now clicks into 0° and every 45° within 3° while it is dragged with the pointer (`snap` on `RangeInput`, `snapValue` in `src/shared/resize.ts`). The arrow keys keep their exact 1° steps. There is also a number field to type an exact angle, and a 0° button. `Slider` (`EditorShell.tsx`) takes `snap`, `exact` and `reset` for this; other sliders are unchanged.
- **Found while testing turned boxes on screen**:
  - **Picked box under others**: a later box drawn over the picked box (the timer box over the caption's corner) took the click meant for the handle. The picked box now sits on top for the mouse in all four editors. Only hit-testing changes, not how the design looks. The slide designer's inline text editor sits above it, so typing still works.
  - **Handles cut off at the edge**: the countdown, stage and audience canvases cut off everything at their edge, so the corner of a turned box past the edge (and half of each edge handle) could not be grabbed. Only the picture is clipped now; the boxes and handles are not.

Checked: `tsc`, vitest (new `tests/round106.test.ts`: snapping, and the opposite corner or side of a turned box staying put for every handle at 30°, −45°, 90°, 135° and 180°), electron-vite build, e2e. Real app (Xvfb):
- **Countdown designer, rotation**: clicks one pixel apart around the middle gave −5° then 0° then 6° (one pixel is several degrees here), and a slow drag went −4°, 0°, 4°, so 0° is reached and 1–3° snap to it. The old slider was not measured on screen. Arrow keys still go 0 → 1 → 2 and back to −1. Typing −7 and the 0° button work.
- **Countdown designer, turned box**: at 30°, −45°, 90° and 135°, each of the 8 handles was dragged with the mouse along the box's turned sides. The opposite corner or side stayed within 2.4 px, the dragged corner landed within 2.4 px of the pointer, and a side moved only across itself (a 12 px sideways pull was ignored). Shift kept the proportions at each angle. 36 of 36.
- **Other editors**: the Round 105 test in all four editors was run again, plus double-click typing in the slide designer: 49 of 49.

Not tested here: touch and pen, Windows.

Limits: a turned box can be so long that one end is outside the editor window (for example a box 60% wide turned 90°). That end's handles cannot be reached; use the other end or the Wide and High fields. The vMix and OBS protocols were written from memory.

## Round 105: Eight resize handles on every object

- **Eight handles**: a picked box now has a handle at each corner (squares) and on each side (bars) instead of one bottom-right square. This covers the slide designer (`SlideCanvas`, used by the designer and the presentation editor), the countdown designer, and the stage and audience layout editors. All four use one component (`src/renderer/src/components/ResizeHandles.tsx`) and one rule (`resizeBox` in `src/shared/resize.ts`), so they behave the same.
- **How a drag resizes**: a corner changes width and height, a side changes only that side, and the side across from the handle stays put. Before, resizing from the top or the left was not possible at all. Shift keeps the proportions, from a corner or a side. Alt grows and shrinks around the middle. Sizes stop at each editor's own minimum and, for an unturned box, at the canvas edge, without pushing the other side. In the slide designer a dragged side snaps to the centre, the edges and other boxes, as moving already did.
- **Turned boxes** (countdown designer rotation): the pointer is read along the box's own sides and the opposite corner stays fixed on the canvas. The handles turn with the box, and each cursor points along its turned side.
- **Logo** (audience editor): it always keeps its proportions, because its height comes from the picture, and it stays within its 3–40% size limits.
- Moving, arrow-key nudging, Alt+arrow resizing, rotation, snapping when moving, inline text editing, Delete and Ctrl+D are unchanged. The help texts and hints in each editor now describe the handles.

Checked: `tsc`, vitest (new `tests/round105.test.ts`: every handle, Shift, Alt, minimum size, canvas edge, snapping, a turned box keeping its opposite corner, cursors), electron-vite build, e2e. Real app (Xvfb, a fresh profile), in the audience layout editor (lyrics area), the stage layout editor (an editable copy), the slide designer (a text box) and the countdown designer (the caption box): 8 handles shown; each of the 8 handles dragged with the mouse moved only its own sides (within 2 px; the stage and countdown editors round to 0.5%); Shift on a corner kept the proportions; Alt kept the middle; dragging the box still moved it without changing its size. A 30° turned countdown box showed its handles turned and the right-side cursor as a diagonal. 48 of 48 checks passed.

Not tested here: touch screens and pens (the handles use pointer events with touch-action off, as before), Windows. (Resizing a turned box was measured on screen in Round 106.)

Limits: on a very thin box (for example a stage text strip 11 times wider than tall), Shift's proportions are off by a few percent after the 0.5% rounding those editors already had. Handles on a box at the very edge of the countdown canvas are half cut off by the canvas edge, as the single handle was before. The vMix and OBS protocols were written from memory.

## Round 104: Song backgrounds on air, stage Next slide

- **Song slides went live with the first slide's background (root cause)**: the screens redraw the background only when it changes, so a looping video keeps playing between lyrics. They decided "changed" from a signature of the file number, kind, darkness and fit (`OutputView`), without the motion loop's name, and every built-in or designed motion loop has file number 0. So once a song started with one motion loop, slides with a different loop were taken to have the same background and the first loop stayed on the audience screen, the Live monitor, the stage live box and the stream (all drawn by `OutputView`), whether by Next or by sending a slide straight to live. The editor, the cards and Preview draw each slide on its own, which is why they looked right. `mediaSignature` (`src/shared/media.ts`) now includes the loop; pictures and videos were not affected. Motion loops on screen carry `data-motion` for checks.
- **Stage Next slide empty (root cause)**: `buildStageFeed` (`src/shared/stage.ts`) left the next slide blank whenever it belonged to another item, so on a one-slide item (a welcome picture, as in the screenshots) and on the last slide of every song the Next box was empty; and the box could only print words, so a picture slide next showed nothing. Now the next slide is the one after the live slide in the list the live slide came from, also across items (its caption becomes "Song B · Verse 1"); a video or countdown next is named; and the slide itself (`nextSlide`, without notes, chords, music or actions, checked by `parseStageFeed`) goes to the stage so the Next box draws pictures, web pages and designed slides with pictures as a small still. It follows every change of the live slide (the feed is sent on every change, as before). Affects every layout with a Next box, including Framed and Framed + live; the earlier rule "blank at the end of an item" was deliberate and its test was changed.

Checked: `tsc`, vitest (new `tests/round104.test.ts`; `tests/stage.test.ts` updated for the new rule), electron-vite build, e2e. Real app (Xvfb): a song with aurora / golden bokeh / aurora on its three slides in a service with a second song, audience and stage windows open. Before the fix the audience screen stayed on aurora for all three slides and when slide 2 was sent straight to live; after it, aurora → golden bokeh → aurora, and golden bokeh on the direct send. Stage on Framed: Next showed BBB two, CCC three, then "ZZZ first of B" (the next song) at the end of the first song; the same on Framed with live screen, its Live preview box showing the slide with its loop.

Not tested here: Windows. (A picture slide in the Next box was checked on screen after this round: a picture slide, a picture media item and a presentation picture box each showed as a picture in Framed and Framed + live.)

Limits: the Next box follows the list the live slide came from (a service, or a song or presentation page). The vMix and OBS protocols were written from memory.

## Round 103: YouTube videos on a slide, folded list, Ctrl+Click backgrounds in a service, your own licence key

- **YouTube grey box (root cause)**: reproduced here. The YouTube home page loads in the slide's frame, but YouTube's full video page (`/watch`) crashes the frame's renderer as soon as it loads inside a frame, and a crashed frame is drawn as a grey box. The same crash happens in plain Electron with no LeurCast code, so it is not LeurCast's sandbox. YouTube's embedded player does run in a frame (Round 101). Now a frame that is about to open a YouTube video, Shorts or live page is sent to that video's player instead (`youtubePlayerFor` and `YOUTUBE_PAGE_URLS` in `src/main/frameHeaders.ts`): for full page loads by a request redirect (main app and capture helper), and for YouTube's own in-page moves (clicking a video on its home page or search) on `did-navigate-in-page`. A player opened from a YouTube page carried YouTube itself as its Referer, which the player refuses (error 152-4); that Referer is now replaced by LeurCast's site too.
- **Folded list showing (root cause)**: the folded strip lay over the list with a see-through colour on hover (`bg-raised/50`), and the mouse is over the strip right after folding, so the list showed through. The strip is solid now, and the list is hidden (`visibility: hidden`) once the 0.3 s fold has finished and shown at once on unfolding (`.sidebar-body` in `src/renderer/src/index.css`).
- **Ctrl+Click slides in a service, then Background…**: Songs and Presentations already had it; the Playlists slide panel did not. Now Ctrl/Cmd+Click and Shift+Click pick slides of the selected song, presentation or text slide, the header shows how many are picked, and Background… gives them one background (`setServiceSlidesBackground` in `src/renderer/src/operator/SlideEditor.tsx`). It is saved where the slides live (the song or presentation), like the slide editor's Change background…. If the item has a service background (which covers every slide), LeurCast offers to remove it. The first Ctrl+Click keeps the slide clicked before it, so click 1 then Ctrl+Click 3 and 4 picks three (`nextPicks`, also used by Presentations).
- **Trust your own licence key**: `npm run license -- trust "C:\Users\you\Downloads\License"` (the folder with `license-private.pem`, the key file, or a public key `.pem`) writes that key's public key into `src/main/licenseKey.ts` (`trustKey` in `tools/licenseCore.mjs`). The private key is only read, never copied. Then build and install LeurCast again; it accepts licences signed with your key and no longer the ones signed with K-WCBE-KJG7.

Checked: `tsc`, vitest (new `tests/round103.test.ts`: the YouTube addresses turned and left alone, the Referer rule, trust with a folder, a key file and a public key, a licence signed with the trusted key genuine and not for the old key, wrong inputs refused without touching the file), electron-vite build, e2e. Real app (Xvfb, real YouTube): before the change, a watch page loaded in the slide's frame gave "Target crashed" and a grey box; after it, a full page load and a click on a search result both end on the YouTube player ("Me at the zoo", 0:19, controls) and nothing crashes. A song in a service: click slide 1, Ctrl+Click 3 and 4, "3 picked", Background… → motion loop → the three slides have it in the song and slide 2 does not; with a service background set, Apply offers Remove it and the slides show their own. Folded list: strip solid on hover, list `visibility: hidden` folded, visible at once when unfolding. `npm run license -- trust` on a new test key: K-WCBE-KJG7 → the new key, run again says nothing changed (the test change to `licenseKey.ts` was undone).

Not tested here: the YouTube video stream actually playing (its video servers are blocked in this environment), Windows, a build with the user's own key.

Limits: a clicked YouTube video plays in YouTube's player, not on YouTube's full page (no comments or recommendations beside it). The audience screen shows the slide's address, not where the operator clicked to in the preview, unless Control the audience screen is on. The vMix and OBS protocols were written from memory.

## Round 102: Countdown edits reach the service, song backgrounds, YouTube check

- **Countdown edited from a service (root cause)**: a countdown item keeps its own time and caption (they override the Countdown editor's, so each service can have its own). Edit content opened the shared Countdown editor, which wrote the time and caption to the shared settings, so Done changed nothing the item showed. The editor now knows which item it was opened for (`src/renderer/src/operator/countdownItemEdit.ts`, `splitCountdownPatch` in `src/shared/countdownItem.ts`): the time, mode and caption go to that item (its card and Go Live follow), the look stays shared. A banner says so, Current time (not an item mode) is hidden, and Add to a service is hidden there.
- **Song backgrounds (root cause)**: in a service, Background… on picked items sets one background for every slide of that song in that service. While it is set, Change background… on a slide saved the slide's background to the song but the service kept showing its own one, so nothing seemed to change. The slide editor now says so and offers to remove the service background (also on Save). The song page has **All slides…** (one background for every slide), the Song tab says how many slides have their own background and can clear them, and the Song editor's background panel has Use for this section / every slide.
- **YouTube**: tested against the real YouTube here. Without the Round 101 Referer fix YouTube answers "Video player configuration error / Error 153"; with it, the real player loads ("Me at the zoo", 0:19, controls) in the operator preview and on the audience screen of the installed-style app (pages from file://), for watch links, the home page and playlist links. The video stream itself could not be fetched here (its servers are blocked in this environment). A page that does not load now says why under the preview and in the log (`frameProblem`, `src/main/frameHeaders.ts`), and renderer or helper processes that stop are logged.

Checked: `tsc`, vitest (new `tests/round102.test.ts`), electron-vite build, e2e. Real app: a countdown item 5:00 "Starting soon" → Edit content → 10m and caption → Done → the item is 10:00 "Service begins in" and its card shows it, the shared countdown unchanged; song page Background… on one slide and on two Ctrl+Clicked slides, All slides… on all four; Change background… from the service saves to the song; with a service background set, the note shows, Save asks, Remove it shows the slide backgrounds; YouTube player in preview and audience; an unreachable address shows its reason.

Not tested here: YouTube video actually playing (video servers blocked here), Windows (the user's grey box was not reproduced on Linux).

Limits: with a service background set, a song's slides all show it; the vMix and OBS protocols were written from memory.

## Round 101: Recording, stream sound, YouTube, playlists, songs and sidebar

- **Recording length (root cause)**: Stop closed the picture pipe, but the sound input (the silent source or the microphone) never ended, so ffmpeg kept running until it was killed after 10 s. On Windows that kill is immediate, so the `.mkv` was never finished (no length, no index) and players showed a wrong length such as 2,000+ minutes or stopped after a few seconds. The recorder also stamped frames with the wall clock at a changing rate. Now (`buildRecordArgs` in `src/shared/record.ts`, `src/main/recordController.ts`): frame *n* is at *n*/fps (`FrameClock`), `-fps_mode cfr` (or `-vsync cfr` on ffmpeg older than 5.1, retried once by itself), `-shortest` so ffmpeg ends as soon as the picture ends, every sound input is re-timed to start at 0 (`aresample=async=1:first_pts=0`), and the app's own sound is fed to the recording over a local connection (`src/main/appAudioFeed.ts`) instead of a silent track. ffmpeg now finishes within about 50 ms of Stop. The in-app timer was already right; the wrong number was the unfinished file.
- **Stream crackle (root cause)**: the app's sound reached ffmpeg in uneven bursts and the buffer cut or padded samples when the sound card clock and the stream clock drifted apart, each cut being a click. `PcmPump` (`src/shared/appAudio.ts`) is now a jitter buffer (200 ms target, 600 ms max) that follows the drift with a tiny resampling (at most 0.5 %) and fades in and out instead of cutting. A peak limiter (`alimiter`, −0.2 dBFS) sits after the mix so loud songs plus the microphone no longer clip into distortion; the meter reads after it. Recordings get the same limiter. Audio output to speakers is not changed.
- **YouTube and Vimeo playback (root cause)**: the installed app loads its pages from a file, so the player frame was requested without a web address (Referer) and YouTube answered with error 153. `withEmbedReferer` (`src/main/frameHeaders.ts`) gives those player frames the LeurCast website as their address when they have none (main window, audience windows and the capture helper).
- **Countdown in the service order**: the slide panel and Up next show the countdown's real design (its timer frozen at the start time), not a blank card.
- **Edit from the service order goes to the right editor** (`editorFor` in `src/shared/editorRoute.ts`): a countdown opens the Countdown designer (or the countdown settings when it uses a built-in design), a motion loop opens the Motion design editor (saving a copy keeps the service item pointing at it), a song opens the Song editor at that slide (Done returns to the service), a text slide opens the text slide editor.
- **Songs: pick several slides and reorder**: on the song's page Ctrl+Click (Cmd+Click) picks slides, Shift+Click a range, Esc clears. **Background…** gives all the picked slides one background in one Undo step. Slides can be dragged to a new place (also into another section); dragging a picked slide moves all the picked ones. The order is saved to the song (`placeSlides` in `src/shared/songOps.ts`).
- **Sidebar**: one smooth width change (0.3 s) instead of the labels fading out and back in; the list stays in place and is clipped, the folded strip sits over it, and the toggle icon flips (rotateY) to show open and closed. Reduced motion turns the flip off.

Checked: `tsc`, vitest (new `tests/round101.test.ts`: the buffer simulation gives 0 clicks at 0, ±0.05 % and ±0.2 % drift and stays under 700 ms; record arguments; the one-time `-vsync` retry; editor routing; slide moves; the Referer rule), electron-vite build, e2e. Real ffmpeg 6.1 recordings: ffmpeg ends 24–46 ms after Stop; a 12 s recording is 12.01 s with 360 frames; with the app's sound the sound track matches the picture; a sound input starting at a 33-hour timestamp still gives a file starting at 0. The real app (Xvfb): Ctrl+Click picks 2 slides, the bulk dialog reads "Background for 2 slides", a mouse drag reorders AAA BBB CCC DDD into CCC AAA BBB DDD and the song keeps it, the sidebar width moves smoothly both ways with the flip, the countdown card and its Up next thumbnail show the real design, and Edit opens the Countdown, Motion design and Song editors for those items.

Not tested here: YouTube or Vimeo playback itself (not reachable from the build machine), a Windows microphone (dshow) recording, a real stream to YouTube or Facebook, the Countdown designer route with a custom design.

Limits: the first second or so of the app's sound can be missing from a recording while ffmpeg connects; a section emptied by a drag is removed; in Preview a YouTube player starts only after a click in Interact mode (so the operator speakers stay quiet); the vMix and OBS protocols were written from memory.

## Round 100: LeurCast website, repositories and taskbar icon

- **Website**: every link, button and Help text now says and opens `https://leurcast.badua.uk/` (Settings › Application, Licence › Get Pro or Studio licence and Order on…, Support this project; `PROJECT_URL` in `src/shared/contact.ts`). The licence-server guide's example name is `licence.leurcast.badua.uk`; `LICENSE_SERVER` itself stays empty until that server exists.
- **Releases repository**: `ruelbadua/leurcast-releases` (`UPDATE_REPO`, electron-builder `publish`, the Updates card example). Migration `014_update_source_leurcast.sql` clears a repository saved in Settings › Updates only when it is the old `ruelbadua/cuedeck-releases` (any spelling of case), so that install follows the official one; other repositories stay as they are.
- **Project repository**: `package.json` now names `https://github.com/ruelbadua/leurcast.git` as its repository and the website as its homepage. Nothing else in the code named the project repository.
- **Taskbar icon**: the window, taskbar and installer icons (`build/icon.png` 1024, `build/icon.ico` 16–256 with 20/24/40 for the taskbar's scaled sizes, `build/icon.svg`) are the LeurCast mark in Sky Blue #3AA0EE with the orange dot, drawn from the kit's `icon.svg` by Chromium. The white logo seen on the taskbar was most likely the old CueDeck icon (a white C on a blue tile) still pinned or cached: the app id is unchanged, so a running LeurCast groups under an old CueDeck pin. Unpin it and pin LeurCast again (Help says so).
- Checked: TypeScript, the unit tests (new `tests/round100.test.ts`: website addresses, releases repository in code and electron-builder.yml, the migration with the old name, other spelling and another repository, package.json, the icon's colour and sizes), the build, the end-to-end tests, the icon sizes looked at on a dark background.
- Not tested: a real Windows taskbar, an upgrade from CueDeck, and an update download from the new repository (it does not exist yet from here).
- Limits: installs from before this version still check `ruelbadua/cuedeck-releases` for updates. Renaming that repository on GitHub to `leurcast-releases` should keep them working (GitHub redirects renamed repositories; not tried from here); a newly made repository does not, so then publish this version to the old one once as well.

## Round 99: CueDeck is now LeurCast

- **New name and brand kit** (the kit is in `brand/`, with its brand sheet): the top-bar lockup, Help, the tour and the application pages draw the new LC mark and LeurCast words (`Brand.tsx`); light words and a white mark on the dark looks, a blue mark with dark "Leur" and blue "Cast" on Daylight (`--brand-mark/--brand-leur/--brand-cast`). Installer icons (`build/icon.*`), favicons and the web manifest, the phone remote's home-screen icon and the OBS/phone favicon (`BRAND_ICON_SVG`) come from the kit. The splash screen is the kit's animation (same length, so the splash timing is unchanged), with a strict content policy.
- **Every name people see says LeurCast**: window and page titles, messages, Help, recordings, backups, the installer `productName` (so the program is `LeurCast.exe` and the installer `LeurCast Setup ….exe`), the Companion module's manufacturer and product, vMix/OBS defaults. "Cue Blue" is now "Cast Blue".
- **Kept on purpose, so nothing breaks**: `appId` (LeurCast installs over CueDeck and auto-updates reach it), the data folder (`CueDeck` is now the first earlier folder looked for, so libraries are found), every saved id and file format id (`cuedeck-…`), `CUEDECK_*` variables, the licence format (licences carry no name), the update repository `ruelbadua/cuedeck-releases`, the licence-server and website addresses, the Companion module id `cuedeck-presenter`, saved vMix input and OBS source names. Control API: `X-LeurCast-Key`, and `X-CueDeck-Key` still works for buttons set up earlier. The firewall fix and the installer also remove the old `CueDeck (ping)` rule.
- Checked: TypeScript, unit tests (1535 passed, 3 skipped; the DMX, vMix and website-plan tests follow the new name), the build, the end-to-end UI tests (8/8, now waiting for "Welcome to LeurCast"); in the real app under Xvfb: the splash frames at 1, 2.4 and 3.4 s, the window title, the tour and the top bar on the dark look and on Daylight; the phone icon is byte-for-byte the kit's `apple-touch-icon.png`.
- Not tested: a Windows install over an existing CueDeck (install folder, Start menu, taskbar icon, the firewall prompt for `LeurCast.exe`), macOS, the Companion module in Companion, real phones.
- Limits: the round history above keeps the name CueDeck; the update repository and the domains keep "cuedeck" until they are moved, and moving them needs a release that points at the new place.

## Round 98: the stream stayed on a Canva design's first slide

- **Bug: the stream showed only the first slide of a 10-slide Canva design** while the audience screen moved on (user's seventh recording).
- **Cause.** Round 97 gave the stream a second copy of the page, which followed CueDeck's own controls only. Anything else that moved the design on the audience screen (a click or the keyboard on that screen, Canva's own arrows, a page that moves by itself) did not reach the copy, so it stayed on slide 1. Round 97's fix was incomplete.
- **Fix:**
  - The stream now shows a live picture of the page on the audience screen itself, so whatever moves it there, by any means, is what the viewers see. CueDeck watches the audience window's own pictures (only when it repaints, at most 12 a second), cuts out the page's box and sends it as a moving JPEG at a new key-protected address of the output page (`/api/output/webmirror`). This costs nothing while the page is still, and runs only while something watches it.
  - OBS and vMix browser sources now get the same live picture instead of the card.
  - If no audience screen shows the page (it is closed, or the page is not on it yet), CueDeck's stream falls back to its own copy (Round 97), and OBS/vMix to the card. A small "ended" picture tells the stream page when the audience page goes, and the picture is tried again every few seconds.
  - Chromium shows a part of a moving JPEG only once the next part's headers arrive. Each picture is therefore followed at once by the next part's boundary and headers. Without this the stream stayed one picture behind; found and fixed during this round's check.
- **Checked:**
  - **Real app**, both drawing paths (separate drawing process, and drawn inside CueDeck). A local https page that forbids framing went live on a web slide. It was moved twice by key presses sent to the page inside the audience window itself, not through CueDeck's controls (as a mouse on that screen or Canva's own arrows would). The recording from a local RTMP server showed slide 1 → 2 → 3 in step. After the audience window was closed, it showed the stream's own copy.
  - A plain browser loading the output page (as OBS does) showed the live picture and followed the page from slide 1 to 2. After the audience window was closed it showed the card.
  - **Automated checks:** tsc; vitest (1535); build; e2e 8/0.
- **Not tested:**
  - Canva itself: it is not reachable from here, so a local test page stood in for it.
  - Windows, the user's PC, a real projector on a second display, YouTube, OBS/vMix themselves.
  - CPU cost on Windows. Round 85 found that grabbing the audience window during a video made the video stutter; this uses a different, lighter route (the window's own paint stream, not a screenshot), but a page that plays a video will send up to 12 pictures a second.
- **Limits:**
  - The audience screen must be open and show the page; otherwise the stream shows its own copy (which may be on another slide) or the card.
  - The picture is the page as the audience screen shows it, at most 1280 pixels wide and 12 pictures a second. Smooth motion inside a page (a video) is less smooth in the stream than on the screen.
  - Only the first web page on a slide is pictured; a second one on the same slide uses the copy or the card.
  - Anything drawn over the page on the audience screen inside its box (none in CueDeck today) would show too.
  - The page's own sound is still not in the stream.

## Round 97: web pages on a slide were missing from the stream

- **Bug: a live Canva slide showed in the stream as a dark card** with a globe and "canva.com" (user's sixth recording; the audience screen showed the design).
- **Cause.** The stream is drawn from the same page OBS and vMix use as a browser source. That page deliberately shows a card for a web page. Canva, Google Slides and YouTube watch pages forbid being shown inside another page, so a browser source would only show a blank white box. The audience screen can show them because CueDeck removes that rule for its own frames. The stream's drawing process (a separate process since Round 90) did not, and its page never tried.
- **Fix:**
  - In CueDeck's own stream window only (it has CueDeck's bridge), the page shows the web page for real, in a sandboxed frame, with the same link rules as the audience screen (a Canva link opens its viewer). OBS and vMix browser sources keep the card.
  - The drawing process removes the "do not frame" rule for https frames, as CueDeck does for the audience screen.
  - The frames sit in their own layer and are kept between redraws, so the page does not load again when the slide is drawn again (fonts arriving, a new size).
  - The stream's copy follows the same controls as the audience screen: next and previous slide, keys, scrolling, clicks, reload, back and forward, from the operator window and the phone. A sound-on control is not copied, so the hidden window never plays sound through the speakers.
  - The page's own sound is kept off in the stream window, and no mouse pointer is drawn over it.
- **Checked:**
  - **Real app**, both drawing paths (the separate drawing process, and drawn inside CueDeck): a local https page that forbids framing (`X-Frame-Options: DENY` and `frame-ancestors 'none'`) went live on a web slide, and the stream was recorded from a local RTMP server. The recording showed the page itself. Two "next" controls changed it from slide 1 to 2 to 3 in the stream, about a second after each.
  - A plain browser (as OBS loads the page) still gets the card with the site's name and no frame.
  - **Automated checks:** tsc; vitest (1528); build; e2e 8/0.
- **Not tested:**
  - Canva itself: its site is not reachable from here, so a local test page stood in for it.
  - Windows, the user's PC, YouTube.
- **Limits:**
  - The stream's copy is a second copy of the page. It follows CueDeck's controls, but a click or scroll made directly on the audience screen with the mouse is not copied, and a page that runs on its own clock (a video, an auto-advancing deck) may be a little apart.
  - The page's own sound (a video inside the page) is not in the stream.
  - A design that needs a sign-in shows the sign-in in the stream, because the drawing process does not share the audience screen's sign-in. Use a "view only" share link.
  - When the drawing process restarts, the page loads again at its first slide.

## Round 96: the stream's sound played ahead of its picture

- **Bug: in the stream, the sound came before the picture** (user's fifth recording, a film trailer: the video itself was smooth).
- **Cause.** The encoder gives frame n the time n / fps and lines it up with the sound at that time. So frame n has to show the picture from the moment the sound timeline began plus n / fps. The video clock started its count from its own start instead:
  - **ffmpeg 7+:** Round 95 let 0.8 s of frames wait in the connection for the sound. The clock's start-up rule then kept its count about 0.8 s behind the encoder, while the sound arrived only about 0.3 s late. Each picture was about half a second older than the sound with it. Round 95's "no extra delay" was wrong for the sound: the picture did get later.
  - **ffmpeg 6.1 (here):** the picture timeline began when the drawing process connected, and the sound timeline began about 80 ms later, when ffmpeg connected to the sound port. The page also hands its sound over about 85 ms late: its sound processor works in 2048-sample blocks and Chromium hands each block over one block late. Here the two errors happened to cancel out.
- **Fix:**
  - CueDeck tells the drawing process when the stream's sound timeline began: the first sound sent, minus the sound still waiting in CueDeck (40–60 ms measured) and the page's 85 ms.
  - The drawing process's video clock counts from that moment. Frame n gets the picture from then plus n / fps, however long frames wait for the encoder.
  - The start-up and "stuck backlog" adjustments of Round 94 no longer move the clock once it is lined up.
  - The same applies when CueDeck draws the stream itself (the fallback). New log line: "Stream picture lined up with its sound".
- **Checked:**
  - **Model of ffmpeg 7+** (tests/round96.test.ts): sound starting 0.5 s after the picture and arriving 0.3 s late, with a 24-frame connection. The picture was **505 ms** older than its sound before and **5 ms** after. It stays within one frame with the sound 0.6 s late or starting 1.5 s later.
  - **Real app**, ffmpeg 6.1: a test video with a white flash and a beep at the same moment every second, played on the audience screen and streamed 720p30 to a local RTMP server. The recording was measured as flash time minus beep time (median of about 28):
    - Round 95: −19 ms.
    - This round before the 85 ms allowance: −72 to −107 ms.
    - Final: **+4 and +26 ms** in two runs; ±25 ms within a run.
  - Smoothness unchanged: 29.1 new pictures a second (Round 95 on the same run: 22.2; this measure varies between runs); log `repeats 0–3, waits 0, resynced 0`.
  - **Automated checks:** tsc; vitest (1524); build; e2e 8/0.
- **Not tested:**
  - ffmpeg 7 or 8 itself (only modelled), Windows, the user's PC, YouTube.
  - The 85 ms is Chromium's behaviour as measured here; the Windows audio stack is not involved, but it was not measured on Windows.
  - Microphone and camera sound against the picture: their delay is the device's own, and this round does not change it.
  - With CueDeck's own sound turned off, nothing marks the sound's start, and the clock works as before.

## Round 95: about 8 new pictures a second remained

- **Bug: the stream showed about 7–8 new pictures a second during a video** (counted in the user's fourth recording, 44 s: 323 picture changes, 6–10 each second). Round 94 had removed the 2 s start-up debt: the log showed `resynced 20` once and `maxLateMs` 333 instead of 2200. But every 5 s it still showed `painted 150, sent 150, repeats ~110, waits ~318, converted ~40`. The pictures reached the encoder in about 8 batches a second, and each batch was filled with copies of one picture.
- **Cause.** Two things together:
  - **The sound was grouped into 100 ms pieces.** The level meter needed that (`asetnsamples=n=4800`), but it sat on the stream's own sound path. ffmpeg 7+ lets the picture run at most 100 ms ahead of the sound (Round 94), so it took pictures 3–4 at a time, about 8–10 times a second.
  - **The connection to the encoder held only 6 frames (0.2 s).** The sound reaches ffmpeg a few hundred ms after it was heard (the log: the clock 333 ms ahead of the encoder). So the clock was held up for most of each batch, then filled the next batch with copies.
- **Fix:**
  - The meter groups the sound into 1024-sample pieces (21 ms, one AAC frame). Putting the meter on a side branch instead (`asplit` … `anullsink`) kept ffmpeg 6.1 running after its output ended, so it was not used. The level on screen still updates 4 times a second.
  - The connection holds 0.8 s of frames (24 at 30 fps, about 90 MB at 720p). Each frame is written on time with its own picture and waits there until ffmpeg wants it. That costs no extra delay to the viewer, because ffmpeg is waiting for the sound anyway.
- **Checked:**
  - **Model of ffmpeg 7+** (tests/round95.test.ts): sound reaching ffmpeg 300 ms late; the picture at most 100 ms ahead of it. Share of frames that show a new picture:
    - Round 94 (100 ms pieces, 6 frames): **33%**. The user's recording had about 27%.
    - 21 ms pieces alone: 85%. 0.8 s connection alone: 100%. Both: **100%**, also with the sound 600 ms late.
  - **Real app**, 1080p video on the audience screen, streaming 720p30 to a local RTMP server: 29.6 new pictures a second; log `sent 150, repeats 0–2, waits 0`.
  - **Automated checks:** tsc; vitest (1517); build; e2e 8/0.
- **Not tested:** ffmpeg 7 or 8 itself (only modelled), Windows, a dshow microphone, Intel QSV, the user's PC, YouTube.
  - The next log should show `repeats` near 0, `converted` near `sent`, and `waits` near 0.

## Round 94: the stream's video was still not smooth with a microphone and ffmpeg 7+

- **Bug: about 6 new pictures a second in the stream during a video**, although Intel's graphics-card encoder worked. The user's log showed it: every 5 s `painted 150, sent 149, repeats 121, waits 321, maxLateMs 2200`, and the encoder at `speed 0.996x` with nothing dropped. The page drew 30 pictures a second and the encoder kept up, but 121 of every 150 frames sent were copies, and the video clock stayed 2.2 s behind.
- **Cause.** I found it, and a separate streaming-programmer review confirmed it by reading ffmpeg 7.1's `fftools/ffmpeg_sched.c` and modelling it:
  - **ffmpeg 7 and later read an input only while it is not ahead of the others.** A stream 100 ms ahead is paused. With a microphone, the picture is read exactly as fast as the live sound arrives, and a Windows microphone usually delivers it in 500 ms pieces.
  - The encoder connects to the picture first, then spends about 2 s opening the microphone and the graphics-card encoder. The video clock had already started, so it owed about 66 frames that the encoder would never ask for. Every batch the encoder took was filled with copies of the newest picture.
  - The review's model of that rule gave 4 new pictures a second with the old clock and 30 with the fix.
  - ffmpeg 6.1 (the one here) reads the picture ahead of the sound, so no test here showed the problem. The user's ffmpeg is 7 or later (Round 91).
- **Fix:**
  - The clock's timeline starts when the encoder really reads past the frames waiting in the connection.
  - A backlog that does not clear for 3 s, while the encoder takes frames at the normal rate, is dropped instead of repaid.
  - An encoder that was frozen takes fewer frames meanwhile, so it still gets its backlog (Round 92).
  - The log counts the dropped frames as "resynced".
  - Windows microphone sound comes in 50 ms pieces (`-audio_buffer_size 50`). A driver that refuses keeps its own size; ffmpeg says so and goes on (dshow.c, per the review).
  - The connection to the encoder holds 6 frames (200 ms) instead of 3.
  - A picture is converted to bytes only when the connection has room. A first version converted one on every attempt (191 conversions for 30 frames) and slowed the encoder.
  - **"Encoding overloaded"** (Round 93) is now judged from the frames encoded in the last 5 s, twice in a row. Before, it used ffmpeg's `speed`, which (from memory of ffmpeg's code) is an average since the encoder started. A microphone that took 2 s to open kept it under 0.9 and could step the software encoder down for nothing.
- **Tried and dropped:** keeping the last 0.4 s of paints, so frames sent late could show the picture of their own moment. With it the real app sent 21–22 new pictures a second instead of 28–29: each paint holds a 3.7 MB image. The review advised against it too.
- **Checked:**
  - **Model of ffmpeg 7+** (tests/round94.test.ts): an encoder that reads nothing for 2.2 s and then reads in step with sound in 0.5 s pieces.
    - Round 93 clock: under 30% of frames are new pictures.
    - This clock: over 90% are new; about 60 frames resynced; less than 0.3 s late.
    - A backlog that never clears is dropped. An encoder frozen 2.5 s at a time keeps its backlog (0 resynced, 0 lost).
  - **Real ffmpeg 6.1:** sound that starts 2 s late, arriving live in 0.5 s pieces; over 25 new pictures a second.
  - **Real app**, 1080p video on the audience screen, streaming 720p30 x264 to a local RTMP server:
    - this build: 28.9 new pictures a second; log `sent 150, repeats 0–3, waits 0`;
    - Round 93 build, measured the same afternoon: 29.1 and 27.8.
  - **The same with the encoder frozen 2.5 s / running 0.4 s:** this build 6.9 new pictures a second, Round 93 build 8.8, both with one gap of about 6 s.
    - This machine's x264 encoded only 52% of real time while frozen like that, so both stepped down to "superfast" and restarted the encoder.
    - The clock's new rules did not act in these runs ("resynced 0"), so I count the difference as noise.
    - Round 92 measured 13 a second in this test on a less busy run.
  - **Automated checks:** tsc; vitest (1512); build; e2e 8/0.
- **Not tested:** ffmpeg 7 or 8 itself (only modelled; the downloaded 9.0 build may not be run here), Windows, a microphone through dshow, Intel QSV, the user's PC, YouTube.
  - After this update the log should show `repeats` near 0 and `maxLateMs` well under 1000. A large `resynced` once at the start is expected.

## Round 93: the stream showed too few new pictures a second

- **Bug: no more long freezes after Round 92, but during a video the stream showed only about 6–8 new pictures a second** (measured on the user's third recording: the picture changed every 3–5 frames; the countdown ticked every second). A video engineer, a streaming engineer and a programmer looked at it separately; a simulation of the encoder showed the pattern matches pictures *arriving* about 7 times a second, not a slow encoder.
- **Cause 1, display scaling.** Electron's hidden (offscreen) windows draw at scale 1 unless told otherwise, but the stream window was made `1280 / scale` wide. At Windows display scaling of 125% or 150% the page was laid out at 1024 × 576 or 854 × 480 and **every picture was enlarged** to 1280 × 720 (`image.resize`): about 9 ms instead of 2.6 ms a picture, a blurry stream, and roughly double the processor time for drawing. The window is now the stream's own size with `offscreen.deviceScaleFactor: 1`.
- **Cause 2, work for pictures nobody sends.** The page paints about 44–60 times a second but the stream sends 30. Each paint was converted to bytes (`toBitmap`, 3.7 MB at 720p). Now a paint only keeps a reference and the video clock converts the newest one when it sends a frame.
- **Cause 3, software encoding on a busy computer.** New streams default to **“Automatic”**: when the stream starts CueDeck runs a 0.3 s test encode with each graphics-card encoder this computer's ffmpeg has (NVIDIA NVENC, Intel Quick Sync, AMD AMF on Windows) and uses the first that works, otherwise x264. A graphics-card encoder that fails once the stream runs is replaced by x264 instead of stopping. Saved settings keep their chosen encoder.
- **“Encoding overloaded”, as OBS calls it.** With x264, five progress reports in a row slower than 0.9× real time restart the encoder one speed step faster (veryfast → superfast → ultrafast, at most every 15 s) on the same timeline, and the operator is told to choose Automatic or the graphics card.
- **Diagnostics:** "Stream health" now names the encoder and setting, and the drawing process reports how many pictures it converted. A new help topic, "Stream picture not smooth".
- **Checked:**
  - **Real app at 150% display scaling** (`--force-device-scale-factor=1.5`, passed to the drawing process for this test only), 1080p30 video on the audience screen, streaming 720p30 x264 to a local RTMP server, new pictures a second in the recording (8–26 s):
    - Round 92 build: **20.4**;
    - this build: **28.1** (the video has 30); no gap over 0.1 s.
  - **Tests** (tests/round93.test.ts): Automatic tries NVIDIA, Intel, AMD in that order and remembers the answer; x264 when none works; a failing graphics-card encoder is replaced by x264; a chosen encoder is not tested; five slow reports step down to superfast with the warning and the same timeline; a computer that keeps up, or a graphics-card encoder, is never stepped down; three paints between two clock ticks make one conversion.
  - **Automated checks:** tsc; vitest (1504); build; e2e 8/0.
- **Not tested:** Windows itself and its display scaling, any graphics-card encoder (this machine has none: the test encodes were run only with fakes), the user's PC, YouTube. The slowness in the user's recording may have more causes on that PC; the "Stream drawing" and "Stream health" log lines will show them.

## Round 92: the stream's picture still froze every 3 seconds on YouTube

- **Bug: the stream's picture still moved only every 2.8–2.9 s (79 picture changes in 33.5 s of the user's second recording); the sound was continuous.** Two engineering reviews (video/audio, streaming) and a reproduction found the cause upstream of the internet. Round 90 ran the stream's drawing process, its graphics process and the video encoder **below normal priority**; on a busy Windows PC (a 1080p video on the audience screen) Windows then lets them run only in short bursts every few seconds. And the encoder stamped each picture with **the moment it read it** (`-use_wallclock_as_timestamps 1`): after every hold-up the queued pictures were read in one go, the gap was filled with copies of the last one, and viewers saw a frozen picture with a few frames moving every 3 seconds. The 2.9 s spacing did not match the 2 s keyframes, and the countdown jumped 3 seconds per burst: the stream's time ran normally, only the pictures were missing.
- **Fix, the way OBS does it:**
  - Every part of the stream runs at **normal priority** (OBS's default); being a separate process is what keeps the audience screens smooth.
  - A **video clock** (`FrameClock`) sends exactly 30 frames a second, each the newest picture; frame n has the time n / 30. A late tick sends the frames it owes at once, so the timeline has no holes, and an encoder that was held up just catches up. Owed frames are not piled up in memory: at most three wait in the connection. Beyond 5 s behind, the extra frames are given up and counted.
  - The drawing process also asks Chromium not to slow its timers or drawing down for a hidden window.
  - **A burst is not a slow connection.** An encoder that was held up hands over seconds of stream at once. The streaming review measured that the pipe backlog this leaves for an instant was taken for a slow connection, and 30–50% of the frames were skipped until the next keyframe, even on a fast network. A backlog now has to last 1 s (two progress reports for "lagging") before the picture is skipped.
  - **Diagnostics:**
    - every 30 s while live, a "Stream health" line in the log: pictures painted, sent, encoder speed, repeated and dropped frames, and frames skipped for the network;
    - every 5 s, the drawing process's figures: pictures painted, frames sent, repeats, waits, the longest gap between paints and how late the clock got.

  So the next report shows which stage held the stream up.
- **Checked:**
  - **Real ffmpeg, encoder reading its pictures in bursts every 2.9 s** (tests/round92.test.ts):
    - before: 177 frames out, of which 163 were copies (248 dropped);
    - now: all 261, no copies.
  - **Real app, 1080p video on the audience screen, streaming 720p30 to a local RTMP server; the encoder process frozen 2.5 s / running 0.4 s, six times (an imitation of Windows starving it):**
    - previous build: 31 picture changes in 18 s, freezes up to 5.8 s;
    - this build: 234 picture changes in 18 s, longest freeze 0.37 s.
  - **The same without freezing:** 27.9 picture changes a second from a 30 fps video, longest gap 0.07 s. Picture and sound end within 0.03 s of each other in every run, so the video clock does not drift from the sound.
  - **Burst test:** 3 s of stream handed over at once every 3 s skips no picture; a connection that stays behind is still held back.
  - **Automated checks:** tsc; vitest (1495); build; e2e 8/0.
- **Not tested:** Windows itself (its scheduler, the priority change in the packaged app), the user's PC, YouTube. If the drawing process itself is starved, the pictures it could not paint cannot be streamed; the log now says so ("maxPaintGapMs").

## Round 91: the stream's picture froze between keyframes with ffmpeg 7 and later

- **Bug: on YouTube the picture moved for a few frames every 2–3 seconds and stood still in between (the sound was fine).** Measured on the user's recording: 89 picture changes in 53 s, in bursts of 4–6 frames every 2.2–2.5 s. CueDeck skips video (not sound) for a connection that is behind, the way OBS does, and judged "behind" from the sender's `out_time`. ffmpeg 6 reports there the newest of picture and sound; **ffmpeg 7 and later report the one furthest behind** (`trailing_dts` in fftools/ffmpeg_sched.c, checked in the 8.0 source). While the picture is skipped its time stands still, so after any short slow moment the connection looked further and further behind and the picture was skipped for good, except a few frames after each keyframe. Now that measure is only taken while the connection gets the picture: a skip lasts until the next keyframe and the measuring starts afresh. A line that really is too slow is still held back by the backlog in the pipe to the sender (OBS's signal) and by the lower bitrate.
- **Checked** — new tests/round91.test.ts runs the real controller with a real encoded stream and a sender that reports progress the ffmpeg 7+ way and the ffmpeg 6 way, with a 1.5 s slow spell: before the fix (ffmpeg 7+ way) **0** pictures went out in the following 10 s; now all of them in both ways. Real app streaming to a local server: 631 picture changes in 23.7 s. tsc; vitest (1489); build; e2e 8/0. **Not tested:** ffmpeg 8 itself (a downloaded 9.0 build could not be run here), Windows, YouTube.

## Round 90: streaming no longer makes the audience screens stutter

- **Bug: once streaming started, videos on the audience screen dropped frames, stuttered or stopped.** The stream was drawn inside CueDeck's main process: every picture (about 110 MB a second at 720p30) was copied there and written to the encoder, by the same process that hands the audience and stage screens their video files. Now the stream is drawn by **its own process** (CueDeck started again with `--cuedeck-capture`, its own empty profile, no library): it hands each picture straight to the encoder over a local port (`-i tcp://127.0.0.1:…`, with `-nostdin`), and CueDeck's main process only gets the sound and a picture count. That process, its drawing and graphics processes, and the video encoder run **below normal priority**, so when the computer is short of power the stream skips a frame and the room keeps playing. The senders (which only pass data on) keep normal priority.
- **Safe fallback.** If the drawing process is not ready within 15 s, or ends while streaming, CueDeck draws the stream itself as before and restarts the encoder; the stream stays on air (tested by killing the process mid-stream). `CUEDECK_STREAM_IN_PROCESS=1` keeps the old way (for comparison and support). The backup recorder still draws in CueDeck.
- **Measured** (real app, a 1080p video playing on the audience screen, streaming 720p30 x264 to a local RTMP server; xvfb, no graphics card). Two cores: CueDeck main-process delay while streaming avg 2.4 → 0.7 ms, worst 28 → 7–12 ms; main-process CPU 11–14% → 3–5%; audience video 1–4 dropped frames per 5 s → 0. One core, steady state: dropped 7 → 2 over 15 s, main delay avg 2.8 → 0.8 ms, worst 41 → 18 ms. The received stream had the moving video and the sound.
- **Checked** — tsc; vitest (new tests/round90.test.ts: command line, message framing, encoder input, ready/timeout/crash fallback, stop); build; e2e. **Not tested:** Windows (process priority classes, the packaged .exe started a second time, graphics-card drawing), the user's PCs, YouTube.

## Round 89: streaming with ffmpeg 8 — “Option not found”

- **Bug: no stream started with any encoder — ffmpeg said “Error splitting the argument list: Option not found”.** ffmpeg 8 removed the `-vsync` option that CueDeck passed to the encoder. CueDeck now uses `-fps_mode cfr` (ffmpeg 5.1 and newer); with an ffmpeg older than 5.1 that refuses `-fps_mode` it starts the encoder again once with `-vsync`. Every other option CueDeck gives ffmpeg (encoder for all 4 encoders, with and without a sound device, and the RTMP/RTMPS/SRT senders) was checked against the current ffmpeg source: all still exist.
- **Checked** — tsc; vitest (new tests/round89.test.ts; round40 updated); the real-ffmpeg streaming tests (11, ffmpeg 6.1) pass; build; e2e. **Not tested:** ffmpeg 8 itself (no ffmpeg 8 binary could be downloaded here), Windows, YouTube.

## Round 88: streaming stuck on “Starting…”

- **Bug: Start streaming stayed on “Starting…” for ever, with no message.** When the encoder (ffmpeg) ended at start with an error CueDeck did not recognise, it was started again every second without end, and nothing on the screen said so. Now, after 3 failed starts that produced nothing, the stream stops with ffmpeg’s own last line and what to change (graphics-card encoder → Software (x264), or the audio device). And a start still not on air after 30 seconds says what it waits for: no picture, the encoder, or the service not accepting the connection (with ffmpeg’s line).
- **Checked** — tsc; vitest (new tests/round88.test.ts reproduces both cases with ffmpeg stand-ins); the real-ffmpeg streaming tests (11) pass; build. **Not tested:** the two Windows PCs and YouTube itself (not reachable from here).

## Round 87: why the new workstation cannot reach the phone — the connection check

- **What the ping test shows.** The development PC can ping the phones and the new workstation cannot. A ping *from* the PC to a phone is outgoing, and Windows Firewall lets outgoing pings and their answers through by default, so **CueDeck’s firewall rule cannot be the cause on that PC**: the traffic does not get between the workstation and the phones at all. CueDeck’s server was checked too: it listens on every adapter (`0.0.0.0`) and answers on its own network address. On a workstation the usual causes are, in order:
  - it is on another network than the phones (a cable into another network or VLAN, a guest Wi-Fi, a second router);
  - the Wi-Fi keeps devices apart (client/AP isolation, guest mode, “private Wi-Fi” on mesh systems), or the workstation uses another Wi-Fi name or band than the PC that works;
  - a VPN takes the traffic away (many block the local network unless “allow LAN access” is on);
  - a security program with its own firewall (Norton, McAfee, Bitdefender, ESET, Kaspersky…) treats the Wi-Fi as public;
  - an organisation policy ignores firewall rules added on the computer, or blocks outgoing traffic.
  None of these could be seen from here (no Windows workstation or phone in this environment), so CueDeck now finds out which one it is on the computer itself.
- **Remote › Check the connection** (`src/shared/netcheck.ts`, `src/main/netcheck.ts`, `ConnectionCheck.tsx`). Type the phone’s address (shown on the phone under Wi-Fi details) and CueDeck checks, worst first:
  - CueDeck’s server (listening on every adapter; answering on its own network address);
  - this computer’s addresses and subnets, and VPN adapters (by name and by Windows’ adapter description);
  - Windows Firewall **as it applies now** (`-PolicyStore ActiveStore`): organisation policy that ignores local rules (`AllowLocalFirewallRules`), “Block all incoming connections” (`AllowInboundRules`), outgoing traffic blocked by default, CueDeck’s own rules (Round 85/86), the network type, and other firewall programs (Windows Security Center);
  - the way to the phone: is it in one of this computer’s subnets; which adapter the computer would send it through (a VPN shows here); a real ping (the answer text, not the exit code, since Windows’ ping exits 0 on “Destination host unreachable”); and on Windows whether the phone answered the address lookup (ARP). No answer at all means the Wi-Fi keeps them apart or another part of the network; an ARP answer without a ping answer means something on this computer drops the traffic.
  - The fixes it can make from the PC have a button (Windows asks for an administrator’s permission): let phones through Windows Firewall, turn “Block all incoming connections” off again for the network in use (the firewall stays on), and mark the church’s own Wi-Fi private. Everything else gets a plain sentence that names what to change and where.
  - The bottom-corner card (Round 86) now runs the same check by itself every two minutes while the remote is on, so an organisation policy or “Block all incoming” is reported without anyone opening Remote.
- **Firewall rules, tighter and more useful.** The CueDeck rule (installer and in-app fix) now lets in only the local subnet and private address ranges, never the internet, with a plain rule as the fallback when Windows does not take the address list. A second rule, *CueDeck (ping)*, answers pings from the same subnet only, so a phone can test the way to this computer. The uninstaller removes both when it can. Rules stay after restarting CueDeck or Windows; the firewall is never turned off.
- Fixed: messages from the main process in the firewall card showed Electron’s “Error invoking remote method …” in front.
- **Checked** — tsc; vitest 159 files (1 Windows-only file skipped), 1473 tests passed, 3 skipped; e2e 8/8; the installer script compiled with makensis. Real `ping` here for an answering address, and Windows ping outputs (English, German, timeout, “Destination host unreachable”) for the rest, because this sandbox answers every ping. Production app, fresh profile: a wrong address is refused with a plain sentence; with an answering address the check shows the computer’s subnet, the server on every adapter, and the phone answering; CueDeck answered on its own network address; no corner card on Linux; the phone page opened from outside the app (200); a Windows report built by the real diagnosis code (phone not answering, “Block all incoming” on, Norton) shows worst first with the two fix buttons. Same check under `npm run dev`. The Windows CI run will execute the real PowerShell part. **Not tested:** the new workstation, Windows, a phone, the fix buttons on Windows, a third-party firewall, a VPN.

## Round 86: phone remote reachable on other PCs (root cause), and Control the audience screen from the phone

- **Bug: phone remote “cannot be reached” on another PC, works on the development PC.** The phone’s message means the connection itself was refused, before CueDeck answered, so the address and the server were not the problem (the server listens on every adapter, `0.0.0.0`, and Round 85 already ranks the address). The cause is Windows Firewall, and why it differs between the two PCs:
  - The installer is per-user (`electron-builder.yml`: `nsis.perMachine: false`), so it runs **without administrator rights**. The Round 85 `netsh … add rule` in `build/cuedeck-installer.nsh` therefore failed silently on every install: no rule was ever added.
  - Without a rule, Windows asks the first time CueDeck listens. That prompt ticks only *Private networks*; most Wi-Fi joins as *Public*, and pressing Cancel leaves a **Block** rule for CueDeck. Either way, phones are refused.
  - The development PC runs `electron.exe` (npm run dev), which was allowed long ago, so it never showed the problem.
  - **Fix in the installer:** it removes old rules for CueDeck.exe (including a Block rule left by Cancel) and adds an allow rule for every network type. When that fails because the installer is not elevated, it asks once *Let phones and tablets on this network use the CueDeck phone remote?* and runs `netsh` with Windows’ administrator prompt (`ExecShellWait runas`). A silent install skips the question. The uninstaller still removes the rule.
  - **Fix in the app:** while the phone remote or stage outputs are on, CueDeck checks the firewall by itself (3 seconds after start, then every 2 minutes). If a rule blocks CueDeck or there is no allow rule, a card *Phones cannot reach CueDeck yet* appears in the bottom corner with **Let phones through Windows Firewall** (one administrator prompt) and closes itself once it worked. Before, this check was only inside Remote, so nobody saw it.
  - `tests/firewall.windows.test.ts` runs the real PowerShell check on the Windows CI runner (and, when the runner is an administrator, adds a Block rule, expects *blocked*, runs the fix and expects *ok*). It is skipped on Linux.
- **Control the audience screen from the phone.** While a web page (Canva, Google Slides, Figma, any site) is live, the phone’s Actions tab shows *Web page on the screen* with Back/Next (arrow keys on the page = previous/next slide), mute/unmute, reload, scroll, play/pause, and **Control the audience screen**: the page as the audience sees it (a picture refreshed twice a second); tap = click there, swipe up/down = scroll, swipe left/right = previous/next slide, plus Space, Enter, Page up/down, Start, End, Esc and Page back.
  - Everything goes through the same trusted input the operator’s web controls use (`main/webControl.ts`, CDP on the audience window), so it acts on the audience display, never on the phone; the phone never loads the page.
  - New `POST /api/web` and `GET /api/web.jpg` (token, *Move through the slides* permission; Band and other roles without it get 403). The state sent to phones carries `web: { label, muted }`, so the card appears and disappears with the live page.
  - Sync: mute from the phone shows on the operator’s controls and the other way round (`webMute` in the main process, `web:mutedChanged`).
  - Fix found while testing: the first key sent to a page was lost (also from the operator) because the page did not have focus. The page’s frame is focused before keys are sent.
- **Checked** — tsc; vitest 158 files (1 Windows-only file skipped), 1464 tests passed, 2 skipped; e2e 8/8; the new installer script compiled with makensis. Production app, fresh profile, a local HTTPS test deck live: the phone card shows the page; Next, Next, Back reached the page as trusted ArrowRight, ArrowRight, ArrowLeft; the picture is 960 × 540; a tap at 25 %/75 % clicked there; a swipe up scrolled; mute on the phone showed on the operator and unmute on the operator showed on the phone; Black hid the card and it came back; a Band phone got 403; no firewall card on Linux. Same checks under `npm run dev`. **Not tested:** Windows, the installer’s administrator prompt, the firewall card on Windows, a real phone on Wi-Fi, the church PC or another workstation.

## Round 85: phone remote — smooth video, and reachable on other computers

- **Bug: videos freeze and drop frames when they are played from the phone remote.** Measured on the audience screen itself (`getVideoPlaybackQuality`). The cause that reproduced here: a dialog left open on the operator window. Dialogs drew their dark backdrop with `backdrop-blur`, over the whole window. While a video is live, the LIVE and playback dots pulse under it, so the blur of the whole window was redrawn on every frame, and the audience screen lost most of its frames. At the operator, people close dialogs as they work; when the show runs from the phone, a dialog can stay open for the whole service. On a newly installed computer the *Before your first service* checklist opens by itself, which fits *on another PC*.
  - `Panels.tsx` (every `Modal`), `confirm.tsx` and `EditorShell.tsx`: the backdrop dims (`bg-black/55`, `/65`) without blurring. Small blurred pieces (toasts, menus, monitor buttons) stay; they did not cost frames.
  - Production build, 1080p H.264 clip started with the phone’s `/api/quick`, checklist open: old build (faae54c) 82–91 of every 150 frames dropped (about 57%), every 5 seconds for 20 seconds; this build 1 of 600. Closing the dialog brought the old build to 0, which confirms the cause. Blur removed by hand in the old page: 1 dropped; animations paused but blur kept: 22 dropped.
- **The phone no longer pulls the video.** The phone’s pinned screen (`/output?t=…`) played the live video itself, so the computer sent the whole file to the phone over Wi-Fi while playing it (the old build: 45 MB for a 45-second clip; in an earlier run three range requests, 88 MB). Now a phone sign-in gets the video’s poster from `/media/<id>` (`webServer.ts`), and the output page shows the poster for a phone (`pages.ts`). The Control API key (`?key=`, OBS browser sources) still gets the video. The phone controls (play, pause, position, sound) are unchanged.
  - No screen pictures while a video covers the screen: `needsSnapshot` is false when a video is live, and `snapshot()` returns nothing then (`network.ts`, `index.ts`). Before, the phone’s snapshot mode photographed the audience window twice a second during the video (40 captures in 20 seconds with a web page under the video).
  - The slide under a full-screen video is hidden (`OutputView` `covered`, set by `Audience.tsx` while a video plays), so a live web page or motion loop under it is no longer drawn.
- **Bug: phone remote unreachable on another computer.** Three causes found in the code, none of them visible here:
  - **The wrong address first.** Remote listed the computer’s addresses in the order Windows gives them, so a Hyper-V, WSL, VirtualBox or VPN adapter could come first and go into the QR code. New `src/shared/lanRank.ts` ranks them: real adapters before virtual/VPN ones (by name, and the 100.64/10, 25.x, 26.x ranges), then the address that the route to the network uses (`src/main/lanRoute.ts`: a UDP socket “connected” to 192.0.2.1, nothing is sent), then private ranges, then Wi-Fi/Ethernet names. Remote shows the adapter name next to each address, and *virtual or VPN, phones usually cannot use it* for those.
  - **Windows Firewall.** The installer had no rule, so the first-run Windows prompt decided; on a network Windows calls Public, or when the prompt was dismissed, phones were blocked. New `build/cuedeck-installer.nsh` (included by `electron-builder.yml`): the installer adds an inbound TCP rule for CueDeck.exe on every profile and removes it on uninstall. New `src/main/firewall.ts` + `src/shared/firewall.ts`: Remote asks Windows (PowerShell `Get-NetFirewall*`) whether a rule blocks CueDeck on the current network and offers *Let phones through Windows Firewall* (one Windows permission prompt). Off Windows the card is not shown.
  - **A taken port.** When the port was in use (or reserved by Windows), the remote stayed off. Now CueDeck tries the next 10 ports and Remote says which one it uses and why. A phone on the new address asks for the PIN once.
  - Remote’s help text now names Wi-Fi, mobile data and guest-network isolation instead of *choose private networks*.
- **Checked**:
  - `tsc` clean; 157 test files, 1454 tests (22 new in `tests/round85.test.ts`: address ranking and route, firewall verdict and scripts, phone poster vs key video, no snapshot under a video, port fallback and reconnect, no blur on dialog backdrops). Three older tests changed with the intended behaviour (a busy port now moves on; a phone gets the poster; a source-string match). `electron-vite build`.
  - e2e: 8/8, alone, first run.
  - Production build, fresh profile: baseline 600 frames / 0 dropped; video started from the phone 600 / 1; the phone’s page has no video and shows the poster (5 KB pulled); a web page under the video is hidden and no screen pictures are taken; after a port change the new address works and asks for the PIN once (new address); Remote shows the address with *eth0*; the firewall card is hidden on Linux.
  - Production old build vs this build with the checklist open: see above (about 57% dropped → 1 of 600).
  - **`npm run dev`**, fresh profile: the same phone run with the checklist open, before the fix 233 of 374 frames dropped, after it 1 of 600; operator-only playback 0 dropped; `/media` gives the phone `image/jpeg`; `network.info()` lists the adapter.
  - The Windows Firewall check, the button and the installer rule were not run on Windows (no Windows here). The `.nsh` compiles with makensis.
  - Not tested: the church PC, the other PC, Windows, PowerPoint, a real graphics card, or a real phone on real Wi-Fi.

## Round 84: heavy videos get a smooth 1080p H.264 copy; one LIVE item while a video plays

- **Bug: the video drops frames (the speed check said 78.6% skipped).** The check plays the library's largest video in the operator window. A file bigger than 1920 × 1080, or not H.264 (AV1, VP9, HEVC, as most trailer downloads are), or 10-bit, or above 60 frames a second, is often decoded by the processor instead of the graphics card, and most of its frames are dropped. Round 83 then made the Live monitor play a second copy of it.
  - New `src/shared/smoothVideo.ts`: reads ffmpeg's description of the video (`parseVideoInfo`: codec, size, frame rate, 10-bit). `smoothReasons` says in words why it is heavy. `smoothArgs` makes the copy: at most 1920 × 1080 keeping its shape, H.264 8-bit (`yuv420p`), at most 60 frames a second, AAC sound, `+faststart`.
  - `src/main/mediaConvert.ts`: `probeVideo` (ffmpeg `-i`, read from its messages) and `smoothCopy` (null when the video already plays easily).
  - **On import**: a heavy video goes into the library as its 1080p H.264 copy (`importFiles` gets a `Smoother`). New setting *Settings › Performance › Make heavy videos play smoothly when importing* (`smoothVideos`, on by default, needs ffmpeg). The file on the computer is not changed, and if the copy cannot be made the original goes in as before.
  - **Already in the library**: the Media library details show what the video is (for example *VP9 · 3840 × 2160 · 30 frames a second*). For a heavy one there is a note and the button *Make it play smoothly (1080p H.264)* (IPC `media:videoInfo`, `media:smooth`). The copy replaces the file under the same id, so every slide and service keeps working.
  - **Speed check**: the video result remembers which video it played. *Videos drop frames* now has the button *Make this video play smoothly*.
  - **Live monitor and stage display**: in *Automatic*, a video bigger than 1920 × 1080 now shows a still picture with the time left from the start. Before, it played until the audience screen had already dropped frames.
  - **Development version**: under `npm run dev` the speed check's first piece of advice says it runs slower than the installed app (`Hardware.devMode`).
- **Bug: two LIVE items while a video plays** (the screenshot: the video item and the Canva item both LIVE). The Canva slide went live first, then the video was started from its item. The video covers the whole screen, but the slide underneath stayed *on air*, so its item kept its LIVE mark and the bottom line said *On air: slide 5 of 6*. Now, while a video plays, only the video's item is LIVE, in the service order (`itemLive` in `mediaReducer.ts`) and in Up next. The bottom line names the video. When the video is removed, the slide underneath is LIVE again.
- **CI fix (GitHub Actions on Windows failed `tests/round59.test.ts`)**: *Start stream* in OBS could report the stream as still off. When the status was asked for while another read of OBS was already in progress (the timer, or an OBS event), the answer came from that older read, taken before the action. On the slower Windows runner this happened often enough to fail the test. Now such a request waits for a fresh read that starts after it (`ObsLink.poll` in `src/main/obs.ts`), and a burst of requests still shares one extra read. New test: it fails on the old code and passes now; 12 runs in a row under full CPU load all passed.
- **Next candidates**: PowerPoint *italic* and *change font* emphasis are real lasting effects (from `style.fontStyle` and `style.fontFamily`, with the font's name read from the file), like underline. Before, a font change became a pulse.
- **Checked**:
  - `tsc` clean; 156 test files, 1431 tests (10 new in `tests/round84.test.ts`, including a real ffmpeg probe and a smooth copy of a 2560 × 1440 VP9 clip; one Round 81 test now expects the font change to be read); `electron-vite build`.
  - e2e: 8/8, alone, first run.
  - Production build, fresh profile, with 4K VP9 test clips made with ffmpeg:
    - import with the setting on: the library copy is H.264 1920 × 1080, 30 frames a second, 8-bit (about 4 s for 8 seconds of 4K);
    - with the setting off: kept as VP9 3840 × 2160, and the details panel showed the note and the button;
    - speed check: 59.6% dropped on the 4K VP9. *Make this video play smoothly* made it H.264 1920 × 1080. Run again: 54.3% dropped. This container has no graphics card and draws the whole window at about 20 frames a second, so the check stays slow here. The before-and-after that matters has to be measured on the church computer;
    - one LIVE item: a Welcome slide live, then the video from its item. Only the video's row is LIVE in the service order and in Up next, and the bottom line reads *LIVE: heavy4k-b*.
  - **`npm run dev`**, fresh profile: `devMode` true; the 4K import became 1080p H.264; the audience screen played it with 0 of 166 frames dropped; Up next marked only the video live.
  - Not tested: the church PC, Windows, PowerPoint, and a real graphics card.

## Round 83: the real cause — videos under `npm run dev`; the Live monitor plays the video again

- **Bug: video still not playing (Rounds 79–82); previews not playing.** In the new screenshot the media bar shows *Play* (paused) and the audience window is black. Compared with Round 78, the last round where the video played (with stutter).
  - **Reproduced** by running the app the way the README says to start it, `npm run dev` (`electron-vite dev`), and driving it over the Chrome debugging port. The audience screen's `<video>` had **no `src` at all** (`readyState 0`, `networkState 0`). Every earlier check here used the production build (`electron-vite build`), where it played. That is why Rounds 80–82 passed here and failed on the church computer.
  - **Cause 1 (Round 79).** `Foreground` emptied the video in an effect clean-up (`el.pause(); el.removeAttribute('src'); el.load()`) to free its memory when it left the screen. `main.tsx` wraps the app in `<StrictMode>`, and in development React runs every effect as set-up → clean-up → set-up, as a check. The clean-up ran on the video still on screen and removed its file for good. The screen sat on *Loading* with a length of 0:00, until the Round 81 watchdog reported "could not open" and the button went back to *Play*. Now `releaseIfGone(el)` (`src/renderer/src/lib/mediaLifecycle.ts`) waits one tick and empties the video only if it has really left the page (`!el.isConnected`).
  - **Cause 2 (Round 80).** With the file back, the video loaded but stayed paused at 0:00. The audience screen's start-up effect also ran twice, so it said "ready" twice, and the second "ready" from the same page counts as a reload, which pauses the video. Now `audienceReadyOnce()` sends "ready" once per page load. A real reload (a new page) still sends it again, so a crash still resumes and Ctrl+R still pauses.
  - Round 82's new file reader is kept (it does no harm, and its error logging helps). Round 82 called the old reader the most likely cause; it was not.
- **Previews.** The Live monitor showed a still picture because the playing video needed *both* moving previews (which also animates every slide card) and the video-copy setting. It now follows only its own setting, *The playing video on the stage display and the Live monitor*. That setting's default is now *Play it; a still picture if the audience screen struggles*, and a one-time move (`migrated.r83VideoCopies`) turns *Still picture* into that. Choosing *Still picture* again afterwards is kept.
- **Checked**:
  - `tsc` clean; 155 test files, 1420 tests (4 new in `tests/round83.test.ts`; two Round 79 tests updated for the new default); `electron-vite build`.
  - e2e: 8/8, alone, first run.
  - **`npm run dev`** (development React, StrictMode), fresh profile, default settings, 60 MB 1080p video: the audience video played (1.7 s, 5.7 s, 17.7 s at 2, 6 and 18 s), and the operator's Live monitor played in step (18 s). Before the fix, the same run showed `src: null`; with only the first fix, it showed paused at 0:00.
  - Production build, fresh profile: the Round 81 checks (autoplay setting off, crash resume, Ctrl+R pause) and the Round 82 check (start, jump to 0:45, play to the end) all pass, and the Live monitor now has a playing video.
  - Not tested: the church PC, Windows, PowerPoint, and a real graphics card.

## Round 82: video files reach the screens through a sturdier reader; video errors in the log

- **Bug: video still not playing on the audience display; previews not playing** (the screenshot: the item shows LIVE, the media bar says *Loading…* with a length of 0:00, the audience window is black). Round 81 worked as far as it went: playback was asked for. But the screen never got the file's first bytes: with no length, the metadata never arrived. The poster showed, so the file and the database were fine. The difference is the way the video file is handed over.
  - `serveFile` (`media://` protocol) answered range requests with `Readable.toWeb(createReadStream(...))`. That is Node's bridge from its own streams to web streams, and the player cancels answers and asks for other parts all the time. A cancel that bridge mishandles can stall the answer for good. That matches *Loading* with no length. It played here (Linux), so this is the most likely cause, not a confirmed one.
  - Now `fileStream(path, start, end)` is a plain web `ReadableStream`. It opens the file on first read, reads 256 KB only when the player pulls, keeps at most 4 pieces ahead, and closes the file at once on cancel (on Windows, an open file stays locked). Files of 4 MB or less (pictures, fonts) are read whole.
  - **Tried and dropped:** answering each request with at most 4 MB (a shorter part than asked). The 60 MB test video stopped at 3.5 s with a decode error, right at the first 4 MB boundary: Chromium does not take a short answer through this protocol. The same file played with the old code, so the change, not the file, was at fault.
  - **Nothing hidden:** a file the protocol cannot serve is logged once per kind of failure (before, it became a silent 404). A video the audience screen reports as unplayable is logged with its title and reason (*Audience screen could not play "…"*). Both appear in Settings › Application › Logs.
- **Previews.** Since Round 79, previews show a still picture by default (`livePreviews: false`, to save processor and memory). That is why they did not move: it is a setting, not a fault. Help and *What’s new* now name the setting: Settings › Look › Layout › *Play videos and motion loops in previews*.
- **Checked**:
  - `tsc` clean; 154 test files, 1416 tests (3 new in `tests/round82.test.ts`). The new tests drive the real protocol handler with a 10 MB file: exact bytes for open, middle, suffix and no-range requests; a 416 past the end; a cancelled stream lets go of the file. `electron-vite build`.
  - e2e: 8/8, alone, first run.
  - In the real app on a fresh profile, with a 60 MB, 60 s 1080p H.264 file. Go Live: moving after 0.6–0.9 s; 5.1–5.3 s after 5 s; a jump to 0:45 then 47.8 s 3 s later; it stopped at 60 s. Passed three times. The Round 81 checks (autoplay setting off, a crash of the audience page, a plain reload) still pass.
  - Not tested: the church PC, Windows, PowerPoint, a real graphics card, and the user's own trailer file (its codec is unknown; an HEVC or AV1 file the PC cannot decode would now show an error in the media bar and the log).

## Round 81: Go Live on a video always plays it; LIVE on the video item; the screen keeps a video going; theme colours, arcs

- **Bug: video still blank, item shows “last”, not playing** (the screenshot: a black *Duplicate Monitors* audience window, the media bar on *Paused* with a Play button, the item marked *last*). The state said paused without an error, and only four things set that: a load with autoplay off, a reload of the audience page, a pause command, or an error/end. What was fixed for each:
  - **Autoplay off.** Go Live on a video item loaded it with `autoplay: settings.videoAutoplay`; with that setting off, the video sat paused on its first frame, which is black for most trailers. Go Live on a video item now always loads with `autoplay: true` (`store.ts`). The setting is renamed *Start a video or sound when I pick it in the Media library* and still applies there (`mediaStore.playAsset`). Checked in the real app with the setting off: the video played (4.5 s in after 5 s). It is the most likely cause on the church computer, but that is not confirmed.
  - **The audience page crashed.** CueDeck reloads a crashed audience page, and since Round 80 a reload of a known page pauses the video. `WindowManager.onAudienceCrash` now tells `MediaController.markCrash()` before the reload, and the next ready of that page resumes instead (`resumeAfterCrash`: keeps playing, seeks to the last reported position). Checked by crashing the audience renderer (`forcefullyCrashRenderer`) during playback: it carried on (4.7 s before, 11 s and then 14.1 s after). A reload nobody announced (Ctrl+R) still pauses. It now pauses where the video was: before, the reloaded page replayed an older jump (it paused at 4.7 s instead of 13.8 s; found in this check).
  - **A refused or lost play.** The main audience screen checks once a second. A video that should be playing but sits paused with frames ready for two checks is asked to play again, and a refusal is reported with its reason. A file still not opened after 15 s (`readyState` 0, no error) is reported as an error with what to do (convert to MP4). Events from a video element that has already left the screen (`currentTarget !== ref.current`) are ignored.
- **“last” instead of LIVE.** A video item never puts a slide on the screen, so its row showed *last*. `itemShowsVideo(item, playingVideoId)` gives the row the LIVE chip and the live tone while its video is on the audience screen. Checked: `1 clip LIVE` while it played, `1 clip last` after End Live.
- **Theme colours in colour emphasis** (Round 80 review). `parseTiming(root, tally, theme)` reads the `animClr` `to` colour with the deck’s theme and its lighter/darker changes (`colorOf`), so `schemeClr accent2` becomes the theme’s accent 2. Before, it was left as it was and counted as approximated.
- **Arcs in motion paths** (Round 80 review). `arcPoints` samples an elliptical arc by the SVG rules (radii, turn, large-arc and sweep flags; radii too small are scaled up). Arcs are no longer counted as approximated.
- **Remaining emphasis effects** (Round 80 review). A preset number not in the list is read from what it does (`emphasisFromBehaviour`): `animClr` or a colour attribute gives a colour change, `animRot` a spin, `animScale` a grow, `style.opacity` see-through, `style.fontWeight` bold flash, and `style.textDecorationUnderline` underline. A font change or a style change with no match still plays as a pulse and is counted.
- **Checked**:
  - `tsc` clean; 153 test files, 1413 tests (11 new in `tests/round81.test.ts`); `electron-vite build`.
  - e2e: 8/8, run alone twice (before and after the reload-position fix), no flakes.
  - In the real app on a fresh profile, with *Start a video or sound when I pick it in the Media library* off and the audience screen closed: Go Live on the first video item played it, and its row showed LIVE. A forced crash of the audience renderer resumed the video, and a plain reload paused it at its position. End Live set the row back to *last*.
  - Not tested: the church computer, Windows (with its duplicate-display mode), PowerPoint itself, and a real graphics card. The emphasis preset numbers and attribute names were written from memory of the file format.

## Round 80: the first video plays at once; a video counts as live; curved paths, more emphasis, an effects list in the editor

- **Bug: videos not going live, not playing at all.** Reproduced in the real app on a fresh profile with the audience screen closed: Go Live on a video item opened the audience screen and loaded the video, but left it **paused** at 0:00; only a second Go Live played. Round 78 did the same (checked against a build of `74f4924`), so this was older than Round 79. Cause: the new audience window calls `media:audienceReady`, and the main process treated every call as a *reload* (`pauseForReload`, so a crashed or reloaded screen never restarts a video by itself). `MediaController.onAudienceReady(pageId)` now pauses only when the same page was ready before (a real reload); a new window keeps playing what Go Live started.
- **A video on screen counts as live.** Before, the top bar said *Off air*, the button stayed *Go Live* and End Live never appeared while a video played, which looked like nothing had gone live. `videoOnAir(media)` (a video, not music) is now part of on-air in the top bar badge, the bottom bar (End Live and Show; the status line reads *Live: <video name>*), the Live monitor, the folded rail, the monitor dock, the Bible rail and End Live's question. End Live already stopped a video (`clearAll`).
- **Curved motion paths** (Round 79 review). `samplePath` reads PowerPoint's `animMotion path` (M, L, H, V, C, Q, Z, E, upper and lower case; an arc is drawn straight), samples it to 8 points evenly along its length, and stores them in `AnimFollow.path`. `timelineState` plays them with the new `el-path` keyframes (CSS variables `--p0x`…`--p8y`); the object stays at the end.
- **More emphasis** (Round 79 review): change fill/font/line colour, colour blend and grow with colour (`color`, to an exact `srgbClr`; a theme colour is counted as approximated and leaves it as it was), `darken`, `lighten`, `desaturate`, `complementary` (a CSS filter that stays, faded in with `el-tint`), `boldflash`, `underline` (stays) and `wave`. Text and shapes take the new colour; filters work on pictures too (exact-copy layers). The preset numbers were written from memory of the file format.
- **Effects list in the presentation editor** (Round 78 review): under Animation › *Then*, each later effect in words (`describeFollow`: "Spin 90°", "Motion path (curved), 40% right"), its click number, a remove button (`withoutFollow`) and *Remove all*. Choosing *None* for the first effect keeps the later ones.
- **Checked**:
  - `tsc` clean; 152 test files, 1402 tests (13 new in `tests/round80.test.ts`; one Round 78 test changed: a curved path is no longer counted as approximated); `electron-vite build`.
  - e2e: 8/8 on the first run, alone.
  - In the real app on a fresh profile: a service with two videos, audience screen closed. The first Go Live played (4.5 s in after 5 s), the bottom bar showed End Live and *LIVE: clip*; Show played the second video; End Live asked *Clear everything from the audience screen?* and removed the video. A text box with a curved path moved out to the right and back (positions every 0.4 s: x 210, 341, 422, 401, 252, 96), then turned yellow, darker (`brightness(0.55)`) and underlined on the next clicks. The editor listed its four later effects and removing *Darken* left three.
  - Not tested: the church computer, Windows, PowerPoint itself, and a real graphics card.

## Round 79: Speed check that always finishes; smooth video and motion loops on the screens; lower processor and memory use

- **Bug: Run the check (about 25 seconds) did nothing.** It worked here, so the likely causes on a slower computer were fixed: `measureFrames` (now in `shared/speedCheck.ts`) waited only on `requestAnimationFrame`, which never fires in a minimised or covered window or while the computer stalls, so test 1 could wait for ever; and every run shared one Stop flag. Now each test has a time guard (its length + 0.75 s), a test with fewer than 8 frames is marked *Not tested* with the reason, each run has its own Stop, and at the end a **Check finished: …** line appears and the results scroll into view (Stop says *Check stopped. Nothing was changed.*). The page says what the check is for.
- **Bug: videos and motion loops stuck on the audience and stage displays.** Measured with the whole app on one processor core and no graphics card (xvfb):
  - Every slide card animated its motion loop (`motion={livePreviews || active}` was true for all cards), and the Preview and Live monitors animated theirs even with live previews off. The operator window took 56% of the core, and the audience screen reached 8 frames a second. Now cards and monitors move only when you press Play on them.
  - An animated SVG in an `<img>` is redrawn in full every frame (42 ms per frame at 1920 × 1080). `SvgCanvasLoop` draws it onto a canvas at half size and 30 frames a second (a 1-pixel see-through copy of the picture stays on screen so the browser keeps animating it), and skips frames when the window is hidden. Imported SVG loops use it too.
  - The stage display always shows a still background (`SlideFrame stillBackdrop`).
- **Processor and memory.** New defaults: `livePreviews: false` and `videoCopies: 'still'` (the stage display and the Live monitor show the video's poster with the time left). Balanced no longer turns live previews on; only Best quality does. A one-time migration (`migrated.r79Lighter`) moves older installations over, except Best quality and *Always play it*. The audience screen keeps the playing media in its own small store (`useAudienceMedia`), so the 4-times-a-second clock no longer redraws the whole screen, and a video that stops frees its decoder at once (`pause`, remove `src`, `load`).
- **Measured** (one core, software drawing; *before* is Round 78):

  | | Before: audience fps | Before: CPU, memory | After: audience fps | After: CPU, memory |
  |---|---|---|---|---|
  | SVG moving background | 8 | 98%, 970 MB | 59–60 | 82–84%, 930 MB |
  | Layered moving background | 9 | 102% | 59 | 74–85% |
  | 1080p video | 0 dropped | 97%, 1,218 MB (stage 33%) | 0 dropped | 49–55%, 1,055 MB (stage 1%) |
  | After the video stops | – | – | 60 | 8%, 910 MB |

  On four cores, the 1080p video took 13% of one core and 1,092 MB, and dropped back to 0% and 928 MB when it stopped. About 860 MB is the base of Electron with three windows (main, graphics, network, sound and three pages of 115–180 MB each).
- **Plan for less memory** (next rounds): close the stage and second-screen windows when no display is connected for them; turn heavy motion loops into short videos once; limit each screen window's memory.
- **Checked**:
  - `tsc` clean; 151 test files, 1389 tests (6 new in `tests/round79.test.ts`; one Round 67 source check follows the renamed variable); `electron-vite build`.
  - e2e: 8/8 on the first run, alone.
  - In the real app on a fresh profile: Run the check showed the running panel, then *Check finished: some parts are slow on this computer, see the advice below.* and five results (slow here, as there is no graphics card); the defaults were `livePreviews false`, `videoCopies still`; a 1080p video played 271 frames in 9 s with none dropped; the moving SVG background was drawn on a canvas and moved on the audience screen, with no canvas on the stage display.
  - Not tested: the church computer, Windows, PowerPoint, and a real graphics card.

## Round 78: several PowerPoint effects per object (emphasis, motion paths, in then out); video posters right after import

- **Several effects on one object** (Round 77 review). Before, only an object's first entrance or exit was kept, and emphasis and motion paths were left out. Now:
  - `ElementAnimation.then` holds up to 12 more effects (`AnimFollow`: `enter`, `exit`, `emphasis` or `move`, each with its click step, delay and length; `dx`/`dy` in percent of the slide for a move, `scale`, `turn` in degrees, `opacity`). `isElementAnimation` checks them and `maxBuildStep` counts their clicks.
  - `shared/pptx.ts` reads emphasis (PowerPoint presets: 6 grow/shrink with its `by` amount, 8 spin with its angle, 9 transparency with its value, 26 pulse, 32 teeter, 27/35 flash; a grow that reverses by itself plays as a pulse; any other emphasis plays as a pulse and is counted as approximated) and motion paths (`animMotion path`: the object moves to the path's end; a curved path is counted as approximated). `combineEffects` turns one object's effects into its first entrance or exit plus the rest; an object with only emphasis or a path is shown from the start (`type: 'none'`).
  - Both import ways use it: *Editable* boxes (whole boxes and each paragraph) and the *exact copy* layers (`unitsOf` now groups every effect per unit, so an object that only spins or moves becomes a layer too, and one that comes in and goes out keeps both).
  - `timelineState` (in `shared/animation.ts`) works out, for the click the slide is on, whether the object is shown, which CSS animations play now, and where it stays: moves, growth, turns and see-through add up and stay, with the individual CSS `translate`, `scale` and `rotate` properties so they never fight the entrance animation. Pulse, teeter and flash play and leave nothing behind. New keyframes in `ANIMATION_KEYFRAMES_CSS` and the app stylesheet. The audience screen, stage and previews (`OutputView`) use it. The browser output page still has no click builds (unchanged).
  - Behaviour change: with animations off (for example a still preview), an object whose exit is on the current click is now hidden, not shown until the next click.
- **Video posters right after import** (Round 77 review): the stage still and the previews could be plain black for a video the operator window cannot read (HEVC, odd files), because its poster was only made when the phone asked for it (Round 71).
  - `postersAfterImport`: 4 s after an import (the operator window usually makes the poster by then), each new video still without one gets one from ffmpeg, one at a time.
  - `media://thumb/<id>` makes a missing or lost poster for a video on the spot (through the same `PosterMaker`, one at a time, not retried for 10 minutes after a failure).
  - `saveMeta` keeps a poster made earlier when the operator window sends its details without one (before, it wiped it).
  - With no poster at all (no ffmpeg), the still shows a dark backdrop instead of black.
- **Checked**:
  - `tsc` clean; 150 test files, 1383 tests (14 new in `tests/round78.test.ts`; three PowerPoint animation tests and one media test changed to the new behaviour, which keeps emphasis and keeps a poster); `electron-vite build`.
  - e2e: the first run had 6 timeouts, each with a dialog overlay over the window (as in Round 77's first run). Run again alone, it passed 8/8.
  - In the real app on a fresh profile, with LibreOffice: a deck made with python-pptx, with PowerPoint timing XML added, was imported as an exact copy in 2 s. In the deck, a star fades in, spins 90°, grows 150%, moves 40% to the right along a motion path and fades out; a box that is there from the start spins 360°. The import gave the star a fade with 4 follow-on effects and the box 1. On the audience screen, six presses of Next gave: shown; turned 90°; scale 1.5; moved (384 px of 960, so 40%); opacity 0; hidden; box turned 360°. The pictures matched.
  - An 8-second HEVC video had a poster within a few seconds of import. After its file was removed, the stage still showed a 320-pixel picture again, made on the spot.
  - Not tested: PowerPoint itself (Windows), real customer decks, and a real church computer.

## Round 77: video that keeps playing on every screen; PowerPoint click animations in an exact copy

- **Bug: video still hung, stopped or played like a slideshow** on the audience screen, the stage display and the previews (after Round 76). Found: besides the audience screen and the stage display, the operator window decoded up to three more full-size copies of the same file (the slide card, the service item page, and the Preview and Live monitors, each a `VideoPreview` that still jumped whenever it was 0.6 s off, the Round 40 rule Round 76 removed from the screens). With the audience and stage that was up to five decodes of one file. The media protocol and the main process were measured and are not the cause (main loop lag 0–8 ms). Changes:
  - Only the Live monitor may play a copy (`VideoPreview primary`), and it follows gently with `followStep` like the stage. Every other operator preview of the playing video is a `VideoStill`: its poster, ▶ name and *m:ss left*.
  - The audience screen measures its own dropped frames (`getVideoPlaybackQuality`, 1-second windows after a 3-second warm-up, again after a seek) and reports `dropRate`. Two reports in a row at 25% or more mark the video `heavy` until the next video (`applyReport`).
  - *Settings › Performance › The playing video on the stage display and the Live monitor* (`videoCopies`): *Play it; a still picture if the audience screen struggles* (default), *Always play it*, or *Still picture with the time left*. On the default, a heavy video turns the stage display and the Live monitor into stills, and a note tells the operator once.
  - Measured here with one processor core and a 4K 40 Mbit/s file: the audience showed about 17 of 33 frames a second with the stage playing; on the default the video was marked heavy after about 6 s, the stage went still, and the audience came back to about 26 of 31. A 1080p file on four cores never became heavy. A real church computer was not available.
- **PowerPoint click animations in an exact copy** (issue 2: "like running the PowerPoint presentation inside CueDeck"). Before, *Exact copy* gave one flat picture per slide (no builds), and *Editable* kept the builds but rebuilt the look. Now *Import… › Click animations › Build on Next, as in PowerPoint* (default, `builds`):
  - `shared/pptxLayers.ts` makes a *layer deck* from the file. Each slide gets a still page, without the objects that animate (animated bullets are made clear in place, so nothing moves). Each animated unit gets two pages, alone on black and on white, without the layout and master. A unit is a shape, picture, group, or one paragraph range of a text box (the box's own fill taken away).
  - It is edited as text in place (`parseRaw` keeps positions), so everything PowerPoint draws stays exact. Notes, comments, sections and custom shows are left out of that deck.
  - LibreOffice, or PowerPoint (`SaveAs` PDF, `POWERPOINT_PDF_PS1`), draws it to a PDF. The screen draws the pages with pdf.js and works out each unit's see-through picture from its black and white pages (`matte`: a = 1 − (white − black)/255, colour = black/a). It then crops it and saves a PNG.
  - The slide becomes the still picture plus one picture per unit at its place, with PowerPoint's entrance or exit and click step (`layeredDeckInput`). A 4:3 deck on a 16:9 screen keeps its objects inside the slide's frame (`slideFrame`).
  - Limits: 40 animated units per slide and 1,500 pages. Animations that cannot be kept show from the start, and the import says so. If drawing the layers fails, the import falls back to whole-slide pictures with a note. Emphasis and motion paths are still not played. Fly, wipe and zoom map as before; other entrances play as a fade.
- **The phone may pick a shorter announcement time** (Round 76 review): a choice under *Announce on screen* lists the times up to the operator's and is remembered on that phone. The server keeps it only when it is one of the times and not longer (`phoneAskedSeconds`).
- **Checked**:
  - `tsc` clean; 149 test files, 1369 tests (15 new in `tests/round77.test.ts`, with the new fixture `tests/fixtures/animated.pptx`; the Round 76 server check and the import-options test updated); `electron-vite build`; e2e (see below).
  - In the real app on a fresh profile, with LibreOffice: a 3-slide deck made with python-pptx, with PowerPoint timing XML added (picture background, three bullets fading in one by one, a zooming star, a box flying in, a photo wiping in, an exit on slide 3), was imported in 3 s. It gave 6 + 0 + 1 animated pictures with the right steps. On the audience screen, six presses of Next showed 1, 2, 3 … 7 pictures, and the pictures matched the deck.
  - A 1080p video: the operator window played no copy, the audience and stage one each. With *Still picture* the stage showed the still with *0:34 left* while the audience video kept playing.
  - Not tested: PowerPoint itself (Windows), real customer decks, and a real church computer.

## Round 76: the video no longer freezes on the stage display; phone announcement time; time left on Hide lower third

- **Bug: the video hung on the audience screen and the stage display** (the phone and the operator's preview were fine). The stage display and the second screen do not play the video on their own: they follow the main audience screen, which reports its position four times a second. Since Round 40 a follower jumped to that position whenever it was more than half a second off. On a slower computer, or with a heavy file (4K, or a long gap between key frames), one jump took longer than half a second to decode, so the follower was off again at once and jumped again: the stage picture stood still, and the constant re-decoding took the computer away from the audience screen, whose video stuttered. Reproduced in the real app on one processor core with a 30-second 4K file (key frame every 10 s): the stage jumped 29 times in 20 s and sat at ready state 1 (no picture) nearly all the time. The phone's picture and OBS use the browser page, which already followed gently (Round 36), so they were fine. Fixed with `shared/mediaFollow.ts`: under 0.25 s off, normal speed; up to 1 s off, 5% faster or slower; more, 10% (followers are always muted, so nobody hears it); over 3 s off it jumps, at most once every 10 s, and never while the last jump is still decoding (`el.seeking` or no picture yet). A looping video is compared the short way round the loop. Same test after the fix: 1 jump in 20 s, the stage picture moving (ready state 4) throughout.
- **Phone announcement time** (Round 75 review): *Phone, OBS and vMix › Announcements from a phone stay for* 5, 10, 20 (default), 30 seconds or 1 minute (`network.quickSeconds`, validated against `QUICK_DURATIONS`). The server uses the operator's time for To audience / To stage (`phoneQuickSeconds`); the phone's own number is ignored. The phone gets it in `quick.seconds` and says it under Announce on screen and in its note (*Shown for 5 seconds*). Found on the way: the per-person phone state rebuilt `quick` with only `allowed`, which would have dropped the time; it now keeps the rest.
- **Time left on Hide lower third** (Round 75 review): with a timed lower third on, the button reads *Hide lower third (18 s)* (or *1:05*), counting down; only that button redraws, four times a second. Untimed, it reads as before.
- **Checked**: `tsc` clean; 148 test files, 1354 tests (8 new in `tests/round76.test.ts`; the web server test now expects the operator's 20 s instead of the phone's clamped 120 s); `electron-vite build`; e2e 8/8. In the real app on a fresh profile: a 30-second 1080p video on the audience and stage screens for 12 s, both moving in step, the stage without a single jump; a lower third with *Hide after 20 seconds* showed *(18 s)* and 3 s later *(15 s)*, and *Until I hide it* showed no time; the operator set phone announcements to 5 seconds, the phone said *5 seconds* and *Shown for 5 seconds*, and the announcement was on the audience screen at 2 s and gone at 7.5 s. The before/after jump counts above were measured on one core (`taskset`); a real slow church computer was not available.

## Round 75: a lower third that hides itself, and Take it down checked in a real service

- **Hide after for the Quick show lower third** (Round 74 review): `quickLowerThird(text, background, scale, scroll, hideSec)` sets `autoHideSec` (0–3600, rounded); the panel offers *Until I hide it* (default), 10 s, 20 s, 30 s, 1 min, 2 min and 5 min (`QUICK_HIDE_AFTER`), kept in memory while the app is open like the recent items. It leaves the screen through the Round 74 expiry, so the audience screen, the phone picture, browser outputs and the *Hide lower third* button all follow. Showing it again starts the time again.
- **Take it down outside a service**: testing *Take it down* in the real app with a song opened from *Songs* (not a playlist) found that it cleared the screen, because *Back to the service* only exists for playlists and presentations. The operator window now remembers the slide that was live when a phone puts a full-screen text or photo up (`rememberBeforeQuick`) and puts it back; in a service it still uses `returnToFlow`, and with nothing live before it still clears.
- **Checked**: `tsc` clean; 147 test files, 1346 tests (4 new in `tests/round75.test.ts`; Round 68, 69 and 74 source checks updated for the new lines); `electron-vite build`; e2e 8/8. In the real app on a fresh profile: a song live; a Quick show lower third with *Hide after 10 seconds* was on the audience screen at 2 s (with the song still under it) and gone at 12 s with its *Hide lower third* button, and *Until I hide it* was still there after 12 s; from a phone, a full-screen text over the song taken down brought *First line of the song* back; in a playlist (*Sunday Service* with the song) the slide *Second slide words* live, a phone full screen showed *Back to Morning Hymn* on the operator, and *Take it down* brought *Second slide words* back.

## Round 74: phone announcements leave on time, Take it down, toasts above the media bar

- **Bug: a phone announcement stayed on the phone screen.** *Announce on screen › To audience / To stage* sends a message that hides itself after 20 s (`autoHideSec`). The reducer never removed such a message from the overlay state; the app's own windows hid it by the clock (`activeMessages`), but `buildBrowserOutput` listed every message in the state, and the web output is only pushed on a change, so the phone's live picture (an output frame) and any browser or OBS source kept showing it until the next unrelated change. Reproduced on the Round 73 build: after 24 s the audience window had dropped *Parking lot B is full* and the phone picture still showed it. Fixed at the source: `OverlayController` now sets a timer for the next `hideAt` (`nextExpiry`), drops expired messages (`dropExpired`, with a new revision) and emits, so every output (phone, browser, stage, operator) is pushed; `buildBrowserOutput` and the phone's Messages buttons also use `activeMessages`, so they are right even between pushes.
- **Take it down** (Round 73 review): new remote command `{ type: 'quickClear' }` with the *Announce* permission. It hides the phone's announcements (`quick-…` messages; the operator's own quick lower third `quick-lower` is left alone) and, when a `quick-…` slide is live, asks the operator window to take it down: back to the service when there was one before (`returnToFlow`), otherwise Clear all. 409 *Nothing from Announce on screen is showing.* when there is nothing. The phone state carries `quickShown: { slide, announcements }`, and the button under Announce on screen says what it will take down. The operator gets a note (*Grace (stage) took down what Announce on screen put up.*).
- **Toasts above the media bar** (Round 73 review): `Toasts` measures the media bar (`section[aria-label="Media playback"]`) while toasts show and sits 8 px above it (`toastBottom`), otherwise 92 px from the bottom as before.
- **Checked**: `tsc` clean; 146 test files, 1342 tests (8 new in `tests/round74.test.ts`: the browser output without an expired announcement, `dropExpired`/`nextExpiry`, the main-process timer with fake timers, phone Messages by the clock, what counts as the phone's, the command and its permission per role, the wiring, the toast position); `electron-vite build`; e2e 8/8. In the real app (fresh profile, signed in as a Stage Manager on a phone-sized page): an announcement was on the phone picture and the audience screen at 3 s and gone from both at 24 s, and *Take it down* had appeared and then hidden itself; a second announcement taken down early left both at once; a full-screen text taken down left the audience screen and the phone said *Nothing live* (no slide was live before, so this was Clear all — going back to a service was not tried here); nothing showing gave 409; with a video loaded, the note's bottom was at 682 px and the media bar's top at 690 px.

## Round 73: video position on the phone, a note for the operator, and the phone roles checked

- **Position slider**: the remote command `video` takes `op: 'seek'` with `value` in milliseconds (0 to 24 hours, rounded; anything else 400). `videoCommands` seeks there, kept 250 ms inside the end so a jump to the far right does not finish the video. On the phone the card has a position slider (0–1000) under the name; while it is dragged the time shows where it will go, and the jump is sent on release. Updates do not move it while a finger is on it; a drag that ends where it began fires no `change`, so `pointerup`/`blur` free it again after 300 ms.
- **A note for the operator**: `WebServer` now passes who asked to `deps.execute(cmd, by)`: the person's name (or role), *A phone with the main PIN*, or *The Control API*. For video commands `NetworkManager` relays `{ type: 'note', text: videoNote(...) }` and the operator window shows it as an info toast (one at a time, `key: 'phone-note'`), e.g. *Mark (media desk) turned the video sound off.* The operator's media bar already moves with the shared player; the note says who moved it.
- **Phone roles, checked one by one** (`REMOTE_ROLES`): Technical Head and Off-Stage Media Technician have *Screen* and get the video card. The **Stage Manager** has *Announce*, which can start a full-screen photo or video from the phone's *Announce on screen* (Round 70), but not *Screen*; it could start a video and then not pause or stop it. New `commandAllowed(cmd, permissions)` lets `video` commands through with *Screen* or *Announce* (nothing else of *Screen*: Black is still refused), the server uses it, and the phone's `NEED` map accepts a list (`video: ['screen','announce']`). Presenter and Band have neither and get neither the card nor the command (403). The permission hints in the People list now say this.
- **Video card as its own phone section**: so it can show without the Output buttons, it is now a section of the phone layout (`RemoteSectionId 'video'`, under Screen in the Phone remote designer). `fullDesign` now puts a section missing from a saved design right after the section before it in the default order (not at the very end), so saved designs get the card under Output; Round 58's test was changed to match.
- **Checked**: `tsc` clean; 145 test files, 1334 tests (7 new in `tests/round73.test.ts`: seek parsing and clamping, the note wording, the server passing the person, each role against the video and against Black, the phone section and NEED list, a saved design getting the card under Screen; Round 58 and 71 tests adjusted); `electron-vite build`; e2e 8/8 (a first run overlapped with the real-app run and failed 6, a run on its own passed 8/8). In the real app on a fresh profile (trial licence) with four people (Media Technician, Stage Manager, Presenter, Band) and a 60 s test video: the main-PIN phone started it, the position slider at 50% moved the audience video to 31.4 s and the slider followed the video again afterwards, and the operator showed *A phone with the main PIN moved the video to 0:30.*; Media Technician: card shown, volume 200, Black 200; Stage Manager: Output hidden, card shown, volume 200, Black 403, and its Stop stopped the video (*Grace (stage) stopped the video.*); Presenter and Band: no card, volume 403, Black 403. The first wording for the main PIN was *Full access moved…*; changed to *A phone with the main PIN…*. The note toast sits over the right end of the operator's media bar for its few seconds.

## Round 72: video sound and the video's name on the phone

- **Sound for the screen video from the phone**: the remote command `{ type: 'video' }` takes two more ops, `mute` (turns the sound off or on) and `volume` with `value` 0–1 (anything else is refused with 400 by `parseRemoteCommand`, also on the Live Control API). `videoCommands` turns a volume into `{type:'volume'}` and, when the sound was off and the volume is above 0, also `{type:'mute', muted:false}`, as a slider does on the operator. `RemoteVideo` now carries `volume` and `muted`. Permission *screen*, as before.
- **A card that keeps the slider**: the phone redraws on every state push (several a second), so the Round 71 card, rebuilt each time, would have dropped a slider under a finger. `drawVideo` now builds the card once per video and only updates the text, the play/pause icon and the sound button in place; the slider is not moved by updates while it is held or focused. New speaker icons `sound` / `soundOff`; the sound button turns red while the sound is off.
- **The video's name instead of "Nothing live"**: when no slide is live and a video is loaded on the audience screen, the live picture caption, the title and the Stage tab line show `Video: <name>` (with *(paused)* or *(ended)*), and the badge says *Video* (red) while it plays. After Stop it goes back to *Nothing live* / *Off air*.
- **Checked**: `tsc` clean; 144 test files, 1327 tests (6 new in `tests/round72.test.ts`: volume and mute in the phone state, the player commands for mute and volume including unmute-on-volume, the reducer applying them, out-of-range volumes refused, the card built once per video, the video name in place of Nothing live; `tests/round71.test.ts` updated for the new fields); `electron-vite build`; e2e 8/8. In the real app on a fresh profile with a phone-sized page: before playing the top said *Nothing live* / *Off air*; after tapping the video in the phone picker it said *Video: youth-video* with the badge *Video*; the slider stayed the same element across 1.5 s of state pushes; the slider at 35 set the audience `<video>` volume to 0.35, the speaker button muted it, the slider at 70 set 0.7 and unmuted it; Stop hid the card and the top went back to *Nothing live*; a volume of 3 sent to the API was refused (400). While testing, a 6-second clip that had ended showed *Nothing live* again although its last frame was still on the screen; this was changed so the name stays (marked *ended*) until the video is stopped.

## Round 71: video pictures and video controls on the phone

- **A poster for every video** (`src/main/videoPoster.ts`): the operator window makes a video's poster when it first checks the file, but a video added another way (or one it could not read) had none, so the phone showed a grey tile. When the phone asks for `/media/:id?thumb=1` and the video has no poster (or its file is gone), the main process now runs ffmpeg once (`findFfmpeg` with the stream setting's path, else the copy shipped with the app or on the PATH): one frame one second in (`posterArgs`: `-ss 1 -frames:v 1 -vf scale=320:-2 -q:v 5`), then the very start for a clip shorter than a second, written to a hidden temporary file and renamed to `thumbs/<id>.jpg`, then `mediaRepo.setThumbnail` remembers it, so the library and the operator's thumbnails get it too. `PosterMaker` runs one ffmpeg per video at a time and does not retry a failed one for 10 minutes; without ffmpeg there is simply no poster, as before. `deps.media` may now return a promise (`webServer` awaits it).
- **Video controls on the phone**: new remote command `{ type: 'video', op: 'play' | 'pause' | 'toggle' | 'stop' | 'back' }` (checked by `parseRemoteCommand`, permission *screen*, also accepted by the Live Control API). `videoCommands` turns it into player commands for the main `MediaController` (the one behind the operator's media bar): toggle pauses or plays (after the end it seeks to 0 and plays), back seeks 10 s back (not before 0), stop stops; with no video it refuses with 409 *No video is playing on the screen.* The phone state carries `video` (`remoteVideo`: title, playing, position, length, ended; background music is left out, it has its own card), and the phone draws *Video on the screen* inside the Output section (`#videoSec`): **10 s**, play/pause and stop (stop asks first).
- **Checked**: `tsc` clean; 143 test files, 1321 tests (9 new in `tests/round71.test.ts`: the ffmpeg arguments, a real poster from a 3 s video and from a 0.4 s clip, nothing left behind for a file that is not a video, no ffmpeg or a failing one, one run at a time and the 10-minute wait, the wiring; the phone's video state, every button's player commands, the command check and permission, the server and the phone page); build; 8/8 end-to-end. In the real app (fresh profile, deleted afterwards) with a phone-sized page signed in over HTTP: a video imported without a poster showed one in the picker (320 px wide, `thumbs/2.jpg` written and remembered); tapping it played it on the audience screen; the phone's card showed `youth-video 0:03 / 0:06`; Pause paused the audience video at 4.1 s, 10 s went back to 0, Play played again, Stop (after the question) stopped it and the card went away; with nothing playing the state had no video and the command got 409.

## Round 70: backups to a cloud drive, disk use in Storage cleanup, videos from the phone, second screen safe on unplug

- **Second screen when a display changes**: Round 69 let an explicit request fill the main display; but `placeOutput2` also runs on `display-added/removed/metrics-changed` and settings changes, and with `output2Asked` still set an unplugged projector would have put the second screen full screen over the operator's own screen in the middle of a service. `placeOutput2Target` (src/shared/output2.ts) now allows the main display only when `output2MainAllowed(asked, explicit, onMainNow)`: the button was just pressed (`placeOutput2(true)` from `setOutput2Fullscreen`) or it is already full screen there (`WindowManager.output2OnMain`). Otherwise it becomes a window on the main display with `OUTPUT2_FELL_BACK`; a display plugged back in takes it full screen again.
- **Cloud drive folders for automatic backups**: `cloudCandidates(platform, home, env, extra)` lists OneDrive (`OneDriveConsumer`, `OneDriveCommercial`, `OneDrive`, `~/OneDrive`), Dropbox (`info.json` in `%APPDATA%`/`%LOCALAPPDATA%`/`~/.dropbox` through `dropboxFromInfo`, and `~/Dropbox`), Google Drive (`G:`…`Z:\My Drive` on Windows, `~/Google Drive`, `~/Library/CloudStorage/GoogleDrive-*/My Drive` on macOS) and iCloud Drive (`~/iCloudDrive`, `~/Library/Mobile Documents/com~apple~CloudDocs`). IPC `autoBackup:cloudFolders` keeps the folders that exist and offers `<folder>/CueDeck Backups` (`CLOUD_SUBFOLDER`, made on the first backup); the card shows one button each (`data-auto-backup-cloud`), highlighted when in use. A long folder path now wraps (`[overflow-wrap:anywhere]` on settings hints).
- **Disk use in Storage cleanup**: `diskUsage` (src/shared/storageCleanup.ts) sums the real file sizes into media library, slide pictures, deleted, thumbnails and left-over files; `StorageCleanup.scan` measures the thumbnails and the free space (`fs.statfs`), and `CleanupStatus.usage` drives a coloured bar with a legend (`data-cleanup-usage`).
- **A video from the phone**: the phone's picker (*A photo or video…*) lists videos too (`/api/photos` items carry `kind`), with a play badge and the name (a grey tile when there is no poster picture). A tapped video relays `quickVideo`, which the operator plays at once with `autoplay: true` and its sound, like Quick show › Video; the id is still checked against the library.
- **Checked**: `tsc` clean; 142 test files, 1312 tests (10 new in `tests/round70.test.ts`: the video path from phone to operator, disk use by kind and from a real library, cloud folders on Windows, macOS and Linux, Dropbox's info file, the main display allowed only when asked or already there, unplug and plug back in); build; 8/8 end-to-end. In the real app (fresh profile and a temporary home folder with Dropbox and OneDrive folders, both deleted afterwards), with three displays faked in the main process: the second screen full screen on display 3, display 3 unplugged → a window at 60,80 with the note, the button → full screen on the main display, display 3 back → full screen there again; the backup card offered OneDrive and Dropbox, *Use Dropbox* saved the folder and *Back up now* wrote the file into `Dropbox/CueDeck Backups`; Storage cleanup showed 1 MB (740 KB library, 293 KB left over) and 51.1 GB free; on a phone-sized page the picker showed the video with a play badge and the photo, and tapping the video played it on the audience screen (playing, 2.8 s in). **Not checked**: real OneDrive/Google Drive/Dropbox clients syncing the files, and real displays being unplugged.

## Round 69: automatic backups, storage cleanup, second screen full screen fixed, phone line breaks and photos

- **Second screen back in full screen (fix)**: the button did nothing whenever `chooseOutput2Target` found no free display: with two displays where the projector holds the audience screen, or with the second screen set to the main display, it quietly returned a window. It now takes `asked` (set by `setOutput2Fullscreen(true)` in `WindowManager.output2Asked`, cleared when the window closes): an explicit request fills the chosen display, and when nothing else is free it fills the main display with the warning `OUTPUT2_ON_MAIN` (Esc or the button gives the window back). It still never covers the audience or stage display, and Force windowed still wins. Leaving full screen on X11 is asynchronous, so `toWindow` waits for `leave-full-screen` (700 ms at most) before `setBounds`, in `place`, `placeStage` and `placeOutput2`; the window is always-on-top only off the main display, and enter/leave-full-screen from the system (Esc, the window manager) updates the mode the operator sees.
- **Automatic backups** (`src/shared/autoBackup.ts`, `src/main/autoBackup.ts`, card in Backup & import): setting `autoBackup` (`enabled` on by default, `every` day/week, `keep` 1–60, default 10, `media` off, `folder`, empty = `userData/Backups`). The first check runs 3 minutes after start, then every 15 minutes; `backupDue` treats a backup up to 5 minutes early as on time and waits an hour after a failure. A backup is written with the same `collectBackup` / `writeBackupFile` as the manual one to `.name.part` and renamed, then `toPrune` removes the oldest automatic backups beyond `keep` (never the last one, and only files named `CueDeck auto backup YYYY-MM-DD HHMM.shepbackup`). With media it waits while streaming or recording. The state (last run, last error) is in `auto-backup.json`. IPC `autoBackup:status/runNow/openFolder/chooseFolder/preview`; *Restore…* reads the chosen file and opens the restore dialog with it (`TransferDialog.openWithBackup`).
- **Storage cleanup** (`src/shared/storageCleanup.ts`, `src/main/storageCleanup.ts`): `usedMediaIds` reads every text column of every table (except `media_assets` and the migrations) for media ids (`…assetId`, `mediaId`, `videoId`, `imageId`, `audioId`, `posterId`, `media://asset|thumb/N`) plus playlist items that are media. `planCleanup` then marks as ready after `CLEANUP_GRACE_DAYS` = 30: slide pictures (owner `slides`, from PowerPoint/PDF imports) from the day they were first seen unused, deleted media from their `deleted_at`, stray files in the media folder from first seen, and thumbnails of nothing at once. Library files are never removed, and something used again starts its wait over. `run` checks usage again just before removing the row, the file and its thumbnail. Setting `storageCleanup.auto` (on); the automatic run is checked 10 minutes after start and hourly, at most once in 23 hours. State in `storage-cleanup.json`. IPC `cleanup:status/run`; the card lists what is waiting with the days left and has *Clean up now*.
- **Phone remote**: the announcement box is a textarea; with *Full screen on the audience* the words keep up to six lines (`cleanLines`), the strips stay one line. *A photo…* loads `GET /api/photos` (announce permission, the newest 120 library images, thumbnails through `/media/:id?thumb=1`), and a tap posts `/api/quick` with `photo` and `full: true`; the server checks the id against the library and relays `quickPhoto`, which the operator puts live with `quickPhotoSlide(…, 'contain')` (409 *That photo is no longer in the media library.* otherwise).
- **Checked**: `tsc` clean; 141 test files, 1302 tests (5 new in `tests/output2.test.ts` for an explicit request, 11 in `tests/round69.test.ts`: ids found in stored JSON, the 30-day rules, a real library cleaned with everything used kept, auto-backup rules, real backup files written, pruned and read back, a write failure with no half file, the wiring, phone line breaks and photos); build; 8/8 end-to-end. In the real app (fresh profile, deleted afterwards): with two displays faked in the main process (Xvfb has one monitor) and the audience on the second, the top-bar button made the second screen full screen on the main display (at 0,0), and leaving put the window back at 60,80 800×450; Automatic backups was on, *Back up now* wrote `CueDeck auto backup 2026-12-09 1004.shepbackup`, listed it, and *Restore…* opened the restore dialog with it; Storage cleanup removed a file deleted 40 days ago (104 KB), left a stray 2 KB file waiting 30 days and kept a library photo; from a real HTTP sign-in the phone's line breaks reached the slide, `/api/photos` listed the photo, its thumbnail loaded (200) and the photo went live, and an unknown id got 409. **Not checked**: a real computer with two or three physical displays; a scheduled backup firing on its own after a day (the timing rules are unit-tested).

## Round 68: speed and quality check, lower thirds and sizes in Quick show, Quick show from the phone

- **Speed and quality check** (Settings › Performance, `src/renderer/src/operator/SpeedCheck.tsx`, rules in `src/shared/speedCheck.ts`). **Run the check** covers the window with a stage the size of the audience output (scaled down with a CSS transform, so the browser still draws every pixel) and runs five tests, each remounted, warmed up for 1.2 s and measured for 3.5 s with `requestAnimationFrame`: *Slides on a moving background* (`SlideFrame` with the `cuedeck` motion loop), *Animated countdown* (the Christmas scene, ticking), *Premium live countdown, Full* and *Lighter* (Nebula Swirl with `setLiveCountdownQuality('full' | 'light')`, rated by the canvas's own `data-fps`, since Lighter skips every other frame on purpose), and *Video playback* (the largest video in the library, read fresh when the check starts, muted and looping, with `getVideoPlaybackQuality()` for dropped frames; skipped with a note when there is none). `rateFps` calls a test Smooth at ≥ 83% of its target and no pause ≥ 250 ms, Acceptable at ≥ 50% and < 600 ms, otherwise Slow; `rateVideo` adds ≤ 2% / ≤ 8% dropped. `speedAdvice` turns the results and the current settings into advice with apply buttons (graphics card off → *Use the graphics card*; Full slow but Lighter fine → *Use Lighter*; slow scenes → *Use the Light profile*; slow slides on a bigger-than-1080p output → *Use 1920 × 1080*; videos dropping frames → which files to use; all smooth → say so). The live countdown quality is put back afterwards (also on Stop), nothing goes to the audience screen, and the last run is kept in the window's own storage (`shepherd.speedCheck`, never exported).
- **Quick show: lower third and size**: Text has *Full screen* / *Lower third* (`data-quick-style`) and *Size* (`QUICK_SIZES`: Small 75%, Normal, Large 140%, Huge 190%). Full screen goes live as before with `format.fontScale` (`quickTextSlide(text, bg, scale)`). Lower third sends `quickLowerThird(…)` as an overlay message with the fixed id `quick-lower` (position lower, no auto-hide, the chosen colour as the strip at 85%), so it sits over a song, a video or the camera, a new one replaces the old, and **Hide lower third** (`data-quick-hide`) appears while it is up. *Scroll across* turns it into a ticker, with line breaks joined by " • ". Shown recently keeps lower thirds apart from full-screen slides.
- **Quick show from the phone**: the phone's announcement box has **Full screen on the audience** (`#qFull`). It posts `/api/quick` with `full: true` (only `true` counts, `parseQuickRequest`); the server relays `{ type: 'quickShow', text }` to the operator window, which puts it live with `quickTextSlide` and opens the audience screen if needed. Same permission as announcements (`announce`).
- **Measured in this container** (software drawing, no graphics card, 4 Xeon cores at 2.1 GHz, 16 GB): the check rated every test Slow, as it should here: slides on a motion loop 12.4 fps, the Christmas scene 6.8, Nebula Swirl 8.6 in Full and 9.1 of 30 in Lighter, video 14.4 fps with 48% of frames dropped, longest pauses 150–283 ms; advice: the graphics card is not helping, avoid the live designs, prefer still or video backgrounds. With nothing on screen the app used 0.5% of the processor and 625 MB over 5 processes; during the check 7–11% of the whole computer (29–46% for the computer, Xvfb included) and up to about 1.1 GB; afterwards 889 MB over 6 processes (the audience window open). The operator page was ready 110–120 ms after it started loading. These numbers say nothing about a real projector PC: a graphics card draws all five tests many times faster.
- **Checked**: `tsc` clean; 140 test files, 1287 tests (16 new in `tests/round68.test.ts`: the tests and targets, frame rates from frame times, ratings, video results, the overall word, advice for Lighter, the graphics card and 1080p, all smooth, a stored run read safely, the card on the Performance page and the quality put back; sizes, the lower third as a valid overlay message, ticker text, recent items; `full` from the phone, the button, the relay and the operator handler); build; 8/8 end-to-end. In the real app (fresh profile, deleted afterwards): a Large lower third over the audience screen, replaced by a scrolling one and hidden; a Huge full-screen slide (`fontScale` 190); a real HTTP sign-in and `/api/quick` with `full: true` put the words live (the phone page served the new button); the speed check ran its five tests in 24 s, filled the table and the advice, kept the result and left the live countdown setting at Automatic. **Not checked**: the check on a real projector computer with a graphics card.

## Round 67: each sound to its own speakers, Quick show, several fonts from a collection, colour for the drawn Scenes

- **Sound routing**: `AudioOutputSettings` gains `audio`, `camera` and `preview` (each with a `…Label`), all optional so settings from before keep working; `isAudioOutput` checks them when present. `src/shared/audioRoutes.ts` has the routing table (`SOUND_ROUTES`: Videos on the screen, Audio files on the screen, Camera sound, Background music, Preview (operator)), `soundSink(out, kind)` (missing or `@videos` on audio files and camera = the videos' output; preview defaults to the computer's default), `routeValue`, `routeLabel`, `setRoute` and `outputsInUse`. The audience screen sends a foreground file to the `audio` or `video` route by its kind, the camera sound (`OutputSoundContext`) to `camera`, the music player to `music`, and the operator's video previews (`VideoPreview`) to `preview` through `useAudioOutput`. Settings › Audio shows one card per route (`data-sound-route`) with the device list, *Same as videos* where it applies, and L / Test / R (a following route tests the videos' output); the Audio tab under Macros, audio, streaming shows the five selects. The setup checklist mentions how many outputs are in use.
- **Quick show** (`src/renderer/src/operator/QuickShow.tsx`): a new floating tool beside Black screen (`quick`, first in `FLOATING_STRIPS`, hideable in Screen layout). *Text*: words and a background colour, **Show live** or Ctrl+Enter (`quickTextSlide`). *Photo*: from the media library or from this computer (imported to the library first; a file already there is found by its name), *Whole photo* or *Fill the screen* (`quickPhotoSlide`, a background image with no dimming). *Video*: loaded with `autoplay: true` whatever the autoplay setting, with *Loop*; it plays through the media player, so the playback bar and the videos' sound route apply. Text and photos go through `goLiveSlide`, so they count as a detour from the service like a Bible verse. *Shown recently* keeps the last six (no repeats, `remember`) for the session.
- **Several fonts from one collection**: the Add a font file dialog lists a collection's fonts with tick boxes (`data-font-face`, *Tick all*); with one ticked, the name, weight and italic fields follow it and can be changed; with several, each is added with the name, weight and style written in the file, one `fonts:addOwn` call each, and the dialog reports what was added and what failed. `fonts:addOwn` keeps the picked file's token for a collection, so the next font can be taken from it (a new pick still clears it).
- **Colour for the drawn Scenes**: `designIsScene` (Christmas, Forest, Night Lake, Storm, Sunrise) and `filterScene(svg, filter)`, which walks the template's top level and puts runs of parts in `<g data-scene-filter style="filter:…">`, leaving out `<defs>`, `<style>`, `<metadata>`, anything holding a digit (`data-cd`) or words (`data-cdt`) and the glow that copies the digits (`href="#digits"`); the drawing order does not change and SVG that is not well formed is left alone. `instantiateDesign(…, wholeScene)` uses it for these designs; the editor and designer show Scene colour and Scene brightness for them.
- **Checked**: `tsc` clean; 139 test files, 1271 tests (13 new in `tests/round67.test.ts`: settings from before keep their sound, each route set apart and back to *Same as videos*, labels, outputs counted, bad values refused, every place using its route; quick text and photo slides, the recent list; the Quick button; the five drawn Scenes, digits, glow, words and defs left out of the filter in order, damaged SVG left alone, the real Christmas template balanced; the collection ticks); build; 8/8 end-to-end. In the real app (fresh profile, deleted afterwards): Settings › Audio showed the five rows and saved Camera sound on its own; with audio files sent to another output, an audio file on the audience screen got that output's sink id (`default`) and a video kept the videos' (`''`); Quick show put typed words on a purple background live with Ctrl+Enter, a photo from this computer (imported on the way) live filling the screen, the same photo again from the library, and a video playing and looping at once, with all three in Shown recently and the words shown again from there; Christmas with Scene colour 150° and brightness 80% saved, filtered two groups of the picture and none of its 40 digit elements, still showing 05:00; Tick all on a three-font Caladea collection added Regular, Bold and Italic in one go. Dialogs were answered by the test script, not by a person. **Not checked**: real sound cards (this container has none, so each route was checked by the sink id the element was given, not by ear).

## Round 66: photo colour and brightness, cancel a smaller copy, font collections

- **Photo colour and brightness**: `DesignLook.bright` (whole percent, 40…160, checked by `isDesignLook`) joins `hue`. On the eleven premium photo designs (`designHasPhoto`: the Premium scenes that hold photos; New Year has none) `instantiateDesign` puts `style="filter:hue-rotate(…) brightness(…)"` on every `<image>`, so only the photos change, never the digits, the words or the colours chosen above (`photoFilter`). On the live designs the engine's scene canvas gets both in one filter (`sceneFilter`), so the ring, sparks and digits keep their colours. The `SceneHue` control is labelled *Photo colour* / *Photo brightness* or *Scene colour* / *Scene brightness*, in the template editor and the designer; *Original colours* resets both.
- **Cancel the smaller copy**: the progress card has **Cancel** (`data-shrink-cancel`, IPC `export:cancelShrink`, `exchange.cancelShrink`). It aborts `shrinkFile` through an `AbortSignal`, which kills ffmpeg at once and throws `ShrinkCancelled`; the temporary file is deleted. That background is left out with the note "The smaller copy of the … was cancelled, so the other computer gets a gradient.", and the rest of that export makes no more smaller copies (the next export asks again).
- **Font collections**: Add a font file accepts TTC and OTC files (up to 40 MB). `readCollectionMeta` lists each font in the file (name, weight, style, full name), the dialog shows them in a list (`data-font-collection`), and `extractFromCollection` copies the chosen font's tables behind a fresh table directory into a TTF or OTF of its own (still 5 MB at most), which is then added like any font file.
- **Checked**: `tsc` clean; 138 test files, 1258 tests (12 new in `tests/round66.test.ts`: brightness checks, the filter text, `designHasPhoto` against every template file, only the `<image>` elements filtered, live brightness; nothing to cancel, a real ffmpeg copy cancelled at the first progress report and refused when already cancelled, with no temporary file left; a three-font collection built in the test listed, one font taken out and read back, OTF kept as OTF, damaged and wrong files refused, and the real `wqy-zenhei.ttc` on this computer); build; 8/8 end-to-end. In the real app (fresh profiles, deleted afterwards): Aurora Sky with Photo colour 120° and brightness 70% saved and put exactly that filter on its photos and on nothing else, and Original colours cleared both; Nebula Swirl's scene measured 35.8 mean brightness at 100%, 20.9 at 50% and 50.5 at 150%; a collection made from Caladea Regular, Bold and Italic listed all three, Bold was added as a TTF (Caladea 700) and loaded; an export with a 49 MB loop was cancelled at 11%, finished in 1.5 s without the loop and with the note, and the next export asked again and carried the loop (7.9 MB file). Dialogs were answered by the test script, not by a person.

## Round 65: lighter live countdowns, scene colour, font names from the file, progress while shrinking

- **Live countdowns: Automatic, Full or Lighter** (Settings › Screens › Live countdowns, setting `liveCountdowns`, default `auto`). *Lighter* draws 30 frames a second, at most 1280 pixels wide, with half the sparks (cap 220 instead of 560, a 140-spark burst instead of 280) and no film grain. *Automatic* starts full and turns light for the rest of that countdown when the last 90 frames average under 40 frames a second while the window is visible (not in the first two seconds). The digits, waves and burst stay as they are. Each window follows the setting through `setLiveCountdownQuality` (read once per window, then on every change); the canvas reports `data-fps` and `data-lite`. Code: `src/renderer/src/components/liveCountdowns/engine.ts` (`tooSlow`, `LiveQuality`), `CountdownDesign.tsx`.
- **Scene colour for live designs**: `DesignLook.hue` (whole degrees, −180…180, checked by `isDesignLook`) turns the scene's own colours. The engine draws the scene on its own canvas and copies it with one `hue-rotate` filter per frame (a filter on every drawing call would be slow); the ring, sparks, waves and digits keep the two chosen colours. The slider (`SceneHue` in `EditorShell.tsx`) is under the colours in the template editor and in the designer's built-in background; *Original colours* resets it too.
- **Font name, weight and style from the file** (`src/main/fontMeta.ts`, `readFontMeta`): reads the `name` table (typographic family 16, else family 1 with weight words such as "ExtraBold" taken off its end; Windows English first) and `OS/2` (`usWeightClass`, rounded to 100–900; italic or oblique from `fsSelection`), with `head.macStyle` when there is no OS/2. TTF and OTF are read directly; WOFF tables are inflated one by one; WOFF2's Brotli stream is decompressed and its table directory walked (name and OS/2 are never transformed). Collections and damaged files return null, and `fonts:pickOwn` falls back to the file-name guess. The dialog says which it was (`data-font-from`).
- **Progress while shrinking on export**: `shrinkFile` takes an `onProgress` callback. For a video it first asks ffmpeg for the length (`probeDuration`, parsing `Duration:`), then runs with `-progress pipe:1 -nostats` and reads `out_time_us` / `out_time_ms` (`progressReader`). The export sends `export:shrinkProgress` (at most about five a second, and a final *done*), and the operator window shows a card with a progress bar in the corner (`ShrinkProgress.tsx`), noting when the stronger second attempt runs.
- **Checked**: `tsc` clean; 137 test files, 1246 tests (14 new in `tests/round65.test.ts`: TTF, WOFF and WOFF2 fonts built in the test read back with family, weight and style, the typographic family preferred, head.macStyle, odd weights, junk, collections and cut files refused, a real Caladea Bold Italic; the setting and Auto's threshold; hue checks and `liveLook`; the duration and progress readers; a real ffmpeg shrink reporting 0 → 100% in order with no temp file left); build; 8/8 end-to-end. In the real app (fresh profile, deleted afterwards): the Live countdowns setting saved; Scene colour +120° on Stage Beams changed the preview's mean colour from (30,31,52) to (45,26,25) and saved `hue: 120`; on the audience screen *Lighter* gave `lite=1`, *Full* `lite=0`, and *Automatic* turned light by itself on this virtual screen; a TrueType file named `mystery-file.ttf` came up as Caladea, Bold, Italic, and a WOFF2 named `download.woff2` as Fraunces 600, both read from the file and both loaded; exporting a design with a 47 MB loop showed the progress card going 0 → 10 → 26 → 42 → 59 → 73 → 89 → 99%, which then went away (5.0 MB file in 3.5 s). Dialogs were answered by the test script, not by a person. **Not measured**: real frame rates. This container draws with software at about 10 frames a second, so Full and Lighter could not be compared here; a soak test on the real projector computer is still needed.

## Round 64: premium countdowns, the Second Screen in Settings › Screens, own fonts, smaller loops on export

- **Second Screen display in Settings › Screens**: the Screens card now has three rows, Audience display, Stage display and **Second Screen display** (`select[data-second-screen-display]`, saving `output2.displayId`; *Automatic* is a display that is not the main, audience or stage one). It is the same setting as on the Second screen tab, so the two always agree.
- **Premium countdowns (Pro)**: 17 new built-in designs in two new groups of the template picker and the designer's *Start from a built-in design* (now grouped).
  - *Premium scenes*: 12 photo designs (`p-aurora`, `p-bokeh-city`, `p-embers`, `p-gold-dust`, `p-milky-way`, `p-mist-mountains`, `p-new-year`, `p-nebula`, `p-planetrise`, `p-prism`, `p-storm-clouds`, `p-underwater`). They went through `scripts/build-countdown-designs.mjs` like the first twelve (28 digit elements tagged, whole-countdown timings rewritten as `{{D0}}`/`{{B:n}}`/`{{E0:n}}`, styles inlined, content credentials removed, refused if anything could run or load), so they run for any length, and their colours can be changed. They carry their photos inside (0.4–0.9 MB each, about 6.5 MB together).
  - *Premium live*: 5 designs drawn on a canvas every frame (Aurora Ribbons, Golden Bokeh, Nebula Swirl, Stage Beams, Deep Ocean), ported from the supplied HTML files. Their scenes are `src/renderer/src/components/liveCountdowns/themes.ts` (one function per scene, fresh state per screen); the shared engine (`engine.ts`) was rewired so CueDeck's timer drives it: no keyboard controls, URL parameters, own clock or "PAUSED" text. It reads the timer every frame, moves smoothly between updates, sends waves in the last ten seconds and bursts at zero, and draws in 1920×1080 units scaled to the canvas, so small previews cost little. The two ring colours and the words above the time (`wordLabels`: *Words above the time*, empty by default) can be changed, and *Customise in the designer* works (the live design becomes the background, its digits can be hidden).
  - `CountdownDesign` gains `group: 'Premium' | 'Live'`, `live?` (the scene), `wordLabels?` and `DESIGN_GROUPS`; `CountdownDesignView` draws a live design with `LiveDesignView` and everything else as before. Thumbnails were made by rendering the original files in Chromium. Every premium design needs Pro (Free keeps the first three built-in designs).
- **Designer Name field follows the saved name**: a design renamed elsewhere (another window, settings import) now shows its new name at once, unless the operator is typing in the field.
- **Smaller copies on export**: when a picture or video loop is too large to go in a `.cdcountdown` file (40 MB, or what is left of a pack's 150 MB), CueDeck asks once per export whether to put a smaller copy in instead. A video becomes H.264 MP4 without sound at up to 1920 wide (crf 28), then 1280 (crf 33) if still too big; a picture a JPEG at up to 3840, then 1920 wide. The original is never touched and the temporary copy is deleted. Without ffmpeg, or when the operator says no, the background is left out with a note as before. Code: `src/main/shrinkMedia.ts`, `askingShrinker` and the `Budget.shrink` hook in `src/main/exchange.ts`.
- **Own font files**: every font list ends with **Add a font file…**. The operator picks a TTF, OTF, WOFF or WOFF2 file (up to 5 MB; the type is read from its first bytes, never its name), checks the name, weight and italic guessed from the file name (`guessFontFace`), and ticks **Its licence allows sharing** only if it does. The font goes into CueDeck's font library, which every window, the stage display and the stream page load. Only ticked fonts go inside exported countdown designs (`FontLibrary.faces` skips the others, and the export note says so). The dialog lists these fonts with a remove button. The font library, the `media://font` protocol and the web server now serve woff, ttf and otf too, with the right type, and fonts carried in design files may be any of the four. Code: `FontLibrary.addOwn` / `removeOwn`, `sniffFontExt`, `fontMime`, IPC `fonts:pickOwn` (the path never reaches the page), `fonts:addOwn`, `fonts:removeOwn`, `AddFontDialog.tsx`.
- **Checked**: `tsc` clean; 136 test files, 1232 tests (12 new in `tests/round64.test.ts`: 17 designs with unique ids and Pro-only, thumbnails, every photo template with 28 digits and nothing that runs, every timing filled in for 1, 5 and 15 minutes with a colour changed, live designs' colours and words and fresh scenes, customising both kinds, nothing in the live code reaching outside the page; font signatures, guesses, file names and `@font-face` formats, own fonts added, shared only with the tick, replaced, refused and removed; shrink arguments and a real 2560×1440 video made smaller with ffmpeg, or refused when even the smaller copy is too large); build; 8/8 end-to-end. In the real app (fresh profile, deleted afterwards): Settings › Screens showed the Second Screen row, saved a display and then Automatic; Aurora Sky chosen for 5 minutes showed 05:00; Stage Beams drawn live with "Starting soon" above the time; started and live on the audience screen, its canvas counting (04:48 in the editor preview); a TrueType file added as Church Serif Bold with the licence tick, loaded in the page and used by the countdown; Customise in the designer on Stage Beams, then a rename made through settings showed in the Name field; a design with a 62 MB video loop exported after the "make a smaller copy" question, giving a 21.9 MB file with the loop inside in about 2 seconds. Dialogs were answered by the test script, not by a person. Not checked: the live designs on a real projector for hours (frame rate and heat on a modest PC), and on Windows or macOS.

## Round 63: several countdown designs in one file, fonts and video loops that travel

- **Packs**: in the Countdown designer, **Several…** (under My designs) puts a box next to each design; tick them (All / None) and **Export N designs** saves them in one `.cdcountdown` file (`{ format: "cuedeck-countdown-pack", version: 1, items: [design file, …] }`, up to 60 designs and 150 MB of pictures and loops together; anything after that is left out with a note naming the design). **Import…** reads a single design or a pack, adds every design that fits under the 60-design limit, reuses an identical motion design already there, and names the designs in its notes. A damaged design in a pack is skipped with a note; a pack from a newer CueDeck is refused. Code: `packDesigns`, `unpackFile` (`src/shared/countdownExchange.ts`), `packCountdownDesigns`, `exportCountdownPack`, `readCountdownFile` (`src/main/exchange.ts`).
- **Fonts**: a font in CueDeck's own font library, the fonts it downloads from Google Fonts (open licences: OFL or Apache), goes inside the file as its woff2 faces (up to 12 MB per design; a face shared by designs in a pack goes in once). On import the faces are checked (woff2 signature, size, a font the design actually uses, a sane character range) and added to the font library, which every window loads, and any font still missing is looked for on Google Fonts, as for PowerPoint imports. **Fonts installed on the computer are never put in a file**, because their licences cannot be checked: the export names them and asks to install them on the other computer; the import names a font it could not find, which then shows in a standard font. Windows' standard fonts and the picker's recommended fonts are never mentioned. Code: `FontLibrary.faces` / `addFaces` (`src/main/fontLibrary.ts`), `designFontFamilies`, `isStandardFont`.
- **Video loops**: a video used as a motion background (MP4, M4V, WebM, up to 40 MB) now travels like SVG and GIF loops; on import it goes into the media library as a video (checked by its contents) and the design points at it.
- **Checked**: `tsc` clean; 135 test files, 1220 tests (6 new in `tests/round63.test.ts`: a pack round trip, damaged/empty/newer packs, font faces kept or refused, a video loop in the file, a pack with a shared picture, a video loop and library fonts exported and imported into empty libraries with no internet, and a non-woff2 font and a fake video refused); build; 8/8 end-to-end. In the real app, as two computers (two fresh profiles, deleted afterwards): on the first, three designs (two with a picture and the Fraunces font from the font library, one with a real H.264 video loop and a font only "installed") ticked with Several… and exported to one 721 KB file, with the note about the installed font; on the second, empty one, Import… added all three, the picture once, the video loop, and Fraunces to the font library, with a note about the missing font; the imported design drew its words in Fraunces (loaded) and the video loop played (640 × 360) in the preview. Save and open dialogs were answered by the test script, not by a person.

## Round 62: motion backgrounds travel with countdown designs, Companion module 1.1.0

- **Motion backgrounds in exported countdown designs**: a `.cdcountdown` file now carries a design's motion background instead of falling back to a gradient. An **own motion design** (`u-…`: base loop, colours, speed, hue, mirror, zoom, extra layer) goes inside as `motionDesign`; an **imported loop** (`a-…`, SVG or GIF from the media library, up to 40 MB) goes inside as `motionFile`, whether it is the background itself or the base of the own design. On import the motion design gets a new id (or an identical one already there is reused), and the loop file is written to a temporary file and imported like any motion loop (category *motion*, checked by its contents, the same file reused). Imported loops are only ever drawn through `<img>`, so nothing inside an SVG can run. A video loop, a file over 40 MB, a motion design whose loop is missing, or a file that fails the checks still falls back to a gradient, with a note. Code: `motionNeeds`, `MOTION_FILE_SLOT` and `unpackDesign` in `src/shared/countdownExchange.ts`; `exportCountdownDesign` / `readCountdownDesignFile` in `src/main/exchange.ts`; the designer adds the motion design to Settings.
- **Companion module 1.1.0 prepared**: `tools/companion-module` is version 1.1.0 (the vMix and OBS buttons from Round 59; needs CueDeck Round 59 or later), with a version list in its README. `companion-module-check` passes, prettier finds nothing to change, and the build gives `cuedeck-presenter-1.1.0.tgz` (manifest version 1.1.0). `cuedeck-module-repo-1.1.0.zip` is the module repository with two commits and the tags `v1.0.0` and `v1.1.0`; `docs/COMPANION-PUBLISHING.md` now says to push both tags, submit v1.0.0 first and v1.1.0 once it is approved, and how to re-sign both commits with your own GitHub identity (tried on a copy).
- **Checked**: `tsc` clean; 134 test files, 1214 tests (5 new in `tests/round62.test.ts`: what has to travel, an own design over a built-in loop, imported loop files as base or background, the fallbacks, and a loop imported into a real media library as *motion*, reused, and a fake GIF refused); build; 8/8 end-to-end. In the real app (fresh profile, deleted afterwards): an own motion design over Easter Sunrise used as a countdown background, exported, the design and the motion design deleted, imported back (new id, same look, drawn in the designer, no gradient); an imported SVG loop with an own design over it exported (the file holds the SVG), the design, the motion design and the loop itself deleted from the library, imported back, and drawn on the audience screen with the new colour and speed while counting 4:58. Save and open dialogs were answered by the test script, not by a person.

## Round 61: countdown words that change, sharing countdown designs

- **Words that change during the countdown**: any box in the Countdown designer can be shown for a window of time left (`CdElement.leftFrom` / `leftTo`, seconds; `from` must be larger). The switch happens as the time on screen reaches the boundary (rounded up, as the timer shows it), overtime keeps the last window, and at zero or on a clock countdown the window does not apply. The box's entrance plays as it appears (it is drawn fresh). The inspector has **Only for part of the countdown** with *From* and *Until* (time left as `2:00`, `10` minutes or `90s`; a wrong order is refused with a message); the layer list labels each box ("under 2:00 left", "5:00 → 4:00 left"). A new starter, **Changing message**, shows "Grab a coffee and say hello" until 2:00 and "Please take your seats" after it. Code: `cdVisible(e, ended, secLeft)`, `cdWindowLabel`, `parseTimeLeft` in `src/shared/countdownCustom.ts`.
- **Sharing designs**: **Export** and **Import…** under My designs. The file (`.cdcountdown`, JSON `{ format: "cuedeck-countdown", version: 1, design, picture? }`) carries the background picture or video inside as base64 (up to 40 MB; larger is left out with a note). Import (`src/shared/countdownExchange.ts` `unpackDesign`, `src/main/exchange.ts` `readCountdownDesignFile`): refuses anything that is not a design or comes from a newer version, checks the design as strictly as settings, gives it new ids, writes the picture to a temporary file and imports it like any media (checked by its contents, so a non-picture named `.png` is refused; the same picture imported twice is reused), and falls back to a gradient with a note when the picture is missing or refused, or when the background is a motion loop made on the other computer. Fonts travel by name only.
- **Checked**: `tsc` clean; 133 test files, 1209 tests (7 new in `tests/round61.test.ts`: windows and their edges, overtime, zero and the clock, checks and labels, the starter, a round trip with new ids and the same look, junk/newer/damaged/script-in-font files refused, picture and motion fallbacks, a picture imported into a real media library and reused, a fake picture refused); build; end-to-end. In the real app (fresh profile, deleted afterwards): the Changing message starter shows the coffee message at 5:00 and the seats message at 1:30 in the preview, with the window labels in Layers; a window typed by hand saved as 5:30 → 4:30 and a wrong order refused; a design with a picture background exported (the file holds the picture), deleted and imported back with a new id, its picture and all its boxes and windows; a non-design file refused with "This file is not a CueDeck countdown design."; on the audience screen the message changed from "Grab a coffee" (2:03) to "Please take your seats" (1:58). Save and open dialogs were answered by the test script, not by a person.

## Round 60: animated countdown designs, built-in countdowns made your own, OBS events

- **Animation in the Countdown designer** (Pro, part of the designer): each box has an **Animation** section. *Comes in*: none, fade, rise up, drop down, slide from the left or right, zoom, pop, come into focus or flip, with *Starts after* (0–10 s) and *Takes* (0.2–4 s), so boxes can come in one after another when the countdown appears. *While shown*: the countdown's own animations (glow, breathe, neon, float and colour shift loop; pulse, heartbeat, tick, flip, bounce, zoom, slide, focus and swing play on every new second). Timer boxes can **turn a chosen colour and beat in the last ten seconds**. The preview gains **Replay** (plays the entrances; in the designer they play only on Replay, so a box stays visible while it is edited), **Last seconds** (plays from 0:12) and an **Add text box** button. Thumbnails do not animate. Code: `CdElement.enter/enterDelay/enterDuration/anim/alert/alertColor` (optional, so earlier designs load unchanged), `CD_ENTER_CSS`, `cdAlertOn` in `src/shared/countdownCustom.ts`; `CdBox` in `CountdownView.tsx` wraps place → entrance → content, so rotation and entrances never fight over `transform`.
- **Built-in countdowns made your own**: a design's background can now be **Built-in design**: one of the 12 animated designs, drawn with its own clock (pausing, joining late and the end effects stay in step), its colours and words changed, darkened, and optionally with **its own digits hidden** so a timer box of your own (font, format, alert) takes over. Your boxes go on top: as many text boxes as you like, shapes, a progress bar or ring. Start one with **Customise in the designer** in the countdown editor (it carries the colours and words already changed and makes the countdown use it at once) or **Start from a built-in design** in the designer. The built-in design itself is never changed. Code: `CdBackground.kind: 'builtin'` with `builtin`, `look`, `hideDigits`, `designFromBuiltin`; `CountdownDesignView` takes `hideDigits`; the live clock logic moved to `useBuiltinClock` (shared by built-in and own designs).
- **OBS events**: CueDeck now identifies with event subscriptions (Scenes, Inputs, Outputs, SceneItems, Ui) and reads OBS about 60 ms after any event it follows (scene, preview, scene list, Studio Mode, stream, recording, CueDeck's scene item, inputs), once for a burst; an event during a read causes one more read. The regular read went from every 1.5 s to every 5 s, as a safety net. The stand-in OBS (`tests/fixtures/obsStandIn.mjs`) now sends events to subscribed clients and counts reads. **As in Round 59, the protocol (event names, subscription bits) is written from memory of obs-websocket 5 and tested only against that stand-in; no real OBS was available.**
- **Checked**: `tsc` clean; 132 test files, 1202 tests (8 new in `tests/round60.test.ts`: animation fields and limits, the alert window, designs from every built-in, bad built-in backgrounds refused, settings validation, OBS subscription bits, a change made "in OBS" followed with the regular read 10 minutes away, a burst of events read once or twice); build; 8/8 end-to-end. In the real app (fresh profile, deleted afterwards): Ring picked and a word changed → Customise → the design uses Ring with that word; two text boxes added with entrances (running mid-Replay) and a glow; own timer with the alert (red, `cd-alert`, at 0:09) while Ring's digits were hidden (0 visible); the customised Ring with both text boxes on the audience screen counting 4:57.

## Round 59: OBS control, vMix and OBS on Stream Deck

- **OBS control** (Phone, OBS and vMix › **OBS control**, OBS 28 or later): CueDeck connects to OBS's built-in WebSocket server (obs-websocket 5, port 4455) with the server password (kept encrypted, like vMix's; never sent back to the screen). **Test connection** signs in with what is typed without saving it. While on, CueDeck stays connected, reads OBS's scenes, Studio Mode, stream and recording and CueDeck's source every 1.5 seconds, and reconnects by itself when OBS is closed and opened again (a refused password waits for a new one instead of retrying). **Add CueDeck to this scene** creates a Browser source named CueDeck at the output size showing the output page, or adds the CueDeck source OBS already has, so every scene shares one source. Buttons: CueDeck source on/off in the scene on program, one button per scene (click: program; in Studio Mode click: preview, double-click: program), Transition (Studio Mode), and start/stop OBS's stream and recording. The same is on the **phone remote** (an OBS section; Camera permission, and the stream switch for OBS's stream and recording), in **macros** (an OBS step with the scene, suggested from OBS's own list) and in the **Control API**: `do/obs/source-toggle`, `do/obs/scene/<scene>`, `do/obs/preview/<scene>`, `do/obs/transition`, `do/obs/start-streaming`… The browser-source card's OBS steps start with "turn on OBS control and press Add CueDeck to this scene". Code: `src/shared/obs.ts` (rules, messages, the sign-in hash, the status) and `src/main/obs.ts` (one connection with request ids, timeouts and size limits; only the address in settings).
- **vMix and OBS in the Companion module**: actions (vMix: overlay, preview, program, cut, fade, fade to black, stream, recording; OBS: the source, a scene on program or preview, transition, stream, recording), feedbacks (vMix overlay, program, preview, fade to black, streaming, recording; OBS source showing, a scene on program or in preview, streaming, recording), variables (`vmix_program`, `vmix_preview`, `obs_program`, `obs_preview`) and presets (OBS scenes red on program, green in preview). They appear once CueDeck reports that it is linked, because `/api/v1/status` now carries `vmix` and `obs` (only when they are on). Bitfocus's `companion-module-check` passes, prettier finds nothing to change, and `yarn package` builds; the module version stays 1.0.0 until Bitfocus has published it.
- Help: new topic "OBS: control it from CueDeck"; the Companion module's HELP page lists the vMix and OBS buttons.
- Tests: `tests/round59.test.ts` (settings, the sign-in hash, messages, scene order, requests, errors; a stand-in OBS WebSocket server `tests/fixtures/obsStandIn.mjs` with a password: wrong and missing passwords, adding the source and reusing it, toggling, scenes, Studio Mode, the stream switch, reconnecting, test connection; phones, Control API, macros, the phone layout and the status for Stream Deck) and `tests/round59companion.test.ts` (every vMix and OBS button sends an address CueDeck accepts; feedbacks, variables, choices and presets with and without vMix or OBS).

Checked here (Linux): type check, unit tests (1,194), the build and the end-to-end suite (8 of 8 at the first run). In the real app with a fresh profile, against the stand-in OBS: a wrong password refused and the right one connected; CueDeck added to the scene on program as a Browser source at 1920 × 1080 and toggled off and on; scenes switched; in Studio Mode a click set the preview, Transition swapped them and a double-click put a scene on program (this run found that the second click of a double-click was ignored while the first was still being sent, now fixed); the connection dropped and came back by itself; a macro with an OBS step; the phone's OBS section switched a scene, and starting OBS's stream from the phone without the stream switch was refused (403); and `do/obs/scene/…` over the Control API, with `status.obs` showing the new scene. Not checked: a real OBS (CueDeck and the stand-in were both written from memory of obs-websocket 5's published protocol, without checking its documentation or a real OBS in this round), the module inside a real Companion, and Windows or macOS.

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
