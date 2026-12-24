import { afterEach, describe, expect, it } from 'vitest'
import { readFileSync, readdirSync } from 'fs'
import { MediaController } from '../src/main/mediaController'
import { advanceDetached, initialMedia, reattach } from '../src/shared/mediaReducer'
import { biggestNote, breakdown, roleOfPage, roleOfProcess } from '../src/shared/processBreakdown'
import { GOV, governorStep, initialGov, isCalm, levelEffects, overloadReason, type GovInput, type GovState } from '../src/shared/perfGovernor'
import { instantiateDesign } from '../src/shared/countdownDesigns'
import type { MediaState } from '../src/shared/types'

const src = (f: string) => readFileSync(f, 'utf8')
const clip = { id: 9, kind: 'video' as const, title: 'Walk-in' }

describe('Round 162: playback is not tied to the audience window', () => {
  const live: MediaController[] = []
  afterEach(() => { live.splice(0).forEach((m) => m.dispose()) })
  const make = () => { let t = 1000; const m = new MediaController(() => undefined, () => t); live.push(m); return { m, step: (ms: number) => { t += ms } } }

  it('the time runs on while the audience screen is closed, and the screen that opens next carries on from it', () => {
    const { m, step } = make()
    m.dispatch({ type: 'load', asset: clip, autoplay: true })
    m.onAudienceReady(1)
    m.report({ positionMs: 10_000, durationMs: 120_000, status: 'playing', error: null })
    m.detach() // the audience window closed
    step(4_000)
    m.report({ positionMs: 0, durationMs: 120_000, status: 'playing', error: null }) // a late report from the closed window is ignored
    const during = m.dispatch({ type: 'volume', volume: 0.5 } as never)
    expect(during.detached).toBe(true)
    expect(during.positionMs).toBe(14_000)
    expect(during.playing).toBe(true)
    const token = during.seek?.token ?? 0
    step(1_000)
    const back = m.onAudienceReady(2) // a new window
    expect(back.detached).toBeUndefined()
    expect(back).toMatchObject({ playing: true, status: 'loading', seek: { ms: 15_000, token: token + 1 } })
  })
  it('a paused video stays paused at its place; a stop while closed ends the clock', () => {
    const { m, step } = make()
    m.dispatch({ type: 'load', asset: clip, autoplay: true })
    m.onAudienceReady(1)
    m.report({ positionMs: 30_000, durationMs: 120_000, status: 'playing', error: null })
    m.dispatch({ type: 'pause' })
    m.detach()
    step(5_000)
    const back = m.onAudienceReady(3)
    expect(back.playing).toBe(false)
    expect(back.seek?.ms).toBe(30_000)
    m.report({ positionMs: 30_000, durationMs: 120_000, status: 'paused', error: null })
    m.dispatch({ type: 'play' })
    m.detach()
    m.dispatch({ type: 'stop' })
    expect(m.get().asset).toBeNull()
    expect(m.get().detached).toBeUndefined()
  })
  it('a crash of the audience page also keeps the time (Round 81 behaviour, now with the clock running)', () => {
    const { m, step } = make()
    m.dispatch({ type: 'load', asset: clip, autoplay: true })
    m.onAudienceReady(5)
    m.report({ positionMs: 42_000, durationMs: 120_000, status: 'playing', error: null })
    m.markCrash()
    step(3_000)
    expect(m.onAudienceReady(5)).toMatchObject({ playing: true, seek: { ms: 45_000 } })
  })
  it('the detached clock loops a looping video and ends one that does not loop', () => {
    const base: MediaState = { ...initialMedia, asset: clip, playing: true, status: 'playing', positionMs: 9_000, durationMs: 10_000 }
    expect(advanceDetached({ ...base, loop: true }, 2_500).positionMs).toBe(1_500)
    expect(advanceDetached(base, 2_500)).toMatchObject({ playing: false, status: 'ended', positionMs: 10_000 })
    expect(advanceDetached({ ...base, playing: false, status: 'paused' }, 2_500).positionMs).toBe(9_000)
    expect(reattach({ ...base, detached: true })).toMatchObject({ status: 'loading', seek: { ms: 9_000 } })
  })
  it('main tells the controller when the audience window closes', () => {
    expect(src('src/main/windows.ts')).toContain('this.onAudienceClosed?.()')
    expect(src('src/main/index.ts')).toContain('windows.onAudienceClosed = () => media.detach()')
  })
})

