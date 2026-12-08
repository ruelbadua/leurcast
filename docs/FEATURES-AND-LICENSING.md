# CueDeck: feature inventory, Free / Pro / Studio, and licensing

Round 47. **The licensing system described in section 3 is built into the app.** Section 2 is the plan it enforces. Some items are marked *planned*: they are part of the offer but not in the app yet.

---

## 1. Feature inventory (what CueDeck does today)

Grouped by module, the way the operator sees them.

### 1.1 Services (Playlists)
- Services and reusable service templates, with groups, rename, duplicate, delete/restore/**delete permanently**, and drag-and-drop order.
- Service items: songs, presentations, Scripture, text slides, images, videos, audio, motion loops, countdowns, web pages, cameras, and headers/groups.
- Per-service details: date, event name, planned time per item, service clock, start time, overrun warnings.
- Per-service song key and arrangement, slide order, colour labels and hotkeys.
- Run sheet PDF, chord charts and lyric sheets for the whole service, and sermon notes (paged on the stage display, printable).
- "Back to the service" after an off-flow slide, Up Next, and Reorder mode.

### 1.2 Songs
- Library with search, tags, CCLI number, author and copyright; Trash with Restore and **Delete permanently**.
- Song Studio editor: sections, slides, lines per slide, arrangements, a second language, style, motion, notes, and a lyrics-text view.
- Chords: inline [G] chords, the Chord Editor, transposing, Nashville numbers, capo, a key for today's service only, and stage chords.
- Import: plain text, OpenLyrics, SongSelect (.usr/.txt), .pro6/.pro, CueDeck files, and duplicate detection.
- CCLI: usage history, reports, and credit lines on slides.

### 1.3 Presentations
- Slide designer: text boxes, shapes, images, video, web content, and cameras. Includes layers, alignment, keyboard nudging and inline text editing.
- Text options: fonts (including installed fonts), effects, IN/OUT text animations, 10 text directions, and vertical and angled text.
- Built-in templates, groups, sort and filter, transitions per slide, presenter notes, and slide background music.
- PowerPoint (.pptx) import with high fidelity (Morph, fonts, pictures at the edges), plus PDF and photo import.
- Delete, Restore and **Delete permanently**. Built-in templates are protected.

### 1.4 Scripture
- Bible browser with ranges, multi-verse selection and two translations side by side.
- Formats: Zefania, OSIS, OpenSong, Beblia, USFX, USFM and native; a download catalogue.
- Combined verses on one slide, and Scripture style options.

### 1.5 Media library
- Images, video, audio and motion loops (SVG/GIF, plus 40+ built-in designs) with a motion-loop editor (colours, names, animations).
- Local folders, sort, grid/list, drag-and-drop import, multi-select, rename, and video markers.
- Video conversion on import, stock photos and videos from Pexels, and right-click "Add to playlist / presentation".
- Deleted with Restore and **Delete permanently**. Files that are still in use are never erased.

### 1.6 Live output
- Audience screen, a second audience screen, and the stage display with layouts editable in a layout editor.
- Preview/Live monitors, Go Live / End Live, Black, Clear text, Clear everything, Freeze and live zoom (100–200%).
- Transitions with per-transition length, rehearsal mode, auto-advance and aspect ratio.
- LED walls, shaped screens, output mapping, edge blending, and fill and key.
- Logo watermark, announcement loop layer, messages, props (scoreboard, lower third) and timers.
- Countdowns with 12 built-in designs, motion-loop or camera backgrounds, and animations. Countdowns can also be service items.

### 1.7 Audio
- Background music player and playlists, ducking under video, slide music, preview sound, and choice of output device.

### 1.8 Streaming and cameras
- Built-in encoder (OBS-style) sending to several destinations (RTMP/RTMPS, YouTube, SRT), with reconnecting senders and congestion handling.
- Scheduled streams, viewer chat (YouTube and others), and slides over the camera (corner overlays).
- Cameras: several inputs, green screen (chroma key), PTZ (USB and VISCA over IP), and phone cameras.

### 1.9 Remote and show control
- Phone remote (slides, Bible, chat, video, full screen, keep awake), plus stage tablets with a QR code.
- Remote users with role permissions.
- MIDI control, macros, looks, hotkeys, scheduled actions, and OBS browser sources.

### 1.10 Application and data
- Settings in 9 pages, links that jump to the exact section, 14 interface languages, appearance themes and icon colours.
- Performance engine with profiles.
- Full backup and restore, settings export/import, and transfer of a single service.
- Automatic updates from GitHub Releases (`ruelbadua/cuedeck-releases`), a diagnostics log and a system report.
- Help topics, a getting-started tour, a setup checklist, sticky notes, Prepare/Service modes, and a splash screen.

---

## 2. Free, Pro and Studio

The principle: **a small church must be able to run a complete service on Free**, forever. Pro sells production scale and automation; Studio adds broadcast. Nothing a church creates is ever locked away: a plan only gates *doing* certain things, never *opening, changing, exporting or backing up* your own data.

| Area | Free | Pro adds | Studio adds to Pro |
|---|---|---|---|
| Services | Unlimited services, all item types, templates, run sheets, timing | | |
| Songs | Unlimited library, editor, chords, transposing, all imports, CCLI reports | | |
| Stage | Stage display, chords and presenter notes on stage, stage layouts, tablets | | |
| Presentations | Designer, templates, PowerPoint/PDF import | | |
| Scripture | Every Bible format, browser, download catalogue. *Planned:* public-domain Bibles bundled | | |
| Media | Library, built-in motion loops, video conversion, markers | Stock photos and videos, motion loop editor | |
| Countdowns | 3 designs | All countdown designs | |
| Output | One audience screen, transitions, Black/Clear, live zoom | Second audience screen | |
| Audio | Background music, ducking, slide music | | |
| Remote | Phone remote with the shared PIN | Remote users with their own codes and roles; Control API for Stream Deck / Companion | |
| Automation | Hotkeys | Macros, looks, MIDI, scheduled actions | |
| Streaming | — (use external software with the browser source) | | Built-in streaming: several destinations, SRT, schedule, viewer chat, slides over camera; backup recording with the stream |
| Cameras | Camera items, phone cameras, green screen | | PTZ camera control. *Planned:* multi-camera switching, NDI |
| Data | Backup, restore, export, automatic updates, help | | |

**Pricing shape**

- **Prices**: Pro **$20** (regular $25), Studio **$25** (regular $30), in US dollars. Orders go to the developer by e-mail from the Licence card; a Support this project dialog takes gifts by GCash QR code or by arrangement. Licences are also sold on cuedeck.badua.uk.
- **Pro** and **Studio** are **one-time purchases per major version**: a licence for CueDeck 1 covers every 1.x update for good. Version 2 is a paid upgrade; 1.x keeps working.
- A licence is for **one computer** (more seats can be issued). It moves to another computer by removing it from the old one (the app gives a release code) and activating on the new one.
- **30-day trial** on first run with every Studio feature, no card and no sign-up. When it ends, CueDeck carries on as Free.
- Optional term licences (`--expires`) exist for rentals or loans; they get 14 days of grace and then return to Free.

---

## 3. The licensing system (as built)

### 3.1 Pieces

| Piece | Where | What it does |
|---|---|---|
| Rules | `src/shared/license.ts` | Plans, the `FEATURES` catalogue, `PLAN_FEATURES`, licence/request/release code formats, `evaluate()` (trial, licensed, grace, expired, invalid), `can()`. Pure and unit-tested. |
| Public key | `src/main/licenseKey.ts` | The Ed25519 public key. Only the issuer's private key can make a licence this accepts. |
| Licence manager | `src/main/license.ts` | Hardware ID, signature check with Node `crypto.verify`, `license.cdlic` and `license-state.json` in the user data folder, trial start, clock guard, `require(feature)`, IPC. |
| Enforcement | main process | Second screen, stock search/save, macros and looks, PTZ (also from macros and the phone), stream start, and remote-user logins are checked in the main process, not just in the UI. |
| Prompts | renderer | MIDI, scheduled actions, the motion loop editor and countdown designs ask first and show a **Pro** mark. Every prompt offers *See licence options*, which opens the Licence card. |
| Licence card | Settings › Licence | Plan and status, Hardware ID, request code, paste or load a licence, remove (release code), and the plan comparison. |
| Issuing tool | `tools/license.mjs` (`npm run license -- …`) | keygen, issue, release, verify, list. Keeps a ledger and enforces seats. Not shipped in the app. |

### 3.2 Hardware ID

`SHA-256("cuedeck-license-v1:" + OS machine id)` shown as `XXXX-XXXX-XXXX-XXXX`. The machine id is Windows `MachineGuid`, macOS `IOPlatformUUID` or Linux `/etc/machine-id`, with a random id saved in the user data folder as a fallback. Nothing personal (name, user, network address) is used or sent.

### 3.3 Licence format

```text
CDLIC1.<base64url JSON payload>.<base64url Ed25519 signature of "CDLIC1.<payload>">
payload: { v:1, lid, plan:"pro"|"studio", name, device, seats, major, issuedAt, expiresAt|null }
```

A licence can be pasted as text (e-mail, chat) or loaded as a `.cdlic` file. Text around it is ignored.

### 3.4 Activating (works without internet)

1. Settings › Licence: type the church name and choose **Copy request code** (`CDREQ1.…`, which holds the Hardware ID, app version and name).
2. Send the code with the order (any phone or computer will do).
3. The issuer makes the licence in the **Licence Maker** app (`npm run license-maker`), or runs:
   ```bash
   npm run license -- issue --request CDREQ1.… --plan pro --name "Grace Church"
   ```
   and sends back the licence text or the `.cdlic` file from `keys/issued/`.
4. Paste it and choose **Activate**, or **Load licence file…**. The app checks the signature, the computer and the version before saving it.

### 3.5 Checks

- Every start and every hour: signature, computer, major version, end date with 14 days of grace.
- **Clock guard**: the newest time seen is remembered; turning the clock back more than 2 days does not restart the trial or extend a term.
- A Pro licence activated during the trial keeps the trial's Studio features until the trial ends.
- Checks happen when an action *starts*. A stream or screen that is already running is never stopped.

### 3.6 Moving to another computer

*Remove from this computer* returns the app to Free there and shows a **release code** (`CDREL1.…`). The issuer runs `npm run license -- release CDREL1.…` to free the seat, then issues for the new computer's request code. The ledger refuses a new computer while all seats are taken.

### 3.7 What never happens

- Content is never locked, hidden or deleted, on any plan or after a trial or licence ends.
- A running service is never interrupted, and nothing is watermarked on the audience screen.
- No account, no phone-home, no usage tracking.

### 3.8 Key IDs

Each signing key has an ID, `K-XXXX-XXXX` (from the SHA-256 of its public key). The Licence card shows the ID this copy of CueDeck accepts, the Licence Maker shows the ID of its key and CueDeck's, and every licence records the key it was made with (`kid`). A licence from another key is refused with both IDs named. CueDeck accepts only the key it was **built** with: after a new key, build and install CueDeck again before sending licences.

### 3.9 Keeping the key safe

The private key (`keys/license-private.pem`, git-ignored) is the only thing that can make licences. Keep two offline backups. If it is lost, no new licences can be issued for versions that carry its public key; `keygen --force` makes a new pair, and only versions built after that accept the new licences.

### 3.10 Future

- An online licence server (shop webhook → automatic issue, self-service transfers) can replace the manual step; the app side stays the same because it only checks signatures.
- Bundled public-domain Bibles, multi-camera switching and NDI output for Studio.
- Code-signed installers: wired up in Round 53 (`docs/CODE-SIGNING.md`); they need a certificate or an Azure Trusted Signing account. Signed builds also make installed copies refuse updates from another publisher. Fuses with ASAR integrity (Round 52, Licence Maker since Round 53) mean a changed app.asar does not start. The aim is to keep honest users honest, not to be uncrackable.
- NDI output needs the proprietary NDI SDK; not built (see `docs/REVIEW-ROUND-52.md`).

### 3.11 Tests

`tests/round47.test.ts`: plan features, invalid/other-computer/old-version licences, grace and clock rollback, Pro during trial, code parsing, genuine/forged/tampered signatures, trial persistence, and the issuing tool end to end (keygen, issue, seat limit). The Licence card and gates are checked in the browser.
