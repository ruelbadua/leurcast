# Round 164: measurements and checks

Everything here was measured in the development container: Linux, no graphics card (software drawing), a virtual display, PulseAudio with two virtual microphones. The church PC has a graphics card and Windows, so its numbers will be different (usually lower for the videos); the direction is what counts here.

## Motion loops as videos

Worship Soft live on the audience screen, previews set to move (Settings › Performance › Quality), measured over 20 seconds after 70 seconds on screen. Processor time in % of one core.

| | drawn (before) | video (now) |
|---|---|---|
| Audience screen | 62.7 % | 13.4 % (1280 × 720 video) |
| Operator window (its Live monitor) | 40.1 % | 7.6 % (512 × 288 small copy) |
| Whole app, all processes | 139.7 % | 55.0 % |

- With the automatic performance profile this container counts as a slow computer, so the operator's monitors already show still pictures there; the small copies only matter when the monitors move.
- **Hand-over while on screen.** The loop was live under Black while its video was made, then Black was turned off. 130 pictures of the audience screen, 0.43 s apart: the frame-to-frame change is 2.15 on average (out of 255) and 2.46 across the moment the video faded in. No jump. (The one large change, 50, is the screen coming out of Black.)
- **Own designs**, made in the real app:
  - own colours, double speed, mirrored: its own video, 10 s, 1280 × 720 and 512 × 288 copies, mirror added on top (checked on the screenshot);
  - faster only (150 %): the built-in loop's video at 1.5 × speed, nothing new made;
  - slower (60 %): stays drawn (its timing does not come out in whole frames).
- **Long loops.** Light Tunnel: 120 s, 3600 frames, 1280 × 720, 40.9 MB, made in 265 s while the screen was on Black. Where the loop starts again, the picture changes by 7.2, the same as from one frame to the next (4.6 to 7.1): it joins without a jump. Its small copy was stopped as soon as Black was turned off and made later, as designed.
- Making the first video after a start took 146 to 155 s (the drawing engine warming up); later ones 33 to 85 s for 10 to 20 s loops.

## Microphone

- **Listening test** in the real app with two virtual microphones playing test tones at −24 dB and −30 dB: the meter showed −24.1 dB and −30.1 dB (51 and 52 readings in 8 seconds). An input that does not exist showed "could not be opened (Error opening input files: Input/output error)".
- **A microphone that stops mid-stream** is covered by unit tests that feed the stream controller the encoder's real error texts (backup used, no backup, plugged back in, listed again but still failing, the settings echo, a wrong input at the start).
  - It could not be reproduced for real here: when a PulseAudio device goes away, PulseAudio moves the recording to another source, and ffmpeg keeps recording (checked: 20 s recorded without a gap). Windows (DirectShow) ends the recording instead, which is the case this round handles.
  - Check on the church PC: start a test stream (or a recording), unplug the USB microphone, and plug it back in after 10 seconds.

## Video sound with no audience screen

Real app, a 40-second test video with a tone:

| moment | LeurCast's time | operator window's sound |
|---|---|---|
| audience screen open | 4.71 s | none (the audience screen plays it) |
| closed + 1 s | 5.71 s | playing at 5.45 s (catching up at 1.05 ×) |
| closed + 10 s | 14.50 s | playing at 14.51 s |
| Black screen | | silenced, keeps its place |
| reopened + 2 s | 18.42 s | gone; the audience screen plays at 18.56 s |

This container has no speakers, so this shows what plays, not what is heard.

## Not done, as asked

**A5: the stream page playing the loop videos.**
- What would change: the stream page (what goes to YouTube / Facebook, and to OBS / vMix) would play the same pre-made videos instead of drawing each loop picture by picture.
- What it would achieve: the drawing is the heaviest part of a loop behind a live stream. On the audience screen the same change saved about four fifths of the processor time (table above), so the stream would get a similar saving, leaving more room for the encoder on a busy Sunday.
- Why it needs care: the stream page has its own drawing code and its own timing for the encoder; a video there has to stay in step with the stream's clock. It is a change inside the built-in streaming, which you asked to leave alone (Round 139).

**B3: a recording with its own size and quality switching microphone while it runs.**
- What would change: today such a recording runs its own encoder, and it keeps the microphone it started with until it stops; a change applies to the next recording. B3 would let it switch during the recording, by starting a new part of the file with the new microphone and joining the parts when it stops.
- What it would achieve: a microphone change (or the backup taking over) would also reach that kind of recording at once, not only the stream and recordings of the program.
- The cost: a short gap where the parts meet, and joining work after a long recording. The usual recording (of the program) already switches at once. With this round, a microphone that stops no longer ends the stream; that kind of recording still behaves as before.
