import { useEffect, useState, type ReactNode } from 'react'
import { snapValue } from '@shared/resize'
import { X } from 'lucide-react'
import { HelpButton } from './HelpButton'
import { RangeInput } from './RangeInput'
import { NumberBox } from './NumberBox'

const decimalsOf = (step: number): number => { const t = String(step); return t.includes('.') ? t.length - t.indexOf('.') - 1 : 0 }

/** The window of every editor (songs, slides, countdown, audience, stage, second screen, extra outputs, phone design): over the whole app, all the same size (round 192). Esc or the X closes it; everything edited is saved as it is changed. */
export function EditorShell({ title, icon, onClose, children, footer, subtitle, headerExtra, responsive = false, onEscape }: {
  title: string; icon: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode
  /** Round 58: a line under the title (e.g. the screen's own name and where it shows), and controls at the right of the header. */
  subtitle?: ReactNode; headerExtra?: ReactNode
  /** Round 58: on a narrow window the side panels go above and below the canvas instead of beside it. */
  responsive?: boolean
  /** Round 179: Escape first ends what is going on inside (cropping, a preview, a selection). True: the window stays open. */
  onEscape?: () => boolean
}) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !(e.target instanceof HTMLInputElement && e.target.type === 'color') && !(onEscape?.())) onClose() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose, onEscape])
  return (
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/65 p-1.5">
      <div className="flex min-h-0 w-full flex-col overflow-hidden rounded-2xl border border-line bg-base shadow-pop">
        <header className="flex items-center gap-3 border-b border-line bg-panel px-4 py-1.5">
          <span aria-hidden className="grid h-8 w-8 place-items-center rounded-lg bg-raised text-preview">{icon}</span>
          <div className="min-w-0">
            <h2 className="truncate text-[15px] font-semibold text-ink">{title}</h2>
            {subtitle ? <div className="truncate text-xs text-muted">{subtitle}</div> : <span className="text-xs text-muted">Changes are saved as you make them.</span>}
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-2">
            {headerExtra}
            <HelpButton what={title} />
            <button data-part="editor-close" aria-label="Close" onClick={onClose} className="rounded-lg p-2 text-muted hover:bg-raised hover:text-ink"><X size={18} /></button>
          </div>
        </header>
        <div className={responsive ? 'flex min-h-0 flex-1 flex-col overflow-auto lg:flex-row lg:overflow-hidden' : 'flex min-h-0 flex-1'}>{children}</div>
        {footer && <footer className="flex items-center gap-3 border-t border-line bg-panel px-4 py-2">{footer}</footer>}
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

/**
 * A labelled slider. Round 106: `snap` pulls a dragged value onto set values within `snap.within` (a rotation slider has 361
 * steps in under 300 px, so the mouse can jump over 0°); `exact` shows the value as a number field to type an exact value;
 * `reset` adds a button that puts the value back.
 */
export function Slider({ label, value, min, max, step = 1, unit = '', onChange, snap, exact = false, reset }: {
  label: string; value: number; min: number; max: number; step?: number; unit?: string; onChange: (v: number) => void
  snap?: { to: number[]; within: number }; exact?: boolean; reset?: number
}) {
  const [draft, setDraft] = useState<number | null>(null) // the value under the knob while it is dragged
  useEffect(() => { setDraft(null) }, [value])
  const snapFn = snap ? (v: number) => snapValue(v, snap.to, snap.within) : undefined
  const put = (v: number) => onChange(Math.min(max, Math.max(min, Math.round(v / step) * step)))
  return (
    <div className={ed.label}>
      <span className="flex items-center justify-between gap-2">
        <span>{label}</span>
        <span className="flex items-center gap-1">
          {reset !== undefined && value !== reset && (
            <button type="button" className="rounded-md border border-line px-1.5 py-0.5 text-[10px] text-muted hover:border-preview hover:text-ink" aria-label={`${label}: back to ${reset}${unit}`} title={`Back to ${reset}${unit}`} onClick={() => put(reset)}>{reset}{unit}</button>
          )}
          {exact ? (
            <NumberBox label={label} value={value} shown={draft ?? undefined} min={min} max={max} step={step} decimals={decimalsOf(step)} unit={unit} onChange={(v) => onChange(Math.min(max, Math.max(min, v)))} />
          ) : <span className="tabular-nums text-ink">{value}{unit}</span>}
        </span>
      </span>
      <RangeInput aria-label={label} min={min} max={max} step={step} value={value} snap={snapFn} onDraft={setDraft} onChange={(e) => onChange(Number(e.target.value))} />
    </div>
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
