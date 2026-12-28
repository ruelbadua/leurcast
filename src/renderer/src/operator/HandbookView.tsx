import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, FileDown, RotateCcw } from 'lucide-react'
import { create } from 'zustand'
import { HANDBOOK } from '@shared/handbook'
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

/** Round 211: the Live Event Operator Handbook: a service from preparing to shutting down, with checklists, Show me and a PDF. */
export function HandbookView({ mayShow, onRead }: { mayShow: boolean; onRead: (topicId: string) => void }) {
  const book = useHelp((s) => s.book)
  const [id, setId] = useState(() => useHelp.getState().book?.chapter ?? lastRead)
  const [saving, setSaving] = useState(false)
  const setNotice = useOperator((s) => s.setNotice)
  const { done, set } = useTicks()
  const page = useRef<HTMLElement>(null)
  const at = Math.max(0, HANDBOOK.findIndex((c) => c.id === id)), chapter = HANDBOOK[at]
  lastRead = chapter.id

  useEffect(() => { useTicks.setState({ done: load() }) }, []) // a new day since it was last open
  const line = useRef(book?.line)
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
    try { const r = await window.api.handbook.export(only); if (r) toast(`Handbook saved to ${r.location}`) }
    catch (e) { setNotice(`Could not make the PDF: ${(e as Error).message}`) } finally { setSaving(false) }
  }
  const turn = (d: number): React.ReactNode => {
    const c = HANDBOOK[at + d]
    return c ? <button type="button" className={btn} data-handbook-turn={d} onClick={() => setId(c.id)}>{d < 0 && <ArrowLeft size={14} aria-hidden />}{c.title}{d > 0 && <ArrowRight size={14} aria-hidden />}</button> : <span />
  }
  return (
    <div className="grid min-h-0 flex-1 grid-cols-[minmax(190px,250px)_minmax(0,1fr)] gap-4" data-handbook={chapter.id}>
      <div className="flex min-h-0 flex-col gap-2">
        <nav aria-label="Chapters" className="min-h-0 flex-1 overflow-auto rounded-lg border border-line">
          {HANDBOOK.map((c, i) => (
            <button key={c.id} type="button" data-chapter={c.id} aria-current={c.id === chapter.id ? 'page' : undefined} onClick={() => setId(c.id)}
              className={`flex w-full gap-2.5 border-b border-line px-3 py-2 text-left ${c.id === chapter.id ? 'bg-preview/15' : 'hover:bg-raised'}`}>
              <span aria-hidden className="w-4 shrink-0 text-sm font-semibold text-preview">{i + 1}</span>
              <span className="min-w-0"><span className="block text-sm font-medium text-ink">{c.title}</span><span className="block text-xs text-muted">{c.when}</span></span>
            </button>
          ))}
        </nav>
        <button type="button" className={`${btn} justify-center`} disabled={saving} onClick={() => void save(null)} data-handbook-pdf><FileDown size={14} aria-hidden /> {saving ? 'Making the PDF…' : 'Save the handbook as PDF…'}</button>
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
/** The chapter read last, so that opening the handbook again goes on there. */
let lastRead = HANDBOOK[0].id
