# What CueDeck does not have yet (checked against the code)

_Last reviewed in Round 54 (December 2026)._

This was checked by searching the source, not from memory. "Absent" means nothing in the code does it.

## Built
Songs and lyrics, playlists/services (with service dates and templates), the live engine (black, clear, freeze, test pattern), media library, themes, Bible, presentations (with animation), stage display and overlays (timers, messages, props), macros and looks, audio bin, phone/tablet remote, OBS/vMix web pages, streaming, recording, camera input, system check, undo/redo, keyboard shortcuts, import/export of songs (OpenLyrics, native, plain text).

## Missing, most important first

**Safety of your data and your service**
1. ~~Backups that include media files, and a restore flow.~~ Done (Backup and restore).
2. ~~Session restore after a crash or power cut.~~ Done (recovery banner).
3. ~~Diagnostics in the app.~~ Done (Settings → General → Troubleshooting; the log rotates at 5 MB).
4. ~~Automatic updates.~~ Done (Round 28: from GitHub Releases; Round 53: signed builds only accept updates from the same publisher).
5. ~~Installer verification.~~ Done in CI (Round 53: every Windows build is installed, smoke-tested, uninstalled and tamper-tested on `windows-latest`; Round 54: end-to-end tests drive the real app on Windows and Linux). **Signing** is wired up but needs a certificate or an Azure Trusted Signing account (`docs/CODE-SIGNING.md`). The checks run once the repository is on GitHub.

**Content features**
6. ~~Copyright and CCLI display and reporting.~~ Done (song credits on screen, usage report with CSV export).
7. ~~Search across everything.~~ Done (songs, presentations, playlists, Bible references and media in the top bar).
8. ~~Importing from other programs.~~ PowerPoint, SongSelect (.txt, .usr), .pro6 and .pro song files (.pro words only; not yet tried with files saved by the original software) are done.
9. ~~Printing or exporting a service sheet.~~ Done (Run sheet PDF).
10. ~~Chord charts and sermon notes.~~ Done (chord charts and lyric sheets; sermon notes per service on the stage display, phone and PDF).

**Show control**
11. ~~A second audience output.~~ Done (Screen 2, with three looks). **NDI/Syphon output** is still absent (needs the proprietary NDI SDK, a native library). Round 52 added a **Control API** for Stream Deck / Companion and a **backup recording with the stream**; Round 54 added **live button feedback** (WebSocket and event stream) and a **Companion module** (`tools/companion-module`, not yet in Companion's module store).
12. **Timeline cues and DMX.** (MIDI triggers: done. Macros and slide cues exist.)
13. ~~A canvas editor for presentations.~~ Done (drag, resize, arrow-key nudging and typing on the slide).
14. **Integrations** with Planning Center or other church-management software.

**Streaming and video**
15. **Mixing sound for the stream.** The picture is sent from Shepherd; sound comes from an input you choose.
16. ~~More than one stream destination, SRT.~~ Done (up to four destinations at once, RTMP/RTMPS/SRT), ~~scheduled streams~~ and ~~viewer chat (YouTube, Twitch)~~ done. **Viewer analytics and Facebook chat** are still absent. (The hosted-service side of Resi is not something an app can replace.)
17. **Camera extras:** ~~switching between several cameras~~, ~~PTZ control~~ (VISCA over IP and USB), ~~chroma key~~ and ~~camera in the operator's live preview~~ are done. Still absent: camera sound, and putting a camera layout inside a Look (macros can set it). Name graphics are covered by lower-third props.

## Not testable away from your equipment (unproven until you run `docs/hardware-checklist.md`)
The hidden window that draws frames for ffmpeg (including the camera inside it), the audio-bin player, Windows audio-device listing, the folder picker, projectors and TVs, Stream Deck and PTZ cameras. (Encrypted key storage on Windows is checked by the Round 53 smoke test in CI, and the operator and audience windows by the Round 54 end-to-end tests.)

## Next candidates (Round 54 review)
- **Mixing sound for the stream** (item 15): microphone or desk feed with video sound and background music, with levels and mute.
- **Planning Center Services import** (item 14): the service order and songs from a church's plan.
- Facebook chat and viewer counts; camera sound; timeline cues and DMX; an online licence server; bundled public-domain Bibles.
- Publishing the Companion module through Bitfocus, so churches can add it from Companion's own list.
