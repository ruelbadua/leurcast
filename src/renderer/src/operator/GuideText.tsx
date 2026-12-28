import { Fragment } from 'react'
import { Check, Copy, GraduationCap, Lightbulb, MousePointerClick } from 'lucide-react'
import { keyNames, parseInline, placeText, rowTitle, type Block } from '@shared/guide'
import { helpTitle, TABLE_HEAD } from '@shared/book'
import { resolveBindings } from '@shared/shortcuts'
import type { Key } from '@shared/i18n'
import { tutorialOf } from '@shared/tutorials'
import { runTutorial } from './helpStore'
import { toast } from './Toasts'
import { whyNotNow } from './tutorialStore'
import { useOperator } from './store'
import { useT } from './useT'

/** The pictures of the manual by file name. They are files beside the window's own, read when they come into view. */
const PICTURES = Object.fromEntries(Object.entries(import.meta.glob<string>('../../../guide/manual/pictures/*.webp', { query: '?url', import: 'default', eager: true })).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1), url]))

interface Links {
  /** Opens a help topic. */
  read: (topicId: string) => void
  /** Points at the subject of a topic; null where that would close what is open. */
  show: ((topicId: string) => void) | null
}
export interface Ticks { has: (text: string) => boolean; flip: (text: string) => void }

/** One text of src/guide: names of keys, buttons and pages are filled in as they are on this computer. */
function Inline({ text, read, show }: Links & { text: string }) {
  const t = useT()
  const shortcuts = useOperator((s) => s.settings.shortcuts), lang = useOperator((s) => s.settings.language)
  return (
    <>
      {parseInline(text).map((s, i) => {
        switch (s.t) {
          case 'text': return <Fragment key={i}>{s.text}</Fragment>
          case 'bold': return <b key={i} className="font-semibold text-ink">{s.text}</b>
          case 'ui': return <b key={i} dir="auto" className="font-semibold text-ink">{t(s.key as Key)}</b>
          case 'at': return <b key={i} dir="auto" className="font-semibold text-ink">{placeText(s.place, lang)}</b>
          case 'key': {
            const keys = keyNames(s.id, resolveBindings(shortcuts))
            return keys.length === 0 ? <Fragment key={i}>no key</Fragment>
              : <Fragment key={i}>{keys.map((k, n) => <Fragment key={k}>{n > 0 && ' or '}<kbd className="whitespace-nowrap rounded-md border border-line bg-raised px-1.5 py-px font-sans text-[0.92em] font-semibold text-ink">{k}</kbd></Fragment>)}</Fragment>
          }
          case 'read': return <button key={i} type="button" data-guide-read={s.topic} onClick={() => read(s.topic)} className="text-left text-preview underline decoration-preview/40 underline-offset-2 hover:decoration-preview">{helpTitle(s.topic)}</button>
          case 'try': return <button key={i} type="button" data-guide-try={s.tutorial} title={tutorialOf(s.tutorial)?.about} onClick={() => { const why = whyNotNow(); if (why) toast(why, 'info'); else runTutorial(s.tutorial) }}
            className="ml-1 inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-ok/50 bg-ok/10 px-2 py-px align-baseline text-xs font-semibold text-ink hover:border-ok"><GraduationCap size={12} aria-hidden /> {tutorialOf(s.tutorial)?.title}</button>
          case 'show': return show && <button key={i} type="button" data-guide-show={s.topic} onClick={() => show(s.topic)} title={`Show me: ${helpTitle(s.topic)}. Nothing is pressed or sent live.`} aria-label={`Show me: ${helpTitle(s.topic)}`}
            className="ml-1 inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-preview/50 bg-preview/10 px-2 py-px align-baseline text-xs font-semibold text-ink hover:border-preview hover:bg-preview/20"><MousePointerClick size={12} aria-hidden /> Show me</button>
        }
      })}
    </>
  )
}

