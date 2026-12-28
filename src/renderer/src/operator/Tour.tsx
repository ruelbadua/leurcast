import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { TOUR_STEPS } from '@shared/help'
import { BrandLockup } from '../components/Brand'
import { runTutorial } from './helpStore'
import { useOperator } from './store'
import { tourCardPlace, type TourBox as Box } from '@shared/tourPlace'
import { pageZoom } from './FloatingMenu'

export const TOUR_SEEN_KEY = 'shepherd.tourSeen'
export const markTourSeen = (): void => { try { localStorage.setItem(TOUR_SEEN_KEY, '1') } catch { /* private mode: it just shows again */ } }
export const tourSeen = (): boolean => { try { return localStorage.getItem(TOUR_SEEN_KEY) === '1' } catch { return true } }

/**
 * The window's size and the card's, in the page's own units. Round 180: the interface scale is a CSS zoom on the page, and what is
 * measured on screen has it in already, so it is taken out before it is used as a position (it was applied twice: at 90% the frame
 * was drawn 10% too small and too far up, beside the part it points at).
 */
const windowSize = (): { vw: number; vh: number } => { const z = pageZoom(); return { vw: window.innerWidth / z, vh: window.innerHeight / z } }

/** A short walk through the main workflow. Each step points at the part of the screen it talks about. */
export function Tour() {
  const setDialog = useOperator((s) => s.setDialog)
  const [i, setI] = useState(0)
  const [box, setBox] = useState<Box | null>(null)
  const card = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState(() => ({ w: 380, h: 220, ...windowSize() }))
  const step = TOUR_STEPS[i]
  const last = i === TOUR_STEPS.length - 1
  const close = () => { markTourSeen(); setDialog(null) }

  useLayoutEffect(() => {
    const measure = () => {
      const el = step.target ? document.querySelector(step.target) : null
      if (!el) { setBox(null); return }
      const r = el.getBoundingClientRect(), z = pageZoom()
      const b = r.width > 0 && r.height > 0 ? { top: r.top / z, left: r.left / z, width: r.width / z, height: r.height / z } : null
      setBox((o) => (o && b && o.top === b.top && o.left === b.left && o.width === b.width && o.height === b.height ? o : b))
    }
    measure()
    window.addEventListener('resize', measure)
    // The part itself can move or change size while its step is open (a notice above it, a panel folding, the interface scale).
    const every = setInterval(measure, 300)
    return () => { clearInterval(every); window.removeEventListener('resize', measure) }
  }, [step])

  // The card's own size (it changes with the step's text, the logo on step 1 and the interface scale), measured before it is painted.
  useLayoutEffect(() => {
    const fit = () => {
      const r = card.current?.getBoundingClientRect()
      if (!r) return
      const z = pageZoom(), n = { w: r.width / z, h: r.height / z, ...windowSize() }
      setSize((o) => (o.w === n.w && o.h === n.h && o.vw === n.vw && o.vh === n.vh ? o : n))
    }
    fit()
    const ro = typeof ResizeObserver !== 'undefined' && card.current ? new ResizeObserver(fit) : null
    if (ro && card.current) ro.observe(card.current)
    window.addEventListener('resize', fit)
    return () => { ro?.disconnect(); window.removeEventListener('resize', fit) }
  }, [i])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); close() }
      else if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); if (last) close(); else setI((n) => n + 1) }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); setI((n) => Math.max(0, n - 1)) }
    }
    // Round 180: the arrows belong to the tour while it is open (they changed the live slide behind it, and the tour stayed where it was).
    document.body.dataset.keyCapture = '1'
    window.addEventListener('keydown', onKey)
    return () => { delete document.body.dataset.keyCapture; window.removeEventListener('keydown', onKey) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [last])

  // The card never leaves the window: narrower than 380 px on a small window, scrolling inside itself if the window is very short.
  const W = Math.min(380, size.vw - 24)
  const at = tourCardPlace(box, W, size.h, size.vw, size.vh)
  const cardStyle = { width: W, left: at.left, top: at.top, maxHeight: size.vh - 24 }

  return (
    <div className="fixed inset-0 z-60" role="dialog" aria-modal="true" aria-label="Getting started tour">
      <div className={`absolute inset-0 ${box ? '' : 'bg-black/60'}`} onMouseDown={close} />
      {box && <div aria-hidden className="pointer-events-none absolute rounded-md border-2 border-preview" style={{ top: box.top - 4, left: box.left - 4, width: box.width + 8, height: box.height + 8, boxShadow: '0 0 0 9999px rgba(0,0,0,0.62)' /* the part itself stays bright */ }} />}
      <div ref={card} data-tour-card className="absolute overflow-y-auto rounded-lg border border-line bg-panel p-4 shadow-xl" style={cardStyle}>
        {i === 0 && <div className="mb-3 flex justify-center border-b border-line pb-3"><BrandLockup height={36} /></div>}
        <p className="mb-1 text-[11px] uppercase tracking-wide text-muted">Step {i + 1} of {TOUR_STEPS.length}</p>
        <h2 className="mb-1 text-[15px] font-semibold">{step.title}</h2>
        <p className="mb-4 text-sm text-muted">{step.text}</p>
        <div className="flex items-center gap-2">
          <button className="text-xs text-muted hover:text-ink" onClick={close}>{last ? 'Close' : 'Skip tour'}</button>
          <span className="ml-auto" />
          <button className="rounded-sm border border-line bg-raised px-3 py-1.5 text-xs hover:border-muted disabled:opacity-40" disabled={i === 0} onClick={() => setI(i - 1)}>Back</button>
          {last && <button data-tour-try className="rounded-sm border border-ok/60 bg-ok/10 px-3 py-1.5 text-xs hover:border-ok" onClick={() => { close(); runTutorial('first-song') }}>Try it: your first song</button>}
          <button className="rounded-sm bg-preview px-4 py-1.5 text-xs font-semibold text-onaccent" autoFocus onClick={() => (last ? close() : setI(i + 1))}>{last ? 'Finish' : 'Next'}</button>
        </div>
      </div>
    </div>
  )
}
