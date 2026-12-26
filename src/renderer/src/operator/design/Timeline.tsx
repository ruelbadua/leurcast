import { useState } from 'react'
import { ArrowDownNarrowWide, Eye, EyeOff, Lock, Play, Rows3, Unlock, X } from 'lucide-react'
import { MAX_ANIM_DELAY_MS, MAX_ANIM_DURATION_MS, maxBuildStep, stepDurationMs, type ElementAnimation } from '@shared/animation'
import { elementLabel, withGroups, type AnimPart } from '@shared/slideEdit'
import type { SlideElement } from '@shared/types'
import { usePresentations } from '../presentationStore'
import * as C from './designCommands'
import { useDesignUi } from './designUi'
import { LayerIcon } from './panels'
import { leaveTrial } from './tryout'
import { IconBtn } from './ui'

/** One effect of an object: -1 is its first one, others are places in `then`. */
interface BarOf { index: number; kind: 'enter' | 'exit' | 'emphasis' | 'move'; name: string; step: number; delayMs: number; durationMs: number }
const barsOf = (a: ElementAnimation | null | undefined): BarOf[] => !a ? [] : [
  ...(a.type === 'none' ? [] : [{ index: -1, kind: a.exit ? 'exit' as const : 'enter' as const, name: a.type, step: a.step ?? 0, delayMs: a.delayMs, durationMs: a.durationMs }]),
  ...(a.then ?? []).map((f, index) => ({ index, kind: f.kind, name: f.type, step: f.step, delayMs: f.delayMs, durationMs: f.durationMs }))
]
const timed = (a: ElementAnimation, index: number, delayMs: number, durationMs: number): ElementAnimation => index < 0 ? { ...a, delayMs, durationMs } : { ...a, then: a.then!.map((f, i) => (i === index ? { ...f, delayMs, durationMs } : f)) }
const COLOR: Record<BarOf['kind'], string> = { enter: '#19a974', exit: '#d9534f', emphasis: '#d99a1c', move: '#4f8fe6' }
const WHAT: Record<BarOf['kind'], string> = { enter: 'Arrives', exit: 'Leaves', emphasis: 'Attention', move: 'Moves' }

