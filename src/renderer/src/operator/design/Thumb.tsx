import { memo, useMemo } from 'react'
import { DEFAULT_FORMAT } from '@shared/format'
import { liveSlideOf } from '@shared/slideElements'
import type { PresentationFull, PresSlide } from '@shared/types'
import { SlideFrame, Stage } from '../../components/OutputView'
import { useOperator } from '../store'

/** A slide as a small still picture. It is drawn again only when that slide (or the presentation's look) changes. */
export const SlideThumb = memo(function SlideThumb({ slide, pres }: { slide: PresSlide; pres: Pick<PresentationFull, 'background' | 'backgroundMedia' | 'format'> }) {
  const w = useOperator((s) => s.settings.outputWidth), h = useOperator((s) => s.settings.outputHeight)
  const live = liveSlideOf(pres, slide)
  return <Stage w={w} h={h}><SlideFrame text={live.text} background={live.background} format={live.format} media={live.media} elements={live.elements} w={w} h={h} /></Stage>
}, (a, b) => a.slide === b.slide && a.pres.background === b.pres.background && a.pres.backgroundMedia === b.pres.backgroundMedia && a.pres.format === b.pres.format)

const PLAIN = { background: '#0b1530', backgroundMedia: null, format: DEFAULT_FORMAT }
/** A ready design: made once, with ids of its own. */
export const DesignThumb = memo(function DesignThumb({ make }: { make: (id: () => string) => PresSlide }) {
  const slide = useMemo(() => { let i = 0; return make(() => `t${++i}`) }, [make])
  return <SlideThumb slide={slide} pres={PLAIN} />
})
