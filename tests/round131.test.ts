import { describe, expect, it } from 'vitest'
import { SoundHistory, SYNC_RATE, findInFile, pictureAt, HoldBack, parsePictureReport, MAX_HOLD_SEC } from '../src/shared/avSync'
import { outputPage } from '../src/main/web/pages'

// A music-like test sound: noise through a gentle low-pass, so it never repeats (as a song does not, over a few seconds).
function music(seconds: number, seed = 7): Float32Array {
  const out = new Float32Array(Math.round(seconds * SYNC_RATE))
  let x = seed, y = 0
  for (let i = 0; i < out.length; i++) { x = (x * 1103515245 + 12345) % 2147483648; y = y * 0.7 + ((x / 2147483648) - 0.5) * 0.6; out[i] = y }
  return out
}

describe('round 131: measured lip sync (avSync)', () => {
  it('finds where the stream\'s sound is in the file, to the millisecond, also with a microphone mixed in', () => {
    const ref = music(9)
    const at = 2.345
    const seg = ref.slice(Math.round(at * SYNC_RATE), Math.round(at * SYNC_RATE) + 3 * SYNC_RATE)
    const mic = music(3, 99)
    for (let i = 0; i < seg.length; i++) seg[i] = seg[i] * 0.8 + mic[i] * 0.3
    const hit = findInFile(ref, 40, seg)!
    expect(Math.abs(hit.mediaSec - (40 + at))).toBeLessThan(0.001)
    expect(hit.score).toBeGreaterThan(0.8)
  })
  it('does not match silence', () => {
    expect(findInFile(music(9), 0, new Float32Array(3 * SYNC_RATE))).toBeNull()
  })
  it('keeps the stream\'s sound by its place on the timeline (48 kHz stereo in, 8 kHz mono out)', () => {
    const h = new SoundHistory(2)
    const st = new Float32Array(48_000 * 2) // 1 s of stereo
    for (let i = 0; i < 48_000; i++) { st[2 * i] = i / 48_000; st[2 * i + 1] = i / 48_000 }
    h.push(st, 0)
    expect(h.written).toBe(8000)
    const s = h.slice(4000, 10)!
    expect(Math.abs(s[0] - 0.5)).toBeLessThan(0.001)
    expect(h.slice(7995, 10)).toBeNull() // not all written yet
    h.push(st, 48_000); h.push(st, 96_000)
    expect(h.slice(0, 10)).toBeNull() // gone: only 2 s are kept
  })
  it('tells the picture\'s moment from the page\'s reports, and refuses across a seek or another video', () => {
    const reps = [{ w: 1000, p: 10, id: 3, k: 1 }, { w: 3000, p: 12, id: 3, k: 1 }, { w: 5000, p: 14.01, id: 3, k: 1 }]
    expect(pictureAt(reps, 2500)).toBeCloseTo(11.5, 3)
    expect(pictureAt([...reps, { w: 7000, p: 3, id: 3, k: 2 }], 6000)).toBeNull()
    expect(pictureAt([...reps, { w: 6000, p: 1, id: 4, k: 1 }], 6000)).toBeNull()
    expect(pictureAt([{ w: 1000, p: 10, id: 3, k: 1 }, { w: 3000, p: 13, id: 3, k: 1 }], 2000)).toBeNull() // not at normal speed
    expect(pictureAt(reps, 20_000)).toBeNull() // too far from any report
  })
  it('holds the picture back by three measurements that agree, and corrects again from there', () => {
    const h = new HoldBack()
    expect(h.add(1.06)).toBeNull(); expect(h.add(1.04)).toBeNull()
    expect(h.add(1.08)).toBeCloseTo(1.06, 3)
    // After that the picture is held 1.06 s: the next measurements are small and change nothing.
    expect(h.add(0.01)).toBeNull(); expect(h.add(-0.02)).toBeNull(); expect(h.add(0.0)).toBeNull()
    expect(h.sec).toBeCloseTo(1.06, 3)
    // A computer that got slower: 0.2 s more.
    h.add(0.2); h.add(0.21); expect(h.add(0.19)).toBeCloseTo(1.26, 3)
  })
  it('ignores measurements that disagree or are not believable, and never holds back more than the limit', () => {
    const h = new HoldBack()
    h.add(0.5); h.add(0.9); expect(h.add(0.7)).toBeNull()
    h.add(4); expect(h.add(0.5)).toBeNull()
    for (let i = 0; i < 12; i++) h.add(2.4)
    expect(h.sec).toBeLessThanOrEqual(MAX_HOLD_SEC)
    expect(h.sec).toBeGreaterThan(2)
  })
  it('reads the page\'s report lines and nothing else', () => {
    expect(parsePictureReport('LCSYNC {"w":5,"p":1.5,"id":2,"k":0}')).toEqual({ w: 5, p: 1.5, id: 2, k: 0 })
    expect(parsePictureReport('LCSYNC {"w":"x"}')).toBeNull()
    expect(parsePictureReport('Stream: something')).toBeNull()
  })
})

describe('round 131: the stream page', () => {
  it('holds its picture back as told, reports its picture, and only jumps to the room for a big gap', () => {
    const page = outputPage('N')
    expect(page).toContain('window.__lcHoldBack=function(x)')
    expect(page).toContain("var dur=a.duration,tg=a.currentTime-fgHold;")
    expect(page).toContain("cq.status('LCSYNC '+JSON.stringify({w:Math.round(fgShown.w),p:fgShown.p,id:fgId,k:fgK,e:fgShown.e}))") // round 134 adds e
    expect(page).toContain('v.requestVideoFrameCallback(cb)')
    expect(page).toContain('var FG_GAP=5;')
    expect(page).toContain('Math.abs(d)>FG_GAP&&t-fgSeekAt>10000')
  })
})
