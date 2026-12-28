import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, BookOpen, BookText, Cable, CircleHelp, ClipboardList, Compass, Film, GraduationCap, ListMusic, MapPin, Monitor, Music, Presentation, Radio, Search, Settings2, Smartphone, Timer, TriangleAlert, Volume2, type LucideIcon } from 'lucide-react'
import { HELP_TOPICS, type HelpTopic } from '@shared/help'
import { findHelp, groupOf, HELP_GROUPS, namesOf, PLACES, relatedTo, spotOf, topicIdsFor, type HelpGroup, type HelpGroupId, type PlaceId, type PlaceName } from '@shared/helpCenter'
import { Modal, ShortcutList } from './Panels'
import { BrandLockup } from '../components/Brand'
import { screenNow, showMe, useHelp } from './helpStore'
import { useOperator } from './store'
import { GuideText } from './GuideText'
import { TutorialsView } from './TutorialsView'
import { BookView } from './BookView'
import { TUTORIALS, tutorialSections } from '@shared/tutorials'
import { bookSections, type BookId } from '@shared/book'
import { BOOKS } from '@shared/manual'
import { resolveBindings } from '@shared/shortcuts'
import { useT } from './useT'

const GROUP_ICONS: Record<HelpGroupId, [LucideIcon, string]> = {
  start: [Compass, 'green'], songs: [Music, 'violet'], service: [ListMusic, 'blue'], slides: [Presentation, 'orange'], bible: [BookOpen, 'yellow'], media: [Film, 'red'], timers: [Timer, 'orange'],
  screens: [Monitor, 'blue'], phone: [Smartphone, 'green'], stream: [Radio, 'red'], sound: [Volume2, 'violet'], connect: [Cable, 'blue'], settings: [Settings2, 'yellow'], trouble: [TriangleAlert, 'orange']
}
const topicOf = (id: string): HelpTopic | undefined => HELP_TOPICS.find((t) => t.id === id)
const topicsOf = (g: HelpGroup): HelpTopic[] => Object.keys(g.topics).map(topicOf).filter((t): t is HelpTopic => !!t)

function Names({ names }: { names: PlaceName[] }) {
  const t = useT()
  return <>{names.map((n, i) => <Fragment key={i}>{i > 0 && ' › '}{'key' in n ? t(n.key) : n.text}</Fragment>)}</>
}
/** Where something is, in the words on the screen: Settings › Screens. */
export const PlacePath = ({ place }: { place: PlaceId }) => <Names names={PLACES[place]} />

/**
 * Round 210: the Help Center. It opens on what is in front (the screen's own topics, then the groups), finds topics in English or
 * Tagalog words even when they are misspelt, and "Show me" opens the screen a topic is about and points at the part. Opens with ?.
 */
