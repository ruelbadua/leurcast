import { GAP_NOTE, GapWatch, parseGapNote } from '@shared/pictureGap'
import { app, session } from 'electron'
import { connect, createServer, type Socket } from 'node:net'
import { join } from 'node:path'
import { FrameClock } from '@shared/stream'
import { MessageReader, message, u16, u32, type CaptureOptions } from '@shared/captureLink'
import { ownUsage } from './usageLog'
import { startOffscreenCapture } from './streamCapture'
import { EMBED_URLS, YOUTUBE_PAGE_URLS, relaxFraming, withEmbedReferer, youtubePlayerFor } from './frameHeaders'
import { parseWebControl } from '@shared/webControl'
import { cleanClock } from '@shared/videoClock'

/**
 * Round 90: the helper process that draws the stream (see shared/captureLink.ts). It never touches LeurCast's library: it has its
 * own empty profile and only draws the output page LeurCast gives it.
 *
 * Round 92: it runs at normal priority, as OBS does. Round 90 ran it, its drawing processes and the encoder below normal: on a
 * busy Windows PC (a 1080p video on the audience screen) Windows then let them run only in short bursts every 2 to 3 seconds,
 * and viewers saw a frozen picture with a few moving frames every 3 seconds. Being a separate process is what keeps the
 * audience screens smooth; a lower priority starved the stream.
 */
