import { useState } from 'react'
import { Play, Trash2 } from 'lucide-react'
import { ANIM_EASES, clearAnimations, describeFollow, EFFECT_NAMES, ELEMENT_ANIMATIONS, EXIT_ANIMATIONS, MAX_ANIM_DELAY_MS, MAX_ANIM_DURATION_MS, maxBuildStep, REPEATABLE, TEXT_ENTRANCES, TRANSITIONS, withoutFollow, type AnimEase } from '@shared/animation'
import { ANIM_PRESETS, animateMany, animPart, type AnimPart, type AnimPhase } from '@shared/slideEdit'
import type { TransitionType } from '@shared/types'
import { ed, Slider } from '../EditorShell'
import { MotionPanel } from '../MotionPanel'
import { usePresentations } from '../presentationStore'
import * as C from './designCommands'
import { useDesignUi } from './designUi'

const GROUPS: { name: string; types: string[] }[] = [
  { name: 'Simple', types: ['appear', 'fade', 'blur', 'zoom', 'pop'] },
  { name: 'Slide and fly', types: ['slide-up', 'slide-down', 'slide-left', 'slide-right', 'fly-left', 'fly-right', 'fly-up', 'fly-down'] },
  { name: 'Lively', types: ['bounce', 'drop', 'flip', 'spin-in', 'swing', 'stretch'] },
  { name: 'Wipe', types: ['wipe-from-left', 'wipe-from-right', 'wipe-from-top', 'wipe-from-bottom'] },
  { name: 'Words', types: ['typewriter', 'words', 'letters'] }
]
const ATTENTION = ['pulse', 'float', 'shake', 'teeter', 'flash', 'wave', 'spin', 'grow', 'boldflash']
const labelOf = (phase: AnimPhase, t: string): string => (phase === 'emphasis' ? EFFECT_NAMES[t] : (phase === 'exit' ? EXIT_ANIMATIONS : ELEMENT_ANIMATIONS).find((x) => x.type === t)?.label.replace(/ \(.*\)$/, '').replace(/ (in |out )?(from|to) the /, ' $2 ').replace(/ edge$/, '')) ?? t
const chip = 'rounded-lg border border-line bg-raised px-2 py-2 text-[11px] leading-tight text-ink hover:border-preview aria-checked:border-preview aria-checked:bg-preview/15 aria-checked:font-semibold'

