# LeurCast QA report, Round 206

Tested build: Round 205. Date: 27 December 2026. The faults are in `docs/qa-defects.md`.

## 1. Executive summary

LeurCast held up well. No test crashed it or lost data. One fault can be seen by the audience: very long text is cut off (Q206-05). Eight faults were found: one HIGH, five MEDIUM, two LOW, none CRITICAL. Six are fixed in the Round 206 fixes and passed their retest; one needs a decision and one needs a longer look.

**Decision: CONDITIONAL GO.** The conditions are in section 20.

**Added in Round 207.** Q206-05 is fixed (slides with too much text are marked). Q206-08 was not a fault of LeurCast: the test tool kept a copy of every video in the window's memory. Without it the audience window stays level (`docs/qa-defects.md`). So conditions 4 and 5 in section 20 no longer apply; the others do. The rest of this report is left as it was written.

**What this test cannot say.** It ran on Linux in a virtual machine with a virtual screen, not on Windows with a projector. The stream went to a private receiver on the same machine, not to YouTube or Facebook. The long run lasted one hour, not two, four or eight.

## 2. System architecture overview

| Part | What it does |
|---|---|
| Main process | Owns the library (SQLite, `library.db`), settings, media files, live state, playback clock, stream, recording, backups and the web server. The only part that changes data |
| Operator window | The control surface. Asks the main process for every change through a checked bridge |
| Audience, stage, second screen, extra outputs | Show what the main process says. No controls, no file access, all in the browser's sandbox |
| Web server | Off until it is turned on. Phone remote, technician desk, stage tablets, pages for OBS and vMix, Control API |
| Stream and recording | ffmpeg as separate programs: one encoder, and one sender for each destination |

The live state is in one place only (the main process). That is why a window can crash and come back with the right slide.

## 3. Module inventory

Songs and Song Studio; Presentations and Slide Designer; Bible; Media library, motion loops, music; Playlists (service order, service clock, templates); Timers, messages, props, countdowns; Audience, stage, second screen and extra outputs with their layout editors; Phone remote; Technician desk; Chat (phones and viewers); Streaming (layouts, scenes, mixer, several destinations); Recording; Cameras and PTZ; OBS, vMix, Companion, Control API, MIDI, DMX; Macros, looks, schedules; CCLI report; Backups, storage cleanup, recovery; Licence; Updates; Help; interface in 14 languages.

## 4. Statistics

Checks run in the real app on the Round 205 build:

| Area | Passed | Failed |
|---|---|---|
| Presentation engine | 14 | 1 (Q206-02) |
| Songs and lyrics | 19 | 1 (Q206-05) |
| Scripture | 21 | 1 (Q206-03) |
| Media library and database | 12 | 1 (Q206-04) |
| Media import | 14 | 0 |
| Media playback | 21 | 1 (Q206-06) |
| Displays and stage | 10 | 0 |
| Phone remote and keys | 19 | 1 (Q206-01) |
| Security | 66 | 0 |
| Streaming | 17 | 1 (Q206-07) |
| Offline | 20 | 0 |
| Files, backup and restore, large library | 17 | 0 |
| Failure recovery | 5 | 0 |
| Layout and labels of 15 pages, 3 window set-ups | 45 | 0 |
| One hour of use: commands and errors, memory | 1 | 1 (Q206-08) |
| **Total** | **301** | **8** |

- **Blocked** (needs equipment or accounts that are not here): 9, listed in section 18.
- **Not tested:** the modules under "need more testing" in section 18.
- **Faults:** CRITICAL 0, HIGH 1, MEDIUM 5, LOW 2.
- **After the fixes:** 247 checks passed on the fixed build and 1 failed (Q206-05, still open). They cover the faulty areas and what lies around them, with 23 new checks for the fixes, 12 for the new messages and 8 for recording and encoder failure, which were run only there. Offline, backup, large library, layout and the one-hour run were not run again, because the fixes do not touch them.
- **Automated tests in the project:** all pass except one in `tests/round87.test.ts`, which needs a real network `ping` that this machine does not allow. The 10 end-to-end tests pass.

## 5. Functional results

Create, change, copy, reorder, search, delete, restore and delete for good work for songs, presentations and media, and were checked in the database, not only on the screen. Wrong input is refused with a clear message.

## 6. Presentation results

- 60 slide changes in a row: audience, stage and live state end on the same, right slide.
- Changing or deleting a presentation while it is live does not disturb the audience.
- 300 slides are created in about 0.1 s; a service with them opens in about 0.15 s.

## 7. Songs and Scripture results

- Sections, tags, chords, languages with accents, and odd search characters are right. Chords appear on the stage only.
- All five built-in Bibles install without the internet. Known verses and ranges were compared in the King James Version and the World English Bible.
- 3,000 songs: search takes 13 to 25 ms, the Songs page opens in 43 ms.

## 8. Media results

- MP4, MOV, WebM, AVI, MKV, MP3, WAV, M4A, AAC, OGG, FLAC, JPG, PNG, GIF, WebP and a 9000 × 6000 photo import and play or show.
- Empty, fake and unknown files are refused with a reason. BMP and TIFF are not supported.
- A cut-off MP4 is accepted at import without a warning (see section 19).

