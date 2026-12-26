import { useState } from 'react'
import { ChevronRight, Lock, Trash2 } from 'lucide-react'
import { resolveFormat } from '@shared/format'
import { boundsOf, elementLabel } from '@shared/slideEdit'
import { colorVar, SLIDE_COLORS } from '@shared/slideColors'
import { FRAME_SHAPES } from '@shared/designLibrary'
import { SHAPES } from '@shared/design'
import type { SlideElement } from '@shared/types'
import { ed } from '../EditorShell'
import { FormatControls } from '../FormatControls'
import { NumberBox } from '../NumberBox'
import { BorderControls, FillControls, FilterControls, LineControls, LookControls, ShadowControls, ShapePicker } from '../ObjectControls'
import { openSettingsAt } from '../SettingsDialog'
import { SlideMusicControl } from '../SlideMusicControl'
import { usePresentations } from '../presentationStore'
import { useOperator } from '../store'
import * as C from './designCommands'
import { useDesignUi } from './designUi'
import { LayerIcon } from './panels'
import { Seconds } from './AnimatePanel'
import { TextEffects } from './TextEffects'
import { PositionControls, RemoveBackground } from './Toolbar'
import { Pop, Section } from './ui'

/** Everything about what is picked, in parts that fold. The toolbar over the slide has the same settings that are needed most. */
export function Properties() {
  const P = usePresentations(), ui = useDesignUi(), n = C.now()
  const [ratio, setRatio] = useState(true)
  if (!n || !P.pres) return null
  const { slide, picked: els } = n, el = els[els.length - 1]
  if (!el) return <SlideProperties />
  const one = els.length === 1, box = boundsOf(els)
  const allText = els.every((e) => e.kind === 'text'), allShape = els.every((e) => e.kind === 'shape'), line = els.every((e) => e.kind === 'shape' && (e.shape === 'line' || e.shape === 'icon'))
  const locked = els.every((e) => e.locked)
  const f = resolveFormat(P.pres.format, el.format)
  const put = (k: 'x' | 'y' | 'w' | 'h', v: number): void => {
    if (k === 'w' && ratio && el.w > 0) return C.setPlace({ w: v, h: Math.round(el.h * v / el.w * 100) / 100 })
    if (k === 'h' && ratio && el.h > 0) return C.setPlace({ h: v, w: Math.round(el.w * v / el.h * 100) / 100 })
    C.setPlace({ [k]: v })
  }
  return (
    <div className="flex flex-col text-xs text-muted" data-properties>
      <div className="flex items-center gap-2 pb-2">
        <LayerIcon e={el} /><h3 className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">{one ? elementLabel(el) : `${els.length} objects`}</h3>
        {locked && <button type="button" className={ed.btn} onClick={() => C.lock()}><Lock size={12} aria-hidden /> Unlock</button>}
      </div>
      {locked && <p className="pb-2">Locked objects cannot be moved or changed.</p>}
      <fieldset disabled={locked} className="flex flex-col disabled:opacity-50">
        {one && el.kind === 'text' && <Section id="words" title="Words">
          <textarea value={el.text} rows={3} maxLength={5000} aria-label="Text" onChange={(e) => C.setText(e.target.value)} className={`${ed.field} resize-y`} />
        </Section>}
        {allText && <Section id="text" title="Text">
          <FormatControls value={f} onChange={C.setFormat} />
        </Section>}
        {allText && <Section id="effects" title="Curve, shadow and outline" open={false}><TextEffects el={el} f={f} ready={false} /></Section>}
        {allShape && <Section id="fill" title="Fill"><FillControls fill={el.fill} plain={line} onChange={C.setFill} /></Section>}
        {line && <Section id="line" title="Line"><LineControls el={el} onChange={(l) => C.setPicked({ line: l })} /></Section>}
        {allShape && !line && one && <Section id="shape" title="Shape" open={false}><ShapePicker value={el.shape} onChange={(s) => C.setPicked({ shape: s })} /></Section>}
        {one && el.kind === 'camera' && <Section id="cam" title="Frame"><ShapePicker value={el.shape ?? 'rect'} onChange={(s) => C.setPicked({ shape: s })} /></Section>}
        {one && el.kind === 'image' && <Section id="pic" title="Picture">
          <div className="flex flex-wrap gap-1.5">
            <button type="button" className={ed.btn} onClick={() => C.replacePicture()}>{el.assetId ? 'Replace…' : 'Choose a picture…'}</button>
            <button type="button" className={ed.btn} disabled={!el.assetId} onClick={() => C.startCrop(el.id)}>Crop</button>
            {el.crop && <button type="button" className={ed.btn} onClick={() => C.uncrop(el.id)}>Whole picture</button>}
            <Pop label="Remove the background" className={ed.btn} disabled={!el.assetId} button="Remove background">{(close) => <RemoveBackground done={close} />}</Pop>
          </div>
          {!el.crop && <label className={ed.label}>Fit<select className={ed.field} value={el.fit} onChange={(e) => C.setPicked({ fit: e.target.value as SlideElement['fit'] })}><option value="contain">Show the whole picture</option><option value="cover">Fill the frame</option></select></label>}
          <label className={ed.label}>Shape of the picture<select className={ed.field} value={el.shape ?? 'rect'} onChange={(e) => C.setPicked({ shape: e.target.value === 'rect' ? undefined : e.target.value as SlideElement['shape'] })}>{FRAME_SHAPES.map((s) => <option key={s} value={s}>{SHAPES.find((x) => x.id === s)?.label ?? s}</option>)}</select></label>
        </Section>}
        {!allText && !line && els.every((e) => e.kind !== 'web') && <Section id="filters" title="Filters" open={false}><FilterControls el={el} looks={el.kind === 'image'} onChange={C.setFx} /></Section>}
        {!allText && !line && <Section id="border" title="Border and corners" open={false}><BorderControls el={el} onChange={C.setFx} /></Section>}
        {!allText && <Section id="shadow" title="Shadow and glow" open={false}><ShadowControls el={el} onChange={C.setFx} /></Section>}
        <Section id="look" title="Transparency and turn" open={false}>
          <LookControls el={el} onChange={C.setFx} />
          <button type="button" className={ed.btn} onClick={() => C.setPicked({ fx: {} })}>Remove all effects</button>
        </Section>
        <Section id="place" title="Position and size">
          {one ? <>
            <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
              {([['x', 'Left', -100, 200], ['y', 'Top', -100, 200], ['w', 'Width', 1, 300], ['h', 'Height', 1, 300]] as const).map(([k, label, min, max]) => <span key={k} className="flex items-center justify-between gap-1">{label}<NumberBox label={label} value={el[k]} min={min} max={max} decimals={1} unit="%" onChange={(v) => put(k, v)} /></span>)}
            </div>
            <label className="flex items-center gap-2"><input type="checkbox" checked={ratio} onChange={(e) => setRatio(e.target.checked)} /> Keep the proportions</label>
          </> : <p>Together: {Math.round(box?.w ?? 0)} × {Math.round(box?.h ?? 0)} % of the slide.</p>}
          <PositionControls many={els.length} />
        </Section>
      </fieldset>
      <button type="button" className="mt-3 flex items-center justify-between rounded-xl border border-line bg-raised px-3 py-2.5 text-ink hover:border-preview" onClick={() => ui.setTab('animate')}><span>Animation{els.some((e) => e.animation) ? ' (on)' : ''}</span><ChevronRight size={14} aria-hidden /></button>
      <button type="button" disabled={locked} className={`${ed.btn} mt-2 hover:border-live`} onClick={C.remove}><Trash2 size={13} aria-hidden /> Delete</button>
      <span className="sr-only">{slide.name}</span>
    </div>
  )
}