export function HelpPanel() {
  const over = useHelp((s) => s.over)
  const dialog = useOperator((s) => s.dialog)
  const setDialog = useOperator((s) => s.setDialog)
  const [screen] = useState(screenNow)
  const [tab, setTab] = useState<'topics' | 'learn' | BookId | 'keys'>(() => (useHelp.getState().book?.id ?? (useHelp.getState().learn ? 'learn' : 'topics')))
  const [query, setQuery] = useState('')
  const [openId, setOpenId] = useState<string | null>(() => useHelp.getState().wanted)
  const [groupId, setGroupId] = useState<HelpGroupId | null>(() => { const w = useHelp.getState().wanted; return w ? groupOf(w)?.id ?? null : null })
  const input = useRef<HTMLInputElement>(null)
  const article = useRef<HTMLElement>(null)
  const list = useRef<HTMLUListElement>(null)
  useEffect(() => { useHelp.getState().set({ wanted: null, learn: false }); input.current?.focus() }, [])

  const close = (): void => { if (useHelp.getState().over) useHelp.getState().set({ over: false }); else setDialog(null) }
  const found = useMemo(() => findHelp(HELP_TOPICS, query), [query])
  const shortcuts = useOperator((s) => s.settings.shortcuts), language = useOperator((s) => s.settings.language)
  const sections = useMemo(() => Object.values(BOOKS).map((b) => ({ book: b, list: bookSections(b, { lang: language, keys: resolveBindings(shortcuts) }) })), [language, shortcuts])
  /** The handbook and the manual answer too: their best two places each for what was typed. */
  const inBook = useMemo(() => sections.flatMap(({ book, list }) => { const f = findHelp(list, query); return f.close ? [] : (f.topics.slice(0, 2) as typeof list).map((x) => ({ ...x, book })) }), [sections, query])
  const lessons = useMemo(() => tutorialSections({ lang: language, keys: resolveBindings(shortcuts) }), [language, shortcuts])
  const inLessons = useMemo(() => { const f = findHelp(lessons, query); return f.close ? [] : f.topics.slice(0, 1) }, [lessons, query])
  const openBook = (id: BookId, chapter: string | null, line?: string): void => { useHelp.getState().set({ book: { id, chapter, line } }); setTab(id) }
  const searching = query.trim().length > 0
  const group = HELP_GROUPS.find((g) => g.id === groupId) ?? null
  const here = useMemo(() => topicIdsFor(screen).map(topicOf).filter((t): t is HelpTopic => !!t), [screen])
  const rows = searching ? found.topics : group ? topicsOf(group) : []
  const topic = (openId ? topicOf(openId) : undefined) ?? rows[0] ?? null
  const home = !searching && !group
  useEffect(() => { article.current?.scrollTo({ top: 0 }) }, [topic?.id])
  useEffect(() => { list.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' }) }, [topic?.id, home])

  const goHome = (): void => { setQuery(''); setGroupId(null); setOpenId(null); input.current?.focus() }
  /** From a list on the first page, or a related topic: its own group opens around it. */
  const read = (id: string): void => { setTab('topics'); setQuery(''); setGroupId(groupOf(id)?.id ?? null); setOpenId(id) }
  const step = (d: number): void => { const i = rows.findIndex((r) => r.id === topic?.id), n = rows[Math.min(rows.length - 1, Math.max(0, i + d))]; if (n) setOpenId(n.id) }

  // Over an editor, its own keys (Delete, the arrows, Escape) must not hear what is typed here. The clicker keys are read before this.
  const keys = useRef<(e: KeyboardEvent) => void>(() => undefined)
  keys.current = (e) => {
    if (document.activeElement === input.current && !e.ctrlKey && !e.altKey && !e.metaKey && !home && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); step(e.key === 'ArrowDown' ? 1 : -1) }
    if (!over) return
    e.stopPropagation()
    if (e.key === 'Escape') { e.preventDefault(); close() }
  }
  useEffect(() => {
    const on = (e: KeyboardEvent): void => keys.current(e)
    window.addEventListener('keydown', on, true)
    return () => window.removeEventListener('keydown', on, true)
  }, [])

  const tabBtn = (id: typeof tab, label: string): React.ReactNode => <button role="tab" aria-selected={tab === id} className={tabCls(tab === id)} onClick={() => setTab(id)}>{label}</button>
  const tabCls = (on: boolean): string => `px-4 py-2 text-sm ${on ? 'border-b-2 border-preview text-ink' : 'text-muted hover:text-ink'}`
  const spot = topic ? spotOf(topic.id) : null
  // Leaving an editor by surprise is worse than one more click, so from there Help says where it is and leaves the editor open.
  const mayShow = !over || dialog === 'settings'
  const related = useMemo(() => (topic ? relatedTo(HELP_TOPICS, topic.id) : []), [topic])
  const row = (t: HelpTopic): React.ReactNode => (
    <li key={t.id}>
      <button onClick={() => setOpenId(t.id)} aria-current={topic?.id === t.id} data-help-topic={t.id} className={`block w-full border-b border-line px-3 py-2 text-left text-sm ${topic?.id === t.id ? 'bg-preview/15 text-ink' : 'text-muted hover:bg-raised hover:text-ink'}`}>{t.title}</button>
    </li>
  )

  return (
    <Modal title="Help" width={960} onClose={close}>
      <div className="flex h-[min(680px,calc(100vh-9rem))] flex-col gap-3" data-help-center={screen}>
        <div role="tablist" className="flex shrink-0 items-center gap-1 border-b border-line">
          {tabBtn('topics', 'Help topics')}{tabBtn('learn', 'Tutorials')}{tabBtn('handbook', 'Handbook')}{tabBtn('manual', 'Manual')}{tabBtn('keys', 'Keyboard shortcuts')}
          <span className="mb-1 ml-auto hidden sm:inline-flex" title="LeurCast"><BrandLockup height={22} /></span>
        </div>
        {tab === 'keys' ? <div className="min-h-0 overflow-auto pr-1"><ShortcutList /></div> : tab === 'learn' ? <TutorialsView mayStart={mayShow} /> : tab !== 'topics' ? <BookView key={tab} id={tab} mayShow={mayShow} onRead={read} /> : (
          <div className="flex min-h-0 flex-1 flex-col gap-3">
            <div className="flex shrink-0 items-center gap-2">
              {!home && <button type="button" onClick={goHome} data-help-home className="flex shrink-0 items-center gap-1.5 rounded-lg border border-line bg-raised px-3 py-2 text-sm text-ink hover:border-muted"><ArrowLeft size={15} aria-hidden /> All topics</button>}
              <label className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-line bg-base px-3 py-2 text-sm focus-within:border-preview">
                <Search size={15} aria-hidden className="shrink-0 text-muted" />
                <input ref={input} value={query} maxLength={120} onChange={(e) => { setQuery(e.target.value); setOpenId(null) }} placeholder="Search Help, in English or Tagalog: “chords”, “no sound”, “walang tunog”" aria-label="Search Help"
                  style={{ outline: 'none', boxShadow: 'none' /* the frame around it shows the focus */ }} className="min-w-0 flex-1 bg-transparent text-ink" />
                {query && <button className="text-xs text-muted hover:text-ink" onClick={() => { setQuery(''); setOpenId(null); input.current?.focus() }}>Clear</button>}
              </label>
            </div>

            {home ? (
              <div className="min-h-0 flex-1 overflow-auto pr-1" data-help-start>
                <section aria-label="For this screen" className="mb-4 rounded-xl border border-preview/40 bg-preview/5 p-3">
                  <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink"><CircleHelp size={16} aria-hidden className="text-preview" /> <span>For this screen: <Names names={namesOf(screen)} /></span></h3>
                  <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                    {here.map((t) => <li key={t.id}><button data-help-topic={t.id} onClick={() => read(t.id)} className="h-full w-full rounded-lg border border-line bg-panel px-3 py-2 text-left text-sm text-ink hover:border-preview">{t.title}</button></li>)}
                  </ul>
                </section>
                <button type="button" data-open-tutorials onClick={() => setTab('learn')} className="mb-2 flex w-full items-center gap-3 rounded-xl border border-line bg-raised/40 p-3 text-left hover:border-preview hover:bg-raised">
                  <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-ok/15"><GraduationCap size={18} className="text-ok" /></span>
                  <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-ink">Guided tutorials</span><span className="block text-xs text-muted">Learn by doing, a few minutes each: a card points at what to press and waits for you. {TUTORIALS.length} tutorials.</span></span>
                  <ArrowRight size={16} aria-hidden className="shrink-0 text-muted" />
                </button>
                <button type="button" data-open-handbook onClick={() => openBook('handbook', null)} className="mb-2 flex w-full items-center gap-3 rounded-xl border border-line bg-raised/40 p-3 text-left hover:border-preview hover:bg-raised">
                  <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-preview/15"><ClipboardList size={18} className="text-preview" /></span>
                  <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-ink">Live Event Operator Handbook</span><span className="block text-xs text-muted">A whole service, step by step: prepare, set up, run it, shut down, and what to do when something goes wrong. {BOOKS.handbook.chapters.length} chapters with checklists.</span></span>
                  <ArrowRight size={16} aria-hidden className="shrink-0 text-muted" />
                </button>
                <button type="button" data-open-manual onClick={() => openBook('manual', null)} className="mb-4 flex w-full items-center gap-3 rounded-xl border border-line bg-raised/40 p-3 text-left hover:border-preview hover:bg-raised">
                  <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-warn/15"><BookText size={18} className="text-warn" /></span>
                  <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-ink">User Manual</span><span className="block text-xs text-muted">Every button and setting in a table, with pictures. {BOOKS.manual.chapters.length} chapters so far: {BOOKS.manual.chapters.map((c) => c.title).join(', ')}.</span></span>
                  <ArrowRight size={16} aria-hidden className="shrink-0 text-muted" />
                </button>
                <h3 className="mb-2 text-sm font-semibold text-ink">Everything in LeurCast</h3>
                <ul className="grid grid-cols-1 gap-2 pb-1 sm:grid-cols-2 lg:grid-cols-3" aria-label="Groups of topics">
                  {HELP_GROUPS.map((g) => {
                    const [Icon, hue] = GROUP_ICONS[g.id]
                    return (
                      <li key={g.id}>
                        <button data-help-group={g.id} onClick={() => { setGroupId(g.id); setOpenId(null) }} className="flex h-full w-full items-start gap-3 rounded-xl border border-line bg-raised/40 p-3 text-left hover:border-muted hover:bg-raised">
                          <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-lg" style={{ background: `color-mix(in srgb, var(--ic-${hue}) 16%, transparent)`, color: `var(--ic-${hue})` }}><Icon size={18} style={{ color: `var(--ic-${hue})` }} /></span>
                          <span className="min-w-0"><span className="block text-sm font-semibold text-ink">{g.title}</span><span className="block text-xs text-muted">{g.blurb}</span><span className="mt-0.5 block text-[11px] text-muted">{Object.keys(g.topics).length} topics</span></span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </div>
            ) : (
              <div className="grid min-h-0 flex-1 grid-cols-[minmax(190px,270px)_minmax(0,1fr)] gap-4">
                <div className="flex min-h-0 flex-col gap-2">
                  <p role="status" className="shrink-0 px-1 text-xs text-muted" data-help-status>
                    {!searching ? <b className="text-ink">{group?.title}</b>
                      : found.topics.length === 0 ? 'Nothing found'
                        : <>{found.corrected && <>Showing results for <b className="text-ink">{found.corrected}</b>. </>}{found.close ? 'No topic has all of these words. The closest:' : `${found.topics.length} topic${found.topics.length === 1 ? '' : 's'}`}</>}
                  </p>
                  <ul ref={list} className="min-h-0 flex-1 overflow-auto rounded-lg border border-line" aria-label="Help topics">
                    {searching && inLessons.map((l) => (
                      <li key={l.id}><button data-in-tutorials={l.id} onClick={() => setTab('learn')} className="flex w-full items-start gap-2 border-b border-line px-3 py-2 text-left text-sm text-muted hover:bg-raised hover:text-ink"><GraduationCap size={14} aria-hidden className="mt-0.5 shrink-0 text-ok" /><span><span className="block">{l.title}</span><span className="block text-[11px]">Tutorial</span></span></button></li>
                    ))}
                    {searching && inBook.map((b) => (
                      <li key={b.id}><button data-in-handbook={b.id} onClick={() => openBook(b.book.id, b.chapter.id, String(b.block))} className="flex w-full items-start gap-2 border-b border-line px-3 py-2 text-left text-sm text-muted hover:bg-raised hover:text-ink">{b.book.id === 'manual' ? <BookText size={14} aria-hidden className="mt-0.5 shrink-0 text-warn" /> : <ClipboardList size={14} aria-hidden className="mt-0.5 shrink-0 text-preview" />}<span className="min-w-0"><span className="block">{b.title}</span><span className="block text-[11px]">{b.book.tab} › {b.chapter.title}</span></span></button></li>
                    ))}
                    {rows.map(row)}
                    {rows.length === 0 && inBook.length === 0 && inLessons.length === 0 && <li className="px-3 py-4 text-sm text-muted">Nothing matches “{query}”. Try one word, like “song”, “screen” or “phone”, or look through All topics.</li>}
                  </ul>
                </div>
                <article ref={article} className="min-h-0 overflow-auto pr-2 text-sm" aria-label={topic?.title}>
                  {topic && rows.length > 0 && (
                    <>
                      <h3 className="mb-2 text-[16px] font-semibold text-ink">{topic.title}</h3>
                      {spot && (
                        <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-line bg-raised/40 px-3 py-2">
                          <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted"><MapPin size={14} aria-hidden className="shrink-0 text-preview" /> <span>Where it is: <b className="text-ink"><PlacePath place={spot.place} /></b></span></span>
                          {mayShow
                            ? <button type="button" data-show-me={topic.id} onClick={() => void showMe(topic.id)} title="Opens the screen and points at it. Nothing is pressed or sent live." className="ml-auto rounded-lg bg-preview px-3.5 py-1.5 text-xs font-semibold text-onaccent">Show me</button>
                            : <span className="ml-auto text-xs text-muted">Close the editor to use Show me.</span>}
                        </div>
                      )}
                      {TUTORIALS.filter((x) => x.topics.includes(topic.id)).slice(0, 2).map((x) => (
                        <button key={x.id} type="button" data-practise={x.id} onClick={() => setTab('learn')} className="mb-3 mr-2 inline-flex items-center gap-1.5 rounded-full border border-ok/50 bg-ok/10 px-3 py-1 text-xs text-ink hover:border-ok"><GraduationCap size={13} aria-hidden /> Practise this: {x.title}</button>
                      ))}
                      <GuideText blocks={topic.blocks} read={read} show={mayShow ? (id) => void showMe(id) : null} />
                      {related.length > 0 && (
                        <section aria-label="Related topics" className="mt-4 border-t border-line pt-3 pb-2">
                          <h4 className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-muted">Related topics</h4>
                          <ul className="flex flex-wrap gap-1.5">{related.map((r) => <li key={r.id}><button data-help-related={r.id} onClick={() => read(r.id)} className="rounded-full border border-line bg-raised px-3 py-1 text-xs text-ink hover:border-muted">{r.title}</button></li>)}</ul>
                        </section>
                      )}
                    </>
                  )}
                </article>
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  )
}
