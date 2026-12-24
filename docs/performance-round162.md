# Round 162: measurements

All measured in this development container: 4 processor threads, no graphics card (Chromium draws in software), Linux, Xvfb at
1920×1080. A church PC with a graphics card will show its own (usually higher) numbers. Every comparison is old file against
new file, on the same machine and in the same run.

## 1. Display recovery (real app, `recover.mjs`)

| Check | Old build | This build |
|---|---|---|
| Video time keeps running with the audience screen closed | fail (froze) | pass |
| Stage display keeps playing with the audience screen closed | pass | pass |
| Reopened audience carries on (not from 0:00, still playing) | fail (restarted) | pass (12.5 s, playing) |
| Audience unaffected by closing the stage display | pass | pass |
| Reopened stage display in step with the audience | pass | pass (18.5 / 18.7 s) |
| Both closed, both reopened, in step | fail | pass (26.3 / 26.3 s) |
| A paused video reopens paused at the same place | fail (0:00) | pass (26.6 s) |
| Slide changed while closed shows on both after reopening | pass | pass |
| Motion background back on the audience screen | pass | pass |
| Countdown carries on after reopening (not restarted) | not run | pass (297 → 290 s) |
| Web page slide back on the reopened audience screen | not run | pass |
| Audience crash: video carries on past where it was | fail | pass (4.7 → 10.2 s) |

Old build 5 of the 10 checks it ran; this build 12 of 12 (final run). Recording while the audience screen was closed and
reopened: on both builds the file kept going without a break (11.7 s, 351 video and 549 sound packets, no gap). The scripted
check for it was marked failed only because its first video reading came before the video had loaded. Under Xvfb the recorded
picture is black on both the old and the new build (a known limit of this container), so its content was not checked here.
Streaming to a real destination was not tried in this round (built-in streaming not changed).

Not solved: a video's sound comes from the audience screen, so it is silent while no audience screen is open. Its time runs on,
and sound and picture carry on together when the screen comes back.

## 2. Drawn countdowns (SVG), frames a second

What costs time: Chromium redraws an inline SVG as one layer, so every `filter` (blur, glow) inside it is worked out again on
every frame, even on parts that never move. The designs used blur on groups of moving dots (snow, bokeh, lights) and on still
parts (trees, clouds, sun glows).

Fixes (the picture stays the same):

1. Blur on moving dots → each dot gets a radial gradient whose colour stops hold the exact blurred-disc profile (a disc
   convolved with a Gaussian, computed with numpy). For a glow (blur plus the sharp dot), the sharp core is the disc blurred
   by 0.5 px so tiny dots keep their antialiasing. `scripts/preblur-countdowns.py`.
2. Still blurred parts → drawn once by Chromium into a PNG `<image data-flat="">` at screen resolution.
   `scripts/flatten-countdowns.mjs`. Parts that use a colour the operator can change, contain text or a `{{…}}` placeholder,
   or sit under an animation that is not a move or fade, are left alone, so colour changes still work.
3. The full-screen grain layer is kept as a live filter: as a picture it would be over 400 KB per design.

Old and new timed side by side (same run):

| Design | Old | New |
|---|---|---|
| Christmas | 6.2 | 14.4 |
| Classic | 8.0 | 15.3 |
| Aurora (premium) | 8.0 | 28.6 |
| Hex | 10.1 | 20.4 |
| Liquid | 8.3 | 23.3 |
| Sunrise | 3.8 | 7.2 |

Earlier, all 26 on a quieter machine (old → new): christmas 7.5 → 19.3, classic 8.1 → 18.8, forest 4.5 → 5.3,
golden-rays 7.0 → 12.1, hex-short 10.6 → 27.6, hex 10.3 → 28.3, liquid 9.9 → 33.2, night 5.5 → 6.3, orbit 5.1 → 7.7,
p-aurora 8.5 → 38.2, p-bokeh-city 7.1 → 24.5, p-embers 8.3 → 13.5, p-gold-dust 9.3 → 30.5, p-milky-way 14.0 → 38.6,
p-mist-mountains 7.3 → 15.2, p-nebula 6.0 → 28.4, p-new-year 4.7 → 8.9, p-planetrise 14.2 → 31.0, p-prism 7.9 → 31.8,
p-storm-clouds 6.3 → 9.5, p-underwater 7.6 → 38.1, ring-short 13.8 → 14.4, ring 13.1 → 15.3, storm 5.7 → 6.0,
sunrise 4.8 → 9.1, synthwave 11.1 → 21.1.

Picture check: every design at t = 4 s and t = 13.3 s, old against new, average difference at most 0.41 of 255; at most about
380 of 2 million pixels differ by more than 20 (antialiasing of sub-pixel stars). Christmas side by side: no visible difference.

Still slow here: forest, night, storm, orbit, p-new-year, sunrise, p-storm-clouds. What is left is large blurs on moving
shapes, glows on moving paths, the digits' own halo and shadow, and the grain. Pre-rendered video was not made: most of these
designs mix animations of different lengths (no short seamless loop) and follow the countdown's own timeline and the
operator's colours, which a video could not.

The file size grows (Christmas 195 KB → 1.16 MB, all 26 together 13 MB) because the still parts are now pictures.

## 3. Live countdowns (canvas)

A changing digit (zooming, rolling or flipping) was drawn with `ctx.filter = blur()` straight onto the full-screen canvas,
which made Chromium blur a full-screen layer twice a frame. It is now drawn on a small canvas of its own and copied in.

| Design | Full | Lighter |
|---|---|---|
| Nebula | 11.0 → 14.4 | 17.6 → 22.4 |
| Aurora | 11.6 → 16.3 | 19.1 → 26.8 |

A frame in the middle of a change differs by at most 4 of 255. Tried and removed: keeping still digits as ready-made pictures
(no gain, 23.6 vs 22.9).

## 4. Built-in SVG motion loops

Same tools tried on all 23: only 3 had still blurred parts that could be drawn ahead (Soft Worship 4.7 → 4.8,
Sun Cross 5.6 → 5.9, Corporate Geometric 5.0 → 9.1). The others blur the moving parts themselves. The loops were left
unchanged in this round; pre-rendered video loops stay open (missing-modules 281/287).

## 5. Per-window breakdown

Real app, idle with audience and stage open (System page, "What each window uses"): operator 185 MB, core 182 MB,
graphics 180 MB, audience 114 MB, stage 113 MB, network 77 MB, sound 68 MB, 0.90 GB in all. With a video playing earlier
in this round: 1113 MB, again with no single window taking most of it. The church PC's 1.7 GB can now be split there the same way.

## 6. Governor

Pure state machine (`src/shared/perfGovernor.ts`), unit-tested in `tests/round162.test.ts`: lightens after 20 s of overload
(processor ≥ 85%, memory ≥ 92% or the audience screen dropping > 8% of a video's frames), restores after 120 s of calm
(< 60%, < 85%, < 2%), holds each level 60 s, waits 4 s after the live picture changes, one step at a time. A computer swinging
between 60% and 90% for 30 minutes changes level at most twice. It only changes the operator window.
