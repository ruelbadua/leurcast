# CueDeck review: redundancy and how to improve it (round 37)

> Applied in round 38: points 1–9 below (see the README, "Round 38").

Inspected in the code and the running screens. Each point names where the duplicate lives, so it can be checked.

## 1. The same action in several places

| What | Where it appears now | Suggestion |
|---|---|---|
| **Clear the audience screen** | Bottom bar **Clear all**, bottom bar red **End Live**, right column **End Live** (all three call `clearAllLive`) | Keep the red **End Live** in the bottom bar only. Keep Clear all as a keyboard shortcut. |
| **Previous / Next slide** | Bottom bar Previous/Next, the big pager arrows under the slides, the chevrons under the Live monitor (`Monitors.tsx` 145/149 and 240/247) | Keep the pager and the bottom bar; drop the monitor chevrons. |
| **"Go Live" / "End Live" mean two things** | Top bar = start/stop the **stream**; bottom bar = put a slide on / clear the **screen** | Rename the top bar button **Start stream / Stop stream** (with the LIVE timer). During a service, one word must mean one thing. |
| **Help, tour, checklist, shortcuts** | Help panel, Settings › General › Tools, the More menu, the pager's keyboard button, opening by itself (`setDialog('help'/'tour'/'checklist'/'shortcuts')` from 7 files) | One **?** menu in the top bar: Help, Shortcuts, Tour, Setup checklist, What's new. |
| **Backup and import** | Top bar Import/Export, Settings › General "Backup & import…", Settings › Backup & import (two buttons opening the same dialog), Application page | One **Backup & import** page; the top bar button opens that page. |
| **Logs and diagnostics** | Settings › General › Troubleshooting and Settings › Application › Diagnostics (log, log folder, system report); data folder opened from two pages | Keep them on **Application** only. |
| **Phone remote design** | More menu and Phone and OBS | Keep it in Phone and OBS. |
| **Timers** | Nav **Countdown**, nav **Timers & messages**, the floating **Timers** panel, the Countdown service item | Fold **Countdown** into **Timers & messages** (the countdown is a timer with a look). |
| **Chat** | Floating **Chat** (phones) and **Viewers** (YouTube/Twitch) | One **Chat** panel with two tabs. |
| **Editing a song** | Song Studio dialog, the song page (Slides tab with pencils, Lyrics text tab, three collapsible sections for theme, background and format), "Edit content" from a service | **Song Studio** as the one editor; the song page shows the slides with one **Edit song** button. |

## 2. Names that collide

- **Audience display / Stage display** name both the screen buttons in the top bar (open the window) and the editors in the navigation (change the layout). Rename the editors **Audience layout** and **Stage layout**.
- **Service / playlist / service order**, **Bible / Scripture**, **presentation / slides**: pick one word for each and use it everywhere (labels, help, toasts).
- **Background** has six sources (song, slide, service item, presentation, theme, Generate). A small "where does this background come from?" line on the slide card would end most confusion.

## 3. Arrangement

- **Top bar** holds 14 controls (logo, version, update, save, search, playlist picker, Audience, Screen 2, Stage, stream, import, undo, redo, help, settings). Group them: *left* identity and search; *middle* the open service; *right* screens and stream together, then a single menu for help and settings.
- **Bottom bar** holds up to 18 controls. Suggested groups: *Navigation* (Previous, Next, item −/+) · *Show / End Live* · *Screen* (Black, Clear text, Freeze) · *Look* (zoom, transition, in a small menu) · *Floating tools* (Timers, Chat, Camera).
- **Right column** stacks Live, End Live, stage quick buttons, web controls, Up next and properties. During a service only Live, Up next and the stage buttons matter.
- **Settings** has 12 pages; *Screen layout*, *Appearance* and *Displays & Output* overlap. Suggested: *General*, *Screens* (displays, layout, appearance), *Live* (playback, transitions, themes), *Streaming*, *Phone and remote*, *Backup & import*, *Application*.
- **Streaming** lives under More › Macros, audio, streaming. It deserves its own place: the top bar stream button could open a Streaming panel (status, health graph, settings, test connection).

## 4. Suggested improvements, in order

1. **Quick (an afternoon each):** remove the duplicates in section 1 (Clear all, the monitor's End Live and chevrons, the extra help, backup and diagnostics entries); rename the top bar stream button.
2. **Medium:** one **?** menu; Countdown inside Timers & messages; one Chat panel; Song Studio as the single song editor; settings regrouped into 7 pages.
3. **Larger:**
   - **Prepare / Service modes**, as in other presentation and broadcast tools: *Prepare* shows every editing tool; *Service* shows only the slides, Live, Up next, the bottom bar and stream health, so nothing can be changed by accident during worship.
   - **A Streaming panel** with a health graph (sent kbps, frames skipped, delay), the connection test run by itself before going live, and background music mixed into the stream.
   - **Consistent icons and colours**: one colour for "on the audience screen" (red), one for "preview" (blue), one for "on the stream" (another colour), used everywhere.
