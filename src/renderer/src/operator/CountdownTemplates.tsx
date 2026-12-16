import { Check, Pencil, Plus, RotateCcw, Wand2 } from 'lucide-react'
import { CUSTOM_PREFIX, findCustomDesign, STARTER_DESIGNS } from '@shared/countdownCustom'
import { Stage } from '../components/OutputView'
import { CustomCountdownView } from '../components/CountdownView'
import { useOperator } from './store'
import { openCountdownDesigner } from './CountdownDesigner'
import { FEATURES, type Feature } from '@shared/license'
import { countdownFeature } from '@shared/planGates'
import { requireFeature, useCan } from './licenseStore'
import { ProMark } from './LicenseCard'
import { designFromBuiltin } from '@shared/countdownCustom'
import { COUNTDOWN_DESIGNS, DESIGN_GROUPS, countdownDesign, designHasPhoto, designIsScene, DESIGN_LENGTHS, type DesignLook } from '@shared/countdownDesigns'
import type { CountdownScreen } from '@shared/types'
import { ColorInput, ed, SceneHue } from './EditorShell'

export { designThumbUrl } from '../components/CountdownDesign'
import { designThumbUrl } from '../components/CountdownDesign'

/**
 * Round 44: the built-in countdown templates. One design runs for any length (1, 3, 5, 10, 15 minutes or any other), and its colours
 * and words can be changed at any time; "Plain" goes back to the countdown made from the Text, Design and Background tabs.
 */
