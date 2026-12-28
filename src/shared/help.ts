import { blockTexts, guideLines, parseBlocks, plainText, type Block, type GuideNames } from './guide'
import { resolveBindings } from './shortcuts'

/** The help topics and the Getting Started tour. The topics' words are in src/guide/help/*.md; groups, places and the search in helpCenter.ts. */

/** `blocks` is what is shown; `body` the same as plain words, for the search. */
export interface HelpTopic { id: string; title: string; keywords: string; body: string[]; blocks: Block[] }

const PLAIN: GuideNames = { lang: 'en', keys: resolveBindings({}) }

/** One file of topics: "## Title", then "id:" and "find:" (extra words the search should know), then the text. */
export function parseTopics(raw: string): HelpTopic[] {
  const out: HelpTopic[] = []
  for (const part of guideLines(raw).join('\n').split(/^## +/m).slice(1)) {
    const lines = part.split('\n'), title = lines.shift() ?? ''
    let id = '', keywords = ''
    for (let m; (m = /^(id|find): *(.*)$/.exec(lines[0] ?? '')); lines.shift()) { if (m[1] === 'id') id = m[2]; else keywords = m[2] }
    const blocks = parseBlocks(lines)
    out.push({ id, title, keywords, blocks, body: blocks.flatMap(blockTexts).map((t) => plainText(t, PLAIN)) })
  }
  return out
}

const files = import.meta.glob<string>('../guide/help/*.md', { query: '?raw', import: 'default', eager: true })
export const HELP_FILES: { file: string; raw: string }[] = Object.keys(files).sort().map((f) => ({ file: f.replace('../', 'src/'), raw: files[f] }))
export const HELP_TOPICS: HelpTopic[] = HELP_FILES.flatMap((f) => parseTopics(f.raw))

export interface TourStep { id: string; title: string; text: string; target?: string } // target: a CSS selector to point at
export const TOUR_STEPS: TourStep[] = [
  { id: 'welcome', title: 'Welcome to LeurCast', text: 'This short tour shows the main steps of a service: find a song, build the order, preview it, and put it live. It takes a minute, and you can open it again any time from Help.' },
  { id: 'library', title: '1. Find what you need', text: 'These tabs open your playlists, presentations, songs, Bible, media and screens; More holds the rest. Pick one, then click an item to open it. The ? at the end explains the screen you are on.', target: '[data-tour="library"]' },
  { id: 'preview', title: '2. Preview before anyone sees it', text: 'Clicking a song or slide only shows it here. Nothing reaches the audience screen yet, so you can check it first.', target: '[data-tour="preview"]' },
  { id: 'audience', title: '3. Open the audience screen', text: 'This opens the output on your projector or TV and puts it full screen. Get everything ready in the preview, then go live.', target: '[data-tour="audience"]' },
  { id: 'golive', title: '4. Go live', text: 'Go Live (Enter) sends the previewed slide to the audience. Next and Previous move through the slides. Black (B), Clear text (C) and Freeze (F) are always here.', target: '[data-tour="controls"]' },
  { id: 'rehearsal', title: '5. Practice safely', text: 'Rehearsal mode lets you run through the service while the audience screen, the stage display and every other screen stay exactly as they were.', target: '[data-tour="rehearsal"]' },
  { id: 'help', title: 'You are ready', text: 'Press ? at any time: Help opens at the screen you are on, finds anything you type, and Show me points at it. Back up your songs, slides and media from the gear menu (Backup & import).', target: '[data-tour="help"]' }
]
