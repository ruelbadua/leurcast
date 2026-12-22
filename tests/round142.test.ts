import { describe, expect, it } from 'vitest'
import { buildBrowserOutput, lyricsOf } from '../src/shared/browserOutput'
import { reduceLive } from '../src/shared/liveReducer'
import { initialStreamProgram, propShowsOn, reduceStreamProgram, streamOwnOf, streamProgramLabel, streamSlideProblem } from '../src/shared/streamProgram'
import { parseStreamProgramCommand, StreamProgramEngine } from '../src/main/streamProgramEngine'
import { isPropDef } from '../src/shared/validate'
import type { LiveState, OverlayState, PropDef, Slide } from '../src/shared/types'

const idle: LiveState = { current: null, black: false, textCleared: false, bgCleared: false, frozen: null, testPattern: false, cut: false, build: 0, zoom: { scale: 1, x: 50, y: 50 }, rehearsal: false, revision: 0 }
const overlay: OverlayState = { timers: {}, messages: [], props: [], revision: 0 }
const opts = { transitionType: 'fade' as const, transitionMs: 400, width: 1920, height: 1080 }
const lyric: Slide = { id: 'l', text: 'Amazing grace', background: '#102030', label: 'Verse 1' }
const promo: Slide = { id: 'p', text: 'Youth camp\nSaturday 9 am', background: '#203040', label: 'Promo' }
const video: Slide = { id: 'v', text: '', background: '#000000', action: { type: 'playMedia', asset: { id: 4, kind: 'video', title: 'Intro' } } }
const web: Slide = { id: 'w', text: '', background: '#000000', elements: [{ id: 'e', kind: 'web', text: 'https://example.org', x: 0, y: 0, w: 100, h: 100 } as never] }
const prop = (o: Partial<PropDef> = {}): PropDef => ({ id: 'logo', name: 'Logo', kind: 'text', text: 'LIVE', assetId: null, timerId: null, x: 4, y: 4, w: 14, h: 10, opacity: 100, color: '#ffffff', fontScale: 80, ...o })

describe('Round 142: the stream\'s own content', () => {
  it('follows the audience screen until something is sent, and never sends to the audience', () => {
    expect(initialStreamProgram.mode).toBe('follow')
    expect(streamOwnOf(initialStreamProgram, lyricsOf)).toBeNull()
    const s = reduceStreamProgram(initialStreamProgram, { type: 'send', slide: promo })
    expect(s.mode).toBe('own')
    expect(s.live.current?.id).toBe('p')
    const own = streamOwnOf(s, lyricsOf)!
    expect(own.lyrics).toBe('Youth camp\nSaturday 9 am')
    expect(own.label).toBe('Promo')
    expect(streamProgramLabel(s)).toMatch(/own content: Promo/)
  })
  it('only the stream page gets the own content: the audience frame in the same output does not change', () => {
    const audience = reduceLive(idle, { type: 'goLive', slide: lyric })
    const s = reduceStreamProgram(initialStreamProgram, { type: 'send', slide: promo })
    const out = buildBrowserOutput(audience, overlay, { ...opts, streamOwn: streamOwnOf(s, lyricsOf) })
    expect(out.lyrics).toBe('Amazing grace')
    expect(out.frame.background).toBe('#102030')
    expect(out.streamOwn?.frame.background).toBe('#203040')
    expect(buildBrowserOutput(audience, overlay, opts)).not.toHaveProperty('streamOwn')
  })
  it('black toggles only the stream, and Follow audience ends it', () => {
    let s = reduceStreamProgram(initialStreamProgram, { type: 'black' })
    expect(s).toBe(initialStreamProgram) // nothing to black out while following
    s = reduceStreamProgram(s, { type: 'send', slide: promo })
    s = reduceStreamProgram(s, { type: 'black' })
    expect(s.live.black).toBe(true)
    expect(streamOwnOf(s, lyricsOf)!.frame.black).toBe(true)
    s = reduceStreamProgram(s, { type: 'send', slide: lyric }) // a new slide while black stays black, like the audience screen
    expect(s.live.current?.id).toBe('l')
    s = reduceStreamProgram(s, { type: 'follow' })
    expect(s.mode).toBe('follow')
    expect(streamOwnOf(s, lyricsOf)).toBeNull()
    const again = reduceStreamProgram(s, { type: 'send', slide: promo })
    expect(again.live.black).toBe(false) // a new own stretch starts fresh
  })
  it('web pages stay with the audience screen, with a reason (videos play on the stream since round 143)', () => {
    expect(streamSlideProblem(promo)).toBeNull()
    expect(streamSlideProblem(video)).toBeNull()
    expect(streamSlideProblem(web)).toMatch(/web page/i)
    expect(reduceStreamProgram(initialStreamProgram, { type: 'send', slide: web })).toBe(initialStreamProgram)
    const changes: string[] = []
    const e = new StreamProgramEngine((s) => changes.push(s.mode))
    expect(() => e.dispatch({ type: 'send', slide: web })).toThrow(/audience screen/)
    expect(() => e.dispatch({ type: 'send', slide: video })).toThrow(/not in the media library/) // no library: refused
    e.dispatch({ type: 'send', slide: promo })
    e.dispatch({ type: 'follow' })
    e.dispatch({ type: 'follow' }) // no change, no event
    expect(changes).toEqual(['own', 'follow'])
  })
  it('checks commands from the operator window', () => {
    expect(parseStreamProgramCommand({ type: 'follow' })).toEqual({ type: 'follow' })
    expect(parseStreamProgramCommand({ type: 'black', extra: 1 })).toEqual({ type: 'black' })
    expect(parseStreamProgramCommand({ type: 'send', slide: promo })).toEqual({ type: 'send', slide: promo })
    expect(parseStreamProgramCommand({ type: 'send', slide: { id: 1 } })).toBeNull()
    expect(parseStreamProgramCommand({ type: 'goLive', slide: promo })).toBeNull()
    expect(parseStreamProgramCommand(null)).toBeNull()
  })
})

describe('Round 142: where a prop shows', () => {
  it('missing or "both" shows everywhere; "stream" only on the stream; "audience" only on the audience', () => {
    expect(propShowsOn(prop(), 'audience')).toBe(true)
    expect(propShowsOn(prop(), 'stream')).toBe(true)
    expect(propShowsOn(prop({ target: 'stream' }), 'audience')).toBe(false)
    expect(propShowsOn(prop({ target: 'stream' }), 'stream')).toBe(true)
    expect(propShowsOn(prop({ target: 'audience' }), 'stream')).toBe(false)
  })
  it('is saved and checked, and handed to the pages', () => {
    expect(isPropDef(prop())).toBe(true)
    expect(isPropDef(prop({ target: 'stream' }))).toBe(true)
    expect(isPropDef(prop({ target: 'projector' as never }))).toBe(false)
    const live = reduceLive(idle, { type: 'goLive', slide: lyric })
    const out = buildBrowserOutput(live, { ...overlay, props: ['logo', 'b'] }, { ...opts, props: [prop({ target: 'stream' }), prop({ id: 'b' })] })
    expect(out.props.map((p) => [p.id, p.target])).toEqual([['logo', 'stream'], ['b', undefined]])
  })
})
