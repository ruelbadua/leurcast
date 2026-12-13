import { connect as tlsConnect } from 'node:tls'
import type { Duplex } from 'node:stream'
import { readTwitchToken, readTwitchViewers, splitTwitchApp, twitchError, facebookError, isFacebookToken, liveVideoFromPage, mergeMessages, parseTwitchLine, readFacebookComments, readFacebookLive, readFacebookVideo, readYouTubeMessages, readYouTubeViewers, youtubeTarget, type YouTubeTarget, type ChatPlatform, type ChatSourceStatus, type ViewerChatSettings, type ViewerChatState, type ViewerMessage } from '@shared/viewerChat'

export interface ViewerChatDeps {
  settings(): ViewerChatSettings
  youtubeKey(): string
  /** Round 56: the Facebook Page access token ('' when none is saved). */
  facebookToken?(): string
  facebookBase?: string
  /** Round 57: the church's Twitch app ("clientId:clientSecret", '' when none), only for the viewer count. */
  twitchApp?(): string
  twitchBase?: { id: string; api: string }
  emit(s: ViewerChatState): void
  /** Opens Twitch's chat server (TLS). Tests give a local socket. */
  connectTwitch?(): Duplex
  /** Electron's net.fetch in the app: the system's network stack, proxy and certificates (Node's own fetch fails behind some antivirus HTTPS scanning). */
  fetch?: typeof fetch
  youtubeBase?: string
  youtubePages?: string // https://www.youtube.com, for a channel's /live page
  log?(level: 'info' | 'warn', message: string): void
}

const YT = 'https://www.googleapis.com/youtube/v3'
export const FB_GRAPH = 'https://graph.facebook.com/v21.0'
export const TWITCH = { id: 'https://id.twitch.tv', api: 'https://api.twitch.tv/helix' }
/** How often the viewer counts are asked for (YouTube: 1 unit of the daily allowance each time). */
const VIEWERS_EVERY_MS = 30_000

/**
 * Reads the viewers' chat from YouTube and Twitch while it is switched on. Each source reconnects by itself (backing off up to a
 * minute) and reports its state in plain words; nothing is ever posted to either service.
 */
export class ViewerChat {
  private messages: ViewerMessage[] = []
  private status: Record<ChatPlatform, ChatSourceStatus> = { youtube: { platform: 'youtube', state: 'off', message: null }, twitch: { platform: 'twitch', state: 'off', message: null }, facebook: { platform: 'facebook', state: 'off', message: null } }
  private viewers: Partial<Record<ChatPlatform, number>> = {}
  private fb: { token: string; timer: ReturnType<typeof setTimeout> | null; stopped: boolean } | null = null
  private twitch: { sock: Duplex; channel: string } | null = null
  private twitchRetry: ReturnType<typeof setTimeout> | null = null
  private twitchTries = 0
  private yt: { target: string; timer: ReturnType<typeof setTimeout> | null; stopped: boolean } | null = null
  private key = ''

  constructor(private d: ViewerChatDeps) {}

  state(): ViewerChatState { return { messages: this.messages, sources: [this.status.youtube, this.status.twitch, this.status.facebook], viewers: { ...this.viewers } } }
  private setViewers(p: ChatPlatform, n: number | null): void {
    if ((this.viewers[p] ?? null) === n) return
    if (n === null) delete this.viewers[p]; else this.viewers[p] = n
    this.push()
  }
  private push(): void { this.d.emit(this.state()) }
  private set(p: ChatPlatform, state: ChatSourceStatus['state'], message: string | null = null): void { this.status[p] = { platform: p, state, message }; this.push() }
  private add(m: ViewerMessage[]): void { const next = mergeMessages(this.messages, m); if (next !== this.messages) { this.messages = next; this.push() } }

