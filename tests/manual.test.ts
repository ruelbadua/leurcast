import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { bookHtml, bookIndex, bookParts, bookSections, findInBook } from '../src/shared/book'
import { blockTexts, parseBlocks, parseInline, plainText, rowNames, type Block } from '../src/shared/guide'
import { BOOKS, MANUAL } from '../src/shared/manual'
import { resolveBindings } from '../src/shared/shortcuts'
import { pdfPages } from '../src/main/bookPdf'
import { controlsOf } from './controls'

/**
 * Round 213: the User Manual against the app as it is. A new or renamed button on a screen that a chapter "covers:" is named here,
 * until the manual explains it. How to write a chapter: src/guide/README.md.
 */
const en = { lang: 'en', keys: resolveBindings({}) }
const PICTURES = join(__dirname, '../src/guide/manual/pictures')
const plain = (s: string): string => s.toLowerCase().replace(/’/g, "'").replace(/…|\.\.\./g, '').replace(/ — .*$/, '').replace(/ ?\([^)]*\)?$/, '').replace(/[:.]$/, '').replace(/\s+/g, ' ').trim()
/** Names that say what they do, in any program. */
const EVERYDAY = new Set(['cancel', 'close', 'done', 'save', 'back', 'ok'])
/** Words on a button that say what is going on now, not what the button is for. */
const STATES = new Set(['LIVE NEXT', 'Empty note', 'No author · slide s', 'Picked', 'All', 'of to look at', 'Making the PDF…', 'Looking for the words…', 'Checking…', 'Importing…', 'Press a key…', 'Ag', 'min', ': own', ': none', ': song’s', '(empty) · ✦', 'Page (empty)', 'No text', 'No group slide s', 'template', 'Slide', 'This slide', 'New tag',
  'Zoom into the live slide, and how the next slide arrives', 'Chords ♪ …', 'Find lyrics', 'Planned minutes', 'Use the ’s color', 'Send to playlist to playlist', 'A countdown is added to a service',
  'Notes Only the stage display shows them, never the audience.', 'Second language The same words in another language, shown smaller under the lyrics.', 'Slide text in a second language',
  'Copyright, license and language', 'Key and chords', 'Background image or video, and theme', 'Apply a theme to this song', 'Text format for every slide in this song', // headings that fold
  'Add slide',
  'Go to the next slide by itself after (seconds) Leave empty to move on only when you press Next. Black screen or Freeze holds the timer.', 'PowerPoint or PDF file… A PDF becomes one picture per page. For a PowerPoint, choose below.', // a name with its explanation
  'Photos as a slideshow… Choose many photos at once; each gets its own slide, in file-name order.', 'Put picked verses together on one slide Ctrl+Click or Shift+Click several verses, then Send: they show as one passage and the text shrinks to fit.',
  'I have the right to use this translation (it is in the public domain, or I have a license or permission). The text stays on this computer and is never uploaded.', 'Hide: it stays in the slide but no screen shows it', 'Picture frame: drop a picture into it',
  'Text format for this slide', 'Files from this computer', 'Aa', 'Go to Enter', '— verses', 'Adding…', 'Making it smooth…', 'No preview', 'In use', 'Controlling the audience screen', 'Slide LIVE', 'seconds',
  'Switch the layout by itself The stage follows what is live. Pressing a layout under Live holds it until you press Auto.', 'built in', 'Which timer Set the planned time of an item in its details on the Playlists page. More timers: Timers & messages.', 'High contrast White text on black, with yellow for what is next.', 'Auto-fit text Lyrics grow or shrink to fill their box, so a long slide stays readable and a short one stays big.', 'Open when LeurCast starts Only when more than one display is connected.',
  'File removed', 'Type, then choose where it shows…', 'Ready-made messages, one on each line (up to )', '— hide', 'Phone chat', 'Go live with “ ” at 10:00', 'Continue past 0:00 (overtime) When the timer reaches zero, keep counting below zero so the speaker can see how far they have gone over.', 'Hurry in the last 10 seconds The time turns red and beats faster for the final ten seconds.', 'Plain countdown, no template', 'Edit “ ” in the designer', 'Stopping…'])
