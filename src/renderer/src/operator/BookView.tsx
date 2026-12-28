import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, FileDown, RotateCcw } from 'lucide-react'
import { create } from 'zustand'
import type { BookId } from '@shared/book'
import { plainText } from '@shared/guide'
import { BOOKS } from '@shared/manual'
import { resolveBindings } from '@shared/shortcuts'
import { GuideText } from './GuideText'
import { showMe, useHelp } from './helpStore'
import { useOperator } from './store'
import { toast } from './Toasts'

/** What is ticked, for today only: the next service starts with an empty list by itself. Kept by the words, so a rewritten line starts unticked. */
const KEY = 'leurcast.handbookTicks'
const today = (): string => new Date().toDateString()
const load = (): string[] => { try { const x = JSON.parse(localStorage.getItem(KEY) ?? '{}') as { day?: string; done?: unknown }; return x.day === today() && Array.isArray(x.done) ? x.done.filter((d): d is string => typeof d === 'string') : [] } catch { return [] } }
const keep = (done: string[]): void => { try { localStorage.setItem(KEY, JSON.stringify({ day: today(), done })) } catch { /* not remembered */ } }
const useTicks = create<{ done: string[]; set: (done: string[]) => void }>((set) => ({ done: load(), set: (done) => { keep(done); set({ done }) } }))

const btn = 'flex shrink-0 items-center gap-1.5 rounded-lg border border-line bg-raised px-3 py-1.5 text-xs text-ink hover:border-muted disabled:opacity-50'

/**
 * Round 211: the Live Event Operator Handbook: a service from preparing to shutting down, with checklists, Show me and a PDF.
 * Round 213: the User Manual too, with the parts of the open chapter in the list.
 */
