# LeurCast QA defect register

One list for all faults found by testing. A fault gets a number once and keeps it. Newest round first. How it was tested: `docs/QA-REPORT-ROUND-206.md`.

Severity: **CRITICAL** stops a service or loses data. **HIGH** disturbs a service and the operator is not told. **MEDIUM** a feature fails or misleads, with a way around it. **LOW** small.

## Round 208 (reported by the user, build tested: Round 207)

| ID | Module | Severity | In short | Status |
|---|---|---|---|---|
| Q208-01 | Technician desk | MEDIUM | A web presentation stays on its first slide in the monitor and on the slide card | Fixed in Round 208, retest passed with a local test page (Canva itself cannot be reached from the test computer) |
| Q208-02 | Technician desk | MEDIUM | The monitor is white while a video plays that begins white | Fixed in Round 208, retest passed. The user's own video was not available, so that this was their cause is likely, not proven |
| Q208-03 | Technician desk | LOW | The search box of the music library touches the list under it | Fixed in Round 208, retest passed at four screen sizes |
| Q208-04 | Technician desk | MEDIUM | Camera pictures move in five steps a second | Fixed in Round 208, measured below |
| Q208-05 | Icons | LOW | Delete icons are not red: the colour rule named a class that does not exist | Fixed in Round 208, retest passed |

Q208-04, three test cameras at 30 pictures a second, desk and LeurCast on one Linux computer:

| | Round 207 | Round 208 |
|---|---|---|
| Pictures a second, each camera | 5 | 15 |
| The same while streaming | 4.8 to 5 | 14.5 to 14.9 |
| One camera, no stream | not measured | 30 |
| From LeurCast to the desk's screen (middle / 95 %) | 43 / 47 ms | 13 / 17 ms |
| Desk that needs 0.4 s for every request | not measured | slows to 5 made a second, back above 12 when the delay ends |
| Stream while the desk looks: pictures sent in 5 s / waits / lost | 150 / 0 / 0 | 150 / 0 / 0 |

The tests are in `tests/round208.test.ts`.

## Round 206 (build tested: Round 205)

| ID | Module | Severity | In short | Status |
|---|---|---|---|---|
| Q206-01 | Phone remote / navigation | MEDIUM | Next presses that arrive together count as one when the service page is not open | Fixed in Round 206, retest passed |
| Q206-02 | PowerPoint import | MEDIUM | A deck of 301 to 500 slides is read and then refused | Fixed in Round 206, retest passed |
| Q206-03 | Scripture | LOW | "Jude 3" finds nothing | Fixed in Round 206, retest passed |
| Q206-04 | Media library | MEDIUM | "Used in" does not name presentations | Fixed in Round 206, retest passed |
| Q206-05 | Presentation engine | MEDIUM | A very long text runs off the audience screen without a warning | Fixed in Round 207 (a warning), retest passed |
| Q206-06 | Media playback | HIGH | A video that cannot play looks like an ordinary paused video | Fixed in Round 206, retest passed |
| Q206-07 | Streaming status | MEDIUM | The upload speed shows 0 kbps every other moment | Fixed in Round 206, retest passed |
| Q206-08 | Audience window | LOW | Memory rises slowly while slides, videos and music follow each other | Closed in Round 207: not a fault of LeurCast, the test tool caused it |

The tests for the fixes are in `tests/round206fixes.test.ts`.

### Q206-01 Next presses that arrive together are lost
- **Precondition:** a presentation is live, and the operator has another page open (Songs, Media).
- **Steps:** send ten Next commands from a phone in the same instant (what a phone does after a short Wi-Fi hiccup).
- **Expected:** the screen moves ten slides. **Actual:** it moves one (5 to 6).
- **Evidence:** 5 to 6 with ten commands at once; 5 to 15 with 60 ms between them. With the service page open, ten at once give ten. Ten fast key presses are right on every page.
- **Log:** nothing is written.
- **Cause (confirmed):** `step()` in `store.ts` counts from the live slide that the main process last confirmed. All ten commands were counted from slide 5.
- **Fix:** remember the slides that are on their way, and go on from the last one.
- **Retest of the fix:** passed on three pages, forwards and backwards, at the last slide, and with another slide chosen in between.

### Q206-02 PowerPoint with more than 300 slides
- **Steps:** import a deck of 301 slides. **Expected:** it is imported (the import promises up to 500). **Actual:** "The slides could not be created: Invalid slides."
- **Cause (confirmed):** `validate.ts` allowed 300 slides, `pptx.ts` 500.
- **Fix:** one limit, 500, and a message that names the limit.
- **Retest of the fix:** presentations of 301 and 500 slides are created; 501 is refused with the reason.

### Q206-03 Books with one chapter
- **Steps:** in Bible, type "Jude 3" or "Philemon 4-6". **Expected:** Jude 1:3; Philemon 1:4–6. **Actual:** no verses (read as chapter 3).
- **Way around:** "Jude 1:3".
- **Cause (confirmed):** `parseReference` always reads a bare number as a chapter.
- **Fix:** for Obadiah, Philemon, 2 John, 3 John and Jude a bare number is a verse. "Jude 1" stays the whole chapter.
- **Retest of the fix:** passed in the app with the King James Version; other books are unchanged.

