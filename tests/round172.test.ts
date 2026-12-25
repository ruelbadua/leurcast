import { afterEach, describe, expect, it } from 'vitest'
import { readFileSync } from 'fs'
import { MediaController } from '../src/main/mediaController'
import { ObsLink, type WsFactory, type WsLike } from '../src/main/obs'
import { camRateText } from '../src/shared/camRate'
import { DEFAULT_OBS } from '../src/shared/obs'
import { ObsDropWatch, obsDropCause, readObsCounts, type ObsCounts } from '../src/shared/obsDrops'
import { startObsStandIn } from './fixtures/obsStandIn.mjs'

const page = readFileSync('src/main/web/pages.ts', 'utf8')
const clip = { id: 9, kind: 'video' as const, title: 'Walk-in' }

describe('Round 172: the camera keeps moving while a video starts or ends', () => {
  it('the live camera of the copy lies over its still, not below it', () => {
    expect(page).toContain("n.style.position=k.style.position='absolute';n.style.inset=k.style.inset='0'")
  })
  it('a video leaving the program goes into the copy and is let go after the transition', () => {
    expect(page).toContain('if(takeVid&&o===fgVid){k.parentNode.replaceChild(o,k);continue}')
    expect(page).toContain('if(ptEl)setTimeout(end,ptFadeMs+250);else end();')
    expect(page).toContain('!!prev.video&&k.video!==prev.video);')
  })
})

describe('Round 172: a video put live before any audience screen was opened', () => {
  const live: MediaController[] = []
  afterEach(() => { live.splice(0).forEach((m) => m.dispose()) })
  const make = (open: boolean) => {
    const w = { open, t: 1000 }
    const m = new MediaController(() => undefined, () => w.t, { screenOpen: () => w.open, durationOf: () => 20_000 })
    live.push(m)
    return { m, w }
  }
  it('plays by LeurCast’s own time and ends', () => {
    const { m, w } = make(false)
    const s = m.dispatch({ type: 'load', asset: clip, autoplay: true })
    expect(s).toMatchObject({ status: 'playing', playing: true, detached: true, durationMs: 20_000, positionMs: 0 })
    w.t += 8000
    expect(m.dispatch({ type: 'volume', value: 0.5 }).positionMs).toBe(8000)
    w.t += 13_000
    expect(m.dispatch({ type: 'volume', value: 0.6 })).toMatchObject({ status: 'ended', playing: false, positionMs: 20_000 })
  })
  it('stops, and a second video starts from its beginning', () => {
    const { m, w } = make(false)
    m.dispatch({ type: 'load', asset: clip, autoplay: true })
    w.t += 3000
    expect(m.dispatch({ type: 'load', asset: { ...clip, id: 10 }, autoplay: true })).toMatchObject({ positionMs: 0, status: 'playing', durationMs: 20_000 })
    expect(m.dispatch({ type: 'stop' })).toMatchObject({ asset: null, status: 'idle' })
  })
  it('a screen opened together with the video shows it from the beginning; one opened later joins it', () => {
    const a = make(false)
    a.m.dispatch({ type: 'load', asset: clip, autoplay: true }); a.w.t += 1200
    const s = a.m.onAudienceReady(1)
    expect(s).toMatchObject({ positionMs: 0, status: 'loading', playing: true })
    expect(s.seek?.ms).toBe(0)
    expect(s.detached).toBeUndefined()
    const b = make(false)
    b.m.dispatch({ type: 'load', asset: clip, autoplay: true }); b.w.t += 9000
    expect(b.m.onAudienceReady(1).seek?.ms).toBe(9000)
  })
  it('with an audience screen open nothing changes', () => {
    const { m } = make(true)
    const s = m.dispatch({ type: 'load', asset: clip, autoplay: true })
    expect(s.status).toBe('loading')
    expect(s.detached).toBeUndefined()
  })
})

