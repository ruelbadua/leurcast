# Streaming Layout: architecture assessment (Round 141)

**Request.** A dedicated layout for the stream with these parts:

- logos, backgrounds, overlays, service information, timers and text;
- each part placed and sized on its own;
- slides, images, videos or announcements shown on the stream without changing the Audience Screen;
- pre-service announcements, countdowns and promos;
- a stream that can run on its own.

**Short answer.** It is technically feasible, and it can be built without touching the existing presentation and streaming paths. It is not a fix, though. It is a feature of about three to four weeks' work, with its own testing. It should **not** go into the build for Saturday's service. Changing the program picture's source days before a live service is the kind of change that causes the problems this round set out to remove.

## What Round 142 built

The first two steps of the order below, kept behind the **Follow audience** default, so nothing changes for anyone who does not use them.

- **The stream's own content** (`shared/streamProgram.ts`, `main/streamProgramEngine.ts`). A second live state in main, changed only by its own commands: `send` (a slide on the stream only), `black` (the stream's own content to black and back) and `follow` (back to the audience screen). `goLive` never touches it. It is not saved: after a restart the stream follows the audience screen. End Live also returns it to Follow audience.
- **Only the stream page draws it.** `buildBrowserOutput` gets `streamOwn` (frame, words, label, motion design). The `/output` page swaps it in only when it is the stream page (`mode=frame`, not transparent, not a phone, not `view=audience`). That page makes LeurCast's stream, the feed for OBS and vMix and the recording, and is the "stream page" source in OBS or vMix. The audience window, the stage display, the second screen, the lyrics page, the audience web page and phones never read it.
- **Sound.** While the stream shows its own content, the audience screen's video is not heard on the stream (the stream controller is told there is no room video). Background music and the microphone go on as before.
- **Web pages stay with the audience screen** and are refused with a reason (`streamSlideProblem`): they are mirrored from the audience window. (Round 142 refused videos too; Round 143 added them, below.)
- **Where a prop shows** (`PropDef.target`: both, audience, stream). "Stream only" logos, LIVE badges, clocks, timers, lower thirds and scoreboards are drawn on the stream page only; "Audience screen only" ones never reach the stream. Announcement loops are not drawn on the stream page at all yet, so they have no Show on choice.
- **Operator.** A Stream strip under the Live monitor: "Stream follows audience" or "Stream: own content" (amber) with a small monitor of what the stream shows, **Send to stream** (the Preview slide), black, and **Follow audience**. It can be hidden in Settings like the other strips.
- **Checked in the real app** with the audience window open and a reader of the feed for OBS: the stream turned green while the audience window stayed red, then the audience went blue while the stream stayed green; the stream's black did not touch the audience; a video was refused with its reason; Follow audience brought the audience's blue back to the feed; a "Stream only" prop showed on the feed and not on the audience window, an "Audience screen only" one the other way round, and one with no choice on both.

## What Round 143 built

- **Videos on the stream alone.** `StreamProgramState.video` is a clock kept in main (`StreamVideo`: position at a wall-clock moment, playing, loop, length). `streamVideoMedia` turns it into the same shape as the audience screen's video report, and it goes to the same two places: the stream page's `media` (inside `streamOwn`), and `StreamController.roomVideo`, whose `RoomFollower` makes the `VideoClock` that both the page's picture and LeurCast's own decoding of the sound follow (Round 132). Nothing about the sync code changed; only its input.
- Commands `video` (play, pause, restart, loop) from the operator, and `videoEnded` / `videoLength` from the engine only (a timer ends the video on time; ffmpeg reads a length the library does not have yet).
- While the stream shows its own content, `roomVideo` takes the stream's own video, or none, never the audience screen's.
- **Measured** (README, Round 143): flash-to-beep on the feed the same as the audience path within one frame.

## What Round 145 built

- **The countdown screen on the stream page.** `shared/streamCountdown.ts` turns the countdown screen and its timer into `BrowserCountdown` (look, time left, running); `BrowserOutput.countdown` carries it while the audience screen shows it, `streamOwn.countdown` while the stream shows its own. The page draws it in `#cd` between the slides and the props and counts the seconds itself between updates. Designs and a camera background fall back to the plain look.
- **`StreamProgramState.countdown`** (command `countdown`): the stream's own countdown screen, with nothing behind it.
- **Scenes** (`shared/streamScenes.ts`, setting `streamScenes`): items `countdown` (seconds), `video` (library video, to its end) and `slides` (a presentation, seconds per slide). The engine in main (`StreamProgramEngine.startScene`) expands them into steps when Play is pressed, applies each with the same commands as the operator (`countdown`, `send`) and moves on by a timer or the video's end (`videoEnded`); `StreamProgramState.scene` says where it is. Operator content (`send`, `countdown`, `follow`) and `stopScene` end it; `followAtZero` watches the countdown screen's timer and follows the audience screen when it reaches zero (a countdown to a time that starts over counts too).
- Phone (`streamScene`, ops `countdown` / `stopScene`), Control API (`stream-scene/<id>`, `stream-content/countdown|stop-scene`) and Companion 1.4.0.

