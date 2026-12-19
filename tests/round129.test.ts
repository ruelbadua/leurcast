import { describe, expect, it } from 'vitest'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buildSenderArgs, SENDER_FLV_FLAGS } from '../src/shared/stream'
import { clickerMove, isWebPresentationUrl, stepInList, webPresentationOf } from '../src/shared/liveNav'
import { clickerKeyFor, injectedRecently, noteInjectedKeys } from '../src/main/clickerKeys'
import { embedUrl } from '../src/shared/web'

/** The AAC sequence headers (packet type 0) of an FLV file, as hex, in order. */
function aacHeaders(flv: Buffer): string[] {
  const out: string[] = []
  let o = flv.readUInt32BE(5) + 4
  while (o + 11 <= flv.length) {
    const type = flv[o]
    const size = flv.readUIntBE(o + 1, 3)
    const body = flv.subarray(o + 11, o + 11 + size)
    if (type === 8 && body.length > 1 && body[1] === 0) out.push(body.toString('hex'))
    o += 11 + size + 4
  }
  return out
}

const ffmpeg = ['/usr/bin/ffmpeg', '/usr/local/bin/ffmpeg'].find((p) => existsSync(p))

describe('Round 129: the sender gives YouTube a complete AAC description from the first header', () => {
  it('asks the FLV muxer to take the AAC description from the sound itself (RTMP and RTMPS, not SRT)', () => {
    expect(SENDER_FLV_FLAGS).toBe('no_duration_filesize+aac_seq_header_detect')
    for (const url of ['rtmp://a.rtmp.youtube.com/live2', 'rtmps://a.rtmps.youtube.com:443/live2']) {
      const a = buildSenderArgs(url, 'KEY')
      expect(a[a.indexOf('-flvflags') + 1]).toBe(SENDER_FLV_FLAGS)
      expect(a.join(' ')).toContain('-c copy')
      expect(a.join(' ')).toContain('-bsf:a aac_adtstoasc')
    }
    expect(buildSenderArgs('srt://example.com:9000', '').includes('-flvflags')).toBe(false)
  })

  it.skipIf(!ffmpeg)('the first AAC header sent is the full one (before: an empty one, af00), and the sound packets are unchanged', () => {
    const dir = mkdtempSync(join(tmpdir(), 'lc129-'))
    try {
      const ts = join(dir, 'enc.ts')
      // An encoder-like MPEG-TS: H.264 + AAC 48 kHz stereo, as the stream's encoder makes it.
      const enc = spawnSync(ffmpeg!, ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=320x180:r=30', '-f', 'lavfi', '-i', 'sine=f=1000:r=48000',
        '-t', '3', '-map', '0:v', '-map', '1:a', '-c:v', 'libx264', '-preset', 'ultrafast', '-g', '60', '-c:a', 'aac', '-b:a', '128k', '-ar', '48000', '-ac', '2',
        '-flags', '+global_header', '-f', 'mpegts', '-muxdelay', '0', '-muxpreload', '0', ts])
      if (enc.status !== 0) return // no H.264 encoder in this ffmpeg: nothing to measure
      const send = (flags: string, out: string): Buffer => {
        const args = buildSenderArgs('rtmp://example.invalid/live', 'K').slice(0, -1)
        const i = args.indexOf('-send_buffer_size'); args.splice(i, 2) // a file, not a socket
        args[args.indexOf('-flvflags') + 1] = flags
        const r = spawnSync(ffmpeg!, ['-y', ...args.filter((x) => x !== '-progress' && x !== 'pipe:2'), out], { input: readFileSync(ts) })
        expect(r.status).toBe(0)
        return readFileSync(out)
      }
      const before = aacHeaders(send('no_duration_filesize', join(dir, 'old.flv')))
      const now = aacHeaders(send(SENDER_FLV_FLAGS, join(dir, 'new.flv')))
      expect(before[0]).toBe('af00') // what YouTube was sent first until now
      expect(now.length).toBeGreaterThan(0)
      for (const h of now) expect(h.startsWith('af00') && h.length >= 8).toBe(true) // every header carries an AudioSpecificConfig
      const packets = (f: string): string => spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'packet=dts,size', '-of', 'csv=p=0', f], { encoding: 'utf8' }).stdout.replace(/,\s*$/gm, '')
      if (spawnSync('ffprobe', ['-version']).status === 0) expect(packets(join(dir, 'new.flv'))).toBe(packets(join(dir, 'old.flv')))
    } finally { rmSync(dir, { recursive: true, force: true }) }
  })
})


