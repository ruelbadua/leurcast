# Round 52 review: senior developer and QA assessment

This round reviewed the whole application before changing it, then upgraded the stack, fixed what the audit found, and added
one Pro and one Studio feature. It is in three commits: **52a** (stack), **52b** (stability, security, performance) and
**52c** (new features, this document).

## 1. How the review was done

- Read the main process (window and IPC setup, web server, licence, secrets, streaming and recording controllers, database),
  the preload bridge, and the operator, audience and stage renderers.
- `npm outdated` and `npm audit` (runtime and full), and each library's end-of-life status.
- Ran the full test suite, the production build and the packaged Linux build, and drove the real app with Playwright under Xvfb:
  library persistence, song creation, the audience and stage windows, and the new features end to end.
- Screenshots before and after the upgrade to compare the look (Tailwind 4).

## 2. Findings

| # | Area | Finding | Severity | Status |
|---|---|---|---|---|
| 1 | Dependencies | Electron 33 was end of life (no security fixes). | High | **Fixed**: Electron 45.6.1 |
| 2 | Dependencies | `builder-util-runtime` advisory through electron-updater. | High | **Fixed**: electron-updater 6.8.11; runtime `npm audit`: 0 |
| 3 | Build | better-sqlite3 is a native module: it must be rebuilt per Electron version, has no prebuilds for current Electron, and needs a C++ toolchain on Windows. | High | **Fixed**: Node's built-in `node:sqlite` (same engine the tests used) |
| 4 | Bug | Slide PDF export passed the removed `marginType` option, so "no margins" was silently ignored. | Medium | **Fixed**: explicit zero margins |
| 5 | Stability | One error in any React component blanked the whole operator window, mid-service. | High | **Fixed**: error boundaries per column; output windows stay dark and retry |
| 6 | Diagnostics | Errors in the windows never reached the log file, so a problem in a service could not be found afterwards. | Medium | **Fixed**: rate-limited, sanitised renderer → log channel |
| 7 | Security | The packaged app accepted `ELECTRON_RUN_AS_NODE`, `NODE_OPTIONS` and `--inspect`, and did not check its ASAR. | Medium | **Fixed**: Electron fuses (checked on a packaged build) |
| 8 | Security | Secrets used the synchronous `safeStorage` calls, deprecated in Electron 45; a key rotated by the OS was never re-saved. | Low | **Fixed**: async safeStorage, ordered writes, re-encryption |
| 9 | Performance | Every window loaded the whole 3.8 MB operator script; pdf.js loaded at start. | Medium | **Fixed**: code split per window (~0.9 MB for output windows); pdf.js on demand |
| 10 | Size | Renderer libraries were runtime dependencies, so the installer shipped 82 MB of `node_modules`. | Medium | **Fixed**: app.asar 9.8 MB, no native code |
| 11 | Robustness | The LAN server had no overall socket limit (live streams had their own). | Low | **Fixed**: `maxConnections` backstop |
| 12 | Database | No busy timeout; the WAL was never checkpointed on quit. | Low | **Fixed**: busy timeout, `synchronous=NORMAL`, checkpoint and close on quit |
| 13 | Build | Tailwind 3, PostCSS and autoprefixer; deprecated TypeScript `baseUrl`; deprecated electron-vite plugins. | Low | **Fixed**: Tailwind 4, TS 7, electron-vite 6 |
| 14 | UI | Bible page: the download icon wrapped onto its own line. | Low | **Fixed** |
| 15 | Feature gap | No way to drive CueDeck from a Stream Deck or a hardware panel without the phone remote. | — | **Added**: Control API (Pro) |
| 16 | Feature gap | A dropped stream lost part of the service with no local copy unless someone remembered to record. | — | **Added**: backup recording with the stream (Studio) |

Checked and found sound (no change needed): a strict Content Security Policy; `sandbox` and `contextIsolation` on every window;
navigation and new windows refused; PIN login with per-device and global lockout and constant-time comparison; the media
protocol serves only files the library knows; local folders are checked; request bodies and live-update streams are capped.

## 3. New in this round

### Control API for Stream Deck and Companion (Pro)

An HTTP API on the existing LAN server, for Bitfocus Companion, Stream Deck web-request buttons, hardware panels and scripts.

- `GET /api/v1/status`: what is live, black/frozen, stream and recording state, and the ids of macros, timers, messages, props and
  stage layouts (no presenter notes, chat or people).
- `POST /api/v1/command`: the same JSON commands as the phone remote.
- `GET|POST /api/v1/do/…`: short addresses (`next`, `black/toggle`, `macro/<id>`, `timer/<id>/start`, `scripture?ref=…`) for
  devices that can only open a link.
- Security: a 128-bit key in `Authorization: Bearer`, `X-CueDeck-Key` or `?key=`; constant-time comparison; wrong keys are
  throttled per device and overall; every command goes through the phone remote's whitelist, so nothing can be changed or
  deleted; the stream and recordings still need their own switch; the key is local to the computer (never in backups); the API
  does not exist (404) while it is off or the licence does not include it.

### Backup recording with the stream (Studio)

Settings › Streaming › Recording: **Record a backup whenever the stream is on**. A recording starts with the stream and stops
when it ends. A recording someone started by hand is left alone; reconnecting does not restart it.

## 4. Remaining issues and recommendations

- **NDI output** needs the proprietary NDI SDK (a native library with its own licence). Not added; browser sources and the built-in
  stream cover most uses.
- **Round 53 update**: the build-time advisories (now 0), the Licence Maker fuses, Windows checks (a Windows workflow that
  installs, smoke-tests, uninstalls and tamper-tests every build) and code signing (ready; needs a certificate or Azure
  Trusted Signing account, see `docs/CODE-SIGNING.md`) are done. Still manual: real hardware (projectors, Stream Deck, PTZ),
  see `docs/hardware-checklist.md`.
- **Round 54 update**: the Companion module (`tools/companion-module`), live feedback over a WebSocket and an event stream
  (`/api/v1/ws`, `/api/v1/events`), and end-to-end UI tests in CI (`e2e/app.e2e.mjs`) are done. Next candidates are in
  `docs/missing-modules.md`.