## What Round 152 built

- **Macros**: `MacroAction` `cameraPreset {presetId, target}` and `streamTransition {presetId}`.
  - `planMacro` resolves each one against `cameraPresets` or `transitionPresets` when the macro runs, giving the effects `cameraScene` or `streamTransition`.
  - The runner applies them through `withCameraScene` or the `streamTransition` setting.
- **Two cameras in Equal**:
  - `CameraScene.second` holds a named camera id, and `cameraRects` gives `secondCamera` (the slides' rectangle) only in Equal.
  - `secondCameraOf` refuses a missing camera, or one that is the same as the camera in use.
  - `browserCameraOf` sends `second {deviceId, deviceLabel, size, fps, mirror, rect}`.
  - The stream page opens it in `#cam2` and shows it, hiding the slides, only while `cam2State==='ok'`. It has its own stall watchdog (4 s), a 5 s retry and a frame-rate log line.
  - The audience window does the same in `useCameraPlacement`.
- **Two-camera check** (`shared/twoCamera.ts`, `TwoCameraCheck.tsx`):
  - it runs one camera for 6 s, then both for 10 s, with requestVideoFrameCallback counts and `perf.sample()`;
  - the verdict measures against the lower of the rate asked and what one camera sends alone: ok means at least 85% with the computer under 75% busy; warn means at least 60% and under 90%;
  - a verdict of `bad` keeps the choice locked.
- **Draft monitor**: `DraftMonitor` in StreamingWorkspace draws `{...camera, screen: draft}` with the audience-screen drawing code on a still `OutputView` of the live slide, inside `StreamLayoutView` when a stream layout is on.

## What Round 151 built

- `shared/presets.ts`:
  - `TransitionPreset {id, name, transition}` and `CameraPreset {id, name, scene}`, kept in the settings `transitionPresets` (three defaults) and `cameraPresets`;
  - checked by `isTransitionPresets` and `isCameraPresets`: exact keys, unique ids, at most 24, names up to 40 characters.
- **Copies, not references**:
  - a picker copies the value into `streamTransition`, a scene step's `transition`, or `camera.stream` / `camera.screen` (`withCameraScene`);
  - `transitionPresetFor` and `cameraPresetFor` (key-order-independent) find the name to show.
  - So the stream engine, the stream page and scenes did not change.
- **Phone and Control API**:
  - `RemoteCommand {type:'cameraPreset', id, target}` (default target: the stream), with the `camera` permission;
  - `network.ts` applies it from `settings.cameraPresets`;
  - `RemoteState.camera.saved` and `savedStream` feed the phone's `#camsaved` row;
  - Control API path: `camera-preset`.
- **Renderer**:
  - `operator/Presets.tsx`: `TransitionPresetPick`, `TransitionPresetsCard`, `CameraPresetsPanel`;
  - the camera strip's Saved group is in `CameraStrip` (it reads the setting directly, so `Presets.tsx`, which imports `LayoutPreview` from `CameraViews`, is not imported back).

## What Round 150 built

- **A transition per scene step**:
  - `StreamSceneItem.transition?` → `SceneStep.transition` → `SceneInfo.transition`.
  - The engine builds the step's `SceneInfo` (`stepInfo`) before applying it, and passes it in the same `send` or `countdown` command as the content. The reducer sets `scene` in the same change, so the page sees the content and its transition together.
  - `streamOwnOf` adds `step` (scene id and step number) and `stepTransition`.
  - The page uses `stepTransition` only when `step` differs from the last one (`ptStepKey`).
  - `ProgramKey.step` makes slide-to-slide steps a program change only when the step has its own transition; otherwise slides keep the slide transition.
- **The "equal" camera layout** (`shared/camera.ts`):
  - `equalRects(scene, aspect)` gives two boxes of the same size, each 16:9 in pixels: height share = width share × aspect × 9/16. They shrink together if the pair would be taller than the screen.
  - Optional `CameraScene` fields, checked in `isCameraScene`, so old settings load: `gap` (0–10), `fill` (50–100), `pos` (0–100) and `bg` (`StreamBackground`). Defaults are in `EQUAL_DEFAULTS` and `DEFAULT_EQUAL_BG`.
  - `CameraRects.backdrop` asks for the background.
- **Where the background is drawn**:
  - Stream: `browserCameraOf` passes `bg`, with its motion design, to the page. The page draws it in `#cbg`, inside the program box under `#stage`, with `paintBg`, which the stream layout's `#bgl` now shares.
  - Audience: `useCameraPlacement` returns `backdrop` (a `BackgroundView`) and `slidesRounded`, and `OutputView` draws it first.
  - The background is part of the camera transition key.
  - `sameCameraPlace` compares the new fields (web mirror).
- **Streaming layout workspace**: `ShowView` and `ModuleId` gain `'streaming'`, and `StreamingWorkspace.tsx` reuses `SceneEditor`/`LayoutPreview` (exported from `CameraViews`), `StreamProgramBar`, `StreamLayoutDialog` and `StreamScenesDialog`. The camera layout is a draft until Apply, which saves `camera.stream` only.
- **Shared parts**: `BackgroundFields` (operator) and `BackgroundView` (renderer) are used by both the stream layout and the equal layout.

## What Round 149 built

- **Program transitions** (`src/shared/streamTransition.ts`, the stream page in `src/main/web/pages.ts`). One setting, `streamTransition` {type, ms}, chosen in the stream bar. `effectFor(setting, before, after)` compares what the program shows (camera layout and position, the camera, the video, the layout, the source, the countdown) and picks the effect: nothing, a cut, a move (only layouts and positions changed, or the same camera device) or the chosen effect. The same function runs in the page (copied in with `toString()`), so the rule is tested once.
- The page copies the old picture (videos and canvases as their last picture, the same live camera kept live over its last picture, frames left out) over the new one and animates the copy away. It holds the copy until a new video or camera shows its first picture (at most 4 s). A move animates the program box, the slides, the video and the camera to their new places with CSS transitions.
- **The scene's next video** (`SceneInfo.nextVideo` → `StreamOwn.nextVideo`): the page loads it in advance and takes that element when the step comes.
- **End Live and scenes**: `{ type: 'follow', endLive: true }` leaves a running scene alone.
- Not built: a transition per scene step, or per layout. One setting covers the stream for now.

## What Round 148 built

- **Scenes choose layouts**: `StreamScene.layout` and `endLayout` (a saved layout's id, or 'off'; absent leaves the layout). `StreamProgramEngine` calls `useLayout` when a scene starts and when it ends for any reason but another scene taking over; the main process applies it with `applySavedLayout`, as the bar, phones and the Control API do.
- **The bar's monitor** draws the layout with `StreamLayoutView` (renderer), the same geometry as the stream page: background, `programRect` box with the program scaled into it, layers.
- **Feed smoothness** (not layout work, found while checking the feed): same-moment paints (`SAME_MS`) refresh the newest picture (`FrameClock.update`), and the lip sync comparison runs in slices (`runSliced`).

## What Round 147 built

- **Saved layouts** (setting `streamLayouts`, `SavedStreamLayout` in `shared/streamLayout.ts`). The setting `streamLayout` stays the layout in use, so the stream page and `browserStreamLayout` are unchanged; it now carries the `id` and `name` of the saved layout it is a copy of. `applySavedLayout(current, saved, id | null)` is the one switch used by the stream bar, the phone (`{type:'streamLayout', id}`), the Control API (`stream-layout/<id>`, `stream-layout/off`) and Companion 1.5.0; `activeLayoutId` says which saved layout is on the stream. `migrateLayouts` turns a Round 146 layout into "Layout 1" once at start (`migrated.r147Layouts`). A change to either setting pushes the stream page at once.
- **The camera behind the countdown** (`BrowserCountdown.camera`, `streamCountdownCamera`): the stream page's `cdCamOf` gives `applyCamera` the countdown's camera in place of the camera scene, filling the program (`CD_CAM_RECTS`), so the opening, finding by name, the frozen-picture watchdog and the log are the stream camera's own. `#cd` is drawn see-through (with the dim) once the camera plays; the camera's sound stays off while it serves the countdown.

## What Round 146 built

- **Countdown designs on the stream page.** A second renderer page, `stream-countdown.html` (its own input in `electron.vite.config.ts`), renders the app's `CountdownView`. The web server serves it at `/stream-countdown` (output key or phone token; `frame-ancestors 'self'`), only the files it loads at `/assets/<name>` (`main/countdownFrame.ts` reads the closure from the build), and the built-in design templates at `/countdown/<file>`. `media://` addresses are turned into server addresses by `components/mediaScheme.ts` (`shared/streamCountdownFrame.ts`). `BrowserCountdown.design` (`streamCountdownDesign`) carries the countdown screen without its camera, your own design, the motion designs it uses and the timer; the stream page holds the frame in `#cdf` and posts it the design; with no build the page draws the plain look.
- **Stream layout** (`shared/streamLayout.ts`, setting `streamLayout`): `background` (colour, gradient, image, video, motion; dim), `program` (x, y, size in % of the canvas, radius, border, shadow) and `layers` (image, text). `browserStreamLayout` gives the page the layout only when it is on; `BrowserOutput.streamLayout` carries it. The page wraps the program (`#stage`, `#cd`, `#cdf`) in `#prog` and scales it into its box with a transform; `#bgl` is under it and `#lay` over it; props, messages and Black stay full-canvas. Only the stream page draws it (not the OBS audience page or the phone).
- Editor: `operator/StreamLayout.tsx`, opened from the stream bar's Layout button.

## How the stream's picture is made today

```
Live state (the slide that is live, the overlays)
   └─► buildBrowserOutput (network.ts) ─► /output page in the drawing process (captureProcess.ts)
                                               ├─ camera scene for the stream (CameraSettings.stream)
                                               ├─ the slide, video, web page or motion loop
                                               └─ overlays: messages, lower third, props
                                            └─► frames ─► encoder (stream.ts) ─► relay ─► YouTube / OBS feed / SRT / recording
```

Every output, the Audience Screen included, draws from the **same live state**. The stream has its own *camera scene* (Round 140), so it can show the camera full-screen while the projector shows slides. It has no content of its own.

## Proposed architecture

1. **A second live state: "stream program".** It has the same shape as the live state and is kept in main next to the existing one. Its default mode is **Follow Audience**. In that mode it *is* the audience state, so nothing changes for anyone who does not use the feature. In **Independent** mode, the operator sends items to it ("Send to stream") from the same lists they use today. A separate dispatcher writes to it. `goLive` never touches it, so the Audience, Stage and Phone Remote paths stay as they are.
2. **A stream layout document.** This is a canvas the size of the stream. It has layers, each with a position, size, opacity and visible/hidden state:
   - the program, from either live state;
   - the camera;
   - logo images;
   - text, with service information placeholders;
   - timers, using the existing timer engine;
   - lower thirds, reusing the existing overlay;
   - a background.

   It is stored like the existing Audience and Stage layouts and edited with the existing layout editor, which already places and sizes boxes.
3. **The drawing page reads both.** `buildBrowserOutput` gains a `stream` object made from the stream program and the layout. The `/output` page already composites the camera, slides, web pages and overlays, so the layout's layers become more absolutely positioned boxes on that page. OBS and vMix get the result through the program feed with no change on their side.
4. **Pre-service mode** is a saved scene, for example a countdown, a promo video loop and an announcements rotation. It plays on the stream program while the Audience Screen shows something else. It is built from the existing countdown, announcement-loop and video players.
5. **The operator view** gets a small **Stream** monitor beside Live, showing what the stream program has. It gets two toggles: **Follow Audience** / **Independent**, and **Send to stream**. The Phone Remote gets the same two actions later.

## Risks and how this design limits them

| Risk | Limit |
|---|---|
| The Audience Screen changes when only the stream should | A separate state and dispatcher. `goLive` and the audience path are unchanged. The test suite covers that the audience frames do not change while the stream program does. |
| Load on the drawing process (two videos playing at once) | Independent mode can play a video on the stream while the room shows another. That doubles the decoding in the drawing process. Measure it on the target PC, and limit it to one stream-only video. |
| Sound | The stream's sound today follows the audience video (Rounds 130–133). In Independent mode the stream's video sound must come from the stream program's video. The audio capture already comes from the drawing page, so this follows naturally, but it needs its own A/V sync tests. |
| The operator sends to the wrong output | A clear STREAM badge and colour on the Stream monitor. Independent mode turns off after End Live. |

## Suggested order (after Saturday)

1. ~~Stream graphics: logos, text, timers, positions.~~ Done in Round 142 as "Show on: Stream only" on props (the props editor already places and sizes them). A separate stream layout document with a background layer is still open.
2. ~~Stream program state with Follow / Independent and Send to stream, for slides and images.~~ Done in Round 142.
3. ~~Videos on the stream program, with A/V sync tests.~~ Done in Round 143. Pre-service scenes are still open.
4. ~~Phone Remote and Companion actions.~~ Done in Round 144 (phone card, Stream only in Slides, Control API `stream-content/*` and `stream-send/<id>`, Companion 1.3.0).
5. ~~Pre-service mode.~~ Done in Round 145 (see below).
6. ~~A stream layout document with a background layer, and countdown designs on the stream.~~ Done in Round 146.
7. ~~Several saved layouts, switched from the phone and Companion too; the camera behind the countdown on the stream.~~ Done in Round 147.
8. ~~A layout chosen by a pre-service scene (while it plays, and when it ends); the layout in the bar's monitor.~~ Done in Round 148. Next: a layout per scene step, if wanted.

Each step ships on its own, behind the Follow Audience default.