export function runCaptureHelper(o: CaptureOptions): void {
  app.setPath('userData', join(app.getPath('temp'), o.recording ? 'leurcast-record-profile' : 'leurcast-capture-profile'))
  app.commandLine.appendSwitch('disable-renderer-backgrounding')
  // The window is never shown: without these, Chromium may treat it as hidden and slow its timers and drawing down.
  app.commandLine.appendSwitch('disable-background-timer-throttling')
  app.commandLine.appendSwitch('disable-backgrounding-occluded-windows')
  app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion')
  app.on('window-all-closed', () => { /* the hidden window is all there is; LeurCast ends the helper */ })
  const quit = (): void => { app.exit(0) }
  void app.whenReady().then(async () => {
    // Round 174: files are kept for an hour under their number (/media/2), and this profile outlives LeurCast. After a file was replaced,
    // or another library restored, the page mixed the kept parts of the old file with the new one: the video was black on the stream
    // while the audience screen played it. So it begins with an empty cache (they are files of this same computer).
    await Promise.race([session.defaultSession.clearCache(), new Promise((r) => setTimeout(r, 2000))]).catch(() => {})
    // Round 97: a web page on a slide (Canva, Google Slides…) is drawn in a frame, as on the audience screen, so the sites that
    // forbid framing are let into one here too (see frameHeaders.ts).
    session.defaultSession.webRequest.onHeadersReceived({ urls: ['https://*/*'], types: ['subFrame'] }, (details, callback) => {
      callback({ responseHeaders: relaxFraming((details.responseHeaders ?? {}) as Record<string, string[]>) })
    })
    // Round 101: video players in a frame are told which site they are in (frameHeaders.ts), so YouTube plays instead of error 153.
    session.defaultSession.webRequest.onBeforeSendHeaders({ urls: EMBED_URLS, types: ['subFrame'] }, (details, callback) => {
      callback({ requestHeaders: withEmbedReferer(details.requestHeaders as Record<string, string>) })
    })

    // Round 103: a YouTube video page crashes a frame; the frame gets the video's player instead (frameHeaders.ts).
    session.defaultSession.webRequest.onBeforeRequest({ urls: YOUTUBE_PAGE_URLS, types: ['subFrame'] }, (details, callback) => {
      const player = youtubePlayerFor(details.url)
      callback(player ? { redirectURL: player } : {})
    })

    const ctl = connect(o.port, '127.0.0.1')
    ctl.setNoDelay(true)
    ctl.on('error', quit)
    ctl.on('close', quit)
    const send = (type: string, body?: Uint8Array): void => { if (!ctl.destroyed && ctl.writableLength < 2_000_000) ctl.write(message(type, body)) }
    ctl.write(message('H', Buffer.from(o.token, 'latin1'))) // first, before anything else is queued on the connection

    // The encoder connects here and reads raw pictures. A new encoder (after a restart) takes over from the old one.
    let sock: Socket | null = null
    const frameBytes = o.width * o.height * 4
    // Frames the connection to the encoder may hold. Round 95: 0.8 s (24 frames, about 90 MB at 720p). ffmpeg 7+ reads the picture
    // in step with the sound, which reaches it a few hundred ms after it was heard (user log: the clock 333 ms ahead of the encoder
    // with 6 frames). Each frame is written on time with its own picture and waits here, instead of the clock being held up and
    // then filling the encoder's next batch with copies of one picture.
    // Round 169: a recording holds up to 1.2 s (at most 300 MB). With 3 pictures, every one ffmpeg took late carried a newer picture than
    // its place in the file: on the user's PC about 1.1 s ahead of the sound. Now each waits here with its own picture, as in the stream.
    const DEPTH = o.recording ? Math.max(3, Math.min(Math.round(o.fps * 1.2), Math.floor(300_000_000 / (o.width * o.height * 4)))) : Math.max(6, Math.round(o.fps * 0.8))
    let painted = 0
    // The stream's video clock (round 92): exactly fps frames a second, so the encoder's timeline has no holes. Up to 0.8 s of frames
    // (round 95; three, then six before) may wait in the connection; beyond that the encoder is behind and the clock sends the owed frames
    // once it has caught up. Round 94: the timeline starts when the encoder really reads (after opening the sound device and the
    // graphics-card encoder), and a backlog the encoder never asks for is dropped instead of repaid with copies.
    const pacer = new FrameClock(o.fps, (f) => {
      const s = sock
      if (!s || s.destroyed || s.writableLength >= frameBytes * DEPTH) return false
      s.write(f)
      return true
    }, undefined, undefined, undefined, o.recording ? 30 : 5, DEPTH, // Round 169: a picture given up moves all later ones in a file; the recording goes on with fewer pictures long before 30 s
    undefined, undefined, () => {
      const s = sock
      return !!s && !s.destroyed && s.writableLength < frameBytes * DEPTH
    })
    pacer.keepOne = true // Round 127: two paints between two ticks both reach the stream (see FrameClock.keepOne)
    let connectedAt = 0
    let toldOrigin = 0
    const align = (origin: number): void => pacer.align(performance.now() - (Date.now() - origin))
    const video = createServer((s) => {
      if (o.recording) sock?.end(); else sock?.destroy() // Round 169: the pictures waiting for the part before still reach it
      sock = s
      // A new encoder starts its own timeline at frame 0.
      pacer.pause(); pacer.start()
      // Round 169: LeurCast can say when this encoder's sound began before the encoder connects here for its picture (a recording's next
      // part: 40 ms before). Starting the clock forgot it, and the whole part had its picture 0.2 s ahead of its sound.
      const prev = connectedAt
      connectedAt = Date.now()
      if (o.recording && prev > 0 && toldOrigin > prev + 1000) align(toldOrigin)
      s.setNoDelay(true)
      s.on('error', () => { /* the encoder closed it */ })
      s.on('close', () => { if (sock === s) sock = null })
      capture?.refresh?.()
    })
    // Round 92: how smoothly the pictures came and went, every 5 s, for LeurCast's log (the next report then shows which stage
    // held the stream up: the drawing, or the encoder taking the pictures).
    let paintGapMs = 0
    let lastPaint = 0
    const gaps = new GapWatch()
    let gapTimer: ReturnType<typeof setInterval> | null = null
    let stats: ReturnType<typeof setInterval> | null = null
    let capture: ReturnType<typeof startOffscreenCapture> | null = null
    let counter: ReturnType<typeof setInterval> | null = null
    let offsetTimer: ReturnType<typeof setInterval> | null = null
    const begin = (url: string): void => {
      if (capture) return
      const onPicture = (f: Uint8Array | (() => Uint8Array), same = false): void => {
        if (same) { pacer.update(f); return } // Round 148: a second paint of the same moment (see streamCapture.ts)
        const t = performance.now()
        if (lastPaint) paintGapMs = Math.max(paintGapMs, t - lastPaint)
        lastPaint = t
        gaps.paint(t)
        painted++; pacer.push(f)
      }
      capture = startOffscreenCapture(url, o.width, o.height, o.fps, onPicture, o.sound ? (a) => send('A', new Uint8Array(a.buffer, a.byteOffset, a.byteLength)) : undefined, onPicture, (t) => {
        if (t.startsWith(GAP_NOTE)) { const n = parseGapNote(t); if (n) gaps.note(n, performance.now()); return }
        send('C', Buffer.from(t, 'utf8'))
      })
      gapTimer = setInterval(() => { const l = gaps.due(performance.now()); if (l) send('C', Buffer.from(l, 'utf8')) }, 1000)
      pacer.start()
      counter = setInterval(() => send('F', Buffer.concat([u32(painted), u32(pacer.sent + pacer.skipped)])), 500)
      // Round 133: once a second, how much later than their place on the timeline the pictures sent went out (see pictureOffset).
      offsetTimer = setInterval(() => { const o = pacer.pictureOffset(); if (o !== null && Number.isFinite(o)) { const b = Buffer.alloc(8); b.writeDoubleLE(o, 0); send('P', b) } }, 1000)
      let before = { painted: 0, sent: 0, repeats: 0, skipped: 0, lost: 0, resynced: 0, converted: 0, kept: 0 }
      stats = setInterval(() => {
        const st = pacer.takeStats()
        const now = { painted, sent: st.sent, repeats: st.repeats, skipped: st.skipped, lost: st.lost, resynced: st.resynced, converted: pacer.converted, kept: pacer.kept }
        const d = (k: keyof typeof now) => now[k] - before[k]
        send('S', Buffer.from(JSON.stringify({ painted: d('painted'), sent: d('sent'), repeats: d('repeats'), waits: d('skipped'), lost: d('lost'), resynced: d('resynced'), converted: d('converted'), kept: d('kept'), maxLateMs: st.maxLateMs, maxPaintGapMs: Math.round(paintGapMs) }), 'utf8'))
        // Round 142: a still page paints nothing (normal). The first paint after a still stretch is not a gap in the drawing: the
        // user's log showed "maxPaintGapMs 611754" (10 minutes on one slide) right after a change of slide.
        if (now.painted === before.painted) lastPaint = 0
        before = now; paintGapMs = 0
      }, 5000)
      // Until the page paints, the encoder gets black, so the stream can start.
      setTimeout(() => {
        if (painted > 0) return
        const black = new Uint8Array(frameBytes)
        for (let i = 3; i < black.length; i += 4) black[i] = 255
        pacer.push(black)
        capture?.refresh?.()
      }, 1500)
    }
    const reader = new MessageReader((type, body) => {
      if (type === 'U') begin(body.toString('utf8'))
      // Round 96: when the stream's sound timeline began (Date.now), so each frame shows the picture of its own moment on it.
      else if (type === 'T' && body.length === 8) { toldOrigin = body.readDoubleLE(0); align(toldOrigin) }
      else if (type === 'r') capture?.refresh?.()
      // Round 175: a small picture for the technician desk, and what this process uses, for LeurCast's log.
      else if (type === 'p') void (capture?.picture?.() ?? Promise.resolve(null)).catch(() => null).then((j) => send('J', j ?? undefined))
      // Round 198: the pictures of the cameras the page has open, for the technician desk.
      else if (type === 'q') void (capture?.cameras?.() ?? Promise.resolve('')).catch(() => '').then((t) => send('Q', Buffer.from(t, 'utf8')))
      else if (type === 'm') send('M', Buffer.from(JSON.stringify(ownUsage()), 'utf8'))
      // Round 168: a recording stops: no more pictures, and those waiting still reach ffmpeg before the connection closes.
      else if (type === 'E') { pacer.stop(); capture?.stop(); if (stats) clearInterval(stats); stats = null; sock?.end() }
      // Round 132: the clock the stream page's video picture follows (the video's sound is made by it in LeurCast).
      else if (type === 'K') { let c = null; try { c = cleanClock(JSON.parse(body.toString('utf8'))) } catch { c = null } capture?.videoClock?.(c) }
      else if (type === 'W') { let c = null; try { c = parseWebControl(JSON.parse(body.toString('utf8'))) } catch { c = null } if (c) capture?.web?.(c) }
    })
    ctl.on('data', (chunk) => { if (!reader.push(chunk)) quit() })
    video.on('error', quit)
    video.listen(0, '127.0.0.1', () => send('R', u16((video.address() as { port: number }).port)))
    app.on('before-quit', () => { if (gapTimer) clearInterval(gapTimer); if (stats) clearInterval(stats); if (counter) clearInterval(counter); if (offsetTimer) clearInterval(offsetTimer); pacer.stop(); capture?.stop(); sock?.destroy(); video.close() })
  })
}