export function BookView({ id: bookId, mayShow, onRead }: { id: BookId; mayShow: boolean; onRead: (topicId: string) => void }) {
  const book = BOOKS[bookId], chapters = book.chapters
  const [id, setId] = useState(() => useHelp.getState().book?.chapter ?? lastRead[bookId])
  const language = useOperator((s) => s.settings.language), shortcuts = useOperator((s) => s.settings.shortcuts)
  const [saving, setSaving] = useState(false)
  const setNotice = useOperator((s) => s.setNotice)
  const { done, set } = useTicks()
  const page = useRef<HTMLElement>(null)
  const at = Math.max(0, chapters.findIndex((c) => c.id === id)), chapter = chapters[at]
  lastRead[bookId] = chapter.id

  useEffect(() => { useTicks.setState({ done: load() }) }, []) // a new day since it was last open
  const line = useRef(useHelp.getState().book?.line)
  useEffect(() => {
    const el = page.current, mark = line.current
    line.current = undefined
    useHelp.getState().set({ book: null })
    if (!el) return
    const to = mark ? el.querySelector(/^\d+$/.test(mark) ? `[data-guide-block="${mark}"]` : `[data-guide-show="${CSS.escape(mark)}"]`) : null
    if (to) to.scrollIntoView({ block: /^\d+$/.test(mark ?? '') ? 'start' : 'center' })
    else el.scrollTo({ top: 0 })
  }, [chapter.id])

  const of = (text: string): string => `${chapter.id}: ${text}`
  const checks = chapter.blocks.flatMap((b) => (b.t === 'checks' ? b.items : [])), ticked = checks.filter((c) => done.includes(of(c))).length
  const save = async (only: string | null): Promise<void> => {
    setSaving(true)
    try { const r = await window.api.book.export(bookId, only); if (r) toast(`${bookId === 'manual' ? 'Manual' : 'Handbook'} saved to ${r.location}`) }
    catch (e) { setNotice(`Could not make the PDF: ${(e as Error).message}`) } finally { setSaving(false) }
  }
  const turn = (d: number): React.ReactNode => {
    const c = chapters[at + d]
    return c ? <button type="button" className={btn} data-handbook-turn={d} onClick={() => setId(c.id)}>{d < 0 && <ArrowLeft size={14} aria-hidden />}{c.title}{d > 0 && <ArrowRight size={14} aria-hidden />}</button> : <span />
  }
  return (
    <div className="grid min-h-0 flex-1 grid-cols-[minmax(190px,250px)_minmax(0,1fr)] gap-4" data-book={bookId} data-handbook={chapter.id}>
      <div className="flex min-h-0 flex-col gap-2">
        <nav aria-label="Chapters" className="min-h-0 flex-1 overflow-auto rounded-lg border border-line">
          {chapters.map((c, i) => (<div key={c.id}>
            <button type="button" data-chapter={c.id} aria-current={c.id === chapter.id ? 'page' : undefined} onClick={() => setId(c.id)}
              className={`flex w-full gap-2.5 border-b border-line px-3 py-2 text-left ${c.id === chapter.id ? 'bg-preview/15' : 'hover:bg-raised'}`}>
              <span aria-hidden className="w-4 shrink-0 text-sm font-semibold text-preview">{i + 1}</span>
              <span className="min-w-0"><span className="block text-sm font-medium text-ink">{c.title}</span><span className="block text-xs text-muted">{c.when}</span></span>
            </button>
            {book.reference && c.id === chapter.id && (
              <ul aria-label={`Parts of ${c.title}`} className="border-b border-line py-1">
                {c.blocks.map((b, k) => b.t === 'h3' && (
                  <li key={k}><button type="button" data-book-part={k} onClick={() => page.current?.querySelector(`[data-guide-block="${k}"]`)?.scrollIntoView({ block: 'start' })} className="w-full py-1 pl-9 pr-3 text-left text-xs text-muted hover:bg-raised hover:text-ink">{plainText(b.text, { lang: language, keys: resolveBindings(shortcuts) })}</button></li>
                ))}
              </ul>
            )}
          </div>))}
        </nav>
        <button type="button" className={`${btn} justify-center`} disabled={saving} onClick={() => void save(null)} data-handbook-pdf><FileDown size={14} aria-hidden /> {saving ? 'Making the PDF…' : `Save the ${book.name} as PDF…`}</button>
      </div>
      <article ref={page} className="min-h-0 overflow-auto pr-2 text-sm" aria-label={chapter.title}>
        <header className="mb-3 flex flex-wrap items-start gap-x-3 gap-y-2 border-b border-line pb-3">
          <div className="min-w-0 flex-1"><h3 className="text-[18px] font-semibold text-ink">{chapter.title}</h3><p className="text-xs text-muted">{chapter.when}</p></div>
          <button type="button" className={btn} disabled={saving} onClick={() => void save(chapter.id)} data-handbook-pdf-one><FileDown size={14} aria-hidden /> This chapter as PDF…</button>
          {checks.length > 0 && (
            <div className="flex w-full items-center gap-3 text-xs text-muted" role="status" data-handbook-ticked>
              <span aria-hidden className="h-1.5 w-40 overflow-hidden rounded-full bg-line"><span className="block h-full rounded-full bg-ok transition-[width]" style={{ width: `${(ticked / checks.length) * 100}%` }} /></span>
              <span>{ticked} of {checks.length} checked today</span>
              {ticked > 0 && <button type="button" className="flex items-center gap-1 hover:text-ink" onClick={() => set(done.filter((d) => !checks.some((c) => of(c) === d)))}><RotateCcw size={12} aria-hidden /> Clear the ticks</button>}
            </div>
          )}
          {!mayShow && <p className="w-full text-xs text-muted">Close the editor to use Show me.</p>}
        </header>
        <GuideText key={chapter.id} blocks={chapter.blocks} read={onRead} show={mayShow ? (t) => void showMe(t, chapter.id) : null}
          ticks={{ has: (t) => done.includes(of(t)), flip: (t) => set(done.includes(of(t)) ? done.filter((d) => d !== of(t)) : [...done, of(t)]) }} />
        <footer className="mt-5 flex flex-wrap justify-between gap-2 border-t border-line pb-2 pt-3">{turn(-1)}{turn(1)}</footer>
      </article>
    </div>
  )
}
/** The chapter read last, so that opening the book again goes on there. */
const lastRead: Record<BookId, string> = { handbook: BOOKS.handbook.chapters[0].id, manual: BOOKS.manual.chapters[0].id }
