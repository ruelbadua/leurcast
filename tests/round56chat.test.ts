import { describe, expect, it } from 'vitest'
import {
  facebookError, isFacebookToken, isViewerChatSettings, readFacebookComments, readFacebookLive, readFacebookVideo, readYouTubeViewers,
  totalViewers, viewerText, type ViewerChatState
} from '../src/shared/viewerChat'
import { ViewerChat } from '../src/main/viewerChat'

const TOKEN = 'EAAB' + 'x1'.repeat(40)
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } })
const wait = async (ok: () => boolean) => { for (let i = 0; i < 80 && !ok(); i++) await new Promise((r) => setTimeout(r, 25)) }

describe('viewer counts and Facebook, the pure parts', () => {
  it('reads how many are watching', () => {
    expect(readYouTubeViewers({ items: [{ liveStreamingDetails: { concurrentViewers: '128' } }] })).toBe(128)
    expect(readYouTubeViewers({ items: [{ liveStreamingDetails: {} }] })).toBeNull()
    expect(readYouTubeViewers(null)).toBeNull()
    expect(totalViewers({ youtube: 128, facebook: 40 })).toBe(168)
    expect(totalViewers({})).toBeNull()
    expect(totalViewers(undefined)).toBeNull()
    expect([viewerText(7), viewerText(1000), viewerText(1250), viewerText(12_400)]).toEqual(['7', '1k', '1.3k', '12k'])
  })
  it('reads Facebook live videos, comments and errors', () => {
    expect(readFacebookLive({ data: [{ id: '1234567890', status: 'LIVE', live_views: 42 }] })).toEqual({ id: '1234567890', viewers: 42 })
    expect(readFacebookLive({ data: [{ id: '../me', status: 'LIVE' }] })).toBeNull()
    expect(readFacebookLive({ data: [{ id: '1234567890', status: 'VOD' }] })).toBeNull()
    expect(readFacebookLive({ data: [] })).toBeNull()
    expect(readFacebookVideo({ status: 'LIVE_STOPPED', live_views: 3 })).toEqual({ live: false, viewers: 3 })
    const c = readFacebookComments({ data: [
      { id: '111_222', message: 'Praying for you all', created_time: '2026-12-13T10:05:00+0000', from: { name: 'Ruth' } },
      { id: '111_223', message: 'Amen', created_time: '2026-12-13T10:06:00+0000' },
      { id: '111_224', message: '   ' }
    ] }, 9)
    expect(c).toEqual([
      { id: 'fb-111_222', platform: 'facebook', author: 'Ruth', text: 'Praying for you all', at: Date.parse('2026-12-13T10:05:00Z') },
      { id: 'fb-111_223', platform: 'facebook', author: 'Facebook viewer', text: 'Amen', at: Date.parse('2026-12-13T10:06:00Z') }
    ])
    expect(facebookError(400, { error: { code: 190 } })).toMatch(/did not accept the Page access token/)
    expect(facebookError(403, { error: { code: 10 } })).toMatch(/pages_read_engagement/)
    expect(facebookError(400, { error: { code: 4 } })).toMatch(/slow down/)
    expect(isFacebookToken(TOKEN)).toBe(true)
    expect(isFacebookToken('EAA short')).toBe(false)
    expect(isViewerChatSettings({ on: true, youtube: '', twitch: '', facebook: true })).toBe(true)
    expect(isViewerChatSettings({ on: true, youtube: '', twitch: '', facebook: 'yes' })).toBe(false)
    expect(isViewerChatSettings({ on: true, youtube: '', twitch: '' })).toBe(true) // settings from before Round 56
  })
})

