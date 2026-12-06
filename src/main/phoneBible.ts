import { bookName } from '@shared/bibleBooks'
import { parseReference } from '@shared/bibleRef'
import * as bible from './bibleRepo'
import type { SqlDb } from './migrate'
import type { PhoneBible } from './webServer'

/** Most verses one phone request shows (a whole long chapter is fine; a whole book is not). */
const MAX_VERSES = 200

/** The Bible as a phone may read it: the installed translations, their books and chapters, passages and a short search. */
export function phoneBible(db: SqlDb): PhoneBible {
  return {
    versions: () => bible.listTranslations(db).map((t) => ({ abbr: t.abbreviation, name: t.name })),
    books: (v) => bible.booksIn(db, v).map((n) => ({ n, name: bookName(n) })),
    chapters: (v, book) => bible.chapterCounts(db, v, book),
    passage: (v, reference) => {
      const r = parseReference(reference)
      if (!r.ok) return { ok: false, error: r.error }
      const p = bible.getPassage(db, v, r.ref)
      if (p.verses.length === 0) return { ok: false, error: `“${p.reference}” is not in ${v}.` }
      return { ok: true, reference: p.reference, verses: p.verses.slice(0, MAX_VERSES).map((x) => ({ chapter: x.chapter, verse: x.verse, text: x.text })) }
    },
    search: (v, q) => bible.searchVerses(db, v, q, 30).map((h) => ({ reference: h.reference, text: h.text }))
  }
}
