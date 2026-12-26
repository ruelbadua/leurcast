import { afterEach, describe, expect, it } from 'vitest'
import { browserMusicOf, musicSignature, videoHeardOnStream } from '../src/shared/streamMix'
import { redactReport, reportText } from '../src/shared/serviceReport'
import { mapMedia, setReplacedFiles } from '../src/renderer/src/components/mediaScheme'
import { initialAudio } from '../src/shared/audioBin'
import { initialMedia } from '../src/shared/mediaReducer'
import { outputPage } from '../src/main/web/pages'
import type { MediaState } from '../src/shared/types'

const video = (p: Partial<MediaState> = {}): MediaState => ({ ...initialMedia, asset: { id: 3, kind: 'video', title: 'v' }, playing: true, status: 'playing', muted: false, volume: 1, ...p }) as MediaState
const song = { ...initialAudio, queue: [{ id: 7, title: 's' }], index: 0, status: 'playing' as const, trackToken: 1 }

describe('Round 176: background music on the stream follows the room', () => {
  it('makes room for a video that is heard on the stream, and only then', () => {
    expect(videoHeardOnStream(false, null, video())).toBe(true)
    expect(videoHeardOnStream(true, null, video())).toBe(false) // video sound is off in the stream mixer
    for (const p of [{ muted: true }, { volume: 0 }, { status: 'paused' as const }, { asset: { id: 3, kind: 'audio' as const, title: 'a' } }, { asset: null }]) expect(videoHeardOnStream(false, null, video(p))).toBe(false)
    // The stream shows its own content: the room's video is not heard there, its own is.
    expect(videoHeardOnStream(false, { media: null }, video())).toBe(false)
    expect(videoHeardOnStream(false, { media: { playing: true } }, null)).toBe(true)
    expect(videoHeardOnStream(false, { media: { playing: false } }, video())).toBe(false)
  })
  it('tells the page about a repeated song, a jump and the lowered level', () => {
    const a = browserMusicOf(song, null, 0)
    expect(a[0]).toMatchObject({ loop: false, seek: 0, duck: 1 })
    expect(browserMusicOf({ ...song, loop: 'one' }, null, 0)[0].loop).toBe(true)
    const sigs = [a, browserMusicOf({ ...song, loop: 'one' }, null, 0), browserMusicOf({ ...song, seek: { ms: 1000, token: 1 } }, null, 0), browserMusicOf(song, null, 0, { duck: 0.25, duckMs: 800 })].map(musicSignature)
    expect(new Set(sigs).size).toBe(4)
  })
  it('keeps the page script valid', () => {
    const js = /<script nonce="n">([\s\S]*)<\/script>/.exec(outputPage('n'))?.[1] ?? ''
    expect(js).toContain('m.seek!==t.seek'); expect(js).toContain('t.volume*dk')
    expect(() => new Function(js)).not.toThrow()
  })
})

describe('Round 176: a replaced file on the screens', () => {
  afterEach(() => setReplacedFiles({}))
  it('gets another address for a player, and nothing else changes', () => {
    expect(mapMedia('media://asset/4')).toBe('media://asset/4')
    setReplacedFiles({ 4: 2 })
    expect(mapMedia('media://asset/4')).toBe('media://asset/4?v=2')
    expect(mapMedia('media://preview/4')).toBe('media://preview/4?v=2')
    for (const u of ['media://asset/44', 'media://thumb/4', 'media://loop-video/x.mp4']) expect(mapMedia(u)).toBe(u)
  })
})

describe('Round 176: nothing secret in the report', () => {
  it('takes out saved keys by their value, wherever they stand', () => {
    const t = reportText({ diagnostics: 'a abcd-1234 b', settings: [], log: 'x (abcd-1234) 5678 and 56789 "p.w+d"', secrets: ['abcd-1234', '5678', 'p.w+d', 'ab', ''] })
    expect(t).not.toContain('abcd-1234'); expect(t).not.toContain('p.w+d'); expect(t).toContain('… and 56789'); expect(t).toContain('a … b')
  })
  it('knows the other ways a key stands in a line', () => {
    for (const s of ['[f=flv]rtmp\\://live.x.com/app/HIDDEN', 'stream key: HIDDEN1', 'https://a.b/hls?cid=HIDDEN&copy=0', '{"streamKey":"HIDDEN"}', 'rtsp://admin:HIDDEN@10.0.0.4/ch1', 'c:\\users\\hidden\\v.mp4'])
      expect(redactReport(s, 'C:\\Users\\Hidden')).not.toMatch(/hidden/i)
    const plain = '12:00:01 [info] Stream drawing, last 5 s: painted 150, sent 150 (key frames every 2 s); file C:/Media/a.mp4'
    expect(redactReport(plain, 'C:\\Users\\Hidden')).toBe(plain)
  })
})
