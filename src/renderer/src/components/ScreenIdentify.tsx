import { useEffect, useState } from 'react'
import { IDENTIFY_MS, SCREEN_ROLES, screenName, type ScreenNames, type ScreenRole } from '@shared/screenNames'

/**
 * Round 58: the screen's own name, big and centred, on the physical screen. It shows for five seconds when the screen opens and
 * whenever the operator presses Identify, so everyone knows which projector or TV is which. The window title carries the name too.
 */
export function ScreenIdentify({ role, names }: { role: ScreenRole; names: Partial<ScreenNames> | undefined }) {
  const [until, setUntil] = useState(() => Date.now() + IDENTIFY_MS)
  const [, tick] = useState(0)
  const name = screenName(names, role)
  useEffect(() => window.api.screens?.onIdentify((r) => { if (r === role || r === 'all') setUntil(Date.now() + IDENTIFY_MS) }), [role])
  useEffect(() => { document.title = `LeurCast · ${name}` }, [name])
  useEffect(() => {
    const left = until - Date.now()
    if (left <= 0) return
    const t = setTimeout(() => tick((n) => n + 1), left + 20)
    return () => clearTimeout(t)
  }, [until])
  if (Date.now() >= until) return null
  const own = name !== SCREEN_ROLES[role].role
  return (
    <div className="pointer-events-none fixed inset-0 z-[9999] flex items-center justify-center" data-screen-identify={role}>
      <div className="cd-identify flex flex-col items-center gap-[1.2vh] rounded-[2vh] border-[0.4vh] border-white/80 bg-black/80 px-[5vh] py-[3vh] text-center text-white shadow-2xl">
        <span className="text-[2.4vh] font-semibold uppercase tracking-[0.3em] text-white/70">LeurCast</span>
        <span className="text-[9vh] font-bold leading-none" data-screen-name>{name}</span>
        {own && <span className="text-[3vh] text-white/80">{SCREEN_ROLES[role].role}</span>}
      </div>
    </div>
  )
}