describe('Round 162: what each window costs', () => {
  it('pages and processes are named by the window they are', () => {
    expect(roleOfPage('file:///app/index.html#/operator', 'window')).toBe('operator')
    expect(roleOfPage('http://localhost:5173/#/audience', 'window')).toBe('audience')
    expect(roleOfPage('file:///app/index.html#/stage?x=1', 'window')).toBe('stage')
    expect(roleOfPage('http://127.0.0.1:4321/output?key=redacted', 'window')).toBe('stream')
    expect(roleOfPage('https://www.youtube.com/embed/x', 'webview')).toBe('web')
    expect(roleOfProcess('GPU')).toBe('graphics')
    expect(roleOfProcess('Browser')).toBe('main')
    expect(roleOfProcess('Utility', 'Network Service')).toBe('network')
    expect(roleOfProcess('Utility', 'Audio Service')).toBe('audio')
  })
  it('the table adds a window\'s processes together, shows Task Manager\'s share and puts the biggest first', () => {
    const roles = new Map([[11, 'operator' as const], [12, 'audience' as const]])
    const first = breakdown(null, [{ pid: 11, type: 'Tab', cumulativeCpuSec: 10, memKB: 200 * 1024 }, { pid: 12, type: 'Tab', cumulativeCpuSec: 5, memKB: 300 * 1024 }, { pid: 1, type: 'Browser', cumulativeCpuSec: 1, memKB: 100 * 1024 }], roles, 4, 0)
    expect(first.note).toBeTruthy()
    const prev = new Map([[11, { cum: 10, at: 0 }], [12, { cum: 5, at: 0 }], [1, { cum: 1, at: 0 }]])
    const b = breakdown(prev, [{ pid: 11, type: 'Tab', cumulativeCpuSec: 10.4, memKB: 200 * 1024 }, { pid: 12, type: 'Tab', cumulativeCpuSec: 6.6, memKB: 300 * 1024 }, { pid: 1, type: 'Browser', cumulativeCpuSec: 1, memKB: 100 * 1024 }], roles, 4, 2000, ['ffmpeg: the recording'])
    expect(b.rows.map((r) => r.role)).toEqual(['audience', 'operator', 'main'])
    expect(b.rows[0].cpu).toBe(20) // 1.6 s of processor in 2 s on 4 cores
    expect(b.totalMemMB).toBe(600)
    expect(b.jobs).toEqual(['ffmpeg: the recording'])
    expect(biggestNote(b)).toContain('Audience screen uses the most memory (50%')
  })
  it('the System page shows the table and never shows the stream address', () => {
    const v = src('src/renderer/src/operator/SystemInfoViews.tsx')
    expect(v).toContain('data-sys-processes')
    expect(v).toContain('What each window uses')
    expect(src('src/main/ipc.ts')).toContain("ipcMain.handle('perf:processes'")
    expect(src('src/main/perfMonitor.ts')).not.toMatch(/console\.log\([^)]*url/)
  })
})

