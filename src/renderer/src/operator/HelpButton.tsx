import { CircleHelp } from 'lucide-react'
import { useT } from './useT'

/** Round 210: the ? on every screen, editor and Settings: Help opens at the topics about what is in front. (Loaded when pressed.) */
export function HelpButton({ what, bar = false }: { what: string; bar?: boolean }) {
  const t = useT(), label = `${t('top.helpHere')}: ${what}`
  return (
    <button type="button" data-help-here aria-label={label} title={label} onClick={() => void import('./helpStore').then((m) => m.openHelp())}
      className={bar ? 'grid w-10 shrink-0 place-items-center text-muted hover:text-preview' : 'rounded-lg p-1.5 text-muted hover:bg-raised hover:text-ink'}><CircleHelp size={bar ? 17 : 18} aria-hidden /></button>
  )
}
