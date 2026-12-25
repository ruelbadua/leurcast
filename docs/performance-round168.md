# Round 168: recordings with their own size keep their full length

## What the church PC showed

A recording with its own size ran for 662.2 s and the saved file was 319.6 s long, with 1080p video on the stream page. The log
called that normal.

## Causes

1. **Every picture passed through LeurCast's main process.** At 1920 × 1080 and 30 pictures a second that is about 250 MB/s. When
   the process (which also serves the screens) could not pass them on in time, pictures were left out. Picture n of the file has the
   time n / 30, so the file came out short and played too fast, and ffmpeg cut the sound to the same length. The stream has been drawn by its own
   process since Round 90; this recording was not. Shown here with the same settings; on the church PC it is the likely cause, not
   a measured one, because the old log did not say how many pictures were left out.
2. **The picture's time began before the sound's.** ffmpeg opened the picture first and then waited for the microphone.

## Measured here (4 cores, software drawing, libx264, a microphone in use unless noted)

A test clip whose every picture and every moment of sound carries its own time shows the length and the lip sync.

| | Before | Now |
|---|---|---|
| 1920 × 1080, 30 s, no microphone | 25.4 s saved of 30.4 s | 29.7 s of 30.1 s |
| 1920 × 1080, 1 minute before (no microphone), 2 minutes now | 52.9 s of 60.7 s | 118.6 s of 121.0 s, no pictures left out |
| 1920 × 1080, 30 s, microphone switched halfway | not measured | 28.1 s of 30.2 s |
| 1280 × 720, picture ahead of the sound (median) | 1.7 s | 0.05 s with a switch; 0.05–0.09 s when LeurCast draws it itself |

In the first 3 to 4 s of a recording, and after a switch, the picture can still be up to about 1.2 s ahead while the start is made up.

## When the computer still cannot keep up

LeurCast notices when the file falls further and further behind, and goes on in a new part with half, then a third of the pictures a
second. The parts are joined at the end without encoding again. The operator sees a notice. Tested with the encoder held to less than one
core: about 9 s of 40 s were lost in the first 15 s, then the recording settled at 10 pictures a second with picture and sound together.
A file more than 5 % and 10 s too short is now reported in the log as a warning.

## Cameras

Windows lets one program use a USB camera at a time. While the audience screen and the stream both show the camera, the recording
is drawn inside LeurCast as before, so the two share it. It also goes over to that when the camera comes on during the recording (checked
in the real app with a test camera) or when the camera is busy. Such a recording still has the old load, with the step-down above.

## LeurCast's processor share

Electron already gives a process's share of the whole computer; LeurCast divided it by the number of cores again. Checked with one
core of four kept busy: Electron says 24.9 %. On the church PC (14 threads) the meters read 2 % for a real 22.7 %.

## Not checked here

Windows, a real microphone, and a real USB camera. The church PC decides.
