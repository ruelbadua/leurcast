import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { useUi } from './uiPrefs'

/**
 * Round 230: the page of a service, a presentation or a song (232: the media library, timers and show control too). `head` (the name and the tools) stays where it is; only the slides under
 * it scroll. In a very small window the slides keep a minimum height, and the page around them (Workspace) scrolls as before.
 *
 * `top`: a new value (another item, song or presentation) starts at the top again. `follow`: the id of the slide to keep in view when
 * it changes without the mouse (keys, a clicker, the phone): the card has `data-card`. A card under the mouse never moves, so the
 * second click of a double-click always lands on it.
 */
export function WorkPage({ label, head, top, follow, onKeyDown, floating = true, children }: { label: string; head: ReactNode; top?: string | number | null; follow?: string | null; /** pages without the floating Previous / Next: false */ floating?: boolean; onKeyDown?: (e: KeyboardEvent) => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const hidden = useUi().hidden.includes('pager'), pager = floating && !hidden // room at the end, so the floating Previous / Next never covers the last slides
  useEffect(() => { if (box.current) box.current.scrollTop = 0 }, [top])
  useEffect(() => {
    const el = box.current, card = follow && el?.querySelector<HTMLElement>(`[data-card="${CSS.escape(follow)}"]`)
    if (!el || !card || card.matches(':hover')) return
    // Only this list scrolls (scrollIntoView would also move the panels around it). Both boxes are measured, then turned back into
    // the page's own pixels: the interface scale zooms what is measured, not scrollTop.
    const a = el.getBoundingClientRect(), c = card.getBoundingClientRect(), scale = el.offsetHeight ? a.height / el.offsetHeight : 1
    const under = c.bottom - (a.bottom - (pager ? 72 : 8) * scale), over = a.top + 8 * scale - c.top
    if (over > 0) el.scrollTop -= over / scale
    else if (under > 0) el.scrollTop += Math.min(under, -over) / scale
  }, [follow, top, pager])
  return (
    <section aria-label={label} onKeyDown={onKeyDown} className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex shrink-0 flex-col gap-3" data-work-head>{head}</div>
      <div ref={box} data-work-scroll className={`-mx-4 -mb-4 min-h-[200px] flex-1 overflow-y-auto overflow-x-hidden px-4 pt-1 ${pager ? 'pb-20' : 'pb-4'}`}>{children}</div>
    </section>
  )
}
