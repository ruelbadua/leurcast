import { chaptersOf, type Book } from './book'

/** Round 211: the Live Event Operator Handbook. Its words are in src/guide/handbook/*.md, one file for each chapter. */
export const HANDBOOK: Book = {
  id: 'handbook', title: 'Live Event Operator Handbook', lead: 'From preparing the service to switching everything off.', name: 'handbook', tab: 'Handbook',
  chapters: chaptersOf(import.meta.glob<string>('../guide/handbook/*.md', { query: '?raw', import: 'default', eager: true }))
}
