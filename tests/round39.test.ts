import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { importBible, listTranslations } from '../src/main/bibleRepo'
import { phoneBible } from '../src/main/phoneBible'
import { RemoteAuth } from '../src/main/remoteAuth'
import { WebServer } from '../src/main/webServer'
import { remotePage } from '../src/main/web/pages'
import { initialAudio } from '../src/shared/audioBin'
import { parseNativeBible } from '../src/shared/bibleImport'
import { SAMPLE_BIBLE } from '../src/shared/bibleSample'
import { DEFAULT_CAMERA } from '../src/shared/camera'
import { clickerAction } from '../src/shared/clicker'
import { initialRecord } from '../src/shared/record'
import { buildRemoteState, DEFAULT_NETWORK, parseRemoteCommand, type NetworkSettings, type RemoteCommand } from '../src/shared/remote'
import { commandPermission, newRemoteUser, roleOf } from '../src/shared/remoteUsers'
import { ACTION_BY_ID, eventToCombo } from '../src/shared/shortcuts'
import { initialStream } from '../src/shared/stream'
import type { OverlayState, StageFeed } from '../src/shared/types'
import { testDb } from './helpers'

const feed: StageFeed = { hasLive: true, title: 'Amazing Grace', section: 'Verse 1', current: 'Amazing grace', next: 'Twas grace', nextSection: 'Verse 2', nextItem: 'John 3', position: '2 / 5', notes: 'Slow down here', chords: '', key: '', black: false, frozen: false, textCleared: false }
const overlay: OverlayState = { timers: { t1: { status: 'running', startedAt: 0, elapsedMs: 0 } as never }, messages: [], props: [], revision: 0 }

describe('clicker keys (presentation remotes)', () => {
  const k = (key: string, mods: Partial<{ ctrlKey: boolean; shiftKey: boolean; altKey: boolean }> = {}) => clickerAction({ key, ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, ...mods })
  it('Page Down / Right go forward, Page Up / Left go back, period or B blanks', () => {
    for (const x of ['PageDown', 'ArrowRight', 'ArrowDown', ' ', 'Enter']) expect(k(x)).toBe('next')
    for (const x of ['PageUp', 'ArrowLeft', 'ArrowUp', 'Backspace']) expect(k(x)).toBe('previous')
    for (const x of ['.', 'b', 'B']) expect(k(x)).toBe('black')
    expect(k('PageDown', { ctrlKey: true })).toBeNull()
    expect(k('q')).toBeNull()
  })
  it('the operator window moves slides (not items) with a clicker', () => {
    expect(ACTION_BY_ID.next.defaults).toContain('PageDown')
    expect(ACTION_BY_ID.previous.defaults).toContain('PageUp')
    expect(ACTION_BY_ID.nextItem.defaults).toEqual(['Ctrl+PageDown'])
    expect(ACTION_BY_ID.black.defaults).toContain('Period')
    expect(eventToCombo({ key: '.', ctrlKey: false, altKey: false, shiftKey: false })).toBe('Period')
  })
})

describe('phone commands and the presenter role', () => {
  it('accepts service-item steps and Scripture, and checks them', () => {
    expect(parseRemoteCommand({ type: 'item', op: 'next' })).toEqual({ type: 'item', op: 'next' })
    expect(parseRemoteCommand({ type: 'item', op: 'sideways' })).toBeNull()
    expect(parseRemoteCommand({ type: 'scripture', version: 'KJV', reference: ' John 3:16 ' })).toEqual({ type: 'scripture', version: 'KJV', reference: 'John 3:16' })
    expect(parseRemoteCommand({ type: 'scripture', version: '<x>', reference: 'John 3' })).toBeNull()
    expect(parseRemoteCommand({ type: 'scripture', version: 'KJV', reference: 'x'.repeat(101) })).toBeNull()
    expect(commandPermission({ type: 'item', op: 'next' })).toBe('slides')
    expect(commandPermission({ type: 'scripture', version: 'KJV', reference: 'John 3' })).toBe('slides')
  })
  it('a presenter can click through slides and chat, nothing else', () => {
    const r = roleOf('presenter')
    expect(r.label).toMatch(/Presenter/)
    expect([...r.permissions].sort()).toEqual(['chat', 'slides'])
    const u = newRemoteUser('Pastor Ben', 'presenter', [])
    expect(u.permissions).toEqual(['slides', 'chat'])
  })
  it('the phone state carries timer text and the presenter notes', () => {
    const s = buildRemoteState({ feed, macros: [], timers: [{ id: 't1', name: 'Sermon', kind: 'countdown', durationSec: 1800 } as never], messages: [], props: [], overlay, audio: initialAudio, stream: initialStream, record: initialRecord, camera: DEFAULT_CAMERA, allowStream: false, allowOverlay: false, liveSlideId: 'a', outlineRev: 1, now: 60_000 })
    expect(s.live.notes).toBe('Slow down here')
    expect(s.live.nextSection).toBe('Verse 2')
    expect(s.timers[0].text).toMatch(/^\d+:\d\d$/)
  })
})

