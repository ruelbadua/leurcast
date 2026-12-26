import { useRef } from 'react'
import { ArrowDown, ArrowDownLeft, ArrowDownRight, ArrowLeft, ArrowRight, ArrowUp, ArrowUpLeft, ArrowUpRight, Check, Play, RotateCcw, RotateCw, Trash2 } from 'lucide-react'
import { ANIM_EASES, clearAnimations, describeFollow, EFFECT_NAMES, ELEMENT_ANIMATIONS, EXIT_ANIMATIONS, MAX_ANIM_DELAY_MS, MAX_ANIM_DURATION_MS, maxBuildStep, REPEATABLE, TEXT_ENTRANCES, TRANSITIONS, withoutFollow, type AnimEase } from '@shared/animation'
import { ANIM_PRESETS, CLOSED_MOVES, DIRS, dirOf, MOVE_SHAPES, movePath, readMove, withDir, type AnimPart, type AnimParts, type AnimPhase, type Dir, type Move } from '@shared/slideEdit'
import type { SlideElement, TransitionType } from '@shared/types'
import { ed, Slider } from '../EditorShell'
import { MotionPanel } from '../MotionPanel'
import { usePresentations } from '../presentationStore'
import * as C from './designCommands'
import { useDesignUi } from './designUi'
import { applyTrial, cancelTrial, gapOf, ownPart, partsOf, removePart, spread, tryParts } from './tryout'

/** 'slide', 'fly' and 'wipe' are one choice each, with their direction below. */
const GROUPS: { name: string; types: string[] }[] = [
  { name: 'Simple', types: ['appear', 'fade', 'blur', 'zoom', 'pop', 'zoom-out', 'drift', 'shine-in'] },
  { name: 'With a direction', types: ['slide', 'fly', 'wipe'] },
  { name: 'Opens up', types: ['iris', 'split', 'diamond', 'stretch', 'unfold', 'grow-up'] },
  { name: 'Lively', types: ['bounce', 'drop', 'swing', 'stamp', 'dash', 'jelly-in', 'roll', 'spin-in'] },
  { name: 'In depth', types: ['flip', 'tilt-up', 'turn-over', 'whirl'] },
  { name: 'Words', types: ['typewriter', 'words', 'letters', 'words-fade'] }
]
const FAMILY: Record<string, { family: 'slide' | 'fly' | 'wipe'; dir: Dir; enter: string; exit: string }> = {
  slide: { family: 'slide', dir: 'up', enter: 'Slide in', exit: 'Slide out' }, fly: { family: 'fly', dir: 'left', enter: 'Fly in', exit: 'Fly out' }, wipe: { family: 'wipe', dir: 'right', enter: 'Wipe', exit: 'Wipe away' }
}
const ATTENTION: { name: string; types: string[] }[] = [
  { name: 'And back again', types: ['pulse', 'float', 'shake', 'teeter', 'flash', 'wave', 'boldflash', 'heartbeat', 'breathe', 'hop', 'tada', 'sway', 'nudge', 'shine', 'colours', 'turn'] },
  { name: 'Stays that way', types: ['grow', 'spin', 'transparency', 'darken', 'lighten', 'desaturate'] }
]
const IN_ATTENTION = ATTENTION.flatMap((g) => g.types)
const labelOf = (phase: AnimPhase, t: string): string => (phase === 'emphasis' ? EFFECT_NAMES[t] : FAMILY[t] ? FAMILY[t][phase === 'exit' ? 'exit' : 'enter'] : (phase === 'exit' ? EXIT_ANIMATIONS : ELEMENT_ANIMATIONS).find((x) => x.type === t)?.label.replace(/ \(.*\)$/, '')) ?? t
const DIR_ICON: Record<Dir, typeof ArrowUp> = { left: ArrowLeft, right: ArrowRight, up: ArrowUp, down: ArrowDown }
const WAYS: [number, string, typeof ArrowUp][] = [[0, 'Right', ArrowRight], [45, 'Down and right', ArrowDownRight], [90, 'Down', ArrowDown], [135, 'Down and left', ArrowDownLeft], [180, 'Left', ArrowLeft], [225, 'Up and left', ArrowUpLeft], [270, 'Up', ArrowUp], [315, 'Up and right', ArrowUpRight]]
const chip = 'rounded-lg border border-line bg-raised px-2 py-2 text-[11px] leading-tight text-ink hover:border-preview aria-checked:border-preview aria-checked:bg-preview/15 aria-checked:font-semibold'
const way = 'grid h-9 place-items-center rounded-lg border border-line bg-raised text-ink hover:border-preview aria-checked:border-preview aria-checked:bg-preview/15 aria-checked:text-preview'
const PHASES: [AnimPhase, string][] = [['enter', 'Arrive'], ['emphasis', 'Attention'], ['move', 'Move'], ['exit', 'Leave']]
/** A way out on step 0 leaves by itself, so it waits; on a click it goes at once. */
const LEAVE_AFTER = 3000

