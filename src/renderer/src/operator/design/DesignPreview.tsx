import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { maxBuildStep, stepDurationMs, transitionAnimations } from '@shared/animation'
import { liveSlideOf } from '@shared/slideElements'
import type { PresentationFull, PresSlide } from '@shared/types'
import { SlideFrame } from '../../components/OutputView'
import { useOperator } from '../store'
import { useDesignUi, type Play } from './designUi'

/**
 * Plays on the slide designer's canvas exactly what the screens play: the slide change, every object's effects, and each click after a
 * short pause. (One effect alone plays on the canvas itself: SlideCanvas `effect`.) Drawn by the same component as the audience screen, and gone (with everything it moved) as soon as it ends.
 */
export function DesignPreview({ pres, slide, play, w, h }: { pres: PresentationFull; slide: PresSlide; play: Play; w: number; h: number }) {
  const stop = useDesignUi((s) => s.stop)
  const set = useOperator((s) => s.settings)
  const [build, setBuild] = useState(0)
  const live = useMemo(() => liveSlideOf(pres, slide), [pres, slide])
  const elements = live.elements ?? []
  const steps = maxBuildStep(elements)
  const before = play.fromSlide ? pres.slides.find((s) => s.id === play.fromSlide) : undefined
  const change = slide.transition ?? { type: set.transitionType, durationMs: set.transitionMs }
  const tr = transitionAnimations(change.type, change.durationMs)
  useEffect(() => {
    const words = slide.motion?.in ? slide.motion.in.durationMs + slide.motion.in.delayMs : 0
    const wait = Math.max(stepDurationMs(elements, build), build === 0 ? Math.max(words, change.durationMs) : 0)
    const t = setTimeout(() => { if (build < steps) setBuild(build + 1); else stop() }, wait + (build < steps ? 600 : 900))
    return () => clearTimeout(t)
  }, [build, steps]) // eslint-disable-line react-hooks/exhaustive-deps
  const old = before && liveSlideOf(pres, before)
  const layer = (anim?: string): CSSProperties => ({ position: 'absolute', inset: 0, ...(anim ? { animation: anim } : {}) })
  return (
    <div className="fx-show" data-design-playing="slide" data-build={build} style={{ position: 'relative', width: w, height: h, overflow: 'hidden', background: '#000', ['--sw' as string]: w }}>
      {old && <div style={layer(tr.out)}><SlideFrame text={old.text} background={old.background} format={old.format} media={old.media} elements={old.elements} w={w} h={h} /></div>}
      <div style={layer(tr.in)}>
        <SlideFrame text={live.text} background={live.background} format={live.format} media={live.media} elements={elements} w={w} h={h} play animate build={build}
          textMotion={slide.motion?.in && slide.motion.in.type !== 'none' ? { fx: slide.motion.in, phase: 'in', key: play.key } : undefined} />
      </div>
      {steps > 0 && <span style={{ position: 'absolute', right: w * 0.012, top: w * 0.012, fontSize: h * 0.026, padding: `${h * 0.006}px ${h * 0.016}px`, borderRadius: h, background: 'rgba(0,0,0,.65)', color: '#fff', fontFamily: 'system-ui' }}>{build === 0 ? 'Automatic' : `Click ${build} of ${steps}`}</span>}
    </div>
  )
}
