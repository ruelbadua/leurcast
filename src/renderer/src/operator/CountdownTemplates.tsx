import { Check, RotateCcw } from 'lucide-react'
import { FREE_COUNTDOWN_DESIGNS } from '@shared/license'
import { requireFeature, useCan } from './licenseStore'
import { ProMark } from './LicenseCard'
import { COUNTDOWN_DESIGNS, countdownDesign, DESIGN_LENGTHS, type DesignLook } from '@shared/countdownDesigns'
import type { CountdownScreen } from '@shared/types'
import { ColorInput, ed } from './EditorShell'

export const designThumbUrl = (id: string): string => `media://countdown/thumbs/${id}.jpg`

/**
 * Round 44: the built-in countdown templates. One design runs for any length (1, 3, 5, 10, 15 minutes or any other), and its colours
 * and words can be changed at any time; "Plain" goes back to the countdown made from the Text, Design and Background tabs.
 */
export function CountdownTemplateTab({ cd, set }: { cd: CountdownScreen; set: (p: Partial<CountdownScreen>) => void }) {
  const allDesigns = useCan('countdownDesigns')
  // Round 47: Free has the first three designs; the others carry a Pro mark and ask before use.
  const locked = (id: string | null): boolean => !allDesigns && id !== null && COUNTDOWN_DESIGNS.findIndex((d) => d.id === id) >= FREE_COUNTDOWN_DESIGNS
  const current = countdownDesign(cd.design)
  const look: DesignLook = cd.designLook ?? {}
  const setLook = (p: DesignLook) => set({ designLook: { ...look, ...p } })
  const card = (id: string | null, name: string) => {
    const on = (cd.design ?? null) === id
    return (
      <button key={id ?? 'plain'} role="radio" aria-checked={on} aria-label={id ? `${name} countdown template` : 'Plain countdown, no template'}
        onClick={async () => { if (locked(id) && !(await requireFeature('countdownDesigns'))) return; set(id ? { design: id, designLook: id === cd.design ? cd.designLook : undefined } : { design: null }) }}
        className={`group relative flex flex-col gap-1 rounded-xl border p-1.5 text-left ${on ? 'border-preview bg-preview/10' : 'border-line bg-base hover:border-muted'}`}>
        {id ? <img src={designThumbUrl(id)} alt="" loading="lazy" className="aspect-video w-full rounded-lg bg-black object-cover" />
          : <span className="flex aspect-video w-full items-center justify-center rounded-lg bg-black text-lg font-semibold text-white/80">5:00</span>}
        <span className="flex items-center gap-1 px-0.5 text-xs text-ink">{on && <Check size={12} aria-hidden className="text-preview" />}{name}{locked(id) && <ProMark />}</span>
      </button>
    )
  }
  return (
    <>
      <div className="flex flex-col gap-2">
        <h3 className={ed.section}>Countdown templates</h3>
        <p className="text-xs text-muted">Ready-made animated countdowns. Each one works for any length; pick the minutes below.</p>
        <div role="radiogroup" aria-label="Countdown template" className="flex flex-col gap-3">
          <div className="grid grid-cols-3 gap-2">{card(null, 'Plain')}</div>
          {(['Modern', 'Scenes'] as const).map((g) => (
            <div key={g} className="flex flex-col gap-1.5">
              <h4 className="text-[11px] font-semibold uppercase tracking-wide text-muted">{g}</h4>
              <div className="grid grid-cols-3 gap-2">{COUNTDOWN_DESIGNS.filter((d) => d.group === g).map((d) => card(d.id, d.name))}</div>
            </div>
          ))}
        </div>
      </div>
      {current && (
        <>
          <div className="flex flex-col gap-2">
            <h3 className={ed.section}>Length</h3>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Countdown length">
              {DESIGN_LENGTHS.map((m) => {
                const on = cd.mode === 'duration' && cd.durationSec === m * 60
                return <button key={m} aria-pressed={on} onClick={() => set({ mode: 'duration', durationSec: m * 60 })} className={`rounded-lg px-3 py-1.5 text-sm ${on ? 'bg-preview font-semibold text-onaccent' : 'bg-raised text-muted hover:text-ink'}`}>{m} min</button>
              })}
            </div>
            <p className="text-xs text-muted">Any other length, a target time or the current time can be set on the Timer tab.</p>
          </div>
          <div className="flex flex-col gap-2">
            <div className="flex items-center"><h3 className={ed.section}>Colours</h3>
              {look.colors && Object.keys(look.colors).length > 0 && <button className={`${ed.btn} ml-auto`} onClick={() => setLook({ colors: undefined })}><RotateCcw size={13} aria-hidden /> Original colours</button>}
            </div>
            {current.colors.map((c, i) => (
              <ColorInput key={c} label={`Colour ${i + 1}`} value={look.colors?.[c] ?? c} onChange={(v) => {
                const colors = { ...look.colors }
                if (v.toLowerCase() === c) delete colors[c]; else colors[c] = v.toLowerCase()
                setLook({ colors: Object.keys(colors).length ? colors : undefined })
              }} />
            ))}
          </div>
          {current.words.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className={ed.section}>Words</h3>
              {current.words.map((w, i) => (
                <label key={i} className={ed.label}>{w}
                  <input className={ed.field} value={look.words?.[i] ?? w} maxLength={60} onChange={(e) => {
                    const words = { ...look.words }
                    if (e.target.value === w) delete words[i]; else words[i] = e.target.value
                    setLook({ words: Object.keys(words).length ? words : undefined })
                  }} />
                </label>
              ))}
            </div>
          )}
          <p className="text-xs text-muted">While a template is on, its own lettering and background are used; the Text, Design and Background tabs apply to the plain countdown.</p>
        </>
      )}
    </>
  )
}
