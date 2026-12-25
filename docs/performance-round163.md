# Round 163: measurements and checks

Everything here was run in the real app (built with `electron-vite build`, started with a fresh profile) on the development
container: Linux, no graphics card (all drawing and video decoding in software), Xvfb screen 1600×1000. Numbers on the church
PC will differ; what matters is the comparison under the same conditions.

## 1. Screen name popup

| Check | Audience Display | Stage Display ("Band monitor") | Second Screen |
|---|---|---|---|
| Shown when the screen opens (logo element present at ~1.4 s) | yes | yes, with role line "Stage Display" | yes |
| Gone by itself 5 s after opening | yes | yes | yes |
| Shown again with Identify (at 1.0 s) | yes | yes | yes |
| Gone 3.4 s after Identify | yes | yes | yes |

- Duration: 2.5 s (`IDENTIFY_MS`), of which the last 0.4 s is the fade-out (`IDENTIFY_FADE_MS`).
- Logo: `src/renderer/src/assets/brand/logo-mark-horizontal-on-dark.svg`, the existing official asset.
- Readability: the card is `#0b1220` at 90 % with a light border. Screenshots were taken over a white slide and a near-black
  slide.

## 2. Microphone / sound input

### Why it was not on the main screen

- LeurCast's windows never open a microphone (`permissions.ts`). The only part that listens to one is the encoder (ffmpeg),
  which opens the device named in `stream.audioDevice` for the stream, the program recording and the OBS / vMix feed.
- What was missing:
  1. The device list existed only on Windows (ffmpeg's DirectShow list).
  2. It was not listed again when a device was plugged in or out.
  3. While live, the Streaming settings' sound box was disabled, and the main process ignored a change until the next
     start (the encoder kept the settings it started with). The technician desk refused a change while live.
- Decision: one setting, managed centrally. The same picker is in Settings › Audio (new card at the top), in Settings ›
  Streaming, and behind a new **Mic** button beside Black screen.

### Real test: switching while live

Two PulseAudio virtual microphones were set up here: "Pulpit_Mic" playing a 440 Hz tone and "Choir_Mic" playing a 1000 Hz
tone. The app listed them through ffmpeg (`-sources pulse`).
1. Start with Pulpit.
2. After 8 s, choose Choir in the Mic panel (a real click on the select).
3. After 8 s, set a device that does not exist.
4. After 10 s, set Pulpit again.

The resulting sound was analysed second by second (FFT, numpy):

| Second | 0–5 | 6–20 | (missing device chosen) | 21–27 |
|---|---|---|---|---|
| Recording (program recording, one `.mkv`, 32.3 s) | 440 Hz | 1000 Hz | still 1000 Hz | 440 Hz |
| Live stream received by a local RTMP server (one connection, 32.9 s) | 440 Hz | 1000 Hz | still 1000 Hz | 440 Hz |

- The RTMP server was an ffmpeg listener that accepts a single connection. The whole stream arrived over that one
  connection: viewers stay connected through a switch.
- Each switch pauses the sound for about a second. The file's timeline carries on (`-output_ts_offset`, as for a
  microphone level change since Round 55).
- The missing device: the stream stayed live. The setting went back to Choir. The stream warning read "The sound device
  “nosuch.monitor” could not be opened, so the stream went back to “micB.monitor”. The stream did not stop." The operator
  saw the notice "The microphone “nosuch.monitor” could not be opened, so “Monitor of Choir_Mic” is used again. The stream
  and recording did not stop."
- Unit tests (`tests/round163.test.ts`, fake ffmpeg):
  - one encoder restart for repeated changes;
  - the sender is not touched;
  - the new device is in the new encoder's arguments;
  - a failed device puts the previous one back;
  - choosing "none" sends silence;
  - nothing happens while off air.

## 3. Motion loops as seamless videos

### Which loops

Period = least common multiple of all the SMIL durations in the SVG (counted in thirds of a millisecond, so 13.333… s
works).

| Loop(s) | Period | Video |
|---|---|---|
| 16 loops (Worship Soft, Light Ribbon, Obsidian Waves, Particle Globe, Hexagon Pulse, the Event and Studio sets, …) | 20 s | yes |
| Light Pillars, Light Tunnel | 120 s | no (too long) |
| Galaxy Vortex | 160 s | no |
| Neural Network | 240 s | no |
| Worship Sunrise | over an hour | no |
| Event Motion | uses CSS animation | no (not driven by the SVG clock) |

(Later rounds: Round 164 made the 120–240 s loops; Round 167 made Event Motion (64 s, its CSS animation set per frame) and
Worship Sunrise (retimed to 240 s), and fixed a dark first frame in every video made by this round's maker. See
`docs/performance-round167.md`.)

### Making them

- Drawn in an offscreen window: the SVG clock is paused and set to `k/30` s for each of the 600 frames, then each frame is
  captured.
- Encoded by ffmpeg (libx264, CRF 20, 2 threads, lowest priority, a key frame every second, `+faststart`).
- Result: 1280×720, 30 fps, exactly 600 frames, 20.000 s.
- Time per loop here: 131 s (the first, during app start-up) and 37 s. Sizes: 2.1 MB and 4.5 MB.
- When it runs: only while nothing is live (cleared or black), no video plays and no stream or recording runs. In the test it
  logged "paused: the live service needs the computer" the moment a loop went live. A half-made file is deleted; closing
  LeurCast mid-way logs nothing and starts again next time.

### Seamless join

Frames of the Worship Soft video, scaled to 320×180 grey, mean absolute difference between neighbouring frames (0–255):

| Step | Mean | Max |
|---|---|---|
| Ordinary frame to frame | 0.31 | 0.72 |
| Into a key frame (every 30 frames) | 0.61 | 0.89 |
| Last frame → first frame (the loop's join) | 0.93 | |
| First frame vs the middle of the loop, for comparison | 8.0 | |

The join is a step into a key frame, the same kind of step that happens every second inside the video, and less than 1 level
of 255 on average. It is invisible.

### Cost on the audience screen

Same loop (Worship Soft) live on the audience screen with a text slide, measured over 20 s from `/proc` (process CPU time):

| | Audience screen process | Whole app (all processes) |
|---|---|---|
| Drawn as SVG (before) | 59.2 % of a core | 93.9 % |
| Played from its video (now) | 12.4 % of a core | 46.5 % |

With a graphics card the video is decoded in hardware, so the difference should be larger there. That still needs checking
on the church PC.

## 4. Build checks

- `npx tsc --noEmit -p .`: no errors.
- `npx vitest run`: 224 files passed, 1 skipped; 2034 tests passed, 3 skipped.
- `npx electron-vite build`: built.
- `xvfb-run -a npm run e2e`: 8 of 8 passed.
