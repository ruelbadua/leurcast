import { memo, useContext, useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import { TriangleAlert } from 'lucide-react'
import { fitKey, leaves, measuredBoxes, type WordsOf } from '@shared/textFit'
import type { Slide } from '@shared/types'
import { AudienceLayoutContext, SlideText } from '../components/OutputView'
import { useOperator } from './store'

/**
 * Round 207 (Q206-05): "Text too long" on a slide whose words run off the audience screen.
 * The words are drawn once, out of sight, by the very component that draws them on the audience screen, and the place of every line
 * is read back. Each look is measured once; cards only read the answer. A few at a time, so a long song list stays quick.
 */
const known = new Map<string, boolean>()
const waiting = new Map<string, WordsOf>()
const heard = new Set<() => void>()
const tell = (): void => heard.forEach((f) => f())
const listen = (f: () => void): (() => void) => { heard.add(f); return () => { heard.delete(f) } }
const AT_ONCE = 6

/** A countdown, video or sound item puts no words of its own on the screen. */
export const hasWords = (s: Slide): boolean => !s.countdown && !s.action?.asset
const shownWords = (s: WordsOf, second: boolean): WordsOf => ({ text: s.text, format: s.format, elements: s.elements, alt: second ? s.alt : undefined })

/**
 * Round 225: the same answer outside a component, for the slide list that the phone remote and the technician desk get. Undefined
 * until it has been measured (which this asks for); `onFit` says when there is news, and `fitBusy` whether more is on its way.
 */
export function tooLongNow(slide: WordsOf, second: boolean): boolean | undefined {
  const words = shownWords(slide, second), key = fitKey(words)
  if (!key) return false
  const answer = known.get(key)
  if (answer === undefined && !waiting.has(key)) { waiting.set(key, words); queueMicrotask(tell) }
  return answer
}
export const onFit = listen
export const fitBusy = (): boolean => waiting.size > 0

/** True when the words of this slide do not fit on the audience screen (false until it has been measured). */
export function useTooLong(slide: WordsOf | null | undefined): boolean {
  const lang = useOperator((s) => s.settings.secondLanguage)
  const words: WordsOf | null = slide ? shownWords(slide, lang.show) : null
  const key = words ? fitKey(words) : ''
  const answer = useSyncExternalStore(listen, () => (key ? known.get(key) : false))
  useEffect(() => {
    if (!key || !words || answer !== undefined || waiting.has(key)) return
    waiting.set(key, words)
    tell()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, answer])
  return answer === true
}

/** Round 226: how many of these slides have words that do not fit (for the row of a service item). */
export function useLongCount(slides: readonly Slide[]): number {
  const second = useOperator((s) => s.settings.secondLanguage.show)
  const jobs = useMemo(() => slides.filter(hasWords).map((s) => { const words = shownWords(s, second); return { words, key: fitKey(words) } }).filter((j) => j.key), [slides, second])
  const missing = useSyncExternalStore(listen, () => jobs.some((j) => known.get(j.key) === undefined && !waiting.has(j.key)))
  useEffect(() => {
    if (!missing) return
    for (const j of jobs) if (known.get(j.key) === undefined) waiting.set(j.key, j.words)
    tell()
  }, [jobs, missing])
  return useSyncExternalStore(listen, () => jobs.reduce((n, j) => n + (known.get(j.key) ? 1 : 0), 0))
}

/** Round 222: which text boxes of a slide are the ones that do not fit (each measured alone). */
export function useLongBoxes(slide: WordsOf | null | undefined): string[] {
  const boxes = (slide?.elements ? measuredBoxes(slide.elements) : []).map((e) => { const words: WordsOf = { text: '', format: slide!.format, elements: [e] }; return { id: e.id, words, key: fitKey(words) } })
  const all = boxes.map((b) => b.key).join('\n')
  const long = useSyncExternalStore(listen, () => boxes.filter((b) => known.get(b.key)).map((b) => b.id).join('\n'))
  const missing = useSyncExternalStore(listen, () => boxes.some((b) => b.key && known.get(b.key) === undefined && !waiting.has(b.key)))
  useEffect(() => {
    if (!missing) return
    for (const b of boxes) if (b.key && known.get(b.key) === undefined) waiting.set(b.key, b.words)
    tell()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, missing])
  return long ? long.split('\n') : []
}

let batchNow: [string, WordsOf][] = []
/** The next few to measure: the same list until they are done. */
const batch = (): [string, WordsOf][] => {
  if (batchNow.length === 0 && waiting.size > 0) batchNow = [...waiting].slice(0, AT_ONCE)
  return batchNow
}

/** The place where the words are measured. Once in the operator window; it draws nothing when there is nothing to measure. */
export function TextFitMeter() {
  const w = useOperator((s) => s.settings.outputWidth), h = useOperator((s) => s.settings.outputHeight)
  const lang = useOperator((s) => s.settings.secondLanguage)
  const area = useContext(AudienceLayoutContext).textArea
  const jobs = useSyncExternalStore(listen, batch)
  const host = useRef<HTMLDivElement>(null)
  // Another screen size, words area, look of the second language, or a font that has just arrived: everything is measured afresh.
  const setup = JSON.stringify([w, h, area, lang])
  useEffect(() => {
    const fresh = (): void => { if (known.size) { known.clear(); tell() } }
    fresh()
    document.fonts.addEventListener('loadingdone', fresh)
    return () => document.fonts.removeEventListener('loadingdone', fresh)
  }, [setup])
  useLayoutEffect(() => {
    const el = host.current
    if (!el || jobs.length === 0) return
    const at = requestAnimationFrame(() => {
      const range = document.createRange()
      /** Where each line of words is (only the words: a box around them says nothing). */
      const linesIn = (box: Node): DOMRect[] => {
        const out: DOMRect[] = [], walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT)
        while (walk.nextNode()) { if (!walk.currentNode.nodeValue?.trim()) continue; range.selectNodeContents(walk.currentNode); out.push(...range.getClientRects()) }
        return out
      }
      jobs.forEach(([key, words], i) => {
        const box = el.children[i] as HTMLElement | undefined
        if (!box) return
        const b = box.getBoundingClientRect(), z = b.width / w || 1
        // Lyrics stay inside the words area of the Audience display editor; boxes and full-screen words inside the screen.
        const a = !words.elements && area ? { left: b.left + (b.width * area.x) / 100, top: b.top + (b.height * area.y) / 100, right: b.left + (b.width * (area.x + area.w)) / 100, bottom: b.top + (b.height * (area.y + area.h)) / 100 } : { left: b.left, top: b.top, right: b.left + w * z, bottom: b.top + h * z }
        known.set(key, leaves(linesIn(box), a))
        waiting.delete(key)
      })
      if (known.size > 6000) known.clear()
      batchNow = []
      tell()
    })
    return () => cancelAnimationFrame(at)
  }, [jobs, w, h, area])
  if (jobs.length === 0) return null
  return (
    <div ref={host} data-text-fit aria-hidden style={{ position: 'fixed', left: 0, top: 0, width: 0, height: 0, overflow: 'hidden', visibility: 'hidden', pointerEvents: 'none' }}>
      {jobs.map(([key, s]) => (
        <div key={key} dir="ltr" style={{ position: 'absolute', left: 0, top: 0, width: w, height: h, contain: 'layout style' }}>
          <SlideText text={s.text} format={s.format} elements={s.elements ? measuredBoxes(s.elements) : undefined} w={w} h={h} alt={s.alt} altStyle={lang} />
        </div>
      ))}
    </div>
  )
}

