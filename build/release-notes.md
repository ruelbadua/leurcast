## Round 199: text, lengths and buttons

Every page, Settings page, menu and editor was opened with very long names (a 110-letter title, a 49-letter word without spaces) and checked for cut-off words, faint words, and controls that overlap, leave their card or leave the window: 1100x680 to 1440x900, 100 to 160% scale, dark and Daylight, eight languages; the phone remote (360 and 768 wide), the technician desk (360, 768, 1280) and the stage tablet.

- **Readable words:** `accentInk` (the accent as words, at least 4.5:1 on cards and tints) is what `text-preview` uses; white words on red use `--c-live-fill`. Tags, Pro and Save badges, section badges and the phone's green and red buttons follow the same rule.
- **Classes that did not do what they said:** `*-accent` did not exist (the picked OBS and vMix step was white on nothing), `text-base` is a colour here and not a size, and `bg-raised` won from `bg-preview` on the same button.
- **`autoTitle.ts`:** one listener for the window gives cut-off names and icon-only buttons a tip.
- **Right to left:** `rowOverflows` looked only at the right edge, so in Arabic no bar ever became compact and Black screen and Settings were outside the window. Menus and column edges use start/end; `Stage` (every slide preview) is left to right like the real screen.
- **Small windows:** slide toolbar, song slide header, designer bottom bar, Settings rows, What's New, quick stage messages, desk header and stage timers wrap or shorten instead of running out.

## Round 198: live cameras on the technician desk; Framed with notes

**Live cameras (`src/main/cameraWall.ts`, `src/shared/cameraWall.ts`, `src/renderer/src/cameraWall.ts`)**

- Technician desk › Cameras shows a small live picture (480 wide, about 5 a second) of each named camera. Tap one to choose it; Full on stream also sets the stream to that camera alone. The buttons stay behind Hide pictures.
- Windows gives a camera to one program at a time, and the stream is drawn by a process of its own. So cameras the stream has give their picture from the stream page (`window.lcCams`, messages `q`/`Q`), and only the others are opened by LeurCast, in a hidden window that exists only while a desk looks.
- The stream comes first: when it is to show a camera the hidden window has, the output pages keep their settings until that camera is let go (`CameraWall.forStream`), at most 1.5 s. If a page still finds a camera in use, every camera is let go for 15 s.
- Cameras are opened at the size set in LeurCast and made small afterwards. Chromium keeps the size of whoever opens a camera first: a small preview would have made the audience screen's camera small too (measured: 640x480 instead of 1920x1080).
- One question for all cameras (`GET /api/desk/cameras`), answered when there is a newer picture; needs a paired desk and the camera permission. `network.deskPictures: false` turns it off.
- Measured here with three 720p test cameras: 0.3 to 0.5 of one processor core while a desk looks, nothing otherwise; the stream's own drawing did not change.

**Framed with notes (`builtin:framed-notes`)**

- Framed, with the notes of the live slide beside the next slide. Without notes the box is left out and Next has its full width; the other boxes never move (`stageBoxes`, element setting `hideEmpty`, also for your own layouts). Stage window and tablets.
- Auto uses it for PowerPoint, web slides, presentations and pictures. Choices that stood on Framed since round 197 follow; Framed chosen from now on stays.

## Round 197: Auto stage layout by content

- **Before:** Auto only knew where the live slide came from (Songs, a PowerPoint file, another presentation, the rest). A web link in a service is a presentation of one slide, so Canva and YouTube were both a "slide deck" and got the speaker-notes layout; pictures, videos and loops were "the rest" and got the lyrics layout.
- **Now** (`src/shared/stageAuto.ts` `slideContent`, `stageKindOf`): a playing video first, then songs, then what is on the slide (web slides, other website, video, picture, motion loop), then where it came from.

| On screen | Layout |
|---|---|
| PowerPoint, Canva and other web slides, other presentations, pictures | Framed |
| Videos, websites (YouTube, Vimeo and others), motion loops | Large |
| Songs, Bible, text, countdown, camera | Lyrics, as before |

