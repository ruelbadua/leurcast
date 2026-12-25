# Round 167 report: C3, C4 and C5

All runs here: the built app (`electron-vite build`) on Linux (4 cores, software drawing under a virtual screen, no graphics card),
with a fresh test profile. The numbers on the church PC will differ; the steps to measure them there are at the end.

## C3: the last two built-in loops get their video

Before this round, 20 of the 22 built-in motion loops had a seamless video (Rounds 163–164). The other two were always drawn by
the processor, 30 times a second, on every screen and on the stream.

| Loop | Why it had no video | What changed | Period | Size | Made in (here) |
|---|---|---|---|---|---|
| Event Motion | CSS animation, which the maker could not stop and set per frame | the maker now pauses CSS animation and sets its time per frame, as it does the SVG clock; LeurCast reads CSS animation timings | 64 s | 8.0 MB (+ small copy) | 88 s |
| Worship Sunrise | six very slow layers (100–260 s); their timings only line up after 514,800 s (143 h) | those six layers retimed to 120 s and 240 s | 240 s | 24.8 MB | 350 s |

**What LeurCast accepts as CSS animation** (`cssAnimationDurations` in `src/shared/loopVideo.ts`): `animation:` shorthands that
repeat for ever (`infinite`), with no delay or a negative one. `alternate` counts as twice the duration. Anything else (longhand
`animation-duration`, a positive delay, a fixed number of runs) means no video: the loop is drawn, as before. Of the 22 built-in
loops only Event Motion uses CSS animation (all its animations are 16 s, plus 8 s `alternate`; its SVG animations are 4–64 s).

**Worship Sunrise retiming.** It changes how fast six layers move. Please look at it on a screen and say if you want the old
timings back; the loop is then drawn again, as before.

| Layer | Before | Now | Speed |
|---|---|---|---|
| Wave line 1 | 100 s | 120 s | 17 % slower |
| Wave line 2 | 110 s | 120 s | 8 % slower |
| Wave line 3 | 130 s | 120 s | 8 % faster |
| Cloud band | 180 s | 240 s | 25 % slower |
| Light rays (a) | 200 s | 240 s | 17 % slower |
| Light rays (b) | 260 s | 240 s | 8 % faster |

Everything else in the file is unchanged (157 animations of 20 s, 140 of 10 s). The first picture is the same.

### Found while checking: a dark first frame in every loop video

