# What CueDeck does not have yet (checked against the code)

_Last reviewed in Round 59 (December 2026)._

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
11. ~~A second audience output.~~ Done (Screen 2, with three looks). **NDI/Syphon output** is still absent (needs the proprietary NDI SDK, a native library). Round 52 added a **Control API** for Stream Deck / Companion and a **backup recording with the stream**; Round 54 added **live button feedback** (WebSocket and event stream) and a **Companion module** (`tools/companion-module`). Round 57 made the module ready for Bitfocus (their template, checks pass, `docs/COMPANION-PUBLISHING.md`); it is in Companion's own list only once Bitfocus creates the repository and approves the version.
12. ~~Timeline cues and DMX.~~ Done in Round 56 (timeline cues per service item, recorded or typed; DMX scenes over Art-Net or sACN from macros). MIDI triggers, macros and slide cues were already done.
13. ~~A canvas editor for presentations.~~ Done (drag, resize, arrow-key nudging and typing on the slide).
14. ~~**Integrations** with Planning Center~~ Done in Round 55 (Planning Center Services import, Pro). Other church-management software is still absent: Elvanto's API could not be checked from here, and ChurchSuite has no public service-plan API, so neither was built on guesses.

**Streaming and video**
15. ~~Mixing sound for the stream.~~ Done in Round 55 (microphone or desk, video sound and background music, each with a level and mute; a level meter and a silence warning).
16. ~~More than one stream destination, SRT.~~ Done (up to four destinations at once, RTMP/RTMPS/SRT), ~~scheduled streams~~ and ~~viewer chat (YouTube, Twitch)~~ done. ~~Facebook chat and viewer counts~~ done in Round 56 (YouTube and Facebook counts). ~~Twitch viewer counts~~ done in Round 57 (with the church's own Twitch app). (The hosted-service side of Resi is not something an app can replace.)
17. **Camera extras:** ~~switching between several cameras~~, ~~PTZ control~~ (VISCA over IP and USB), ~~chroma key~~ and ~~camera in the operator's live preview~~ are done. ~~Camera sound~~ is done (Round 56). ~~A camera layout inside a Look~~ is done (Round 57). Name graphics are covered by lower-third props.

## Not testable away from your equipment (unproven until you run `docs/hardware-checklist.md`)
The hidden window that draws frames for ffmpeg (including the camera inside it), the audio-bin player, Windows audio-device listing, the folder picker, projectors and TVs, Stream Deck and PTZ cameras. (Encrypted key storage on Windows is checked by the Round 53 smoke test in CI, and the operator and audience windows by the Round 54 end-to-end tests.)

**Licensing and content (Round 56)**
18. ~~Bundled public-domain Bibles.~~ Done (KJV, ASV, RVR 1909, LSG 1910 and WEB install without internet).
19. ~~An online licence server.~~ Built (`tools/license-server`, activation keys, online seat release); it needs hosting and the shop's webhook, and the app's server address is empty until then. Round 57 added the deployment guide (`tools/license-server/README.md`, systemd and Caddy files) and `tools/license.mjs purchase`.
20. ~~A plan list for the website.~~ Done (Round 57: `npm run website:plans` writes `docs/website/cuedeck-plans.{json,md,html}` from the features the app checks).

**Design and show control (Round 58)**
21. ~~A countdown designer.~~ Done (Pro: own designs with text, timer, shape and progress boxes; five starters).
22. ~~Names for the screens.~~ Done (own names in the editors, the top bar and, with Identify, on the screen itself).
23. ~~vMix control.~~ Done over vMix's Web API (add CueDeck as an input; overlay, cut, fade, fade to black, stream and recording from the app, phone, macros and the Control API). Written from vMix's published API without a real vMix here: try it with `docs/hardware-checklist.md` before relying on it. **OBS control** (OBS WebSocket: switch scenes, start OBS's stream) is still absent; OBS takes CueDeck as a Browser source only.

**Switchers (Round 59)**
24. ~~OBS control.~~ Done over obs-websocket 5 (OBS 28+): scenes, Studio Mode preview and transition, the CueDeck source on/off, add CueDeck to a scene, OBS's stream and recording, from the app, phone, macros and the Control API. Tested against a stand-in that follows the published protocol, not a real OBS.
25. ~~vMix and OBS in the Companion module.~~ Done (actions, feedbacks, variables and presets that appear once CueDeck is linked; `companion-module-check` passes).

**Countdowns and OBS (Round 60)**
26. ~~Animation in the Countdown designer.~~ Done (per box: an entrance with delay and length, a loop or per-second movement, a last-ten-seconds alert for timer boxes; Replay and Last seconds in the preview).
27. ~~Customising the built-in countdowns.~~ Done (a built-in design, with its animation, colours and words, as the background of a design of your own: more text boxes, shapes, progress, darkening, its digits hidden for a timer box of your own).
28. ~~OBS events.~~ Done (CueDeck subscribes to scene, input, output, scene item and Studio Mode events and reads OBS at once; the regular read is now every 5 s as a safety net). The event names and subscription bits are from memory of obs-websocket 5, like the rest of the OBS protocol: check them against a real OBS.

**Countdowns (Round 61)**
29. ~~Words that change during the countdown.~~ Done (each box can show for a window of time left; a "Changing message" starter).
30. ~~Sharing countdown designs.~~ Done (`.cdcountdown` files with the background picture or video inside, up to 40 MB; checked on import like settings, with new ids; motion loops made on one computer and missing fonts fall back, with a note).

**Round 62**
31. ~~Motion backgrounds in exported countdown designs.~~ Done (an own motion design travels inside the `.cdcountdown` file, and so does an imported SVG or GIF loop, up to 40 MB, added to the media library on import; a built-in base needs nothing).
32. ~~Companion v1.1.0 prepared.~~ Done (version 1.1.0 with the vMix/OBS buttons, built and checked; `cuedeck-module-repo-1.1.0.zip` holds tags v1.0.0 and v1.1.0). Submitting it is an owner step, after v1.0.0 is approved.

## Next candidates (Round 62 review)
- Try vMix and OBS control against a real vMix and a real OBS 28+ (with and without passwords), and note the versions; include a scene switched in OBS itself, which should light up in CueDeck within a moment.
- Countdown designs: export several designs at once as one pack, and let a font file travel with a design when its licence allows (today fonts travel by name only).
- Imported video loops (and loop files over 40 MB) in countdown designs: let them travel too, perhaps shrunk on export.
- Owner steps: ask Bitfocus for the module repository, push both tags, submit v1.0.0 and then v1.1.0 (`docs/COMPANION-PUBLISHING.md`); deploy the licence server, connect the shop's webhook and set `LICENSE_SERVER` (`tools/license-server/README.md`).
- Decide whether viewer chat and viewer counts stay in Free (the code has never gated them; the website list follows the code).
- Elvanto import once its API can be checked against a real account.
- NDI output (needs the proprietary NDI SDK, excluded for now).
