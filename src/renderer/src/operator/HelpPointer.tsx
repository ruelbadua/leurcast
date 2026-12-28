import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { HELP_TOPICS } from '@shared/help'
import { pointerCardPlace, type TourBox } from '@shared/tourPlace'
import { pageZoom } from './FloatingMenu'
import { openHandbook, openHelp, useHelp, type HelpPoint } from './helpStore'
import { PlacePath } from './HelpPanel'
import { useUi } from './uiPrefs'

const same = (a: TourBox | null, b: TourBox | null): boolean => a === b || (!!a && !!b && a.top === b.top && a.left === b.left && a.width === b.width && a.height === b.height)

/**
 * Round 210: what "Show me" draws: a frame around the part and a small card beside it. Nothing is covered or blocked: the frame lets
 * every click through, the card leaves with the first click anywhere else or Escape, and the live keys keep working behind it.
 */
export function HelpPointer() {
  const point = useHelp((s) => s.point)
  return point ? createPortal(<Pointer key={point.topicId} point={point} />, document.body) : null
}

function Pointer({ point }: { point: HelpPoint }) {
  const { el, found, spot, topicId, chapter } = point
  const card = useRef<HTMLDivElement>(null)
  const service = !!useUi().serviceMode
  const [box, setBox] = useState<TourBox | null>(null)
  const [size, setSize] = useState({ w: 320, h: 120, vw: 1280, vh: 720 })
  const topic = HELP_TOPICS.find((t) => t.id === topicId)
  const close = (): void => useHelp.getState().set({ point: null })

  useLayoutEffect(() => {
    // What it scrolls in: the frame stops at its edges (a tall card in Settings runs on under the title).
    let inside: HTMLElement | null = el?.parentElement ?? null
    while (inside && !/auto|scroll/.test(getComputedStyle(inside).overflowY)) inside = inside.parentElement
    const measure = (): void => {
      const z = pageZoom(), vw = window.innerWidth / z, vh = window.innerHeight / z
      const r = el?.isConnected ? el.getBoundingClientRect() : null
      // Only the part of it that is inside the window (a long list runs on below the edge).
      const c0 = inside?.getBoundingClientRect(), lim = { l: Math.max(4, (c0?.left ?? 0) / z), t: Math.max(4, (c0?.top ?? 0) / z), r: Math.min(vw - 4, c0 ? c0.right / z : vw), b: Math.min(vh - 4, c0 ? c0.bottom / z : vh) }
      const left = r ? Math.max(lim.l, r.left / z) : 0, top = r ? Math.max(lim.t, r.top / z) : 0
      const b = r && r.width > 0 && r.height > 0 ? { left, top, width: Math.min(lim.r, r.right / z) - left, height: Math.min(lim.b, r.bottom / z) - top } : null
      const shown = b && b.width > 4 && b.height > 4 ? b : null
      setBox((o) => (same(o, shown) ? o : shown))
      const c = card.current?.getBoundingClientRect()
      if (c) setSize((o) => (o.w === c.width / z && o.h === c.height / z && o.vw === vw && o.vh === vh ? o : { w: c.width / z, h: c.height / z, vw, vh }))
    }
    measure()
    const every = setInterval(measure, 120) // Settings glides to its card, a column unfolds
    window.addEventListener('resize', measure)
    return () => { clearInterval(every); window.removeEventListener('resize', measure) }
  }, [el])

  useEffect(() => {
    const key = (e: KeyboardEvent): void => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close() } }
    const away = (e: PointerEvent): void => { if (!card.current?.contains(e.target as Node)) close() }
    window.addEventListener('keydown', key, true); window.addEventListener('pointerdown', away, true)
    return () => { window.removeEventListener('keydown', key, true); window.removeEventListener('pointerdown', away, true) }
  }, [])

  const W = Math.min(320, size.vw - 24), at = pointerCardPlace(box, W, size.h, size.vw, size.vh)
  const missing = found ? null : spot.need ?? (service ? 'It does not show in Service mode. Choose Prepare at the top left.' : 'It does not show at the moment.')
  return (
    <>
      {box && <div aria-hidden data-help-frame className="help-frame pointer-events-none fixed z-[70] rounded-lg border-2 border-preview" style={{ top: box.top - 3, left: box.left - 3, width: box.width + 6, height: box.height + 6 }} />}
      <div ref={card} role="status" data-help-pointer={found ? 'found' : 'missing'} className="fixed z-[71] rounded-xl border border-preview bg-panel p-3 text-sm shadow-pop" style={{ width: W, left: at.left, top: at.top }}>
        <p className="font-semibold text-ink">{topic?.title}</p>
        <p className="mt-0.5 text-xs text-muted"><PlacePath place={spot.place} /></p>
        {missing && <p className="mt-2 text-xs text-warn">{missing}</p>}
        <div className="mt-2.5 flex items-center justify-between gap-2 text-xs">
          <button type="button" className="rounded-lg border border-line bg-raised px-2.5 py-1 text-ink hover:border-muted" onClick={() => (chapter ? openHandbook(chapter, topicId) : openHelp(topicId))}>{chapter ? 'Back to the handbook' : 'Back to Help'}</button>
          <button type="button" className="rounded-lg px-2.5 py-1 text-muted hover:text-ink" onClick={close}>Close</button>
        </div>
      </div>
    </>
  )
}