/** Parts of these files that are on another page, with the chapter they wait for. */
const LATER: Record<string, string[]> = {
  settings: ['Settings → Song credits & CCLI', 'Period', 'From', 'To', 'Save as spreadsheet (CSV)…', 'Remove this use (shown by mistake)', 'Open log folder', 'Copy', 'Save with the log…', 'Show it again', 'Dismiss', 'Customize shortcuts…']
}
const skipped = new Set([...STATES, ...Object.values(LATER).flat()])
const names = (b: Block): string[] => [
  ...(b.t === 'table' ? b.rows.flatMap((r) => rowNames(r[0])).map((n) => plainText(n, en)) : []),
  ...blockTexts(b).flatMap(parseInline).flatMap((s) => (s.t === 'bold' ? [s.text] : s.t === 'ui' ? [plainText(`{ui:${s.key}}`, en)] : []))
]
/** The buttons of the screens the chapters cover; the test's file names are shown as they are written in the chapter. */
const controls = MANUAL.chapters.flatMap((c) => c.covers.flatMap((f) => controlsOf(`src/renderer/src/operator/${f}.tsx`).map((x) => ({ ...x, file: c.file, screen: f }))))
const explained = new Set(MANUAL.chapters.flatMap((c) => c.blocks.flatMap(names)).map(plain))

