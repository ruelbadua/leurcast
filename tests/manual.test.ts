import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { bookHtml, bookIndex, bookParts, bookSections, findInBook } from '../src/shared/book'
import { blockTexts, parseBlocks, parseInline, plainText, rowNames, type Block } from '../src/shared/guide'
import { BOOKS, MANUAL } from '../src/shared/manual'
import { resolveBindings } from '../src/shared/shortcuts'
import { asJpeg, pdfPages } from '../src/main/bookPdf'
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
  'File removed', 'Type, then choose where it shows…', 'Ready-made messages, one on each line (up to )', '— hide', 'Phone chat', 'Go live with “ ” at 10:00', 'Continue past 0:00 (overtime) When the timer reaches zero, keep counting below zero so the speaker can see how far they have gone over.', 'Hurry in the last 10 seconds The time turns red and beats faster for the final ten seconds.', 'Plain countdown, no template', 'Edit “ ” in the designer', 'Stopping…',
  'Slides in the', 'STREAM PROJECTOR CHOSEN', 'Measuring one camera…', 'Measuring both cameras…', 'Copied', 'Testing…', '•••••••• (a key is saved)', 'Paste your stream key', 'Untitled', 'Use this transition', 'The camera chosen in the Camera tab (give it a name there to switch between cameras)',
  'The other picture Name two cameras above to show two cameras. Run “Two cameras at once” in the Camera tab first. The two-camera check says this computer cannot keep two cameras smooth. Usable with care on this computer (see the two-camera check).', 'The program (recommended) Exactly what the stream and the feed for OBS and vMix carry: the same picture, sound and lip sync, at the streaming settings\' size and quality ( p, fps). Works with no stream and while OBS or vMix reads the feed, and adds almost no work for the computer.', 'Its own size and quality Drawn and encoded a second time, so it can be sharper than the stream. This doubles the work for the computer while the stream or the feed runs. When the stream or the feed is on and shows the camera, or the computer cannot keep up, LeurCast records the program instead, because only one of them can use the camera.', 'Record a backup whenever the stream is on If the stream service loses part of the service, you still have the whole thing on this computer. It starts with the stream and stops when the stream ends; a recording you started yourself is left alone. It saves exactly what the stream sends (the stream\'s picture size and quality), so it adds almost no work for the computer. Your plan does not include this, so it will not start.'])
