import { useEffect, useState } from 'react'
import { IDENTIFY_FADE_MS, IDENTIFY_MS, SCREEN_ROLES, screenName, type ScreenNames, type ScreenRole } from '@shared/screenNames'
import logo from '../assets/brand/logo-mark-horizontal-on-dark.svg'

/**
 * Round 58: the screen's own name, big and centred, on the physical screen. It shows when the screen opens and whenever the
 * operator presses Identify, so everyone knows which projector or TV is which. The window title carries the name too.
 * Round 163: the LeurCast logo (brand kit, horizontal, for dark backgrounds) instead of the word, for 2.5 s, fading out by itself.
 * The card is dark and frosted with a light edge, so it reads the same over a white slide, a black screen or a moving video.
 */
export function ScreenIdentify({ role, names }: { role: ScreenRole; names: Partial<ScreenNames> | undefined }) {
  const [until, setUntil] = useState(() => Date.now() + IDENTIFY_MS)
  const [shown, setShown] = useState(0) // a new number restarts the entrance animation when Identify is pressed again
  const [, tick] = useState(0)
  const name = screenName(names, role)
  useEffect(() => window.api.screens?.onIdentify((r) => { if (r === role || r === 'all') { setUntil(Date.now() + IDENTIFY_MS); setShown((n) => n + 1) } }), [role])
  useEffect(() => { document.title = `LeurCast · ${name}` }, [name])
  useEffect(() => {
    const left = until - Date.now()
    if (left <= 0) return
    // One wake-up when the fade-out starts, one when it is over.
    const ts = [left - IDENTIFY_FADE_MS, left + 20].filter((ms) => ms > 0).map((ms) => setTimeout(() => tick((n) => n + 1), ms))
    return () => ts.forEach(clearTimeout)
  }, [until])
  const left = until - Date.now()
  if (left <= 0) return null
  const own = name !== SCREEN_ROLES[role].role
  return (
    <div className="pointer-events-none fixed inset-0 z-[9999] flex items-center justify-center" data-screen-identify={role}>
      <div
        key={shown}
        className={`${left <= IDENTIFY_FADE_MS ? 'cd-identify-out' : 'cd-identify'} flex min-w-[46vh] flex-col items-center rounded-[2.2vh] border-[0.25vh] border-white/25 bg-[#0b1220]/90 px-[6vh] pb-[3.4vh] pt-[3.6vh] text-center text-white shadow-[0_2vh_6vh_rgba(0,0,0,0.55)] ring-1 ring-black/40 backdrop-blur-md`}
      >
        <img src={logo} alt="LeurCast" draggable={false} className="h-[5.2vh] w-auto select-none" data-screen-logo />
        <span className="my-[2.4vh] h-[0.2vh] w-[12vh] rounded-full bg-[#f08a4b]" aria-hidden />
        <span className="max-w-[80vw] text-[7.5vh] font-bold leading-[1.05] tracking-tight" data-screen-name>{name}</span>
        {own && <span className="mt-[1.2vh] text-[2.8vh] font-medium uppercase tracking-[0.18em] text-white/70" data-screen-role>{SCREEN_ROLES[role].role}</span>}
      </div>
    </div>
  )
}
