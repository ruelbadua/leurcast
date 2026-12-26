import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { maxBuildStep, stepDurationMs, transitionAnimations, type ElementAnimation } from '@shared/animation'
import { setAnimPart } from '@shared/slideEdit'
import { liveSlideOf } from '@shared/slideElements'
import type { PresentationFull, PresSlide, SlideElement } from '@shared/types'
import { SlideFrame } from '../../components/OutputView'
import { useOperator } from '../store'
import { useDesignUi, type Play } from './designUi'

/** The picked objects with only the effect to try, starting at once. The others stand still. */
function tryEffect(els: SlideElement[], e: NonNullable<Play['effect']>): SlideElement[] {
  return els.map((x) => {
    const lead = e.phase === 'exit' ? 350 : 0
    const animation: ElementAnimation | null = e.ids.includes(x.id) ? setAnimPart(null, e.phase, { ...e.part, step: 0, delayMs: lead, ...(e.part.repeat === 0 ? { repeat: 3 } : {}) }) : null
    return { ...x, animation }
  })
}

/**
 * Plays on the slide designer's canvas exactly what the screens play: the slide change, every object's effects, and each click after a
 * short pause. Drawn by the same component as the audience screen, and gone (with everything it moved) as soon as it ends.
 */
export function DesignPreview({ pres, slide, play, w, h }: { pres: PresentationFull; slide: PresSlide; play: Play; w: number; h: number }) {
  const stop = useDesignUi((s) => s.stop)
  const set = useOperator((s) => s.settings)
  const [build, setBuild] = useState(0)
  const live = useMemo(() => liveSlideOf(pres, slide), [pres, slide])
  const elements = useMemo(() => (play.effect ? tryEffect(live.elements ?? [], play.effect) : live.elements ?? []), [live, play])
  const steps = play.effect ? 0 : maxBuildStep(elements)
  const before = !play.effect && play.fromSlide ? pres.slides.find((s) => s.id === play.fromSlide) : undefined
  const change = !play.effect ? (slide.transition ?? { type: set.transitionType, durationMs: set.transitionMs }) : { type: 'cut' as const, durationMs: 0 }
  const tr = transitionAnimations(change.type, change.durationMs)
  useEffect(() => {
    const words = !play.effect && slide.motion?.in ? slide.motion.in.durationMs + slide.motion.in.delayMs : 0
    const wait = Math.max(stepDurationMs(elements, build), build === 0 ? Math.max(words, change.durationMs) : 0)
    const t = setTimeout(() => { if (build < steps) setBuild(build + 1); else stop() }, wait + (build < steps ? 600 : 900))
    return () => clearTimeout(t)
  }, [build, steps]) // eslint-disable-line react-hooks/exhaustive-deps
  const old = before && liveSlideOf(pres, before)
  const layer = (anim?: string): CSSProperties => ({ position: 'absolute', inset: 0, ...(anim ? { animation: anim } : {}) })
  return (
    <div data-design-playing={play.effect ? 'effect' : 'slide'} data-build={build} style={{ position: 'relative', width: w, height: h, overflow: 'hidden', background: '#000' }}>
      {old && <div style={layer(tr.out)}><SlideFrame text={old.text} background={old.background} format={old.format} media={old.media} elements={old.elements} w={w} h={h} /></div>}
      <div style={layer(tr.in)}>
        <SlideFrame text={live.text} background={live.background} format={live.format} media={live.media} elements={elements} w={w} h={h} play={!play.effect} animate build={build}
          textMotion={!play.effect && slide.motion?.in && slide.motion.in.type !== 'none' ? { fx: slide.motion.in, phase: 'in', key: play.key } : undefined} />
      </div>
      {steps > 0 && <span style={{ position: 'absolute', right: w * 0.012, top: w * 0.012, fontSize: h * 0.026, padding: `${h * 0.006}px ${h * 0.016}px`, borderRadius: h, background: 'rgba(0,0,0,.65)', color: '#fff', fontFamily: 'system-ui' }}>{build === 0 ? 'Automatic' : `Click ${build} of ${steps}`}</span>}
    </div>
  )
}
