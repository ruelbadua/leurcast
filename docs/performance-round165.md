# Round 165: loop videos on the stream page (A5) and a live microphone switch for own-size recordings (B3)

Asked: "Plan for Round 165, and apply A5 and B3. Make sure nothing will break, specially the Streaming and video quality."

All measurements here were taken on this Linux test machine (software drawing, no graphics card, xvfb) with the system ffmpeg 6.1.1.
They show the direction and size of the change, not the numbers a church PC will show.

## A5: the stream page plays the made loop videos

### What changed

- The web server answers two new addresses, for the stream page key only (`key=`; phones and the desk get 404):
  - `/loop-videos` gives the list of made videos (`no-store`);
  - `/loop-video/<file>.mp4` serves one video, with the name checked against the loop video pattern and byte ranges (206) so the
    page's video element can read it like any video.
- The stream page (the same script for the built-in stream window and the OBS / vMix page) asks for the list when it opens and
  once a minute after that. Phones never ask.
- A built-in SVG loop is drawn exactly as before. When a video for it exists, the video is put just above the drawing, hidden.
  - It seeks to the point the drawing has reached and plays at the loop's speed.
  - When it really plays, it fades in over 0.6 seconds, and the drawing is removed 0.7 seconds later.
  - If the video fails, it is removed and the loop is drawn again.
  - Mirror and slow zoom wrap the video as they wrapped the drawing. The zoom runs in step with the drawing's.
- An own design uses a video only when the video was made for its current look: the design carries `vs`, the same signature the
  loop video maker writes. An edited design is drawn until its new video exists. A design's extra layer stays on top.
- The countdown frame inside the stream page gets the same list through its own media address mapping (`frameMediaUrl`).
- Nothing else in the streaming path changed: the same capture window, size, frame pacing, encoder and sound.

### Measured: a 1280 × 720, 30 fps, 4500 kbps, x264 stream to a local RTMP receiver, a slide on "Worship Soft"

Each run: 10 s to settle, then 30 s measured. "Stream page process" is the capture helper that loads the stream page, with its
renderer and GPU process.

| | drawn (before) | loop video (now) | own design u-test1a (now) |
|---|---|---|---|
| Stream page process | 130.3 % of a core | **59.2 %** | 70.9 % |
| Encoder (ffmpeg) | 64.3 % | 68.0 % | 73.3 % |
| Whole app | 226.6 % | **160.8 %** | 254.1 % (15 s run; see below) |
| Stream state | live, no warning | live, no warning | live, no warning |
| Received: frames, gaps > 50 ms | 1526, 0 | 1524, 0 | — |
| Received: still frames in 15 s | 2 | 1 | — |
| Picture detail (Laplacian variance) | 158.7 | 190.4 | — |

- The own-design run's whole-app number is not comparable with the other two: its slide is a different design on the audience
  screen and operator monitors too, and it was measured over 15 s. Its stream page process (71 %) is the comparable number.
- The stream page's drawing log ("Stream drawing, last 5 s") showed 0 lost frames and 0 waits in both runs.
- The encoder's share moves a little with what it is given (more detail costs a little more to encode); it is not slower.
- The OBS / vMix page, opened in a hidden window with the same address, showed `canvas 0, video 1 playing 1280 × 720` with the
  video, and `canvas 1, video 0` without it.
- `r165-stream-compare.png` shows the same frame from both received streams: the same picture, the video slightly crisper.

### What does not change

- Phone remotes and the technician desk keep showing stills (they never fetch the videos).
- Loops that have no video yet (not made, or a new design) are drawn as before.
- Videos are still made only while nothing is live (Round 163/164 rules), never during a stream.

## B3: a recording with its own size and quality switches microphone while it runs

### What changed

- A new choice in the Mic picker (or Settings) during such a recording waits 400 ms (several quick changes make one switch) and
  then starts a new ffmpeg with the new input, writing `<name>.part2.mkv` (then part3, …).
- The pictures go to the new part at once. The old part's picture input is closed, so it writes the end of its file by itself (it
  is stopped by force only if it has not finished after the usual finishing time).
- When the recording stops, LeurCast waits for every part to finish, writes a list, and joins them with ffmpeg's concat
  demuxer without re-encoding (`-f concat -safe 0 -i list -map 0 -c copy -f matroska <name>.joined.mkv`).
  - On success the parts are removed and the joined file takes the recording's own name, then the usual check of the saved file runs.
  - On failure every part is kept and the log lists them.
- A microphone that stops during such a recording, after it recorded something, no longer ends it: the next part uses the backup
  microphone (Round 164), or none. A new choice that cannot be opened has its empty part removed, and the recording goes on without
  a microphone. A device that cannot be opened at the very start still fails as before (nothing was recorded).
- The size shown adds up all parts.
- A program recording (the default) is unchanged: it records the stream encoder's output and follows the stream's input.
- The Mic picker no longer says the change waits for the next recording; the choice is locked only while the recording is being
  finished.

### Measured: the real app, two PulseAudio null sinks with 440 Hz and 880 Hz tones

1280 × 720, 30 fps, standard quality, x264, own size, a motion loop live; 10 s on the 440 Hz input, then a switch to 880 Hz, 10 s, Stop.

- 3 s after the switch both files existed (`….mkv`, `….part2.mkv`); the recording state stayed "recording" without a message.
- At Stop the log said "Joining the 2 parts…", then "The 2 parts of the recording were joined into …" 0.12 s later; only one file
  remained.
- The joined file: 18.67 s, H.264 1280 × 720 and AAC 48 kHz stereo; 559 video frames with no gap over 50 ms; 874 sound packets with no
  gap over 100 ms.
- The tone in each half second: 440 Hz from 0.0 to 8.5 s, 880 Hz from 9.0 s to the end, at the same level (−21.1 dB).
- The file is 1.8 s shorter than the time recorded: most of that is ffmpeg starting (the usual note in the log). The switch itself
  keeps the file continuous; a moment of real time around it can be missing from the file, because the new part's sound starts when
  its input opens.

### What was not tested here

- Windows (dshow) and the church PC: the switch uses the same code as Round 163's live switch for the stream, with the same input
  arguments, but it has not been run on Windows.
- A real unplug during an own-size recording (covered by unit tests with the encoder's real error texts).
- Two encoders run together for a moment at the switch (the old part finishing); on a slow computer that is a short extra load.

## Checks

- `npx tsc --noEmit -p .`: OK.
- `npx vitest run`: all pass except round87 "ping" (this container has no ping). New: `tests/round165.test.ts` (19 tests).
  Updated to the new behaviour: round159 (device lock), round160 (shared slide code), round163 (Mic picker note).
- `npx electron-vite build`: OK. `xvfb-run npm run e2e`: 8 / 8.