## 9. Display and stage results

- No controls and no private notes on the audience screen. The audience window cannot give commands.
- 1920 × 1080, 1024 × 768, 1080 × 1920 and 640 × 360 are filled correctly.
- A slide change reaches the audience and the stage in 14 to 36 ms.

## 10. Remote control results

- Sign-in, roles, Next, Previous, go to a slide, Black and Clear work. A press is live after 11 to 85 ms.
- Three phones pressing at the same time: every press counts (see Q206-01 for the exception).
- When the connection goes, the phone says so. Turning the remote off ends every sign-in.

## 11. Streaming results (private receiver only)

| Condition | Result |
|---|---|
| Steady | Live after about 3.5 s, 30 pictures a second, H.264 and AAC received |
| 400 ms delay | Stays live |
| Line slowed to 700 kbit/s | Stays live; skips pictures, sound goes on |
| Nothing gets through for 12 s | Stays live (this machine's buffers held the data; a real line may reconnect) |
| Line cut | "Reconnecting", comes back by itself |
| Encoder killed | Comes back by itself |
| No key, wrong kind of address | Refused with a reason |

Slides worked during every one of these. The stream key was not in the log, the settings, the window or a backup. The key is part of the sender's command line, so another program running under the same Windows user could read it; this is so for every tool that uses ffmpeg.

## 12. Offline results

Tested with no network at all: start, songs, Bibles, media, screens, stage, phone remote on the local network, saving and opening again. Functions that need the internet (updates, stock photos, connection test, online lyrics, Bible downloads, online activation) answer with a message and do not hang.

## 13. Database integrity results

- SQLite's own checks find nothing after all tests, after a forced stop and after a restore.
- A backup of 3,000 songs and media takes under 1 s (9 MB), a restore about 3 s. Restoring twice makes no duplicates. Damaged, cut and empty backups are refused and change nothing.
- A lost media file is reported and can be brought back from its first place.

## 14. Performance results

- Start: 1.0 to 1.3 s (2.5 s while other tests used the processor).
- **One hour** with audience, stage, 4 phones, a looping video, music and a slide every 2.5 s: 1,436 remote commands, 0 failed, no errors, no window lost. The operator window answered within 38 ms at every check. All of LeurCast together went from 1,049 MB after five minutes to 1,257 MB at the end; about half of that rise is the audience window (Q206-08).
- **Q206-08:** the audience window went from 145 to 248 MB in that hour and did not come down by itself. 6,480 slide changes without video or music level off at about 133 MB; the rise needs videos or music in between.

## 15. Security findings

- Nothing listens on the network until the remote is turned on.
- Every address without sign-in is refused. Path tricks, oversized and malformed requests, script text in names and commands without permission do nothing.
- The PIN locks after 5 wrong tries. `npm audit`: 0 known vulnerabilities.
- **Risk, not a fault:** someone on the same Wi-Fi can keep entering wrong PINs. New phones then have to wait 5 minutes; phones already signed in go on. Use a Wi-Fi of its own for the team.

## 16. Failure recovery results

| Failure | Result |
|---|---|
| Audience window crashes | Back by itself with the slide |
| Stage window crashes | Back by itself |
| Operator window crashes | Back in about 0.6 s; the audience keeps its slide |
| LeurCast killed by force | Library whole; at the next start it says what was on screen and offers "Show it again" |

## 17. Automated testing coverage

About 2,470 tests in 268 files, and 10 end-to-end tests that drive the real app. Round 206 adds tests for its new functions; the fixes patch adds one for every fix. The audit scripts themselves are not in the project: they need test media and take several minutes.

## 18. Outstanding risks

**Blocked here:** Windows itself; a real projector being unplugged and plugged in; a graphics-card encoder; real cameras and PTZ; a real sound mixer; YouTube, Facebook and other services; OBS and vMix; a real phone and tablet; runs of 2, 4 and 8 hours.

**Modules that need more testing:** cameras, OBS and vMix control, MIDI and DMX, Planning Center import, viewer chat, licence activation, automatic updates, extra outputs. They have automated tests, but this audit did not use them with real equipment.

## 19. Recommended improvements

1. Show a "Text does not fit" mark on slide cards (Q206-05).
2. Find songs that contain all the typed words, also when they do not stand next to each other. Today "holy river" finds only that exact phrase.
3. Warn at import when a video is cut off.
4. Finish the translations: with another language chosen, many buttons are still in English.
5. Let the PIN lock count for each phone first, so that one device cannot keep the others out.

## 20. Production readiness assessment

**CONDITIONAL GO.** Before relying on it in a service:

1. Use a build with the Round 206 fixes (done in the source; above all for Q206-06).
2. Hold one rehearsal of two hours or more on the church PC, with the projector, cameras and mixer. Unplug the projector once and plug it in again.
3. Stream that rehearsal to an **unlisted** YouTube event and watch it on another device.
4. During the rehearsal, note the memory of the audience window on the System page at the start and at the end (Q206-08).
5. Until Q206-05 is decided, keep long lyrics at 4 lines on a slide or fewer.

If the rehearsal passes, this becomes a GO.