/** All objects and when each effect starts and ends: drag a bar to start it later, its right end to make it longer. */
export function Timeline() {
  const P = usePresentations(), ui = useDesignUi(), n = C.now()
  const [step, setStep] = useState(0)
  const [drag, setDrag] = useState<{ id: string; index: number; edge: boolean; x: number; d: number; t: number; nd: number; nt: number; perMs: number } | null>(null)
  if (!n || !P.pres) return null
  const els = n.slide.elements, steps = maxBuildStep(els), at = Math.min(step, steps)
  const total = Math.max(3000, Math.ceil((stepDurationMs(els, at) + 700) / 1000) * 1000)
  const move = (e: React.PointerEvent): void => {
    if (!drag) return
    const ms = Math.round(((e.clientX - drag.x) * drag.perMs) / 50) * 50
    setDrag(drag.edge ? { ...drag, nt: Math.min(MAX_ANIM_DURATION_MS, Math.max(50, drag.t + ms)) } : { ...drag, nd: Math.min(MAX_ANIM_DELAY_MS, Math.max(0, drag.d + ms)) })
  }
  /** The changed effect plays once on the slide, as it is now. */
  const show = (id: string, index: number): void => {
    const a = C.now()?.slide.elements.find((x) => x.id === id)?.animation, f = a?.then?.[index]
    if (f) ui.playEffect(f.kind, { [id]: f as AnimPart }, true)
    else if (a && index < 0) ui.playEffect(a.exit ? 'exit' : 'enter', { [id]: { type: a.exit ? 'fade' : a.type, step: 0, delayMs: a.delayMs, durationMs: a.durationMs, ease: a.ease } }, true)
  }
  const end = (): void => {
    if (drag && (drag.nd !== drag.d || drag.nt !== drag.t)) { C.edit((all) => all.map((x) => (x.id === drag.id && x.animation ? { ...x, animation: timed(x.animation, drag.index, drag.nd, drag.nt) } : x))); show(drag.id, drag.index) }
    setDrag(null)
  }
  /** All entrances of this click: together, or each after the one before (in the order they start now). */
  const arrange = (chain: boolean): void => {
    const list = els.flatMap((e) => barsOf(e.animation).filter((b) => b.step === at && b.kind === 'enter' && b.index === -1).map((b) => ({ e, b }))).sort((a, b) => a.b.delayMs - b.b.delayMs || a.e.y - b.e.y)
    let t = 0
    const when = new Map(list.map(({ e, b }) => { const d = chain ? Math.min(MAX_ANIM_DELAY_MS, t) : 0; t += b.durationMs; return [e.id, d] }))
    C.edit((all) => all.map((x) => (when.has(x.id) && x.animation ? { ...x, animation: { ...x.animation, delayMs: when.get(x.id)! } } : x)))
  }
  return (
    <section aria-label="Timeline" data-timeline className="flex max-h-[34vh] shrink-0 flex-col border-t border-line bg-panel text-xs">
      <div className="flex flex-wrap items-center gap-1 px-3 py-1.5">
        <b className="mr-2 font-semibold text-ink">Timeline</b>
        <div role="tablist" aria-label="Click" className="flex flex-wrap gap-1">{Array.from({ length: steps + 1 }, (_, i) => <button key={i} role="tab" type="button" aria-selected={at === i} onClick={() => setStep(i)} className="rounded-lg px-2.5 py-1 text-muted hover:text-ink aria-selected:bg-preview/20 aria-selected:text-ink">{i === 0 ? 'Automatic' : `Click ${i}`}</button>)}</div>
        <span className="ml-auto flex items-center gap-1">
          <IconBtn label="All together" hint="Entrances start together" onClick={() => arrange(false)}><Rows3 size={15} /></IconBtn>
          <IconBtn label="One after another" hint="Entrances one after another" onClick={() => arrange(true)}><ArrowDownNarrowWide size={15} /></IconBtn>
          <IconBtn label="Play the slide" onClick={() => ui.playSlide()}><Play size={15} /></IconBtn>
          <IconBtn label="Close the timeline" onClick={() => ui.toggle('timeline', false)}><X size={15} /></IconBtn>
        </span>
      </div>
      <div className="min-h-0 overflow-y-auto overflow-x-hidden border-t border-line">
        <div className="sticky top-0 z-10 grid grid-cols-[210px_1fr] bg-panel text-[10px] text-muted">
          <span className="border-b border-r border-line" /><div className="relative mr-3 h-5 border-b border-line">{Array.from({ length: total / 1000 + 1 }, (_, i) => <span key={i} className="absolute top-0.5 -translate-x-1/2 first:translate-x-0" style={{ left: `${(i * 100000) / total}%` }}>{i}s</span>)}</div>
        </div>
        {els.length === 0 && <p className="p-3 text-muted">This slide has no objects yet.</p>}
        {[...els].reverse().map((e) => <Row key={e.id} e={e} on={P.selectedIds.includes(e.id)} pick={() => { if (!e.hidden) P.selectElements(withGroups(els, [e.id])) }}>
          <div className="relative mr-3 h-8" style={{ backgroundImage: 'linear-gradient(to right, rgb(var(--c-line)) 1px, transparent 1px)', backgroundSize: `${100000 / total}% 100%` }}>
            {barsOf(e.animation).filter((b) => b.step === at).map((b) => {
              const mine = drag && drag.id === e.id && drag.index === b.index, d = mine ? drag.nd : b.delayMs, t = mine ? drag.nt : b.durationMs
              const down = (ev: React.PointerEvent, edge: boolean): void => {
                if (n.ro || e.locked || ev.button !== 0) return
                ev.stopPropagation(); (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId)
                leaveTrial(); P.selectElements([e.id])
                setDrag({ id: e.id, index: b.index, edge, x: ev.clientX, d: b.delayMs, t: b.durationMs, nd: b.delayMs, nt: b.durationMs, perMs: total / Math.max(1, (ev.currentTarget as HTMLElement).closest<HTMLElement>('[data-lane]')!.getBoundingClientRect().width) })
              }
              return (
                <div key={b.index} data-lane className="pointer-events-none absolute inset-0">
                  <div role="slider" tabIndex={0} data-bar={b.kind} aria-label={`${elementLabel(e)}: ${WHAT[b.kind].toLowerCase()}, starts at ${d} ms, takes ${t} ms`} aria-valuenow={d} aria-valuemin={0} aria-valuemax={MAX_ANIM_DELAY_MS} title={`${WHAT[b.kind]} (${b.name}): starts ${(d / 1000).toFixed(2)} s, takes ${(t / 1000).toFixed(2)} s`}
                    onPointerDown={(ev) => down(ev, false)} onPointerMove={move} onPointerUp={end} onPointerCancel={() => setDrag(null)} onDoubleClick={() => { ui.setPhase(b.kind); ui.setTab('animate') }}
                    onKeyDown={(ev) => { const s = ev.key === 'ArrowRight' ? 50 : ev.key === 'ArrowLeft' ? -50 : 0; if (!s || n.ro || e.locked) return; ev.preventDefault(); ev.stopPropagation(); C.edit((all) => all.map((x) => (x.id === e.id && x.animation ? { ...x, animation: ev.shiftKey ? timed(x.animation, b.index, b.delayMs, Math.min(MAX_ANIM_DURATION_MS, Math.max(50, b.durationMs + s))) : timed(x.animation, b.index, Math.min(MAX_ANIM_DELAY_MS, Math.max(0, b.delayMs + s)), b.durationMs) } : x)), `bar:${e.id}`); show(e.id, b.index) }}
                    className="pointer-events-auto absolute top-1 h-6 min-w-2 cursor-grab overflow-hidden rounded-md px-1.5 text-[10px] font-semibold leading-6 text-white" style={{ left: `${(d * 100) / total}%`, width: `${Math.max(0.5, (t * 100) / total)}%`, background: COLOR[b.kind], touchAction: 'none' }}>
                    <span className="pointer-events-none whitespace-nowrap">{WHAT[b.kind]}</span>
                    <span aria-hidden onPointerDown={(ev) => down(ev, true)} onPointerMove={move} onPointerUp={end} className="absolute inset-y-0 right-0 w-2 cursor-ew-resize bg-black/25" />
                  </div>
                </div>
              )
            })}
          </div>
        </Row>)}
      </div>
    </section>
  )
}
function Row({ e, on, pick, children }: { e: SlideElement; on: boolean; pick: () => void; children: React.ReactNode }) {
  return (
    <div className={`grid grid-cols-[210px_1fr] border-b border-line/60 ${on ? 'bg-preview/10' : ''}`}>
      <div className="flex min-w-0 items-center gap-1 border-r border-line pl-3 pr-1">
        <button type="button" onClick={pick} className={`flex min-w-0 flex-1 items-center gap-1.5 text-left ${e.hidden ? 'text-muted line-through' : 'text-ink'}`}><LayerIcon e={e} /><span className="truncate">{elementLabel(e)}</span></button>
        <button type="button" aria-label={`${e.locked ? 'Unlock' : 'Lock'} ${elementLabel(e)}`} title={e.locked ? 'Unlock' : 'Lock'} onClick={() => C.lock([e.id])} className={`rounded-md p-1 ${e.locked ? 'text-warn' : 'text-muted'} hover:text-ink`}>{e.locked ? <Lock size={12} /> : <Unlock size={12} />}</button>
        <button type="button" aria-label={`${e.hidden ? 'Show' : 'Hide'} ${elementLabel(e)}`} title={e.hidden ? 'Show' : 'Hide'} onClick={() => C.hide([e.id])} className={`rounded-md p-1 ${e.hidden ? 'text-warn' : 'text-muted'} hover:text-ink`}>{e.hidden ? <EyeOff size={12} /> : <Eye size={12} />}</button>
      </div>
      {children}
    </div>
  )
}