/** More of the same, for sound, phones, other programs and the settings: states, and names with their explanation in one text. */
const MORE = [
  'Settings → Song credits & CCLI', 'Waiting for Windows…', 'Phone and tablet remote Next, back, black, macros, timers, messages and audio from any device on this network. It asks for the PIN.',
  'Web pages for OBS, vMix and stage tablets The live output, or just the words, as a web page for an OBS or vMix Browser Source, and the stage display for a tablet.',
  'Let the phone remote (and the Control API) start and stop the live stream and recordings Off by default, so a stray tap cannot put the service online.',
  'Let the phone remote show announcements on the screens Off by default. Chat to the operator is always on; this lets a phone also put a short message over the audience or stage screen.',
  'Also send it over SRT SRT resends what the network loses and never falls behind, so it is the better choice over Wi-Fi or from another computer. While it is on, LeurCast keeps the program running, ready for OBS or vMix to connect.',
  'Control API for Stream Deck and Companion Buttons on a Stream Deck (with Bitfocus Companion or a web-request button), a hardware panel or a script can run the show over this network with a secret key: next, back, black, macros, timers, props, stage layouts and more. They cannot change or delete anything.',
  'one', 'Pause the music', 'Play the music', 'Save the name', 'Click to play · Ctrl+Click to pick several · Shift+Click to pick a run · double-click to rename', 'track s', 'Listening…', 'Use “ ”',
  'Off signs every desk out at once. The phone remote is not affected.', 'Turn on the phone remote first: the desk uses its sign-in (the PIN or a person’s access code).',
  'Ask me before a new computer connects (recommended) The first time a computer signs in, you allow it here. After that it connects by itself until you remove it.',
  'Show the cameras’ live pictures on the desk and the phone remote Small pictures, about five a second, to pick a camera by what it sees. The cameras are opened only while someone looks at them, and the stream comes first. Turn this off if this computer is busy.',
  'OBS control Links LeurCast to OBS over OBS’s WebSocket server (OBS 28 or later): switch scenes, show or hide LeurCast’s source over the camera, transition in Studio Mode and start OBS’s stream and recording, from here, the phone remote, macros and the Control API.',
  'OBS computer 127.0.0.1 when OBS runs on this computer, else its IP address.', 'WebSocket port OBS › Tools › WebSocket Server Settings (4455 unless changed).', 'sourceToggle', '· on air', '· preview',
  'vMix control Links LeurCast to vMix over vMix’s Web API: add LeurCast as an input in one click, put the words over the camera, cut, fade and start vMix’s stream, from here, the phone remote, macros and the Control API.',
  'vMix computer 127.0.0.1 when vMix runs on this computer, else its IP address.', 'Web Controller port vMix › Settings › Web Controller (8088 unless changed).', 'Add LeurCast to vMix first', '· theme', 'Press a key, pad or button…',
  'Church name Shown in the top bar.', 'Stage display For the worship leader and musicians. Choose what appears on it in Stage Display.',
  'Second Screen display Another projector or TV: the lobby, an overflow room or the back wall. Open it with Screen 2 in the top bar; choose what it shows under Second screen.',
  'How hard the premium live countdowns work For Aurora Ribbons, Golden Bokeh, Nebula Swirl, Stage Beams and Deep Ocean. Lighter suits a modest projector computer that runs a countdown through a long pre-service. The digits stay exact either way.',
  'output2look', 'ms', '· suits this computer', 'Aa Default for new songs', 'Default for new songs ✓', 'CPU % RAM %', 'fps ·', 'Mbps ·', 'processor', 'graphics card', 'In use now', 'Making…', 'Add arrangement s to a song already in your library',
  'Activating…', 'one-time', 'Second screen, LED side walls and extra outputs, websites and YouTube, stock media, built-in motion loops, background music, more countdowns and Bibles, Planning Center',
  'Everything in Pro, plus automation, premium designs, built-in streaming, PTZ cameras and Stream Deck', 'leurcast.badua.uk', 'Updating… %', 'ruel.badua.uk', 'Backing up…', 'Cleaning up…', 'E-mail', 'Gmail',
  'Guided tutorials Learn by doing, a few minutes each: a card points at what to press and waits for you. tutorials.',
  'Live Event Operator Handbook A whole service, step by step: prepare, set up, run it, shut down, and what to do when something goes wrong. chapters with checklists.',
  'User Manual Every button and setting in a table, with pictures. chapters, from the first song to backup and troubleshooting.', 'topics',
]
/** Names that only a screen reader says. The chapters use the words that show beside the field. */
const HIDDEN = [
  'How long a phone announcement stays', 'Playlist name', 'Find a song', 'Find a song or playlist', 'Music volume while lowered', 'Sound input name', 'Input to listen to', 'New person\'s name', 'New person\'s role', 'OBS password', 'vMix password',
  'DMX protocol', 'DMX universe', 'Custom accent colour', 'Custom accent colour as hex', 'Where the monitors go', 'Count songs', 'Show the splash screen', 'Show the logo', 'Autoplay media', 'Advance after media', 'Show second language',
  'Second language colour', 'Italic second language', 'Presentation to save as PDF', 'Motion design to export', 'Licensed to', 'Take test versions', 'Update repository', 'Automatic backups', 'How many to keep',
]
const skipped = new Set([...STATES, ...MORE, ...HIDDEN])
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
      ['time format', 'countdowns'], ['Target time', 'countdowns'], ['Its licence allows sharing', 'countdowns'],
      ['Quieter under videos', 'sound-and-music'], ['Backup microphone', 'sound-and-music'], ['Presenter QR', 'phones-and-tablets'], ['Technician desk', 'technician-desk'], ['Stream Deck', 'other-programs'], ['MIDI', 'other-programs'], ['Fade to black', 'other-programs'], ['Interface scale', 'settings'], ['CCLI License number', 'settings'], ['Reduce window animations', 'performance-and-speed'], ['Automatic backups', 'backup-and-import'], ['Copy request code', 'licence-and-updates'], ['Test versions', 'licence-and-updates'], ['Save with the log', 'help-and-troubleshooting'],
      ['Screen colour', 'using-cameras'], ['Save the chosen camera', 'using-cameras'], ['PTZ', 'using-cameras'], ['Test connection', 'streaming-and-recording'], ['Add a scheduled stream', 'streaming-and-recording'], ['lip sync', 'streaming-and-recording'], ['Record a backup', 'streaming-and-recording'], ['Follow audience', 'stream-picture'], ['Stream transition length', 'stream-picture'], ['Pre-service scenes', 'stream-picture']]) expect(top(q)[0], q).toBe(id)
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
  it('puts JPEG pictures into the PDF, and keeps the old ones when that fails', async () => {
    const was = { 'a.webp': 'data:image/webp;base64,AA', 'b.webp': 'data:image/webp;base64,BB' }
    expect(await asJpeg(was, async () => ({ 'a.webp': 'data:image/jpeg;base64,CC', 'b.webp': 'data:image/jpeg;base64,x" onerror="' }))).toEqual({ ...was, 'a.webp': 'data:image/jpeg;base64,CC' })
    expect(await asJpeg(was, async () => { throw new Error('closed') })).toEqual(was)
    expect(await asJpeg(was, async () => null)).toEqual(was)
  })
  it('finds the pages also when a part is called streaming', () => {
    const pdf = '1 0 obj\n<</Type /Catalog\n/Pages 2 0 R\n/Dests 3 0 R>>\nendobj\n2 0 obj\n<</Type /Pages\n/Kids [4 0 R 5 0 R]>>\nendobj\n3 0 obj\n<</window [4 0 R /XYZ 0 8 0]\n/streaming-and-recording [5 0 R /XYZ 0 8 0]>>\nendobj\n6 0 obj\n<</Length 9>>\nstream\nendobj ..\nendstream\nendobj\n4 0 obj\n<</Type /Page>>\nendobj\n5 0 obj\n<</Type /Page>>\nendobj\n'
    expect([...pdfPages(Buffer.from(pdf))]).toEqual([['window', 1], ['streaming-and-recording', 2]])
  })
})
