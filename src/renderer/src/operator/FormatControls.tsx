import { useEffect, useId, useState, type CSSProperties } from 'react'
import { AlignCenter, AlignJustify, AlignLeft, AlignRight, Bold, Italic, List, ListOrdered, Strikethrough, Underline } from 'lucide-react'
import { EFFECT_USES_COLOR, MAX_FONT_SCALE, MIN_FONT_SCALE, SIZE_SLIDER_MAX, sizeToSlider, sliderToSize, TEXT_EFFECT_NAMES, TEXT_EFFECTS, TEXT_ORIENT_NAMES, TEXT_ORIENTS, textOrient } from '@shared/format'
import { FontPicker } from './FontPicker'
import type { TextFormat, TextOrient } from '@shared/types'
import { RangeInput } from './RangeInput'
import { NumberBox } from './NumberBox'

const field = 'rounded-sm border border-line bg-base px-2 py-1.5 text-sm text-ink'

/** Text size: a slider from 15% to 2000% (1% steps up to 200%, 5% up to 1000%, 10% above) and a box to type an exact percentage. */
function TextSize({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [shown, setShown] = useState<number | null>(null) // follows the slider while it is dragged
  useEffect(() => { setShown(null) }, [value])
  const labelId = useId()
  return (
    <div className="col-span-2 flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2">
        <span id={labelId}>Size</span>
        <NumberBox label="Text size" testId="text-size" value={value} shown={shown ?? undefined} min={MIN_FONT_SCALE} max={MAX_FONT_SCALE} unit="%" onChange={onChange} />
      </div>
      <RangeInput data-text-size-slider aria-labelledby={labelId} aria-valuetext={`${shown ?? value}%`} min={0} max={SIZE_SLIDER_MAX} step={1} value={sizeToSlider(value)}
        onDraft={(p) => setShown(sliderToSize(p))} onChange={(e) => onChange(sliderToSize(Number(e.target.value)))} />
    </div>
  )
}

/**
 * A text setting with a slider and a box to type its exact value. The slider covers the usual range; the box may go a little
 * further, up to what a saved format allows (for example line spacing 0.8 to 2.5, while the slider goes 1 to 2).
 */
function FormatSlider({ label, value, onChange, min, max, step, typedMin = min, typedMax = max, decimals = 0, unit = '', show = (v) => v, read = (v) => v }: {
  label: string; value: number; onChange: (v: number) => void
  min: number; max: number; step: number; typedMin?: number; typedMax?: number; decimals?: number; unit?: string
  /** The stored value as shown in the box, and back (letter spacing is stored in hundredths of an em, transparency as opacity). */
  show?: (v: number) => number; read?: (v: number) => number
}) {
  const [shown, setShown] = useState<number | null>(null)
  useEffect(() => { setShown(null) }, [value])
  const labelId = useId()
  const lo = Math.min(show(typedMin), show(typedMax)), hi = Math.max(show(typedMin), show(typedMax))
  return (
    <div className="col-span-2 flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2">
        <span id={labelId}>{label}</span>
        <NumberBox label={label} value={show(value)} shown={shown === null ? undefined : show(shown)} min={lo} max={hi} decimals={decimals}
          step={decimals > 0 ? Math.abs(show(step) - show(0)) : Math.max(1, Math.abs(show(step) - show(0)))} unit={unit} onChange={(v) => onChange(read(v))} />
      </div>
      <RangeInput aria-labelledby={labelId} min={min} max={max} step={step} value={value} onDraft={setShown} onChange={(e) => onChange(Number(e.target.value))} />
    </div>
  )
}

/** Text formatting controls shared by the whole-song and per-slide editors. Changes apply to the preview immediately. */
export function FormatControls({ value, onChange }: { value: TextFormat; onChange: (patch: Partial<TextFormat>) => void }) {
  const aligns = [['left', AlignLeft], ['center', AlignCenter], ['right', AlignRight]] as const
  return (
    <div className="grid grid-cols-2 gap-3 text-xs text-muted">
      <div className="col-span-2 flex flex-col gap-1">Font
        <FontPicker value={value.fontFamily} onChange={(f) => onChange({ fontFamily: f })} />
      </div>
      <TextSize value={value.fontScale} onChange={(v) => onChange({ fontScale: v })} />
      <FormatSlider label="Line spacing" value={value.lineHeight} min={1} max={2} step={0.05} typedMin={0.8} typedMax={2.5} decimals={2} onChange={(v) => onChange({ lineHeight: v })} />
      <FormatSlider label="Safe margin" value={value.margin} min={0} max={20} step={1} typedMax={25} unit="%" onChange={(v) => onChange({ margin: v })} />
      <FormatSlider label="Letter spacing" value={value.letterSpacing ?? 0} min={-10} max={50} step={1} decimals={2} unit="em"
        show={(v) => v / 100} read={(v) => Math.round(v * 100)} onChange={(v) => onChange({ letterSpacing: v })} />
      <FormatSlider label="Transparency" value={100 - (value.opacity ?? 100)} min={0} max={90} step={5} unit="%"
        onChange={(v) => onChange({ opacity: 100 - Math.round(v) })} />
      <label className="flex flex-col gap-1">Text position
        <select value={value.vAlign} onChange={(e) => onChange({ vAlign: e.target.value as TextFormat['vAlign'] })} className={field}>
          <option value="top">Top</option><option value="middle">Middle</option><option value="bottom">Bottom</option>
        </select>
      </label>
      <label className="flex flex-col gap-1">Capitals
        <select value={value.caps ?? 'none'} onChange={(e) => onChange({ caps: e.target.value as NonNullable<TextFormat['caps']> })} className={field}>
          <option value="none">As typed</option><option value="upper">ALL CAPITALS</option><option value="lower">all small letters</option><option value="title">Each Word Capital</option>
        </select>
      </label>
      <label className="col-span-2 flex flex-col gap-1">Text direction
        <select aria-label="Text direction" value={value.orient || value.dir || value.vertical ? textOrient(value) : 'auto'} data-text-orient
          onChange={(e) => onChange({ orient: e.target.value === 'auto' ? undefined : (e.target.value as TextOrient), dir: undefined, vertical: undefined })} className={field}>
          <option value="auto">Automatic (as typed)</option>
          {TEXT_ORIENTS.map((o) => <option key={o} value={o}>{TEXT_ORIENT_NAMES[o]}</option>)}
        </select>
      </label>
      <div className="flex items-center gap-1" role="group" aria-label="Text alignment">
        {aligns.map(([a, Icon]) => (
          <button key={a} aria-pressed={value.align === a} aria-label={`Align ${a}`} onClick={() => onChange({ align: a })}
            className={`rounded-sm border p-2 ${value.align === a ? 'border-preview text-preview' : 'border-line text-muted hover:text-ink'}`}><Icon size={14} /></button>
        ))}
      </div>
      <div className="flex items-center gap-1" role="group" aria-label="Lists and justify">
        <button aria-pressed={!!value.justify} aria-label="Justify" title="Stretch each line to both edges" onClick={() => onChange({ justify: !value.justify })}
          className={`rounded-sm border p-2 ${value.justify ? 'border-preview text-preview' : 'border-line text-muted hover:text-ink'}`}><AlignJustify size={14} /></button>
        {([['bullet', List, 'Bulleted list'], ['number', ListOrdered, 'Numbered list']] as const).map(([l, Icon, label]) => (
          <button key={l} aria-pressed={value.list === l} aria-label={label} title={`${label}: each line starts with ${l === 'bullet' ? 'a bullet' : 'its number'}`} onClick={() => onChange({ list: value.list === l ? 'none' : l })}
            className={`rounded-sm border p-2 ${value.list === l ? 'border-preview text-preview' : 'border-line text-muted hover:text-ink'}`}><Icon size={14} /></button>
        ))}
      </div>
      <label className="flex items-center justify-between">Text color
        <input type="color" value={value.color} onChange={(e) => onChange({ color: e.target.value })} className="h-8 w-14 cursor-pointer rounded-sm border border-line bg-base" />
      </label>
      <label className="flex items-center gap-2"><input type="checkbox" checked={value.shadow} onChange={(e) => onChange({ shadow: e.target.checked })} /> Text shadow</label>
      <div className="col-span-2 flex flex-wrap items-center gap-1" role="group" aria-label="Text style">
        {([['bold', Bold, 'Bold'], ['italic', Italic, 'Italic'], ['underline', Underline, 'Underline'], ['strike', Strikethrough, 'Strike through']] as const).map(([k, Icon, label]) => {
          const on = k === 'bold' ? (value.weight ?? (value.bold ? 700 : 400)) >= 600 : !!value[k]
          return <button key={k} type="button" aria-pressed={on} aria-label={label} title={label} onClick={() => onChange(k === 'bold' ? { bold: !on, weight: on ? 400 : 700 } : { [k]: !on })}
            className={`rounded-sm border p-2 ${on ? 'border-preview bg-preview/15 text-preview' : 'border-line text-muted hover:text-ink'}`}><Icon size={14} /></button>
        })}
        <select aria-label="Weight" title="How heavy the letters are" value={value.weight ?? (value.bold ? 700 : 400)} onChange={(e) => onChange({ weight: Number(e.target.value), bold: Number(e.target.value) >= 600 })} className={`${field} ml-auto`}>
          {[[300, 'Light'], [400, 'Regular'], [500, 'Medium'], [600, 'Semibold'], [700, 'Bold'], [800, 'Extra bold'], [900, 'Black']].map(([n, l]) => <option key={n} value={n}>{l}</option>)}
        </select>
      </div>
      <fieldset className="col-span-2 flex flex-col gap-2 rounded-lg border border-line p-2.5" data-text-effects>
        <legend className="px-1">Effects</legend>
        <div role="radiogroup" aria-label="Text effect" className="grid grid-cols-3 gap-1.5">
          {TEXT_EFFECTS.map((fx) => {
            const on = (value.effect ?? 'none') === fx
            return (
              <button key={fx} role="radio" aria-checked={on} onClick={() => onChange({ effect: fx })} data-effect={fx}
                className={`flex flex-col items-center gap-0.5 rounded-lg border px-1 py-1.5 ${on ? 'border-preview bg-preview/10 text-ink' : 'border-line text-muted hover:text-ink'}`}>
                <span className="text-[16px] font-bold leading-none text-ink" style={effectSample(fx)}>Ag</span>
                <span className="text-[11px]">{TEXT_EFFECT_NAMES[fx]}</span>
              </button>
            )
          })}
        </div>
        {value.effect && EFFECT_USES_COLOR[value.effect] && (
          <label className="flex items-center justify-between">Effect colour
            <input type="color" aria-label="Effect colour" value={value.effectColor ?? '#ff3cac'} onChange={(e) => onChange({ effectColor: e.target.value })} className="h-8 w-14 cursor-pointer rounded-sm border border-line bg-base" />
          </label>
        )}
      </fieldset>
      <fieldset className="col-span-2 flex flex-col gap-2 rounded-lg border border-line p-2.5">
        <legend className="px-1">Text background</legend>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2"><input type="checkbox" checked={!!value.boxColor} onChange={(e) => onChange({ boxColor: e.target.checked ? '#000000' : '' })} /> Colour behind the words</label>
          {value.boxColor ? <input type="color" aria-label="Text background colour" value={value.boxColor} onChange={(e) => onChange({ boxColor: e.target.value })} className="ml-auto h-8 w-14 cursor-pointer rounded-sm border border-line bg-base" /> : null}
        </div>
        {value.boxColor ? (
          <div className="grid grid-cols-2 gap-3">
            <label className="col-span-2 flex items-center justify-between">Shape
              <select value={value.boxStyle ?? 'block'} onChange={(e) => onChange({ boxStyle: e.target.value as 'block' | 'lines' })} className={field}>
                <option value="block">One panel behind all the text</option><option value="lines">A highlight behind each line</option>
              </select>
            </label>
            <label className="flex flex-col gap-1">See-through {100 - (value.boxOpacity ?? 70)}%
              <RangeInput min={0} max={100} step={5} value={100 - (value.boxOpacity ?? 70)} onChange={(e) => onChange({ boxOpacity: 100 - Number(e.target.value) })} />
            </label>
            <label className="flex flex-col gap-1">Rounded corners
              <RangeInput min={0} max={100} step={5} value={value.boxRadius ?? 20} onChange={(e) => onChange({ boxRadius: Number(e.target.value) })} />
            </label>
            <label className="col-span-2 flex flex-col gap-1">Space around the words
              <RangeInput min={0} max={100} step={5} value={value.boxPad ?? 30} onChange={(e) => onChange({ boxPad: Number(e.target.value) })} />
            </label>
          </div>
        ) : null}
      </fieldset>
    </div>
  )
}

/** A small sample of each effect on its button. */
export function effectSample(fx: (typeof TEXT_EFFECTS)[number]): CSSProperties {
  switch (fx) {
    case 'lift': return { textShadow: '0 2px 5px rgba(0,0,0,.6)' }
    case 'hollow': return { WebkitTextFillColor: 'transparent', WebkitTextStroke: '1px currentColor' }
    case 'splice': return { WebkitTextFillColor: 'transparent', WebkitTextStroke: '1px currentColor', textShadow: '2px 2px 0 #ff3cac' }
    case 'outline': return { WebkitTextStroke: '3px #ff3cac', paintOrder: 'stroke fill' }
    case 'echo': return { textShadow: '2px 2px 0 rgba(128,128,128,.6), 4px 4px 0 rgba(128,128,128,.3)' }
    case 'glitch': return { textShadow: '-2px 0 0 rgba(0,255,255,.85), 2px 0 0 rgba(255,0,200,.85)' }
    case 'neon': return { color: '#fff', textShadow: '0 0 3px #ff3cac, 0 0 8px #ff3cac' }
    case 'background': return { background: '#ff3cac', color: '#fff', padding: '0 4px', borderRadius: 3 }
    case 'glow': return { textShadow: '0 0 4px #ff3cac, 0 0 9px #ff3cac' }
    case 'block': return { textShadow: '1px 1px 0 #ff3cac, 2px 2px 0 #ff3cac, 3px 3px 0 #ff3cac' }
    case 'cast': return { textShadow: '1px 1px 0 rgba(0,0,0,.45), 2px 2px 0 rgba(0,0,0,.4), 3px 3px 0 rgba(0,0,0,.35), 4px 4px 0 rgba(0,0,0,.3), 5px 5px 0 rgba(0,0,0,.2)' }
    case 'sticker': return { WebkitTextStroke: '5px #ff3cac', paintOrder: 'stroke fill', textShadow: '0 2px 4px rgba(0,0,0,.6)' }
    case 'press': return { textShadow: '0 -1px 0 rgba(0,0,0,.6), 0 1px 0 rgba(255,255,255,.5)' }
    default: return {}
  }
}
