import { useContext, useRef, type ReactNode } from 'react'
import { ChevronDown, CopyCheck, ImageIcon, Layers } from 'lucide-react'
import { AddRowFit } from './AddContentBar'
import { useFit } from './useFit'
import { MoreMenu, type MoreItem } from './WorkHeader'

const base = 'flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border bg-raised px-2.5 text-xs text-ink hover:border-muted disabled:opacity-45'

/** The number of picked slides, on a button. */
const Count = ({ n }: { n: number }) => (n > 0 ? <span data-picked-count aria-label={`${n} picked`} className="grid h-4 min-w-4 place-items-center rounded-full bg-preview px-1 text-[10px] font-bold tabular-nums text-onaccent">{n}</span> : null)

/**
 * "Background…" for the picked slides, or the selected one: the same button on the tools row of a service, a presentation and a song.
 * How many slides are picked stands on it.
 */
export function BackgroundButton({ picked, targets, run }: { picked: number; targets: number; run: () => void }) {
  const fit = useContext(AddRowFit)
  return (
    <button className={`${base} border-line`} data-slides-bg disabled={targets === 0} aria-label="Background…" onClick={run}
      title={`Background: one picture, video or motion loop for ${picked > 0 ? `the ${picked} picked slide${picked === 1 ? '' : 's'}` : 'the selected slide. Ctrl+Click or Shift+Click slides to pick several'}`}>
      <ImageIcon size={14} aria-hidden />{fit < 2 && <span>Background…</span>}<Count n={picked} />
    </button>
  )
}

/** Round 231: the tools for the slides of a presentation or a song: Pick several, Background… and one menu with the rest. */
export function SlideTools({ many, onMany, picked, targets, background, items }: { many: boolean; onMany: () => void; picked: number; targets: number; background: () => void; items: MoreItem[] }) {
  const fit = useContext(AddRowFit)
  return (
    <>
      <button className={`${base} ${many ? 'border-preview text-preview' : 'border-line'}`} aria-pressed={many} aria-label="Pick several" data-pick-several onClick={onMany}
        title={many ? 'Press every slide that you want. Press this again, or Esc, to stop' : 'Pick several: every press picks a slide, so no keyboard is needed (or hold Ctrl and click)'}><CopyCheck size={14} aria-hidden />{fit < 2 && <span>Pick several</span>}</button>
      <BackgroundButton picked={picked} targets={targets} run={background} />
      <MoreMenu items={items} label="Slides" title={picked > 1 ? `More for the ${picked} picked slides` : 'More for the slides'} heading={picked > 1 ? `${picked} slides picked` : undefined} className={`${base} border-line`} mark="slides-menu">
        <Layers size={14} aria-hidden />{fit < 2 && <span>Slides</span>}<ChevronDown size={13} aria-hidden />
      </MoreMenu>
    </>
  )
}

/** A tools row without the Add buttons (a song). `fit` as in AddRowFit, but 4 is the last step before it wraps. */
export function ToolsRow({ children }: { children: ReactNode }) {
  const row = useRef<HTMLDivElement>(null)
  const fit = useFit(row, 5)
  return (
    <AddRowFit.Provider value={fit}>
      <div ref={row} data-tools-row data-fit={fit} className={`flex items-center gap-2 ${fit >= 5 ? 'flex-wrap' : 'flex-nowrap'}`}>{children}</div>
    </AddRowFit.Provider>
  )
}