const base: ObsCounts = { streaming: true, recording: false, network: 0, networkTotal: 1000, encoder: 50, encoderTotal: 9000, graphics: 10, graphicsTotal: 9000, cpu: 21.4, fps: 30 }
describe('Round 172: OBS’s lost frames in LeurCast’s log', () => {
  it('says where they were lost, counting only what was added', () => {
    const w = new ObsDropWatch()
    expect(w.add(base, 0)).toEqual([])
    const l = w.add({ ...base, network: 36, networkTotal: 2800, encoderTotal: 10_800, graphics: 12, graphicsTotal: 10_800 }, 60_000)
    expect(l).toHaveLength(1)
    expect(l[0]).toContain('network 36 of 1800 (2.0%), encoder 0 of 1800 (0.0%), graphics 2 of 1800 (0.1%)')
    expect(l[0]).toContain('mostly the network')
  })
  it('a quiet minute says nothing, and the end sums up', () => {
    const w = new ObsDropWatch()
    w.add(base, 0)
    expect(w.add({ ...base, graphicsTotal: 10_800 }, 61_000)).toEqual([])
    expect(w.add({ ...base, streaming: false, network: 0, networkTotal: 0, graphicsTotal: 11_000 }, 65_000)).toEqual(['OBS stream or recording ended after 1 min 5 s: no lost frames (2000 drawn)'])
    expect(w.end(70_000)).toEqual([])
  })
  it('a counter that started again is counted from zero', () => {
    const w = new ObsDropWatch()
    w.add({ ...base, network: 500 }, 0)
    expect(w.add({ ...base, network: 4, networkTotal: 200 }, 60_000)[0]).toContain('network 4 of 200')
  })
  it('names the encoder and the graphics too, and nothing when nothing was lost', () => {
    expect(obsDropCause({ network: 1, encoder: 9, graphics: 2 })).toContain('encoder')
    expect(obsDropCause({ network: 1, encoder: 0, graphics: 2 })).toContain('graphics')
    expect(obsDropCause({ network: 0, encoder: 0, graphics: 0 })).toBe('')
  })
  it('reads OBS’s answers, whatever they hold', () => {
    expect(readObsCounts({ cpuUsage: 'x', renderSkippedFrames: -1 }, {}, false)).toMatchObject({ cpu: 0, graphics: 0, streaming: false })
  })
  it('over the connection to OBS: a stream that loses frames ends with the reason in the log', async () => {
    const srv = await startObsStandIn({ password: '' })
    const lines: string[] = []
    const ws: WsFactory = (url) => new (globalThis as unknown as { WebSocket: new (u: string) => WsLike }).WebSocket(url)
    const link = new ObsLink({ settings: () => ({ ...DEFAULT_OBS, enabled: true, port: srv.port }), password: () => '', pageUrl: () => null, size: () => ({ width: 1920, height: 1080 }), ws, log: (_l, m) => lines.push(m) })
    const until = async (f: () => boolean) => { for (let i = 0; i < 150 && !f(); i++) await new Promise((r) => setTimeout(r, 20)) }
    try {
      srv.obs.streaming = true
      link.apply(); await until(() => link.state().connected)
      Object.assign(srv.obs, { stats: { cpuUsage: 30, activeFps: 30, renderSkippedFrames: 0, renderTotalFrames: 900, outputSkippedFrames: 40, outputTotalFrames: 900 } })
      await link.refresh(); await new Promise((r) => setTimeout(r, 60))
      srv.obs.streaming = false
      await link.refresh(); await until(() => lines.some((l) => l.includes('ended after')))
      expect(lines.find((l) => l.includes('ended after'))).toMatch(/encoder 40 of 900 \(4\.4%\).*mostly the encoder/)
      expect(link.state().connected).toBe(true)
    } finally { link.dispose(); await srv.close() }
  })
})

describe('Round 172: the camera message blames the right thing', () => {
  it('low light only when the camera itself sent too few', () => {
    expect(camRateText('Stream camera', '1920x1080', 30, 14, 15)).toMatch(/it sent 15 a second .*low-light/)
    expect(camRateText('Stream camera', '1920x1080', 30, 14, 15)).not.toContain('busy')
    const busy = camRateText('Stream camera', '1920x1080', 30, 14, 30)
    expect(busy).toContain('only 14 were shown: the camera is fine, this computer was too busy')
    expect(busy).not.toContain('low-light')
    expect(camRateText('Stream camera', '1920x1080', 30, 30, 30)).toBe('Stream camera: 1920x1080 at 30 pictures a second asked; it sent 30 a second')
    expect(camRateText('Stream camera', '1920x1080', 30, 5, 15)).toMatch(/low-light.*5 were shown/)
  })
  it('says both reasons when Chromium does not tell what the camera sent', () => {
    expect(camRateText('Stream camera', '1x1', 30, 14, null)).toMatch(/low-light.*or this computer was busy/)
  })
})
