# Round 169: picture and sound together in recordings with their own size

## What the church PC showed

A 10-minute recording with its own size (1920 x 1080, h264_qsv) kept 597 of 619 s, but picture and sound were not together, and it went
from 30 to 15 and then 10 pictures a second within 20 seconds although every picture was taken on time (waits 0, lost 0).

The delay in that file could not be measured from the file alone (the original videos are needed for that). The causes below were found
in the code and in LeurCast's log, and shown with a test clip here.

## Causes

1. **The video's sound came from the page's browser player.** Round 132 replaced that for the stream, because on that PC the sound arrived
   1.7-3 s after its picture. A recording with its own size still used it. It now makes the sound from the video file by one clock with
   the picture (`ClockedVideoSound`), in both ways such a recording is drawn.
2. **ffmpeg listened to LeurCast's sound for 1.1 s before it opened the picture.** Every part began with its picture that far ahead.
   The format is known, so it no longer looks (0.04 s).
3. **Only 3 pictures could wait.** When ffmpeg took them late, each carried a newer picture than its place. Up to 1.2 s (300 MB) can wait now.
4. **After a change of microphone the drawing process forgot when the sound began**, because it was told just before ffmpeg connected.
5. **Sound was left out when ffmpeg was 2.6 s behind**, and pictures at 5 s; everything after that was too early for good. Both are 30 s now.
6. **The step down to fewer pictures looked at ffmpeg's own count**, which runs behind on Windows. This was a mistake in Round 168. It
   now looks at how late the pictures go out, twice in a row.
7. **The part before a change of microphone was ended at once**, before the next one was ready.

## Measured here (4 cores, software drawing, libx264, with a microphone, changed halfway, 30 s)

How far the picture is ahead of the video's sound (middle value; first half / second half):

| Case | Round 168 | Round 169 |
|---|---|---|
| 1920 x 1080 | 483 / 220 ms, 1.2 s at each start; 1.0 s left out at the change | -33 / -83 ms; nothing left out |
| 1280 x 720 | | 23 / -93 ms; nothing left out |
| 1920 x 1080, ffmpeg slowed down on purpose | 2565 / 1373 ms; 24.3 of 40.8 s kept | 467 / -90 ms; 27.8 of 39.8 s kept |
| 1280 x 720, drawn by LeurCast itself | | -20 / -53 ms; 2.1 s left out at the change |

- For about a second after a change of microphone the difference can be 0.2 s.
- 1920 x 1080 for 85.4 s: 83.8 s kept, no step down, nothing lost.
- The microphone's sound began within 0.05 s of LeurCast's own in ffmpeg (measured apart from the app).

Not measured: Windows, its sound devices, h264_qsv, and a real camera with speech. The microphone delay setting applies to these recordings too.