function SlideProperties() {
  const P = usePresentations(), ui = useDesignUi(), n = C.now()!, pres = P.pres!, { slide } = n
  const out = useOperator((s) => s.settings)
  const patch = (p: Parameters<typeof P.patchSlide>[1]): void => P.patchSlide(slide.id, p)
  return (
    <div className="flex flex-col text-xs text-muted" data-properties>
      <h3 className="pb-2 text-sm font-semibold text-ink">Slide</h3>
      <Section id="s-name" title="Name">
        <input aria-label="Slide name" className={ed.field} value={slide.name} maxLength={80} onChange={(e) => patch({ name: e.target.value })} />
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Colour label"><span className="mr-1">Label</span>
          <button type="button" aria-label="No colour label" title="No label" aria-pressed={!slide.color} onClick={() => patch({ color: undefined })} className="grid h-5 w-5 place-items-center rounded-full border border-line text-[10px] aria-pressed:ring-2 aria-pressed:ring-preview">–</button>
          {SLIDE_COLORS.map((c) => <button key={c.id} type="button" aria-label={c.label} title={c.label} aria-pressed={slide.color === c.id} onClick={() => patch({ color: c.id })} className="h-5 w-5 rounded-full border border-line aria-pressed:ring-2 aria-pressed:ring-preview" style={{ background: colorVar(c.id) }} />)}
        </div>
      </Section>
      <Section id="s-size" title="Size">
        <p className="leading-relaxed"><b className="text-ink">{out.outputWidth} × {out.outputHeight}</b>, the size of the audience screen. Everything on a slide is placed in percent, so it fits every other size as well.</p>
        <button type="button" className={ed.btn} onClick={() => { openSettingsAt('displays') }}>Change the screen size…</button>
      </Section>
      <Section id="s-notes" title="Notes">
        <textarea aria-label="Slide notes" rows={4} maxLength={2000} placeholder="Only the operator and the stage screen see these." value={slide.notes} onChange={(e) => patch({ notes: e.target.value })} className={`${ed.field} resize-y`} />
      </Section>
      <Section id="s-play" title="Playing" open={false}>
        <Seconds label="Go on by itself after" value={slide.advanceSec ?? null} onChange={(v) => patch({ advanceSec: v })} />
        <SlideMusicControl music={slide.music} field={ed.field} btn={ed.btn} onChange={(m) => patch({ music: m })} />
      </Section>
      <Section id="s-text" title="Text look of the whole presentation" open={false}>
        <p>Every text box starts from this look. A box keeps what was set on the box itself.</p>
        <FormatControls value={pres.format} onChange={(p) => P.setMeta({ format: { ...pres.format, ...p } })} />
      </Section>
      <button type="button" className="mt-3 flex items-center justify-between rounded-xl border border-line bg-raised px-3 py-2.5 text-ink hover:border-preview" onClick={() => ui.setTab('background')}><span>Background</span><ChevronRight size={14} aria-hidden /></button>
      <button type="button" className="mt-2 flex items-center justify-between rounded-xl border border-line bg-raised px-3 py-2.5 text-ink hover:border-preview" onClick={() => ui.setTab('animate')}><span>Animation and transition</span><ChevronRight size={14} aria-hidden /></button>
    </div>
  )
}
