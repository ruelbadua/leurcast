# The words of LeurCast's help

Everything LeurCast explains is in these text files. Change the words here; the program needs no change.

| Folder | What it is |
| --- | --- |
| `help/` | The articles of the Help Center, one file for each group |
| `handbook/` | The Live Event Operator Handbook, one file for each chapter; the numbers set the order |

After a change, run `npx vitest run tests/guide.test.ts`. It names the file and the words when something does not fit the app any more.

## How to write

| You type | It becomes |
| --- | --- |
| `## Text` | a heading (in `help/`: the title of a new article) |
| `### Text` | a smaller heading |
| `1. Text` | a step |
| `- Text` | a point |
| `[ ] Text` | a line to tick off |
| `> Text` | a tip in a box |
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

## A new article

1. In `help/`, add `## Title`, then `id:` (a short name, small letters and dashes) and `find:` (extra words people may search for, also in Tagalog).
2. Leave an empty line and write the text.
3. Add the id to its group in `HELP_GROUPS` in `src/shared/helpCenter.ts`, with the place it is about. That is what Show me uses.

## A new chapter

Add a file in `handbook/`: `# Title`, then `id:` and `when:`, an empty line and the text.

## Good text

- Say what to do first, and why after it. One action in each step.
- Use short sentences and everyday words. Many readers have English as a second language.
- Write how it is now. What changed belongs in What's New.
- Try each step in the app before you write it down.
