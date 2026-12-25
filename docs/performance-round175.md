# Round 175 report: what LeurCast says about itself, and the stream on the desk

The built app on Linux (software drawing and encoding, four processor cores), not on Windows and not with OBS itself.

## A memory line from the log

After one minute of the feed, with a scene that repeats a video and a picture, and the technician desk open:

`Memory and processor after 1 min (feed for OBS and vMix): 2237 MB in all. Operator window 574 MB 6%, LeurCast core 213 MB 2.5%, Graphics 177 MB 2.4%, Network service 76 MB 0%, Sound service 72 MB 0%, drawing process 975 MB 17.7%, ffmpeg 150 MB (1). Whole computer: processor 46%, memory 2.2 of 15.7 GB`

Processor use is the share of the whole computer. On Windows the memory is each process's private memory, as in Task Manager. On Linux and Mac,
memory that processes share is counted in each of them, so the sum is higher than what is really used.

## The stream itself

| Check | Round 174 | Round 175 |
|---|---|---|
| Two cameras, longest still at a change | 0.07 to 0.10 s | 0.07 to 0.10 s in 17 of 18 changes, once 0.13 s |
| Feed start: later than needed | 0.01 s | 0.00 s |
| Feed start: jumps in the picture | none | none |

## Checked in the running app

- Desk: picture (480 wide) and levels follow the stream. A 440 Hz video at -21 dB, music at -24 dB with the mixer at -6 dB, silence shown as silence.
- Background music in the feed: silent before the fix, -27 dB after.
- A video replaced while it was in a running scene: the new one played from the scene's next turn.
- The saved report: no feed keys and no home folder in it.
