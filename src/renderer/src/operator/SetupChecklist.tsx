import { useEffect, useState, type ReactNode } from 'react'
import { outputsInUse } from '@shared/audioRoutes'
import { CheckCircle2, Circle, AlertTriangle, Monitor, Radio, Volume2, MessageSquare, Archive } from 'lucide-react'
import { DEFAULT_VIEWER_CHAT } from '@shared/viewerChat'
import { Modal } from './Panels'
import { useOperator } from './store'
import { openSettingsAt } from './SettingsDialog'
import { openMode } from './navigation'
import { useControlTab } from './ControlViews'

type State = 'ok' | 'todo' | 'optional'
interface Item { id: string; icon: typeof Monitor; title: string; state: State; text: string; action: ReactNode }

const btn = 'shrink-0 rounded-lg border border-line bg-raised px-3 py-1.5 text-sm text-ink transition-colors hover:border-muted'
const STATE_ICON: Record<State, ReactNode> = {
  ok: <CheckCircle2 size={18} className="text-ok" aria-label="Ready" />,
  todo: <AlertTriangle size={18} className="text-warn" aria-label="Needs a look" />,
  optional: <Circle size={18} className="text-muted" aria-label="Optional" />
}

/**
 * The first-run checklist: the five things to check before the first service (screens, stream, sound, chat, backup).
 * Each line reads the real state (displays found, a stream key saved, the chosen speakers, the chat channel) and
 * has one button to the place where it is set. It opens once after the tour, and is always in Help.
 */
export function SetupChecklist() {
  const { settings, displays, audience, setDialog, saveSetting, toggleAudience } = useOperator()
  const [streamKey, setStreamKey] = useState<boolean | null>(null)
  useEffect(() => { void window.api.stream.keyInfo().then((k) => setStreamKey(!!k?.hasKey)).catch(() => setStreamKey(false)) }, [])
  const go = (fn: () => void) => () => { setDialog(null); fn() }
  const control = (tab: 'stream' | 'audio') => go(() => { void openMode('control'); useControlTab.getState().set(tab) })
  const chat = settings.viewerChat ?? DEFAULT_VIEWER_CHAT
  const out = settings.audioOutput
  const items: Item[] = [
    {
      id: 'screens', icon: Monitor, title: 'Screens',
      state: displays.length >= 2 && audience.open ? 'ok' : 'todo',
      text: displays.length >= 2
        ? `${displays.length} displays found.${audience.open ? ' The audience screen is open.' : ' Open the audience screen to check it reaches the projector.'}`
        : 'Only one display found. Connect the projector or TV (set it to “extend”), then choose it here.',
      action: <>
        {displays.length >= 2 && !audience.open && <button className={btn} onClick={() => void toggleAudience()}>Open audience screen</button>}
        <button className={btn} onClick={go(() => openSettingsAt('displays'))}>Displays…</button>
      </>
    },
    {
      id: 'stream', icon: Radio, title: 'Live stream',
      state: streamKey ? 'ok' : 'optional',
      text: streamKey ? `Stream key saved for ${settings.stream.url.replace(/^\w+:\/\//, '').split('/')[0]}. Use Test connection before the service.` : 'Not set up. Paste the stream key from YouTube Studio (or Facebook, Twitch) if you stream.',
      action: <button className={btn} onClick={control('stream')}>Streaming…</button>
    },
    {
      id: 'sound', icon: Volume2, title: 'Sound',
      state: outputsInUse(out) > 1 || out?.media || out?.music ? 'ok' : 'optional',
      text: `Videos play through ${out?.mediaLabel || 'the computer’s default speakers'}; background music through ${out?.musicLabel || 'the default speakers'}.${outputsInUse(out) > 2 ? ` ${outputsInUse(out)} outputs in use (Settings › Audio shows each sound).` : ''}`,
      action: <button className={btn} onClick={control('audio')}>Sound output…</button>
    },
    {
      id: 'chat', icon: MessageSquare, title: 'Viewer chat',
      state: chat.on && (chat.youtube || chat.twitch || chat.facebook) ? 'ok' : 'optional',
      text: chat.on && (chat.youtube || chat.twitch || chat.facebook) ? `Reading the chat from ${[chat.youtube && 'YouTube', chat.twitch && 'Twitch', chat.facebook && 'Facebook'].filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' and $1')}.` : 'Off. Enter your YouTube channel (@name), Twitch channel or Facebook Page token to show online comments.',
      action: <button className={btn} onClick={control('stream')}>Chat…</button>
    },
    {
      id: 'backup', icon: Archive, title: 'Backup',
      state: 'optional',
      text: 'Keep a copy of songs, services, media and settings on a USB stick or another drive.',
      action: <button className={btn} onClick={go(() => openSettingsAt('data'))}>Back up…</button>
    }
  ]
  const ready = items.filter((i) => i.state === 'ok').length
  const close = () => setDialog(null)
  return (
    <Modal title="Before your first service" width={620}>
      <div className="flex flex-col gap-3" data-checklist>
        <p className="text-sm text-muted">{ready} of {items.length} ready. Each line shows what LeurCast finds now; the button opens where it is set.</p>
        <ul className="flex flex-col gap-2">
          {items.map((i) => (
            <li key={i.id} data-check={i.id} data-state={i.state} className="flex items-center gap-3 rounded-xl border border-line bg-raised/40 p-3">
              {STATE_ICON[i.state]}
              <i.icon size={18} aria-hidden className="shrink-0 text-muted" />
              <div className="min-w-0 flex-1"><b className="block text-sm text-ink">{i.title}</b><span className="block text-xs text-muted">{i.text}</span></div>
              <div className="flex flex-wrap justify-end gap-1.5">{i.action}</div>
            </li>
          ))}
        </ul>
        <div className="flex items-center gap-2 pt-1">
          <span className="text-xs text-muted">Always available from Help.</span>
          <button className={`${btn} ml-auto`} onClick={() => { void saveSetting('setupChecklistDone', true); close() }}>Don’t show again</button>
          <button className="rounded-lg bg-preview px-4 py-1.5 text-sm font-semibold text-onaccent hover:brightness-110" onClick={close}>Close</button>
        </div>
      </div>
    </Modal>
  )
}