- Words over a picture, video or loop stay text. A picture or video box counts when it covers at least half of the slide, or when there are no words. One deck keeps one layout, except for a web page, video or loop in it.
- Each of the nine kinds has its own choice under Stage layout. Saved choices from before are kept; only the old standard for PowerPoint and presentations becomes Framed (`stageAutoFull`). The same goes for backups.
- The line under the stage buttons says what Auto sees ("Web slides → Framed"), and the layout on the stage is always among the buttons.
- The stage display never drew motion loops; it now shows a still of them, also in Next slide. A stage tablet names them. A coming web page is named in Next slide.
- Stage tablets: a picture no longer covers the frame and caption after the layout changed.

## Round 196: Next goes on after the last page of a web presentation

- While a web slide show was live, every Next and Previous (keyboard, clicker, phone, Control API) went to the page, also when it had no further page. The clicker seemed dead at the end. Now LeurCast looks whether the page on the audience screen turned, and **goes on to the next slide by itself** when it is at its last page; Previous on the first page goes back (`src/shared/webTurn.ts`, `src/main/webTurn.ts`, `store.ts` `leaveWeb`).
- How it knows: the page's picture on the audience screen, the words and pictures on it, and its own counter ("3 / 10") once that has moved with a turn. The key is sent at once, so turning is as quick as before; the end is known about a second after the press (half a second with a counter).
- It does not leave too early: animations inside a page play first, a press within three seconds of going live or while pictures load never leaves, and of several quick presses only the last is judged. When it cannot be sure (a last page that moves all the time, a design of one page, no audience screen open) it says so, and one more press goes on (two more on a page that has moved all the time from the start).
- Next item (Ctrl+Page Down) still leaves the web page at any time.

## Round 195: the stage follows the web page

- A web page on a slide (a presentation made online, for example) showed only its first page on the stage display. The stage window and stage tablets each loaded **their own copy** of the page, and turning pages only reached the audience screen's copy. They now show a **live picture of the page on the audience screen**, so they are always on the same page, whether it was turned with the controls under Live, the phone, a clicker or a mouse on the audience screen (`src/main/webPictures.ts`, `components/WebPicture.tsx`).
- The stage window: the Current, Chords, Full song and Live screen boxes. Stage tablets: the same boxes, the Live screen box included. The page's sound no longer plays a second time from the stage window.
- **Extra outputs** show the web page too (they left it out before). Live cameras still stay on the audience screen.
- One capture of the audience window serves the stage, tablets, extra outputs and the stream. It runs only while something shows the page, and about four times a second while the page stands still. The stream's picture and rate are unchanged.
- While no audience screen is open there is nothing to follow: the stage loads the page itself, as before, and extra outputs show a card with the site's name.

## Round 194: old words leave with the transition
- **Audience screen:** with Crossfade, Wipe, Cover, Drop and Circle the old words now go as the new slide arrives. Before, they stayed whole until the transition ended and then vanished (`words` in `transitionAnimations`, `src/shared/animation.ts`). The stream page already looked right and is unchanged.
- Tests: `tests/round194.test.ts`; each transition compared between the audience window and the stream page, early and late, with the same and with a new background. Not tried on Windows.

## Round 193: more designs, elements, styles and animations
- **Designs:** 53 more ready slides (88 in all) and new groups for Christmas, Easter, baptism and communion, and children and youth (`src/shared/designsMore.ts`, helpers in `designParts.ts`). All drawn for LeurCast; Bible words are from the World English Bible and the King James Version.
- **Elements:** 45 more shapes, 9 more lines (wavy, zigzag, double, dash and dot), 14 more picture frames, 41 more ready blocks and 186 more icons. Buttons at the top show one kind at a time; the search looks through all of them.
- **Styles:** 12 **Looks** change colours, fonts and the heading's effect in one press. 14 more sets of colours, 10 more pairs of fonts, 10 more backgrounds and 5 more letter effects (glow, block, long shadow, sticker, pressed). Words on a card or label stay readable when the colours change (`readable` in `slideEdit.ts`).
- **Animate:** 16 more ways to arrive, 13 to leave, 9 repeating attention effects, 5 paths, 11 one-press sets and 8 slide transitions, the same on the audience screen and the stream page.
- **A slide holds up to 60 objects.** The designer now says so when you add one more; before, the slide could no longer be saved.
- Tests: `tests/round193.test.ts`; every new effect compared between the audience window and the stream page in the built app. Not tried on Windows.

