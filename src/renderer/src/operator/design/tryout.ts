/**
 * Round 181: trying an animation before keeping it. What is tried is shown on the canvas and nowhere else: it is not in the
 * presentation, so it cannot reach the audience screen, the stage or the stream until Apply puts it there (one step to undo).
 */
import { MAX_ANIM_DELAY_MS } from '@shared/animation'
import { animateMany, animPart, elementLabel, roomFor, withTrial, type AnimPart, type AnimParts, type AnimPhase } from '@shared/slideEdit'
import type { SlideElement } from '@shared/types'
import { usePresentations } from '../presentationStore'
import * as C from './designCommands'
import { useDesignUi } from './designUi'

const ui = () => useDesignUi.getState()
/** The effect an object has now, the tried one first. */
export function ownPart(e: SlideElement, phase: AnimPhase): AnimPart | null {
  return ui().trial?.parts[phase]?.[e.id] ?? animPart(e.animation, phase)
}
/** One part for each picked object that can be changed, made from the one it has. */
export function partsOf(els: SlideElement[], phase: AnimPhase, make: (own: AnimPart | null) => AnimPart | null): AnimParts {
  return Object.fromEntries(els.filter((e) => !e.locked && roomFor(e, phase)).map((e) => [e.id, make(ownPart(e, phase))]).filter((x): x is [string, AnimPart] => !!x[1]))
}
/** Shows it on the slide and keeps it in hand until Apply or Cancel. */
export function tryParts(phase: AnimPhase, parts: AnimParts, wait = false): void {
  const n = C.now(), ids = Object.keys(parts)
  if (!n || n.ro) return
  if (ids.length === 0) { ui().say(n.picked.every((e) => e.locked) ? 'That object is locked. Unlock it to animate it.' : 'That object already has as many effects as it can hold. Remove one first.', true); return }
  const t = ui().trial, kept = t?.slideId === n.slide.id ? t.parts : {}
  useDesignUi.setState({ trial: { slideId: n.slide.id, parts: { ...kept, [phase]: { ...kept[phase], ...parts } } } })
  ui().playEffect(phase, parts, wait)
}
/** The delays of several objects, one after another in reading order. */
export function spread(els: SlideElement[], parts: AnimParts, gap: number): AnimParts {
  const order = els.filter((e) => parts[e.id]).sort((a, b) => a.y - b.y || a.x - b.x), first = Math.min(...order.map((e) => parts[e.id].delayMs))
  return Object.fromEntries(order.map((e, i) => [e.id, { ...parts[e.id], delayMs: Math.min(MAX_ANIM_DELAY_MS, first + i * gap) }]))
}
/** The step between their delays now, or null when they are not evenly spread. */
export function gapOf(els: SlideElement[], phase: AnimPhase): number | null {
  const d = els.filter((e) => ownPart(e, phase)).sort((a, b) => a.y - b.y || a.x - b.x).map((e) => ownPart(e, phase)!.delayMs)
  const g = d.length > 1 ? d[1] - d[0] : 0
  return g >= 0 && d.every((v, i) => i === 0 || v - d[i - 1] === g) ? g : null
}
export function applyTrial(t = ui().trial): void {
  if (!t) return
  usePresentations.getState().editElements(t.slideId, (els) => withTrial(els, t.parts))
  if (ui().trial === t) useDesignUi.setState({ trial: null })
  ui().stop()
  ui().say('Animation applied and saved.')
}
export function cancelTrial(): void {
  if (!ui().trial) return
  useDesignUi.setState({ trial: null })
  ui().stop()
}
/** Going on to something else with an effect still in hand: it is let go, and one press brings it back. */
export function leaveTrial(): void {
  const t = ui().trial
  if (!t) return
  cancelTrial()
  const slide = usePresentations.getState().pres?.slides.find((s) => s.id === t.slideId), ids = Object.values(t.parts).flatMap((p) => Object.keys(p ?? {}))
  const el = slide?.elements.find((e) => ids.includes(e.id))
  if (el) ui().say(`The animation tried on “${elementLabel(el)}” was not applied.`, true, { label: 'Apply it', run: () => applyTrial(t) })
}
export function removePart(phase: AnimPhase, ids: string[]): void {
  const t = ui().trial
  if (t?.parts[phase]) { const { [phase]: _p, ...rest } = t.parts; useDesignUi.setState({ trial: Object.keys(rest).length ? { ...t, parts: rest } : null }) }
  ui().stop()
  const n = C.now()
  if (!n || !n.slide.elements.some((e) => ids.includes(e.id) && animPart(e.animation, phase))) return
  C.edit((all) => animateMany(all, ids, phase, null))
  ui().say('Effect removed. Ctrl+Z brings it back.')
}
