import { connect as tlsConnect } from 'node:tls'
import type { Duplex } from 'node:stream'
import { liveVideoFromPage, mergeMessages, parseTwitchLine, readYouTubeMessages, youtubeTarget, type YouTubeTarget, type ChatPlatform, type ChatSourceStatus, type ViewerChatSettings, type ViewerChatState, type ViewerMessage } from '@shared/viewerChat'

export interface ViewerChatDeps {
  settings(): ViewerChatSettings
  youtubeKey(): string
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

/**
 * Reads the viewers' chat from YouTube and Twitch while it is switched on. Each source reconnects by itself (backing off up to a
 * minute) and reports its state in plain words; nothing is ever posted to either service.
 */
export class ViewerChat {
  private messages: ViewerMessage[] = []
  private status: Record<ChatPlatform, ChatSourceStatus> = { youtube: { platform: 'youtube', state: 'off', message: null }, twitch: { platform: 'twitch', state: 'off', message: null } }
  private twitch: { sock: Duplex; channel: string } | null = null
  private twitchRetry: ReturnType<typeof setTimeout> | null = null
  private twitchTries = 0
  private yt: { target: string; timer: ReturnType<typeof setTimeout> | null; stopped: boolean } | null = null
  private key = ''

  constructor(private d: ViewerChatDeps) {}

  state(): ViewerChatState { return { messages: this.messages, sources: [this.status.youtube, this.status.twitch] } }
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
    const fail = (why: string, retryMs = 60_000) => { if (run.stopped) return; this.set('youtube', 'error', why); later(retryMs, () => void find()) }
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
          if (!video) { waiting('The channel is not live yet. CueDeck checks every 20 seconds and starts reading as soon as it is.'); return }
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
        void poll(chatId, null)
      } catch (e) { fail(reach(e), 15_000) }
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
        if (out.ended) { fail(target.kind === 'channel' ? 'The stream ended. Waiting for the next one.' : 'The YouTube stream has ended.', target.kind === 'channel' ? 20_000 : 60_000); return }
        later(out.waitMs, () => void poll(chatId, out.nextPageToken))
      } catch (e) { fail(reach(e), 15_000) }
    }
    void find()
  }
  private stopYouTube(): void {
    if (this.yt) { this.yt.stopped = true; if (this.yt.timer) clearTimeout(this.yt.timer) }
    this.yt = null
    if (this.status.youtube.state !== 'off') this.set('youtube', 'off')
  }

  dispose(): void { this.stopTwitch(); this.stopYouTube() }
}
