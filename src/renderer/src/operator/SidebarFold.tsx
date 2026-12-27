import { createContext, useContext, useRef, type KeyboardEvent, type PointerEvent } from 'react'
import { PanelLeftClose } from 'lucide-react'

/** Inside the left column: the function that folds it away. Lists put the fold button in their own heading row with it. */
export const SidebarFoldContext = createContext<(() => void) | null>(null)
/** Round 101: how many times the column was folded or unfolded here; the toggle icon turns over only after one of those. */
export const SidebarFlipContext = createContext(0)

/** The fold button, in line with a list's heading (Service order, Services, Presentations…). Nothing outside the left column. */
export function FoldButton({ className = '' }: { className?: string }) {
  const fold = useContext(SidebarFoldContext)
  const flips = useContext(SidebarFlipContext)
  if (!fold) return null
  return (
    <button onClick={fold} aria-label="Hide the list" title="Hide the list to give the slides more room"
      className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-raised hover:text-ink ${className}`}><PanelLeftClose key={flips} size={16} aria-hidden className={`fold-icon ${flips > 0 ? 'fold-flip' : ''}`} /></button>
  )
}

/**
 * A thin handle on the edge of a column: drag it to make the column wider or narrower, double-click to go back to the usual width,
 * or focus it and use the arrow keys. While dragging, the width follows the pointer through a CSS variable (no re-render per
 * movement); the final width is saved when the button is let go.
 */
export function ResizeHandle({ side, cssVar, width, min, max, onDone, onReset, label }: {
  side: 'left' | 'right'; cssVar: string; width: number; min: number; max: number; onDone: (w: number) => void; onReset: () => void; label: string
}) {
  const live = useRef(width)
  const root = () => document.querySelector<HTMLElement>('[data-shell]')
  const set = (w: number) => {
    live.current = Math.round(Math.min(max, Math.max(min, w)))
    root()?.style.setProperty(cssVar, `${live.current}px`)
    // The variable is not inherited (index.css), so what keeps its own width inside the column is told directly.
    for (const el of document.querySelectorAll<HTMLElement>(`[data-follow-width="${cssVar}"]`)) el.style.minWidth = `${live.current}px`
  }
  // In Arabic the columns change sides, so the edge grows the other way (round 199).
  const toRight = (): boolean => (side === 'right') !== (document.documentElement.dir === 'rtl')
  const down = (e: PointerEvent<HTMLDivElement>) => {
    e.preventDefault()
    const el = e.currentTarget
    el.setPointerCapture(e.pointerId)
    const startX = e.clientX, start = width
    const r = root(); r?.setAttribute('data-resizing', '')
    document.body.style.cursor = 'col-resize'
    const move = (m: globalThis.PointerEvent) => set(start + (toRight() ? m.clientX - startX : startX - m.clientX))
    const up = () => {
      window.removeEventListener('pointermove', move, true); window.removeEventListener('pointerup', up, true); window.removeEventListener('pointercancel', up, true)
      document.body.style.cursor = ''
      r?.removeAttribute('data-resizing')
      onDone(live.current)
    }
    // Heard on the window: the edge can lose the pointer (a web page beside it going out of sight), and then it stayed in "being dragged" for good.
    window.addEventListener('pointermove', move, true); window.addEventListener('pointerup', up, true); window.addEventListener('pointercancel', up, true)
  }
  const key = (e: KeyboardEvent) => {
    const d = e.key === 'ArrowRight' ? 16 : e.key === 'ArrowLeft' ? -16 : 0
    if (!d) return
    e.preventDefault()
    set(width + (toRight() ? d : -d) * (e.shiftKey ? 3 : 1)); onDone(live.current)
  }
  return (
    <div role="separator" aria-orientation="vertical" aria-label={label} aria-valuenow={width} aria-valuemin={min} aria-valuemax={max} tabIndex={0}
      title={`${label}: drag to resize, double-click for the usual width`} onPointerDown={down} onDoubleClick={onReset} onKeyDown={key}
      className={`group absolute top-0 z-40 h-full w-3 cursor-col-resize touch-none outline-hidden ${side === 'right' ? '-end-1.5' : '-start-1.5'}`}>
      <span className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-preview opacity-0 transition-opacity group-hover:opacity-70 group-focus-visible:opacity-100 group-active:opacity-100" />
      {/* Three dots in the middle of the edge, always visible, so it is clear the column can be dragged wider or narrower. */}
      <span aria-hidden data-resize-grip className="pointer-events-none absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col gap-[3px] rounded-full border border-line bg-panel px-[3px] py-1.5 shadow-xs transition-colors group-hover:border-preview group-focus-visible:border-preview">
        {[0, 1, 2].map((i) => <i key={i} className="block h-[3px] w-[3px] rounded-full bg-muted group-hover:bg-preview" />)}
      </span>
    </div>
  )
}
