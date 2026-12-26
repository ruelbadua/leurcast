/** Round 189: long lists draw only the rows in view (and some around them), so 5,000 songs are as quick as 50. */
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'

/** Up to this many rows a list is drawn whole, exactly as before. */
export const WHOLE_LIST = 200
const AROUND = 600 // px drawn above and below what is in view

/** `tops[i]` is where row i starts; the last entry is the height of all of them. */
export function rowTops(heights: readonly number[]): number[] {
  const out = [0]
  for (const h of heights) out.push(out[out.length - 1] + h)
  return out
}
/** The first row of which something is below `y`. */
const rowAt = (tops: readonly number[], y: number): number => {
  let lo = 0, hi = tops.length - 1
  while (lo < hi) { const mid = (lo + hi) >> 1; if (tops[mid + 1] > y) hi = mid; else lo = mid + 1 }
  return lo
}
export function rowsBetween(tops: readonly number[], top: number, height: number): { from: number; to: number } {
  const n = tops.length - 1
  const from = Math.min(rowAt(tops, Math.max(0, top - AROUND)), n), to = Math.min(n, rowAt(tops, top + height + AROUND) + 1)
  // The list got shorter while it was scrolled far down: its end is shown until the browser moves the scroll position.
  return from >= n && n > 0 ? { from: rowAt(tops, Math.max(0, tops[n] - height - AROUND)), to: n } : { from, to }
}

export interface RowsInView<T> {
  /** For the scrolling element. */
  ref: (el: HTMLElement | null) => void
  onScroll: () => void
  rows: T[]
  first: number
  /** Empty space that stands for the rows not drawn. */
  before: number
  after: number
  /** The fixed height a row must have, or undefined when the list is drawn whole. */
  height: (row: T) => number | undefined
}

export function useRowsInView<T>(all: readonly T[], heightOf: (row: T) => number): RowsInView<T> {
  const el = useRef<HTMLElement | null>(null)
  const [at, setAt] = useState({ top: 0, height: 800 })
  const long = all.length > WHOLE_LIST
  const measure = useRef(heightOf)
  measure.current = heightOf
  const tops = useMemo(() => (long ? rowTops(all.map((r) => measure.current(r))) : null), [all, long])
  const look = useCallback(() => {
    const e = el.current
    if (!e) return
    // In steps, so that most scroll movements draw nothing new.
    const top = Math.floor(e.scrollTop / 200) * 200, height = Math.ceil((e.clientHeight + 200) / 200) * 200
    setAt((o) => (o.top === top && o.height === height ? o : { top, height }))
  }, [])
  const watch = useRef<ResizeObserver | null>(null)
  const ref = useCallback((e: HTMLElement | null) => {
    watch.current?.disconnect()
    el.current = e
    if (!e) return
    e.style.setProperty('overflow-anchor', 'none') // the browser would move the list when the empty space above changes
    watch.current = new ResizeObserver(look)
    watch.current.observe(e)
  }, [look])
  useLayoutEffect(look, [look, all])
  if (!tops) return { ref, onScroll: look, rows: all as T[], first: 0, before: 0, after: 0, height: () => undefined }
  const { from, to } = rowsBetween(tops, at.top, at.height)
  return { ref, onScroll: look, rows: all.slice(from, to), first: from, before: tops[from], after: tops[all.length] - tops[to], height: heightOf }
}
