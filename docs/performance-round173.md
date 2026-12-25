# Round 173 report: the start of the feed, the spare recording, a change of microphone

The built app on Linux (software drawing and encoding), a video that shows its own time in every picture.

## The first seconds of the feed for OBS and vMix

Cause: ffmpeg connects for the picture first, then opens the microphone and the encoder. The pictures of that time wait and arrive in
one go. In a user's logs the clock was 0.5 to 3.1 s behind in the first 5 s of each start. "Slow encoder" below is ffmpeg held for
2.3 s and 3.6 s after LeurCast's sound connected.

| | First picture after asking | Later than needed, for as long as OBS plays | Longest still | Jumps |
|---|---|---|---|---|
| Before | 1.6 s | 1.1 s | 0.33 s | 2 |
| After | 2.5 s | 0.02 s | none | none |
| Slow encoder (2.3 s), before | 3.4 s | 2.9 s | 0.73 s | 3 |
| Slow encoder (2.3 s), after | 4.6 s | 0.03 s | none | none |
| Slow encoder (3.6 s), before | 4.7 s | 4.1 s | 0.80 s | 6 |
| Slow encoder (3.6 s), after | 6.6 s | 0.02 s | none | none |

The picture in OBS therefore comes 1 to 2 s later when the feed starts, and is on time from then on. "Later than needed" is how much
later than its own time the first picture arrived, compared with the later ones. A player that plays from its first picture keeps that
delay. OBS itself was not run here.

## An own-size recording that goes over to the program

1080p recording next to a 720p feed, the camera reported as taken after 4 s, stopped at 30 s: one file of 28.7 s (the program's first
keyframe comes up to 2 s after the start). Before, two files, the first one short. When the recording keeps up, the spare is deleted.

## Another microphone in a recording LeurCast draws itself

One file of 22.2 s for 22.0 s. The new microphone took 1.7 s to open; that time is now in the recording with the old microphone. About
0.2 s of picture is repeated at the change.