/**
 * How objects arrive, get attention, move and leave, and how the slide itself comes in. Pointing at an effect shows it on the picked
 * objects; choosing one keeps showing it with every change of its settings, until Apply puts it on the slide or Cancel lets it go.
 */
export function AnimatePanel() {
  const P = usePresentations(), ui = useDesignUi()
  const { phase, setPhase } = ui
  const n = C.now()
  if (!n || !P.pres) return null
  const { slide } = n, els = n.picked, el = els[els.length - 1]
  const playBtn = <button type="button" className={`${ed.primary} py-2.5 text-sm`} onClick={() => ui.playSlide()} data-play-slide><Play size={15} aria-hidden /> Play the slide</button>
  if (!el) {
    const steps = maxBuildStep(slide.elements), animated = slide.elements.some((e) => e.animation)
    return (
      <div className="flex flex-col gap-3 text-xs text-muted">
        {playBtn}
        <p>Pick objects to animate them, or give the whole slide a ready animation:</p>
        <div className="grid grid-cols-2 gap-2">{ANIM_PRESETS.map((a) => (
          <button key={a.id} type="button" data-anim-preset={a.id} disabled={slide.elements.length === 0} className="rounded-xl border border-line bg-raised px-2.5 py-2 text-left hover:border-preview disabled:opacity-45" onClick={() => { C.edit(a.make); ui.playSlide() }}><span className="block font-semibold text-ink">{a.name}</span><span className="text-[11px]">{a.hint}</span></button>
        ))}</div>
        {animated && <button type="button" className={ed.btn} onClick={() => C.edit(clearAnimations)}>Remove all animations of this slide</button>}
        {steps > 0 && <p>Next plays {steps} click{steps === 1 ? '' : 's'} on this slide before it moves on.</p>}
        <h3 className="border-t border-line pt-3 font-semibold text-ink">How the slide comes in</h3>
        <select aria-label="Slide transition" className={ed.field} value={slide.transition?.type ?? ''} onChange={(e) => { const v = e.target.value as TransitionType | ''; P.patchSlide(slide.id, { transition: v ? { type: v, durationMs: slide.transition?.durationMs ?? 700 } : null }); if (v) ui.playSlide(prev(P.pres!.slides.map((s) => s.id), slide.id)) }}>
          <option value="">As set for the app</option>{TRANSITIONS.map((t) => <option key={t.type} value={t.type}>{t.label}</option>)}
        </select>
        {slide.transition && slide.transition.type !== 'cut' && <Slider exact label="Takes" value={slide.transition.durationMs} min={100} max={3000} step={50} unit=" ms" onChange={(v) => P.patchSlide(slide.id, { transition: { ...slide.transition!, durationMs: v } })} />}
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className={ed.btn} onClick={() => ui.playSlide(prev(P.pres!.slides.map((s) => s.id), slide.id))}><Play size={13} aria-hidden /> Preview the change</button>
          <button type="button" className={ed.btn} onClick={() => { P.editSlides((s) => ({ ...s, transition: slide.transition ?? null })); ui.say('Every slide now comes in this way.') }}>Use on every slide</button>
        </div>
        <Seconds label="Go on by itself after" value={slide.advanceSec ?? null} onChange={(v) => P.patchSlide(slide.id, { advanceSec: v })} />
        <details className="rounded-xl border border-line p-2.5"><summary className="cursor-pointer text-ink">Motion of all words together</summary>
          <div className="pt-2.5"><MotionPanel value={slide.motion} onChange={(m) => { P.patchSlide(slide.id, { motion: m }); if (m?.in) ui.playSlide() }} onApplyAll={() => P.setAllMotion(slide.motion)} /></div>
        </details>
      </div>
    )
  }
  const free = els.filter((e) => !e.locked), ids = free.map((e) => e.id), lead = free[free.length - 1] ?? el
  const cur = ownPart(lead, phase), aspect = C.screenAspect()
  const trying = ui.trial?.slideId === slide.id ? ui.trial : null
  const fresh: Record<AnimPhase, Omit<AnimPart, 'type'>> = { enter: { step: 0, delayMs: 0, durationMs: 600 }, emphasis: { step: 0, delayMs: 0, durationMs: 1000 }, move: { step: 0, delayMs: 0, durationMs: 1500 }, exit: { step: 0, delayMs: LEAVE_AFTER, durationMs: 600 } }
  /** Every object keeps its own delay and settings; only the kind of effect changes. */
  const withType = (type: string): AnimParts => partsOf(els, phase, (own) => {
    const p: AnimPart = { ...(own ?? fresh[phase]), type: type as AnimPart['type'] }
    if (!REPEATABLE.includes(type as never)) delete p.repeat
    for (const [k, t] of [['turn', 'spin'], ['scale', 'grow'], ['opacity', 'transparency']] as const) if (type !== t) delete p[k]
    return p
  })
  const set = (p: Partial<AnimPart> | ((own: AnimPart) => Partial<AnimPart>), wait = false): void => tryParts(phase, partsOf(els, phase, (own) => own && { ...own, ...(typeof p === 'function' ? p(own) : p) }), wait)
  const chosen = cur ? dirOf(phase, cur.type) : null
  const typeOf = (t: string): string => (FAMILY[t] ? withDir(phase, FAMILY[t].family, chosen?.dir ?? FAMILY[t].dir) : t)
  const is = (t: string): boolean => !!cur && (FAMILY[t] ? chosen?.family === t : cur.type === t)
  const allowed = (t: string): boolean => FAMILY[t] ? true : phase === 'enter' ? els.some((e) => e.kind === 'text') || !TEXT_ENTRANCES.includes(t as never) : EXIT_ANIMATIONS.some((x) => x.type === t)
  const types = phase === 'move' ? [] : phase === 'emphasis' ? ATTENTION : GROUPS.map((g) => ({ ...g, types: g.types.filter(allowed) })).filter((g) => g.types.length)
  // Moves: the shape, the way and how far; a path drawn in PowerPoint has none of these, and keeps its own form until one is chosen.
  const move = phase === 'move' && cur ? readMove(cur, aspect) : null, plan: Move = move ?? { shape: 'straight', angle: 0, far: 30 }
  const moved = (m: Partial<Move>): AnimParts => partsOf(els, 'move', (own) => { const { path: _p, ...rest } = own ?? fresh.move; return { ...rest, type: 'move', ...movePath({ ...plan, ...m }, aspect) } })
  const then = lead.animation?.then ?? [], last = (kind: string): number => then.reduce((m, f, i) => (f.kind === kind ? i : m), -1)
  const shownAbove = [last('exit'), last('move'), ...(IN_ATTENTION.includes(then[last('emphasis')]?.type) ? [last('emphasis')] : [])]
  const others = then.map((f, i) => ({ f, i })).filter((x) => !shownAbove.includes(x.i))
  const lastStep = maxBuildStep(slide.elements)
  const gap = ids.length > 1 ? gapOf(free, phase) ?? 0 : 0
  const waits = cur ? Math.max(...free.map((e) => ownPart(e, phase)?.delayMs ?? 0)) : 0
  const replay = (): void => { const parts = partsOf(els, phase, (own) => own); ui.playEffect(phase, parts, true) }
  const hover = (parts: AnimParts) => ({ onMouseEnter: () => ui.playEffect(phase, parts), onClick: () => tryParts(phase, parts) })
  return (
    <div className="flex min-h-full flex-col gap-3 text-xs text-muted">
      {playBtn}
      <div role="tablist" aria-label="When" className="grid grid-cols-4 gap-1 rounded-xl border border-line bg-base p-1">
        {PHASES.map(([p, label]) => <button key={p} role="tab" type="button" aria-selected={phase === p} onClick={() => setPhase(p)} className="rounded-lg py-1.5 text-muted aria-selected:bg-raised aria-selected:font-semibold aria-selected:text-ink">{label}{ownPart(lead, p) ? ' •' : ''}</button>)}
      </div>
      {ids.length === 0 ? <p className="rounded-xl border border-line p-3">{els.length > 1 ? 'These objects are locked.' : 'This object is locked.'} Unlock {els.length > 1 ? 'them' : 'it'} to change the animation. <button type="button" className={`${ed.btn} mt-2`} onClick={() => C.lock()}>Unlock</button></p> : <>
      {els.length > 1 && <p>{ids.length} objects get the effect together. Each keeps its own delay.</p>}
      <div role="radiogroup" aria-label="Effect" className="flex flex-col gap-2">
        <button type="button" role="radio" aria-checked={!cur} data-effect="none" className={chip} onClick={() => removePart(phase, ids)}>None</button>
        {phase === 'move' && <div className="grid grid-cols-3 gap-1.5">{MOVE_SHAPES.map((m) => <button key={m.id} type="button" role="radio" data-move={m.id} aria-checked={move?.shape === m.id} className={chip} {...hover(moved({ shape: m.id }))}>{m.label}</button>)}</div>}
        {types.map((g) => <div key={g.name} className="flex flex-col gap-1.5"><span className="text-[11px]">{g.name}</span>
          <div className="grid grid-cols-3 gap-1.5">{g.types.map((t) => <button key={t} type="button" role="radio" data-effect={t} aria-checked={is(t)} className={chip} {...hover(withType(typeOf(t)))}>{labelOf(phase, t)}</button>)}</div></div>)}
      </div>
      {cur && <div className="flex flex-col gap-3 border-t border-line pt-3">
        {chosen && <div role="radiogroup" aria-label="Direction" className="flex flex-col gap-1"><span>Direction</span>
          <div className="grid grid-cols-4 gap-1.5">{DIRS.map((d) => { const I = DIR_ICON[d], name = `Moves ${d}`; return <button key={d} type="button" role="radio" data-dir={d} aria-checked={chosen.dir === d} aria-label={name} title={name} className={way} {...hover(withType(withDir(phase, chosen.family, d)))}><I size={16} aria-hidden /></button> })}</div></div>}
        {phase === 'move' && !move && <p>This path was drawn in PowerPoint. Choosing a shape above replaces it.</p>}
        {move && <div role="radiogroup" aria-label="Direction" className="flex flex-col gap-1"><span>Direction</span>
          <div className="grid grid-cols-4 gap-1.5">{WAYS.map(([a, name, I]) => <button key={a} type="button" role="radio" data-way={a} aria-checked={move.angle === a} aria-label={name} title={name} className={way} {...hover(moved({ angle: a }))}><I size={16} aria-hidden /></button>)}</div></div>}
        {move && <Slider exact label="Angle" value={move.angle} min={0} max={359} step={1} unit="°" onChange={(v) => tryParts('move', moved({ angle: v }))} />}
        {move && <Slider exact label={CLOSED_MOVES.includes(move.shape) ? 'How wide' : 'How far'} value={Math.round(move.far)} min={2} max={150} step={1} unit=" %" onChange={(v) => tryParts('move', moved({ far: v }))} />}
        {cur.type === 'grow' && <Slider exact label="Ends at" value={Math.round((cur.scale ?? 1.5) * 100)} min={10} max={400} step={5} unit=" %" onChange={(v) => set({ scale: v / 100 })} />}
        {cur.type === 'transparency' && <Slider exact label="Still shows" value={Math.round((cur.opacity ?? 0.5) * 100)} min={0} max={100} step={5} unit=" %" onChange={(v) => set({ opacity: v / 100 })} />}
        {cur.type === 'spin' && <div className="flex items-end gap-1.5"><div className="min-w-0 flex-1"><Slider exact label="Turns" value={Math.abs(cur.turn ?? 360)} min={15} max={1440} step={15} unit="°" onChange={(v) => set({ turn: (cur.turn ?? 360) < 0 ? -v : v })} /></div>
          {([[1, 'Clockwise', RotateCw], [-1, 'Anticlockwise', RotateCcw]] as const).map(([s, name, I]) => <button key={s} type="button" role="radio" aria-label={name} title={name} aria-checked={Math.sign(cur.turn ?? 360) === s} className={`${way} w-9`} onClick={() => set({ turn: Math.abs(cur.turn ?? 360) * s })}><I size={15} aria-hidden /></button>)}</div>}
        <label className={ed.label}>Starts
          <select className={ed.field} aria-label="Starts" value={cur.step} onChange={(e) => { const step = Number(e.target.value); set((own) => ({ step, ...(phase === 'exit' && step > 0 && own.step === 0 && own.delayMs === LEAVE_AFTER ? { delayMs: 0 } : phase === 'exit' && step === 0 && own.step > 0 && own.delayMs === 0 ? { delayMs: LEAVE_AFTER } : {}) })) }}>
            <option value={0}>By itself, when the slide goes live</option>
            {Array.from({ length: Math.min(60, Math.max(lastStep, cur.step) + 1) }, (_, i) => <option key={i + 1} value={i + 1}>{`On click ${i + 1} (Next)`}</option>)}
          </select>
        </label>
        <Slider exact label={phase === 'exit' && cur.step === 0 ? 'Leaves after' : 'Waits'} value={cur.delayMs} min={0} max={Math.max(5000, Math.min(MAX_ANIM_DELAY_MS, cur.delayMs))} step={50} unit=" ms" onChange={(v) => set((own) => ({ delayMs: Math.min(MAX_ANIM_DELAY_MS, Math.max(0, own.delayMs + v - cur.delayMs)) }), true)} />
        {cur.type !== 'appear' && <Slider exact label="Takes" value={cur.durationMs} min={50} max={MAX_ANIM_DURATION_MS} step={50} unit=" ms" onChange={(v) => set({ durationMs: v })} />}
        {(phase === 'move' ? move?.shape === 'straight' : phase !== 'emphasis' && cur.type !== 'appear') && <label className={ed.label}>Movement<select className={ed.field} value={cur.ease ?? 'smooth'} onChange={(e) => set({ ease: e.target.value === 'smooth' ? undefined : e.target.value as AnimEase })}>{ANIM_EASES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>}
        {phase === 'emphasis' && REPEATABLE.includes(cur.type as never) && <label className={ed.label}>Repeats<select className={ed.field} value={cur.repeat ?? 1} onChange={(e) => set({ repeat: Number(e.target.value) })}>{[1, 2, 3, 5, 10].map((x) => <option key={x} value={x}>{x === 1 ? 'Once' : `${x} times`}</option>)}<option value={0}>Until the slide leaves</option></select></label>}
        {ids.length > 1 && <Slider exact label="Each one later by" value={gap} min={0} max={Math.max(1500, gap)} step={50} unit=" ms" onChange={(v) => tryParts(phase, spread(free, partsOf(els, phase, (own) => own), v))} />}
      </div>}
      {others.length > 0 && <div className="flex flex-col gap-1.5 border-t border-line pt-3"><span className="font-semibold text-ink">Also on this object</span>
        {others.map(({ f, i }) => <div key={i} className="flex items-center gap-2 rounded-lg border border-line px-2 py-1"><span className="min-w-0 flex-1 truncate">{f.step ? `Click ${f.step}` : 'By itself'}: {describeFollow(f)}</span><button type="button" aria-label={`Remove ${describeFollow(f)}`} className="rounded p-1 hover:text-live" onClick={() => C.edit((all) => all.map((x) => (x.id === lead.id && x.animation ? { ...x, animation: withoutFollow(x.animation, i) } : x)))}><Trash2 size={13} /></button></div>)}
      </div>}
      </>}
      {(cur || trying) && ids.length > 0 && <div data-animate-bar className="sticky -bottom-5 -mx-4 -mb-5 mt-auto flex flex-col gap-2 border-t border-line bg-panel px-4 pb-4 pt-2.5">
        {trying && <p role="status" className="text-[11px]">Only a preview: the slide has it after you press Apply.</p>}
        <div className="flex flex-wrap gap-1.5">
          {cur && <button type="button" data-replay className={`${ed.btn} flex-1 justify-center`} title={waits >= 1000 ? `Shows it as set, after its wait of ${(waits / 1000).toFixed(1)} s` : 'Shows the effect again'} onClick={replay}><RotateCw size={13} aria-hidden /> Replay</button>}
          {trying && <button type="button" data-cancel-animation className={`${ed.btn} flex-1 justify-center`} onClick={cancelTrial}>Cancel</button>}
          {trying && <button type="button" data-apply-animation className={`${ed.primary} grow justify-center px-4`} onClick={() => applyTrial()}><Check size={14} aria-hidden /> Apply</button>}
        </div>
      </div>}
    </div>
  )
}

/** The way each picked object moves, drawn over the slide: from its middle to where its middle ends. Drag the end to aim it. */
export function MovePaths() {
  const n = C.now(), pull = useRef(false), svg = useRef<SVGSVGElement>(null), aspect = C.screenAspect()
  useDesignUi((s) => s.trial)
  if (!n) return null
  const list = n.picked.filter((e) => !e.hidden).map((e) => ({ e, p: ownPart(e, 'move') })).filter((x): x is { e: SlideElement; p: AnimPart } => !!x.p)
  const aim = (ev: React.PointerEvent, e: SlideElement, p: AnimPart): void => {
    const m = readMove(p, aspect), r = svg.current!.getBoundingClientRect()
    if (!pull.current || !m) return
    const x = ((ev.clientX - r.left) / r.width) * 100 - (e.x + e.w / 2), y = (((ev.clientY - r.top) / r.height) * 100 - (e.y + e.h / 2)) / aspect
    const next = movePath({ ...m, angle: (Math.round((Math.atan2(y, x) * 180) / Math.PI) + 360) % 360, far: Math.min(150, Math.max(2, Math.round(Math.hypot(x, y) * 10) / 10)) }, aspect)
    useDesignUi.setState({ trial: { slideId: n.slide.id, parts: { ...useDesignUi.getState().trial?.parts, move: { ...useDesignUi.getState().trial?.parts.move, ...partsOf(n.picked, 'move', (own) => { if (!own) return null; const { path: _p, ...rest } = own; return { ...rest, ...next } }) } } } })
  }
  return (
    <svg ref={svg} data-move-paths viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" style={{ zIndex: 16 }}>
      {list.map(({ e, p }) => {
        const cx = e.x + e.w / 2, cy = e.y + e.h / 2, pts = [[0, 0], ...(p.path ? Array.from({ length: p.path.length / 2 }, (_, i) => [p.path![i * 2], p.path![i * 2 + 1]]) : [[p.dx ?? 0, p.dy ?? 0]])].map(([x, y]) => [cx + x, cy + y])
        const m = readMove(p, aspect), k = m && CLOSED_MOVES.includes(m.shape) ? pts[4] : pts[pts.length - 1]
        const dot = (x: number, y: number, r: number, more: React.SVGProps<SVGEllipseElement>) => <ellipse cx={x} cy={y} rx={r} ry={r * aspect} vectorEffect="non-scaling-stroke" {...more} />
        return <g key={e.id}>
          <polyline points={pts.map((q) => q.join()).join(' ')} fill="none" stroke="#fff" strokeWidth={4} strokeOpacity={0.7} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
          <polyline points={pts.map((q) => q.join()).join(' ')} fill="none" stroke="#4f8fe6" strokeWidth={2} strokeDasharray="6 5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
          {dot(cx, cy, 0.5, { fill: '#19a974' })}
          {dot(k[0], k[1], 1, m && !e.locked ? { 'data-move-end': '', fill: '#4f8fe6', stroke: '#fff', strokeWidth: 2, style: { pointerEvents: 'auto', cursor: 'grab', touchAction: 'none' },
            onPointerDown: (ev) => { if (ev.button !== 0) return; ev.stopPropagation(); ev.currentTarget.setPointerCapture(ev.pointerId); pull.current = true },
            onPointerMove: (ev) => aim(ev, e, p),
            onPointerUp: () => { if (!pull.current) return; pull.current = false; const parts = partsOf(n.picked, 'move', (own) => own); useDesignUi.getState().playEffect('move', parts) },
            onPointerCancel: () => { pull.current = false } } as React.SVGProps<SVGEllipseElement> : { fill: '#4f8fe6' })}
        </g>
      })}
    </svg>
  )
}
const prev = (ids: string[], id: string): string | null => { const i = ids.indexOf(id); return ids[i > 0 ? i - 1 : ids.length > 1 ? 1 : 0] ?? null }

export function Seconds({ label, value, onChange }: { label: string; value: number | null; onChange: (v: number | null) => void }) {
  return (
    <label className="flex items-center justify-between gap-2 text-xs text-muted">{label}
      <span className="flex items-center gap-1.5"><input type="number" min={1} max={3600} value={value ?? ''} placeholder="Off" className={`${ed.field} w-20`} onChange={(e) => { const v = Math.round(Number(e.target.value)); onChange(e.target.value === '' || !(v >= 1) ? null : Math.min(3600, v)) }} /> s</span>
    </label>
  )
}
