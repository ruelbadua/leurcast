# The slide designer: inspection and plan (Round 179)

## What was there
Text, picture, web, camera and basic shape boxes; drag, eight handles, snapping, undo; text styling; entrance, attention and exit effects read from PowerPoint and editable in a list; six templates; 10 slide transitions; motion loops, pictures and videos as backgrounds.

## What was missing
Picking several objects, groups, layers, copy between slides, crop, filters, frames, icons, lines with ends, gradients on the slide, ready designs, palettes, reuse of one's own designs, zoom, rulers, a timeline, and any way to see an animation before it was live.

## Bugs found and fixed
| Bug | Effect |
| --- | --- |
| The stream page did not follow clicks; a click drew the whole slide again | OBS, stream and recording showed all objects at once |
| The stream page drew only opacity and rotation of the effects | Shadows, glow, outlines and filters missing online |
| The stream page used the general transition, never the slide's own | A chosen cut faded online |
| `bg=transparent` left the outer page black | The slide covered the camera in OBS and vMix |
| Pictures inside shapes were not in backups and exports | Empty shapes after a restore |
| A leaving slide showed objects that had not been revealed yet | A flash of coming content during transitions |
| Some entrances replaced an object's rotation, then jumped | Rotated objects moved wrongly |
| Shadows, glow and outlines had a fixed size in pixels | Thicker on small screens than on large ones |
| Announcement loops waited for clicks nobody makes | Objects never came |
| A large picked object covered the smaller ones | They could not be clicked |
| A shaky click moved objects, and one drag saved many times | Slides changed by accident; needless disk work |
| Delete on a locked object dropped the selection | |

## Structure
- `shared/elementDraw.ts`: shapes, lines, icons and effects, for React and for the stream page.
- `shared/animation.ts`: `makeTimeline` says for each click whether an object is hidden, moving or at rest. Effects are CSS animations of transform and opacity where possible; nothing runs on a slide at rest.
- `shared/slideEdit.ts`: every editing step as a function without a screen.
- `shared/designLibrary.ts`: designs, groups of objects, frames, backgrounds.
- `operator/design/`: the parts of the designer. It edits the open presentation through the same store as before, so saving, undo, services and Go Live are the same.

No second drawing engine was added, and saved presentations need no conversion: all new fields are optional.

## Phases
1. One drawing and one timeline for all screens. 2. Editing functions and data. 3. The designer. 4. Live checks. All in Round 179.

## Limits
- Cutting out a person (Round 180) is best with people near the camera; other backgrounds must be plain and even.
- Blur, glow and big shadows cost graphics power while they move; on a computer in the lighter performance level they are best used sparingly.
- Curved words are one line.
- Typewriter, word by word and rising letters are for text boxes.
- Fonts come from the computer: another computer without a font shows a similar one, unless the font file was added to LeurCast.

## Checked in the running app
35 designs on the audience window, the stream page and the canvas (compared by picture); clicks forward and back; 20 entrances; exits; 10 transitions; pictures with crop, mirror, filter and mask; a video and a motion loop under objects; a transparent feed; a recording; 160 animated slides one after another (no growth in memory; a slide at rest uses no processor time on the audience screen or the stream page); windows from 1024 to 1920 pixels wide; dark and light.

Checked in Round 180: a presentation from before in the new designer, the Stage Display, a transparent feed, simulated cameras behind and on slides, Ctrl+A from every place, interface scales from 70 to 125 percent.

Not checked here: Windows, real cameras, OBS and vMix themselves, long services.