export function CountdownTemplateTab({ cd, set }: { cd: CountdownScreen; set: (p: Partial<CountdownScreen>) => void }) {
  const allDesigns = useCan('countdownDesigns')
  const premium = useCan('premium')
  // Round 47: Free has the first three designs; the others carry a Pro mark and ask before use.
  // Round 109: the Premium and Live designs need Studio, the other Modern and Scenes designs Pro.
  const need = (id: string | null) => countdownFeature(id)
  const locked = (id: string | null): Feature | null => { const f = need(id); return f && !(f === 'premium' ? premium : allDesigns) ? f : null }
  const current = countdownDesign(cd.design)
  const settings = useOperator((s) => s.settings)
  const mine = settings.countdownDesigns ?? []
  const custom = findCustomDesign(mine, cd.design)
  const { outputWidth: W, outputHeight: H } = settings
  const look: DesignLook = cd.designLook ?? {}
  const setLook = (p: DesignLook) => set({ designLook: { ...look, ...p } })
  const card = (id: string | null, name: string) => {
    const on = (cd.design ?? null) === id
    return (
      <button key={id ?? 'plain'} role="radio" aria-checked={on} aria-label={id ? `${name} countdown template` : 'Plain countdown, no template'}
        onClick={async () => { const f = locked(id); if (f && id !== cd.design && !(await requireFeature(f))) return; set(id ? { design: id, designLook: id === cd.design ? cd.designLook : undefined } : { design: null }) }}
        className={`group relative flex flex-col gap-1 rounded-xl border p-1.5 text-left ${on ? 'border-preview bg-preview/10' : 'border-line bg-base hover:border-muted'}`}>
        {id ? <img src={designThumbUrl(id)} alt="" loading="lazy" className="aspect-video w-full rounded-lg bg-black object-cover" />
          : <span className="flex aspect-video w-full items-center justify-center rounded-lg bg-black text-lg font-semibold text-white/80">5:00</span>}
        <span className="flex items-center gap-1 px-0.5 text-xs text-ink">{on && <Check size={12} aria-hidden className="text-preview" />}{name}{locked(id) && <ProMark tier={FEATURES[locked(id)!].tier} />}</span>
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
          <div className="flex flex-col gap-1.5" data-my-designs>
            <div className="flex items-center gap-2"><h4 className="text-[11px] font-semibold uppercase tracking-wide text-muted">My designs</h4>{!allDesigns && <ProMark />}
              <button className={`${ed.btn} ml-auto`} onClick={() => void openCountdownDesigner(null, mine.length ? undefined : STARTER_DESIGNS[0])}><Wand2 size={13} aria-hidden /> Countdown designer…</button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {mine.map((d) => {
                const on = cd.design === `${CUSTOM_PREFIX}${d.id}`
                return (
                  <div key={d.id} className={`group relative flex flex-col gap-1 rounded-xl border p-1.5 ${on ? 'border-preview bg-preview/10' : 'border-line bg-base hover:border-muted'}`}>
                    <button role="radio" aria-checked={on} aria-label={`${d.name}, my countdown design`} className="flex flex-col gap-1 text-left"
                      onClick={async () => { if (!allDesigns && !(await requireFeature('countdownDesigns'))) return; set({ design: `${CUSTOM_PREFIX}${d.id}` }) }}>
                      <Stage w={W} h={H} className="pointer-events-none rounded-lg"><CustomCountdownView design={d} ms={299000} ended={false} clock={null} fraction={0.7} w={W} h={H} animate={false} /></Stage>
                      <span className="flex items-center gap-1 truncate px-0.5 text-xs text-ink">{on && <Check size={12} aria-hidden className="text-preview" />}{d.name}</span>
                    </button>
                    <button aria-label={`Edit ${d.name}`} title="Edit in the designer" onClick={() => void openCountdownDesigner(d.id)} className="absolute right-2.5 top-2.5 grid h-7 w-7 place-items-center rounded-md bg-black/60 text-white opacity-0 hover:bg-black/80 focus:opacity-100 group-hover:opacity-100"><Pencil size={13} /></button>
                  </div>
                )
              })}
              <button onClick={() => void openCountdownDesigner(null, STARTER_DESIGNS[0])} className="flex aspect-video flex-col items-center justify-center gap-1 self-start rounded-xl border border-dashed border-line text-xs text-muted hover:border-preview hover:text-ink" aria-label="New countdown design">
                <Plus size={18} aria-hidden />New design
              </button>
            </div>
          </div>
          {DESIGN_GROUPS.map((g) => (
            <div key={g.id} className="flex flex-col gap-1.5" data-design-group={g.id}>
              <h4 className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-muted">{g.label}{(g.id === 'Premium' || g.id === 'Live') && !allDesigns && <ProMark />}</h4>
              <div className="grid grid-cols-3 gap-2">{COUNTDOWN_DESIGNS.filter((d) => d.group === g.id).map((d) => card(d.id, d.name))}</div>
            </div>
          ))}
        </div>
      </div>
      {custom && (
        <div className="flex flex-col gap-2">
          <h3 className={ed.section}>Length</h3>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Countdown length">
            {DESIGN_LENGTHS.map((m) => {
              const on = cd.mode === 'duration' && cd.durationSec === m * 60
              return <button key={m} aria-pressed={on} onClick={() => set({ mode: 'duration', durationSec: m * 60 })} className={`rounded-lg px-3 py-1.5 text-sm ${on ? 'bg-preview font-semibold text-onaccent' : 'bg-raised text-muted hover:text-ink'}`}>{m} min</button>
            })}
          </div>
          <button className={`${ed.primary} self-start`} onClick={() => void openCountdownDesigner(custom.id)}><Pencil size={13} /> Edit “{custom.name}” in the designer</button>
          <p className="text-xs text-muted">Your design has its own words, fonts, colours and background; the Text, Design and Background tabs apply to the plain countdown.</p>
        </div>
      )}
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
          <div className="flex flex-col gap-2 rounded-xl border border-preview/40 bg-preview/5 p-3" data-customise-builtin>
            <h3 className={ed.section}>Make it your own</h3>
            <p className="text-xs text-muted">Open “{current.name}” in the Countdown designer to add more text boxes, shapes or a progress bar over it, animate them, hide its digits for a timer of your own, or change its look further. Your colours and words come with it; the built-in design itself stays as it is.</p>
            <button className={`${ed.primary} self-start`} onClick={async () => { if (need(current.id) === 'premium' && !(await requireFeature('premium'))) return; const d = designFromBuiltin(current.id, cd.designLook); if (d) void openCountdownDesigner(null, d, true) }}><Wand2 size={13} aria-hidden /> Customise in the designer{(!allDesigns || (need(current.id) === 'premium' && !premium)) && <ProMark tier={need(current.id) === 'premium' && allDesigns ? 'studio' : 'pro'} />}</button>
          </div>
          <div className="flex flex-col gap-2">
            <div className="flex items-center"><h3 className={ed.section}>Colours</h3>
              {((look.colors && Object.keys(look.colors).length > 0) || !!look.hue || !!look.bright) && <button className={`${ed.btn} ml-auto`} onClick={() => setLook({ colors: undefined, hue: undefined, bright: undefined })}><RotateCcw size={13} aria-hidden /> Original colours</button>}
            </div>
            {current.colors.map((c, i) => (
              <ColorInput key={c} label={`Colour ${i + 1}`} value={look.colors?.[c] ?? c} onChange={(v) => {
                const colors = { ...look.colors }
                if (v.toLowerCase() === c) delete colors[c]; else colors[c] = v.toLowerCase()
                setLook({ colors: Object.keys(colors).length ? colors : undefined })
              }} />
            ))}
            {(current.live || designHasPhoto(current) || designIsScene(current)) && <SceneHue photo={designHasPhoto(current)} drawn={designIsScene(current)} value={look.hue ?? 0} bright={look.bright ?? 100} onChange={(v) => setLook({ hue: v || undefined })} onBright={(v) => setLook({ bright: v === 100 ? undefined : v })} />}
          </div>
          {current.words.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className={ed.section}>Words</h3>
              {current.words.map((w, i) => (
                <label key={i} className={ed.label}>{current.wordLabels?.[i] ?? w}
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
