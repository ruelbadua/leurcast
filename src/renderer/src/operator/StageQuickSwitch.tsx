import { useState } from 'react'
import { stageAutoFull } from '@shared/stageAuto'
import { useStageLayoutNow } from './stageNow'
import { MonitorSpeaker, WandSparkles, SlidersHorizontal, Check } from 'lucide-react'
import { MAX_STAGE_QUICK, allLayouts, quickLayouts, stageShortName, DEFAULT_STAGE_QUICK } from '@shared/stage'
import { FloatingMenu, MenuLabel, menuItem } from './FloatingMenu'
import { useOperator } from './store'

/**
 * Quick buttons to change what the stage display shows, one click during the service: lyrics during worship, the sermon
 * layout during preaching. The highlighted button is the layout on the stage screen now. The slider button chooses which
 * layouts appear here (up to six, built-in or your own); every layout is still in Stage Display.
 */
export function StageQuickSwitch() {
  const settings = useOperator((s) => s.settings)
  const saveSetting = useOperator((s) => s.saveSetting)
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null)
  const { auto, layout, sees } = useStageLayoutNow(), now = layout.id
  const mine = quickLayouts(settings.stageLayouts, settings.stageQuick)
  const quick = mine.some((l) => l.id === now) ? mine : [...mine, layout] // the layout on the stage is always among them, as on the phone
  const chosen = settings.stageQuick ?? DEFAULT_STAGE_QUICK
  const toggle = (id: string) => {
    const next = chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id]
    if (next.length <= MAX_STAGE_QUICK) void saveSetting('stageQuick', next)
  }
  return (
    <div className="flex min-w-0 items-center gap-1.5" role="group" aria-label="Stage display layout" data-stage-quick>
      <span className="flex shrink-0 items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-muted" title="What the stage display shows"><MonitorSpeaker size={13} aria-hidden /> Stage</span>
      <div className="flex min-w-0 flex-1 flex-wrap gap-1">
        <button aria-pressed={auto} data-stage-auto title="The stage picks its layout by what is live: songs, PowerPoint, web slides, pictures, videos, websites, motion loops, Bible and text. Choose the layouts under Stage layout. Press a layout to hold it." onClick={() => { if (!auto) void saveSetting('stageAuto', { ...stageAutoFull(settings.stageAuto), on: true }) }}
          className={`flex items-center gap-1 whitespace-nowrap rounded-md border px-2 py-1 text-xs transition-colors ${auto ? 'border-preview bg-preview font-semibold text-onaccent' : 'border-line bg-raised text-ink hover:border-muted'}`}><WandSparkles size={12} aria-hidden /> Auto</button>
        {quick.map((l) => {
          const on = now === l.id
          return (
            <button key={l.id} aria-pressed={on} title={`Stage display: ${l.name}${auto ? on ? ' (picked by Auto; press to hold it)' : ' (turns Auto off)' : ''}`} onClick={() => { if (!on || auto) void saveSetting('stageLayoutId', l.id) }}
              className={`whitespace-nowrap rounded-md border px-2 py-1 text-xs transition-colors ${on ? (auto ? 'border-preview bg-preview/15 font-semibold text-ink' : 'border-preview bg-preview font-semibold text-onaccent') : 'border-line bg-raised text-ink hover:border-muted'}`}>{stageShortName(l)}</button>
          )
        })}
        {auto && <span data-stage-sees className="w-full truncate text-[11px] text-muted" title="What Auto sees on screen, and the layout it uses for it">{sees} → {stageShortName(layout)}</span>}
      </div>
      <button aria-label="Choose the stage layout buttons" title="Choose which stage layouts appear here" className="shrink-0 rounded-md p-1 text-muted hover:bg-raised hover:text-ink"
        onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setMenu({ x: r.right - 260, y: r.bottom + 4 }) }}><SlidersHorizontal size={14} aria-hidden /></button>
      {menu && (
        <FloatingMenu anchor={menu} onClose={() => setMenu(null)} label="Stage layout buttons" width={260}>
          <MenuLabel>Buttons under Live (up to {MAX_STAGE_QUICK})</MenuLabel>
          {allLayouts(settings.stageLayouts).map((l) => {
            const on = chosen.includes(l.id)
            return (
              <button key={l.id} role="menuitemcheckbox" aria-checked={on} disabled={!on && chosen.length >= MAX_STAGE_QUICK} className={`${menuItem} disabled:opacity-40`} onClick={() => toggle(l.id)}>
                <span className="grid w-4 place-items-center">{on && <Check size={14} aria-hidden />}</span><span className="truncate">{l.name}</span>
              </button>
            )
          })}
        </FloatingMenu>
      )}
    </div>
  )
}
