import { describe, expect, it } from 'vitest'
import { ViewerChat } from '../src/main/viewerChat'
import { liveVideoFromPage, youtubeTarget, youtubeVideoId, type ViewerChatState } from '../src/shared/viewerChat'

const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } })
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const VID = 'dQw4w9WgXcQ'

describe('YouTube addresses people actually paste', () => {
  it('reads Studio links, channels, handles and bare ids', () => {
    expect(youtubeVideoId(`https://studio.youtube.com/video/${VID}/livestreaming`)).toBe(VID)
    expect(youtubeVideoId(`youtube.com/watch?v=${VID}`)).toBe(VID)
    expect(youtubeVideoId(`https://m.youtube.com/live/${VID}?si=abc`)).toBe(VID)
    expect(youtubeTarget('@GraceChurch')).toEqual({ kind: 'channel', handle: '@GraceChurch', channelId: null })
    expect(youtubeTarget('https://www.youtube.com/@GraceChurch/live')).toEqual({ kind: 'channel', handle: '@GraceChurch', channelId: null })
    expect(youtubeTarget('https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv/streams')).toEqual({ kind: 'channel', handle: null, channelId: 'UCabcdefghijklmnopqrstuv' })
    expect(youtubeTarget(`https://youtu.be/${VID}`)).toEqual({ kind: 'video', id: VID })
    expect(youtubeTarget('https://evil.example/@x')).toBeNull()
    expect(youtubeTarget('hello world')).toBeNull()
  })
  it('finds the live video on a channel page only while it is live', () => {
    const live = `<html><link rel="canonical" href="https://www.youtube.com/watch?v=${VID}"><script>var x={"isLiveNow":true}</script>`
    expect(liveVideoFromPage(live)).toBe(VID)
    expect(liveVideoFromPage('<link rel="canonical" href="https://www.youtube.com/channel/UCabc">')).toBeNull()
    expect(liveVideoFromPage(`<link rel="canonical" href="https://www.youtube.com/watch?v=${VID}">{"isUpcoming":true,"liveBroadcastDetails":{}}`)).toBeNull()
  })
})

describe('the YouTube chat reader', () => {
  it('follows a channel: finds its live stream from the /live page and reads the chat, using no search allowance', async () => {
    const calls: string[] = []
    let state: ViewerChatState | null = null
    const fake = (async (url: string) => {
      calls.push(url.replace(/key=[^&]+/, 'key=K'))
      if (url.startsWith('https://pages.test/@Grace/live')) return new Response(`<link rel="canonical" href="https://www.youtube.com/watch?v=${VID}"> "isLiveNow":true`)
      if (url.includes('/videos?')) return json({ items: [{ liveStreamingDetails: { activeLiveChatId: 'CHAT1' } }] })
      if (url.includes('/liveChat/messages?')) return json({ pollingIntervalMillis: 60000, items: [{ id: 'm1', snippet: { type: 'textMessageEvent', displayMessage: 'Praying for you all', publishedAt: '2026-12-01T10:00:00Z' }, authorDetails: { displayName: 'Ann' } }] })
      return json({}, 404)
    }) as unknown as typeof fetch
    const chat = new ViewerChat({ settings: () => ({ on: true, youtube: '@Grace', twitch: '' }), youtubeKey: () => 'AIzaTESTKEY', emit: (s) => { state = s }, fetch: fake, youtubeBase: 'https://yt.test', youtubePages: 'https://pages.test' })
    chat.apply()
    await wait(50)
    chat.dispose()
    expect(state!.messages.map((m) => `${m.author}: ${m.text}`)).toEqual(['Ann: Praying for you all'])
    expect(calls.some((c) => c.includes('/search?'))).toBe(false)
    expect(calls[0]).toBe('https://pages.test/@Grace/live')
  })
  it('falls back to the API search when the page cannot be read, and says plainly when the channel is not live', async () => {
    const messages: string[] = []
    const fake = (async (url: string) => {
      if (url.startsWith('https://pages.test')) throw new Error('blocked')
      if (url.includes('/channels?')) return json({ items: [{ id: 'UCabcdefghijklmnopqrstuv' }] })
      if (url.includes('/search?')) return json({ items: [] })
      return json({}, 404)
    }) as unknown as typeof fetch
    const chat = new ViewerChat({ settings: () => ({ on: true, youtube: '@Grace', twitch: '' }), youtubeKey: () => 'AIzaTESTKEY', emit: (s) => { const y = s.sources.find((x) => x.platform === 'youtube'); if (y?.message) messages.push(y.message) }, fetch: fake, youtubeBase: 'https://yt.test', youtubePages: 'https://pages.test' })
    chat.apply()
    await wait(50)
    chat.dispose()
    expect(messages.at(-1)).toMatch(/not live yet.*every 20 seconds/)
  })
  it('explains a key without the YouTube Data API, and a chat that is turned off', async () => {
    const run = async (body: unknown, status: number) => {
      const out: string[] = []
      const c = new ViewerChat({ settings: () => ({ on: true, youtube: VID, twitch: '' }), youtubeKey: () => 'AIzaKEY', emit: (s) => { const y = s.sources.find((x) => x.platform === 'youtube'); if (y?.message) out.push(y.message) },
        fetch: (async () => json(body, status)) as unknown as typeof fetch, youtubeBase: 'https://yt.test' })
      c.apply(); await wait(30); c.dispose()
      return out.at(-1) ?? ''
    }
    expect(await run({ error: { errors: [{ reason: 'accessNotConfigured' }] } }, 403)).toMatch(/YouTube Data API v3/)
    expect(await run({ error: { errors: [{ reason: 'liveChatDisabled' }] } }, 403)).toMatch(/turned off/)
  })
})
