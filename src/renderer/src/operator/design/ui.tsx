import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ChevronDown } from 'lucide-react'
import { PALETTES } from '@shared/slideEdit'
import { pageZoom } from '../FloatingMenu'

/** Small parts the slide designer is built of (Round 179), in the app's own colours, so they follow every theme. */
export const tool = 'grid h-8 min-w-8 shrink-0 place-items-center rounded-lg px-1.5 text-ink hover:bg-raised disabled:opacity-40 aria-pressed:bg-preview/20 aria-pressed:text-preview'
/** The same with words beside (or in place of) the icon. */
export const toolText = 'inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs text-ink hover:bg-raised disabled:opacity-40 aria-pressed:bg-preview/20 aria-pressed:text-preview'
export const glass = 'rounded-2xl border border-line bg-panel/90 shadow-pop backdrop-blur-md'
export const card = 'overflow-hidden rounded-xl border border-line bg-raised text-left transition-[border-color,transform] hover:border-preview focus-visible:border-preview'

export function IconBtn({ label, hint, on, children, onClick, disabled, className = '', ...rest }: { label: string; hint?: string; on?: boolean; children: ReactNode; onClick?: () => void; disabled?: boolean; className?: string } & Record<`data-${string}`, string | undefined>) {
  return <button type="button" aria-label={label} title={hint ?? label} aria-pressed={on} disabled={disabled} onClick={onClick} className={`${tool} ${className}`} {...rest}>{children}</button>
}
export const Bar = () => <span aria-hidden className="mx-0.5 h-5 w-px shrink-0 bg-line" />

/** A button that opens a small floating panel under (or over) itself. Escape or a click elsewhere closes it. */
export function Pop({ label, button, children, width = 260, className = tool, on, disabled, hint }: { label: string; button: ReactNode; children: ReactNode | ((close: () => void) => ReactNode); width?: number; className?: string; on?: boolean; disabled?: boolean; hint?: string }) {
  const [open, setOpen] = useState(false)
  const [at, setAt] = useState<CSSProperties | null>(null)
  const btn = useRef<HTMLButtonElement>(null), box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) { setAt(null); return }
    const place = (): void => {
      const r = btn.current?.getBoundingClientRect(), b = box.current
      if (!r || !b) return
      const z = pageZoom(), W = b.offsetWidth * z, H = Math.min(b.scrollHeight * z, window.innerHeight * 0.7), below = r.bottom + 8 + H < window.innerHeight || r.top < window.innerHeight / 2
      setAt({ left: Math.max(8, Math.min(r.left + r.width / 2 - W / 2, window.innerWidth - W - 8)) / z, ...(below ? { top: (r.bottom + 8) / z } : { bottom: (window.innerHeight - r.top + 8) / z }), maxHeight: `${(below ? window.innerHeight - r.bottom - 16 : r.top - 16) / z}px` })
    }
    place()
    const away = (e: PointerEvent): void => { const t = e.target as Element; if (!box.current?.contains(t) && !btn.current?.contains(t) && !t.closest('[role=dialog][data-over], [role=listbox]')) setOpen(false) }
    const esc = (e: KeyboardEvent): void => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); setOpen(false); btn.current?.focus() } }
    document.addEventListener('pointerdown', away, true); document.addEventListener('keydown', esc, true); window.addEventListener('resize', place)
    return () => { document.removeEventListener('pointerdown', away, true); document.removeEventListener('keydown', esc, true); window.removeEventListener('resize', place) }
  }, [open])
  return (
    <>
      <button ref={btn} type="button" aria-label={label} title={hint ?? label} aria-haspopup="dialog" aria-expanded={open} aria-pressed={on} disabled={disabled} onClick={() => setOpen(!open)} className={`${className} ${open ? 'bg-raised' : ''}`}>{button}</button>
      {open && createPortal(
        <div ref={box} role="group" aria-label={label} data-design-pop className="pop-in fixed z-[70] flex flex-col gap-3 overflow-y-auto rounded-2xl border border-line bg-panel/95 p-3.5 text-xs text-muted shadow-pop backdrop-blur-md" style={{ width, visibility: at ? 'visible' : 'hidden', ...at }}>
          {typeof children === 'function' ? children(() => setOpen(false)) : children}
        </div>, document.body)}
    </>
  )
}

/** A part of the properties panel that folds, and remembers whether it was open. */
export function Section({ id, title, children, open: first = true, extra }: { id: string; title: string; children: ReactNode; open?: boolean; extra?: ReactNode }) {
  const key = `leurcast.designSection.${id}`
  const [open, setOpen] = useState(() => { try { const v = localStorage.getItem(key); return v === null ? first : v === '1' } catch { return first } })
  const flip = (): void => { setOpen(!open); try { localStorage.setItem(key, open ? '0' : '1') } catch { /* not remembered */ } }
  return (
    <section className="border-b border-line pb-3 last:border-0" data-section={id}>
      <div className="flex items-center gap-1">
        <button type="button" aria-expanded={open} onClick={flip} className="flex flex-1 items-center gap-1.5 py-2 text-left text-xs font-semibold text-ink"><ChevronDown size={14} aria-hidden className={`text-muted transition-transform ${open ? '' : '-rotate-90'}`} />{title}</button>
        {extra}
      </div>
      {open && <div className="flex flex-col gap-3 pt-1">{children}</div>}
    </section>
  )
}

const SWATCHES = ['#ffffff', '#000000', ...new Set(PALETTES.flatMap((p) => [p.accent, p.bg2]))].slice(0, 21)
/** A colour with ready ones to click and the full colour chooser. */
export function Colours({ label, value, onChange, used = [] }: { label: string; value: string; onChange: (c: string) => void; used?: string[] }) {
  const v = /^#[0-9a-f]{6}$/i.test(value) ? value : '#ffffff'
  const list = [...new Set([...used, ...SWATCHES])].slice(0, 23)
  return (
    <div className="flex flex-col gap-1.5" data-colours={label}>
      <span>{label}</span>
      <div className="grid grid-cols-8 gap-1.5">
        <label className="relative grid aspect-square cursor-pointer place-items-center overflow-hidden rounded-lg border border-line" title="Any colour" style={{ background: 'conic-gradient(red,yellow,lime,aqua,blue,magenta,red)' }}>
          <input type="color" aria-label={label} value={v} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
          <span aria-hidden className="h-3 w-3 rounded-full border border-black/40" style={{ background: v }} />
        </label>
        {list.map((c) => <button key={c} type="button" aria-label={`${label} ${c}`} title={c} aria-pressed={c.toLowerCase() === value.toLowerCase()} onClick={() => onChange(c)} className="aspect-square rounded-lg border border-line aria-pressed:ring-2 aria-pressed:ring-preview" style={{ background: c }} />)}
      </div>
    </div>
  )
}
/** The colour on a toolbar button. */
export const Dot = ({ c }: { c: string }) => <span aria-hidden className="h-4.5 w-4.5 rounded-full border border-line" style={{ background: c, height: 18, width: 18, boxShadow: 'inset 0 0 0 1px rgb(0 0 0 / .25)' }} />
