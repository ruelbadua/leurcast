import { useT } from './useT'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { create } from 'zustand'
import { Mic, MicOff, MessageSquare, Radio, Timer, Video, X, Zap } from 'lucide-react'
import { activeMessages } from '@shared/overlays'
import { sceneUsesCamera } from '@shared/camera'
import { OverlayBar } from './OverlayBar'
import { ChatBar } from './ChatBar'
import { ViewerChatBar } from './ViewerChatBar'
import { CameraStrip } from './CameraViews'
import { QuickShow } from './QuickShow'
import { MicPicker, useMic } from './MicPicker'
import { useOverlays } from './overlayStore'
import { useChat } from './chatStore'
import { useOperator } from './store'
import { useUi } from './uiPrefs'

/** The tools that float above the control bar instead of stacking under the slides. Round 67: Quick show first. */
export const FLOATING_STRIPS = ['quick', 'overlays', 'chat', 'viewerChat', 'camera', 'mic'] as const
export type FloatingTool = (typeof FLOATING_STRIPS)[number]

export const useFloating = create<{ open: FloatingTool | null; toggle: (t: FloatingTool) => void; close: () => void }>((set, get) => ({
  open: null,
  toggle: (t) => set({ open: get().open === t ? null : t }),
  close: () => set({ open: null })
}))

const TITLE: Record<FloatingTool, string> = { quick: 'Quick show: text, photo or video', overlays: 'Timers, messages and props', chat: 'Chat', viewerChat: 'Viewer chat', camera: 'Camera on', mic: 'Microphone for the stream and recordings' }

/** Which tools are available now (set up and not hidden in Settings > Screen layout). */
function useAvailable(): FloatingTool[] {
  const hidden = useUi().hidden
  const viewerOn = useOperator((s) => !!s.settings.viewerChat?.on)
  const cam = useOperator((s) => s.settings.camera)
  const camOn = cam.deviceId !== '' || (cam.sources ?? []).length > 0 || sceneUsesCamera(cam.screen) || sceneUsesCamera(cam.stream) || !!(cam.ptz && cam.ptz.mode !== 'off')
  // Phone chat and viewer chat share one Chat button (with a tab for each), shown when either is in use.
  const chatOn = !hidden.includes('chat') || (viewerOn && !hidden.includes('viewerChat'))
  return FLOATING_STRIPS.filter((t) => t !== 'viewerChat' && (t !== 'chat' || chatOn) && (t === 'chat' || !hidden.includes(t)) && (t !== 'camera' || camOn))
}

/** Phones and Viewers in one panel. */
function ChatTabs() {
  const hidden = useUi().hidden
  const viewerOn = useOperator((s) => !!s.settings.viewerChat?.on) && !hidden.includes('viewerChat')
  const phonesOn = !hidden.includes('chat')
  const [tab, setTab] = useState<'phones' | 'viewers'>(phonesOn ? 'phones' : 'viewers')
  const both = viewerOn && phonesOn
  const shown = both ? tab : phonesOn ? 'phones' : 'viewers'
  return (
    <div>
      {both && (
        <div role="tablist" aria-label="Chat" className="mx-4 mb-1 flex gap-1 border-b border-line">
          {(['phones', 'viewers'] as const).map((t) => (
            <button key={t} role="tab" aria-selected={shown === t} onClick={() => setTab(t)}
              className={`px-3 py-1.5 text-sm ${shown === t ? 'border-b-2 border-preview font-semibold text-ink' : 'text-muted hover:text-ink'}`}>{t === 'phones' ? 'Phones (team)' : 'Viewers (online)'}</button>
          ))}
        </div>
      )}
      {shown === 'phones' ? <ChatBar floating /> : <ViewerChatBar floating />}
    </div>
  )
}

/**
 * Small buttons beside Black screen: Timers, Chat, Viewers and Camera. Each opens its panel floating above the control bar
 * (one at a time; click again, press Escape or the × to fold it away). Badges show what needs attention while folded.
 */
