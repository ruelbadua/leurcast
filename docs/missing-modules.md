# What LeurCast does not have yet (checked against the code)

_Entries marked Open were last reviewed in Round 223 (December 2026)._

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
23. ~~vMix control.~~ Done over vMix's Web API (add LeurCast as an input; overlay, cut, fade, fade to black, stream and recording from the app, phone, macros and the Control API). Written from vMix's published API without a real vMix here: try it with `docs/hardware-checklist.md` before relying on it. **OBS control** (OBS WebSocket: switch scenes, start OBS's stream) is still absent; OBS takes LeurCast as a Browser source only.

**Switchers (Round 59)**
24. ~~OBS control.~~ Done over obs-websocket 5 (OBS 28+): scenes, Studio Mode preview and transition, the LeurCast source on/off, add LeurCast to a scene, OBS's stream and recording, from the app, phone, macros and the Control API. Tested against a stand-in that follows the published protocol, not a real OBS.
25. ~~vMix and OBS in the Companion module.~~ Done (actions, feedbacks, variables and presets that appear once LeurCast is linked; `companion-module-check` passes).

**Countdowns and OBS (Round 60)**
26. ~~Animation in the Countdown designer.~~ Done (per box: an entrance with delay and length, a loop or per-second movement, a last-ten-seconds alert for timer boxes; Replay and Last seconds in the preview).
27. ~~Customising the built-in countdowns.~~ Done (a built-in design, with its animation, colours and words, as the background of a design of your own: more text boxes, shapes, progress, darkening, its digits hidden for a timer box of your own).
28. ~~OBS events.~~ Done (LeurCast subscribes to scene, input, output, scene item and Studio Mode events and reads OBS at once; the regular read is now every 5 s as a safety net). The event names and subscription bits are from memory of obs-websocket 5, like the rest of the OBS protocol: check them against a real OBS.

**Countdowns (Round 61)**
29. ~~Words that change during the countdown.~~ Done (each box can show for a window of time left; a "Changing message" starter).
30. ~~Sharing countdown designs.~~ Done (`.cdcountdown` files with the background picture or video inside, up to 40 MB; checked on import like settings, with new ids; motion loops made on one computer and missing fonts fall back, with a note).

**Round 62**
31. ~~Motion backgrounds in exported countdown designs.~~ Done (an own motion design travels inside the `.cdcountdown` file, and so does an imported SVG or GIF loop, up to 40 MB, added to the media library on import; a built-in base needs nothing).
32. ~~Companion v1.1.0 prepared.~~ Done (version 1.1.0 with the vMix/OBS buttons, built and checked; `cuedeck-module-repo-1.1.0.zip` holds tags v1.0.0 and v1.1.0). Submitting it is an owner step, after v1.0.0 is approved.

**Round 63**
33. ~~Several countdown designs in one file.~~ Done (Several… in the designer; a pack file holds up to 60 designs and 150 MB of pictures and loops; a damaged design in a pack is skipped with a note).
34. ~~Fonts in countdown design files.~~ Done for fonts LeurCast added from Google Fonts (open licences; added to the font library on import, and a still-missing font is looked for on Google Fonts). Fonts installed on the computer are deliberately not carried: their licences cannot be checked.
35. ~~Video loops in countdown design files.~~ Done (up to 40 MB each, checked as video on import). Shrinking a larger loop on export is not done.

**Round 64**
36. ~~Second Screen display in Settings › Screens.~~ Done (a third row under Audience and Stage, the same setting as the Second screen tab).
37. ~~Premium countdowns.~~ Done (12 photo designs through the template builder and 5 live canvas designs driven by the timer; colours, words, any length and Customise in the designer; Pro).
38. ~~Designer Name field follows the saved name.~~ Done.
39. ~~Shrinking a picture or loop over 40 MB on export.~~ Done (asks once; ffmpeg makes an MP4 or JPEG copy; the original is untouched).
40. ~~Own font files.~~ Done (TTF, OTF, WOFF, WOFF2 up to 5 MB, with a licence tick that decides whether it travels in design files).

**Round 65**
41. ~~Lighter mode for live countdowns.~~ Done (Settings › Screens › Live countdowns: Automatic, Full, Lighter at 30 fps with fewer sparks; Automatic turns light when frames stay under 40 fps). A soak test on a real projector PC is still to do.
42. ~~More colour control for live designs.~~ Done (Scene colour: the scene turned round the colour wheel, beside the two ring colours).
43. ~~Font name, weight and style read from the file.~~ Done (name and OS/2 tables of TTF, OTF, WOFF and WOFF2; the file-name guess is the fallback).
44. ~~Progress while a large loop is made smaller on export.~~ Done (ffmpeg `-progress`, a progress card in the operator window).

**Round 66**
45. ~~Scene colour for the photo designs, brightness for live scenes.~~ Done (Photo colour and Photo brightness on the photos only; Scene brightness beside Scene colour).
46. ~~Cancel a running export's smaller copy.~~ Done (Cancel on the progress card stops ffmpeg; that background is left out with a note).
47. ~~Font collections (.ttc/.otc).~~ Done (pick one font from the list; it is added as a font of its own).

**Round 67**
48. ~~Each sound to its own speakers.~~ Done (videos, audio files, camera, background music and preview each have their own output in Settings › Audio, with a test chime; audio files and camera start as "Same as videos").
49. ~~Text, photos and videos straight to the live screen.~~ Done (Quick show beside Black screen: type words or pick a photo or video and it is live at once; recent items shown again in one click).
50. ~~Several fonts from one collection at once.~~ Done (tick the fonts wanted, or Tick all).
51. ~~Colour for the original drawn Scenes.~~ Done (Scene colour and brightness over the whole picture except the digits and words).

**Round 68**
52. ~~Quick show: lower third and text size.~~ Done (Full screen or Lower third, Small to Huge, Scroll across for a ticker, Hide lower third).
53. ~~Quick show from the phone remote.~~ Done for words (Full screen on the audience); photos from the phone are a next candidate.
54. ~~Check how the computer handles speed and quality.~~ Done (Settings › Application › Performance › Speed and quality check: five tests at the output size, ratings, advice with apply buttons).

**Round 69**
55. ~~Put the second screen back in full screen did nothing.~~ Fixed (it fills a free display, or the main display with a warning when the others are in use; leaving full screen puts the window back).
56. ~~Automatic backups.~~ Done (daily or weekly into a folder, newest 10 kept, media optional, Back up now, restore from the list).
57. ~~Storage cleanup of unused internal files after 30 days.~~ Done (slide pictures, deleted media and stray files unused for 30 days; library files never removed; Clean up now).
58. ~~Phone quick text keeps line breaks.~~ Done (up to six lines on full screen).
59. ~~Quick show a photo from the phone.~~ Done (A photo… lists the library's photos with thumbnails; tap to show). Videos from the phone are still a candidate.

**Round 70**
60. ~~Quick show a video from the phone.~~ Done (A photo or video… lists videos with a play badge; a tap plays it with its sound).
61. ~~Disk use in Storage cleanup.~~ Done (a bar by kind and the free space).
62. ~~Backups to a cloud-synced folder.~~ Done (OneDrive, Google Drive, Dropbox and iCloud Drive found on the computer are offered with one click).
63. ~~A display unplugged while the second screen is full screen.~~ Done (it becomes a window on the main display with a note, never full screen over the operator; it goes back when the display returns).

**Round 71**
64. ~~Video posters for the phone picker.~~ Done (made once with ffmpeg when a video has none, and kept in the library).
65. ~~Pause or stop a video from the phone.~~ Done (Video on the screen under Output: 10 s back, play/pause, stop).

**Round 72**
66. ~~The video's name instead of "Nothing live" on the phone.~~ Done (live picture, title, Stage line and a Video badge, until the video is stopped).
67. ~~Volume for the screen video on the phone.~~ Done (sound on/off button and a slider; the card is kept while the slider is held).

**Round 73**
68. ~~Video position on the phone.~~ Done (a slider; drag or tap to jump).
69. ~~Tell the operator who changed the video.~~ Done (a short note with the person's name, the main PIN or the Control API).
70. ~~Phone roles and the screen video.~~ Done (Screen or Announce may control it, so a Stage Manager can stop a video it started; Presenter and Band cannot; Black still needs Screen).

**Round 74**
71. ~~Bug: a phone announcement stayed on the phone remote picture.~~ Fixed (expired messages leave the state at their time and every output is pushed).
72. ~~Take down what Announce on screen put up.~~ Done (Take it down on the phone, Announce permission).
73. ~~Notes covering the media bar.~~ Done (toasts sit above it).

**Round 167**
308. ~~Loop videos for the CSS-animated loop (Event Motion, 64 s) and the long one (Worship Sunrise, retimed to 240 s).~~ All 22 built-in loops can now have a video. **By design**: the Sunrise timing changes six layers' speed (−25 % to +8 %); kept unless the user wants the old timings.
309. ~~Loop videos started with a dark frame (a flash once per loop on screens and the stream) since Round 163.~~ Fixed; the videos are made again by themselves.
310. ~~"Loop on stream: video / drawn" on Settings › Performance.~~ Checked in a live stream here. **By design**: an own design with own colours or speed on a slide and no matching video stays drawn (the line says so).
311. ~~A 10-minute own-size recording with a microphone switch, measured here.~~ **Church PC list**: repeat on the church PC (Windows, dshow) with the checklist in `docs/performance-round167.md`.

**Round 166**
302. ~~A recording with its own size uses the stopped microphone again by itself when it is listed and opens (every 5 s; 15 s after a failed try; ended by choosing another or stopping).~~ **Church PC list**: unit-tested with the Windows (dshow) error texts; a real unplug cannot be shown with PulseAudio here. Unplug and replug a USB microphone during a short own-size recording on the church PC.
303. ~~Made motion loop videos are listed when LeurCast opens (before: only when the maker started, 90 s later), so screens and the stream play them at once.~~
304. ~~Settings page list fits the dialog's height (rows share it, 30–46 px).~~ **By design**: on a window shorter than about 560 px the list scrolls again (12 rows of 30 px).
305. ~~Tour card always inside the window (measured; below, above, beside or over the highlighted area).~~
306. ~~Help & Shortcuts button: the angel picture, dark and light versions following the window style; holds still with reduced motion.~~
307. ~~Songs › Background… (selected bar): offers to cover slides with their own background, starts on the current background, saves waiting edits first, honest note after Apply.~~ The service order's Background… (for one service) already covers every slide of the song and is unchanged.

298. ~~The stream page (built-in stream, OBS / vMix page) plays the made loop videos: built-in loops and own designs with a video of their current look; drawn until the video plays, then a 0.6 s fade at the same point; drawing again if the video fails.~~ **Church PC list**: measured here (Linux, software drawing); check the CPU on the church PC under Settings › System while streaming a loop.
299. ~~A recording with its own size and quality switches microphone while it runs (a new part, joined at stop without re-encoding); a lost microphone goes on with the backup.~~ **Church PC list**: tested here with PulseAudio; on Windows (dshow) try a switch during a short own-size recording on the church PC. The joined file is written after Stop, so a very long recording needs a few seconds more to finish.
300. ~~Countdown designs on the stream page (their own frame) ask for the loop videos the same way.~~ Checked in a live stream in Round 166 (plain countdown and an own design on a motion loop both play the video).
301. ~~A recording's microphone does not come back by itself when an unplugged device is plugged in again.~~ Done in Round 166 (C1).

**Round 164**
292. ~~A sound device that stops during a stream or recording no longer ends it: the backup microphone (or none) is used, and the device is used again by itself when it is listed and opens.~~ **Church PC list**: tested with the encoder's real error texts in unit tests and with PulseAudio here (which moves a recording to another source instead of failing); check by unplugging the USB microphone on the church PC during a test stream.
293. ~~Listen to a sound input for 8 seconds with a level meter before choosing it, without touching the stream.~~ **By design**: on Windows, an input that only one program may use at a time cannot be listened to while the stream uses it (it is left out of the list then).
294. ~~The video's sound while no audience screen is open (operator window plays the sound only at LeurCast's time, on the videos' output). Closes the open part of 283.~~ **Church PC list**: checked in the real app here without speakers; listen on the church PC.
295. ~~Motion loop videos: fade in at the same point when one becomes ready while its loop is on screen; own designs (own video, or the built-in video played faster); loops up to 4 minutes; a small copy for the operator's monitors.~~ **By design**: slower own designs whose timing is not whole frames stay drawn. The stream page plays the videos since Round 165 (item 296).
296. ~~The stream page playing loop videos (A5 in the Round 164 plan).~~ Done in Round 165.
297. ~~A recording with its own size and quality switching microphone while it runs (B3 in the Round 164 plan).~~ Done in Round 165.

**Round 163**
288. ~~Screen name popup with the LeurCast logo on the audience, stage and second screen, 2.5 seconds, fades out by itself.~~
289. ~~Microphone / sound input picker on the main screen (Mic button) and in Settings › Audio and Streaming, one setting; inputs listed on Windows and Linux; listed again when devices change.~~ **Open**: macOS lists no inputs (the name can be typed); levels still live in Streaming › Sound mixer.
290. ~~Changing the microphone while streaming or recording (encoder sound restart, previous input back when the new one cannot be opened).~~ **Church PC list**: a recording with its own size can switch too since item 299; tested with virtual microphones here, check with the church's USB/desk input.
291. ~~Built-in SVG motion loops drawn once into seamless videos for the screens (16 of 22).~~ **Closed in Round 223**: the six other loops, the previews and the stream page followed in Rounds 164, 165 and 167 (items 295, 296, 308). The frame rate on a real graphics card is in the church PC list.

**Round 162**
283. ~~Playback survives closing, crashing or disconnecting the audience screen or the stage display; reopened screens carry on at the current time.~~ ~~Done in Round 164 (item 294).
284. ~~Drawn countdowns: blur on moving dots drawn ahead of time, still blurred parts drawn once; live countdown digit blur on its own small canvas.~~ **Church PC list**: check the frame rates on the church PC.
285. ~~Automatic performance governor with hysteresis (operator window only), with status on Settings › Performance.~~
286. ~~Per-window processor and memory breakdown on the System page.~~
287. Pre-rendered video for designs that stay slow (the full-screen grain layer, the SVG motion loops). **Closed in Round 223**: the built-in loops have their videos (items 291, 295, 308).

**Round 161**
278. ~~Video decoded at full size once (preview copies for the Live monitor, previews and stage display).~~ **Church PC list**: measured without a graphics card; check on the church PC.
279. ~~A covered or black slide rests (SVG loops, CSS loops, background video).~~
280. ~~Speed check names the cause of dropped frames (graphics card or processor decode, a video playing at the same time).~~
281. Pre-rendered video versions of the built-in SVG loops (decoded by the graphics card). **Closed in Round 223**: done since Round 163 (item 291) and complete since Round 167 (item 308).
282. Side-by-side comparison with G-Presenter / EasyWorship on the church PC, and a 2-hour soak test. **Church PC list**: needs Windows and the real hardware.

**Round 160**
273. ~~Built-in moving backgrounds as stills in desk and phone remote previews~~ (root cause of the black Light Ribbon card: a 1.9 MB animated SVG per card).
274. ~~Web page pictures in previews~~ (kept by the main computer when the page is live, from the shared screen picture; Canva, Vimeo, any site). **Church PC list**: Canva and Vimeo tested with the real pages blocked here; the kept picture was shown from the live screen.
275. ~~Technician desk keeps phone and tablet screens on~~ (Wake Lock on https, silent video on http; status pill; let go on sign-out or leaving). **Church PC list**: not tried on real phones or tablets.
276. ~~Countdown time on the phone remote's live card.~~
277. ~~Per-channel sound meters on the desk.~~ Done: the microphone in Round 174; video, music and camera sound in Round 175.

**Round 159**
269. ~~Stream sound box on the desk~~: levels and On / Off for microphone, video, music and camera sound (same settings as the Streaming page); the main computer's sound device from its own list, changed only off air. **Church PC list**: try the list on Windows with real microphones.
270. ~~Countdown time on the desk's live card.~~
271. ~~Vimeo pictures in desk and phone remote previews~~ (Vimeo's oEmbed answer, i.vimeocdn.com pictures only). **Church PC list**: tested with mocked answers only.
272. Real iPhone / Android tablet test of full screen, double-tap and Home Screen: **open** (cannot be done here).

**Round 158**
262. ~~Desk Next / Previous stuck on web, countdown and video slides~~: the desk always moves LeurCast slides (move); countdown and video items are where Next / Previous carry on from; a Web page box turns the page's own slides.
263. ~~Back to … on the desk~~ (the operator's own button, same title, only while it shows).
264. ~~Desk slide previews~~ with the phone remote's thumbnail code (backgrounds, motion loops, objects, video posters, YouTube pictures, site cards, countdowns).
265. ~~Bible double-click / double-tap to send~~; "Prev" on phones.
266. ~~Audio and video times on one line.~~
267. ~~Double-tap full screen on phones and tablets~~ (the phone remote's code) with a Full screen button. **Church PC list**: try on a real iPhone and Android tablet.
268. ~~Microphone choice from the desk~~ Done in Round 174 for the main PC's stream microphone (**open** for OBS on a streaming PC). Before: possible for the main PC's stream microphone (list on the main PC, short encoder restart on air) and for OBS on a streaming PC; not built yet.

**Round 157**
256. ~~Layout check on the phone remote and stage display~~ (suggested, asked for): six remote sizes, five stage sizes, long title and long unbroken word. Fixed: long titles could not go live (label limit 120 → 200), one long word widened the remote page so tabs could not be tapped, chat chips off screen, Bible bar covering Search sideways, small sideways picture labels over the lyrics.
257. ~~Reconnecting banner, keeping the last picture~~ (phone remote and desk); fixed the desk staying on Reconnecting for ever after being signed out while away.
258. ~~Hold to confirm on phones~~ for Start stream, Stop stream and Blank (phone remote on touch screens, desk in its phone layout).
259. ~~Desk on the Home Screen~~ (own web app file, iPhone tags, how-to on the sign-in card). **Church PC list**: try on a real iPhone and Android phone.
260. ~~Lighter remote sync~~: whole state on connect and every minute, otherwise only the parts that changed; desk extras at most once a second when nothing else changes (17% of the bytes in the test; idle desk 6.5 KB instead of 16.6 KB per 10 s).
261. Round 150 items (per-step scene transitions, Equal layout, Streaming layout button) were already done; re-checked in the real app.

**Round 156**
252. ~~Technician desk on phones~~ (user request): automatic phone/tablet/desktop layout, bottom tab bar with More, live bar, sideways layout, tablet top bar without sideways scrolling. Checked on 8 device sizes × 10 sections.
253. ~~Coloured desk icons in light and dark~~ (user request): seven tones by function, light/dark palettes, theme switch.
255. ~~Desk Audio lists running past the card with long names~~ (user report with screenshot): shrinkable grid columns, search box, two-line names; the device check now measures against each card and seeds long names.
254. **Church PC list**: check on a real phone in the hand (Safari and Chrome); the checks here use the browser's device profiles.

**Round 155**
248. ~~Settings: Performance and What’s New as pages of their own~~ (user request): own SECTIONS entries with icons, Application keeps general settings; the meter and the top bar open the new pages. Checked in the real app.
249. ~~Technician desk: icons on every button; Actions, Stage, Flow, Slides, Bible, Chat~~ (user request): ten sections in two groups, a live rail, permission-gated, server-checked; checked in the real app beside a browser (desk → main 77–95 ms, main → desk 130–273 ms, chat ~170 ms, Bible to output).
250. ~~Remote clients' cost on the main computer, measured~~: 0–20 clients, slides only, with screen pictures, and with a motion loop + camera + recording. Optimized: one JSON per push, desk extras once per tick, chat on change (no 2 s polling), one screen capture at a time and at most ~2 a second.
251. **Church PC list**: measured here under xvfb with software drawing; check on the church PC with real phones and a desk (Settings › Performance shows the processor while they are connected). The phones' screen picture is still captured on the main computer while a web page or camera is live; a picture from a streaming computer is not offered.

**Round 154**
244. ~~Remote media technician desk~~ (user request): a browser page on the phone remote's server (`/desk`), operator approval per computer (only a hash of each computer's secret is kept), removal and off sign out at once, the phone remote's roles and lock-out, no slide controls, operator notes for desk changes. Tested with a desk browser and the operator at once (pairing, wrong code, camera and layout switch, transition, sync in 110–160 ms, remove, refuse, off).
245. ~~Hardware detection and recommendation~~ (user request): background detection after start, profiles from measurement (High only after the speed check), bottlenecks with fixes, a System information dashboard; applying never changes the cameras and waits while live. Checked in the real app here (no graphics card: shown as not available; nvenc and qsv tested and failed).
246. **Church PC list**: Windows-only parts (PowerShell CIM query, typeperf graphics counters, nvidia-smi, registry graphics memory) are tested on sample output only. Check them on the church PC and the Windows CI.
247. The desk shows the stream's own picture since Round 175 (a still about every 2 seconds). A library motion loop can be put on the audience screen from the desk since Round 228. **Done.**

**Round 153**
242. ~~Stream bar transition row off the screen~~ (user screenshot): the label is gone, the effect list carries the name, and the length list is narrow. Checked at three window widths.
243. **Open**: on the Windows runner the tour stayed open after "Skip tour", which failed 7 end-to-end steps. It could not be reproduced on Linux. The test now saves diagnostics (`tour-still-open.txt` and a screenshot, uploaded with the Windows reports) and closes the tour with Escape. Find the cause from the next run.

**Round 152**
238. ~~Saved camera layouts and saved transitions in macros~~ (237): macro steps `cameraPreset` (target stream, projector or both) and `streamTransition`. If the saved item is missing, that step is skipped with a warning. Tested, and run in the real app.
239. ~~Equal with two cameras~~ (237): `CameraScene.second` (a named camera) takes the slides' picture on the stream page (`#cam2`) and in the audience window. The slides stay there until it plays, or if it fails, stalls or is the camera already in use. It is gated by the two-camera check (setting `twoCameraCheck`, verdict ok, warn or bad). Tested with Chromium fake cameras only; **not yet measured on the church PC or with real cameras.**
240. ~~Live picture of the draft layout~~ (237): the Streaming layout draft monitor, with a diagram toggle. Checked in the real app.
241. **Possible next**: saved camera layouts in pre-service scene steps; the two-camera check run from the phone; a second camera in other layouts (side by side).

**Round 151**
235. ~~Transition presets~~ (234): named transitions (three ready), picked from the stream bar and scene steps as a copy, managed in Streaming layout. Tested and checked in the real app.
236. ~~Camera layout presets~~ (234): the whole camera layout saved by name; Streaming layout (save, load, replace), camera strip (stream, projector or both), phone remote, Control API `/do/camera-preset/<id>[/screen|/both]`. Tested and checked in the real app (not on a real phone).
237. **Still open from 234**: Equal with two cameras (after measuring CPU on the church PC); a live-drawn draft monitor for the stream. Possible next: saved camera layouts in macros and in scene steps.

**Round 150**
230. ~~A transition per scene step~~ (left open in 227): each step chooses its own transition and length, or the stream's; a presentation step uses it into each slide. Tested (engine, page) and measured on the stream page.
231. ~~Side by side leaves black bars around a 16:9 video~~ (the user's OBS picture): new layout **Equal**, two 16:9 boxes of the same size on a background (colour, blend, picture, video, motion loop), with size, gap, up/down and side. Stream and audience screen. Measured on the stream page.
232. ~~A workspace for the stream~~: **Streaming layout** next to Stage layout. Camera on the stream with presets, preview and Apply; the stream bar; stream layouts; scenes. Changes only the stream. Checked in the real app.
233. ~~Copy a scene~~: Copy next to Delete.
234. **Closed in Round 223**: transition presets, camera layout presets and Equal with two cameras are done (items 235, 236, 239). What is left, a live-drawn draft monitor, is in item 237.

**Round 149**
223. ~~A pre-service scene stopping in the middle of its first video~~: End Live (button, shortcut, clicker) ended a running scene with the stream's own content. It now leaves the scene playing and says so in the log; Stop scene and Follow audience still end it. Tested.
224. ~~The log naming the video before when a scene moves to its next video~~: left out; the next line names the new video.
225. ~~Short picture waits when a scene's next video starts~~: the next video is loaded in advance and the old picture stays until the new one shows. Measured on the stream page (no black between videos).
226. ~~The stream picture 0.7–1.1 s behind its sound after main-thread stops~~: the sound catches up gaps up to 10 s; longer gaps are skipped by sound and picture together. Tested.
227. ~~Transitions on the stream~~: Crossfade, Move, Fade through black, Cut, Slide, Wipe, Zoom, 250 ms–3 s, for camera layouts, camera/slides, cameras, videos, scenes and layouts. Measured on the stream page. A transition **per scene step** (instead of one for the stream) is **open** if needed.
228. ~~Phone remote on 5 GHz-only Wi-Fi~~ (cause outside LeurCast: the router's 5 GHz network): the connection check shows the Wi-Fi band and gives per-band advice; network changes are logged with the new link and re-checked. **Not tested on real Wi-Fi here.**
229. ~~Camera open failures hidden in the log, camera frame rate unknown~~: fallback to the camera's default mode, a pause before reopening, counted log lines, the real frame rate in the log. **Not tested on other camera hardware here.**

**Round 148**
219. ~~Video on the OBS/vMix feed and the stream stuttering (0, 2, 0, 2 pictures)~~: a second paint of the same moment no longer counts as a new picture. Measured on the feed.
220. ~~The OBS/vMix feed stopping 0.8 s every 20 s while a video plays~~: the lip sync check's comparison runs in slices. Measured on the feed.
221. ~~A layout chosen by a pre-service scene~~ (item 218): while it plays and when it ends. Not at a step inside a scene (one layout per scene). **Closed in Round 223** unless someone asks for it.
222. ~~The bar monitor does not show the layout~~ (item 215): it does, also while following the audience screen (the slide still there).

**Round 147**
216. ~~Several saved stream layouts~~ (item 214): named layouts, switched from the stream bar, the phone remote, the Control API and Companion 1.5.0. Checked on the feed.
217. ~~The camera behind the countdown on the stream~~ (items 210 and 212): opened by the stream page with the stream camera's own code; checked on the feed with a test camera. **Church PC list**: not tried with a real USB camera that only one program may open at a time (Windows); the stream then shows the countdown's colour.
218. ~~A layout cannot switch by itself~~: a pre-service scene sets one while it plays and another when it ends (Round 148).

**Round 146**
212. ~~Countdown designs on the stream page~~ (item 210): built-in, premium, live and your own designs, drawn by the app's own countdown code in a frame. A camera behind the countdown: ~~not drawn on the stream~~ drawn since Round 147.
213. ~~A stream background layer and a stream layout document~~ (item 202): background, the program in a box, logo and words layers; on the stream page only. Checked on the feed.
214. ~~The stream layout is one layout.~~ Several saved layouts, switched from anywhere, in Round 147.
215. ~~A layout's background and layers are not shown in the stream bar's monitor~~: shown since Round 148.

**Round 145**
208. ~~The countdown screen never reached the stream (the stream page, the OBS audience page and the recording drew only the slide under it).~~ Drawn there now in its plain look; checked on the feed.
209. ~~Pre-service scenes.~~ Countdown, library videos and presentation slides in turn on the stream only; Play / Stop in the stream bar, the phone, the Control API and Companion 1.4.0; optional hand-back to the audience screen at zero. Checked on the feed with the audience window unchanged.
210. ~~Countdown designs (built-in, premium, your own)~~ drawn on the stream page in Round 146; a camera behind the countdown is still not drawn there. **Closed in Round 223**: the camera behind the countdown is drawn since Round 147 (item 217).
211. ~~A scene item for a single picture or motion loop, and a promo video that loops a set number of times.~~ Done in Round 174.

**Round 144**
206. ~~The stream's own content from the phone remote, the Control API and Companion.~~ Phone card and Stream only in Slides (Screen permission), `stream-content/*` and `stream-send/<id>`, `streamContent` in the status, Companion module 1.3.0. Checked against the running app.
207. A phone's Stream only tap on a web page slide is refused in LeurCast with a toast; the phone itself only sees that the request was sent. **Done in Round 174** (the slide is marked, a tap says why). Before: tell the phone why (the outline would need to say which slides can go to the stream).

**Round 143**
205. ~~Videos on the stream alone, in step with their sound.~~ Measured flash-to-beep on the feed: the same as the audience path within one frame (median 17 ms against 22 ms in the third run). Play / pause, from the start, loop, ends by itself; length read from the file when the library has none.

**Round 142**
199. ~~The stream cannot show anything but what the audience screen shows.~~ Send to stream / Follow audience (a second live state in main, drawn only by the stream page: the stream, the feed for OBS and vMix and the recording). Checked in the real app with the audience window and a feed reader.
200. ~~Stream-only graphics.~~ Props have Show on (both, audience screen only, stream only).
201. ~~Videos on the stream alone.~~ Round 143: a clock kept in main drives the stream page's picture and LeurCast's own decoding of the sound (the Round 132 path). Web pages on the stream alone stay **open** (they are a picture of the audience window).
202. ~~Pre-service scenes~~ (Round 145) ~~and Send to stream / Follow audience on the phone remote and in Companion~~ (Round 144). ~~A stream background layer~~ (Round 146).
203. ~~Announcement loops (slideshow props) are not drawn on the stream page.~~ Done in Round 173.
204. ~~Log: "maxPaintGapMs" counted a still slide as a gap; a feed reader that fell behind was told to raise Network Buffering.~~ Fixed (Round 142 log review: the recording was clean; the 302 dropped frames were OBS closing its Media Source).

**Round 141**
194. ~~Camera glitches while switching.~~ The stream page closed the camera on Slides and reopened it on Camera (slow on Windows; another program can take it in between), and both the stream page and the audience screen closed the old camera before the new one opened (a gap of 0.97 s on the audience screen, measured with a slow camera). The camera is now kept warm on the stream page for 15 minutes when the projector does not need it, and a switch keeps the old picture until the new one is ready. A device change no longer reopens a working camera.
195. ~~The microphone comes before the lips.~~ New: Microphone delay (lip sync), 0–1000 ms, on the audio device's branch only (adelay after the device clock); tested with real ffmpeg (a click comes out 200 ms later, LeurCast's own sound unchanged).
196. Recording length of 26,113 minutes. Not reproduced: an ~8 s program recording made here plays as 7.5 s, and a stream with an audio clock 18 days ahead still made a correct file. Every recording is now read back after saving and its real length logged, with a warning when it is wrong. **Open**: need the user's file details or log line.
197. ~~Feed lag.~~ Measured here: 0.42–0.53 s from a slide change to a decoded picture at an OBS-like reader, with no gap over 71 ms at 30 fps. The drops and freezes on YouTube match OBS's "Encoding overloaded" (18/30 fps in the user's screenshot), so the OBS steps now say how to fix that (from memory of OBS).
198. ~~Independent streaming layout and content.~~ Steps 1 and 2 built in Round 142 (items 199, 200); the rest is items 201–203.

**Round 140**
189. ~~Camera stays on the audience screen with the bar saying Slides.~~ The bar showed only the stream's layout; a projector camera set elsewhere stayed on unseen. It now shows both outputs, marks the hidden camera with a Camera off button, and each layout change is logged.
190. ~~OBS gets the audience display?~~ Checked: the feed is the stream page drawn by its own process and follows only the stream's camera setting (real app, fake camera, 6 cases).
191. ~~Camera missing in OBS.~~ The camera was held by OBS's own Video Capture Device ("Device in use"); LeurCast now tells the operator what to do. OBS's Media source on top of the list also covers sources below it.
192. ~~Round 139's frame clock steps.~~ Taken out: in the field they left the picture up to 2.8 s off its sound; here, after encoder hold-ups, lip sync stayed within −74…+140 ms without them (−489…+433 ms with them).
193. Open: the user's projector camera setting: the log has no camera lines before this round, so where it came from is not known. The new log lines will show it.

**Round 139**
185. ~~OBS feed freezing and jumping.~~ (Taken back out in Round 140, item 192.) With the encoder's sound late (an audio device), the feed sent 110-140 repeated frames of every 150. While the feed runs alone, the frame clock moves its timeline later in 0.2 s steps (`FrameClock.forgive`, 'G' message) instead; 0 repeats measured with the sound 2 s late (76-82% before). The stream to destinations is unchanged.
186. ~~Lip sync check competing with the audience screen.~~ While the feed runs alone its decoders run at the lowest priority, and two failed checks in a row wait 60 s.
187. **Round 175**: LeurCast now logs its own memory and processor use per window during a stream, feed or recording, so a report from the church PC says what Task Manager was needed for. **Round 174**: a long run with a video, slides, a loop and the feed stays level here (`docs/performance-round174.md`); on Mac and Linux a sound decoder was left behind per video (fixed). Still open: the Windows figure (Round 140: the camera adds to it per output; see README). 1.6-1.8 GB measured here with the feed read (steady over 6 minutes); the user's 2.3 GB on Windows with QSV and a camera is not explained process by process. Needs Task Manager's per-process numbers to say more.
188. Open: the audience window itself was not changed; whether it stutters with the feed off on the same PC is not known.

**Round 138**
179. ~~Offline recording while OBS is used.~~ Start recording saves the encoded program (copy into `.mkv`, no second drawing or encoder); a stopped program finishes the file and recording goes on in a new file. "Its own size and quality" keeps the old recording.
180. ~~Frame drops on the feed.~~ The behind limit follows the program's rate (4 s, at least 2 MB; resume under 1 s, at least 256 KB); each reader's dropped frames are logged with its address. OBS advice: Network Buffering 2 MB or more.
181. ~~SRT output.~~ LeurCast listens (one caller); the UDP "doorbell" and the relay's last-keyframe cache fix a 0.19-1 s lip offset the plain ffmpeg listener gave the caller.
182. Open: an audience feed with sound (`/feed/audience.ts`): needs a second drawing process and encoder. The audience page (`/output?view=audience`) is there for a Browser source.
183. Open: the OBS and vMix SRT and Media Source steps are written from memory; to be checked on the user's computers.
184. Open: the program's lip offset differed between app starts here (-8 to 91 ms, once 248 ms) on the flash test video, which the lip sync check (Round 135) cannot match. To be measured on the user's recordings (OBS's and LeurCast's offline recording of the same service).

**Round 137**
177. ~~Program feed for OBS and vMix.~~ `/feed/program.ts`: LeurCast's own encoded stream as live MPEG-TS over HTTP, on demand (feed-only mode when not streaming, 20 s linger), several readers, stream start/stop without a break, slow readers skip video (2 MB / 256 KB / 20 s). Card with addresses and steps in Remote › Phone, OBS and vMix; help topic. Checked with ffmpeg as the reader (two readers, lip sync 23-30 ms, 10-minute run, slow reader); not checked against a real OBS or vMix.
178. ~~Open: the audience-only page (`/output?view=audience`)~~ (Round 138) and an optional audience feed (still open, see 182), ~~SRT~~ (Round 138), and checking the OBS Media Source and vMix Stream input steps on the user's computers (written from memory; still open, see 183).

**Round 136**
175. ~~OBS (and vMix) showed LeurCast as CueDeck.~~ The Browser source / input name saved before the rename stayed "CueDeck"; migration 016 changes the saved name, and LeurCast renames the old source in OBS and the old input in vMix when it connects. Companion module renamed (`leurcast-presenter`, old id kept as a legacy id). Visible internal names renamed; the ones kept for compatibility are listed in the README (Round 136).
176. ~~Open, waiting for the user's choice:~~ (the program feed was chosen and built in Round 137; see 177-178) separate outputs for OBS and vMix (program feed with sound, audience-only page, recording). Audit and recommendation in `docs/OBS-VMIX-OUTPUTS.md`. Not checked against a real OBS or vMix here.

**Round 135**
173. ~~Picture still a steady 0.2 s ahead of the sound in the user's stream (v0.5.4, an audio device mixed in), while every report inside LeurCast said it was in step.~~ LeurCast now measures it on the stream it sends: about 8 s of the encoder's output every 20 s (every 68 s once in step), decoded and matched with the video file (picture by 64x36 grey frames, sound by 2 s pieces), on the stream's own timeline. Two agreeing checks move the video's sound by what they found. Checked here with the video's sound put 250 ms early on purpose: the first two checks read 247 and 240 ms, the sound was moved 243 ms, the next three read 20-29 ms; the recording confirms it (offline 0.25-0.29 s before, 0.01-0.04 s after, which reads 42 ms high, see below). The user's own recordings gave 0.19-0.21 s through the same code.
174. Still open: not run on the user's PC, so the cause there is still not known, only measured and corrected. A check needs a video that moves and fills enough of the stream picture, and its sound clearly heard (a check fails when a microphone covers it; it is tried again). The correction comes 30-50 s into the first video and is then kept while LeurCast runs; at the moment it is made the video's sound jumps once. Correction of the earlier rounds' figures: the offline analysis used for rounds 131-134 decoded the stream's picture with one doubled frame, so it read the picture 42 ms more ahead than it was (round 134's 0.27 s was about 0.23 s; the lead in v0.5.4 was 0.19-0.20 s).

**Round 134**
171. ~~Picture a steady 0.27 s (before 0.44 s) ahead of the sound in the user's streams; frames measured going to the encoder on time (8 ms).~~ Cause: the audio device led the encoder's mix, and its clock was evened out on the mixed sound, so a jump in its timestamps as it started put silence before all of LeurCast's sound for the whole stream. LeurCast's sound now leads the mix, and the device's clock is evened out on its own branch. Reproduced and fixed with the app's own filter in ffmpeg (0.307 s late before, 0.005 s after).
172. Still open: not run on the user's PC. If the user has no audio device chosen, the lead has another cause; the start line of the stream log now says which. A video takes about 1 s to start in the stream.

**Round 133**
169. ~~Video start choppy with two short sound gaps at 0:17-0:19 in the stream, and picture a steady 0.44 s ahead of the sound.~~ The stream's video clock started when the video was told to play, while the audience screen still loaded it, and was set back twice. It now starts on status "playing", and a gap under 0.25 s in the first 3 s is no longer set back. The drawing process measures how late frames go to the encoder (each late frame carries a newer picture), and the video's sound is placed by that amount.
170. Still open: not run on the user's PC. The late-encoder correction was only exercised in unit tests, because the ffmpeg stand-in here did not make frames go out late. A video takes about 1 s to start in the stream (a still picture and silence while it loads).

**Round 132**
167. ~~Picture 1.7-3 s ahead of the sound after round 131 (the measurement never ran on that PC; a 1.1 s silence at 2:56 pushed the sound further back).~~ Root cause: the video's sound went through the stream page's browser player and Web Audio, which on the user's Windows PC held it back by a changing amount; the picture was on time. Now LeurCast decodes the video's sound from the file with ffmpeg and places every sample by one video clock that the page's muted picture also follows. Checked here: picture 0.001-0.03 s from its sound over the song; with the computer overloaded (8 busy processes on 4 cores, software encoder) the sound stayed exact throughout, the picture stuttered 0.3-1.4 s off while the overload lasted and was back to 0.02 s after it.
168. Still open: not yet run on the user's PC; a seek or new video starts its stream sound up to about 0.1-0.3 s late; the fallback drawing (in LeurCast's own process) and recording without a stream still take the video's sound from the page; an encoder restart leaves a hole of a few seconds in the stream (both picture and sound; seen here only with the software encoder overloaded).

**Round 131**
164. ~~Picture about 1 s ahead of the sound in the stream (0.4 s with round 129).~~ Root cause: the sound's time from the page's player to the stream was a fixed guess (20 ms); on the user's Windows PC it is about a second longer. Now measured against the video file while streaming (ffmpeg decodes the file's sound; the stream's sound is matched to it) and the page holds the picture back by it. Proven with an artificial 1 s delay: 1.0 s → 0.03-0.08 s.
165. ~~Picture and sound cut out and repeated (2:55-2:57).~~ The stream jumped 1.7 s back to the audience screen's video, which had fallen behind; it now follows the room only for gaps over 5 s.
166. Still open: the hold-back is not remembered after LeurCast closes (about 15-30 s to measure at the start of a video); a video with no sound in the mix is not measured; the in-process fallback drawing does not measure; sound gaps in the first seconds while a video starts.

**Round 130**
160. ~~Stream video slow, sound silences about every second, 1.6-3.4 s jumps.~~ Root cause found by comparing the recording with YouTube (identical faults, YouTube 2 s later: they come from LeurCast) and reproduced here under CPU load: the stream page's AudioContext ran at 0.74-0.87 of real time because its ~10 ms audio callbacks were missed; the video element follows that clock. Fixed with a 0.1 s audio buffer (`latencyHint: 0.1`): same load, clock 0.97-1.02, the pump never ran dry (16 times before). Lip sync measured unchanged.
161. ~~Video sound and picture from one player.~~ The stream copy's sound now comes from a separate audio-only element; the muted picture follows it (rate 0.85-1.25, a jump only past 0.75 s). Not separately proven under load here (the clock fix above was what removed the gaps).
162. ~~Clicker and phone Next/Previous blocked by dialogs, the confirm question and text fields.~~ Done: one capture-phase decision (`clickerAction`) before any dialog; typing rules for one-line fields, multi-line boxes, sliders, lists and the shortcut recorder. 40 real-app checks.
163. Still open: the picture of the stream still freezes for 3-4 s at the moment a heavy load starts (seen in every load run here, before and after); an open native drop-down (select) keeps the keys; a clicker reaches LeurCast only when one of its windows is active.

**Round 129**
156. ~~YouTube crinkle (worse; also with the microphone).~~ LeurCast's own recording proved clean (exact frame timing, two decoders, no frame-locked clicks). Fixed the one fault found in what is sent: an empty AAC sequence header before the real one (now `aac_seq_header_detect`). Item 152 is reopened until a YouTube stream confirms it.
157. ~~Presentation clickers on every slide.~~ Done: Page Down/Up and the arrows work over menus and dialogs, in one-line boxes, and with the focus inside an embedded page (main-process catch with a loop guard).
158. ~~Clickers turn Canva and other web slide shows.~~ Done: Next/Previous send Right/Left into the live slide show on every screen and the stream. Not seen on real Canva here (no internet to it).
159. ~~Next/Previous (keyboard, clicker, phone) from every page, with the screens kept in step.~~ Done: the live list is remembered and moved from any page; pages open on the live slide.

**Round 128**
154. ~~The stream's sound about 0.5 s behind its picture after the PC stalled (YouTube Studio download).~~ Done: the stream page watches each playing video and music track against its sound processing and re-seats a video whose sound fell more than 80 ms behind for a second (SOUND_WATCH_JS in pages.ts). Tested on the decision logic and for no false corrections in real streams here; the Windows stall itself could not be reproduced on Linux.
155. ~~Cameras added in Settings did not show in the bottom bar's Camera panel; no quick way to move the camera's corner.~~ Done: every named camera and the chosen one show at once; Position buttons (Top left, Top right, Bottom left, Bottom right) move it live.
- Item 152 (the YouTube crinkle): closed. YouTube's own download is clean; the crinkle came from the screen capture on the same PC.
- Item 153: confirmed on the user's PC (YouTube's copy shows every picture of the 24 fps video).
- The steady timing: the sound came 5–80 ms after its picture in 8 local streams; with a 20 ms allowance (WORKLET_SOUND_DELAY_MS) it is 0–43 ms after. Open: why it varies by about 30 ms from one stream start to the next.

**Round 127**
153. ~~Video pictures missing from the stream (a 24 fps video showed 1–5 fewer pictures in many seconds) on Windows.~~ Done: the stream's clock keeps one unsent picture, so two paints between two ticks both reach the stream instead of one being replaced and the next tick repeating (FrameClock.keepOne, the stream drawing process only). Measured with simulated Windows timing (299 of 300 pictures instead of 233); not yet on the user's PC.
- Item 152 (the YouTube crinkle): the user's recording shows LeurCast's sound is clean (even timestamps, never ran dry or cut) and the clicks in the YouTube capture are not in it, so they are added after LeurCast. Still open until YouTube's own download shows whether YouTube or the screen capture adds them.

**Round 126**
152. A crinkle in the sound and an uneven picture on YouTube with LeurCast's own sound (a music video, no sound desk). Not reproduced here (0 clicks on a test tone in the stream and the recording, idle and under load). Logging only so far: the Stream health line now shows the sound handover buffer (waiting range, speed, ran dry, dropped) and how often the picture was lined up again with the sound, and the sound's sample rate is logged. Open until the user's recording, the YouTube Studio download and a new log show where the cut happens.

**Round 125**
151. ~~A recurring crinkle in the sound on YouTube while the recording of the same stream was clean.~~ Done: the audio device's sound (stamped with the computer's clock as it arrives) is turned into one even run of samples (`aresample=async=48:flags=res`) before it is encoded, so every AAC frame's timestamp is exactly 1024 samples after the last; YouTube places sound by timestamp, a player plays the recording in order. Measured here with simulated and real (PulseAudio) devices and in the real app; not yet with DirectShow on Windows or real YouTube ingest.

**Round 124**
150. ~~Motion loops missing or plain in the stream and recording (own designs, imported loops, with and without the camera); the camera hidden under website slides in the stream; a heavy Audience Screen; high processor and memory use.~~ Done: the stream page draws own designs (colours, speed, mirror, zoom, overlays) and imported loops (a lost `\\d` escape); the camera sits above website slides (stacking context) and the web copy is used only when its camera matches the stream's; tiled snow/dust/streak/cloud gradients replaced (about 250 MB less per window); look effects painted inside the loop's canvas; the web copy captures just the page at 12 fps; a camera that stops sending pictures is opened again. Measured here on a computer without a graphics card, not yet on the user's PC (Quick Sync, a real camera, YouTube ingest).

**Round 123**
149. ~~Crinkling noise, distortion and loose sync in the stream's sound; the camera missing from the stream and its recording.~~ Done: the stream page no longer changes the video's speed (Chromium's time-stretch was the crinkle) and takes its sound with an AudioWorklet; float sound into ffmpeg with a −2 dBFS limiter instead of a hard clip; a fresh sound pump per stream (the start-up crash); the camera is found by name in the stream's own browser profile and sits above a playing video. Measured here, not yet on the user's PC (Quick Sync, a real camera on Windows, YouTube ingest).

**Round 122**
148. ~~The stream stalled and the computer worked hard while the Studio backup recording drew and encoded the output a second time.~~ Done: the backup recording now copies the stream's own encoded output (no second drawing or encoder). Measured here: about a third less processor and about 330 MB less memory. Still to look into: the "removeChild" errors in the operator window, and Quick Sync on the user's PC.

**Round 121**
147. ~~The audience screen and the stream's copy of it stalled while the same video also played in the operator's Preview.~~ Done: Preview is still again, as before Round 115 (moving only on Best quality, or with the Play in preview button). Still to look into: the operator window's React "removeChild" errors after which its renderer was killed, and smoothness measured on the installed app rather than `npm run dev`.

**Round 120**
146. ~~Rounds 118 and 119 made the stream, recordings and audience screen less smooth on the user's PC.~~ Done: streaming, recording, the sound pump and the output page are back to Round 117 exactly. The crackling reported before Round 118 is open again (item 144); any new fix will be tried on the user's PC, one change at a time.

**Round 119**
145. ~~Round 118 made the stream and recordings worse: one new picture about every 0.8 s, the rest copies.~~ Fixed:
    - The picture is lined up with the sound as soon as the sound pump runs, not only once the page's sound plays.
    - The line-up moves at most twice (the second time only if the measured figure is more than 12 ms off).
    - The line-up allows for the age of the picture each frame carries (half a frame for the stream, a whole frame for the recorder's in-process capture), measured with a flash-and-beep video.
    - The recorder lets 2 s of frames wait for ffmpeg, as the stream does (it was 1 frame).
    - The queue is 2 s (0.8 s before), capped at 400 MB.
    - The clock makes room when the encoder keeps the queue full.
    - Reproduced and checked with a stand-in for ffmpeg 7's way of reading the picture in step with the sound.

**Round 118**
144. ~~Crackling, crinkling sound and jumps or freezes in the stream; sound out of step with the picture in recordings.~~ Done:
    - The stream page no longer chases a stale position (only a report under 3 s old, no speed changes, faded corrections).
    - The sound is taken on the audio thread (AudioWorklet).
    - A sinc resampler with slow drift control.
    - The recorder lines its picture up with its sound (it was 1.1 s late).

**Round 117**
143. ~~Every npm command printed "Unknown project config runtime / target / disturl" from a leftover `.npmrc` (for better-sqlite3, unused since Round 52).~~ Done (`.npmrc` removed; README says Node.js 22.12 or newer).

**Round 116**
142. ~~The moving Preview from Round 115 also ran on the Light profile, costing an older computer some CPU.~~ Done (Light, and Auto when it picks Light, keeps the slide in Preview still; Balanced and Best quality keep it moving).

**Round 115**
141. ~~Videos and motion loops stood still in Preview on the Balanced and Light profiles (Auto on most computers).~~ Done (the slide in Preview always moves; a video item plays in the preview when picked; the setting now covers the other cards and the Live monitor).

**Round 114**
140. ~~Text size stopped at 1000%; only Size had a box to type the value.~~ Done (up to 2000%; a shared value box beside Size, Line spacing, Safe margin, Letter spacing, Transparency and every object effect slider).

**Round 113**
139. ~~Text size stopped at 200%.~~ Done (15–1000%, a slider with 1% steps to 200% and 5% above, and a box to type the exact percentage).

**Round 112**
138. ~~Local Library and computer files could not be used in playlists and presentations without uploading first; missing files could not be relinked; playlists had no export with media.~~ Done (picker tabs Local Library and From this computer bring the file in one step and remember its source; a missing-files strip with Relink and Locate…; playlist export/import as a .playlist.shepbackup with media, every item setting, new ids and placeholders for missing files). Playing files in place was assessed and not done: see README Round 112.

**Round 111**
137. ~~The selection frame and handles stayed level on a turned object in the slide designer.~~ Done (frame, handles and text editing turn with the object; resizing works along its own sides).

**Round 110**
136. ~~A new countdown design changed every countdown in the playlist; a web item showed an extra card under the page; no way to play a video in the preview.~~ Done (each countdown item keeps its own look, older ones get theirs at start-up; one web page shows only the page with a Preview/Live badge; Play in preview with pause, back to start, loop and position, the audience untouched).

**Round 109**
135. ~~Make the app follow the updated Free, Pro and Studio list.~~ Done (web content, built-in loops, more countdowns, MP3 player and audio routing, Bible downloads and imports are Pro; macros, looks, timelines, lighting, MIDI, schedules, premium loops and countdowns, Stream Deck and Companion are Studio; applies to existing licences).

**Round 108**
134. ~~Update the Free, Pro and Studio line-up for the website.~~ Done (Free list from 9 to 12 items with everything added since Round 57; paid descriptions refreshed; prices and plan contents unchanged; website files regenerated).

**Round 107**
133. ~~Test the eight handles with touch on screen; GitHub checks failed (npm audit on Windows, UI tests on Linux).~~ Done (real touch input in all four editors: every handle, a finger a little off the corner, moving a box, a turned countdown box at 30°, the Rotation slider and its 0° button. One fix: slide designer boxes now keep a finger drag instead of letting the window scroll. npm audit: semver 7.8.6 forced inside the packaging tools. UI tests: the first-service checklist could open over the window on a slower machine; the test now closes it first).

**Round 106**
132. ~~Test resizing a turned countdown box on screen; the Rotation slider could not be set to 0°.~~ Done (the slider skipped 0° between pixels; it now clicks into 0° and every 45° while dragged, with a number field and a 0° button. Turned-box resizing passed on screen at four angles after two fixes found while testing: the picked box is now on top for the mouse, and handles past the canvas edge are no longer cut off. Still open: touch and pen, Windows.)

**Round 105**
131. ~~Eight resize handles (four corners, four sides) on every editable object.~~ Done (one handle component and one resize rule for the slide designer, the countdown designer and the stage and audience layout editors; Shift keeps the proportions, Alt resizes around the middle, the opposite side stays put, turned countdown boxes resize along their own sides, and a logo keeps its shape. Checked with every handle dragged in the real app in all four editors. Still open: touch and pen checks, and Windows.)

**Round 104**
130. ~~Song slides on air all showed the first slide's background; stage Next slide empty in the Framed layouts.~~ Done (the screens compared backgrounds without the motion loop's name, so every motion loop looked the same; Next now shows the slide after the live one across items, and pictures as pictures). A picture slide in the Next box was checked on screen afterwards in Framed and Framed + live.

**Round 103**
129. ~~YouTube grey box while playing a video; folded list showing through; Ctrl+Click slides in a service for a background; trust your own licence key.~~ Done (a YouTube video page opened inside the slide's frame crashed that frame, reproduced here in LeurCast and in plain Electron; the frame now opens the video in YouTube's player, also for clicks inside YouTube; the folded strip is solid and the list is hidden once folded; Playlists slides take Ctrl/Shift+Click picks and Background…; `npm run license -- trust <folder>` puts your key's public key into the app). Still open: the video stream playing on the user's PC (its servers are blocked here); the app must be built again for the licence key change.

**Round 102**
128. ~~Countdown edited from a service did not change the item; song slide backgrounds not changing; YouTube grey box.~~ Done (the Countdown editor writes the item's time and caption; a service background covering the song is explained and can be removed; All slides… and clear-own-backgrounds; real YouTube player checked in preview and audience; load failures show their reason). Still open: YouTube on the user's Windows PC (grey box not reproduced here; the new message under the preview and the log will say why).

**Round 101**
127. ~~Recordings stopping after a few seconds with a 2,000+ minute length; stream crackle; YouTube not playing; countdown missing in the service order; Edit always opening the text editor; songs: pick several slides, one background, drag to reorder; sidebar animation.~~ Done (recorder ends ffmpeg cleanly with a fixed frame clock and the app's own sound; drift-following jitter buffer and a limiter for the stream; a Referer for YouTube and Vimeo player frames; the countdown's real design in the panel and Up next; Edit routes to the Countdown, Motion design, Song or text editor; Ctrl+Click, Background… and drag in the song; one smooth width change with a flipping icon). Still open: checks on Windows with YouTube, a microphone and a real stream.

**Round 100**
126. ~~Website leurcast.badua.uk, releases from ruelbadua/leurcast-releases, project repository ruelbadua/leurcast, Sky Blue taskbar icon.~~ Done (links, licence and support buttons, Help; electron-builder publish settings; a migration clears a saved old releases repository; package.json repository and homepage; window, taskbar and installer icons redrawn in Sky #3AA0EE). Still open: installs from before this version look for updates in ruelbadua/cuedeck-releases (rename that repository on GitHub so it redirects, or publish this version there once); a check of the icon on a real Windows taskbar.

**Round 99**
125. ~~Rename CueDeck to LeurCast with the new brand kit (logo, icons, favicon, splash).~~ Done (every name people see; ids, file formats, the data folder, licences, the update source, the Companion module id and the licence-server addresses kept so nothing breaks). Still open: a real Windows install over CueDeck (taskbar icon, Start menu name, firewall rule for the new program), the Companion module republished under the new name, and the website/update repository names.

**Round 98**
124. ~~Bug: the stream stayed on a Canva design's first slide (10 slides; user's seventh recording).~~ Fixed (the stream, OBS and vMix show a live picture of the page on the audience screen itself, cut from that window's own paints, at most 12 a second; the stream's own copy or the card only when no audience screen shows the page). Still open: the page's own sound in the stream; a check with Canva itself, a real second display and the CPU cost on Windows.

**Round 97**
123. ~~Bug: a live web page (Canva) showed as a card with the site's name in the stream.~~ Fixed (LeurCast's own stream window shows the page in a sandboxed frame with the framing rules relaxed, as the audience screen does, and follows the same controls; OBS/vMix browser sources keep the card). Still open: the page's own sound in the stream; copying mouse actions made directly on the audience screen; a check with Canva itself on Windows.

**Round 96**
122. ~~Bug: the stream's sound played ahead of its picture (smooth video, user's fifth recording).~~ Fixed (the stream's video clock counts from the moment the sound timeline began, minus the sound still waiting in LeurCast and in the page; measured +4 to +26 ms here with a flash-and-beep video). Still open: a real check with ffmpeg 7+ on Windows; microphone/camera delay against the picture.

**Round 95**
121. ~~Bug: with a microphone and ffmpeg 7+ the stream still showed about 8 new pictures a second (log: repeats 110 of 150, maxLateMs 333).~~ Fixed (the meter groups the stream's sound into 21 ms pieces instead of 100 ms; the connection to the encoder holds 0.8 s of frames instead of 0.2 s). Still open: a real check with ffmpeg 7+ on Windows.

**Round 94**
120. ~~Bug: with a microphone and ffmpeg 7+, the stream showed about 6 new pictures a second (log: sent 149, repeats 121, maxLateMs 2200).~~ Fixed (the video clock starts its timeline when the encoder really reads and stops owing a backlog the encoder never asks for; a picture is converted only when the encoder can take it; Windows microphone in 50 ms pieces; the connection to the encoder holds 6 frames; “Encoding overloaded” measured from the frames encoded in the last 5 s). Still open: a real check with ffmpeg 7+ on Windows.

**Round 93**
119. ~~Bug: the stream showed only 6–8 new pictures a second during a video (the countdown and sound were fine).~~ Fixed (the stream page was laid out at 1/scale and enlarged per picture at 125%/150% display scaling; it is now drawn at its real size; pictures become bytes only when the video clock sends them; “Automatic” encoder that tests the graphics-card encoders; “Encoding overloaded” step-down to a faster x264 setting). Still open: capturing the stream on the graphics card (as OBS does) and a smaller copy of 1080p videos for the stream page.

**Round 92**
118. ~~Bug: the stream's picture still froze, with a few frames every ~3 s, on a busy Windows PC.~~ Fixed (normal priority for the stream as in OBS; a video clock with frame-count timestamps instead of read-time stamps; a backlog must last 1 s before the picture is skipped; stream health in the log).

**Round 91**
117. ~~Bug: with ffmpeg 7 or later the stream's picture froze between keyframes (bursts of a few frames every 2–3 s).~~ Fixed (the "connection is behind" measure is taken only while the picture flows; ffmpeg 7+ reports the trailing stream as sent).

**Round 90**
116. ~~Bug: streaming made the audience screen’s video drop frames, stutter or stop.~~ Fixed (the stream is drawn by its own lower-priority process that feeds the encoder directly; the encoder runs below normal priority; LeurCast draws it itself if that process fails).

**Round 89**
115. ~~Bug: with ffmpeg 8 every stream stopped at start with “Option not found”.~~ Fixed (`-fps_mode cfr` instead of the removed `-vsync`; falls back to `-vsync` for ffmpeg older than 5.1).

**Round 88**
114. ~~Bug: Start streaming stuck on “Starting…” with no message.~~ Fixed (stops after 3 failed encoder starts with ffmpeg’s words; says what it waits for after 30 s).

**Round 87**
111. ~~Bug: the new workstation cannot ping the phones and the phone remote cannot be reached.~~ Outgoing pings are not stopped by Windows Firewall, so the cause is the network between them or something on the workstation. Remote › Check the connection finds which (other network, Wi-Fi isolation, VPN, security program, organisation policy, “Block all incoming”, firewall rule, LeurCast’s server) and fixes what the PC can fix.
112. ~~Firewall rule for any address.~~ Only the local subnet and private ranges; a ping rule for the same subnet; both removed on uninstall.
113. ~~Main-process messages with “Error invoking remote method” in front in the firewall card.~~ Fixed.

**Round 86**
108. ~~Bug: phone remote “cannot be reached” on another PC.~~ Root cause: the per-user installer has no administrator rights, so its firewall rule silently failed, and Windows’ own prompt allows Private networks only (Cancel blocks). The installer now removes old rules and asks for administrator permission once; LeurCast shows a card with Let phones through Windows Firewall when phones are still blocked. Windows CI runs the real firewall check.
109. ~~Control the audience screen from the phone for a live web page.~~ Done (Back/Next, mute, reload, scroll, play/pause, a tappable and swipeable picture of the page, keys; Move through the slides permission; mute in step with the operator).
110. ~~The first key sent to a live web page was lost.~~ Fixed (the page’s frame gets focus first).

**Round 85**
105. ~~Bug: videos freeze and drop frames when played from the phone remote.~~ Found by measuring the audience screen: a dialog left open on the operator (on a new computer, the first-service checklist opens by itself) blurred the whole window, and the blur was redrawn all the time under the LIVE pulse while a video played. Audience screen: about 57% of frames dropped with the old build, 1 of 600 now. Dialogs dim without blurring.
106. ~~The phone downloaded the whole playing video (45 MB for a 45-second clip) and the audience screen was photographed for the phone under a covering video.~~ The phone gets the video’s picture; screen pictures stop while a video covers the screen; the slide under a full-screen video is hidden.
107. ~~Bug: phone remote unreachable on another computer.~~ The address shown first is the adapter that reaches the network (Wi-Fi/Ethernet, named), ahead of virtual and VPN adapters. The installer adds a Windows Firewall rule for LeurCast on every network type; Remote checks the firewall and offers Let phones through Windows Firewall. A taken port moves to the next free one and Remote says so.

**Round 84**
101. ~~Bug: the video drops frames (the speed check said 78.6% skipped).~~ Heavy videos (bigger than 1920 × 1080, AV1/VP9/HEVC, 10-bit, above 60 frames a second) get a 1080p H.264 copy on import. Videos already in the library get it from a button in the Media library or the speed check. A video bigger than 1920 × 1080 plays only on the audience screen by default. Not yet measured on the church computer.
102. ~~Bug: two LIVE items while a video plays.~~ While a video plays, only its own item is LIVE (service order and Up next), and the bottom line names the video.
103. ~~Font change and style emphasis as a pulse.~~ Italic and change font from PowerPoint are lasting effects.
104. ~~No warning when LeurCast runs as npm run dev.~~ The speed check says the development version is slower.

**Round 83**
99. ~~Bug: video still not playing on the audience display (since Round 79).~~ Fixed the real cause: under npm run dev (React development mode), the audience screen emptied the video it was about to play (Round 79 memory clean-up) and then paused it as if it had reloaded (Round 80). Reproduced and checked under npm run dev.
100. ~~Previews not playing.~~ The Live monitor and stage display play the video again by default, and turn to a still picture by themselves if the audience screen struggles.

**Round 82**
96. ~~Bug: video stays on “Loading” (length 0:00) on the audience display.~~ Fixed what most likely caused it (the video file is handed to the screens by a sturdier reader that lets go when the player cancels). Not yet confirmed on the church computer.
97. ~~Previews not playing.~~ Explained: they show still pictures by default since Round 79; Settings › Look › Layout › Play videos and motion loops in previews turns them back on.
98. ~~Video failures hidden.~~ Fixed: a file that cannot be served, and a video the screen cannot play, are written to the log with the reason.

**Round 81**
92. ~~Bug: video still blank on the audience screen, the item shows “last”, not playing (Windows, duplicate displays).~~ Fixed what could cause it: Go Live on a video item always starts it (the autoplay setting had left it paused on its first frame); its row shows LIVE; after a crash of the audience page the video carries on; a refused play is retried; and a file the screen cannot open is reported. Not yet confirmed on the church computer.
93. ~~Theme colours in colour emphasis.~~ Done.
94. ~~Arcs in motion paths.~~ Done (they follow the arc).
95. ~~Remaining emphasis effects.~~ Partly done (an unknown preset is read from what it does; a font change still plays as a pulse).

**Round 80**
88. ~~Bug: videos not going live, not playing at all.~~ Fixed (the first video of a service stayed paused when its Go Live opened the audience screen: the new window was treated as a reloaded one, which never restarts playback; a video on screen now also counts as live for the top bar, End Live and the status line).
89. ~~Curved motion paths.~~ Done (the curve is sampled at 8 even points and followed).
90. ~~More emphasis effects.~~ Done (change colour, darken, lighten, desaturate, complementary, bold flash, underline, wave).
91. ~~Show and change an object’s PowerPoint effects in the presentation editor.~~ Done (Animation › Then: each effect in words, its click, remove one or all).

**Round 79**
84. ~~Bug: Run the check (about 25 seconds) did nothing.~~ Fixed (each test always ends on time, even when the window draws nothing; each run has its own Stop; a Check finished line and the results appear at the end; the page says what the check is for).
85. ~~Videos and motion loops stuck or hanging on the audience and stage displays.~~ Fixed (every slide card animated its motion loop, and the Preview and Live monitors animated theirs even with live previews off; now only the audience and second screens play them, the stage shows a still background, moving SVG backgrounds are drawn at half size and 30 frames a second).
86. ~~High processor and memory use.~~ Reduced (lighter defaults: still operator previews and a still video copy on the stage; a stopped video frees its decoder at once). Plan for more in the Round 79 review below.
87. ~~Video playing as the main thing in a service.~~ Checked: a 1080p video played 271 frames in 9 s with none dropped while the audience and stage were open.

**Round 78**
82. ~~Play emphasis and motion-path animations, and more than one animation on the same object.~~ Done (spin, grow, see-through, pulse, teeter, flash, motion paths; an object can come in, change and go out, each on its own click; up to 13 effects per object).
83. ~~Video posters right after import.~~ Done (ffmpeg makes one a few seconds after import, or on the spot when a screen asks for a missing one).

**Round 77**
79. ~~Video still hanging, stopping or playing like a slideshow on the audience, stage and previews.~~ Fixed (the operator window no longer plays up to three extra full copies; the stage display and Live monitor turn into a still picture with the time left when the audience screen drops frames, or always, by choice).
80. ~~PowerPoint import with click animations.~~ Done (an exact copy keeps the builds: each animated object is drawn by PowerPoint or LibreOffice as its own see-through picture with its animation).
81. ~~Let the phone pick a shorter announcement time.~~ Done.

**Round 76**
76. ~~Video hanging on the audience and stage display.~~ Fixed: the stage display and the second screen follow the video gently (they jumped at every half second, which froze them on a slower computer and starved the audience screen).
77. ~~Seconds left on Hide lower third.~~ Done.
78. ~~Phone announcement time in Phone settings.~~ Done (5 s to 1 min; 20 s default).

**Round 75**
74. ~~Hide after for the Quick show lower third.~~ Done (10 s to 5 min, or until hidden).
75. ~~Take it down during a service.~~ Checked in a playlist (back to the service slide); outside a service it now brings back the slide that was live.

## Next candidates (Round 87 review)
- On the new workstation: install this build, open Remote, type a phone’s address, press Check the connection, and send the list (or a screenshot). Do the same on the development PC and compare the first line (the subnet).
- If the check says the Wi-Fi keeps devices apart: turn off client/AP isolation for that Wi-Fi in the router, or connect the workstation to the same Wi-Fi name as the PC that works.
- Let a phone that cannot connect test the way itself: a tiny page the phone can open from the PC’s address once it does connect, and a QR code that shows the PC’s address so the phone’s own browser error can be read.
- Keep phone sign-ins across a LeurCast restart.
- Find LeurCast from the phone without the QR code (mDNS).
- Stage tablets: picture-only choice for videos.
- Try vMix and OBS control against the real programs (written from remembered documentation).
- Owner steps: Companion module publishing and the licence server.

## Next candidates (Round 86 review)
- On the church PC and the other workstation: install this build, answer Yes to the phone question and the Windows prompt, then scan the QR code from a phone on the same Wi-Fi. If a phone still cannot connect, check the card in the corner and Remote’s firewall line, and whether the Wi-Fi isolates guests.
- On a PC that already has LeurCast installed: install over it and check that the old Block rule is replaced.
- Have the uninstaller remove the rule with administrator permission too (now it can fail silently like the old install step).
- Try the phone’s Control the audience screen with a real Canva and Google Slides presentation.
- Keep phone sign-ins across a LeurCast restart.
- Find LeurCast from the phone without the QR code (mDNS).
- Stage tablets: picture-only choice for videos.
- Try vMix and OBS control against the real programs (written from remembered documentation).
- Owner steps: Companion module publishing and the licence server.

## Next candidates (Round 85 review)
- On the church computer and the other PC: open Remote and read the first address (adapter name) and the firewall line; scan the QR code and play a video from the phone with a dialog open and closed.
- Stage tablets still play the video over the network (the phone no longer does); give them the same picture-only choice.
- Keep phone sign-ins across a LeurCast restart, so a phone does not ask for the PIN again after the computer restarts.
- Find LeurCast from the phone without the QR code (a short name on the network, mDNS).
- Pause background videos that a full-screen video covers.
- Try vMix and OBS control against the real programs. (The protocols were written from their documentation as remembered, not tested against the programs.)
- Owner steps: Companion module publishing and the licence server.

## Next candidates (Round 84 review)
- On the church computer: open the trailer in the Media library and read its line (codec · size · frame rate). If it says heavy, press Make it play smoothly, then run the speed check again and compare the dropped frames (78.6% before).
- Run the speed check on the installed app, not under npm run dev.
- The speed check plays its video in a scaled-down stage inside the operator window. Also measure the dropped frames on the audience screen itself, which is what the congregation sees.
- Keep the original 4K file next to the smooth copy (for a 4K projector or a recording), with a switch per video.
- With a single display in duplicate mode, offer a clear choice: a preview-only mode, or the audience full screen with a keyboard shortcut back.
- Try vMix and OBS control against the real programs. (The protocols were written from their documentation as remembered, not tested against the programs.)
- Owner steps: Companion module publishing and the licence server.

## Next candidates (Round 83 review)
- On the church computer: start LeurCast as usual, Go Live on the trailer, and check the audience screen, the Live monitor and the media bar (Playing, the time moving).
- Run the real-app checks under `npm run dev` as well as the production build every round, so a development-mode-only fault cannot pass again.
- For the church computer, use the installer (or `npm run build` and start the built app) rather than `npm run dev`: development mode is slower and checks everything twice.
- With a single display in duplicate mode, offer a clear choice: a preview-only mode, or the audience full screen with a keyboard shortcut back.
- Font change and style emphasis as real effects instead of a pulse.
- Try vMix and OBS control against the real programs. (The protocols were written from their documentation as remembered, not tested against the programs.)
- Owner steps: Companion module publishing and the licence server.

## Next candidates (Round 82 review)
- On the church computer: Go Live on the trailer. If the media bar still says *Loading* with 0:00 after 15 seconds, send the lines from Settings › Application › Logs that start with *Media file could not be served* or *Audience screen could not play*, and the trailer's file type (Media library › the file's details).
- A *Test this video* button in the Media library: open the file in a hidden player and say whether this computer can play it (and convert it if not).
- If a stall is still seen on Windows: serve media from the app's local web server (plain HTTP with ranges) as a fallback for the custom protocol.
- With a single display in duplicate mode, offer a clear choice: a preview-only mode, or the audience full screen with a keyboard shortcut back.
- Font change and style emphasis as real effects instead of a pulse.
- Memory: close the stage and second-screen windows when no display is connected for them.
- Try vMix and OBS control against the real programs. (The protocols were written from their documentation as remembered, not tested against the programs.)
- Owner steps: Companion module publishing and the licence server.

## Next candidates (Round 81 review)
- On the church computer (Windows, duplicate displays): turn on a second display or extend the desktop if possible, then Go Live on the video item. Check that it plays, that the row shows LIVE, and that the media bar shows *Playing*. If it still shows *Paused*, press Play once and report any error line in the media bar. Settings › Application › Logs will show an *Audience renderer gone* line if the screen crashed.
- With a single display in duplicate mode, the audience screen opens as a window over the operator window. Offer a clear choice there: a preview-only mode, or the audience full screen with a keyboard shortcut back.
- Font change and style emphasis (bold or italic, font family) as real effects instead of a pulse.
- Memory: close the stage and second-screen windows when no display is connected for them; turn heavy motion loops into short videos; limit each screen window’s memory.
- Click builds on the browser output page.
- Try vMix and OBS control against the real programs. (The protocols were written from their documentation as remembered, not tested against the programs.)
- Owner steps: Companion module publishing and the licence server.

## Next candidates (Round 80 review)
- On the church computer: open a service whose first item is a video, with the audience screen closed, press Go Live once, and say whether it plays straight away. Also try End Live during a video.
- Import a real church deck with curved paths and colour emphasis on the church computer with PowerPoint, and compare with PowerPoint’s slide show. The emphasis preset numbers were written from memory of the file format and checked only with hand-made timing XML here.
- Theme colours in colour emphasis (today only an exact colour in the file is used).
- Arcs in motion paths (drawn straight today) and the remaining emphasis effects (font change, style emphasis, shimmer).
- Memory: close the stage and second-screen windows when no display is connected for them; turn heavy motion loops into short videos; limit each screen window’s memory.
- Click builds on the browser output page.
- Try vMix and OBS control against the real programs. (The protocols were written from their documentation as remembered, not tested against the programs.)
- Owner steps: Companion module publishing and the licence server.

## Next candidates (Round 79 review)
- On the church computer: open the audience screen and the stage display, play the usual service video and a motion loop, and read the processor and memory in Settings › Performance. Run the Speed and quality check there with the projector connected, and send the result. (Here there was no graphics card; everything was drawn by the processor.)
- Plan to lower memory further, by the app itself: close the stage display and second screen windows when no stage or second display is connected (each window is about 115–150 MB); turn the heaviest motion loops into short video files once, so the screens play a video instead of redrawing a picture; limit each screen window’s memory.
- Curved motion paths: follow the curve instead of moving straight to its end.
- More emphasis effects (colour changes, bold flash, underline, wave) instead of playing them as a pulse.
- In the presentation editor, show an object’s effects from PowerPoint and let the operator remove or change them.
- Click builds on the browser output page.
- Import real church decks with several effects per object on the church computer with PowerPoint.
- Try vMix and OBS control against the real programs. (The protocols were written from their documentation as remembered, not tested against the programs.)
- Owner steps: Companion module publishing and the licence server.

## Next candidates (Round 78 review)
- Import real church decks with several effects per object (spin, grow, motion paths, in and out) on the church computer with PowerPoint, and compare with PowerPoint's own slide show. PowerPoint's PDF route could not be run here; only LibreOffice was used.
- Curved motion paths: follow the curve instead of moving straight to its end.
- More emphasis effects (colour changes, bold flash, underline, wave) instead of playing them as a pulse.
- In the presentation editor, show an object's effects from PowerPoint ("then spins, then goes out") and let the operator remove or change them.
- Click builds on the browser output page (OBS and the phone picture show a slide's final look today).
- Play a 4K or phone-recorded video on the real church computer on the default video setting, and say whether it still judders and when the still picture takes over.
- Try the phone's shorter announcement time on a real phone during a service.
- Try the second screen on a real computer with two and three displays, the sound routes with real sound cards, and a day-long backup to a real cloud folder.
- Try vMix and OBS control against the real programs. (The protocols were written from their documentation as remembered, not tested against the programs.)
- Owner steps: Companion module publishing and the licence server.

## Next candidates (Round 77 review)
- Import real church decks with animations (bullets, pictures, groups, SmartArt that builds) on the church computer with PowerPoint, and compare with PowerPoint's own slide show. PowerPoint's PDF route (`SaveAs` 32) could not be run here; only LibreOffice was used.
- Play emphasis and motion-path animations (today those objects show from the start), and a second animation on the same object (today only the first is kept).
- Play a 4K or phone-recorded video on the real church computer with the audience screen, the stage display and the Live monitor open, on the default video setting, and say whether it still judders and when the still picture takes over.
- Make video posters right after import for files that have none, so the stage still is never plain black.
- Try the phone's shorter announcement time on a real phone during a service.
- Try the second screen on a real computer with two and three displays, the sound routes with real sound cards, and a day-long backup to a real cloud folder.
- Try vMix and OBS control against the real programs. (The protocols were written from their documentation as remembered, not tested against the programs.)
- Owner steps: Companion module publishing and the licence server.

## Next candidates (Round 76 review)
- Play a large video (4K, or a phone recording) on the real church computer with the audience screen, the stage display and the second screen open, and say whether any of them still stutters. (Here a slow computer was imitated with one processor core.)
- If the stage display still costs the audience screen too much on that computer, add a choice to show the video on the stage as a still picture with the time left, instead of playing a second copy.
- Let the phone choose between the operator's time and shorter for each announcement (today it always uses the operator's time).
- Try the phone's announcements and Take it down on a real phone over Wi-Fi during a service, and each role's own phone with its QR code.
- Try the second screen on a real computer with two and three displays: the button, Esc, unplugging and plugging the projector back in during a service.
- Leave LeurCast running over a day with the backup folder on a real OneDrive, Google Drive or Dropbox, and restore it on a second computer.
- Try the sound routes with real sound cards on the church computer.
- Run the Speed and quality check on the real projector computer with the projector connected, and send the table.
- Try vMix and OBS control against a real vMix and a real OBS 28+ (with and without passwords), and note the versions. (The protocols were written from their documentation as remembered, not tested against the programs.)
- Soak test: a premium live countdown in Full and in Lighter for 15–20 minutes on the real projector PC.
- Owner steps: Companion module publishing and the licence server (`docs/COMPANION-PUBLISHING.md`, `tools/license-server/README.md`).
- Decide whether viewer chat and viewer counts stay in Free.
- Elvanto import once its API can be checked against a real account.

## Next candidates (Round 75 review)
- Show the seconds left on the operator's *Hide lower third* button while a timed lower third is on.
- A phone with Announce can only send 20-second announcements; let the operator choose that time in Phone settings.
- Try the phone's announcements and Take it down on a real phone over Wi-Fi during a service (here a phone-sized browser page on the same computer was used), and each role's own phone with its QR code.
- Try the second screen on a real computer with two and three displays: the button, Esc, unplugging and plugging the projector back in during a service. (Here the displays were faked inside the app.)
- Leave LeurCast running over a day with the backup folder on a real OneDrive, Google Drive or Dropbox, check the backup appears there by itself, and restore it on a second computer.
- Try the sound routes with real sound cards on the church computer: each row's Test, then a video, an audio slide, the camera, the music and the preview, each heard only where it was sent.
- Run the Speed and quality check on the real projector computer with the projector connected, and send the table.
- Try vMix and OBS control against a real vMix and a real OBS 28+ (with and without passwords), and note the versions. (The protocols were written from their documentation as remembered, not tested against the programs.)
- Soak test: a premium live countdown in Full and in Lighter for 15–20 minutes on the real projector PC.
- Owner steps: ask Bitfocus for the module repository, push both tags, submit v1.0.0 and then v1.1.0 (`docs/COMPANION-PUBLISHING.md`); deploy the licence server, connect the shop's webhook and set `LICENSE_SERVER` (`tools/license-server/README.md`).
- Decide whether viewer chat and viewer counts stay in Free (the code has never gated them; the website list follows the code).
- Elvanto import once its API can be checked against a real account.
- NDI output (needs the proprietary NDI SDK, excluded for now).

## Next candidates (Round 74 review)
- Take it down after a full-screen text while a service was live was not tried here (it should go back to the service); try it during a rehearsal.
- The operator's own quick lower third (Quick show › Lower third) has no time limit; offer "hide after" seconds like the phone's 20.
- Try the phone's announcements and Take it down on a real phone over Wi-Fi during a service (here a phone-sized browser page on the same computer was used), and each role's own phone with its QR code.
- Try the second screen on a real computer with two and three displays: the button, Esc, unplugging and plugging the projector back in during a service. (Here the displays were faked inside the app.)
- Leave LeurCast running over a day with the backup folder on a real OneDrive, Google Drive or Dropbox, check the backup appears there by itself, and restore it on a second computer.
- Try the sound routes with real sound cards on the church computer: each row's Test, then a video, an audio slide, the camera, the music and the preview, each heard only where it was sent.
- Run the Speed and quality check on the real projector computer with the projector connected, and send the table.
- Try vMix and OBS control against a real vMix and a real OBS 28+ (with and without passwords), and note the versions. (The protocols were written from their documentation as remembered, not tested against the programs.)
- Soak test: a premium live countdown in Full and in Lighter for 15–20 minutes on the real projector PC.
- Owner steps: ask Bitfocus for the module repository, push both tags, submit v1.0.0 and then v1.1.0 (`docs/COMPANION-PUBLISHING.md`); deploy the licence server, connect the shop's webhook and set `LICENSE_SERVER` (`tools/license-server/README.md`).
- Decide whether viewer chat and viewer counts stay in Free (the code has never gated them; the website list follows the code).
- Elvanto import once its API can be checked against a real account.
- NDI output (needs the proprietary NDI SDK, excluded for now).

## Next candidates (Round 73 review)
- The operator's note toast covers the right end of the media bar (the volume) for a few seconds; move toasts up while the media bar is open.
- A Stage Manager can put a full-screen text or photo on screen from Announce on screen but cannot clear it (Clear needs Screen); offer "Remove what I put on screen" on the phone, the same way the video card now works.
- Try the phone's video controls on a real phone over Wi-Fi during a service (here a phone-sized browser page on the same computer was used), and each role's own phone with its QR code.
- Try the second screen on a real computer with two and three displays: the button, Esc, unplugging and plugging the projector back in during a service. (Here the displays were faked inside the app.)
- Leave LeurCast running over a day with the backup folder on a real OneDrive, Google Drive or Dropbox, check the backup appears there by itself, and restore it on a second computer.
- Try the sound routes with real sound cards on the church computer: each row's Test, then a video, an audio slide, the camera, the music and the preview, each heard only where it was sent.
- Run the Speed and quality check on the real projector computer with the projector connected, and send the table.
- Try vMix and OBS control against a real vMix and a real OBS 28+ (with and without passwords), and note the versions. (The protocols were written from their documentation as remembered, not tested against the programs.)
- Soak test: a premium live countdown in Full and in Lighter for 15–20 minutes on the real projector PC.
- Owner steps: ask Bitfocus for the module repository, push both tags, submit v1.0.0 and then v1.1.0 (`docs/COMPANION-PUBLISHING.md`); deploy the licence server, connect the shop's webhook and set `LICENSE_SERVER` (`tools/license-server/README.md`).
- Decide whether viewer chat and viewer counts stay in Free (the code has never gated them; the website list follows the code).
- Elvanto import once its API can be checked against a real account.
- NDI output (needs the proprietary NDI SDK, excluded for now).

## Next candidates (Round 72 review)
- Show the video's position as a thin progress bar on the phone card, and let a tap on it jump there.
- The operator window's media bar does not say that the phone changed the volume; a small toast or the slider moving there would make it clear who changed it.
- Try the phone's video sound controls on a real phone over Wi-Fi during a service (here a phone-sized browser page on the same computer was used).
- Try the second screen on a real computer with two and three displays: the button, Esc, unplugging and plugging the projector back in during a service. (Here the displays were faked inside the app.)
- Leave LeurCast running over a day with the backup folder on a real OneDrive, Google Drive or Dropbox, check the backup appears there by itself, and restore it on a second computer.
- Try the sound routes with real sound cards on the church computer: each row's Test, then a video, an audio slide, the camera, the music and the preview, each heard only where it was sent.
- Run the Speed and quality check on the real projector computer with the projector connected, and send the table.
- Try vMix and OBS control against a real vMix and a real OBS 28+ (with and without passwords), and note the versions. (The protocols were written from their documentation as remembered, not tested against the programs.)
- Soak test: a premium live countdown in Full and in Lighter for 15–20 minutes on the real projector PC.
- Owner steps: ask Bitfocus for the module repository, push both tags, submit v1.0.0 and then v1.1.0 (`docs/COMPANION-PUBLISHING.md`); deploy the licence server, connect the shop's webhook and set `LICENSE_SERVER` (`tools/license-server/README.md`).
- Decide whether viewer chat and viewer counts stay in Free (the code has never gated them; the website list follows the code).
- Elvanto import once its API can be checked against a real account.
- NDI output (needs the proprietary NDI SDK, excluded for now).

## Next candidates (Round 71 review)
- The phone's live picture says "Nothing live" while a Quick show video plays (the video is not a slide); show the video's name there instead.
- A volume slider for the screen video on the phone, like the background music card.
- Try the second screen on a real computer with two and three displays: the button, Esc, unplugging and plugging the projector back in during a service. (Here the displays were faked inside the app.)
- Leave LeurCast running over a day with the backup folder on a real OneDrive, Google Drive or Dropbox, check the backup appears there by itself, and restore it on a second computer.
- Try the sound routes with real sound cards on the church computer: each row's Test, then a video, an audio slide, the camera, the music and the preview, each heard only where it was sent.
- Run the Speed and quality check on the real projector computer with the projector connected, and send the table.
- Try vMix and OBS control against a real vMix and a real OBS 28+ (with and without passwords), and note the versions. (The protocols were written from their documentation as remembered, not tested against the programs.)
- Soak test: a premium live countdown in Full and in Lighter for 15–20 minutes on the real projector PC.
- Owner steps: ask Bitfocus for the module repository, push both tags, submit v1.0.0 and then v1.1.0 (`docs/COMPANION-PUBLISHING.md`); deploy the licence server, connect the shop's webhook and set `LICENSE_SERVER` (`tools/license-server/README.md`).
- Decide whether viewer chat and viewer counts stay in Free (the code has never gated them; the website list follows the code).
- Elvanto import once its API can be checked against a real account.
- NDI output (needs the proprietary NDI SDK, excluded for now).

## Next candidates (Round 70 review)
- Try the second screen on a real computer with two and three displays: the button, Esc, unplugging and plugging the projector back in during a service. (Here the displays were faked inside the app.)
- Leave LeurCast running over a day with the backup folder on a real OneDrive, Google Drive or Dropbox, check the backup appears there by itself, and restore it on a second computer.
- Video posters for the phone picker when ffmpeg made none (today such a video shows a grey tile with its name).
- From the phone: pause or stop a video it started (today the operator's playback bar does that).
- Try the sound routes with real sound cards on the church computer: each row's Test, then a video, an audio slide, the camera, the music and the preview, each heard only where it was sent.
- Run the Speed and quality check on the real projector computer with the projector connected, and send the table.
- Try vMix and OBS control against a real vMix and a real OBS 28+ (with and without passwords), and note the versions. (The protocols were written from their documentation as remembered, not tested against the programs.)
- Soak test: a premium live countdown in Full and in Lighter for 15–20 minutes on the real projector PC.
- Owner steps: ask Bitfocus for the module repository, push both tags, submit v1.0.0 and then v1.1.0 (`docs/COMPANION-PUBLISHING.md`); deploy the licence server, connect the shop's webhook and set `LICENSE_SERVER` (`tools/license-server/README.md`).
- Decide whether viewer chat and viewer counts stay in Free (the code has never gated them; the website list follows the code).
- Elvanto import once its API can be checked against a real account.
- NDI output (needs the proprietary NDI SDK, excluded for now).

## Next candidates (Round 69 review)
- Try the second screen on a real computer with two and with three displays: the button, Esc, and unplugging a display while it is full screen. (Here Xvfb has one monitor, so the displays were faked inside the app.)
- Leave LeurCast running over a day and check the automatic backup appears on its own; point the folder at a cloud-synced folder (OneDrive, Google Drive) and restore from it on a second computer.
- Quick show a video from the phone (the photo list could show videos with a play badge).
- Show how much disk the media folder uses in Storage cleanup, beside what can be freed.
- Try the sound routes with real sound cards on the church computer: each row's Test, then a video, an audio slide, the camera, the music and the preview, each heard only where it was sent.
- Run the Speed and quality check on the real projector computer with the projector connected, and send the table.
- Try vMix and OBS control against a real vMix and a real OBS 28+ (with and without passwords), and note the versions. (The protocols were written from their documentation as remembered, not tested against the programs.)
- Soak test: a premium live countdown in Full and in Lighter for 15–20 minutes on the real projector PC.
- Owner steps: ask Bitfocus for the module repository, push both tags, submit v1.0.0 and then v1.1.0 (`docs/COMPANION-PUBLISHING.md`); deploy the licence server, connect the shop's webhook and set `LICENSE_SERVER` (`tools/license-server/README.md`).
- Decide whether viewer chat and viewer counts stay in Free (the code has never gated them; the website list follows the code).
- Elvanto import once its API can be checked against a real account.
- NDI output (needs the proprietary NDI SDK, excluded for now).

## Next candidates (Round 68 review)
- Run the Speed and quality check on the real projector computer with the projector connected (and once while streaming), and send the table; adjust the Smooth/Acceptable thresholds or Automatic's 40 fps switch from real numbers. (This container draws with software, so every test was Slow here, as expected.)
- Quick show from the phone: pick a photo or video from the media library on the phone (needs thumbnails served to the phone).
- Phone quick text keeps line breaks (the phone's text is one line today).
- Try the sound routes with real sound cards on the church computer: each row's Test, then a video, an audio slide, the camera, the music and the preview, each heard only where it was sent.
- Try vMix and OBS control against a real vMix and a real OBS 28+ (with and without passwords), and note the versions. (The protocols were written from their documentation as remembered, not tested against the programs.)
- Soak test: a premium live countdown in Full and in Lighter for 15–20 minutes on the real projector PC.
- Owner steps: ask Bitfocus for the module repository, push both tags, submit v1.0.0 and then v1.1.0 (`docs/COMPANION-PUBLISHING.md`); deploy the licence server, connect the shop's webhook and set `LICENSE_SERVER` (`tools/license-server/README.md`).
- Decide whether viewer chat and viewer counts stay in Free (the code has never gated them; the website list follows the code).
- Elvanto import once its API can be checked against a real account.
- NDI output (needs the proprietary NDI SDK, excluded for now).

## Next candidates (Round 67 review)
- Try the sound routes with real sound cards on the church computer: each row's Test, then a video, an audio slide, the camera, the music and the preview, each heard only where it was sent. (Here the container has no sound cards; the routes were checked by the sink id each element was given.)
- Quick show: a "lower third" option (the words in a strip at the bottom over the current slide) and a font size, if the plain full-screen text is not enough.
- Quick show from the phone remote (type words or pick a photo on the phone).
- Try vMix and OBS control against a real vMix and a real OBS 28+ (with and without passwords), and note the versions; include a scene switched in OBS itself, which should light up in LeurCast within a moment. (The protocols were written from their documentation as remembered, not tested against the programs.)
- Soak test: run a premium live countdown in Full and in Lighter for 15–20 minutes on the real projector PC, and note the frame rate (`data-fps` on the canvas) and the CPU; adjust Automatic's 40 fps threshold if needed.
- Owner steps: ask Bitfocus for the module repository, push both tags, submit v1.0.0 and then v1.1.0 (`docs/COMPANION-PUBLISHING.md`); deploy the licence server, connect the shop's webhook and set `LICENSE_SERVER` (`tools/license-server/README.md`).
- Decide whether viewer chat and viewer counts stay in Free (the code has never gated them; the website list follows the code).
- Elvanto import once its API can be checked against a real account.
- NDI output (needs the proprietary NDI SDK, excluded for now).

## Next candidates (Round 66 review)
- Try vMix and OBS control against a real vMix and a real OBS 28+ (with and without passwords), and note the versions; include a scene switched in OBS itself, which should light up in LeurCast within a moment. (The protocols were written from their documentation as remembered, not tested against the programs.)
- Soak test: run a premium live countdown in Full and in Lighter for 15–20 minutes on the real projector PC, and note the frame rate (`data-fps` on the canvas) and the CPU; adjust Automatic's 40 fps threshold if needed.
- Add several fonts from one collection at once (tick the ones wanted instead of adding the file again).
- Photo colour for the original Scenes designs (Christmas, Forest…): they are drawn shapes, not photos, so it would need a filter over the whole design except the digits.
- Owner steps: ask Bitfocus for the module repository, push both tags, submit v1.0.0 and then v1.1.0 (`docs/COMPANION-PUBLISHING.md`); deploy the licence server, connect the shop's webhook and set `LICENSE_SERVER` (`tools/license-server/README.md`).
- Decide whether viewer chat and viewer counts stay in Free (the code has never gated them; the website list follows the code).
- Elvanto import once its API can be checked against a real account.
- NDI output (needs the proprietary NDI SDK, excluded for now).

## Next candidates (Round 65 review)
- Try vMix and OBS control against a real vMix and a real OBS 28+ (with and without passwords), and note the versions; include a scene switched in OBS itself, which should light up in LeurCast within a moment. (The protocols were written from their documentation as remembered, not tested against the programs.)
- Soak test: run a premium live countdown in Full and in Lighter for 15–20 minutes on the real projector PC, and note the frame rate (the canvas shows it as `data-fps`) and the CPU; adjust Automatic's 40 fps threshold if it turns light too soon or too late.
- Scene colour for the photo designs too (a hue turn on the SVG), and a brightness control for live scenes.
- Let a running export be cancelled from the progress card (stop ffmpeg and leave the loop out).
- Font collections (.ttc): offer each font in the file.
- Owner steps: ask Bitfocus for the module repository, push both tags, submit v1.0.0 and then v1.1.0 (`docs/COMPANION-PUBLISHING.md`); deploy the licence server, connect the shop's webhook and set `LICENSE_SERVER` (`tools/license-server/README.md`).
- Decide whether viewer chat and viewer counts stay in Free (the code has never gated them; the website list follows the code).
- Elvanto import once its API can be checked against a real account.
- NDI output (needs the proprietary NDI SDK, excluded for now).

## Next candidates (Round 64 review)
- Try vMix and OBS control against a real vMix and a real OBS 28+ (with and without passwords), and note the versions; include a scene switched in OBS itself, which should light up in LeurCast within a moment.
- Run a premium live countdown for a whole pre-service (15–20 minutes) on the real projector PC and watch the frame rate and CPU; if a modest PC struggles, offer a lighter mode (fewer sparks, 30 frames a second).
- Live designs: let the operator change more than the two ring colours (the scene's own sky and light colours are drawn in code, so they stay as designed).
- Read a font file's own name, weight and style from its name table (TTF/OTF, and WOFF/WOFF2 after unpacking) instead of guessing from the file name.
- Show a progress bar while a large loop is made smaller on export (a long video can take minutes).
- Owner steps: ask Bitfocus for the module repository, push both tags, submit v1.0.0 and then v1.1.0 (`docs/COMPANION-PUBLISHING.md`); deploy the licence server, connect the shop's webhook and set `LICENSE_SERVER` (`tools/license-server/README.md`).
- Decide whether viewer chat and viewer counts stay in Free (the code has never gated them; the website list follows the code).
- Elvanto import once its API can be checked against a real account.
- NDI output (needs the proprietary NDI SDK, excluded for now).

## Next candidates (Round 63 review)
- Try vMix and OBS control against a real vMix and a real OBS 28+ (with and without passwords), and note the versions; include a scene switched in OBS itself, which should light up in LeurCast within a moment.
- Countdown designs: offer to shrink a picture or video loop over 40 MB (ffmpeg) so it can travel.
- Countdown designer: the Name field keeps what it showed when a design is renamed from elsewhere (another window, an import of settings); make it follow the saved name.
- Let the operator add a font file of their own to LeurCast's font library (with a tick to confirm its licence allows sharing), so it can travel with designs.
- Owner steps: ask Bitfocus for the module repository, push both tags, submit v1.0.0 and then v1.1.0 (`docs/COMPANION-PUBLISHING.md`); deploy the licence server, connect the shop's webhook and set `LICENSE_SERVER` (`tools/license-server/README.md`).
- Decide whether viewer chat and viewer counts stay in Free (the code has never gated them; the website list follows the code).
- Elvanto import once its API can be checked against a real account.
- NDI output (needs the proprietary NDI SDK, excluded for now).

## Round 168
312. ~~A recording with its own size loses length on a busy PC, and its picture runs ahead of its sound.~~ Done in Round 168; to be confirmed on the church PC.
313. ~~A video put live while no audience screen has been opened stays on "loading", and the stream page starts it again about every 10 seconds (found while testing Round 168; with an audience screen open it plays normally).~~ Done in Round 172.

## Round 169
314. ~~A recording with its own size has its picture ahead of its sound, most of all for videos, and drops to 10 pictures a second without need.~~ Done in Round 169; to be confirmed on the church PC.
316. ~~A recording with its own size next to the feed for OBS has no camera, drops to 10 pictures a second and disturbs the feed; loop videos are made during the feed.~~ Done in Round 170; to be confirmed on the church PC.
317. ~~When an own-size recording cannot keep up next to the feed, its first file (about the first 10 to 16 seconds) is short and out of step.~~ Done in Round 173: the program is saved beside it from the start.
315. ~~When LeurCast draws such a recording itself, a change of microphone still leaves about 2 seconds out.~~ Done in Round 173 (about 0.2 s of repeated picture is left here).

## Round 171
318. ~~Nothing says that the microphone is silent while only the feed or a recording runs, or while a video plays.~~ Done in Round 171. A microphone heard before is reported after 3 minutes of silence; to be tried in a service with noise suppression on.

## Round 172
319. ~~The camera stands still on the stream while a video loads and as it ends.~~ Done in Round 172; to be confirmed on the church PC. With two processor cores about 0.3 s is left at a video's start here (nothing with four).

## Round 173
320. ~~The first seconds of the feed for OBS are old and late pictures, and OBS stays that much later.~~ Done in Round 173; to be confirmed on the church PC. A stream to YouTube and a recording that start the pipeline themselves still begin with those pictures.

## Round 174
321. ~~Unused files in the Media library could list files used in presentations, scenes, countdowns, props or layouts.~~ Done in Round 174.
322. ~~A video black on the stream when a file with the same number was kept in the stream page's cache.~~ Done in Round 174. ~~A file replaced during a running stream stays the old one until the stream is started again.~~ Done in Round 175.

## Round 175
323. ~~Background music switched on in the stream mixer was not heard on the stream (the stream page was refused the sound file).~~ Done in Round 175.
324. The log's memory lines have no processor figure for ffmpeg, only its memory. **Open**; the whole computer's processor use is in the same line.

## Round 176
325. ~~The audience screen went on playing the old video after its file was replaced, found again or made smoother.~~ Done in Round 176.
326. ~~Background music on the stream did not get quieter under a video, and Repeat one had a short silence.~~ Done in Round 176. Camera sound does not lower the music on the stream (it does in the room). **Closed in Round 223** unless someone asks for it.
327. A video replaced while a countdown on the stream shows it: the countdown's own frame may keep the old one until the stream or feed is started again. Seen on the feed and fixed in Round 188.

## Round 177
328. ~~No warning when the feed for OBS has no sound.~~ Done in Round 177.
329. ~~Designed countdowns look plain on the stream in a development run.~~ Done in Round 177.
330. The camera stood still for 0.94 s as a picture slide came on (a user's recording, Round 175). Not reproduced here with small or 24-megapixel pictures. Round 177 logs which step takes the time. **Church PC list.**
331. A user's laptop microphone gives digital silence except for loud sounds: probably noise suppression in Windows or the driver. **Church PC list**: to be checked with Audio enhancements off.

## Round 178
332. ~~The picture is slightly ahead of the microphone, differently at each start.~~ Done in Round 178; to be confirmed on the church PC (`Stream microphone:` and `Recording microphone:` lines in the log).
333. ~~The microphone slides up to 0.1 s out of sync in a long recording, then jumps back.~~ Done in Round 178.
334. ~~Nothing in LeurCast checks lip sync in a file.~~ Done in Round 178. It needs WebGL 2 (a working graphics driver) and 40 seconds of a clearly visible speaker; a very small face gives "not clear".
335. The time inside a camera or capture card before its picture reaches the computer cannot be measured. LeurCast allows one picture for it. A device that holds more (some HDMI capture cards) needs the slider. **By design.**
336. The operator window may read local files (`file:`), as Electron allows by default. Nothing uses it and no way in was found. Serving the window from its own address would close it; that is a larger change. **Open.**
337. ~~27 old round patches (`leurcast-round*.patch`) are in the repository.~~ Removed in Round 179; new ones are ignored by git.

## Round 179
338. ~~The slide designer had few tools and showed no animations.~~ New in Round 179: [slide-editor-round179.md](slide-editor-round179.md).
339. ~~The stream page (OBS, vMix, streaming, recordings) ignored clicks, most object effects and a slide's own transition.~~ Done in Round 179.
340. ~~The transparent browser source was black where the slide was empty.~~ Done in Round 179.
341. ~~Background removal takes away a plain, even background only.~~ Done in Round 180: Cut out the person.
342. Objects follow no drawn path in the timeline; paths from PowerPoint still play. **Open.**
343. ~~A file to share one design between churches is not there.~~ Done in Round 180.

## Round 180
344. ~~The tour's frame was beside the part it describes at any interface scale but 100%.~~ Done.
345. ~~A camera that could not be opened took the working one off the stream; the camera preview could hold the camera the stream wanted.~~ Done.
346. A camera placed on a slide shows on the stream only while no audience or second screen is open, because Windows gives a camera to one program window at a time. With a screen open, the stream shows the camera's name in that place; the camera layouts of the stream are the way to have both. **By design.**
347. Cutting out a person needs a working graphics driver and is best with people near the camera; small people far away are not found. **By design.**

## Round 181

Done: online lyrics in Songs, live animation preview with Apply and Cancel, move paths in the Animate panel.

348. Google itself could not be opened where this was built (its network does not allow it); the panel was tested with stand-in pages that refuse framing as Google does. Google may ask for consent or for a "not a robot" check in the panel; those are answered there as in any browser. **To check on the church PC.**
349. Pages that do not let words be selected give nothing to bring in; they are opened in the computer's own browser instead. LeurCast does not work around it. **By design.**
350. The panel has one page at a time, without tabs. **Open.**

## Round 182

Done: Import this song (find the words on the open page, check, slides, four destinations), buttons around the slide free again.

351. Real lyrics sites and Google could not be opened where this was built; finding the words was tested with stand-in pages built in eight different ways. A site built in yet another way may give nothing, or too much; the words are always shown for checking first. **To check on the church PC.**
352. LeurCast cannot know whether a church may use a song. It shows the source and asks; it does not look licences up. **By design.**
353. ~~Chords on a page are not turned into chord charts.~~ Done in Round 183.

## Round 183

Done: chords above or inside the words are kept as song chords, repeated parts written out, changed words are not lost by closing the window.

354. ~~A page that puts every word in a box of its own with its chord on top comes in as one word per line.~~ Done in Round 184.
355. If a page has lost the spaces in its chord lines, the chords stand near the start of the line; the window says so and the chord editor moves them. **By design:** LeurCast does not guess.
356. ~~Chord names in German or Do-Re-Mi writing (H, Sol) are not recognised.~~ Done in Round 184.

## Round 184

Done: Check songs, chords and repeats in song files, ChordPro import, German and Do-Re-Mi chords, pages with a box per word.

357. German minor chords in small letters (a, d, e) are only read in a song that also has an H or a Fis. Without one they could be words. **By design.**
358. ~~Songs can be read from ChordPro files but not saved as one.~~ Done in Round 187.
359. Put them back in Check songs works until LeurCast is closed; after that a backup has the old songs. **By design.**

## Round 185

Done: cues, timelines and start times stay with their own slide, item or service; arrangements in song files and backups; complete restore of settings on another computer.

360. Backups made before Round 185 do not contain song arrangements, and do not say which service their timelines and start times belong to: a restore leaves those as they are. **By design:** make a new backup.
361. When a song already in the library is met again in a backup or playlist package, the library's song is kept as it is, also when only the other one has arrangements. Round 187 adds the arrangements it does not have; everything else of it stays. Done.
362. A slideshow prop or scene step that shows one of the app's own templates (not a copy of it) is left out when settings are restored on another computer. Round 187: cannot happen, as neither can be given one of the app's own templates. Closed.

## Round 186

Done: one place for everything that runs when LeurCast closes; no more listener warning at the start.

## Round 187

Done: songs saved as ChordPro (358), arrangements added to songs already here (361); 362 closed.

## Round 188

Done: imports of a whole library (size, number and speed), arrangements from song files, notes after a playlist import, replaced files in the stream's countdown frame (327).

## Round 189

Done: the silent limits found after Round 188 (1,000 songs, 500 presentations, 500 imported files, 300 slideshow photos, the newest 120 photos and videos on phone and desk).

363. ~~The technician desk gets the first 500 music files of the library by name; others can be played from a music playlist.~~ Done in Round 221: up to 5,000.

## Round 190
364. Extra outputs were not opened by themselves when LeurCast starts. **Done in Round 192** (a tick for each output; needs more than one display).
365. Extra outputs leave out live cameras and web pages: a camera can be opened by one window only, and a web page would load a second time. **Web pages done in round 195; cameras open.**
366. Try extra outputs on a real LED processor and on Windows with display scaling (125%, 150%), and Find lyrics with the real search engines: the advertising rules follow their pages and may need updating. **Church PC list.**

## Round 191
367. The turned frame around objects at different angles is remembered until LeurCast closes; after a restart it is level again (the objects keep their angles). **Done in Round 192** (kept on this computer, not in the presentation).

## Round 193
369. ~~Glow, block, long shadow and pressed letters do not show on curved words (outline, sticker and hollow do).~~ Done in Round 221, with the other effects that were missing there (lift, splice, echo, glitch, neon).
370. A slide that uses a new shape, effect or transition needs this version or later on any other computer it is opened on. **By design.**
371. Audience screen: with the older Crossfade, Wipe, Cover, Drop and Circle transitions the old words stay until the transition ends, then vanish. The new transitions take them away as they go. **Done in Round 194.**

## Round 192
368. ~~The phone preview in Phone remote design logs a blocked home-screen icon (`app-icon.png`). Nothing is missing on screen.~~ Done in Round 199; checked again in Round 221: the preview asks for no icon.

## Round 195
372. The stage and extra outputs follow a web page only while an audience screen is open. Without one, the stage shows its own copy, which stays on the first page. **By design.**
373. When a slide holds more than one web page, only the first is followed; the others show a card on the stage and extra outputs. **By design** (440).

## Round 196
374. Going back with Previous to a web presentation starts it at its first page (the page is loaded again), not at its last. ~~Open.~~ Done in Round 222.
375. The end of a web presentation was checked with stand-in decks; Canva, Google Slides and PowerPoint for the web themselves could not be opened where LeurCast is built. **To be confirmed on the church computer.**

## Round 225
446. The service order does not show which item holds a slide with "Text too long"; the mark is on the slide cards of the chosen item only. **Done in Round 226.**

## Round 224
444. During a rehearsal, phones and the technician desk still show the clock of the service, not the one of the rehearsal. **Done in Round 227.**
445. Practising a countdown item restarts the main countdown's timer, because there is one for both. While the audience is looking at that countdown, do not practise one. **Done in Round 227** (practised, it has its own screen and timer).

## Round 223
441. The first Next on a second web slide show was lost now and then, since Round 222 keeps the one before it open: the page's own process had not yet heard that it has the keyboard. LeurCast now waits for the page's answer, a few thousandths of a second as a rule and 0.25 s at most. **Done in Round 223.**
442. Next pressed quickly through a web slide show left LeurCast unsure at the last page. The page a quick press finds now tells whether the press before it turned. **Done in Round 223.** Like 437, tried with test pages only.
443. All entries marked Open were gone through; those that later rounds had already solved were closed. The others are now marked as one of: closed, **By design**, **Church PC list** (`docs/hardware-checklist.md`, section 9: works here, needs the real equipment), or **Open** (could still be built).

## Round 222
437. The page that a web slide show was left on was tried with test pages, not with real Canva or Google Slides pages, which need a check on the church PC. **Church PC list.**
438. Only the last web slide show is kept, for 15 minutes. An older one starts at its first page again, and so does the stream's own copy, which is used only while no audience screen is open. **By design.**
439. Make two slides is not offered for a slide with click animations or a playing file. **By design.**
440. Two web pages on one slide (373) were left out on purpose: the cost is high and the need is rare. **By design.**

## Round 221
435. The tutorials about cameras, the stream and OBS were tried with a test camera, a stand-in for the streaming service and a program that reads the feed; not with real cameras, a real channel or the real OBS. **Church PC list.**
436. **Pick several** is on the song's page and in the song editor. Presentations still need Ctrl or Shift to pick several slides. ~~Open.~~ Done in Round 222.

## Round 219
434. For six hours after its time, a countdown to a time of day stands at zero; whoever prepares the next day's service in those hours sees the end text, with a line in the editor that says why. **By design.**

## Round 218
432. The chapters about OBS, vMix, the Stream Deck, MIDI, stage lights and the technician desk were compared with the app, with a stand-in for OBS. None was tried with the real program or device in this round. **Church PC list.**
433. The manual's pictures are made on Linux with practice data; small things such as fonts can look a little different on Windows. **By design.**

## Round 217
430. The manual describes PTZ cameras, green screen, two cameras at once and the services (YouTube, Facebook, Twitch) from the app and its own checks; none of them was tried with real equipment or a real account in this round. **Church PC list.**
431. ~~With a narrow right column, **Send to stream** and **Follow audience** are cut off (“Send to stre…”) while both show. The full name is in the hint.~~ Done in Round 221.

## Round 216
428. A countdown or timer **to a time of day** stops at zero since Round 219 and shows “When it reaches zero”. **Done.**
429. The manual as a PDF was 25 MB with fifteen chapters (Round 217). Round 218 puts the pictures in as JPEG: 15 MB with all 24. **Done.**

## Round 215
426. ~~**Play on audience screen** in the Media library does not open the audience screen; when it is closed, only the playback bar shows that something plays. The manual says so.~~ Done in Round 221 for videos; a sound file needs no screen.
427. Web pages are described with a practice page; each website has its own buttons and rules, which the manual cannot cover. **By design.**

## Round 214
424. Names made while the app runs (the tabs, effects and ready looks of the slide designer) are not seen by the manual's test; those in the manual were compared with the app by hand. See 422. **By design.**
425. The manual names the kinds of designs, shapes and effects, not each one: there are hundreds, and each shows what it is. **By design.**

## Round 213
420. The manual has all its chapters since Round 218 (24). **Done.**
421. The manual is in English; button and key names follow the app's language and settings, the pictures do not. A translation needs a native reader (as 409). **Same as 409.**
422. The test finds buttons whose names are written in the screen's file. A button that is only a picture with a name made while the app runs must be added by hand. **By design.**
423. The pictures are taken again by hand (`npm run manual:pictures`) after a change of the look; nothing compares them with the app. **Open.**

## Round 212
416. ~~No tutorial yet for the slide designer, streaming, recording, cameras or OBS. Each is one more text file.~~ Done in Round 221.
417. The tutorials are in English; button and key names follow the app's language and settings. A translation needs a native reader (as 409). **Same as 409.**
418. ~~A tutorial that is stopped halfway starts again at step 1. Finished ones are remembered on that computer, not per person.~~ Done in Round 221 (a tutorial goes on at its step; the list is still per computer, not per person).
419. The practice song and service stay in the library; the tutorial says how to delete them. **By design.**

## Round 211
413. The handbook is in English; key and button names follow the app's settings and language. A translation needs a native reader (as 409). **Same as 409.**
414. A church cannot add its own chapter inside LeurCast; the printed handbook has lines for notes and phone numbers. **Open.**
415. ~~Some long help articles (PowerPoint import, countdown designer, performance) are still dense and can be rewritten as steps.~~ Done in Round 221.

## Round 210
409. The help articles are in English only; the search understands common Tagalog words. A translation needs a native reader. **Open.**
410. The help articles have no pictures yet; the User Manual has them (**Round 213**). **Done.**
411. Over an editor, Help says where something is but Show me is off, so that the editor is not closed by surprise. **By design.**
412. Guided tutorials and the complete User Manual: proposed in Round 209. The handbook is **done in Round 211**, the tutorials in **Round 212**; the manual in **Rounds 213 to 218** (see 420). **Done.**

## Round 209
406. The phone remote and the technician desk show the ready-made messages but cannot change the list; that is done in Chat on the main computer. **By design.**
407. ~~The song editor deletes and duplicates one slide at a time, also when several are picked.~~ Done in Round 221.
408. ~~Picking several slides in the song editor needs a keyboard (Ctrl or Shift); on a touch screen they are moved one by one.~~ Done in Round 221 (Pick several).

## Round 208
401. The desk's monitor has no sound, and a video in it can be a fraction of a second beside the audience screen. **By design.**
402. With the audience screen closed, the desk shows a card for a web page instead of its picture: there is no page to picture then. **By design.**
403. The phone remote still shows videos by their poster, and cameras at 5 pictures a second, to keep phones and Wi-Fi light. **By design.**
404. The camera pictures were measured with test cameras on one computer. The church PC with its two cameras and an iPad over Wi-Fi is not measured. **Church PC list.**
405. ~~Several slides at once cannot be dragged in the song editor.~~ Done in Round 209.

## Round 207
399. “Text too long” is not checked for text that lies partly outside the slide, or is turned or curved, and not on the phone remote, the technician desk or a second screen with another layout. **Done in Round 225** for the phone, the desk and the second screen (its own looks make long words smaller). Boxes placed partly outside, turned or curved stay unchecked: **by design**, they were put there on purpose.
400. ~~The mark cannot split a long slide by itself; Lines per slide does it for songs only.~~ Done in Round 221 for songs (Make two slides). Done in Round 222 for presentations, except slides with click animations.

## Round 206
393. The large stage message has one size and place; it cannot be moved in the stage editor. **By design.**
394. ~~The phone remote and the technician desk cannot send a large or flashing message or the operator's ready-made ones.~~ Done in Round 209.
395. A mark on the slide card when the text does not fit the screen (Q206-05 in `docs/qa-defects.md`). **Done in round 207.**
396. Song search finds the typed words only as they stand together. **Done in round 207.**
397. The rehearsal on the church PC that the QA report asks for (projector, cameras, mixer, unlisted stream, two hours). **Church PC list.**
398. The slow memory rise of the audience window (Q206-08). **Closed in round 207: not a fault of LeurCast, the test tool caused it.**

## Round 205
392. Messages to a screen from Chat always use the lower third; another place is chosen in Timers › Quick overlay. **By design.**

## Round 204
390. During a rehearsal the stage display and the service clock stand still, so the planned time cannot be tried out there. **Done in Round 224.**
391. The planned time left is not on the phone remote or the technician desk, only on the stage tablets. **Done in round 205.**

## Round 203
388. The question about a damaged library is only in English: the chosen language is stored in the library itself. **Done in Round 229** (also kept in a small file; the reason why a backup did not work stays in English).
389. Files listed again after a recovery without their names are called "Recovered picture 1" and so on, and have to be renamed by hand. **By design.**

## Round 202
386. The translations were written without a native reader. Churches that use them can send better words. **Open.**
387. In the smallest window (1100 pixels) at an interface scale of 160%, the top bar's search and mode switch still lie under the screen buttons, and the bottom bar must be scrolled. **Done in round 203** (the bottom bar still scrolls; Black screen stays in view).

## Round 201
385. A fine-grained GitHub token that can see the releases repository but not write to it is only noticed when the upload starts: GitHub does not say it beforehand. **Open.**

## Round 200
384. The live camera pictures are in the operator window and on the technician desk, not on the phone remote. **Done in round 201.**

## Round 199
380. The slide designer has very little room left for the slide in a 1100-pixel window at 160% interface scale with both side panels open; closing a panel helps. It could close one by itself. **Done in round 200.**
381. English names in the Arabic interface are cut at their beginning, not their end. **Done in round 200.**
382. Many newer labels are only in English in the other 13 languages. Round 202 translated 18 of the most used ones. **Open.** The texts of Round 229 (the question about a damaged library) are not checked by native readers either.
383. A focused column edge cannot be moved with the arrow keys: they belong to Next and Previous (clickers), also there. Dragging and double-click work. **By design.**

## Round 198
378. Live camera pictures on the technician desk were tested with test cameras on Linux only. Real USB cameras on Windows (several on one hub, a camera OBS has) are to be tried on the church computer. **Church PC list.**
379. The same live pictures could stand in the operator window (Camera on bar) and on the phone remote. **Done in round 200 for the operator window; the phone remote is 384.**

## Round 197
376. A motion loop is a still picture on the stage display, and only its name on a stage tablet, so that no second copy has to be drawn. **By design.**
377. The Framed layout has no speaker notes. A framed layout with a notes box that appears only when the slide has notes would serve both. **Done in round 198.**
