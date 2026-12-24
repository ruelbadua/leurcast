# Round 161: video playback and whole-app performance report

This report covers what was measured, what was found to cost the most, what was changed, before-and-after numbers, hardware guidance, and what is still limited. Every change in this round was made after a measurement showed the cost; one idea that measured worse (described under "Tried and rejected") was removed again.

## How it was measured

- The real LeurCast app (the built app, not `npm run dev`), started by a script with an empty profile, imported one test video and put real content live. The content was words on a colour, a layered motion loop, two SVG motion loops, a video background, a full-screen video, plus the stage display and the second screen.
- Each case settles for 2.5 s and is then measured for 8 s:
  - processor time per LeurCast process (`app.getAppMetrics`, 100% = one full core);
  - memory per process;
  - frames drawn on the audience screen (and the longest gap between two frames);
  - dropped video frames on the audience screen (`getVideoPlaybackQuality`).
- Test video: 1920 × 1080, 30 fps, H.264 High, 8 Mbit/s, AAC sound, 60 s (made with ffmpeg: moving test pattern plus noise, so it is hard to compress, like real footage).
- Machine: 4-core Linux container, 16 GB, virtual 1920 × 1080 display, **no graphics card**. Chromium draws and decodes everything with the processor here (`video_decode: disabled_software`).

**What this means for the numbers.**
- On a PC with a working graphics card, decoding and drawing are much cheaper, so the absolute percentages here are higher than on the user's computer.
- What carries over is the *comparison*:
  - which window or process costs what;
  - how much each copy of a video adds;
  - what a hidden slide still spends.

The same script can be run on any computer (see "Repeating the measurement").

## What was found (the actual causes)