export function FloatingToolButtons({ compact }: { compact: boolean }) {
  const tr = useT()
  const available = useAvailable()
  const open = useFloating((s) => s.open)
  const toggle = useFloating((s) => s.toggle)
  const unread = useChat((s) => s.unread)
  const mic = useMic() // Round 163: the chosen microphone shows on its button
  const ov = useOverlays((s) => s.state)
  const showing = activeMessages(ov, Date.now()).length + ov.props.length
  if (available.length === 0) return null
  const meta: Record<FloatingTool, { icon: ReactNode; short: string; badge: number }> = {
    quick: { icon: <Zap size={16} aria-hidden />, short: tr('ui.quick'), badge: 0 },
    overlays: { icon: <Timer size={16} aria-hidden />, short: tr('ui.timers'), badge: showing },
    chat: { icon: <MessageSquare size={16} aria-hidden />, short: tr('ui.chat'), badge: unread },
    viewerChat: { icon: <Radio size={16} aria-hidden />, short: tr('ui.viewers'), badge: 0 },
    camera: { icon: <Video size={16} aria-hidden />, short: tr('ui.camera'), badge: 0 },
    mic: { icon: mic.device ? <Mic size={16} aria-hidden className={mic.view.use !== 'none' ? 'text-live' : undefined} /> : <MicOff size={16} aria-hidden />, short: tr('ui.mic'), badge: mic.view.found === false || mic.silent ? 1 : 0 }
  }
  return (
    <div className="flex shrink-0 items-center gap-1" role="group" aria-label="Floating tools" data-floating-tools>
      {available.map((t) => {
        const m = meta[t]; const on = open === t
        return (
          <button key={t} aria-pressed={on} aria-label={TITLE[t]} title={t === 'mic' ? `Microphone: ${mic.device ? `${mic.view.label}${mic.view.found === false ? ' (not plugged in)' : ''}${mic.silent ? ' (no sound comes from it)' : ''}` : 'none chosen'}${mic.view.use !== 'none' ? ` · in use by the ${mic.view.use}` : ''} (click to choose)` : `${TITLE[t]} (opens above the control bar)`} data-tool={t} onClick={() => toggle(t)}
            className={`relative flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-2 text-sm transition-colors ${on ? 'border-preview bg-preview/15 text-ink' : 'border-line bg-raised text-ink hover:border-muted'}`}>
            {m.icon}{!compact && <span>{m.short}</span>}
            {m.badge > 0 && <span className={`absolute -right-1.5 -top-1.5 min-w-[18px] rounded-full px-1 text-center text-[10px] font-bold leading-[18px] ${t === 'chat' ? 'bg-live text-white' : 'bg-warn text-black'}`}>{t === 'mic' ? '!' : m.badge}</span>}
          </button>
        )
      })}
    </div>
  )
}

/** The open tool, floating above the bottom-right of the window. */
export function FloatingToolPanel() {
  const open = useFloating((s) => s.open)
  const close = useFloating((s) => s.close)
  const available = useAvailable()
  const box = useRef<HTMLDivElement>(null)
  const shown = open && available.includes(open) ? open : null
  useEffect(() => {
    if (!shown) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('[aria-modal="true"]')) close() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [shown, close])
  if (!shown) return null
  return (
    <div ref={box} role="dialog" aria-label={TITLE[shown]} data-floating-panel={shown}
      className="fixed bottom-[76px] right-4 z-40 flex max-h-[min(60vh,520px)] w-[min(720px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-line bg-panel shadow-2xl motion-safe:animate-[fadein_.15s_ease]">
      <div className="flex items-center gap-2 border-b border-line px-4 py-2">
        <b className="text-sm text-ink">{TITLE[shown]}</b>
        <button data-tool-close aria-label={`Close ${TITLE[shown]}`} title="Close (Esc)" onClick={close} className="ml-auto rounded-lg p-1 text-muted hover:bg-raised hover:text-ink"><X size={16} /></button>
      </div>
      <div className="min-h-0 overflow-auto py-1">
        {shown === 'quick' && <QuickShow />}
        {shown === 'overlays' && <OverlayBar floating />}
        {shown === 'chat' && <ChatTabs />}
        {shown === 'camera' && <CameraStrip />}
        {shown === 'mic' && <div className="px-4 py-2"><MicPicker /></div>}
      </div>
    </div>
  )
}