const WHY = 'The words run off the audience screen. Make the text smaller, or share the words over more slides.'

/** The small mark on a slide card. */
export const TooLongMark = memo(function TooLongMark({ slide, small = false }: { slide: WordsOf; small?: boolean }) {
  const long = useTooLong(slide)
  if (!long) return null
  return (
    <span data-too-long title={WHY} className="inline-flex shrink-0 items-center gap-1 rounded-sm bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold text-black">
      <TriangleAlert size={11} aria-hidden style={{ color: '#000' }} />{small ? <span className="sr-only">Text too long</span> : 'Text too long'}
    </span>
  )
})

/** Round 226: the mark on a row of the service order: this item has slides whose words do not fit. */
export const LongSlidesMark = memo(function LongSlidesMark({ slides }: { slides: readonly Slide[] }) {
  const n = useLongCount(slides)
  if (n === 0) return null
  const text = `Text too long on ${n} slide${n === 1 ? '' : 's'}`
  return <span data-long-slides={n} title={`${text}. ${WHY}`} className="grid h-4 w-4 shrink-0 place-items-center rounded-sm bg-amber-400"><TriangleAlert size={11} aria-hidden style={{ color: '#000' }} /><span className="sr-only">{text}</span></span>
})

/** A line under the picture in the editors, with what to do about it. */
export function TooLongNote({ slide, tip, fix }: { slide: WordsOf | null; tip: string; /** a button that solves it (Round 221) */ fix?: { label: string; run: () => void } }) {
  const s = useMemo(() => slide, [slide])
  const long = useTooLong(s)
  if (!long) return null
  return (
    <p role="status" data-too-long-note className="flex items-start gap-2 rounded-lg border border-warn/60 bg-warn/10 px-3 py-2 text-xs text-ink">
      <TriangleAlert size={14} aria-hidden className="mt-0.5 shrink-0 text-warn" /><span><b>Text too long.</b> The words run off the audience screen. {tip}</span>
      {fix && <button type="button" data-too-long-fix onClick={fix.run} className="ml-auto shrink-0 rounded-md border border-line bg-raised px-2.5 py-1 font-semibold text-ink hover:border-muted">{fix.label}</button>}
    </p>
  )
}
