# LeurCast module for Bitfocus Companion (Round 54)

Stream Deck buttons for LeurCast that light up as things change. It talks to LeurCast's Control API WebSocket
(`ws://<computer>:<port>/api/v1/ws`, see `src/shared/controlApi.ts` and `src/main/controlSocket.ts` in LeurCast).

- `src/main.js`: the Companion instance (settings, actions, feedbacks, variables, presets). Companion module API 2.1
  (Companion 5.0 or later); the class is the default export.
- `src/client.js`: the connection (reconnects by itself; reports a wrong key, a turned-off API or a lost network).
- `src/logic.js`: what each action sends and when each feedback lights, without Companion code.
- `companion/manifest.json`, `companion/HELP.md`: what Companion shows.

Tests in LeurCast's `tests/round54.test.ts` run the client, the logic and the module class (with a stand-in for Companion)
against a real LeurCast web server.

Round 59 added vMix and OBS actions, feedbacks, variables and presets (they appear once LeurCast reports that it is linked
to vMix or OBS); `tests/round59companion.test.ts` checks that every one sends an address LeurCast accepts.

## Versions

- **1.5.0**: saved stream layouts (LeurCast Round 147): the action "Use a stream layout" (or Off), the feedback "A stream layout is on the stream",
  the variable `stream_layout` and a preset for each saved layout.
- **1.4.0**: pre-service scenes (LeurCast Round 145): the countdown screen on the stream, play a scene, stop it, with feedbacks,
  the variable `stream_scene` and presets (one per scene).
- **1.3.0**: what the stream shows (LeurCast Round 144): Follow audience, the stream's own black, and the stream's own video (play /
  pause, from the start, loop), with feedbacks, variables (`stream_content`, `stream_video`, `stream_video_time`) and presets.
- **1.1.0**: vMix and OBS buttons (LeurCast overlay on/off, LeurCast to preview or program, cut, fade, fade to black, OBS scenes with
  program/preview colours, OBS's LeurCast source, transition, and vMix's and OBS's stream and recording), their feedbacks,
  variables (`vmix_program`, `vmix_preview`, `obs_program`, `obs_preview`) and presets. Needs LeurCast with Round 59 or later.
- **1.0.0**: the first release: slides, the service, black/freeze/clear, timers, messages, props, stage layouts, macros, stream
  and recording, music, with live feedback.

## Using it before it is in Companion's module store

1. Install Node 22 and Yarn 4 (`corepack enable`), then in this folder: `yarn install`, then `yarn package` (makes
   `leurcast-presenter-<version>.tgz`). `yarn check` runs Bitfocus's `companion-module-check`.
2. In Companion: **Settings › Developer › Developer modules path**, or **Modules › Import module package** with the `.tgz`.
3. Add a **LeurCast** connection, and fill in the address, port and key from LeurCast (Settings › Remote › Phone and OBS).

## Publishing

The folder follows Bitfocus's JavaScript module template, so it can be pushed as it is to
`bitfocus/companion-module-leurcast-presenter` and submitted in the Bitfocus Developer Portal. The steps, with the request to
send Bitfocus, are in LeurCast's `docs/COMPANION-PUBLISHING.md`. To release a new version: raise `version` in `package.json`,
commit, tag `v<version>`, push, then **Submit Version** in the portal.