describe('the user manual', () => {
  it('explains every button and setting of the screens its chapters cover', () => {
    const missing = controls.filter((x) => { const n = plain(x.name); return n.length > 1 && !skipped.has(x.name) && !EVERYDAY.has(n) && !explained.has(n) }).map((x) => `${x.file}: “${x.name}” (${x.screen}.tsx:${x.line})`)
    expect([...new Set(missing)]).toEqual([])
  })
  it('names only buttons and settings that are in the app', () => {
    const all = (dir: string): string[] => readdirSync(dir).flatMap((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? (f === 'guide' ? [] : all(p)) : /\.tsx?$/.test(f) ? [readFileSync(p, 'utf8')] : [] })
    const source = all(join(__dirname, '../src')).join('\n').replace(/\\u2019|&rsquo;/g, '’').replace(/\\'/g, "'")
    const shown = new Set(controls.map((x) => x.name)) // also names put together of pieces
    const gone = MANUAL.chapters.flatMap((c) => c.blocks.flatMap((b) => (b.t === 'table' ? b.rows.flatMap((r) => rowNames(r[0])).filter((n) => !n.includes('{') && !shown.has(n) && !n.split('…').every((w) => source.includes(w.trim()))).map((n) => `${c.file}: “${n}”`) : [])))
    expect(gone).toEqual([])
  })
  it('has whole tables: a name, what it does, and at most how it starts', () => {
    for (const c of MANUAL.chapters) for (const b of c.blocks) if (b.t === 'table') for (const r of b.rows) { expect(r.length, `${c.file}: ${r[0]}`).toBeGreaterThanOrEqual(2); expect(r.length, `${c.file}: ${r[0]}`).toBeLessThanOrEqual(3); expect(r[0] && r[1], `${c.file}: ${r[0]}`).toBeTruthy() }
  })
  it('has short steps, and an id that no other chapter of any book has', () => {
    const ids = Object.values(BOOKS).flatMap((b) => b.chapters.map((c) => c.id))
    expect(new Set(ids).size).toBe(ids.length)
    for (const c of MANUAL.chapters) {
      expect(c.id, c.file).toMatch(/^[a-z][a-z-]*$/); expect(c.when, c.file).toBeTruthy(); expect(c.covers.length, c.file).toBeGreaterThan(0)
      for (const b of c.blocks) if ('items' in b) for (const i of b.items) expect(plainText(i, en).split(/\s+/).length, `${c.file}: ${i}`).toBeLessThan(45)
    }
  })
  it('has every picture it shows, uses every picture it has, and they are small', () => {
    const used = MANUAL.chapters.flatMap((c) => c.blocks.flatMap((b) => (b.t === 'picture' ? [b.file] : []))).sort(), there = readdirSync(PICTURES).sort()
    expect(used).toEqual(there)
    for (const f of there) expect(statSync(join(PICTURES, f)).size, f).toBeLessThan(160_000)
  })
  it('answers in the Help search', () => {
    const top = (q: string): string[] => findInBook(bookSections(MANUAL, en), q).topics.slice(0, 3).map((t) => t.id.split('#')[0])
    expect(top('sticky note')).toContain('window'); expect(top('capo')).toContain('songs'); expect(top('letter spacing')).toContain('song-editor'); expect(top('planned time')).toContain('services')
    // the exact name of a button or setting: its own part comes first
    for (const [q, id] of [['Photos as a slideshow…', 'presentations'], ['snap to guides', 'design-slides'], ['reference style', 'scripture'], ['Send to Output', 'scripture'], ['keep the proportions', 'design-slides'], ['capo', 'songs'], ['Remove unused files…', 'media-library'], ['colour shift', 'media-library'], ['scroll across', 'live-control'], ['record timing', 'live-control'], ['Test pattern', 'screens'], ['auto-fit text', 'screens'], ['Blend gamma', 'screens'], ['Scrolling text', 'timers-and-messages'], ['Seconds per slide', 'timers-and-messages'], ['Try now', 'timers-and-messages'],
      ['time format', 'countdowns'], ['Target time', 'countdowns'], ['Its licence allows sharing', 'countdowns']]) expect(top(q)[0], q).toBe(id)
  })
  it('prints with numbered parts, an index and links that all go somewhere', () => {
    const p = { ...en, church: 'Grace <b>& Peace', version: '1.0' }, html = bookHtml(MANUAL, null, p)
    expect(html).toContain('Grace &lt;b&gt;&amp; Peace')
    expect(html).not.toMatch(/<script|\{(key|ui|at|show|read|try):|\*\*/)
    const ids = new Set([...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]))
    for (const m of html.matchAll(/href="#([^"]+)"/g)) expect(ids, m[1]).toContain(m[1])
    expect(ids.size).toBe(bookParts(MANUAL, en).length)
    expect(bookIndex(MANUAL, en).length).toBeGreaterThan(500)
    const paged = bookHtml(MANUAL, null, { ...p, pages: new Map([...ids].map((id) => [id, 77])) })
    expect(paged).toContain('<span class="g">77</span>')
    expect(bookHtml(MANUAL, 'songs', p)).not.toContain('class="index"')
  })
})

describe('the parts the manual is made of', () => {
  it('reads tables and pictures', () => {
    expect(parseBlocks(['= Undo / Redo | Takes back', '  the last change | Off', '= (A sign) | Says it', '', '![The bar](top-bar.webp)', '![Not a picture](../x.png)'])).toEqual([
      { t: 'table', rows: [['Undo / Redo', 'Takes back the last change', 'Off'], ['(A sign)', 'Says it']] }, { t: 'picture', text: 'The bar', file: 'top-bar.webp' }, { t: 'p', text: '![Not a picture](../x.png)' }
    ])
    expect(rowNames('Undo / Redo')).toEqual(['Undo', 'Redo']); expect(rowNames('(A sign)')).toEqual([])
  })
  it('finds the page of each part in a PDF, and nothing in another file', () => {
    const pdf = ['%PDF-1.4', '1 0 obj', '<</Type /Catalog /Pages 2 0 R /Dests 9 0 R>>', 'endobj', '2 0 obj', '<</Type /Pages /Count 3 /Kids [3 0 R 4 0 R]>>', 'endobj', '3 0 obj', '<</Type /Page /Parent 2 0 R>>', 'endobj',
      '4 0 obj', '<</Type /Pages /Kids [5 0 R 6 0 R]>>', 'endobj', '5 0 obj', '<</Type /Page>>', 'endobj', '6 0 obj', '<</Type /Page>>', 'endobj', '9 0 obj', '<</songs [5 0 R /XYZ 0 1 0] /songs-4 [6 0 R /XYZ 0 1 0]>>', 'endobj'].join('\n')
    expect([...pdfPages(Buffer.from(pdf))]).toEqual([['songs', 2], ['songs-4', 3]])
    expect(pdfPages(Buffer.from('hello')).size).toBe(0)
    // Ten million bytes of picture in between take no time: the main process must not stand still.
    const big = Buffer.from(pdf.replace('endobj\n2 0 obj', `endobj\n8 0 obj\n<</Length 9>>\nstream\n${'\n \r'.repeat(3_500_000)}\nendstream\nendobj\n2 0 obj`)), t = performance.now()
    expect(pdfPages(big).get('songs')).toBe(2)
    expect(performance.now() - t).toBeLessThan(1500)
  })
})
