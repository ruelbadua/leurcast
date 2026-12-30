import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronDown, ChevronRight, ChevronUp, MoreHorizontal } from 'lucide-react'
import { FloatingMenu, MenuDivider, MenuIcon, MenuLabel, menuDanger, menuItem, type MenuAnchor } from './FloatingMenu'
import { updateUi, useUi } from './uiPrefs'

/** A small, even toolbar button: icon and a short word. */
export const toolBtn = 'flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-line bg-raised/60 px-2.5 text-xs font-medium text-ink transition-colors hover:border-muted hover:bg-raised disabled:opacity-40 disabled:hover:border-line disabled:hover:bg-raised/60'

export interface MoreItem { label: string; icon: ReactNode; run: () => void; danger?: boolean; disabled?: boolean; hint?: string; /** `data-<mark>` on the line */ mark?: string }

/** "⋯": the actions you need less often, in a menu under the button. A dangerous one (Delete) sits last, after a line. */
export function MoreMenu({ items, label = 'More actions', title = label, heading, className, mark, children }: { items: MoreItem[]; label?: string; title?: string; heading?: string; className?: string; mark?: string; /** the button's face, instead of ⋯ */ children?: ReactNode }) {
  const [anchor, setAnchor] = useState<MenuAnchor | null>(null)
  const safe = items.filter((i) => !i.danger), danger = items.filter((i) => i.danger)
  const line = (i: MoreItem) => (
    <button key={i.label} role="menuitem" {...(i.mark ? { [`data-${i.mark}`]: true } : {})} disabled={i.disabled} title={i.hint} className={`${menuItem} ${i.danger ? menuDanger : ''}`} onClick={() => { setAnchor(null); i.run() }}>
      <MenuIcon tone={i.danger ? 'danger' : 'muted'}>{i.icon}</MenuIcon> {i.label}
    </button>
  )
  return (
    <>
      <button aria-label={label} title={title} aria-haspopup="menu" aria-expanded={!!anchor} {...(mark ? { [`data-${mark}`]: true } : {})} className={className ?? `${toolBtn} w-8 justify-center px-0`}
        onClick={(e) => setAnchor(anchor ? null : { rect: e.currentTarget.getBoundingClientRect() })}>{children ?? <MoreHorizontal size={16} aria-hidden />}</button>
      {anchor && (
        <FloatingMenu anchor={anchor} below onClose={() => setAnchor(null)} label={label} width={230}>
          {heading && <MenuLabel>{heading}</MenuLabel>}
          {safe.map(line)}
          {danger.length > 0 && safe.length > 0 && <MenuDivider />}
          {danger.map(line)}
        </FloatingMenu>
      )}
    </>
  )
}

/**
 * The top of a service or presentation: its name as a large title you can type into, the details under it (date, event, kind…),
 * a few everyday actions on the right, and ⋯ for the rest. The chevron folds it to one slim line (remembered), leaving more room
 * for the slides. `now`: what is open inside it (the item of a service), after the name: "Sunday service › Song". `tight`: with very little
 * room the actions leave the row, and these stand in ⋯ instead.
 */
export function WorkHeader({ title, sub, hint, onTitle, readOnly, placeholder, badge, now, details, actions, tight, more }: {
  title: string; /** small words after a title that is not typed here (a song's author) */ sub?: string; hint?: string; onTitle?: (v: string) => void; readOnly?: boolean; placeholder: string; badge?: ReactNode; now?: ReactNode; details?: ReactNode; actions?: ReactNode; tight?: MoreItem[]; more: MoreItem[]
}) {
  const compact = useUi().compactHeader || !details // without details it is always one line
  const [draft, setDraft] = useState<string | null>(null)
  // Narrow (a wide list, a big interface scale): the buttons show only their icons, so the title keeps its room.
  const box = useRef<HTMLElement>(null)
  const [width, setWidth] = useState(9999)
  const narrow = width < (now || sub ? 900 : 760), tiny = !!tight && width < 470
  useEffect(() => {
    const el = box.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const commit = () => { const v = (draft ?? '').trim(); if (draft !== null && v && v !== title) onTitle?.(v); setDraft(null) }
  return (
    <header ref={box} data-narrow={narrow || undefined} className={`work-header flex flex-col rounded-2xl border border-line bg-panel/60 transition-[padding] ${compact ? 'gap-0 px-3 py-1.5' : 'gap-2 px-4 py-3'}`}>
      <div className="flex min-w-0 items-center gap-2">
        {!onTitle ? <h2 className="flex min-w-0 flex-1 items-baseline gap-2 px-1.5 py-0.5 text-[16px] font-semibold tracking-tight text-ink" title={[title || placeholder, sub, hint].filter(Boolean).join('\n')}><span className="truncate">{title || placeholder}</span>{sub && <span className="min-w-0 shrink-[3] truncate text-xs font-normal tracking-normal text-muted">{sub}</span>}</h2> : <input value={draft ?? title} title={hint} readOnly={readOnly} maxLength={120} aria-label={placeholder} placeholder={placeholder} spellCheck={false}
          onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') { setDraft(null); (e.target as HTMLInputElement).blur() } }}
          className={`truncate ${now ? 'min-w-[90px] max-w-[45%] shrink field-sizing-content' : 'min-w-[140px] flex-1'} rounded-lg border border-transparent bg-transparent px-1.5 font-semibold tracking-tight text-ink outline-hidden transition-colors hover:border-line focus:border-preview focus:bg-base ${compact ? 'py-0.5 text-[16px]' : 'py-1 text-xl'}`} />}
        {badge}
        {now && <><ChevronRight size={15} aria-hidden className="shrink-0 text-muted rtl:rotate-180" /><div className="min-w-0 flex-auto">{now}</div></>}
        <div className="flex shrink-0 items-center gap-1.5">
          {!tiny && actions}
          {(more.length > 0 || tiny) && <MoreMenu items={tiny ? [...tight, ...more] : more} />}
          {details && <button aria-label={compact ? 'Show the details' : 'Fold the details to one line'} title={compact ? 'Show the details' : 'Fold to one line for more room'} aria-expanded={!compact}
            onClick={() => updateUi((u) => ({ ...u, compactHeader: !u.compactHeader }), 0)} className={`${toolBtn} w-8 justify-center px-0`}>{compact ? <ChevronDown size={16} aria-hidden /> : <ChevronUp size={16} aria-hidden />}</button>}
        </div>
      </div>
      {!compact && details && <div className="header-details flex flex-wrap items-center gap-2 px-1.5 text-xs text-muted">{details}</div>}
    </header>
  )
}

/** A small labelled field in the header's details line (date, event, kind). */
export const detailField = 'h-8 rounded-lg border border-line bg-base/60 px-2.5 text-xs text-ink outline-hidden transition-colors hover:border-muted focus:border-preview'