  /** Starts, stops or changes the sources to match the settings (and the saved YouTube key). */
  apply(): void {
    const s = this.d.settings()
    const channel = s.on ? s.twitch.trim().toLowerCase() : ''
    if (this.twitch?.channel !== channel || (!channel && this.status.twitch.state !== 'off')) {
      this.stopTwitch()
      if (channel) { this.twitchTries = 0; this.startTwitch(channel) }
    }
    const app = channel ? (this.d.twitchApp?.() ?? '') : ''
    const countKey = channel && splitTwitchApp(app) ? `${channel}|${app}` : ''
    if ((this.twitchCount?.key ?? '') !== countKey) { this.stopTwitchCount(); if (countKey) this.startTwitchCount(channel, app, countKey) }
    const input = s.on ? s.youtube.trim() : ''
    const target = input ? youtubeTarget(input) : null
    const id = target ? JSON.stringify(target) : ''
    const key = this.d.youtubeKey()
    if (this.yt?.target !== id || this.key !== key || (!id && this.status.youtube.state !== 'off')) {
      this.stopYouTube()
      this.key = key
      if (input && !target) this.set('youtube', 'error', 'Paste your channel (@name), its address, or the address of the live stream.')
      else if (target && !key) this.set('youtube', 'error', 'Add a YouTube API key to read the YouTube chat.')
      else if (target) this.startYouTube(target, id)
    }
    const fbToken = s.on && s.facebook ? (this.d.facebookToken?.() ?? '') : ''
    const fbWanted = s.on && s.facebook === true
    if ((this.fb?.token ?? null) !== (fbWanted ? fbToken : null) || (!fbWanted && this.status.facebook.state !== 'off')) {
      this.stopFacebook()
      if (fbWanted && !fbToken) this.set('facebook', 'error', 'Add a Facebook Page access token to read the Facebook comments.')
      else if (fbWanted && !isFacebookToken(fbToken)) this.set('facebook', 'error', 'The saved Facebook token does not look right. Save it again.')
      else if (fbWanted) this.startFacebook(fbToken)
    }
  }

  clear(): void { this.messages = []; this.push() }

