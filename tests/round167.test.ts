import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { cssAnimationDurations, svgLoopPeriod, LOOP_VIDEO_MAX_SEC } from '../src/shared/loopVideo'
import { LOOP_REPORT_STALE_MS, LoopReportStore, loopReportLine, parseLoopReport } from '../src/shared/loopReport'

const src = (p: string): string => readFileSync(p, 'utf8')

/** Round 167 C3: every built-in loop gets its seamless video (Event Motion's CSS animation, Worship Sunrise's slow layers). */
describe('C3: loop videos for the last two built-in loops', () => {
  it('every built-in SVG loop now has a period within the 4-minute limit', () => {
    const got: Record<string, number | null> = {}
    for (const f of readdirSync('resources/motion').filter((x) => x.endsWith('.svg'))) got[f.replace(/\.svg$/, '')] = svgLoopPeriod(src(`resources/motion/${f}`))
    expect(Object.keys(got).length).toBe(22)
    for (const [id, p] of Object.entries(got)) { expect(p, id).not.toBeNull(); expect(p as number, id).toBeLessThanOrEqual(LOOP_VIDEO_MAX_SEC) }
    expect(got['svg-event-motion']).toBe(64)
    expect(got['svg-worship-sunrise']).toBe(240)
  })

  it('reads Event Motion’s CSS animations: 16 s each, and 8 s alternate comes back after 16 s', () => {
    const d = cssAnimationDurations(src('resources/motion/svg-event-motion.svg'))
    expect(d).not.toBeNull()
    expect(new Set(d)).toEqual(new Set([16]))
    expect((d as number[]).length).toBeGreaterThan(40)
  })

  it('only counts CSS animation that really loops from the start', () => {
    const svg = (css: string): string => `<svg><style>@keyframes a{to{opacity:0}}${css}</style><rect/></svg>`
    expect(cssAnimationDurations('<svg><animate dur="2s" repeatCount="indefinite"/></svg>')).toEqual([])
    expect(cssAnimationDurations(svg('.a{animation:a 4s cubic-bezier(.4,0,.2,1) infinite}'))).toEqual([4])
    expect(cssAnimationDurations(svg('.a{animation:a 500ms linear -2s infinite alternate-reverse}'))).toEqual([1])
    expect(cssAnimationDurations(svg('.a{animation:a 4s linear infinite, b 6s steps(2,end) infinite}'))).toEqual([4, 6])
    expect(cssAnimationDurations(svg('.a{animation:none}'))).toEqual([])
    expect(cssAnimationDurations(svg('.a{animation:a 4s linear 1s infinite}'))).toBeNull() // waits a second before it starts
    expect(cssAnimationDurations(svg('.a{animation:a 4s linear 3}'))).toBeNull() // runs three times, then stops
    expect(cssAnimationDurations(svg('.a{animation-name:a;animation-duration:4s}'))).toBeNull() // longhands are not read
    expect(cssAnimationDurations(svg('.a{animation:a 4s infinite}@keyframes b{0%{animation-timing-function:linear}}'))).toEqual([4])
    expect(svgLoopPeriod(svg('.a{animation:a 6s linear infinite}').replace('<rect/>', '<animate dur="4s" repeatCount="indefinite"/>'))).toBe(12)
    expect(svgLoopPeriod(svg('.a{animation:a 0.05s infinite}'))).toBeNull() // 1.5 frames
  })

  it('Worship Sunrise’s six slow layers repeat within 4 minutes; nothing else in it changed', () => {
    const now = src('resources/motion/svg-worship-sunrise.svg')
    const durs = [...now.matchAll(/\bdur="([^"]*)"/g)].map((m) => m[1])
    for (const old of ['100s', '110s', '130s', '180s', '200s', '260s']) expect(durs).not.toContain(old)
    expect(durs.filter((d) => d === '120s').length).toBe(3)
    expect(durs.filter((d) => d === '240s').length).toBe(3)
    // the other durations are as they were (the 241 animations of 20 s, 10 s, 5 s, 4 s … and one each of 40/60/80/8 s)
    expect(durs.filter((d) => d === '20s').length).toBe(157)
    expect(durs.filter((d) => d === '10s').length).toBe(140)
  })

  it('the frame maker sets the CSS animations to each frame’s moment as well as the SVG clock', () => {
    const f = src('src/main/loopFrames.ts')
    expect(f).toContain('document.getAnimations()')
    expect(f).toMatch(/a\.pause\(\); a\.currentTime = t \* 1000/)
    expect(f).toContain('s.setCurrentTime(t)')
  })
})

