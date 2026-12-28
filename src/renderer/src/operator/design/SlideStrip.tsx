import { liveSlideOf } from '@shared/slideElements'
import { TooLongMark, useLongBoxes } from '../TextFit'
import { halvePresSlide } from '@shared/presSlides'
import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Clipboard, Copy, CopyPlus, Film, SquareSplitVertical, Pencil, Plus, Star, Trash2 } from 'lucide-react'
import { copyElements } from '@shared/slideEdit'
import type { PresSlide } from '@shared/types'
import { confirmAsk } from '../confirm'
import { FloatingMenu, MenuDivider, menuDanger, MenuIcon, menuItem } from '../FloatingMenu'
import { usePresentations } from '../presentationStore'
import { askName } from '../prompt'
import { useOperator } from '../store'
import * as C from './designCommands'
import { useDesignUi } from './designUi'
import { SlideThumb } from './Thumb'

const SLIDE_TYPE = 'application/x-shepherd-slide'
/** Is the pointer over the left half of what it is dragged over? */
const half = (e: React.DragEvent): boolean => { const r = e.currentTarget.getBoundingClientRect(); return e.clientX < r.left + r.width / 2 }
let slideClip: PresSlide | null = null

/** All slides: a strip under the canvas, or (as a wall) in place of it. Drag to reorder, right-click for more. */
export function SlideStrip({ wall = false }: { wall?: boolean }) {
  const P = usePresentations(), pres = P.pres!
  const sel = useOperator((s) => s.selectedId), select = useOperator((s) => s.select)
  const live = useOperator((s) => s.live.current?.id)
  const [drag, setDrag] = useState<string | null>(null), [at, setAt] = useState<number | null>(null)
  const [menu, setMenu] = useState<{ x: number; y: number; id: string } | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const ro = pres.builtin
  useEffect(() => { box.current?.querySelector(`[data-strip-slide="${CSS.escape(sel ?? '')}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }) }, [sel, pres.slides.length])
  const go = (id: string): void => { if (id !== sel) { P.selectElements([]); useDesignUi.getState().setCrop(null); useDesignUi.getState().setEditing(null); select(id) } }
  const m = menu && pres.slides.find((s) => s.id === menu.id), mi = m ? pres.slides.indexOf(m) : -1
  const long = useLongBoxes(m ? liveSlideOf(pres, m) : null), halve = !!m && long.length > 0 && halvePresSlide(pres.slides, m.id, long, () => 'x') !== null
  const item = (label: string, icon: React.ReactNode, run: () => void, off = false, danger = false) => <button key={label} type="button" role="menuitem" disabled={off || ro} className={`${menuItem} ${danger ? menuDanger : ''}`} onClick={() => { setMenu(null); run() }}><MenuIcon tone={danger ? 'danger' : 'muted'}>{icon}</MenuIcon>{label}</button>
  return (
    <div ref={box} role="listbox" aria-label="Slides" aria-orientation={wall ? undefined : 'horizontal'} data-slide-strip className={wall ? 'grid min-h-0 flex-1 auto-rows-min grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-4 overflow-y-auto p-5' : 'flex shrink-0 items-center gap-2 overflow-x-auto border-t border-line bg-panel px-3 py-2'}
      onWheel={wall ? undefined : (e) => { if (!e.deltaX && e.currentTarget.scrollWidth > e.currentTarget.clientWidth) e.currentTarget.scrollLeft += e.deltaY }}
      onKeyDown={(e) => {
        const i = pres.slides.findIndex((s) => s.id === sel), d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
        if (d && pres.slides[i + d]) { e.preventDefault(); go(pres.slides[i + d].id); box.current?.querySelector<HTMLElement>(`[data-strip-slide="${CSS.escape(pres.slides[i + d].id)}"]`)?.focus() }
        if (e.key === 'Delete' && !ro && pres.slides.length > 1 && i >= 0) { e.preventDefault(); void ask(pres.slides[i]) }
      }}>
      {pres.slides.map((s, i) => (
        <div key={s.id} className={`relative shrink-0 ${drag === s.id ? 'opacity-40' : ''}`} style={wall ? undefined : { width: 118 }}
          onDragOver={(e) => { if (!e.dataTransfer.types.includes(SLIDE_TYPE)) return; e.preventDefault(); setAt(half(e) ? i : i + 1) }}
          onDrop={(e) => { e.preventDefault(); const id = e.dataTransfer.getData(SLIDE_TYPE), from = pres.slides.findIndex((x) => x.id === id), to0 = half(e) ? i : i + 1; if (from >= 0) { const to = to0 > from ? to0 - 1 : to0; if (to !== from) P.moveSlideTo(id, to) } setDrag(null); setAt(null) }}>
          {drag && at === i && <span aria-hidden className="absolute -left-1.5 bottom-0 top-0 w-1 rounded-sm bg-preview" />}
          {drag && at === i + 1 && i === pres.slides.length - 1 && <span aria-hidden className="absolute -right-1.5 bottom-0 top-0 w-1 rounded-sm bg-preview" />}
          <button type="button" role="option" aria-selected={sel === s.id} tabIndex={sel === s.id ? 0 : -1} data-strip-slide={s.id} aria-label={`Slide ${i + 1}: ${s.name}${live === s.id ? ' (on screen)' : ''}`} title={`${i + 1}. ${s.name}`} draggable={!ro}
            onClick={() => go(s.id)} onDoubleClick={() => useDesignUi.getState().setWall(false)} onContextMenu={(e) => { e.preventDefault(); go(s.id); setMenu({ x: e.clientX, y: e.clientY, id: s.id }) }}
            onDragStart={(e) => { e.dataTransfer.setData(SLIDE_TYPE, s.id); e.dataTransfer.effectAllowed = 'move'; setDrag(s.id) }} onDragEnd={() => { setDrag(null); setAt(null) }}
            className={`relative block w-full overflow-hidden rounded-lg border-2 bg-raised ${sel === s.id ? 'border-preview' : 'border-line hover:border-muted'}`} style={wall ? { contentVisibility: 'auto', containIntrinsicSize: '210px 118px' } : undefined}>
            <SlideThumb slide={s} pres={pres} />
            <span className="absolute bottom-0.5 left-0.5 rounded bg-black/70 px-1 text-[10px] font-semibold text-white">{i + 1}</span>
            {(s.transition || s.elements.some((e) => e.animation)) && <span className="absolute bottom-0.5 right-0.5 rounded bg-black/70 p-0.5 text-white" title="Has animations"><Film size={10} aria-hidden /></span>}
            <span className="absolute left-0.5 top-0.5 flex"><TooLongMark small slide={liveSlideOf(pres, s)} /></span>
            {live === s.id && <span className="absolute right-0.5 top-0.5 rounded bg-live px-1 text-[9px] font-bold text-white">LIVE</span>}
          </button>
          {wall && <span className="block truncate pt-1.5 text-xs text-ink">{s.name}</span>}
        </div>
      ))}
      {!ro && <button type="button" aria-label="New slide" title="New slide" onClick={() => P.addSlide('blank')} className={`grid shrink-0 place-items-center rounded-lg border-2 border-dashed border-line text-muted hover:border-preview hover:text-ink ${wall ? 'aspect-video' : 'h-[66px] w-14'}`}><Plus size={18} /></button>}
      {menu && m && (
        <FloatingMenu anchor={{ x: menu.x, y: menu.y }} onClose={() => setMenu(null)} label={`Slide ${mi + 1}`} width={230}>
          {item('Duplicate', <CopyPlus size={14} />, () => P.duplicateSlide(m.id))}
          {halve && item('Make two slides', <SquareSplitVertical size={14} />, () => { P.halveSlide(m.id, long) })}
          {item('Copy', <Copy size={14} />, () => { slideClip = m })}
          {item('Paste after', <Clipboard size={14} />, () => { const c = slideClip; if (!c) return; const id = C.uid(); P.addSlides([{ ...c, id, elements: copyElements(c.elements, C.uid, 0) }]); P.moveSlideTo(id, mi + 1); go(id) }, !slideClip)}
          {item('Rename…', <Pencil size={14} />, () => void askName({ title: 'Rename slide', label: 'Name', initial: m.name, confirm: 'Rename' }).then((v) => { if (v?.trim()) P.patchSlide(m.id, { name: v.trim().slice(0, 80) }) }))}
          {item('Save to My designs…', <Star size={14} />, () => void askName({ title: 'Save to My designs', label: 'Name', initial: m.name, confirm: 'Save' }).then((v) => { if (v?.trim()) void C.saveDesign(v.trim()) }))}
          <MenuDivider />
          {item('Move left', <ArrowLeft size={14} />, () => P.moveSlide(m.id, -1), mi === 0)}
          {item('Move right', <ArrowRight size={14} />, () => P.moveSlide(m.id, 1), mi === pres.slides.length - 1)}
          <MenuDivider />
          {item('Delete', <Trash2 size={14} />, () => void ask(m), pres.slides.length < 2, true)}
        </FloatingMenu>
      )}
    </div>
  )
}
const ask = async (s: PresSlide): Promise<void> => { if (await confirmAsk(`Delete the slide “${s.name}”?`)) usePresentations.getState().deleteSlide(s.id) }
