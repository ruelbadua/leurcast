import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { RemoteAuth } from '../src/main/remoteAuth'
import { WebServer } from '../src/main/webServer'
import { needsSnapshot } from '../src/main/network'
import { stagePage } from '../src/main/web/pages'
import { buildBrowserOutput } from '../src/shared/browserOutput'
import { initialAudio } from '../src/shared/audioBin'
import { initialStream } from '../src/shared/stream'
import { initialRecord } from '../src/shared/record'
import { DEFAULT_CAMERA } from '../src/shared/camera'
import { buildRemoteState, DEFAULT_NETWORK, parseOutline, type NetworkSettings } from '../src/shared/remote'
import { buildStagePayload } from '../src/shared/stagePayload'
import { BUILTIN_LAYOUTS, SAMPLE_FEED } from '../src/shared/stage'
import { ChatService } from '../src/main/chatService'
import { isSlideLook, lookOf } from '../src/shared/slideLook'
import { SCREEN_PARTS } from '../src/shared/uiPrefs'
import type { LiveState, OutputFrame, OverlayState, Slide, SlideElement } from '../src/shared/types'
import { reduceLive } from '../src/shared/liveReducer'

// ---------------------------------------------------------------- slide looks (phone thumbnails)
describe('slide looks for phone thumbnails', () => {
  const slide: Slide = { id: 's1', text: 'x'.repeat(5000), background: '#102030', label: 'Verse 1' }
  it('cuts long words and keeps only what a thumbnail needs', () => {
    const l = lookOf(slide)
    expect(l.text.length).toBe(1200)
    expect(Object.keys(l).sort()).toEqual(['background', 'media', 'text'])
    expect(isSlideLook(l)).toBe(true)
  })
  it('carries a video item’s poster', () => {
    const v = { ...slide, action: { type: 'playMedia', asset: { id: 9, kind: 'video', name: 'Clip' } } } as unknown as Slide
    expect(lookOf(v).poster).toBe(9)
  })
  it('refuses odd keys and bad posters', () => {
    expect(isSlideLook({ ...lookOf(slide), script: 'x' })).toBe(false)
    expect(isSlideLook({ ...lookOf(slide), poster: -1 })).toBe(false)
    expect(isSlideLook({ ...lookOf(slide), poster: 1.5 })).toBe(false)
    expect(isSlideLook(null)).toBe(false)
  })
  it('an outline keeps a valid look and drops an invalid one', () => {
    const out = parseOutline([{ id: 'a', label: 'A', group: 'G', text: 't', look: lookOf(slide) }, { id: 'b', label: 'B', group: 'G', text: 't', look: { bad: 1 } }], isSlideLook)
    expect(out?.[0].look).toBeTruthy()
    expect(out?.[1].look).toBeUndefined()
    expect(parseOutline([{ id: 'a', look: lookOf(slide) }])?.[0].look).toBeUndefined() // no checker, no look
  })
})

describe('when the phone needs picture snapshots instead of the live page', () => {
  const frame = (elements: Partial<SlideElement>[] = [], test = false) => ({ test, elements } as unknown as OutputFrame)
  it('words, pictures and videos play in the live page', () => {
    expect(needsSnapshot(frame([{ kind: 'text' } as Partial<SlideElement>]), DEFAULT_CAMERA)).toBe(false)
  })
  it('web pages, cameras, the test pattern and camera screen layouts use snapshots', () => {
    expect(needsSnapshot(frame([{ kind: 'web' } as Partial<SlideElement>]), null)).toBe(true)
    expect(needsSnapshot(frame([{ kind: 'camera' } as Partial<SlideElement>]), null)).toBe(true)
    expect(needsSnapshot(frame([], true), null)).toBe(true)
    expect(needsSnapshot(frame(), { ...DEFAULT_CAMERA, screen: { ...DEFAULT_CAMERA.screen, layout: 'full' } } as typeof DEFAULT_CAMERA)).toBe(true)
  })
})

describe('Remote button and stage tablet page', () => {
  it('the Remote button can be hidden like the other top bar buttons', () => {
    expect(SCREEN_PARTS.some((p) => p.id === 'remoteButton' && p.group === 'Top bar')).toBe(true)
  })
  it('the stage page shows its connection status and tells an expired tablet to scan again', () => {
    const html = stagePage('n')
    expect(html).toContain('id="st"')
    expect(html).toContain('Scan the new QR code')
    expect(html).toContain("method:'HEAD'")
  })
})