## Round 192: every editor at the slide designer's size
- **One size for every editor window:** songs, countdown, countdown designer, audience layout, stage layout, second screen, extra outputs and the phone remote design open at the size of the slide designer (`EditorShell`, which no longer has a second size).
- **The picture takes the room there is** (`.fit-room` and `.fit-box` in `index.css`): as large as the window allows in its own shape, and whole. The side columns take a share of the window, so a large interface scale leaves room for it. At the smallest window (1100 x 680) with a 125% interface scale, the song editor's picture still needs a short scroll.
- **Stage layout editor:** the sample words are back. The sample video used for "Video time" was hiding them since Round 190. A built-in layout no longer shows a row of Add buttons that cannot be pressed.
- **Extra outputs can open when LeurCast starts** (`atStart`, a tick for each output), only when more than one display is connected.
- **The turned frame around objects at different angles is remembered** after a restart, on this computer.
- Tests: `tests/round192.test.ts`; each editor measured in the built app at three window sizes, at 100% and 125%. Not tried on Windows or with real extra displays.

## Round 191: handles that turn with everything you pick
- **Turn handle at the bottom** for one object and for several, on the object's own bottom side at every angle. If it cannot be reached there, it goes to the right side, then left, then top (`turnHandle` in `src/shared/slideEdit.ts`). It used to jump to the top near the bottom of the slide.
- **The frame around several objects turns with them** (`commonTurn`, `frameOf`), and `scaleMany` resizes along the turned sides with the opposite side staying where it is. Objects at a slant to the frame cannot be stretched one way without becoming skewed, so such a selection keeps its proportions.
- **Handles never cover each other:** an object too small for eight handles has them further out. The row of quick buttons and the size label keep off them.
- Tests: `tests/round191.test.ts`; checked in the built app with text, line, picture, icon, camera and shape, alone and together.

## Round 190: extra outputs, a stage that follows, larger compared Bibles, Find lyrics without ads
- **Extra outputs (Pro, `extraOutputs`).** Up to four windows beyond the audience, stage and second screen (`src/shared/extraOutputs.ts`, `windows.ts`, `audience/ExtraOutput.tsx`, `operator/ExtraOutputsEditor.tsx`). Own shape, text place, width and size, background, messages and videos. "Exact pixels" is a frameless window at its own pixels, so several walls can share an LED processor's display. They never take the operator's display or one in use; an automatic audience, stage or second screen leaves a wall's chosen display alone while another is free.
- **Find lyrics.** `src/shared/adRules.ts`: requests to known advertising networks are not made and marked advertising is hidden, only in the lyrics browser, with a switch. Opening a result reads the song at once (with a switch); the check window still comes before anything is saved. Nothing is done against pages that refuse or ask for ads.
- **Smarter stage.** `src/shared/stageAuto.ts`: a layout per kind of content, `stageLayoutId: 'auto'` from phone, desk and macros. New layouts "Full song in two columns" and "Slides and PowerPoint with speaker notes", in the app and on tablets.
- **Compared Bibles.** `src/shared/compareFit.ts` works out the largest text size for two to four versions, side by side or stacked.
- **Text slides in the designer.** `designTextSlide` turns a playlist text slide into a designed slide in the same place, with its notes, time, hotkey and cue.
- Tests: `tests/round190.test.ts`. Checked in the built app with stand-in web pages and simulated displays; not on a real LED wall, on Windows or with the live search engines.