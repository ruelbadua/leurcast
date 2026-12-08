import { Grid2x2 } from 'lucide-react'

/** Round 58: title-safe margins (5%) and centre lines over an editor's screen preview, to line things up. Never on the real screen. */
export function CanvasGuides() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-10" data-canvas-guides>
      <div className="absolute inset-[5%] rounded-sm border border-dashed border-amber-300/70" />
      <div className="absolute inset-y-0 left-1/2 w-px bg-amber-300/50" />
      <div className="absolute inset-x-0 top-1/2 h-px bg-amber-300/50" />
      <span className="absolute left-[5%] top-[5%] translate-y-[-120%] rounded-sm bg-amber-300/80 px-1 text-[9px] font-semibold text-black">Safe area</span>
    </div>
  )
}

export function GuidesToggle({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={() => onChange(!on)} title="Show the safe margins and the centre lines"
      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs ${on ? 'border-preview bg-preview/15 text-ink' : 'border-line bg-raised text-muted hover:text-ink'}`}>
      <Grid2x2 size={13} aria-hidden /> Guides
    </button>
  )
}
