import { useEffect, useRef, useState } from 'react'
import { ChevronDown, ChevronUp, MessageSquare } from 'lucide-react'
import { MAX_CHAT_TEXT } from '@shared/chat'
import { useChat } from './chatStore'
import { LookSelect, ReadyMessages, ScreenButtons, ShowingNow, StaysSelect } from './ScreenMessage'
import { useOperator } from './store'

const chip = 'rounded-sm border px-2 py-0.5 text-xs border-line bg-raised hover:border-muted'
const time = (at: number): string => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

/** Messages from phones on the network, and the operator's. Any of them, or what is being typed, can be put on a screen with one click. */
export function ChatBar({ floating = false }: { floating?: boolean } = {}) {
  const { messages, unread, open: stripOpen, setOpen, send, clear } = useChat()
  const open = floating || stripOpen
  const remoteOn = useOperator((s) => s.settings.network.remoteEnabled)
  const [text, setText] = useState('')
  const listRef = useRef<HTMLDivElement>(null)
  useEffect(() => { const el = listRef.current; if (el && open) el.scrollTop = el.scrollHeight }, [messages.length, open])
  const last = messages.length ? messages[messages.length - 1] : null
  const submit = (): void => { const t = text.trim(); if (!t || !remoteOn) return; void send(t); setText('') }

  return (
    <section aria-label="Chat with phones" className={floating ? '' : 'border-t border-line bg-panel'}>
      <div className="flex items-center gap-3 px-4 py-1 text-xs text-muted">
        {!floating && <button aria-expanded={open} onClick={() => setOpen(!open)} className="flex items-center gap-1 rounded-sm px-1.5 py-1 text-ink hover:bg-raised">
          {open ? <ChevronDown size={14} /> : <ChevronUp size={14} />} <MessageSquare size={13} aria-hidden /> Phone chat
          {unread > 0 && <span className="ml-1 rounded-full bg-live px-1.5 text-[10px] font-bold text-white" role="status" aria-label={`${unread} new message${unread === 1 ? '' : 's'}`}>{unread}</span>}
        </button>}
        {!remoteOn && <span>Turn on the phone remote in Settings to chat with phones. Messages to the screens work without it.</span>}
        {remoteOn && !open && last && <span className="truncate">{last.name}: {last.text}</span>}
        {remoteOn && !open && !last && <span>No messages yet.</span>}
      </div>
      {open && (
        <div className="flex flex-col gap-2 px-4 pb-2 text-xs">
          <div ref={listRef} className="flex max-h-40 flex-col gap-1 overflow-auto rounded-sm border border-line bg-base p-2" role="log" aria-live="polite">
            {messages.length === 0 && <p className="text-muted">No messages yet. Phones signed in to the remote can send you a note, and you can reply here.</p>}
            {messages.map((m) => (
              <div key={m.id} className="flex items-start gap-2">
                <span className="w-16 shrink-0 whitespace-nowrap text-muted tabular-nums">{time(m.at)}</span>
                <span className={`w-24 shrink-0 truncate font-semibold ${m.from === 'operator' ? 'text-preview' : 'text-ink'}`} title={m.name}>{m.name}</span>
                <span className="min-w-0 flex-1 wrap-break-word text-ink">{m.text}</span>
                <span className="flex shrink-0 gap-1"><ScreenButtons text={m.text} /></span>
              </div>
            ))}
          </div>
          <form className="flex flex-wrap gap-1.5" onSubmit={(e) => { e.preventDefault(); submit() }}>
            <input aria-label="Reply to phones" value={text} maxLength={MAX_CHAT_TEXT} onChange={(e) => setText(e.target.value)} placeholder="Type a message: to the phones, or straight to a screen…"
              className="min-w-0 basis-60 grow rounded-sm border border-line bg-base px-2 py-1 text-sm text-ink" />
            <button type="submit" className={chip} disabled={!text.trim() || !remoteOn} title={remoteOn ? 'Send this to everyone on the phone remote (Enter)' : 'The phone remote is off'}>Send to phones</button>
            <button type="button" className={chip} disabled={messages.length === 0} onClick={() => void clear()}>Clear chat</button>
          </form>
          <div className="flex flex-wrap items-center gap-1.5" data-chat-screen>
            <span className="text-muted">Show on a screen:</span>
            <ScreenButtons text={text} targets={['audience', 'stage', 'both']} onSent={() => setText('')} />
            <StaysSelect />
            <LookSelect />
          </div>
          <ReadyMessages />
          <ShowingNow />
        </div>
      )}
    </section>
  )
}