describe('Round 129: Next / Previous for the live presentation, from anywhere', () => {
  it('knows slide-show web pages (pasted and embedded addresses) from other pages', () => {
    const shows = [
      'https://www.canva.com/design/DAF123abc/view', 'https://www.canva.com/design/DAF123abc/view?embed',
      'https://docs.google.com/presentation/d/1AbC_dEf/edit', 'https://docs.google.com/presentation/d/1AbC_dEf/embed?start=false',
      'https://www.figma.com/slides/AbC/Deck', 'https://www.figma.com/proto/AbC/Flow', 'https://pitch.com/v/talk-abc', 'https://prezi.com/p/abc/talk/',
      'https://gamma.app/docs/abc', 'https://slides.com/someone/deck', 'https://onedrive.live.com/embed?resid=ABC!123', 'https://contoso.sharepoint.com/:p:/s/team/abc',
      'https://express.adobe.com/page/AbC/'
    ]
    for (const u of shows) { expect(isWebPresentationUrl(u)).toBe(true); expect(isWebPresentationUrl(embedUrl(u))).toBe(true) }
    for (const u of ['https://www.youtube.com/watch?v=abcdefghijk', 'https://www.youtube.com/embed/abcdefghijk', 'https://vimeo.com/123', 'https://example.com/',
      'https://docs.google.com/document/d/abc/edit', 'https://www.canva.com/', 'https://www.figma.com/file/abc/Design', 'http://www.canva.com/design/x/view', 'not a url']) {
      expect(isWebPresentationUrl(u)).toBe(false)
    }
  })

  it('finds the slide-show page on a slide', () => {
    const el = (kind: 'web' | 'text', text: string) => ({ id: 'e', kind, text, x: 0, y: 0, w: 1, h: 1 })
    expect(webPresentationOf({ elements: [el('text', 'Hello'), el('web', 'https://www.canva.com/design/DAF1/view?embed')] } as never)).toContain('canva.com')
    expect(webPresentationOf({ elements: [el('web', 'https://www.youtube.com/embed/abcdefghijk')] } as never)).toBeNull()
    expect(webPresentationOf({} as never)).toBeNull()
    expect(webPresentationOf(null)).toBeNull()
  })

  it('steps through the live list and stops at both ends', () => {
    const l = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
    expect(stepInList(l, 'a', 1)?.id).toBe('b')
    expect(stepInList(l, 'c', -1)?.id).toBe('b')
    expect(stepInList(l, 'c', 1)).toBeNull()
    expect(stepInList(l, 'a', -1)).toBeNull()
    expect(stepInList(l, 'x', 1)).toBeNull()
  })

  it('takes the keys clickers send for Next and Previous, plain presses only', () => {
    expect(clickerMove({ type: 'keyDown', key: 'PageDown' })).toBe('next')
    expect(clickerMove({ type: 'keyDown', key: 'ArrowRight' })).toBe('next')
    expect(clickerMove({ type: 'rawKeyDown', key: 'PageUp' })).toBe('previous')
    expect(clickerMove({ type: 'keyDown', key: 'ArrowLeft' })).toBe('previous')
    expect(clickerMove({ type: 'keyUp', key: 'PageDown' })).toBeNull()
    expect(clickerMove({ type: 'keyDown', key: 'PageDown', control: true })).toBeNull()
    expect(clickerMove({ type: 'keyDown', key: 'ArrowRight', shift: true })).toBeNull()
    expect(clickerMove({ type: 'keyDown', key: 'a' })).toBeNull()
  })

  it('catches a clicker key only when it would land in an embedded web page, and never LeurCast\'s own keys sent to that page', () => {
    const k = { type: 'keyDown', key: 'PageDown' }
    expect(clickerKeyFor(k, true, false)).toBe('next')
    expect(clickerKeyFor(k, false, false)).toBeNull() // LeurCast's own page handles it (its keyboard shortcuts)
    expect(clickerKeyFor(k, true, true)).toBeNull() // just sent to Canva by LeurCast: not a clicker
    expect(clickerKeyFor({ ...k, isAutoRepeat: true }, true, false)).toBeNull()
    const wc = { id: 4242 } as never
    noteInjectedKeys(wc, 1000)
    expect(injectedRecently(4242, 1200)).toBe(true)
    expect(injectedRecently(4242, 1500)).toBe(false)
    expect(injectedRecently(1, 1200)).toBe(false)
  })
})
