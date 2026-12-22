# Streaming Layout: architecture assessment (Round 141)

**Request.** A dedicated layout for the stream with these parts:

- logos, backgrounds, overlays, service information, timers and text;
- each part placed and sized on its own;
- slides, images, videos or announcements shown on the stream without changing the Audience Screen;
- pre-service announcements, countdowns and promos;
- a stream that can run on its own.

**Short answer.** It is technically feasible, and it can be built without touching the existing presentation and streaming paths. It is not a fix, though. It is a feature of about three to four weeks' work, with its own testing. It should **not** go into the build for Saturday's service. Changing the program picture's source days before a live service is the kind of change that causes the problems this round set out to remove.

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

1. Stream layout document and editor: logos, text, timers, positions. Low risk; it only adds boxes on the stream page.
2. Stream program state with Follow / Independent and Send to stream, for slides and images.
3. Videos and pre-service scenes on the stream program, with A/V sync tests.
4. Phone Remote and Companion actions.

Each step ships on its own, behind the Follow Audience default.