/** Round 167: found while checking C3, every loop video made since Round 163 started with a dark frame (a flash once per loop). */
describe('loop videos never start with a half-painted frame', () => {
  it('compares two pictures by a sample of their bytes', async () => {
    const { sameFrame } = await import('../src/main/loopFrames')
    const a = Buffer.alloc(1280 * 720 * 4, 120), b = Buffer.from(a)
    expect(sameFrame(a, b)).toBe(true)
    b.fill(0, 0, b.length / 2) // half of it still black
    expect(sameFrame(a, b)).toBe(false)
    expect(sameFrame(a, Buffer.alloc(10))).toBe(false)
    expect(sameFrame(Buffer.alloc(0), Buffer.alloc(0))).toBe(false)
  })

  it('decodes the embedded pictures, draws the first moment until it is stable, and refuses a video whose first frame differs', () => {
    const f = src('src/main/loopFrames.ts')
    expect(f).toContain("window.__images = () => Promise.all([...s.querySelectorAll('image')]")
    expect(f).toContain("await wc.executeJavaScript('window.__images()')")
    expect(f).toMatch(/for \(let i = 0; i < 20; i\+\+\) \{[\s\S]*sameFrame\(prev, next\)/)
    expect(f).toContain("if (first && times.length && !sameFrame(first, await shot(times[0]))) throw new Error('its first picture was not drawn completely')")
  })

  it('the videos made before are made again (their file names change)', async () => {
    const { LOOP_VIDEO_VERSION, loopVideoHashInput } = await import('../src/shared/loopVideo')
    expect(LOOP_VIDEO_VERSION).toBe(2)
    expect(loopVideoHashInput('<svg/>').startsWith('2|')).toBe(true)
  })
})

/** Round 167 C4: "Loop on stream: video / drawn" on the System page. */
describe('C4: which loop the stream window plays or draws', () => {
  it('reads the stream page’s report and refuses anything else', () => {
    expect(parseLoopReport('LCLOOP {"v":["svg-worship-soft"],"d":[]}')).toEqual({ video: ['svg-worship-soft'], drawn: [] })
    expect(parseLoopReport('LCLOOP {"v":[],"d":["u-abcd1234"]}')).toEqual({ video: [], drawn: ['u-abcd1234'] })
    expect(parseLoopReport('LCSYNC {"v":[],"d":[]}')).toBeNull()
    expect(parseLoopReport('LCLOOP not json')).toBeNull()
    expect(parseLoopReport('LCLOOP {"v":["<img>"],"d":[]}')).toBeNull()
    expect(parseLoopReport('LCLOOP {"v":"svg-x","d":[]}')).toBeNull()
    expect(parseLoopReport(`LCLOOP {"v":${JSON.stringify(Array.from({ length: 9 }, (_, i) => `svg-l${i}`))},"d":[]}`)).toBeNull()
  })

  it('keeps the newest report, takes loop lines out of the log, and forgets a window that stopped reporting', () => {
    let t = 1000
    const s = new LoopReportStore(() => t)
    expect(s.get()).toBeNull()
    expect(s.take('Stream: camera opened')).toBe(false)
    expect(s.take('LCLOOP {"v":[],"d":["svg-event-motion"]}')).toBe(true)
    expect(s.get()).toEqual({ video: [], drawn: ['svg-event-motion'] })
    expect(s.take('LCLOOP {"v":["svg-event-motion"],"d":[]}')).toBe(true)
    expect(s.get()?.video).toEqual(['svg-event-motion'])
    expect(s.take('LCLOOP broken')).toBe(true) // not for the log, and the last good report stays
    expect(s.get()?.video).toEqual(['svg-event-motion'])
    t += LOOP_REPORT_STALE_MS + 1
    expect(s.get()).toBeNull()
  })

  it('says it in one line', () => {
    const name = (id: string): string => ({ 'svg-worship-soft': 'Worship Soft', 'svg-event-motion': 'Event Motion' } as Record<string, string>)[id] ?? id
    expect(loopReportLine(null).state).toBe('off')
    expect(loopReportLine({ video: [], drawn: [] })).toEqual({ state: 'none', text: 'No moving picture on the stream' })
    expect(loopReportLine({ video: ['svg-worship-soft'], drawn: [] }, name)).toEqual({ state: 'video', text: 'Video: Worship Soft' })
    expect(loopReportLine({ video: [], drawn: ['svg-event-motion'] }, name)).toEqual({ state: 'drawn', text: 'Drawn: Event Motion' })
    expect(loopReportLine({ video: ['svg-worship-soft'], drawn: ['svg-event-motion'] }, name).state).toBe('mixed')
  })

  it('the stream page reports only from LeurCast’s own stream window, looks into the countdown frame, and marks its drawings', () => {
    const p = src('src/main/web/pages.ts')
    expect(p).toContain("cq.status('LCLOOP '+r)")
    expect(p).toContain('if(!THUMB&&window.leurcastCapture)setInterval(sendLoopReport,2000);')
    expect(p).toContain("x.setAttribute('data-loop-drawn',id)")
    expect(p).toContain("querySelectorAll('iframe')")
    const m = src('src/renderer/src/components/MotionDesignView.tsx')
    expect(m).toContain('data-loop-drawn={tag}')
    expect(m).toContain('tag={design?.id ?? id}')
  })

  it('both stream paths hand the report over whole, and the System page asks for it', () => {
    expect(src('src/main/captureProcess.ts')).toMatch(/startsWith\('LCLOOP '\)\) log\?\.\(body\.toString\('utf8'\)\)/)
    expect(src('src/main/streamCapture.ts')).toContain("text.startsWith('LCLOOP ') ? 1200 : 400")
    const i = src('src/main/index.ts')
    expect(i).toContain('streamLoops.take(t) || sourceLevels.take(t)') // Round 175: pageNote takes both kinds of report
    expect(i).toContain("!t.startsWith('LCSYNC ') && !pageNote(t)")
    expect(i).toContain('if (pageNote(m)) return;')
    expect(src('src/main/ipc.ts')).toContain("ipcMain.handle('perf:streamLoops'")
    expect(src('src/renderer/src/operator/SystemInfoViews.tsx')).toContain('<StreamLoopLine />')
  })
})
