import { describe, expect, it } from 'vitest'
import { execFileSync } from 'child_process'
import { existsSync, mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { heavyBySize, parseVideoInfo, smoothArgs, smoothReasons } from '../src/shared/smoothVideo'
import { videoCopyStill } from '../src/shared/mediaFollow'
import { itemLive } from '../src/shared/mediaReducer'
import { parseSpeedRun, speedAdvice, type SpeedResult } from '../src/shared/speedCheck'
import { isAnimFollow, timelineState, describeFollow } from '../src/shared/animation'
import { emphasisFromBehaviour, parseTiming } from '../src/shared/pptx'
import { parseXml } from '../src/shared/xml'
import { DEFAULT_SETTINGS, validateSetting } from '../src/shared/validate'
import { probeVideo, smoothCopy } from '../src/main/mediaConvert'

const AV1_4K = '  Stream #0:0[0x1](und): Video: av1 (libdav1d) (Main) (av01 / 0x31307661), yuv420p10le(tv, bt709, progressive), 3840x2160, 15017 kb/s, 23.98 fps, 23.98 tbr, 24k tbn (default)'
const H264_1080 = '  Stream #0:0[0x1](und): Video: h264 (High) (avc1 / 0x31637661), yuv420p(progressive), 1920x1080 [SAR 1:1 DAR 16:9], 7979 kb/s, 29.97 fps, 29.97 tbr, 30k tbn (default)'
const VP9_60 = '  Stream #0:0: Video: vp9 (Profile 0), yuv420p(tv, progressive), 1920x1080, SAR 1:1 DAR 16:9, 60 fps, 60 tbr, 1k tbn'
const H264_120 = '  Stream #0:0: Video: h264 (High), yuv420p(progressive), 1280x720, 120 fps, 120 tbr, 15360 tbn'

describe('Round 84: heavy videos get a smooth 1080p H.264 copy', () => {
  it('reads codec, size, frame rate and 10-bit from ffmpeg', () => {
    expect(parseVideoInfo(`Input #0\n${AV1_4K}\n  Stream #0:1: Audio: aac`)).toEqual({ codec: 'av1', width: 3840, height: 2160, fps: 23.98, pixFmt: 'yuv420p10le', tenBit: true })
    expect(parseVideoInfo(H264_1080)).toMatchObject({ codec: 'h264', width: 1920, height: 1080, fps: 29.97, tenBit: false })
    expect(parseVideoInfo('  Stream #0:0: Audio: mp3, 44100 Hz')).toBeNull()
    expect(parseVideoInfo('  Stream #0:1: Video: mjpeg (Baseline), yuvj420p, 600x600, 90k tbr (attached pic)')).toBeNull()
  })
  it('says why a video is heavy, and nothing for an easy one', () => {
    expect(smoothReasons(parseVideoInfo(H264_1080)!)).toEqual([])
    expect(smoothReasons(parseVideoInfo('  Stream #0:0: Video: h264 (High), yuv420p, 1920x1088, 25 fps')!)).toEqual([])
    const r = smoothReasons(parseVideoInfo(AV1_4K)!)
    expect(r.join(' | ')).toMatch(/AV1.*3840 × 2160.*10-bit/)
    expect(smoothReasons(parseVideoInfo(VP9_60)!)).toEqual([expect.stringMatching(/VP9/)])
    expect(smoothReasons(parseVideoInfo(H264_120)!)).toEqual(['120 frames a second'])
  })
  it('the copy is at most 1920 × 1080, H.264 8-bit, at most 60 frames a second', () => {
    const a = smoothArgs('in.webm', 'out.mp4', parseVideoInfo(H264_120))
    expect(a.join(' ')).toContain("scale='min(1920,iw)':'min(1080,ih)':force_original_aspect_ratio=decrease")
    expect(a).toEqual(expect.arrayContaining(['libx264', 'yuv420p', '+faststart']))
    expect(a[a.indexOf('-r') + 1]).toBe('60')
    expect(smoothArgs('a', 'b', parseVideoInfo(H264_1080))).not.toContain('-r')
  })
  it('a 4K video plays only on the audience screen in Automatic (no second copy on the Live monitor and stage)', () => {
    expect(heavyBySize({ width: 3840, height: 2160 })).toBe(true)
    expect(heavyBySize({ width: 1920, height: 1080 })).toBe(false)
    expect(videoCopyStill('auto', { heavy: false }, { width: 3840, height: 2160 })).toBe(true)
    expect(videoCopyStill('auto', { heavy: false }, { width: 1280, height: 720 })).toBe(false)
    expect(videoCopyStill('always', { heavy: true }, { width: 3840, height: 2160 })).toBe(false)
  })
  it('the setting is on by default and only takes true or false', () => {
    expect(DEFAULT_SETTINGS.smoothVideos).toBe(true)
    expect(validateSetting('smoothVideos', false).ok).toBe(true)
    expect(validateSetting('smoothVideos', 'yes').ok).toBe(false)
  })
  it('the speed check offers to make the slow video smooth, and warns about npm run dev', () => {
    const v: SpeedResult = { id: 'video', fps: 60, droppedPct: 78.6, status: 'slow', note: 'Trailer', assetId: 9 }
    const ctx = { liveCountdowns: 'auto' as const, livePreviews: false, gpuEnabled: true, gpuAccelerated: true, outputWidth: 1920, outputHeight: 1080 }
    const a = speedAdvice([v], ctx).find((x) => x.id === 'video')!
    expect(a.action?.do).toEqual({ kind: 'smoothVideo', id: 9 })
    expect(speedAdvice([v], { ...ctx, devMode: true })[0].id).toBe('dev')
    expect(speedAdvice([v], ctx).some((x) => x.id === 'dev')).toBe(false)
    expect(parseSpeedRun({ at: 1, width: 1, height: 1, results: [v] })!.results[0].assetId).toBe(9)
  })
})

describe('Round 84: one LIVE item while a video plays', () => {
  const video = { id: 4, type: 'media', refId: 77 }, web = { id: 5, type: 'web', refId: null }
  it('a playing video covers the slide underneath, so only the video item is live', () => {
    expect(itemLive(video, '5:0', 77)).toBe(true)
    expect(itemLive(web, '5:0', 77)).toBe(false)
  })
  it('without a video, the item of the live slide is live as before', () => {
    expect(itemLive(web, '5:0', null)).toBe(true)
    expect(itemLive(video, '5:0', null)).toBe(false)
    expect(itemLive(undefined, '5:0', null)).toBe(false)
  })
})

describe('Round 84: italic and font change emphasis from PowerPoint stay after their click', () => {
  const attr = (a: string, val: string) => `<p:set><p:cBhvr><p:cTn id="12" dur="500"/><p:tgtEl><p:spTgt spid="2"/></p:tgtEl><p:attrNameLst><p:attrName>${a}</p:attrName></p:attrNameLst></p:cBhvr><p:to><p:strVal val="${val}"/></p:to></p:set>`
  const effect = (preset: string, inner: string) =>
    `<p:par><p:cTn id="5" fill="hold"><p:stCondLst><p:cond delay="indefinite"/></p:stCondLst><p:childTnLst><p:par><p:cTn id="9" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst><p:par><p:cTn id="10" presetID="${preset}" presetClass="emph" presetSubtype="0" fill="hold" nodeType="clickEffect"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>${inner}</p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par>`
  const deck = (...clicks: string[]) =>
    `<p:sld xmlns:p="p" xmlns:a="a"><p:cSld><p:spTree><p:sp><p:nvSpPr><p:cNvPr id="2" name="Title"/></p:nvSpPr><p:spPr/></p:sp></p:spTree></p:cSld><p:timing><p:tnLst><p:par><p:cTn id="1" nodeType="tmRoot"><p:childTnLst><p:seq><p:cTn id="2" nodeType="mainSeq"><p:childTnLst>${clicks.join('')}</p:childTnLst></p:cTn></p:seq></p:childTnLst></p:cTn></p:par></p:tnLst></p:timing></p:sld>`
  it('reads italic and the new font from the file', () => {
    const tally = { unsupported: 0, extra: 0, approximated: 0 }
    const e = parseTiming(parseXml(deck(effect('95', attr('style.fontStyle', 'italic')), effect('96', attr('style.fontFamily', 'Georgia')))), tally)
    expect(e.map((x) => x.follow.type)).toEqual(['italic', 'font'])
    expect(e[1].follow.font).toBe('Georgia')
    expect(emphasisFromBehaviour(parseXml('<p:par><p:attrName>style.fontStyle</p:attrName></p:par>'))).toBe('italic')
  })
  it('the look stays from its click on, and odd font names are refused', () => {
    const a = { type: 'fade' as const, delayMs: 0, durationMs: 500, step: 0, then: [
      { kind: 'emphasis' as const, type: 'italic' as const, step: 1, delayMs: 0, durationMs: 500 },
      { kind: 'emphasis' as const, type: 'font' as const, step: 2, delayMs: 0, durationMs: 500, font: 'Georgia' }] }
    expect(timelineState(a, 0, { w: 50, h: 20 }).italic).toBeUndefined()
    expect(timelineState(a, 1, { w: 50, h: 20 })).toMatchObject({ italic: true })
    expect(timelineState(a, 3, { w: 50, h: 20 })).toMatchObject({ italic: true, font: 'Georgia' })
    expect(isAnimFollow(a.then[1])).toBe(true)
    expect(isAnimFollow({ ...a.then[1], font: 'x;}body{' })).toBe(false)
    expect(describeFollow(a.then[1])).toBe('Change font to Georgia')
  })
})

const ffmpeg = (() => { try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); return 'ffmpeg' } catch { return null } })()
describe.skipIf(!ffmpeg)('Round 84: a real heavy clip (needs ffmpeg)', () => {
  it('probes a 2560 × 1440 VP9 clip and makes a 1920 × 1080 H.264 copy', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'r84-'))
    try {
      const src = join(dir, 'heavy.webm')
      execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=2560x1440:rate=30', '-t', '1', '-c:v', 'libvpx-vp9', '-deadline', 'realtime', '-cpu-used', '8', src])
      expect(await probeVideo('ffmpeg', src)).toMatchObject({ codec: 'vp9', width: 2560, height: 1440 })
      let last = 0
      const made = await smoothCopy('ffmpeg', src, join(dir, 'work'), (p) => { last = p })
      expect(made?.reasons.length).toBeGreaterThan(0)
      expect(last).toBe(1)
      expect(existsSync(made!.out)).toBe(true)
      expect(await probeVideo('ffmpeg', made!.out)).toMatchObject({ codec: 'h264', width: 1920, height: 1080, tenBit: false })
      expect(await smoothCopy('ffmpeg', made!.out, join(dir, 'work2'))).toBeNull() // already easy: nothing made
    } finally { rmSync(dir, { recursive: true, force: true }) }
  }, 60000)
})