describe('Facebook Live comments and viewer counts', () => {
  it('finds the Page’s live video, reads its comments with the token, and counts viewers', async () => {
    const calls: { url: string; auth: string }[] = []
    let live = true
    const fake = (async (url: string, o?: RequestInit) => {
      calls.push({ url, auth: String((o?.headers as Record<string, string>)?.Authorization ?? '') })
      if (url.includes('/me/live_videos')) return json({ data: live ? [{ id: '9876543210', status: 'LIVE', live_views: 31 }] : [] })
      if (url.includes('/comments')) return json({ data: [{ id: 'c1', message: 'Hello from Leeds', created_time: '2026-12-13T10:05:00+0000', from: { name: 'Ann' } }] })
      return json({ status: 'LIVE', live_views: 33 })
    }) as unknown as typeof fetch
    let state: ViewerChatState | null = null
    const chat = new ViewerChat({ settings: () => ({ on: true, youtube: '', twitch: '', facebook: true }), youtubeKey: () => '', facebookToken: () => TOKEN, emit: (s) => { state = s }, fetch: fake, facebookBase: 'https://fb.test' })
    chat.apply()
    await wait(() => !!state?.messages.length)
    expect(calls[0].url).toBe('https://fb.test/me/live_videos?broadcast_status=%5B%22LIVE%22%5D&fields=id,status,live_views&limit=5')
    expect(calls.every((c) => c.auth === `Bearer ${TOKEN}`)).toBe(true)
    expect(calls.some((c) => c.url.includes(TOKEN))).toBe(false) // the token is never in an address (or a log of one)
    expect(calls[1].url).toBe('https://fb.test/9876543210/comments?filter=stream&order=reverse_chronological&fields=id,message,created_time,from&limit=50')
    expect(state!.messages[0]).toMatchObject({ platform: 'facebook', author: 'Ann', text: 'Hello from Leeds' })
    expect(state!.sources.find((s) => s.platform === 'facebook')?.state).toBe('live')
    expect(state!.viewers).toEqual({ facebook: 31 })
    chat.dispose()
    expect(state!.viewers).toEqual({})
    expect(state!.sources.find((s) => s.platform === 'facebook')?.state).toBe('off')

    live = false
    const msgs: string[] = []
    const idle = new ViewerChat({ settings: () => ({ on: true, youtube: '', twitch: '', facebook: true }), youtubeKey: () => '', facebookToken: () => TOKEN, emit: (s) => { const f = s.sources.find((x) => x.platform === 'facebook'); if (f?.message) msgs.push(f.message) }, fetch: fake, facebookBase: 'https://fb.test' })
    idle.apply()
    await wait(() => msgs.length > 1)
    expect(msgs.join(' ')).toContain('not live yet')
    idle.dispose()
  })
  it('explains a missing or refused token, and checks a token before it is saved', async () => {
    const msgs: string[] = []
    const emit = (s: ViewerChatState) => { const f = s.sources.find((x) => x.platform === 'facebook'); if (f?.message) msgs.push(f.message) }
    new ViewerChat({ settings: () => ({ on: true, youtube: '', twitch: '', facebook: true }), youtubeKey: () => '', facebookToken: () => '', emit }).apply()
    expect(msgs[0]).toContain('Add a Facebook Page access token')
    const refused = (async () => json({ error: { code: 190, message: 'Error validating access token' } }, 400)) as unknown as typeof fetch
    const bad = new ViewerChat({ settings: () => ({ on: true, youtube: '', twitch: '', facebook: true }), youtubeKey: () => '', facebookToken: () => TOKEN, emit, fetch: refused, facebookBase: 'https://fb.test' })
    bad.apply()
    await wait(() => msgs.some((m) => /expired/.test(m)))
    expect(msgs.join(' ')).toContain('did not accept the Page access token')
    await expect(bad.checkFacebookToken(TOKEN)).rejects.toThrow(/did not accept/)
    await expect(bad.checkFacebookToken('nope')).rejects.toThrow(/whole Page access token/)
    bad.dispose()
    const ok = new ViewerChat({ settings: () => ({ on: false, youtube: '', twitch: '' }), youtubeKey: () => '', emit: () => undefined, fetch: (async () => json({ id: '1', name: 'Grace Church' })) as unknown as typeof fetch, facebookBase: 'https://fb.test' })
    expect(await ok.checkFacebookToken(TOKEN)).toBe('Grace Church')
  })
  it('counts YouTube viewers while it reads the chat', async () => {
    const fake = (async (url: string) => {
      if (url.includes('/videos')) return json({ items: [{ liveStreamingDetails: { activeLiveChatId: 'CHAT1', concurrentViewers: '57' } }] })
      return json({ pollingIntervalMillis: 9000, items: [{ id: 'a', snippet: { displayMessage: 'Hi', publishedAt: '2026-11-29T15:00:00Z' }, authorDetails: { displayName: 'Bo' } }] })
    }) as unknown as typeof fetch
    let state: ViewerChatState | null = null
    const chat = new ViewerChat({ settings: () => ({ on: true, youtube: 'dQw4w9WgXcQ', twitch: '' }), youtubeKey: () => 'AIzaTESTKEY', emit: (s) => { state = s }, fetch: fake, youtubeBase: 'https://yt.test' })
    chat.apply()
    await wait(() => !!state?.messages.length)
    expect(state!.viewers).toEqual({ youtube: 57 })
    expect(totalViewers(state!.viewers)).toBe(57)
    chat.dispose()
  })
})
