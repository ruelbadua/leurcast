# The words of LeurCast's help

Everything LeurCast explains is in these text files. Change the words here; the program needs no change.

| Folder | What it is |
| --- | --- |
| `help/` | The articles of the Help Center, one file for each group |
| `handbook/` | The Live Event Operator Handbook, one file for each chapter; the numbers set the order |
| `tutorials/` | The guided tutorials, one file for each; the numbers set the order |

After a change, run `npx vitest run tests/guide.test.ts tests/tutorials.test.ts`. It names the file and the words when something does not fit the app any more.

## How to write

| You type | It becomes |
| --- | --- |
| `## Text` | a heading (in `help/`: the title of a new article) |
| `### Text` | a smaller heading |
| `1. Text` | a step |
| `- Text` | a point |
| `[ ] Text` | a line to tick off |
| `> Text` | a tip in a box |
| `\| Text` | words to copy, with a **Copy** button; for several lines, put the sign before each |
| `___ Text` | a line to write on, in the printed handbook |
| `**Text**` | the name of a button or message, exactly as it is on the screen |

An empty line starts a new paragraph.

## Names the app fills in

Use these instead of typing the name. They follow every later change by themselves.

| You type | It becomes |
| --- | --- |
| `{key:next}` | the key of an action, as it is set on that computer (`src/shared/shortcuts.ts`) |
| `{ui:ctl.goLive}` | the name of a button in the language of the app (`src/shared/i18n/en.ts`) |
| `{at:settings:audio}` | where a page is: Settings › Audio (`PLACES` in `src/shared/helpCenter.ts`) |
| `{show:rehearsal}` | a **Show me** button for the subject of that article |
| `{read:lip-sync}` | a link to that article |
| `{try:show-slides}` | a button that starts that tutorial |

## A new article

1. In `help/`, add `## Title`, then `id:` (a short name, small letters and dashes) and `find:` (extra words people may search for, also in Tagalog).
2. Leave an empty line and write the text.
3. Add the id to its group in `HELP_GROUPS` in `src/shared/helpCenter.ts`, with the place it is about. That is what Show me uses.

## A new chapter

Add a file in `handbook/`: `# Title`, then `id:` and `when:`, an empty line and the text.

## A new tutorial

Add a file in `tutorials/`. It starts like this:

```
# Show a Bible verse
id: bible-verse
about: Find a verse while the speaker is talking, and show it
minutes: 3
practice: rehearsal
topics: scripture

A sentence or two before the first step.

## Turn on Rehearsal
point: rehearsal
done: rehearsal-on
hint: What to say when the part does not show.

Press {ui:top.rehearsal}.
```

- `practice: rehearsal` when something goes live. Then one step turns Rehearsal on, and the last one turns it off.
- `topics:` the help articles that get a **Practise this** button.
- `point:` the part that gets the frame. Leave it out for a step that only tells something.
- `done:` how LeurCast sees that the step is done. Leave it out, and the person presses Next.
- `hint:` only where the card itself cannot know what is missing.

`done:` is one of the checks below, or:

| You type | The step is done when |
| --- | --- |
| `at playlists:services` | that page is open (`PLACES` in `src/shared/helpCenter.ts`; `editor:song` for an editor) |
| `see add-song-list` | that part shows |
| `gone add-song-list` | that part does not show any more |
| `typed song-title` | there are words in that field; the person presses Next |

Checks:

| Check | Done when |
| --- | --- |
| `song-added` | a new song is in the library and open |
| `song-open` | a song with two or more slides is open |
| `slide-picked` | another slide is selected |
| `service-added` | a new service is made and open |
| `item-song` | the open service has one more song |
| `item-slide` | the open service has one more text slide |
| `order-changed` | the items of the service are in another order |
| `rehearsal-on` | Rehearsal is on |
| `rehearsal-off` | Rehearsal is off |
| `live-on` | a slide is live |
| `live-moved` | another slide is live |
| `live-off` | nothing is live |
| `words-off` | the words are taken off |
| `words-on` | the words are back |
| `black-on` | Black screen is on |
| `black-off` | Black screen is off |
| `freeze-on` | the picture is held (Freeze) |
| `freeze-off` | the picture follows again |
| `bible-ready` | a Bible is installed |
| `chapter-open` | a chapter of the Bible is open |
| `verse-live` | a Bible verse is live |
| `message-on` | the lower third of Quick show is on |
| `message-off` | the lower third is off |
| `countdown-on` | the countdown shows |
| `countdown-off` | the countdown is hidden |
| `audience-open` | the audience screen is open |
| `stage-open` | the stage screen is open |
| `screens-closed` | both screens are closed |
| `phone-on` | the phone remote is turned on |
| `phone-in` | a phone has signed in |

Parts, for `point:`, `see`, `gone` and `typed`: `page-songs`, `page-playlists`, `page-bible`, `page-timers`, `page-audience`, `rehearsal`, `audience-button`, `stage-button`, `remote-button`, `go-live`, `end-live`, `previous`, `next`, `clear-text`, `words-button`, `freeze`, `black`, `quick-button`, `live-monitor`, `new-song`, `song-title`, `song-words`, `song-create`, `song-list`, `slides`, `edit-song`, `editor-close`, `tab-services`, `new-service`, `service-name`, `service-create`, `add-song`, `add-slide`, `add-song-list`, `add-song-done`, `add-slide-ideas`, `add-slide-add`, `service-order`, `add-bible`, `bible-search`, `verses`, `quick-hide-after`, `quick-words`, `quick-lower`, `quick-show`, `quick-hide`, `quick-close`, `countdown-tab`, `open-countdown`, `countdown-settings`, `countdown-live`, `name-audience`, `phone-switch`, `phone-code`, `phone-pin`.

A new part or check is one line in `src/shared/tutorials.ts`. A check also needs its line in `src/renderer/src/operator/tutorialStore.ts`; the type check asks for it.

## Good text

- Say what to do first, and why after it. One action in each step.
- Use short sentences and everyday words. Many readers have English as a second language.
- Write how it is now. What changed belongs in What's New.
- Try each step in the app before you write it down.