### Q206-04 "Used in" leaves out presentations
- **Steps:** put a picture on a slide of a presentation, then open the picture in the Media library. **Expected:** the presentation is named, and Delete says that the file is used. **Actual:** "Nothing yet", and Delete does not warn.
- **Data at risk:** none. Deleting permanently was already refused for such files.
- **Cause (confirmed):** `mediaRepo.usage()` looked only at songs, themes and playlists.
- **Fix:** it also looks at presentations. **Retest of the fix:** passed.

### Q206-05 Very long text runs off the screen
- **Steps:** put about 600 characters of lyrics on one slide and show it. **Expected:** the words stay on the screen, or the operator is warned. **Actual:** the first and last lines are cut off on the audience screen. The operator gets no warning.
- **Way around:** Lines per slide (1 to 4), or a smaller text size.
- **Fix (Round 207):** the mark "Text too long" on slide cards and a note in the song editor, slide editor and slide designer. The words are still shown as they were: LeurCast warns and does not make them smaller.
- **Retest:** no mark on short slides, a mark on the long song slide and the long presentation slide; it goes away with smaller text and comes back; it follows the words area of the audience screen; 300 slides are measured without a mark. Not checked: text partly outside the slide, turned or curved text.

### Q206-06 A video that cannot play looks paused
- **Precondition:** the video file is missing from the media folder, or is damaged.
- **Steps:** play it. **Expected:** the operator is told that it cannot play, and why. **Actual:** the player shows "Paused" without a reason. The audience screen keeps the slide before it.
- **Log:** `Audience screen could not play "v": This file's format or codec is not supported.` (also for a missing file)
- **Cause (confirmed):** after the error LeurCast pauses the player; the player then reports "paused", and that report replaced the error.
- **Fix:** the error stays until something else is played, loaded or stopped. A missing file is called missing.
- **Retest of the fix:** passed for a damaged and a missing file. A good video after them plays, and ordinary pause and play are unchanged.

### Q206-07 Upload speed shows 0 kbps
- **Steps:** stream, and watch the speed on the Streaming page or the technician desk. **Expected:** about the speed that is set. **Actual:** 0 kbps most of the time, now and then the right figure or a wrong one.
- **Viewers:** not affected. The received file had the right quality.
- **Cause (confirmed):** ffmpeg reports each second twice, a moment apart, with the same size. The second report always gave 0.
- **Effect:** the advice "the internet upload may be too slow" could stay away.
- **Fix:** the speed is measured over at least half a second. Nothing about sending changed.
- **Retest of the fix:** 2,400 to 2,520 kbps shown for 2,500 set; it drops when the line is slowed to 700 kbit/s, and comes back.

### Q206-08 Memory of the audience window rises slowly
- **Steps:** one hour with a slide every 2.5 s, a video loaded and music started every 2.5 minutes, audience and stage open, 4 phones. **Expected:** the memory levels off. **Actual:** the audience window goes from 145 MB (after 4 minutes) to 248 MB, about 100 MB an hour, without coming down.
- **Effect seen:** none. No command failed and no error was reported. It matters on a computer with little memory in a long service.
- **Log:** nothing is written.
- **Cause (confirmed in Round 207): the test tool, not LeurCast.** The tool that drives the app in these tests also records the network traffic of every window. The recorder keeps a copy of each file the window loads, inside that window's memory: a 4.1 MB video 24 times in an hour is about 98 MB, the rise that was measured.
- **Proof:** the same work (a slide every 0.6 s, a video and music every 12 s) run twice at the same time, driven from inside the app without the tool:

  | Minute | Slides | Videos | LeurCast alone | Recorder on |
  |---|---|---|---|---|
  | 0 | 1 | 0 | 112 MB | 115 MB |
  | 1.1 | 111 | 6 | 161 MB | 176 MB |
  | 2.3 | 223 | 11 | 134 MB | 152 MB |
  | 4.5 | 447 | 22 | 133 MB | 173 MB |
  | 7.9 | 781 | 39 | 134 MB | 195 MB |
  | 9 (end) | 889 | 44 | 135 MB | 201 MB |

- **The full hour without the recorder** (finished after Round 207): 1,439 slides, 24 videos, none failed. 112 MB at the start, 133 MB after 7.5 minutes, 136 MB after 60 minutes: level.
- **Limits:** measured on Linux, with the audience window open and no phones or stage. On Windows, the System page shows the memory of each window.
- **In LeurCast:** the recorder is never switched on. The two places that use the browser's debugger (control of web pages, the lyrics browser) only send clicks, keys and the dark-mode hint.
- **Correction:** Round 206 suspected media players that are tidied late. That was wrong. No code was changed for this item.

## Checked and not a fault
- The phone's badge "SLIDE 1" on slide 9 came from the test itself. With a slide chosen in the app it says 9 / 12.
- After Stop, the encoder may need up to 8 seconds to end on a busy computer. It does end.
