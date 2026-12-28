import { TUTORIALS, tutorialOf } from '../src/shared/tutorials'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { blockTexts, guideLines, guideProblems, keysText, parseBlocks, parseInline, plainText, type Block } from '../src/shared/guide'
import { HELP_FILES, HELP_TOPICS, parseTopics } from '../src/shared/help'
import { HELP_GROUPS, spotOf } from '../src/shared/helpCenter'
import { bookHtml, bookSections, findInBook, parseChapter } from '../src/shared/book'
import { BOOKS } from '../src/shared/manual'
import { resolveBindings } from '../src/shared/shortcuts'

/**
 * Round 211: the words in src/guide against the app as it is. When a button, a key, a page or an article is renamed or removed, this
 * names the file and the text that has to follow. How to write the texts: src/guide/README.md.
 */
const HANDBOOK = BOOKS.handbook.chapters
const keys = resolveBindings({}), en = { lang: 'en', keys }
const TEXTS: { file: string; blocks: Block[] }[] = [
  ...HELP_FILES.flatMap((f) => parseTopics(f.raw).map((t) => ({ file: `${f.file} › ${t.title}`, blocks: t.blocks }))),
  ...Object.values(BOOKS).flatMap((b) => b.chapters).map((c) => ({ file: c.file, blocks: c.blocks })),
  ...TUTORIALS.flatMap((t) => [{ file: t.file, blocks: t.intro }, ...t.steps.map((s) => ({ file: `${t.file} › ${s.title}`, blocks: s.blocks }))])
]
const isTopic = (id: string): boolean => HELP_TOPICS.some((t) => t.id === id)

describe('the guide fits the app', () => {
  it('every filled-in name exists: keys, buttons, pages, articles', () => {
    expect(TEXTS.flatMap((x) => guideProblems(x.blocks.flatMap(blockTexts), isTopic, (id) => !!spotOf(id), (id) => !!tutorialOf(id)).map((p) => `${x.file}: ${p}`))).toEqual([])
  })
  it('every name in ** ** is still a word on the screen', () => {
    const all = (dir: string): string[] => readdirSync(dir).flatMap((f) => { const p = join(dir, f); return p.includes('guide') && statSync(p).isDirectory() ? [] : statSync(p).isDirectory() ? all(p) : /\.tsx?$/.test(f) ? [readFileSync(p, 'utf8')] : [] })
    const source = all(join(__dirname, '../src')).join('\n').replace(/\\u2019|&rsquo;/g, '’').replace(/\\'/g, "'")
    const missing = TEXTS.flatMap((x) => x.blocks.flatMap(blockTexts).flatMap(parseInline).flatMap((s) => (s.t === 'bold' && !s.text.split('…').every((w) => source.includes(w.trim())) ? [`${x.file}: “${s.text}” is not in the app`] : [])))
    expect(missing).toEqual([])
  })
  it('every file of articles is named after its group, and every article has an id and words', () => {
    for (const f of HELP_FILES) {
      const g = HELP_GROUPS.find((x) => f.file.endsWith(`-${x.id}.md`))
      expect(g, f.file).toBeTruthy()
      expect(guideLines(f.raw)[0], f.file).toBe(`# ${g?.title}`)
      for (const t of parseTopics(f.raw)) { expect(t.id, `${f.file} › ${t.title}: id`).toMatch(/^[a-z0-9-]+$/); expect(t.body.length, `${f.file} › ${t.title}: text`).toBeGreaterThan(0); expect(Object.keys(g?.topics ?? {}), f.file).toContain(t.id) }
    }
    expect(HELP_TOPICS.length).toBe(187)
  })
  it('the texts tell how it is now, not what changed', () => {
    expect(TEXTS.filter((x) => /Round \d|Before this update|from this version/.test(x.blocks.flatMap(blockTexts).join('\n'))).map((x) => x.file)).toEqual([])
  })
})

describe('the handbook', () => {
  it('runs from preparing to shutting down, each chapter with a time', () => {
    expect(HANDBOOK.map((c) => c.id)).toEqual(['one-page', 'prepare', 'setup', 'rehearse', 'last-minutes', 'during', 'after', 'trouble', 'team'])
    for (const c of HANDBOOK) { expect(c.title, c.file).toBeTruthy(); expect(c.when, c.file).toBeTruthy(); expect(c.blocks.length, c.file).toBeGreaterThan(5) }
  })
  it('has short steps', () => {
    for (const c of HANDBOOK) for (const b of c.blocks) if ('items' in b) for (const i of b.items) expect(plainText(i, en).split(/\s+/).length, `${c.file}: ${i}`).toBeLessThan(45)
  })
  it('prints everything, escaped, without scripts', () => {
    const p = { ...en, church: 'Grace <b>& Peace', version: '1.0' }, html = bookHtml(BOOKS.handbook, null, p)
    for (const c of HANDBOOK) expect(html).toContain(`</span>${c.title}</h1>`)
    expect(html).toContain('Grace &lt;b&gt;&amp; Peace')
    expect(html).not.toMatch(/<script|\{(key|ui|at|show|read):|\*\*/)
    const one = bookHtml(BOOKS.handbook, 'after', p)
    expect(one).toContain('After the service'); expect(one).not.toContain('class="toc"><li'); expect(one).not.toContain('The three rules')
  })
  it('names the keys this computer uses, and the buttons in its language', () => {
    const mine = resolveBindings({ black: ['F9'], freeze: [] })
    expect(keysText('black', mine)).toBe('F9'); expect(keysText('freeze', mine)).toBe('no key')
    expect(keysText('next', keys)).toBe('Space, Right arrow or Page Down')
    expect(bookHtml(BOOKS.handbook, 'one-page', { lang: 'en', keys: mine, church: '', version: '' })).toContain('<kbd>F9</kbd>')
    expect(plainText('{ui:ctl.goLive}', { lang: 'es', keys })).not.toBe('Go Live')
  })
  it('is found by the Help search', () => {
    const top = (q: string): string[] => findInBook(bookSections(BOOKS.handbook, en), q).topics.slice(0, 3).map((t) => t.id.split('#')[0])
    expect(top('projector unplugged')).toContain('trouble')
    expect(top('shut down')).toContain('after')
  })
})

describe('the text format', () => {
  it('reads the same from a file saved on Windows', () => {
    const raw = '# A\nid: a\nwhen: now\n\n1. one\n   more\n2. two\n\n[ ] tick\n> tip\n___ Name\n'
    const c = parseChapter(raw)
    expect(c.blocks).toEqual([{ t: 'steps', items: ['one more', 'two'] }, { t: 'checks', items: ['tick'] }, { t: 'note', text: 'tip' }, { t: 'write', text: 'Name' }])
    expect(parseChapter(`\uFEFF${raw.replace(/\n/g, '\r\n')}`)).toEqual(c)
    const topic = '# G\n\n## T\nid: t\nfind: x y\n\nHello\n'
    expect(parseTopics(topic.replace(/\n/g, '\r\n'))).toEqual(parseTopics(topic))
  })
  it('leaves other braces and stars alone, and says what is not closed', () => {
    expect(parseInline('Starting in {time}')).toEqual([{ t: 'text', text: 'Starting in {time}' }])
    expect(parseBlocks(['2024 was a year'])).toEqual([{ t: 'p', text: '2024 was a year' }])
    expect(guideProblems(['{key:nope}', '{show:x}', '**open', '{key:next'], () => false, () => false)).toHaveLength(4)
  })
})