// ---------------------------------------------------------------- the server with a phone's token
const KEY = 'b'.repeat(32)
const dir = mkdtempSync(join(tmpdir(), 'cuedeck-r41-'))
const clip = join(dir, 'clip.bin'), poster = join(dir, 'poster.jpg')
writeFileSync(clip, Buffer.from('VIDEO-BYTES')); writeFileSync(poster, Buffer.from('JPEG'))
const net: NetworkSettings = { ...DEFAULT_NETWORK, remoteEnabled: true, outputEnabled: true, pin: '5931' }
const live: LiveState = reduceLive({ current: null, black: false, textCleared: false, bgCleared: false, frozen: null, testPattern: false, cut: false, build: 0, zoom: { scale: 1, x: 50, y: 50 }, rehearsal: false, revision: 0 }, { type: 'goLive', slide: { id: 's', text: 'Hi', background: '#000', label: 'V' } })
const overlay: OverlayState = { timers: {}, messages: [], props: [], revision: 0 }
const chat = new ChatService(() => {})
const server = new WebServer({
  network: () => net, outputKey: () => KEY, outputAllowed: () => true, churchName: () => 'Test',
  state: () => buildRemoteState({
    feed: { hasLive: true, title: 'Song', section: 'Verse', current: 'Hi', next: '', nextSection: '', nextItem: '', position: '1 / 1', notes: '', chords: '', key: '', black: false, frozen: false, textCleared: false },
    macros: [], timers: [], messages: [], props: [], overlay, audio: initialAudio, stream: initialStream, record: initialRecord, camera: DEFAULT_CAMERA, allowStream: false, allowOverlay: false, liveSlideId: 's', outlineRev: 1
  }),
  stage: () => buildStagePayload(SAMPLE_FEED, BUILTIN_LAYOUTS[0], overlay, [], 0),
  outline: () => ({ rev: 1, slides: [] }),
  output: () => buildBrowserOutput(live, overlay, { transitionType: 'cut', transitionMs: 0, width: 1920, height: 1080 }),
  execute: async () => {},
  chatList: (since) => chat.list(since), chatPost: (client, name, text) => chat.fromPhone(client, name, text), quick: () => {},
  media: (id, thumb) => (id === 7 ? (thumb ? { path: poster, mime: 'image/jpeg' } : { path: clip, mime: 'video/mp4' }) : null),
  auth: new RemoteAuth()
})
let base = '', token = ''
beforeAll(async () => {
  const s = await server.start('127.0.0.1', 0); base = `http://127.0.0.1:${s.port}`
  const r = await fetch(base + '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: '5931' }) })
  token = ((await r.json()) as { token: string }).token
})
afterAll(async () => { await server.stop() })

/** Opens an event stream and resolves when its first event arrives; returns the controller to hang up. */
async function openStream(path: string): Promise<{ status: number; close: () => void; ended: Promise<void> }> {
  const ac = new AbortController()
  const r = await fetch(base + path, { signal: ac.signal })
  let ended: Promise<void> = Promise.resolve()
  if (r.ok && r.body) {
    const rd = r.body.getReader()
    await rd.read()
    ended = (async () => { try { for (;;) { const x = await rd.read(); if (x.done) return } } catch { /* aborted */ } })()
  }
  return { status: r.status, close: () => ac.abort(), ended }
}

describe('the phone’s live screen and thumbnails over the network', () => {
  it('the live page opens with a phone token, framed only by the remote page', async () => {
    expect((await fetch(`${base}/output?t=nope`)).status).toBe(404)
    const r = await fetch(`${base}/output?t=${token}`)
    expect(r.status).toBe(200)
    expect(r.headers.get('content-security-policy')).toContain("frame-ancestors 'self'")
  })
  it('media and video posters open with a phone token', async () => {
    expect((await fetch(`${base}/media/7`)).status).toBe(404)
    // Round 85: a phone asking for the video itself gets its poster too (streaming videos to phones made the room's video stutter).
    const v = await fetch(`${base}/media/7?t=${token}`)
    expect(v.headers.get('content-type')).toBe('image/jpeg')
    const p = await fetch(`${base}/media/7?t=${token}&thumb=1`)
    expect(p.headers.get('content-type')).toBe('image/jpeg')
    expect(await p.text()).toBe('JPEG')
  })
  it('the output events stream opens with a phone token', async () => {
    const s = await openStream(`/api/output/events?t=${token}`)
    expect(s.status).toBe(200)
    s.close()
  })
})

describe('stage tablets', () => {
  it('are counted while connected', async () => {
    expect(server.stageClients).toBe(0)
    const s = await openStream(`/api/stage/events?key=${KEY}`)
    expect(server.stageClients).toBe(1)
    s.close()
    await new Promise((r) => setTimeout(r, 50))
    expect(server.stageClients).toBe(0)
  })
  it('a new key hangs up tablets and OBS pages, but not a phone’s screen', async () => {
    const tablet = await openStream(`/api/stage/events?key=${KEY}`)
    const phone = await openStream(`/api/output/events?t=${token}`)
    server.dropKeyed()
    await tablet.ended
    expect(server.stageClients).toBe(0)
    expect(server.clients).toBe(1) // the phone's stream is still open
    phone.close()
  })
  it('an old address answers 404 to the page’s HEAD check', async () => {
    expect((await fetch(`${base}/stage?key=${'c'.repeat(32)}`, { method: 'HEAD' })).status).toBe(404)
    expect((await fetch(`${base}/stage?key=${KEY}`, { method: 'HEAD' })).status).toBe(200)
  })
})
