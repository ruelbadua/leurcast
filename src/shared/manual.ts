import { chaptersOf, type Book, type BookId } from './book'
import { HANDBOOK } from './handbook'

/** Round 213: the User Manual: every screen with every button and setting. Its words are in src/guide/manual/*.md, one file for each chapter. */
export const MANUAL: Book = {
  id: 'manual', title: 'User Manual', lead: 'Every screen, every button and every setting: what it is for and how to use it.', name: 'manual', tab: 'Manual', reference: true,
  chapters: chaptersOf(import.meta.glob<string>('../guide/manual/*.md', { query: '?raw', import: 'default', eager: true }))
}
export const BOOKS: Record<BookId, Book> = { handbook: HANDBOOK, manual: MANUAL }
/** The book a chapter is in; no chapter of one book has the id of a chapter of the other. */
export const bookOf = (chapter: string): Book => (MANUAL.chapters.some((c) => c.id === chapter) ? MANUAL : HANDBOOK)
