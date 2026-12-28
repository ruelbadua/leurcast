import { blockTexts, guideLines, parseBlocks, plainText, type Block, type GuideNames } from './guide'
import type { PlaceId } from './helpCenter'

/**
 * Round 212: guided tutorials. The words and the steps are in src/guide/tutorials/*.md; this file has the two lists the texts choose
 * from: the parts of the window a step can point at, and the ways LeurCast can see that a step is done. A tutorial never presses
 * anything: it points, waits until the person has done it, and goes on.
 */

/** A part to point at: the first of the selectors that shows, and the page it is on (for "Take me there"). */
export interface TutorialPart { at: string[]; place?: PlaceId }
const part = (id: string, place?: PlaceId, ...more: string[]): TutorialPart => ({ at: [`[data-part="${id}"]`, ...more], ...(place ? { place } : {}) })
const sel = (at: string | string[], place?: PlaceId): TutorialPart => ({ at: typeof at === 'string' ? [at] : at, ...(place ? { place } : {}) })
const page = (id: string): TutorialPart => sel(`[data-module="${id}"]`)

export const TUTORIAL_PARTS = {
  // the bars
  'page-songs': page('songs'), 'page-playlists': page('playlist'), 'page-bible': page('scripture'), 'page-timers': page('overlays'), 'page-audience': page('audience'),
  rehearsal: sel('[data-tour="rehearsal"]'), 'audience-button': sel('[data-tour="audience"]'), 'stage-button': part('stage-button'), 'remote-button': sel('[data-remote-button]'),
  'go-live': sel(['[data-go-live]', '[data-show]']), 'end-live': sel('[data-end-live]'), previous: part('previous'), next: part('next'),
  'clear-text': part('clear-text'), 'words-button': part('words-button', 'rail'), freeze: part('freeze'), black: part('black'), 'quick-button': sel('[data-tool="quick"]'), 'live-monitor': sel('section[aria-label="Live"]', 'rail'),
  // songs
  'new-song': part('new-song', 'songs'), 'song-title': part('song-title'), 'song-words': part('song-words'), 'song-create': part('song-create'),
  'song-list': sel('section[aria-label="Songs"]', 'songs'), slides: sel('ul[aria-label="Slides"]'), 'edit-song': sel('[data-edit-song]', 'songs'), 'editor-close': part('editor-close'),
  // services
  'tab-services': part('tab-services', 'playlists'), 'new-service': sel('[data-help="new-service"]', 'playlists:services'), 'service-name': part('service-name'), 'service-create': part('service-create'),
  'add-song': part('add-song', 'playlists', '[data-add-row] button[aria-haspopup]'), 'add-slide': part('add-slide', 'playlists', '[data-add-row] button[aria-haspopup]'), 'add-song-list': part('add-song-list'), 'add-song-done': part('add-song-done'),
  'add-slide-ideas': part('add-slide-ideas'), 'add-slide-add': part('add-slide-add'), 'service-order': sel('section[aria-label="Playlists"]', 'playlists'),
  // Bible
  'add-bible': part('add-bible', 'bible'), 'bible-search': sel('[aria-label="Search by reference or verse text"]', 'bible'), verses: sel('[role="listbox"][aria-label^="Verses"]', 'bible'),
  // quick show and countdown
  'quick-hide-after': sel('[data-quick-hide-after]'), 'quick-words': sel('[data-quick-text]'), 'quick-lower': sel('[data-quick-style="lower"]'), 'quick-show': sel('[data-quick-go]'), 'quick-hide': sel('[data-quick-hide]'), 'quick-close': sel('[data-tool-close]'),
  'countdown-tab': part('timers-tab-countdown', 'overlays:countdown'), 'open-countdown': sel('[data-help="countdown-screen"] [data-open-editor]', 'overlays:countdown'),
  'countdown-settings': sel('section[aria-label="Countdown settings"]'), 'countdown-live': part('countdown-live'),
  // screens and phone
  'name-audience': sel('[data-identify="audience"]', 'audience'), 'phone-switch': sel('[data-help="phone-switches"]', 'control:network'), 'phone-code': part('phone-code', 'control:network'), 'phone-pin': part('phone-pin', 'control:network'),
  // Round 221: the slide designer
  'page-presentations': page('presentation'), 'new-presentation': part('new-presentation', 'presentations'), 'presentation-title': part('presentation-title'), 'presentation-create': part('presentation-create'),
  'tool-text': sel('[data-rail="text"]'), 'add-heading': part('add-heading'), 'slide-canvas': sel('[data-slide-stage]'), 'tool-background': sel('[data-rail="background"]'), 'background-colors': part('background-colors'),
  'designer-play': part('designer-play'), 'designer-done': part('designer-done'),
  // recording, cameras, streaming and OBS
  'record-card': sel('section[aria-label="Recording"]', 'control:stream'), 'record-button': part('record-button', 'control:stream'), 'record-file': part('record-file', 'control:stream'),
  'camera-choice': part('camera-choice', 'control:camera'), 'camera-picture': sel('[aria-label="Camera preview"]', 'control:camera'), 'camera-works': part('camera-works', 'control:camera'),
  'camera-stream-layout': sel('[aria-label="On the stream, recording and web pages: layout"]', 'control:camera'),
  'stream-service': part('stream-service', 'control:stream'), 'stream-key': part('stream-key', 'control:stream'), 'stream-sound': sel('[data-stream-sound]', 'control:stream'),
  'stream-test': sel('[aria-label="Connection test"]', 'control:stream'), 'stream-test-result': sel('[data-connection-result]', 'control:stream'), 'stream-ready': sel('section[aria-label="Ready to stream"]', 'control:stream'),
  'obs-pages': part('obs-pages', 'control:network'), 'program-feed': sel('[data-program-feed]', 'control:network'), 'feed-readers': sel('[data-feed-readers]', 'control:network')
} satisfies Record<string, TutorialPart>
export type PartId = keyof typeof TUTORIAL_PARTS
export const partOf = (id: string): TutorialPart | null => (TUTORIAL_PARTS as Record<string, TutorialPart>)[id] ?? null

