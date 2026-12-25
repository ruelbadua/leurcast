# Round 170: recording next to the feed for OBS

A church PC (Windows 11, 12-core laptop processor, OBS on the same PC) reported dropped frames in OBS and a recording with few pictures.

## What the log showed
- Loop videos were made during the feed (for example one of 160 s, drawn over 440 s). The check that pauses them looked at the stream to a service, not at the feed alone.
- The feed's drawing process held the camera. The recording's process got "Device in use", so LeurCast drew the recording itself at 1920x1080, without the camera. One part lasted 22.3 s and saved 2.8 s; the recording went from 30 to 15 to 10 pictures a second. The feed waited for its encoder 94 and 131 times in the same seconds and LeurCast's sound ran out 26 times.

## What changed
- Loop videos and preview copies wait while the program runs for any reader (`StreamController.programRunning`).
- An own-size recording started while the program runs and shows a camera saves the program.
- One that meets a busy camera, or falls behind, goes over to the program in a new file (`RecordController.follow`). The first file goes on until the second has a picture, 6 s at most.

## Measured here (Linux, 4 cores, software encoder)
| Case | Result |
|---|---|
| Camera in the feed, own size chosen | 849 pictures in 28.3 s (30 a second), no second drawing |
| Own size, encoder held to one shared core | goes over after 10.5 s; new file 33.4 of 34.5 s, picture 67 / 180 ms ahead (1st / 2nd half); files overlap |
| Drawn inside LeurCast | goes over after 10 s; new file 16.8 of 18.0 s, picture 23 / -113 ms |
| Loop videos | none started during the feed; started again after it ended |

Not measured: Windows, h264_qsv, a real camera held by another process, OBS itself.
