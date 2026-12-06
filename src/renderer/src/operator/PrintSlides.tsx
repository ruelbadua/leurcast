import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { create } from 'zustand'
import { liveSlideOf } from '@shared/slideElements'
import type { PlaylistSlide, TransferOutcome } from '@shared/types'
import { SlideFrame, Stage } from '../components/OutputView'
import { useOperator } from './store'

/**
 * Round 43: a presentation as a PDF. The slides are drawn by the same code as the screen, one per page, in a layer that only
 * exists while printing (index.css hides everything else when printing), and the main process saves the page as a PDF.
 */
interface PrintJob { title: string; slides: PlaylistSlide[]; w: number; h: number; done: (ready: boolean) => void }
const usePrint = create<{ job: PrintJob | null; set: (j: PrintJob | null) => void }>((set) => ({ job: null, set: (job) => set({ job }) }))

/* A see-through slide (shown over a camera or video) prints on black, not on the on-screen checkerboard. */
/** Width of each page in CSS pixels; the height follows the screen's shape. */
const PAGE_W = 1280

/** Waits for the pictures in the print layer to load (at most `ms`), so none is missing from the PDF. */
async function settled(root: HTMLElement, ms: number): Promise<void> {
  const until = Date.now() + ms
  await document.fonts?.ready
  for (;;) {
    const imgs = [...root.querySelectorAll('img')]
    const pending = imgs.filter((i) => !i.complete)
    if (!pending.length || Date.now() > until) return
    await new Promise((r) => setTimeout(r, 100))
  }
}

export async function exportPresentationPdf(id: number): Promise<TransferOutcome | null> {
  const p = await window.api.presentations.get(id)
  if (!p) throw new Error('That presentation is no longer here.')
  if (!p.slides.length) throw new Error('This presentation has no slides.')
  const s = useOperator.getState().settings
  const w = PAGE_W
  const h = Math.round((PAGE_W * (s.outputHeight || 1080)) / (s.outputWidth || 1920))
  const ready = await new Promise<boolean>((done) => usePrint.getState().set({ title: p.title, slides: p.slides.map((x) => liveSlideOf(p, x)).map((x) => (x.background === 'transparent' ? { ...x, background: '#000000' } : x)), w, h, done }))
  try {
    return ready ? await window.api.transfer.printPdf(p.title) : null
  } finally {
    usePrint.getState().set(null)
  }
}

/** The print layer. Mounted once in the operator window; empty except while a PDF is being made. */
export function PrintRoot() {
  const job = usePrint((s) => s.job)
  const [el, setEl] = useState<HTMLDivElement | null>(null)
  useEffect(() => {
    if (!job || !el) return
    let live = true
    void settled(el, 8000).then(() => requestAnimationFrame(() => requestAnimationFrame(() => { if (live) job.done(true) })))
    return () => { live = false }
  }, [job, el])
  if (!job) return null
  return createPortal(
    <div id="cd-print" ref={setEl} aria-hidden>
      <style>{`@page { size: ${job.w}px ${job.h}px; margin: 0 }`}</style>
      {job.slides.map((s) => (
        <div key={s.id} className="cd-print-page" style={{ width: job.w, height: job.h }}>
          <Stage w={job.w} h={job.h}><SlideFrame text={s.text} background={s.background} format={s.format} media={s.media ?? null} elements={s.elements} w={job.w} h={job.h} /></Stage>
        </div>
      ))}
    </div>,
    document.body
  )
}