/** How objects arrive, get attention and leave, and how the slide itself comes in. Pointing at an effect shows it on the slide. */
export function AnimatePanel() {
  const P = usePresentations(), ui = useDesignUi()
  const [phase, setPhase] = useState<AnimPhase>('enter')
  const [gap, setGap] = useState(0)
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
  const ids = els.filter((e) => !e.locked).map((e) => e.id)
  const cur = animPart(el.animation, phase)
  const base = (type: string): AnimPart => ({ ...(cur ?? { step: 0, delayMs: phase === 'exit' ? 3000 : 0, durationMs: phase === 'emphasis' ? 1000 : 600 }), type: type as AnimPart['type'], ...(phase === 'emphasis' && !REPEATABLE.includes(type as never) ? { repeat: undefined } : {}) })
  const put = (p: AnimPart | null): void => C.edit((all) => animateMany(all, ids, phase, p, ids.length > 1 ? gap : 0), `anim:${phase}:${ids.join()}`)
  const set = (p: Partial<AnimPart>): void => { if (cur) put({ ...cur, ...p }) }
  const types = phase === 'emphasis' ? [{ name: '', types: ATTENTION }] : GROUPS.map((g) => ({ ...g, types: g.types.filter((t) => phase === 'enter' ? els.some((e) => e.kind === 'text') || !TEXT_ENTRANCES.includes(t as never) : EXIT_ANIMATIONS.some((x) => x.type === t)) })).filter((g) => g.types.length)
  const others = (el.animation?.then ?? []).filter((f) => f.kind === 'move' || f.kind === 'enter' || (f.kind === 'emphasis' && !ATTENTION.includes(f.type)))
  const lastStep = maxBuildStep(slide.elements)
  return (
    <div className="flex flex-col gap-3 text-xs text-muted" onMouseLeave={() => { if (ui.play?.effect) ui.stop() }}>
      {playBtn}
      <div role="tablist" aria-label="When" className="grid grid-cols-3 gap-1 rounded-xl border border-line bg-base p-1">
        {([['enter', 'Arrive'], ['emphasis', 'Attention'], ['exit', 'Leave']] as const).map(([p, label]) => <button key={p} role="tab" type="button" aria-selected={phase === p} onClick={() => setPhase(p)} className="rounded-lg py-1.5 text-muted aria-selected:bg-raised aria-selected:font-semibold aria-selected:text-ink">{label}{animPart(el.animation, p) ? ' •' : ''}</button>)}
      </div>
      {els.length > 1 && <p>{ids.length} objects get the effect together.</p>}
      <div role="radiogroup" aria-label="Effect" className="flex flex-col gap-2">
        <button type="button" role="radio" aria-checked={!cur} className={chip} onClick={() => put(null)}>None</button>
        {types.map((g) => <div key={g.name} className="flex flex-col gap-1.5">{g.name && <span className="text-[11px]">{g.name}</span>}
          <div className="grid grid-cols-3 gap-1.5">{g.types.map((t) => <button key={t} type="button" role="radio" data-effect={t} aria-checked={cur?.type === t} className={chip}
            onMouseEnter={() => ui.playEffect(ids, phase, base(t))} onClick={() => { put(base(t)); ui.playEffect(ids, phase, base(t)) }}>{labelOf(phase, t)}</button>)}</div></div>)}
      </div>
      {cur && <div className="flex flex-col gap-3 border-t border-line pt-3">
        <label className={ed.label}>Starts
          <select className={ed.field} aria-label="Starts" value={cur.step} onChange={(e) => set({ step: Number(e.target.value) })}>
            <option value={0}>By itself, when the slide goes live</option>
            {Array.from({ length: Math.min(60, Math.max(lastStep, cur.step) + 1) }, (_, i) => <option key={i + 1} value={i + 1}>{`On click ${i + 1} (Next)`}</option>)}
          </select>
        </label>
        <Slider exact label={phase === 'exit' && cur.step === 0 ? 'Leaves after' : 'Waits'} value={cur.delayMs} min={0} max={Math.max(5000, Math.min(MAX_ANIM_DELAY_MS, cur.delayMs))} step={50} unit=" ms" onChange={(v) => set({ delayMs: v })} />
        <Slider exact label="Takes" value={cur.durationMs} min={50} max={MAX_ANIM_DURATION_MS} step={50} unit=" ms" onChange={(v) => set({ durationMs: v })} />
        {phase !== 'emphasis' && cur.type !== 'appear' && <label className={ed.label}>Movement<select className={ed.field} value={cur.ease ?? 'smooth'} onChange={(e) => set({ ease: e.target.value === 'smooth' ? undefined : e.target.value as AnimEase })}>{ANIM_EASES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>}
        {phase === 'emphasis' && REPEATABLE.includes(cur.type as never) && <label className={ed.label}>Repeats<select className={ed.field} value={cur.repeat ?? 1} onChange={(e) => set({ repeat: Number(e.target.value) })}>{[1, 2, 3, 5, 10].map((x) => <option key={x} value={x}>{x === 1 ? 'Once' : `${x} times`}</option>)}<option value={0}>Until the slide leaves</option></select></label>}
        {ids.length > 1 && <Slider exact label="Each one later by" value={gap} min={0} max={1500} step={50} unit=" ms" onChange={(v) => { setGap(v); C.edit((all) => animateMany(all, ids, phase, cur, v), `gap:${ids.join()}`) }} />}
      </div>}
      {others.length > 0 && <div className="flex flex-col gap-1.5 border-t border-line pt-3"><span className="font-semibold text-ink">Also (from PowerPoint)</span>
        {others.map((f) => <div key={el.animation!.then!.indexOf(f)} className="flex items-center gap-2 rounded-lg border border-line px-2 py-1"><span className="min-w-0 flex-1 truncate">Click {f.step}: {describeFollow(f)}</span><button type="button" aria-label={`Remove ${describeFollow(f)}`} className="rounded p-1 hover:text-live" onClick={() => C.edit((all) => all.map((x) => (x.id === el.id && x.animation ? { ...x, animation: withoutFollow(x.animation, x.animation.then!.indexOf(f)) } : x)))}><Trash2 size={13} /></button></div>)}
      </div>}
    </div>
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
