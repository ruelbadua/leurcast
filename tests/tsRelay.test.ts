// The relay between the encoder and the senders, on a real encoded stream (skipped without ffmpeg).
import { describe, expect, it } from 'vitest'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { TsRelay } from '../src/shared/tsRelay'
import { buildEncoderArgs, DEFAULT_STREAM } from '../src/shared/stream'

const HAS = spawnSync('ffmpeg', ['-version']).status === 0
const dir = mkdtempSync(join(tmpdir(), 'leurcast-ts-'))

describe.skipIf(!HAS)('TS relay', () => {
  // The encoder's own output options, on a test picture.
  const args = buildEncoderArgs({ ...DEFAULT_STREAM, width: 320, height: 180, fps: 10, videoKbps: 300 }, 'linux')
  const out = args.slice(args.indexOf('-map'), args.indexOf('pipe:1'))
  const enc = spawnSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=10', '-f', 'lavfi', '-i', 'sine=sample_rate=48000', '-t', '7',
    ...out.filter((a, i) => !(a === '-map') && !(out[i - 1] === '-map')), '-map', '0:v', '-map', '1:a', 'pipe:1'], { maxBuffer: 64 << 20 })
  const ts: Buffer = enc.stdout

  it('a sender joining in the middle starts on a keyframe, after the stream tables, and decodes without errors', () => {
    expect(ts.length).toBeGreaterThan(50_000)
    const r = new TsRelay(); const early: Buffer[] = []; const late: Buffer[] = []
    r.add({ write: (c) => early.push(Buffer.from(c)) })
    let n = 0
    for (let o = 0; o < ts.length; n++) { const len = 777 + ((n * 7919) % 20000); r.push(ts.subarray(o, o + len)); o += len; if (n === 12) r.add({ write: (c) => late.push(Buffer.from(c)) }) }
    expect(r.keyframes).toBeGreaterThanOrEqual(3) // one every 2 s
    const file = join(dir, 'late.ts'); writeFileSync(file, Buffer.concat(late))
    const frames = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v', '-show_entries', 'frame=key_frame', '-of', 'csv=p=0', file], { encoding: 'utf8' }).stdout.trim().split('\n')
    expect(frames[0]).toBe('1')
    expect(frames.length).toBeGreaterThan(10)
    const decode = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-f', 'null', '-'], { encoding: 'utf8' })
    expect(decode.stderr.trim()).toBe('')
    expect(Buffer.concat(early).length).toBeGreaterThan(Buffer.concat(late).length)
  })

  it('a congested sender loses only video (never sound) and picks the picture up again at a keyframe, decodably', () => {
    const r = new TsRelay(); const got: Buffer[] = []; let busy = false; let dropped = 0
    r.add({ write: (c) => got.push(Buffer.from(c)), congested: () => busy, dropped: (n) => { dropped += n } })
    let n = 0
    for (let o = 0; o < ts.length; n++) { const len = 4000; busy = n >= 40 && n < 90; r.push(ts.subarray(o, o + len)); o += len }
    expect(dropped).toBeGreaterThan(5)
    const file = join(dir, 'congested.ts'); writeFileSync(file, Buffer.concat(got))
    const probe = (sel: string) => spawnSync('ffprobe', ['-v', 'error', '-select_streams', sel, '-show_entries', 'packet=pts_time,flags', '-of', 'csv=p=0', file], { encoding: 'utf8' }).stdout.trim().split('\n').map((l) => l.split(','))
    const v = probe('v'), a = probe('a')
    // Sound: no gap anywhere (AAC frames are about 21 ms apart).
    const aGaps = a.slice(1).map((x, i) => Number(x[0]) - Number(a[i][0]))
    expect(Math.max(...aGaps)).toBeLessThan(0.05)
    expect(Number(a.at(-1)![0]) - Number(a[0][0])).toBeGreaterThan(6)
    // Picture: one gap where it was skipped, and the first frame after it is a keyframe.
    const vGaps = v.slice(1).map((x, i) => ({ gap: Number(x[0]) - Number(v[i][0]), key: x[1].includes('K') }))
    const big = vGaps.filter((g) => g.gap > 0.5)
    expect(big).toHaveLength(1)
    expect(big[0].key).toBe(true)
    expect(spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-f', 'null', '-'], { encoding: 'utf8' }).stderr.trim()).toBe('')
  })

  it('knows how much stream time it has handed to each sender, from the stream’s own timestamps (not the clock)', () => {
    const r = new TsRelay(); const sink = { write: () => {} }
    r.add(sink)
    for (let o = 0; o < ts.length; o += 5000) r.push(ts.subarray(o, o + 5000))
    // The test stream is 7 s long; the sender joined at the first keyframe.
    expect(r.fedSeconds(sink)).toBeGreaterThan(6.5)
    expect(r.fedSeconds(sink)).toBeLessThan(7.2)
  })
})