describe('the redesigned phone page', () => {
  const html = remotePage('n', 'Grace')
  it('has the tabs, the live picture and the Presenter view', () => {
    for (const t of ['actions', 'stage', 'flow', 'slides', 'bible', 'chat']) expect(html).toContain(`data-tabbtn="${t}"`)
    expect(html).toContain('id="livebadge"')
    expect(html).toContain('/api/live.jpg?t=')
    expect(html).toContain("new EventSource('/api/events?t='")
    expect(html).toContain('Blank output')
    expect(html).toContain('Hide lyrics')
    expect(html).toContain('Send to Output')
    expect(html).toContain('Repeat the chorus')
    expect(html).toContain("a.roleId==='presenter'")
  })
  it('is valid JavaScript with no outside requests', () => {
    const js = /<script nonce="n">([\s\S]*)<\/script>/.exec(html)![1]
    expect(() => new Function(js)).not.toThrow()
    expect(html).not.toMatch(/(src|href)="https?:/)
  })
})

// ---- The web server: pushed state, the picture, the Bible
const db = testDb()
let net: NetworkSettings = { ...DEFAULT_NETWORK, remoteEnabled: true, pin: '4821', users: [{ id: 'p1', name: 'Pastor', role: 'presenter', permissions: ['slides', 'chat'], code: '123456', enabled: true }] }
let liveText = 'Amazing grace'
const executed: RemoteCommand[] = []
const auth = new RemoteAuth()
const server = new WebServer({
  network: () => net, outputKey: () => '', outputAllowed: () => false, churchName: () => 'Grace',
  state: () => buildRemoteState({ feed: { ...feed, current: liveText }, macros: [], timers: [], messages: [], props: [], overlay, audio: initialAudio, stream: initialStream, record: initialRecord, camera: DEFAULT_CAMERA, allowStream: false, allowOverlay: false, liveSlideId: 'a', outlineRev: 1 }),
  stage: () => ({}) as never, outline: () => ({ rev: 1, slides: [] }), output: () => ({}) as never,
  execute: async (c) => { executed.push(c) },
  chatList: () => ({ messages: [], lastId: 0, epoch: 1 }), chatPost: () => ({ ok: false, error: 'x' }) as never, quick: () => {}, media: () => null,
  bible: phoneBible(db),
  snapshot: async () => Buffer.from([0xff, 0xd8, 0xff, 0xd9]),
  auth
})
let base = ''
let abbr = ''
beforeAll(async () => {
  const p = parseNativeBible(JSON.stringify(SAMPLE_BIBLE))
  await importBible(db, p.meta, p.verses, 7)
  abbr = listTranslations(db)[0].abbreviation
  base = `http://127.0.0.1:${(await server.start('127.0.0.1', 0)).port}`
})
afterAll(async () => { await server.stop() })
const login = async (pin: string): Promise<string> => ((await (await fetch(base + '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin }) })).json()) as { token: string }).token
const bearer = (t: string) => ({ Authorization: `Bearer ${t}` })

/** Reads server-sent events until `want` says stop. */
async function readEvents(url: string, want: (events: string[]) => boolean, ms = 3000): Promise<string[]> {
  const ac = new AbortController()
  const timer = setTimeout(() => ac.abort(), ms)
  const events: string[] = []
  try {
    const r = await fetch(url, { signal: ac.signal })
    const reader = r.body!.getReader()
    let buf = ''
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      buf += new TextDecoder().decode(value)
      let i
      while ((i = buf.indexOf('\n\n')) >= 0) { events.push(buf.slice(0, i)); buf = buf.slice(i + 2) }
      if (want(events)) break
    }
  } catch { /* aborted */ } finally { clearTimeout(timer); ac.abort() }
  return events
}

describe('phone server', () => {
  it('pushes the state to a phone when it changes, within a moment', async () => {
    const t = await login('4821')
    setTimeout(() => { liveText = 'Through many dangers' }, 300)
    const ev = await readEvents(`${base}/api/events?t=${t}`, (e) => e.some((x) => x.includes('Through many dangers')))
    expect(ev[0]).toContain('Amazing grace')
    expect(ev.some((x) => x.includes('Through many dangers'))).toBe(true)
    expect((await fetch(`${base}/api/events?t=nope`)).status).toBe(401)
  })
  it('tells a phone to sign in again when its access is taken away', async () => {
    const t = await login('123456')
    setTimeout(() => { net = { ...net, users: [] } }, 300)
    const ev = await readEvents(`${base}/api/events?t=${t}`, (e) => e.some((x) => x.startsWith('event: auth')))
    expect(ev.some((x) => x.startsWith('event: auth'))).toBe(true)
    net = { ...net, users: [{ id: 'p1', name: 'Pastor', role: 'presenter', permissions: ['slides', 'chat'], code: '123456', enabled: true }] }
  })
  it('a presenter phone knows its role', async () => {
    const t = await login('123456')
    const s = await (await fetch(base + '/api/state', { headers: bearer(t) })).json()
    expect(s.access.roleId).toBe('presenter')
    expect(s.access.permissions).toEqual(['slides', 'chat'])
  })
  it('serves the picture of the audience screen only to signed-in phones', async () => {
    const t = await login('4821')
    expect((await fetch(base + '/api/live.jpg')).status).toBe(401)
    const r = await fetch(`${base}/api/live.jpg?t=${t}&n=1`)
    expect(r.status).toBe(200)
    expect(r.headers.get('content-type')).toBe('image/jpeg')
    expect(Buffer.from(await r.arrayBuffer())[0]).toBe(0xff)
  })
  it('reads the Bible: translations, books, chapters, a passage, a search', async () => {
    const t = await login('4821')
    const get = async (p: string) => (await fetch(base + p, { headers: bearer(t) })).json()
    expect((await fetch(base + '/api/bible')).status).toBe(401)
    expect((await get('/api/bible')).versions[0].abbr).toBe(abbr)
    const books = (await get(`/api/bible/books?v=${abbr}`)).books
    expect(books.find((b: { n: number }) => b.n === 43)?.name).toBe('John')
    expect((await get(`/api/bible/chapters?v=${abbr}&b=43`)).chapters.some((c: { chapter: number }) => c.chapter === 3)).toBe(true)
    const p = await get(`/api/bible/passage?v=${abbr}&ref=${encodeURIComponent('John 3:16')}`)
    expect(p.ok).toBe(true)
    expect(p.reference).toBe('John 3:16')
    expect(p.verses[0].text).toMatch(/God/)
    expect((await get(`/api/bible/passage?v=${abbr}&ref=nonsense`)).ok).toBe(false)
    expect((await get(`/api/bible/search?v=${abbr}&q=loved`)).hits.length).toBeGreaterThan(0)
    expect((await fetch(`${base}/api/bible/books?v=NOPE`, { headers: bearer(t) })).status).toBe(404)
  })
  it('a presenter can step items but the Scripture command goes through the same checks', async () => {
    const t = await login('123456')
    const post = (b: unknown) => fetch(base + '/api/command', { method: 'POST', headers: { 'Content-Type': 'application/json', ...bearer(t) }, body: JSON.stringify(b) })
    expect((await post({ type: 'item', op: 'next' })).status).toBe(200)
    expect((await post({ type: 'black', state: 'toggle' })).status).toBe(403)
    expect(executed).toContainEqual({ type: 'item', op: 'next' })
  })
})
