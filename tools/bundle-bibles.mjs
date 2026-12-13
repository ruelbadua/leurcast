#!/usr/bin/env node
/**
 * Round 56: makes the Bibles that come with LeurCast (resources/bibles), so a church has full public-domain translations without
 * an internet connection. Run it only to change the list; its output is committed.
 *
 *   node tools/bundle-bibles.mjs
 *
 * Every source is pinned to one commit, so running it again gives the same files (the manifest records each file's SHA-256, and
 * the app refuses a file that does not match). The Beblia files are kept as they are (LeurCast's own importer reads them, as for a
 * download); the World English Bible comes as one JSON file per book and is turned into LeurCast's own Bible format here.
 */
import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'resources', 'bibles')
const BEBLIA = 'https://raw.githubusercontent.com/Beblia/Holy-Bible-XML-Format/61622da8959f66266a977e50effd9534e9093384/'
const WEB = 'https://raw.githubusercontent.com/TehShrike/world-english-bible/68669ba3be9719ae4d1135b19d9e0b6587b7c356/json/'

// Must match BUNDLED_BIBLES in src/shared/bundledBibles.ts (the test checks).
const BEBLIA_FILES = [
  { id: 'kjv', file: 'EnglishKJBible.xml' },
  { id: 'asv', file: 'EnglishASVBible.xml' },
  { id: 'rvr1909', file: 'SpanishBible.xml' },
  { id: 'lsg', file: 'FrenchBible.xml' }
]
const WEB_BOOKS = ['genesis', 'exodus', 'leviticus', 'numbers', 'deuteronomy', 'joshua', 'judges', 'ruth', '1samuel', '2samuel', '1kings', '2kings',
  '1chronicles', '2chronicles', 'ezra', 'nehemiah', 'esther', 'job', 'psalms', 'proverbs', 'ecclesiastes', 'songofsolomon', 'isaiah', 'jeremiah',
  'lamentations', 'ezekiel', 'daniel', 'hosea', 'joel', 'amos', 'obadiah', 'jonah', 'micah', 'nahum', 'habakkuk', 'zephaniah', 'haggai', 'zechariah',
  'malachi', 'matthew', 'mark', 'luke', 'john', 'acts', 'romans', '1corinthians', '2corinthians', 'galatians', 'ephesians', 'philippians',
  'colossians', '1thessalonians', '2thessalonians', '1timothy', '2timothy', 'titus', 'philemon', 'hebrews', 'james', '1peter', '2peter', '1john',
  '2john', '3john', 'jude', 'revelation']

async function get(url) {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${url}: ${res.status}`)
  return res.text()
}

async function worldEnglish() {
  const books = []
  let verses = 0
  for (const [i, name] of WEB_BOOKS.entries()) {
    const entries = JSON.parse(await get(`${WEB}${name}.json`))
    const chapters = {}
    for (const e of entries) {
      if ((e.type !== 'paragraph text' && e.type !== 'line text') || typeof e.value !== 'string') continue
      const ch = (chapters[e.chapterNumber] ??= {})
      ch[e.verseNumber] = ch[e.verseNumber] ? `${ch[e.verseNumber]} ${e.value}` : e.value
    }
    for (const ch of Object.values(chapters)) for (const v of Object.keys(ch)) { ch[v] = ch[v].replace(/\s+/g, ' ').trim(); verses++ }
    books.push({ book: i + 1, chapters })
  }
  return {
    text: JSON.stringify({
      format: 'worship-presenter/bible', version: 1,
      translation: { abbreviation: 'WEB', name: 'World English Bible', language: 'en', copyright: 'Public domain', license: 'Public domain. “World English Bible” is a trademark of eBible.org.' },
      books
    }),
    verses
  }
}

mkdirSync(OUT, { recursive: true })
const manifest = []
const put = (id, name, text) => {
  const gz = gzipSync(Buffer.from(text, 'utf8'), { level: 9 })
  writeFileSync(join(OUT, `${id}.gz`), gz)
  manifest.push({ id, source: name, sha256: createHash('sha256').update(gz).digest('hex'), bytes: gz.length })
  console.log(`${id}: ${(gz.length / 1048576).toFixed(2)} MB`)
}
for (const b of BEBLIA_FILES) put(b.id, b.file, await get(BEBLIA + b.file))
const web = await worldEnglish()
console.log(`web: ${web.verses} verses`)
put('web', 'web.json', web.text)
writeFileSync(join(OUT, 'manifest.json'), JSON.stringify({ format: 'cuedeck/bundled-bibles', version: 1, bibles: manifest }, null, 2) + '\n')
