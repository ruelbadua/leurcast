# OBS and vMix outputs: audit and recommendation (Round 136)

**Status:** the program feed (1) is built in Round 137; see "Setting up the program feed" at the end. Round 138 added the audience
page (`/output?view=audience&key=…`), SRT and the offline recording of the program; see "SRT (Round 138)" at the end. The audience
feed with sound (a second drawing and encoder) is not built.

This is the audit asked for before changing how OBS and vMix take LeurCast in. It describes what exists, why OBS and vMix do not show
the full production, and the architecture recommended to fix it. Nothing below is built yet; see the last section for the plan.

Limits of this audit: it was done from the code and from LeurCast's own stream on this test machine. OBS and vMix were not run here
(this is a Linux test machine without them), and the OBS screenshot mentioned in the request did not arrive, so what it showed was
not seen. Statements about OBS's and vMix's own browsers and inputs are from memory and are marked so.

## What exists today

LeurCast draws its live output as one web page, `/output?key=…`, served by its built-in web server. The same page is used three ways:

| Who loads it | What it can do |
| --- | --- |
| LeurCast's own stream process (since Round 90), for the built-in stream and the backup recording | It has a private bridge to LeurCast (`leurcastCapture`). It shows web pages for real (sandboxed frame), opens the camera by its name, follows LeurCast's video clock, and LeurCast adds the video's sound and the music itself, in step with the picture (Rounds 131-135). |
| An OBS or vMix **Browser source** with the "Web pages for OBS, vMix and stage tablets" address | No bridge. It redraws the production in OBS's or vMix's own built-in browser, on whichever computer OBS or vMix runs. |
| The phone remote and stage tablets | Other pages (`/`, `/stage`). |

There is also `/output?mode=lyrics&plate=1` (just the words, for a lower third) and `/stage`.

## Why OBS and vMix do not show the full production

1. **The camera.** The page opens the camera itself. A page opened from `http://<this computer's address>` is not a "secure context",
   and browsers then do not offer cameras at all, so OBS or vMix on another computer can never show it. On the same computer
   (`127.0.0.1`), Windows normally gives a camera to one program at a time, and OBS usually holds it already for its own Video
   Capture Device. OBS's browser source also needs a start-up option before it lets pages use a camera (from memory). This is why the
   OBS link showed only what was on screen, without the camera.
2. **Web pages.** Most websites refuse to be shown inside another site's page. So in OBS and vMix the page shows the audience screen's
   copy of the website as a moving picture (`/api/output/webmirror`, a few frames a second), and only while the audience screen is
   showing it. LeurCast's own stream shows the real page.