  // ---------- Twitch: anonymous, read-only IRC over TLS ----------
  private startTwitch(channel: string): void {
    this.set('twitch', 'connecting')
    let sock: Duplex
    try { sock = this.d.connectTwitch ? this.d.connectTwitch() : tlsConnect({ host: 'irc.chat.twitch.tv', port: 6697, servername: 'irc.chat.twitch.tv' }) } catch (e) { this.twitchFailed(channel, (e as Error).message); return }
    this.twitch = { sock, channel }
    let buf = ''
    const nick = `justinfan${10000 + Math.floor(Math.random() * 80000)}` // Twitch's name for anonymous readers
    sock.write(`CAP REQ :twitch.tv/tags\r\nPASS SCHMOOPIIE\r\nNICK ${nick}\r\nJOIN #${channel}\r\n`)
    sock.on('data', (chunk: Buffer) => {
      buf += chunk.toString('utf8')
      const lines = buf.split('\r\n'); buf = lines.pop() ?? ''
      const got: ViewerMessage[] = []
      for (const line of lines) {
        if (/ 366 /.test(line) || / JOIN #/.test(line)) { if (this.status.twitch.state !== 'live') { this.twitchTries = 0; this.set('twitch', 'live') } }
        if (/:Login unsuccessful|NOTICE \* :Improperly formatted/.test(line)) this.set('twitch', 'error', 'Twitch refused the connection.')
        const r = parseTwitchLine(line)
        if (r && 'ping' in r) sock.write(`PONG ${r.ping}\r\n`)
        else if (r) got.push(r)
      }
      this.add(got)
    })
    sock.on('error', (e: Error) => { this.d.log?.('warn', `Twitch chat: ${e.message}`) })
    sock.on('close', () => { if (this.twitch?.sock === sock) { this.twitch = null; this.twitchFailed(channel, 'The connection to Twitch closed.') } })
  }
  private twitchFailed(channel: string, why: string): void {
    const wait = Math.min(60_000, 2000 * 2 ** this.twitchTries++)
    this.set('twitch', 'error', `${why} Trying again in ${Math.round(wait / 1000)} s.`)
    this.twitchRetry = setTimeout(() => { this.twitchRetry = null; if (this.d.settings().on && this.d.settings().twitch.trim().toLowerCase() === channel) this.startTwitch(channel) }, wait)
    this.twitchRetry.unref?.()
  }
  private stopTwitch(): void {
    if (this.twitchRetry) { clearTimeout(this.twitchRetry); this.twitchRetry = null }
    const t = this.twitch
    this.twitch = null
    if (t) { t.sock.removeAllListeners('close'); t.sock.destroy() }
    if (this.status.twitch.state !== 'off') this.set('twitch', 'off')
  }

  // ---------- YouTube: the Data API, polled as often as YouTube asks ----------
  private startYouTube(target: YouTubeTarget, id: string): void {
    const run = { target: id, timer: null as ReturnType<typeof setTimeout> | null, stopped: false }
    this.yt = run
    this.set('youtube', 'connecting', target.kind === 'channel' ? 'Looking for the live stream…' : null)
    const f = this.d.fetch ?? fetch
    const base = this.d.youtubeBase ?? YT
    const pages = this.d.youtubePages ?? 'https://www.youtube.com'
    const key = encodeURIComponent(this.key)
    let lastSearch = 0
    const later = (ms: number, fn: () => void) => { if (!run.stopped) { run.timer = setTimeout(fn, ms); run.timer.unref?.() } }
    const fail = (why: string, retryMs = 60_000) => { if (run.stopped) return; this.setViewers('youtube', null); this.set('youtube', 'error', why); later(retryMs, () => void find()) }
    const waiting = (why: string) => { if (run.stopped) return; this.set('youtube', 'connecting', why); later(20_000, () => void find()) }
    const errorOf = async (r: Response): Promise<{ text: string; reason: string }> => {
      let reason = ''
      try { reason = ((await r.json()) as { error?: { errors?: { reason?: string }[] } }).error?.errors?.[0]?.reason ?? '' } catch { /* not JSON */ }
      if (/keyInvalid|API key not valid/i.test(reason) || (r.status === 400 && !reason)) return { reason, text: 'YouTube did not accept the API key.' }
      if (/quotaExceeded|rateLimitExceeded/i.test(reason)) return { reason, text: 'The YouTube API key has used up today’s allowance. The chat comes back tomorrow, or use another key.' }
      if (/liveChatEnded/i.test(reason)) return { reason, text: 'The YouTube chat has ended.' }
      if (/liveChatDisabled/i.test(reason)) return { reason, text: 'The chat is turned off for this stream in YouTube Studio.' }
      if (/forbidden|accessNotConfigured/i.test(reason) || r.status === 403) return { reason, text: 'YouTube refused: turn on the YouTube Data API v3 for this key in Google Cloud Console.' }
      return { reason, text: `YouTube answered ${r.status}${reason ? ` (${reason})` : ''}.` }
    }
    const reach = (e: unknown) => `Could not reach YouTube (${(e as Error).message}). Check the internet connection.`
    /** A channel's live video: its /live page first (no API allowance used), then, at most every 5 minutes, a search (100 units). */
    const liveVideoOf = async (t: Extract<YouTubeTarget, { kind: 'channel' }>): Promise<string | null> => {
      try {
        const page = await f(`${pages}/${t.handle ? encodeURIComponent(t.handle).replace('%40', '@') : `channel/${t.channelId}`}/live`, { headers: { 'accept-language': 'en' } })
        if (page.ok) { const v = liveVideoFromPage(await page.text()); if (v) return v }
      } catch { /* fall back to the API */ }
      if (Date.now() - lastSearch < 5 * 60_000) return null
      lastSearch = Date.now()
      let channel = t.channelId
      if (!channel && t.handle) {
        const r = await f(`${base}/channels?part=id&forHandle=${encodeURIComponent(t.handle)}&key=${key}`)
        if (!r.ok) throw new Error((await errorOf(r)).text)
        channel = ((await r.json()) as { items?: { id?: string }[] }).items?.[0]?.id ?? null
        if (!channel) throw new Error(`YouTube has no channel called ${t.handle}.`)
      }
      const r = await f(`${base}/search?part=id&channelId=${channel}&eventType=live&type=video&maxResults=1&key=${key}`)
      if (!r.ok) throw new Error((await errorOf(r)).text)
      return ((await r.json()) as { items?: { id?: { videoId?: string } }[] }).items?.[0]?.id?.videoId ?? null
    }
    const find = async (): Promise<void> => {
      try {
        let video = target.kind === 'video' ? target.id : null
        if (target.kind === 'channel') {
          try { video = await liveVideoOf(target) } catch (e) { if (!run.stopped) fail((e as Error).message); return }
          if (run.stopped) return
          if (!video) { waiting('The channel is not live yet. LeurCast checks every 20 seconds and starts reading as soon as it is.'); return }
        }
        const r = await f(`${base}/videos?part=liveStreamingDetails&id=${video}&key=${key}`)
        if (run.stopped) return
        if (!r.ok) { fail((await errorOf(r)).text); return }
        const j = (await r.json()) as { items?: { liveStreamingDetails?: { activeLiveChatId?: string; actualEndTime?: string } }[] }
        if (!j.items?.length) { fail('That YouTube video was not found. Check the address, or paste your channel (@name) instead.'); return }
        const chatId = j.items[0].liveStreamingDetails?.activeLiveChatId
        if (!chatId) {
          if (j.items[0].liveStreamingDetails?.actualEndTime) { fail(target.kind === 'channel' ? 'The last stream has ended. Waiting for the next one.' : 'That stream has ended. Paste your channel (@name) to follow every new stream by itself.', target.kind === 'channel' ? 20_000 : 60_000); return }
          waiting('The stream is not live yet (or its chat is off). Checking every 20 seconds.'); return
        }
        this.setViewers('youtube', readYouTubeViewers(j))
        videoId = video
        lastCount = Date.now()
        void poll(chatId, null)
      } catch (e) { fail(reach(e), 15_000) }
    }
    let videoId: string | null = null
    let lastCount = 0
    /** Round 56: how many are watching, at most every 30 seconds (1 unit of the key's allowance each time). */
    const count = async (): Promise<void> => {
      if (!videoId || Date.now() - lastCount < VIEWERS_EVERY_MS) return
      lastCount = Date.now()
      try {
        const r = await f(`${base}/videos?part=liveStreamingDetails&id=${videoId}&key=${key}`)
        if (!run.stopped && r.ok) this.setViewers('youtube', readYouTubeViewers(await r.json()))
      } catch { /* the count waits for the next time */ }
    }
    const poll = async (chatId: string, page: string | null): Promise<void> => {
      try {
        const r = await f(`${base}/liveChat/messages?liveChatId=${encodeURIComponent(chatId)}&part=snippet,authorDetails&maxResults=200${page ? `&pageToken=${encodeURIComponent(page)}` : ''}&key=${key}`)
        if (run.stopped) return
        if (!r.ok) {
          const e = await errorOf(r)
          // The chat ended or moved (a new broadcast): look for the live stream again.
          if (/liveChatEnded|liveChatNotFound/i.test(e.reason)) { fail(target.kind === 'channel' ? 'The stream ended. Waiting for the next one.' : e.text, 20_000); return }
          fail(e.text); return
        }
        const out = readYouTubeMessages(await r.json())
        if (this.status.youtube.state !== 'live') this.set('youtube', 'live')
        this.add(out.messages)
        void count()
        if (out.ended) { fail(target.kind === 'channel' ? 'The stream ended. Waiting for the next one.' : 'The YouTube stream has ended.', target.kind === 'channel' ? 20_000 : 60_000); return }
        later(out.waitMs, () => void poll(chatId, out.nextPageToken))
      } catch (e) { fail(reach(e), 15_000) }
    }
    void find()
  }
  private stopYouTube(): void {
    if (this.yt) { this.yt.stopped = true; if (this.yt.timer) clearTimeout(this.yt.timer) }
    this.yt = null
    this.setViewers('youtube', null)
    if (this.status.youtube.state !== 'off') this.set('youtube', 'off')
  }

  // ---------- Round 56: Facebook Live, through the Graph API with the Page's access token ----------
  private startFacebook(token: string): void {
    const run = { token, timer: null as ReturnType<typeof setTimeout> | null, stopped: false }
    this.fb = run
    this.set('facebook', 'connecting', 'Looking for the Page’s live video…')
    const f = this.d.fetch ?? fetch
    const base = this.d.facebookBase ?? FB_GRAPH
    const auth = { headers: { Authorization: `Bearer ${token}` } }
    let tries = 0
    const later = (ms: number, fn: () => void) => { if (!run.stopped) { run.timer = setTimeout(fn, ms); run.timer.unref?.() } }
    const get = async (path: string): Promise<{ ok: true; json: unknown } | { ok: false; why: string; status: number }> => {
      const r = await f(`${base}${path}`, auth)
      let json: unknown = null
      try { json = await r.json() } catch { /* not JSON */ }
      return r.ok ? { ok: true, json } : { ok: false, why: facebookError(r.status, json), status: r.status }
    }
    const fail = (why: string) => {
      if (run.stopped) return
      this.setViewers('facebook', null)
      const wait = Math.min(60_000, 5000 * 2 ** tries++)
      this.set('facebook', 'error', why)
      later(wait, () => void find())
    }
    const find = async (): Promise<void> => {
      try {
        const r = await get(`/me/live_videos?broadcast_status=${encodeURIComponent('["LIVE"]')}&fields=id,status,live_views&limit=5`)
        if (run.stopped) return
        if (!r.ok) { fail(r.why); return }
        const live = readFacebookLive(r.json)
        if (!live) { tries = 0; this.setViewers('facebook', null); this.set('facebook', 'connecting', 'The Page is not live yet. LeurCast checks every 20 seconds and starts reading as soon as it is.'); later(20_000, () => void find()); return }
        tries = 0
        this.setViewers('facebook', live.viewers)
        this.set('facebook', 'live')
        void poll(live.id, Date.now())
      } catch (e) { fail(`Could not reach Facebook (${(e as Error).message}). Check the internet connection.`) }
    }
    const poll = async (video: string, lastCount: number): Promise<void> => {
      try {
        const r = await get(`/${video}/comments?filter=stream&order=reverse_chronological&fields=id,message,created_time,from&limit=50`)
        if (run.stopped) return
        if (!r.ok) { fail(r.why); return }
        this.add(readFacebookComments(r.json))
        if (Date.now() - lastCount >= VIEWERS_EVERY_MS) {
          lastCount = Date.now()
          const v = await get(`/${video}?fields=status,live_views`)
          if (run.stopped) return
          if (v.ok) {
            const s = readFacebookVideo(v.json)
            this.setViewers('facebook', s.viewers)
            if (!s.live) { this.setViewers('facebook', null); this.set('facebook', 'connecting', 'The live video ended. Waiting for the next one.'); later(20_000, () => void find()); return }
          }
        }
        later(5000, () => void poll(video, lastCount))
      } catch (e) { fail(`Could not reach Facebook (${(e as Error).message}). Check the internet connection.`) }
    }
    void find()
  }
  private stopFacebook(): void {
    if (this.fb) { this.fb.stopped = true; if (this.fb.timer) clearTimeout(this.fb.timer) }
    this.fb = null
    this.setViewers('facebook', null)
    if (this.status.facebook.state !== 'off') this.set('facebook', 'off')
  }

  /** Checks a Page access token before it is saved; gives the Page's name. */
  async checkFacebookToken(token: string): Promise<string> {
    if (!isFacebookToken(token)) throw new Error('Paste the whole Page access token (a long string of letters and digits, starting with EAA).')
    const f = this.d.fetch ?? fetch
    let r: Response
    try { r = await f(`${this.d.facebookBase ?? FB_GRAPH}/me?fields=id,name`, { headers: { Authorization: `Bearer ${token}` } }) } catch { throw new Error('Could not reach Facebook. Check the internet connection.') }
    let json: unknown = null
    try { json = await r.json() } catch { /* not JSON */ }
    if (!r.ok) throw new Error(facebookError(r.status, json))
    const name = (json as { name?: unknown } | null)?.name
    return typeof name === 'string' ? name.slice(0, 120) : 'your Page'
  }

  // ---------- Round 57: the Twitch viewer count (Helix, with the church's own Twitch app) ----------
  private twitchCount: { key: string; timer: ReturnType<typeof setTimeout> | null; stopped: boolean } | null = null
  private twitchToken: { app: string; token: string; until: number } | null = null
  private async twitchAppToken(app: string, fresh = false): Promise<string> {
    const now = Date.now()
    if (!fresh && this.twitchToken?.app === app && this.twitchToken.until > now) return this.twitchToken.token
    const a = splitTwitchApp(app)
    if (!a) throw new Error('The saved Twitch app does not look right. Save it again.')
    const f = this.d.fetch ?? fetch
    const body = new URLSearchParams({ client_id: a.clientId, client_secret: a.clientSecret, grant_type: 'client_credentials' })
    const r = await f(`${(this.d.twitchBase ?? TWITCH).id}/oauth2/token`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: body.toString() })
    let json: unknown = null
    try { json = await r.json() } catch { /* not JSON */ }
    if (!r.ok) throw new Error(twitchError(r.status, json))
    const t = readTwitchToken(json, now)
    if (!t) throw new Error('Twitch did not send an access token.')
    this.twitchToken = { app, ...t }
    return t.token
  }
  /** Viewers of `channel` now, or null when it is not live. */
  async twitchViewers(channel: string, app: string): Promise<number | null> {
    const a = splitTwitchApp(app)
    if (!a) throw new Error('The saved Twitch app does not look right. Save it again.')
    const f = this.d.fetch ?? fetch
    const ask = async (fresh: boolean) => f(`${(this.d.twitchBase ?? TWITCH).api}/streams?user_login=${encodeURIComponent(channel)}`, { headers: { 'Client-Id': a.clientId, Authorization: `Bearer ${await this.twitchAppToken(app, fresh)}` } })
    let r = await ask(false)
    if (r.status === 401) r = await ask(true) // the token ran out or was revoked: get a new one once
    let json: unknown = null
    try { json = await r.json() } catch { /* not JSON */ }
    if (!r.ok) throw new Error(twitchError(r.status, json))
    return readTwitchViewers(json)
  }
  private startTwitchCount(channel: string, app: string, key: string): void {
    const run = { key, timer: null as ReturnType<typeof setTimeout> | null, stopped: false }
    this.twitchCount = run
    let lastError = ''
    const tick = async () => {
      if (run.stopped) return
      try { const n = await this.twitchViewers(channel, app); if (!run.stopped) this.setViewers('twitch', n); lastError = '' } catch (e) {
        const msg = (e as Error).message
        if (msg !== lastError) this.d.log?.('warn', `Twitch viewer count: ${msg}`)
        lastError = msg
        if (!run.stopped) this.setViewers('twitch', null)
      }
      if (!run.stopped) { run.timer = setTimeout(() => void tick(), VIEWERS_EVERY_MS); run.timer.unref?.() }
    }
    void tick()
  }
  private stopTwitchCount(): void {
    if (this.twitchCount) { this.twitchCount.stopped = true; if (this.twitchCount.timer) clearTimeout(this.twitchCount.timer) }
    this.twitchCount = null
    this.setViewers('twitch', null)
  }
  /** Checks a Twitch app before it is saved (gets an app token with it). */
  async checkTwitchApp(app: string): Promise<void> {
    if (!splitTwitchApp(app)) throw new Error('Paste the Client ID and the Client Secret of your Twitch app (30 letters and digits each).')
    try { await this.twitchAppToken(app, true) } catch (e) { if (e instanceof TypeError) throw new Error('Could not reach Twitch. Check the internet connection.'); throw e }
  }

  dispose(): void { this.stopTwitch(); this.stopYouTube(); this.stopFacebook(); this.stopTwitchCount() }
}
