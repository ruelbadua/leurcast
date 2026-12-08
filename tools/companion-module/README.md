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

1. Install Node 22, then in this folder: `npm install`, then `npm run package` (makes a `.tgz`).
2. In Companion: **Settings › Developer › Developer modules path**, or **Modules › Import module package** with the `.tgz`.
3. Add a **CueDeck** connection, and fill in the address, port and key from CueDeck (Settings › Remote › Phone and OBS).

To publish it for everyone, it goes to Bitfocus as `companion-module-cuedeck-presenter` (their module review process).