| # | Cause | Evidence (measured) |
|---|---|---|
| 1 | **The same video was decoded once per window that shows it.** With a full-screen video live, the Live monitor, the stage display and the second screen each opened the full 1080p file again. | The operator window rose from 4% to **32%** of a core when the video went live (the Live monitor's copy). The stage display added **30%** and about 250 MB, the second screen another **30%**. Each copy cost as much as the audience screen itself (29%). |
| 2 | **A slide nobody sees kept drawing.** An SVG motion loop under a full-screen video, or under Black screen, kept copying 30 pictures a second into its canvas. | SVG loop under Black screen: audience screen **73%** (same as visible). Full-screen video over an SVG-loop slide: audience screen **95%** (the video's 28% plus the hidden loop's ~66%). |
| 3 | **SVG motion loops are the heaviest backgrounds to draw.** | Light Ribbon: audience screen 67–74%; Light Tunnel: 54–57%. Layered (CSS) loops cost 6% in the audience screen, plus 66–71% in the graphics process here (software compositing; a real graphics card does this compositing in hardware). |
| 4 | **The speed check's video test shares the computer with whatever is live.** It plays the video in the operator window while the audience screen, stage display and Live monitor keep running, so a video already live (with its copies) is counted against it. It also could not say *why* frames dropped. | The user's result: 72.7% dropped at 1920 × 1080. Typical causes are a file the graphics card does not decode (HEVC/10-bit/4K/AV1, or an old driver), or a second decode at the same time. The check now names both. |
| 5 | **Memory.** The app uses about 770 MB idle (operator, audience screen, graphics process, utility processes). Every window decoding a 1080p video added ~90–280 MB. | With video + stage + second screen live: 1557 MB before. The streaming capture window and web pages (Canva, YouTube) add their own (not changed in this round; built-in streaming is left as it is). |

Not found to be a problem:
- Phone and desk connections (measured in Rounds 155 and 157: under 1% of a core).
- The operator's own drawing with nothing live (about 4%).
- Layered loops in the operator previews (they are stills by default).

## What was changed

1. **Preview copies (cause 1).**
   - **What the copy is:** each video wider than 960 pixels gets one small copy: 640 wide, H.264, the same frame rate and timeline, with its sound for the operator's headphones.
   - **When and how it is made:** ffmpeg makes it once, in the background, at the lowest system priority and with at most two threads. It is made **only while nothing plays on the audience screen and no stream or recording runs**. A copy that is being made stops at once when a video goes live, and is made again later.
   - **What plays it:** the Live monitor, the Preview monitor, slide cards, playlist previews and the stage display.
   - **What the audience sees:** the audience screen and the second screen always play the original file. Until a copy exists, previews play the original as before.
   - **Where it is kept:** copies live in `media/previews/`, are swept when their video is deleted or replaced, and are re-made when the original file changes (for example after "Make this video play smoothly").
   - Code: `src/main/videoPreview.ts`, `media://preview/<id>` in `src/main/mediaProtocol.ts`.
2. **Resting slides (cause 2).**
   - While a full-screen video covers the slide, or the screen is black, the slide's moving parts rest:
     - an SVG loop stops copying frames into its canvas;
     - CSS loops and moving text pause;
     - a background video pauses.
   - The SVG picture's own animation clock keeps running, so when the slide is seen again the loop carries on where it would be: no restart, no jump, no flicker (verified: two audience screenshots 0.7 s apart after Black screen differ, so the loop moves at once).
   - Code: `src/renderer/src/components/restContext.ts`, `OutputView.tsx`, `MotionDesignView.tsx`.
3. **The speed check names the cause (cause 4).**
   - **Who decodes the file:** the video result now says whether this computer decodes the tested video with the graphics card or the processor. It asks ffmpeg for the file's real codec, bit depth, size and frame rate, then asks Chromium (`mediaCapabilities.decodingInfo().powerEfficient`).
   - **What else was playing:** it also notes when a video was playing on the audience screen during the test.
   - **Advice:** each case gets its own advice, with one button ("Make this video play smoothly": a 1080p H.264 copy that almost every graphics card decodes).
4. **Settings › Performance.** The row the user circled is fixed. A long list now takes at most half the row, so the label keeps its room (every settings row benefits). The video row's options and explanation are shorter and say what the preview copy is.

### Tried and rejected (measured worse)

**The idea:** a "frame mirror" in which the audience screen sends small JPEG pictures of its playing video to the Live monitor and stage display, so the file is decoded only once.

**Why it was rejected:** reading frames back from a playing video forces Chromium onto a slower path for that video. Measured here:
- **+520 MB once**, whatever method was used: canvas, `createImageBitmap` or `VideoFrame`;
- **+12–19% of a core** for the pictures themselves;
- in the app, video + stage came out at **144%** of a core with the mirror against **130%** before.

It was removed; the preview copy replaced it.

## Before and after (same machine, same file, same steps)

Processor: 100% = one core (the machine has four). Memory: all LeurCast processes together.

| Case | Before CPU | After CPU | Before memory | After memory | Audience frames/s | Dropped video frames |
|---|---|---|---|---|---|---|
| Words on a colour | 24.6% | 19.4% | 768 MB | 767 MB | 60 | – |
| Words on a layered loop | 83.2% | 75.9% | 781 MB | 782 MB | 60 | – |
| Words on SVG Light Ribbon | 97.5% | 94.4% | 818 MB | 819 MB | 60 | – |
| Words on a video background | 60.4% | 59.2% | 880 MB | 876 MB | 60 | 0% |
| **Full-screen video** | **92.4%** | **68.7%** | **1028 MB** | **928 MB** | 60 | 0% |
| **Full-screen video + stage display** | **130.5%** | **80.5%** | **1278 MB** | **1080 MB** | 60 | 0% |
| **Video + stage + second screen** | **163.7%** | **116.1%** | **1557 MB** | **1339 MB** | 60 | 0% |
| **SVG loop under Black screen** | **84.8%** | **36.3%** | 809 MB | 822 MB | 60 | – |
| **Full-screen video over an SVG-loop slide** | **136.8%** | **93.5%** | 981 MB | 993 MB | 60 | 0% |

Rows that did not change by design (words, loops on screen) move by a few percent between runs; treat ±5% as noise.

Per window, for the full-screen video:
- **Live monitor:** before 32.1%, after 10.6%.
- **Stage display:** before 30.3% and 221 MB, after 5.6% and ~125 MB.
- **Audience screen:** unchanged at 28–32%; it still plays the original at 1920 × 1080.

The cost of the copies themselves, measured in a bare browser (two extra copies in 480 × 270 boxes over a full-screen 1080p video):
- **Main video only:** 31% of a core, 299 MB.
- **+ 2 full 1080p copies:** 89%, 484 MB.
- **+ 2 preview copies:** 46%, 325 MB.

That is about a quarter of the processor time and a seventh of the memory per copy. No frames were dropped in any of these runs.

Making a copy of the 60 s test video took 7–10 s here (it runs only when nothing plays). The copy was 1.9 MB against the original's 62 MB; with real footage expect roughly 5–10% of the original's size.

## Hardware guidance

These are guidance figures from how Chromium (which LeurCast is built on) decodes and draws, and from the measurements above; they were **not** measured on each kind of computer. The deciding part for video is the graphics card's **video decoder** (it decodes H.264 1080p at almost no processor cost). The System page (Settings › Application › System) and the speed check show what a given computer actually does.

| Use | Minimum | Recommended |
|---|---|---|
| **Basic** (songs, Bible, slides, pictures) | 4-core processor from 2016 or later (Intel Core i3 6th gen, AMD Ryzen 3), 8 GB RAM, integrated graphics (Intel HD 520 / Vega 3), SSD, Windows 10/11 64-bit | 6 cores, 16 GB, SSD |
| **Motion loops** (layered and SVG backgrounds) | 4 cores at 3 GHz+, integrated graphics with an up-to-date driver | 6–8 cores (SVG loops are drawn by the processor), Intel Iris Xe / AMD Radeon 680M or a dedicated card |
| **Videos** (1080p, several in a service) | Graphics card that decodes H.264 1080p (every Intel since 4th gen, every AMD/NVIDIA since 2012), 8 GB | 16 GB; for 4K or HEVC/10-bit files a card with HEVC Main10 decode (Intel 7th gen+, NVIDIA GTX 10xx+, AMD RX 400+), or let LeurCast make them 1080p H.264 on import |
| **Cameras and overlays** | 6 cores, 16 GB, USB 3 for each camera | 8 cores, 16 GB, dedicated graphics (NVIDIA GTX 1650 / RTX 3050 or AMD RX 6500 or better) |
| **Presentation + stream + record** | 6 cores, 16 GB, a graphics card with a hardware encoder (Intel Quick Sync, NVIDIA NVENC, AMD AMF) | 8 cores, 32 GB, NVIDIA RTX 3050 or better (NVENC), SSD for recordings |
| **Several displays + technician desk** | Graphics card with one output per screen, 16 GB, wired network for the desk PC | Dedicated card, 32 GB, wired gigabit network; the desk and phones cost the main PC under 1% |

Further guidance:
- **Disk:** an SSD for the media library. A spinning hard disk is fine for single videos, but seeking and starting several at once is slower.
- **Displays:** each 1920 × 1080 screen is the most practical size. A 4K audience screen draws four times the pixels: use 1920 × 1080 output unless the screen needs 4K.
- **Files:** MP4 (H.264) at 1920 × 1080 or smaller plays best everywhere. Keep "Make heavy videos play smoothly when importing" on.

The existing hardware check (Settings › Application › System, from Round 154) already reads the processor, memory, graphics cards and drivers, encoders and displays, and warns about bottlenecks. The speed check now adds a per-video answer: graphics card or processor.

## Remaining limitations (honest)

- **No comparison with G-Presenter or EasyWorship was possible here.** They run only on Windows, and this environment has no Windows and no graphics card. The before-and-after numbers above compare LeurCast with itself, on the same machine, file and steps. To compare on the church PC, use Windows Task Manager:
  - the Processes tab for CPU and memory;
  - the Performance › GPU tab, with its "Video Decode" and "3D" graphs;
  - while each program plays the same file full screen for 2 minutes.

  On LeurCast also run Settings › Performance › Speed check with nothing live.
- **No graphics card here.** GPU and decode-engine use, and GPU memory, could not be measured. Every number is processor-drawn. On a real graphics card the remaining costs (compositing the layered loops, decoding the original) move to the card.
- **The audience screen is still a Chromium page.** Native players such as G-Presenter hand decoded frames straight to the display. Chromium decodes in its graphics process and composites the page. That is cheap with a working graphics driver, but an outdated or missing driver puts all of it on the processor. The speed check now says when that happens.
- **SVG motion loops are still drawn by the processor** while visible (54–74% of a core here). A next step is pre-rendered video versions of the built-in SVG loops: most repeat every 20 s, so a seamless 20 s H.264 loop would be decoded by the graphics card like a video background.
- **Preview copies take disk space** (roughly 5–10% of each large video) and are made only when nothing plays. A video imported just before the service, and put live at once, plays its original in the previews until the next quiet moment.
- **The streaming capture window decodes the video once more** while streaming. Built-in streaming was intentionally not changed in this round.
- **Not tested here:** hours-long continuous playback, real cameras, a real stream to a server, A/V sync on real speakers. This round ran 8 s measurements per case and the 8 end-to-end tests. A long-run soak (2+ hours, memory sampled every minute) on the church PC is the right next test.

## Repeating the measurement

The script used here drives the built app (`_electron` from Playwright) with a fresh profile. It imports one video, goes through the cases above, and writes per-process CPU and memory, frames per second and dropped frames to a JSON file. On the church PC the in-app speed check (with nothing live) and Windows Task Manager give the same kind of numbers without a script.