/** What LeurCast can notice by itself. "New", "another" and "changed" count from when the step (or the tutorial) began. */
export const TUTORIAL_CHECKS = {
  'song-added': 'a new song is in the library and open', 'song-open': 'a song with two or more slides is open', 'slide-picked': 'another slide is selected',
  'service-added': 'a new service is made and open', 'item-song': 'the open service has one more song', 'item-slide': 'the open service has one more text slide', 'order-changed': 'the items of the service are in another order',
  'rehearsal-on': 'Rehearsal is on', 'rehearsal-off': 'Rehearsal is off', 'live-on': 'a slide is live', 'live-moved': 'another slide is live', 'live-off': 'nothing is live',
  'words-off': 'the words are taken off', 'words-on': 'the words are back', 'black-on': 'Black screen is on', 'black-off': 'Black screen is off', 'freeze-on': 'the picture is held (Freeze)', 'freeze-off': 'the picture follows again',
  'bible-ready': 'a Bible is installed', 'chapter-open': 'a chapter of the Bible is open', 'verse-live': 'a Bible verse is live', 'message-on': 'the lower third of Quick show is on', 'message-off': 'the lower third is off',
  'countdown-on': 'the countdown shows', 'countdown-off': 'the countdown is hidden', 'audience-open': 'the audience screen is open', 'stage-open': 'the stage screen is open', 'screens-closed': 'both screens are closed',
  'phone-on': 'the phone remote is turned on', 'phone-in': 'a phone has signed in',
  'presentation-added': 'a new presentation is made and open', 'object-added': 'the slide has one more object', 'background-changed': 'the slide has another background',
  'recording-on': 'a recording runs', 'recording-off': 'no recording runs', 'camera-changed': 'the stream has another camera layout', 'camera-back': 'the camera layout of the stream is the one from the start of the tutorial',
  'obs-on': 'the web pages for OBS are turned on', 'obs-reads': 'a program reads the program feed'
} as const
export type CheckId = keyof typeof TUTORIAL_CHECKS

/** How a step is done: one of the checks, or a general one: the page of a place is open, a part shows, a part is gone, a field has words. */
export type Done = { t: 'check'; id: string } | { t: 'at'; place: string } | { t: 'see' | 'gone' | 'typed'; part: string }
export interface TutorialStep { title: string; point: string | null; done: Done | null; /** what to say when the part does not show */ hint: string; blocks: Block[] }
export interface Tutorial {
  id: string; title: string; about: string; minutes: number
  /** Practised with Rehearsal on: between the step that turns it on and the one that turns it off, the card warns when it is off. */
  rehearsal: boolean
  /** The help topics that offer it ("Practise this"). */
  topics: string[]
  intro: Block[]; steps: TutorialStep[]; file: string
}

