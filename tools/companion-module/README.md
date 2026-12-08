# CueDeck module for Bitfocus Companion (Round 54)

Stream Deck buttons for CueDeck that light up as things change. It talks to CueDeck's Control API WebSocket
(`ws://<computer>:<port>/api/v1/ws`, see `src/shared/controlApi.ts` and `src/main/controlSocket.ts` in CueDeck).

- `src/main.js`: the Companion instance (settings, actions, feedbacks, variables, presets). Companion module API 2.1
  (Companion 5.0 or later); the class is the default export.
- `src/client.js`: the connection (reconnects by itself; reports a wrong key, a turned-off API or a lost network).
- `src/logic.js`: what each action sends and when each feedback lights, without Companion code.
- `companion/manifest.json`, `companion/HELP.md`: what Companion shows.

Tests in CueDeck's `tests/round54.test.ts` run the client, the logic and the module class (with a stand-in for Companion)
against a real CueDeck web server.

## Using it before it is in Companion's module store

1. Install Node 22 and Yarn 4 (`corepack enable`), then in this folder: `yarn install`, then `yarn package` (makes
   `cuedeck-presenter-<version>.tgz`). `yarn check` runs Bitfocus's `companion-module-check`.
2. In Companion: **Settings › Developer › Developer modules path**, or **Modules › Import module package** with the `.tgz`.
3. Add a **CueDeck** connection, and fill in the address, port and key from CueDeck (Settings › Remote › Phone and OBS).

## Publishing

The folder follows Bitfocus's JavaScript module template, so it can be pushed as it is to
`bitfocus/companion-module-cuedeck-presenter` and submitted in the Bitfocus Developer Portal. The steps, with the request to
send Bitfocus, are in CueDeck's `docs/COMPANION-PUBLISHING.md`. To release a new version: raise `version` in `package.json`,
commit, tag `v<version>`, push, then **Submit Version** in the portal.
