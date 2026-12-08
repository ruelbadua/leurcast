import { describe, expect, it } from 'vitest'
import { PassThrough } from 'node:stream'
import { readTwitchToken, readTwitchViewers, splitTwitchApp, twitchError, type ViewerChatState } from '../src/shared/viewerChat'
import { ViewerChat } from '../src/main/viewerChat'
import { isLook, lookEffects, planMacro, type Look } from '../src/shared/macros'

const ID = 'abcdefghij0123456789abcdefghij'
const SECRET = 'zyxwvutsrq9876543210zyxwvutsrq'
const APP = `${ID}:${SECRET}`
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } })
const wait = async (ok: () => boolean) => { for (let i = 0; i < 80 && !ok(); i++) await new Promise((r) => setTimeout(r, 25)) }

describe('Round 57: Twitch viewer counts', () => {
  it('reads the app, the token, the count and the errors', () => {
    expect(splitTwitchApp(APP)).toEqual({ clientId: ID, clientSecret: SECRET })
    expect(splitTwitchApp(`${ID}`)).toBeNull()
    expect(splitTwitchApp(`${ID}:${SECRET}:x`)).toBeNull()
    expect(splitTwitchApp(`${ID.toUpperCase()}:${SECRET}`)).toBeNull()
    expect(readTwitchToken({ access_token: 'abc123def456ghi789', expires_in: 5000000 }, 1000)).toEqual({ token: 'abc123def456ghi789', until: 1000 + (5000000 - 300) * 1000 })
    expect(readTwitchToken({ access_token: 'bad token!' }, 0)).toBeNull()
    expect(readTwitchViewers({ data: [{ type: 'live', viewer_count: 87 }] })).toBe(87)
    expect(readTwitchViewers({ data: [] })).toBeNull() // not live
    expect(readTwitchViewers(null)).toBeNull()
    expect(twitchError(401, {})).toMatch(/Client ID and Secret/)
    expect(twitchError(429, {})).toMatch(/slow down/)
  })

  it('counts a live channel with an app token, gets a new token once on 401, and stops with the chat', async () => {
    const calls: { url: string; method: string; headers: Record<string, string>; body: string }[] = []
    let tokens = 0
    let expireFirst = true
    const fake = (async (u: string, o: RequestInit = {}) => {
      calls.push({ url: u, method: o.method ?? 'GET', headers: (o.headers ?? {}) as Record<string, string>, body: String(o.body ?? '') })
      if (u === 'https://id.test/oauth2/token') return json({ access_token: `tok${++tokens}abcdefghijk`, expires_in: 5000000, token_type: 'bearer' })
      if (u.startsWith('https://api.test/helix/streams')) {
        if (expireFirst) { expireFirst = false; return json({ message: 'Invalid OAuth token' }, 401) }
        return json({ data: [{ type: 'live', viewer_count: 87, user_login: 'gracechurch' }] })
      }
      return json({}, 404)
    }) as unknown as typeof fetch
    let state: ViewerChatState | null = null
    let on = true
    const chat = new ViewerChat({ settings: () => ({ on, youtube: '', twitch: 'gracechurch' }), youtubeKey: () => '', twitchApp: () => APP, twitchBase: { id: 'https://id.test', api: 'https://api.test/helix' }, emit: (s) => { state = s }, fetch: fake, connectTwitch: () => new PassThrough() })
    chat.apply()
    await wait(() => state?.viewers?.twitch === 87)
    expect(state!.viewers?.twitch).toBe(87)
    expect(tokens).toBe(2) // the 401 got a fresh token, once
    const tok = calls.find((c) => c.url.endsWith('/oauth2/token'))!
    expect(tok.method).toBe('POST')
    expect(tok.body).toContain(`client_id=${ID}`)
    expect(tok.body).toContain('grant_type=client_credentials')
    expect(calls.filter((c) => c.url.startsWith('https://api.test')).every((c) => c.headers['Client-Id'] === ID && /^Bearer tok\d/.test(c.headers.Authorization))).toBe(true)
    expect(calls.some((c) => c.url.includes(SECRET))).toBe(false) // the secret only travels in the token request's body
    expect(calls.at(-1)!.url).toBe('https://api.test/helix/streams?user_login=gracechurch')
    on = false
    chat.apply()
    expect(state!.viewers?.twitch).toBeUndefined()
    chat.dispose()
  })

  it('needs no app for the chat, and checks an app before it is saved', async () => {
    const fake = (async () => json({ status: 400, message: 'invalid client secret' }, 400)) as unknown as typeof fetch
    const chat = new ViewerChat({ settings: () => ({ on: true, youtube: '', twitch: 'gracechurch' }), youtubeKey: () => '', twitchApp: () => '', twitchBase: { id: 'https://id.test', api: 'https://api.test/helix' }, emit: () => undefined, fetch: fake, connectTwitch: () => new PassThrough() })
    await expect(chat.checkTwitchApp('nope')).rejects.toThrow(/Client ID and the Client Secret/)
    await expect(chat.checkTwitchApp(APP)).rejects.toThrow(/did not accept/)
    chat.dispose()
  })
})

describe('Round 57: a camera layout inside a Look', () => {
  const base: Look = { id: 'l1', name: 'Sermon', props: [], hideMessages: false, stageLayoutId: null, transition: null, transitionMs: null }
  it('is optional, checked, and applied with the rest of the look', () => {
    expect(isLook(base)).toBe(true) // looks saved before Round 57
    expect(isLook({ ...base, camera: null })).toBe(true)
    const withCam: Look = { ...base, camera: { target: 'stream', layout: 'pip' } }
    expect(isLook(withCam)).toBe(true)
    expect(isLook({ ...base, camera: { target: 'stream', layout: 'sideways' } })).toBe(false)
    expect(isLook({ ...base, camera: { target: 'stream', layout: 'pip', extra: 1 } })).toBe(false)
    expect(lookEffects(withCam, [])).toContainEqual({ kind: 'camera', target: 'stream', layout: 'pip' })
    expect(lookEffects(base, []).some((e) => e.kind === 'camera')).toBe(false)
    const plan = planMacro({ id: 'm', name: 'm', actions: [{ type: 'look', lookId: 'l1' }] } as never, { looks: [withCam], props: [], macros: [] } as never)
    expect(JSON.stringify(plan)).toContain('"kind":"camera"')
  })
})