const parseDone = (v: string): Done => {
  const [a, b] = v.trim().split(/ +/)
  return a === 'at' ? { t: 'at', place: b ?? '' } : a === 'see' || a === 'gone' || a === 'typed' ? { t: a, part: b ?? '' } : { t: 'check', id: a }
}
/** The "name: value" lines at the start; they are taken off `lines`. */
function headOf(lines: string[], names: string[]): Record<string, string> {
  const out: Record<string, string> = {}
  for (let m; (m = /^([a-z]+): *(.*)$/.exec(lines[0] ?? '')) && names.includes(m[1]); lines.shift()) out[m[1]] = m[2]
  return out
}
export function parseTutorial(raw: string, file = ''): Tutorial {
  const parts: string[][] = [[]]
  for (const l of guideLines(raw)) { if (/^## /.test(l)) parts.push([l.slice(3).trim()]); else parts[parts.length - 1].push(l) }
  const top = parts.shift() as string[], title = (top.shift() ?? '').replace(/^# +/, '')
  const h = headOf(top, ['id', 'about', 'minutes', 'practice', 'topics'])
  return {
    id: h.id ?? '', title, about: h.about ?? '', minutes: Number(h.minutes) || 0, rehearsal: h.practice === 'rehearsal', topics: (h.topics ?? '').split(/[ ,]+/).filter(Boolean), intro: parseBlocks(top), file,
    steps: parts.map((lines) => {
      const name = lines.shift() as string, s = headOf(lines, ['point', 'done', 'hint'])
      return { title: name, point: s.point || null, done: s.done ? parseDone(s.done) : null, hint: s.hint ?? '', blocks: parseBlocks(lines) }
    })
  }
}
const files = import.meta.glob<string>('../guide/tutorials/*.md', { query: '?raw', import: 'default', eager: true })
export const TUTORIALS: Tutorial[] = Object.keys(files).sort().map((f) => parseTutorial(files[f], f.replace('../', 'src/')))
export const tutorialOf = (id: string): Tutorial | undefined => TUTORIALS.find((t) => t.id === id)

/** The steps that must happen with Rehearsal on: after it was turned on, until the step that turns it off. */
export function needsRehearsal(t: Tutorial, step: number): boolean {
  const on = t.steps.findIndex((s) => s.done?.t === 'check' && s.done.id === 'rehearsal-on'), off = t.steps.findIndex((s) => s.done?.t === 'check' && s.done.id === 'rehearsal-off')
  return t.rehearsal && on >= 0 && step > on && step < off
}

/** Round 221: where a tutorial goes on. Practice that needs Rehearsal starts at the step that turns it on, when it is off by now. */
export function resumeStep(t: Tutorial, step: number, rehearsing: boolean): number {
  const at = Math.max(0, Math.min(t.steps.length - 1, step))
  if (rehearsing || !needsRehearsal(t, at)) return at
  return t.steps.findIndex((s) => s.done?.t === 'check' && s.done.id === 'rehearsal-on')
}

/** The tutorials as something the Help search can find. */
export const tutorialSections = (n: GuideNames) => TUTORIALS.map((t) => ({
  id: t.id, title: t.title, keywords: `tutorial practice learn ${t.about}`, blocks: [], body: t.steps.flatMap((s) => [s.title, ...s.blocks.flatMap(blockTexts).map((x) => plainText(x, n))])
}))

/** What is wrong in the head of a tutorial or of a step, in words that say what to correct. */
export function tutorialProblems(t: Tutorial, isPlace: (id: string) => boolean, isTopic: (id: string) => boolean): string[] {
  const out: string[] = []
  if (!/^[a-z0-9-]+$/.test(t.id)) out.push('id: is missing (small letters and dashes)')
  if (!t.about) out.push('about: is missing'); if (!t.minutes) out.push('minutes: is missing'); if (t.steps.length < 2) out.push('it has no steps (## Title)')
  for (const x of t.topics) if (!isTopic(x)) out.push(`topics: ${x} is not a help topic`)
  for (const s of t.steps) {
    const at = `step “${s.title}”: `
    if (s.point && !partOf(s.point)) out.push(`${at}point: ${s.point} is not in TUTORIAL_PARTS (src/shared/tutorials.ts)`)
    if (s.done?.t === 'check' && !(s.done.id in TUTORIAL_CHECKS)) out.push(`${at}done: ${s.done.id} is not in TUTORIAL_CHECKS (src/shared/tutorials.ts)`)
    if (s.done?.t === 'at' && !isPlace(s.done.place)) out.push(`${at}done: at ${s.done.place} is not a place`)
    if (s.done && 'part' in s.done && !partOf(s.done.part)) out.push(`${at}done: ${s.done.t} ${s.done.part} is not in TUTORIAL_PARTS`)
    if (!s.blocks.length) out.push(`${at}has no text`)
  }
  const says = (id: string): boolean => t.steps.some((s) => s.done?.t === 'check' && s.done.id === id)
  if (t.rehearsal && !(says('rehearsal-on') && says('rehearsal-off'))) out.push('practice: rehearsal needs a step that turns Rehearsal on and one that turns it off')
  if (!t.rehearsal && says('live-on')) out.push('it puts something live, so it needs practice: rehearsal')
  return out
}
