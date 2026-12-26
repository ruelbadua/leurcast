import { EFFECT_USES_COLOR, TEXT_EFFECT_NAMES, TEXT_EFFECTS } from '@shared/format'
import type { SlideElement, TextFormat } from '@shared/types'
import { ColorInput, Slider } from '../EditorShell'
import { effectSample } from '../FormatControls'
import { ShadowControls } from '../ObjectControls'
import { setFormat, setFx } from './designCommands'

/** What can be done to letters: ready effects, a curve, and shadow, glow and outline. */
export function TextEffects({ el, f, ready = true }: { el: SlideElement; f: TextFormat; /** the ready effects as well (the properties have them with the text) */ ready?: boolean }) {
  const effect = f.effect ?? 'none'
  return (
    <div className="flex flex-col gap-3">
      {ready && <div role="radiogroup" aria-label="Text effect" className="grid grid-cols-3 gap-1.5">
        {TEXT_EFFECTS.map((x) => (
          <button key={x} type="button" role="radio" aria-checked={effect === x} onClick={() => setFormat({ effect: x })} className="flex flex-col items-center gap-1 rounded-lg border border-line py-2 text-muted hover:text-ink aria-checked:border-preview aria-checked:text-ink">
            <span aria-hidden className="text-lg font-bold leading-none text-ink" style={effectSample(x)}>Ag</span><span className="text-[11px]">{TEXT_EFFECT_NAMES[x]}</span>
          </button>
        ))}
      </div>}
      {ready && EFFECT_USES_COLOR[effect] && <ColorInput label="Effect colour" value={f.effectColor ?? '#ff3cac'} onChange={(c) => setFormat({ effectColor: c })} />}
      <Slider exact label="Curve" value={el.fx?.curve ?? 0} min={-100} max={100} step={5} reset={0} onChange={(v) => setFx({ curve: v || undefined })} />
      {!!el.fx?.curve && <p className="text-[11px]">Curved words stand on one line. A taller box bends further.</p>}
      <ShadowControls el={el} onChange={setFx} />
    </div>
  )
}