The made videos were checked frame by frame: the mean difference between neighbouring frames (0–255 scale, 320 × 180, grey),
and the step from the last frame back to the first (the loop's join).

| Video | Ordinary step | Largest step | Join (last → first) |
|---|---|---|---|
| Worship Soft, made in Round 164 | 0.41 | 54.7 | **46.8** |
| Worship Sunrise, first try this round | 0.15 | 84.4 | **83.3** |
| Event Motion, first try this round | 0.47 | 4.1 | 0.33 |

Cause: frame 0 was almost black (mean brightness 0–5 where the rest is 25–84). The first picture was taken before the loop's
embedded pictures had finished decoding. Every video made since Round 163 that has embedded pictures (most of them) started with a
dark frame, so screens, previews and the stream showed a one-frame dark flash each time the loop came round (every 20 s for most).
Event Motion has no embedded pictures, so it was not affected.

**Fix** (`src/main/loopFrames.ts`):
- the embedded pictures are decoded before drawing starts;
- the first moment is drawn again until two pictures in a row agree (at most 20 tries);
- at the end, the first moment is drawn once more and must match the first frame written. If it does not, the video is not kept
  and the loop stays drawn.

`LOOP_VIDEO_VERSION` went from 1 to 2, so every loop video gets a new file name and is made again by itself. The maker works only
while nothing is live. Until a loop's new video is made, the loop is drawn, as before.

Made again with the fix:

| Video | Ordinary step | Largest step | Join (last → first) | Made in |
|---|---|---|---|---|
| Worship Soft (20 s) | 0.30 | 0.71 | **1.10** | 171 s |
| Event Motion (64 s) | 0.47 | 4.11 | **0.33** | 88 s |
| Worship Sunrise (240 s) | 0.13 | 0.55 | **1.03** | 350 s |

Event Motion's picture repeats exactly every 16 s (difference to frame 0: 0.2 at 16, 32 and 48 s). That shows the CSS animation is
really set per frame and not left running. Its video was also compared with the loop drawn live at 5 s: mean difference 1.3 of
255. A different moment differs by 15.

## C4: "Loop on stream" on the System card

Where: Settings › Performance, System card, under "What slows it down right now".

**How it works:**
- The stream window (the built-in stream and an own-size recording use the same one) looks every 2 s at what it shows. A
  `<video>` that plays a loop video counts as **video**. A loop drawn on a canvas or as a picture counts as **drawn**. Same-origin
  frames are included, such as the countdown design's frame.
- It reports only when the answer changes, or every 10 s. The report is a short `LCLOOP` line on the window's existing status
  channel.
- LeurCast keeps the last report and does not write it to the log. The report counts as current for 25 s.
- The line names the loop: the built-in name, or the own design's name.

**Wording:**

| State | Line | Icon |
|---|---|---|
| Video | "Loop on stream: Video: Event Motion". Below: "Played from its made video: the graphics chip decodes it, the processor stays free for the encoder." | green |
| Drawn | "Loop on stream: Drawn: Obsidian Waves". Below: "Drawn by the processor: its video is not made yet (made only while nothing is live) or it cannot have one (own colours or speed set on a slide)." | amber |
| Both | "Video: … · Drawn: …" | amber |
| Nothing moving | "No moving picture on the stream" | none |
| Not running | "No stream or recording is running" | none |

**Checked in a real stream:** 1280 × 720, 30 fps, 4500 kbps, to a local RTMP receiver, which got 22 s of video in each run.

| Run | Window style | Asked from the operator during the stream | The line | 30 s after Stop |
|---|---|---|---|---|
| Event Motion (video made) | dark | `{video: [svg-event-motion], drawn: []}` | "Video: Event Motion", green | "No stream or recording is running" |
| Obsidian Waves (no video in this profile) | Daylight | `{video: [], drawn: [svg-dark-obsidian-waves]}` | "Drawn: Obsidian Waves", amber | "No stream or recording is running" |

Pictures: `loopline-video.png` and `loopline-drawn.png`, sent with this round.

## C5: 10-minute own-size recording with a microphone switch (baseline here)

**Setup:**
- Recording with its own size: 1280 × 720, 30 fps, standard quality, libx264.
- Worship Soft on screen, played from its video.
- Two virtual microphones: "Pulpit Mic" with a 440 Hz tone and "Choir Mic" with 880 Hz.
- Switched from the first to the second at 5:00.
- The CPU was read every 5 s the same way Settings › Performance reads it.

**Result:**

| | |
|---|---|
| Saved file | 600.4 s; LeurCast's own check: "recorded for 603.3 s; ffmpeg needs a few seconds to begin" |
| Picture | 18,012 frames, 30.0 fps, no gap over 100 ms |
| Sound | 600.4 s. 440 Hz before 5:00, 880 Hz after; the tone changes at 299.9–300.4 s |
| At the switch | about 0.3–0.4 s of silence (3 blocks of 100 ms), where the new part starts with the other microphone |
| Parts | 2, joined after Stop in 1.3 s without re-encoding |
| Loop on stream during the recording | "Video: Worship Soft", in all 120 readings |
| Processor (whole computer, 4 cores, software drawing) | 47 % on average, 60 % at most |
| Processor (LeurCast's share as the System card shows it) | 8 % on average, 11 % at most (too low by a factor of 4, see the note) |
| LeurCast memory | 987 MB at the start, 952 MB at the end, 1052 MB at most. It did not keep growing. |

The whole-computer figure here includes the virtual screen and the two tone generators, so only LeurCast's share compares with the
church PC.

### Checklist for the church PC (Windows)

1. Open LeurCast and wait until nothing is live for a few minutes, so the loop videos are made again (new in this round). Under
   Settings › Performance › System, "Loop on stream" only reports while something runs.
2. Settings › Audio: pick the pulpit microphone. Set the recording to its own size and quality (as on Sunday).
3. Put a song on a motion loop live (Worship Soft or the one used on Sunday). Start the recording.
4. Open Settings › Performance and leave it open. Note "Loop on stream" (it should say Video: …) and the processor and memory
   readings at 1, 5 and 9 minutes.
5. At about 5:00, switch to the second microphone with the Mic picker, and say something into both.
6. Stop at about 10:00. Wait for "joined" (a few seconds).
7. Play the file and check:
   - the length is about 10 minutes;
   - the picture does not stop or jump;
   - the voice switches microphone at 5:00, with a short gap (here 0.3–0.4 s);
   - the loop shows no dark flash when it repeats.
8. Send the readings and, if anything was wrong, LeurCast's log (Settings › Application › diagnostics).

What to compare with this baseline: whether memory stays flat over the 10 minutes.

**Correction (Round 168):** LeurCast's share above was divided by the number of cores twice, so it is 4 times too low here, and it is
not a figure to compare another computer with. Fixed in Round 168.

## Tests and checks

- `tests/round167.test.ts`, 13 tests:
  - all 22 loops have a period of at most 240 s;
  - the CSS animation rules;
  - the Sunrise timings;
  - the frame maker (CSS time per frame, pictures decoded first, a stable first frame, the end check, the new version);
  - the loop report (parsing, keeping, staleness, the line);
  - the stream page, components, capture paths, IPC and the System card.
- Rounds 163–166 tests still pass.
