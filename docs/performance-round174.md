# Round 174 report: memory over a long run, and scenes on the stream

The built app on Linux (software drawing and encoding, two of four processor cores). The feed for OBS and vMix was read all the time,
with a camera on the stream in the equal layout, and slides, videos and motion loops changing every 3.5 s.

## Memory

Average of all processes together, in MB:

| Minutes | Before | After |
|---|---|---|
| 0 to 2.5 | 2005 | 1823 |
| 2.5 to 5 | 2526 | 2186 |
| 5 to 7.5 | 2632 (stopped at 5.5) | 2242 |
| 10 to 12.5 | | 2270 |
| 15 to 17.5 | | 2338 |
| 17.5 to 20 | | 2312 |

- Before, each video left its sound decoder (ffmpeg) running: 15 of them after 5.5 minutes, 0.2 GB together, and more in LeurCast itself.
  ffmpeg that waits to write to a full pipe does not act on the ordinary stop signal on Linux and Mac. After: one decoder, ffmpeg level at
  about 120 MB.
- On Windows a process is always ended by force, so this very likely does not explain high numbers there.
- After: about 70 MB more between minute 5 and minute 20, within the swing between two readings. The heaps of LeurCast and of its windows
  and their number of elements did not grow. A whole service of 90 minutes was not run.
- Most of it is three windows of about 550 MB each (operator, audience, the page that draws the stream). They reach that in the first two
  to three minutes. Drawing without a graphics card keeps pictures in ordinary memory.

## Scenes

A scene of a video played twice, a picture for 5 s, and round again, seen in the feed: no picture stood still for 0.12 s or longer where
the video begins again.

## A black video on the stream

The page that draws the stream kept files for an hour under their number, in a profile that outlives LeurCast. With another library, number
2 was another video: the page mixed parts of both, and the video was black on the stream. Repeated twice with the old build, gone with an
empty cache at the start.

## Checked again

- Two cameras while videos start and end: longest still 0.07 to 0.10 s.
- Start of the feed: 0.01 s later than needed, no jumps.