/** Headings, steps, points, tips and checklists. Used by the help topics, the operator handbook and the user manual. */
export function GuideText({ blocks, ticks, ...links }: Links & { blocks: Block[]; ticks?: Ticks }) {
  const line = (text: string): React.ReactNode => <Inline text={text} {...links} />
  return (
    <div className="text-ink/85">
      {blocks.map((b, i) => {
        switch (b.t) {
          case 'h3': return <h4 key={i} data-guide-block={i} className="mb-2 mt-5 text-[15px] font-semibold text-ink first:mt-0">{line(b.text)}</h4>
          case 'h4': return <h5 key={i} data-guide-block={i} className="mb-1.5 mt-4 text-sm font-semibold text-ink first:mt-0">{line(b.text)}</h5>
          case 'p': return <p key={i} className="mb-2.5 leading-relaxed">{line(b.text)}</p>
          case 'note': return <p key={i} className="my-3 flex gap-2.5 rounded-lg border border-warn/40 bg-warn/10 px-3 py-2 leading-relaxed"><Lightbulb size={16} aria-hidden className="mt-1 shrink-0 text-warn" /><span>{line(b.text)}</span></p>
          case 'copy': return (
            <div key={i} className="relative mb-3 rounded-lg border border-line bg-base">
              <pre className="max-h-32 overflow-auto whitespace-pre-wrap px-3 py-2 font-mono text-xs leading-snug text-ink">{b.text}</pre>
              <button type="button" data-guide-copy onClick={() => void navigator.clipboard.writeText(b.text).then(() => toast('Copied. Press Ctrl+V in the field.'))} className="absolute right-1.5 top-1.5 flex items-center gap-1 rounded-md border border-line bg-raised px-2 py-1 text-xs text-ink hover:border-muted"><Copy size={12} aria-hidden /> Copy</button>
            </div>
          )
          case 'write': return <p key={i} className="mb-1.5 flex items-end gap-2"><span>{line(b.text)}</span><span aria-hidden className="min-w-16 flex-1 border-b border-line" /></p>
          case 'steps': return (
            <ol key={i} className="mb-3 flex flex-col gap-1.5">
              {b.items.map((s, n) => <li key={n} className="flex gap-2.5 leading-relaxed"><span aria-hidden className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-preview/15 text-xs font-bold text-ink">{n + 1}</span><span className="min-w-0">{line(s)}</span></li>)}
            </ol>
          )
          case 'list': return <ul key={i} className="mb-3 flex list-disc flex-col gap-1.5 pl-6 marker:text-muted">{b.items.map((s, n) => <li key={n} className="leading-relaxed">{line(s)}</li>)}</ul>
          case 'table': {
            const cols = Math.max(...b.rows.map((r) => r.length))
            return (
              <table key={i} data-guide-table className="mb-4 w-full border-collapse text-left">
                <thead><tr>{TABLE_HEAD.slice(0, cols).map((h, c) => <th key={h} scope="col" className={`border-b border-line pb-1.5 pr-3 text-xs font-semibold text-muted ${c === 0 ? 'w-[28%]' : c === 2 ? 'w-[18%] pr-0' : ''}`}>{h}</th>)}</tr></thead>
                <tbody>
                  {b.rows.map((r, n) => (
                    <tr key={n} className="border-b border-line align-top">
                      <th scope="row" className={`py-1.5 pr-3 ${r[0].startsWith('(') ? 'font-normal text-muted' : 'font-semibold text-ink'}`}>{line(rowTitle(r[0]))}</th>
                      {Array.from({ length: cols - 1 }, (_, c) => <td key={c} className={`py-1.5 leading-relaxed ${c === 0 ? 'pr-3' : 'text-muted'}`}>{line(r[c + 1] ?? '')}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            )
          }
          case 'picture': return PICTURES[b.file] ? (
            <figure key={i} className="my-4">
              <img src={PICTURES[b.file]} alt="" loading="lazy" draggable={false} data-guide-picture={b.file} className="mx-auto block h-auto max-h-[420px] max-w-full rounded-lg border border-line" />
              <figcaption className="mt-1.5 text-center text-xs text-muted">{line(b.text)}</figcaption>
            </figure>
          ) : null
          case 'checks': return (
            <ul key={i} className="mb-3 flex flex-col gap-1">
              {b.items.map((s, n) => {
                const on = !!ticks?.has(s)
                return (
                  <li key={n} className={`flex items-start gap-2.5 rounded-lg px-1.5 py-1 leading-relaxed ${on ? 'text-muted' : ''}`}>
                    <label className="relative mt-0.5 grid h-5 w-5 shrink-0 cursor-pointer place-items-center">
                      <input type="checkbox" className="peer absolute inset-0 m-0 cursor-pointer appearance-none rounded-md border-2 border-muted checked:border-ok checked:bg-ok/20" checked={on} onChange={() => ticks?.flip(s)} aria-labelledby={`tick-${i}-${n}`} data-guide-tick />
                      {on && <Check size={14} aria-hidden className="pointer-events-none relative text-ok" />}
                    </label>
                    <span id={`tick-${i}-${n}`} className="min-w-0">{line(s)}</span>
                  </li>
                )
              })}
            </ul>
          )
        }
      })}
    </div>
  )
}