3. **Video sound.** Browser sources carry no sound by design (the page is muted, so the sound is never doubled; Settings says "Browser
   sources carry no sound"). Even with sound, a second copy of the video playing in OBS would not be in step with LeurCast's.
4. **Motion loops and videos.** OBS and vMix play them again in their own browser. Built-in loops are drawn (SVG and CSS) and should
   show. Imported loops and videos are H.264 MP4 files: whether OBS's or vMix's browser plays those depends on how that browser was
   built (from memory, not checked here). A loop or video that does not play there shows black. Without the screenshot it is not
   known which of these happened.
5. **Cost.** Every Browser source is a second full renderer of the production on the OBS or vMix computer, beside LeurCast's own.

The common cause: a Browser source re-creates the production in a different browser, often on a different computer, without the
camera, the real web pages, the sound or LeurCast's clock. Fixing each part inside OBS's browser would stay fragile.

## Recommended architecture

**1. Program feed for streaming (recommended first).** LeurCast already composes the complete production once, in its own stream
process: slides, transitions, videos with their sound on one clock, motion loops, the camera with its layout, real web pages,
props and the music. It encodes that once for YouTube and the backup recording, and the encoded stream already goes through one relay
to several readers. The recommendation is to let OBS and vMix be one more reader of that relay:

- Address: `http://<address>:<port>/feed/program.ts?key=…` (MPEG-TS over HTTP, from LeurCast's existing web server and key).
- OBS: **Media Source**, untick *Local file*, *Input* = that address, *Input format* = `mpegts` (OBS's Media Source is built on ffmpeg,
  like LeurCast). vMix: **Add Input › Stream / SRT** with the same address (from memory; to be checked on the user's vMix).
- Picture and sound arrive together and in step (the lip-sync measurement of Round 135 keeps working on it).
- It runs whether or not LeurCast streams to YouTube itself. As built in Round 137 it needs no switch of its own (it follows "Web
  pages for OBS, vMix and stage tablets") and uses the streaming settings' quality; a separate feed quality was left out because it
  would need a second encoder whenever the two differ.
- Several readers can take it at once (OBS's stream scene and its recording, or OBS and vMix), with no extra drawing or encoding.
- Delay: estimated at 0.5-1 s (to be measured); right for streaming and recording, not for a screen in the room.

**2. Audience output.** A Browser source address that is exactly the audience screen, `/output?view=audience&key=…`: the slide, the
words, the props and messages, without the stream's camera layout. It stays a light page without sound. For a version with sound
and the real web pages, a second feed (`/feed/audience.ts`) can be added, but it needs a second drawing process and encoder (about the
CPU of LeurCast's own stream again), so only when it is asked for.

**3. Recording output.** OBS and vMix record from their own inputs, independently of their stream: the program feed (or the
audience page) can be in the recording scene too, read separately from the same relay. LeurCast's own backup recording stays as it
is.

**Alternatives considered.**

- *SRT* (`srt://…?mode=listener`): lower delay and better over Wi-Fi to another computer; needs an ffmpeg built with SRT (most
  Windows "full" builds have it, from memory). A good second step after HTTP.
- *NDI*: the usual way between production programs, lowest delay, but it needs the NDI SDK and its licence; it stays out as before.
- *Window or display capture* in OBS: captures the visible window only, which is what the request asks to avoid.
- *Virtual camera*: one consumer at a time, no sound, Windows-only drivers; worse than a feed.

## Plan and how it would be tested

Round A (program feed): the `/feed/program.ts` reader on the relay, a feed-only mode for the encoder when LeurCast does not stream
itself, the switch, quality and address in Settings › Remote › OBS and vMix (with copy buttons and the OBS/vMix steps), a log line
per reader, docs, and tests. Checked here with real ffmpeg reading the feed the way OBS's Media Source does: slides, a video with
sound (lip sync measured), a motion loop, a web page, the camera layout, switching between them, two readers at once, and a long
run for memory and disconnections. OBS and vMix themselves can only be checked on the user's computers.

Round B: `/output?view=audience`, and the audience feed if wanted. Round C: SRT, if the user's ffmpeg has it.

## Setting up the program feed (Round 137)

1. In LeurCast: Remote › Phone, OBS and vMix: turn on **Web pages for OBS, vMix and stage tablets**. The card **Program feed for OBS
   and vMix** shows two addresses: *This PC* (`http://127.0.0.1:<port>/feed/program.ts?key=…`) and *Network*
   (`http://<this computer's address>:<port>/feed/program.ts?key=…`).
2. Quality comes from Settings › Streaming (size, frame rate, bitrate, encoder, audio input). OBS and vMix encode the feed again, so
   use a high bitrate on a wired network: 8000-12000 kbps at 1080p.
3. Sound: the feed carries LeurCast's sound (videos, music) and the audio input chosen in Settings › Streaming. If OBS or vMix also
   take the room sound from the mixer, choose no audio input in LeurCast or mute it in OBS/vMix, or the microphone is heard twice.
4. **OBS** (from memory): Sources › + › **Media Source** › untick **Local File** › **Input**: the address › **Input Format**: `mpegts`.
   Leave "Restart playback when source becomes active" off; leave "Network Buffering" at 2 MB (Round 141: raising it does not cure drops). If OBS shows "Encoding overloaded" or fewer frames than set, use a hardware encoder in Settings › Output, set Common FPS to the feed's, keep the output no larger than the feed and remove Display or Window Capture of LeurCast (from memory of OBS; Round 141). Use it in the
   streaming scene and the recording scene alike: OBS's stream and its recording both come from it.
5. **vMix** (from memory): **Add Input › Stream / SRT**, stream type for a URL (not RTMP or SRT), paste the address.
6. The feed starts when the first program connects (about a second) and stops 20 s after the last one leaves. Starting or stopping
   LeurCast's own stream does not interrupt it. Changing the size, frame rate or encoder in Settings › Streaming and then starting
   the stream restarts the feed with the new settings; OBS and vMix connect again by themselves (OBS's Media Source retries; from
   memory).
7. Another computer must reach this one on the web server's port; Remote › Firewall check helps on Windows.

## SRT (Round 138)

1. Remote › Phone, OBS and vMix › Program feed: tick **Also send it over SRT**. Choose the UDP port (default 9710) and the latency
   (default 200 ms; 500-1000 ms over Wi-Fi). The card shows the SRT addresses (`srt://<address>:<port>?mode=caller&latency=…&passphrase=…`);
   the passphrase is the first 16 characters of the output key.
2. **OBS** (from memory): Media Source › untick Local File › Input: the SRT address › Input Format: `mpegts`.
3. **vMix** (from memory): Add Input › Stream / SRT › Stream Type **SRT (Caller)**: hostname = this computer's address, port, latency,
   passphrase, key length 16.
4. One program at a time can use the SRT address; others can use the HTTP feed at the same time. While SRT is on, LeurCast keeps the
   program running so a caller is answered at once.
5. The SRT port is answered by ffmpeg, not LeurCast: the first time, Windows may ask whether ffmpeg may use the network; allow it,
   or callers on other computers cannot connect. Remote › Firewall check covers only LeurCast's own TCP rule (not checked on Windows here).

How LeurCast answers a caller: it holds the UDP port itself until the caller's first packet, then hands it to a fresh copy-only
ffmpeg that gets the program from its last keyframe at once, and the caller's retry connects. A listener started ahead of time gave
the caller a jump in time and its sound 0.19-1 s away from the picture (measured here); this way the SRT copy measured the same as the
HTTP feed and the recording.

**Audience page.** `/output?view=audience&key=…` in a Browser source: the audience screen's slides and layout, without the stream's
camera layout (the slide in a camera corner is only for the stream picture).

**Offline recording.** Start recording in LeurCast saves this same program into an `.mkv` (no second drawing or encoder), so a
recording exists even when OBS streams and LeurCast does not.
