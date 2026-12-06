import { Lock, PencilRuler } from 'lucide-react'
import { updateUi, useUi } from './uiPrefs'

/**
 * Prepare and Service modes, like the show or studio modes of other presentation and broadcast tools. In Service mode editing is locked: nothing can
 * be added, edited, deleted or moved by accident during worship. Going live, the slides, the screens, the stream, timers and chat
 * all work as usual. The choice is kept between sessions.
 */
export const useServiceMode = (): boolean => useUi().serviceMode === true
export const setServiceMode = (on: boolean): void => updateUi((u) => ({ ...u, serviceMode: on }), 0)

export function ServiceModeSwitch({ compact = false }: { compact?: boolean }) {
  const on = useServiceMode()
  const seg = (active: boolean) => `flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${active ? 'bg-preview text-onaccent shadow-sm' : 'text-muted hover:text-ink'}`
  return (
    <div role="radiogroup" aria-label="Mode" className="flex shrink-0 items-center rounded-lg border border-line bg-base p-0.5" data-service-mode={on ? 'service' : 'prepare'}>
      <button role="radio" aria-checked={!on} className={seg(!on)} onClick={() => setServiceMode(false)} title="Prepare: build and edit services, songs and slides"><PencilRuler size={13} aria-hidden />{!compact && 'Prepare'}</button>
      <button role="radio" aria-checked={on} className={seg(on)} onClick={() => setServiceMode(true)} title="Service: editing is locked, so nothing changes by accident during worship. Going live, screens, stream, timers and chat work as usual."><Lock size={13} aria-hidden />{!compact && 'Service'}</button>
    </div>
  )
}
