import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { LIP_MAX_MS, LipFix, PROBE_H, PROBE_W, measureLead, pictureOffset, probeFrames, showinfoTimes, soundOffset, SYNC_RATE } from '../src/shared/lipProbe'

const PX = PROBE_W * PROBE_H
/** A moving test picture for frame k: a few blobs that drift, so neighbouring frames differ but stay alike. */
function frame(k: number): Uint8Array {
  const g = new Uint8Array(PX)
  for (let y = 0; y < PROBE_H; y++) for (let x = 0; x < PROBE_W; x++) {
    let v = 40
    for (let b = 0; b < 4; b++) {
      const cx = 32 + 26 * Math.sin(k * 0.07 * (b + 1) + b), cy = 18 + 14 * Math.cos(k * 0.05 * (b + 2) + 2 * b)
      v += 200 * Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (12 + 4 * b))
    }
    g[y * PROBE_W + x] = Math.min(255, v)
  }
  return g
}
function frames(ks: number[]): Uint8Array { const g = new Uint8Array(ks.length * PX); ks.forEach((k, i) => g.set(frame(k), i * PX)); return g }
const range = (a: number, n: number) => Array.from({ length: n }, (_, i) => a + i)

describe('Round 135: lip sync measured on the stream itself', () => {
  it('reads the times ffmpeg showinfo and ashowinfo write', () => {
    const err = '[Parsed_showinfo_2 @ 0x1] n:   0 pts:  90000 pts_time:1.0     duration...\n[Parsed_ashowinfo_0 @ 0x2] n:1 pts:48000 pts_time:-0.5 x\nnoise pts_time:abc'
    expect(showinfoTimes(err)).toEqual([1, -0.5])
  })

  it('finds where the stream picture is against the file, ignoring look-alikes from outside the kept stream', () => {
    // The file: 300 frames from 20 s at 30 fps. The stream: 120 of them (frames 150-269), on a timeline 7.3 s later.
    const refK = range(0, 300), refPts = refK.map((k) => 20 + k / 30)
    const outK = range(150, 120), outPts = outK.map((k) => 27.3 + 20 + k / 30)
    const r = pictureOffset(probeFrames(frames(outK), outPts), probeFrames(frames(refK), refPts))
    expect(r).not.toBeNull()
    expect(r!.off).toBeCloseTo(27.3, 3)
    expect(r!.n).toBeGreaterThan(50)
  })

  it('gives no picture answer for a still picture', () => {
    const still = Array(120).fill(5)
    expect(pictureOffset(probeFrames(frames(still), range(0, 120).map((i) => i / 30)), probeFrames(frames(Array(300).fill(5)), range(0, 300).map((i) => i / 30)))).toBeNull()
  })

  it('finds where the stream sound is against the file, and the lead from both', () => {
    let s = 7
    const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647 - 0.5 }
    // Band-passed noise (about 150-1000 Hz), like real sound: the coarse search looks at every 8th sample's average.
    let a = 0, b = 0
    const ref = new Float32Array(SYNC_RATE * 14).map(() => { const x = rnd(); a = 0.5 * a + x; b = 0.94 * b + x; return (a / 2 - b / 16) * 0.5 })
    // The stream's sound: file seconds 4-12 at stream time 31.55 (so stream - file = 27.55), with a little noise over it.
    const out = ref.slice(4 * SYNC_RATE, 12 * SYNC_RATE).map((v) => v + rnd() * 0.05)
    const snd = soundOffset(out, 31.55, ref, 0)
    expect(snd).not.toBeNull()
    expect(snd!.off).toBeCloseTo(27.55, 2)
    const refK = range(0, 300), outK = range(150, 120)
    const r = measureLead({
      outGray: frames(outK), outPts: outK.map((k) => 47.3 + k / 30), refGray: frames(refK), refPts: refK.map((k) => 20 + k / 30),
      outSound: out, outSoundStart: 31.55, refSound: ref, refSoundStart: 0
    })
    expect('lead' in r && r.lead).toBeCloseTo(0.25, 2) // the picture 0.25 s ahead of its sound
  })

  it('moves the sound only after two measurements agree, by their middle value, within ±1.5 s', () => {
    const f = new LipFix()
    expect(f.add(0.25)).toBe(0)
    expect(f.add(0.24)).toBeCloseTo(245, 5)
    expect(f.ms).toBeCloseTo(245, 5)
    expect(f.add(0.02)).toBe(0); expect(f.add(0.03)).toBe(0) // in step: nothing moves
    expect(f.add(0.3)).toBe(0); expect(f.add(-0.2)).toBe(0) // disagreeing: nothing moves
    const g = new LipFix()
    g.add(3); g.add(3)
    expect(g.ms).toBe(LIP_MAX_MS)
  })

  it('the stream controller adds the correction to the video sound and checks the stream it sends', () => {
    const ctl = readFileSync('src/main/streamController.ts', 'utf8')
    expect(ctl).toContain('const w = origin - this.pump.skippedMs + this.picOffsetMs + this.lip.ms + ((f0 + i) * 1000) / VS_RATE')
    expect(ctl).toContain('this.probe?.push(chunk)')
    expect(ctl).toContain('Stream lip sync measured on the stream itself')
    const probe = readFileSync('src/main/lipProbe.ts', 'utf8')
    expect(probe).toContain("'-fps_mode', 'passthrough'")
    expect(probe).toContain("'-copyts', '-f', 'mpegts', '-i', 'pipe:0'")
  })
})
