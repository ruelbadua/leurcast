# Round 172 report: the camera while a video starts or ends

The built app on Linux (software drawing, no graphics card), the feed for OBS saved and read back picture by picture. Layout: two
equal pictures on a photo background, a 15-pictures-a-second test camera, "Fade through black" (1 s), a 1080p video put live and
replaced by a slide. The number is the longest time the camera stood still around each change (a 15-a-second camera shows each
picture for 0.07 s).

| | Video starts, before | Video starts, after | Video ends, before | Video ends, after |
|---|---|---|---|---|
| 4 processor cores | 0.27–0.30 s | 0.07–0.10 s | 0.07–0.10 s | 0.07–0.13 s |
| 2 processor cores | 0.27–1.13 s | 0.30–0.33 s | 0.10–0.17 s | 0.17–0.23 s |

**Start.** The copy of the old picture that covers the stream until the new video shows its first picture has a live camera in it.
It was laid out below its still, outside the box (measured: at 524 in a box from 196 to 524), so only the still was seen. The camera
therefore stood still for as long as the video took to load. It now lies over the still.

**End.** A picture of the video was copied and its player stopped in one step at the start of the transition (0.25–0.45 s of work in one
piece on two cores). The video now moves into the copy, plays on while it fades, and is let go afterwards. The user's 0.6 s stop at a
video's end was not reproduced here, so this part is to be confirmed on the church PC.

Also checked: crossfade; two cameras side by side across the change (both 15 a second); a video put live with no audience screen
(24 s without a restart, sound without gaps).
