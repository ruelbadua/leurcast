import { useEffect, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { RangeInput } from './RangeInput'

/** A large window over the app for the Countdown, Stage and Audience (slide) editors. Esc or the X closes it; everything edited is saved as it is changed. */
export function EditorShell({ title, icon, onClose, children, footer, subtitle, headerExtra, responsive = false }: {
  title: string; icon: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode
  /** Round 58: a line under the title (e.g. the screen's own name and where it shows), and controls at the right of the header. */
  subtitle?: ReactNode; headerExtra?: ReactNode
  /** Round 58: on a narrow window the side panels go above and below the canvas instead of beside it. */
  responsive?: boolean
}) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !(e.target instanceof HTMLInputElement && e.target.type === 'color')) onClose() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])
  return (
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/65 p-4 backdrop-blur-xs">
      <div className="flex min-h-0 w-full max-w-[1500px] flex-col overflow-hidden rounded-2xl border border-line bg-base shadow-pop">
        <header className="flex items-center gap-3 border-b border-line bg-panel px-5 py-3">
          <span aria-hidden className="grid h-8 w-8 place-items-center rounded-lg bg-raised text-preview">{icon}</span>
          <div className="min-w-0">
            <h2 className="truncate text-[15px] font-semibold text-ink">{title}</h2>
            {subtitle ? <div className="truncate text-xs text-muted">{subtitle}</div> : <span className="text-xs text-muted">Changes are saved as you make them.</span>}
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-2">
            {headerExtra}
            <button aria-label="Close" onClick={onClose} className="rounded-lg p-2 text-muted hover:bg-raised hover:text-ink"><X size={18} /></button>
          </div>
        </header>
        <div className={responsive ? 'flex min-h-0 flex-1 flex-col overflow-auto lg:flex-row lg:overflow-hidden' : 'flex min-h-0 flex-1'}>{children}</div>
        {footer && <footer className="flex items-center gap-3 border-t border-line bg-panel px-5 py-3">{footer}</footer>}
      </div>
    </div>
  )
}

export const ed = {
  field: 'rounded-lg border border-line bg-base px-2 py-1.5 text-sm text-ink',
  btn: 'flex items-center justify-center gap-1.5 rounded-lg border border-line bg-raised px-3 py-1.5 text-xs text-ink hover:border-muted disabled:opacity-45',
  primary: 'flex items-center justify-center gap-1.5 rounded-lg bg-preview px-3 py-1.5 text-xs font-semibold text-onaccent disabled:opacity-45',
  label: 'flex flex-col gap-1 text-xs text-muted',
  section: 'text-[11px] font-semibold uppercase tracking-wide text-muted'
}

export function Chips<T extends string>({ value, options, onChange, label }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button key={o.id} role="radio" aria-checked={value === o.id} onClick={() => onChange(o.id)}
          className={`rounded-lg border px-2.5 py-1.5 text-xs ${value === o.id ? 'border-preview bg-preview/15 font-semibold text-ink' : 'border-line bg-raised text-muted hover:text-ink'}`}>{o.label}</button>
      ))}
    </div>
  )
}

export function Slider({ label, value, min, max, step = 1, unit = '', onChange }: { label: string; value: number; min: number; max: number; step?: number; unit?: string; onChange: (v: number) => void }) {
  return (
    <label className={ed.label}>
      <span className="flex justify-between"><span>{label}</span><span className="tabular-nums text-ink">{value}{unit}</span></span>
      <RangeInput aria-label={label} min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  )
}

export function ColorInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex items-center justify-between gap-2 text-xs text-muted">{label}
      <input type="color" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className="h-7 w-12 cursor-pointer rounded-sm border border-line bg-base p-0.5" />
    </label>
  )
}

/**
 * Round 65: a live countdown's scene turned round the colour wheel (the ring keeps its own two colours). 0 is the design as made.
 * Round 66: also a photo design's photos, and a brightness beside it (100% is as designed). A rainbow strip under the colour
 * slider shows where each setting lands.
 */
export function SceneHue({ value, bright = 100, photo = false, drawn = false, onChange, onBright }: { value: number; bright?: number; photo?: boolean; drawn?: boolean; onChange: (v: number) => void; onBright?: (v: number) => void }) {
  return (
    <div className="flex flex-col gap-1" data-scene-hue>
      <Slider label={photo ? 'Photo colour' : 'Scene colour'} value={value} min={-180} max={180} step={5} unit="°" onChange={onChange} />
      <div aria-hidden className="h-1.5 rounded-full" style={{ background: 'linear-gradient(90deg,#00e5ff,#0060ff,#a000ff,#ff00a0,#ff3000,#ffb000,#80ff00,#00ff80,#00e5ff)' }} />
      {onBright && <div data-scene-bright><Slider label={photo ? 'Photo brightness' : 'Scene brightness'} value={bright} min={40} max={160} step={5} unit="%" onChange={onBright} /></div>}
      <span className="text-xs text-muted">{drawn ? 'Turns and brightens the whole picture; the digits and the words keep their colours.' : photo ? 'Turns and brightens the photos only; the colours above and the digits stay as they are.' : 'Turns and brightens the background scene; the ring keeps the two colours above.'}</span>
    </div>
  )
}