describe('Round 162: the automatic governor (hysteresis)', () => {
  const at = (s: number) => 1_000_000 + s * 1000
  const run = (st: GovState, from: number, to: number, f: (t: number) => Partial<GovInput>): GovState => {
    for (let t = from; t <= to; t += 2) st = governorStep(st, { at: at(t), cpu: 30, memPct: 40, dropRate: null, liveChangedAt: 0, ...f(t) })
    return st
  }
  it('lightens only after 20 s of overload, one step at a time, and holds each level', () => {
    let st = run(initialGov(), 0, 18, () => ({ cpu: 95 }))
    expect(st.level).toBe(0)
    st = run(st, 20, 22, () => ({ cpu: 95 }))
    expect(st.level).toBe(1)
    st = run(st, 24, 70, () => ({ cpu: 95 })) // still overloaded, but the level is held a minute
    expect(st.level).toBe(1)
    st = run(st, 72, 90, () => ({ cpu: 95 }))
    expect(st.level).toBe(2)
    st = run(st, 92, 400, () => ({ cpu: 99 }))
    expect(st.level).toBe(2) // never beyond the last step
  })
  it('restores only after 2 minutes of calm, and a reading between the thresholds counts for neither', () => {
    let st = run(initialGov(), 0, 22, () => ({ cpu: 95 }))
    expect(st.level).toBe(1)
    st = run(st, 24, 200, (t) => ({ cpu: t % 20 === 0 ? 70 : 40 })) // a 70% reading now and then breaks the calm
    expect(st.level).toBe(1)
    st = run(st, 202, 320, () => ({ cpu: 40 }))
    expect(st.level).toBe(1)
    st = run(st, 322, 330, () => ({ cpu: 40 }))
    expect(st.level).toBe(0)
    expect(st.history.map((h) => h.to)).toEqual([1, 0])
  })
  it('does not flap on a computer that hovers around the limit', () => {
    let st = initialGov(); const levels: number[] = []
    for (let t = 0; t < 1800; t += 2) { st = governorStep(st, { at: at(t), cpu: 75 + 15 * Math.sin(t / 7), memPct: 50, dropRate: null, liveChangedAt: 0 }); levels.push(st.level) }
    const changes = levels.filter((l, i) => i > 0 && l !== levels[i - 1]).length
    expect(changes).toBeLessThanOrEqual(2)
  })
  it('dropped video frames and full memory count as overload; nothing changes just after the live picture changed', () => {
    expect(overloadReason({ at: 0, cpu: 20, memPct: 40, dropRate: 0.2, liveChangedAt: 0 })).toContain('drops 20%')
    expect(overloadReason({ at: 0, cpu: 20, memPct: 95, dropRate: null, liveChangedAt: 0 })).toContain('memory')
    expect(isCalm({ at: 0, cpu: 20, memPct: 40, dropRate: 0.05, liveChangedAt: 0 })).toBe(false)
    let st = run(initialGov(), 0, 18, () => ({ cpu: 95 }))
    st = run(st, 20, 22, (t) => ({ cpu: 95, liveChangedAt: at(t) - 1000 })) // a slide just went live
    expect(st.level).toBe(0)
    st = run(st, 24, 30, () => ({ cpu: 95 }))
    expect(st.level).toBe(1)
    expect(GOV.calmCpu).toBeLessThan(GOV.overCpu)
  })
  it('only the operator window is lightened, and what was changed is given back', () => {
    expect(levelEffects(0)).toEqual({ stillPreviews: false, noWindowAnimations: false })
    expect(levelEffects(2)).toEqual({ stillPreviews: true, noWindowAnimations: true })
    const eng = src('src/renderer/src/operator/PerfMeter.tsx')
    expect(eng).toContain('governorStep(')
    expect(eng).toContain("const GOV_KEY = 'shepherd.govChanged'")
    expect(eng).not.toMatch(/saveSetting\('(stream|camera|encoder|outputs?)/)
    expect(src('src/renderer/src/operator/SettingsPages.tsx')).toContain('data-gov-status')
  })
})

describe('Round 162: drawn designs cost less to draw, and look the same', () => {
  const files = readdirSync('resources/countdowns').filter((f) => f.endsWith('.svg'))
  it('glows on moving dots are drawn with ready-made soft gradients instead of a blur every frame', () => {
    const xmas = src('resources/countdowns/christmas.svg')
    expect(xmas).not.toContain('<g filter="url(#bk)">')
    expect(xmas).not.toContain('fill="url(#sn3)" filter="url(#b2)"')
    expect(xmas).toMatch(/<radialGradient id="pb\d+">/)
    expect(xmas).toContain('<image data-flat=""')
    expect(src('scripts/preblur-countdowns.py')).toContain('disc convolved with a 2-D Gaussian')
    expect(src('scripts/flatten-countdowns.mjs')).toContain('the operator can change in this design')
  })
  it('every design still makes a working template, with its colours still changeable', () => {
    for (const f of files) {
      const s = src(`resources/countdowns/${f}`)
      expect(s, f).not.toMatch(/<script|<foreignObject|\son\w+=/i)
      const ids = [...s.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])
      expect(new Set(ids).size, f).toBe(ids.length)
      const out = instantiateDesign(s, 300, { colors: { '#ff1744': '#123456' } }, 'x')
      if (s.toLowerCase().includes('#ff1744')) expect(out, f).toContain('#123456')
      for (const m of s.matchAll(/<image data-flat=""[^>]*href="([^"]{0,30})/g)) expect(m[1]).toMatch(/^data:image\/png;base64,/)
    }
  })
  it('the pictures made ahead of time do not take the photo colour of a photo design', () => {
    const s = src('resources/countdowns/p-storm-clouds.svg')
    const out = instantiateDesign(s, 300, { hue: 40 }, 'x')
    expect(out).toMatch(/<image style="filter:hue-rotate\(40deg\)"/) // the photo
    expect(out).not.toMatch(/<image style="filter:[^"]*" data-flat/)
  })
  it('a changing live-countdown digit is blurred on a small canvas of its own', () => {
    const e = src('src/renderer/src/components/liveCountdowns/engine.ts')
    expect(e).toContain('let scratch = null')
    expect(e).toContain("x.filter = `blur(${o.b * S}px)`")
    expect(e).not.toContain("if (o.b > 0.5) ctx.filter = `blur(${o.b * S}px)`")
  })
})
