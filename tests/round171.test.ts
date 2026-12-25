import { describe, expect, it } from 'vitest'
import { EventEmitter } from 'node:events'
import { readFileSync } from 'node:fs'
import { MicAlarm, MicWatch, micSilentText, parseMicLevel, withoutMicLevels, type MicSilence } from '../src/shared/micWatch'
import { parseMeter } from '../src/shared/streamMix'
import { buildEncoderArgs, DEFAULT_STREAM } from '../src/shared/stream'
import { buildRecordArgs, DEFAULT_RECORD } from '../src/shared/record'
import { RecordController, type RecordDeps } from '../src/main/recordController'
import type { ChildLike } from '../src/main/streamController'

/** Round 171: two church PC recordings had a silent microphone and nothing said so, because a video's sound filled the meter. */
const run = (w: MicWatch, db: number, from: number, to: number, device = 'Mic'): MicSilence[] => {
  const out: MicSilence[] = []
  for (let t = from; t < to; t += 50) out.push(...w.feed(device, db, t))
  return out
}

describe('round 171: the microphone is watched on its own', () => {
  it('reads its own lines and leaves the mix meter\'s alone', () => {
    const mic = '[Parsed_ametadata_1 @ 0x1] lavfi.astats.Overall.RMS_level=-97.336340', mix = '[Parsed_ametadata_9 @ 0x1] lavfi.astats.Overall.Peak_level=-3.1'
    expect(parseMicLevel(mic)).toBeCloseTo(-97.34, 2)
    expect(parseMicLevel(mic.replace('-97.336340', '-inf'))).toBe(-Infinity)
    expect(parseMicLevel(mix)).toBeNull()
    expect(parseMeter(mic)).toBeNull()
    expect(withoutMicLevels(`[Parsed_ametadata_1 @ 0x1] frame:0    pts:0\n${mic}\nMixer: I/O error\n`)).toBe('Mixer: I/O error\n')
  })
  it('a microphone never heard is reported once after 30 s, then when it is heard', () => {
    const w = new MicWatch()
    expect(run(w, -97, 0, 30_000)).toEqual([])
    expect(run(w, -97, 30_000, 300_000)).toEqual([{ device: 'Mic', silent: true, sec: 30, heard: false }])
    expect(run(w, -40, 300_000, 301_000)).toEqual([{ device: 'Mic', silent: false, sec: 0, heard: true }])
  })
  it('a quiet room is not silence, and a click is not a voice', () => {
    expect(run(new MicWatch(), -72, 0, 600_000)).toEqual([])
    const w = new MicWatch()
    run(w, -97, 0, 10_000); w.feed('Mic', -20, 10_000)
    expect(run(w, -97, 10_050, 31_000)).toHaveLength(1)
  })
  it('one that was heard before may be silent for three minutes', () => {
    const w = new MicWatch()
    run(w, -40, 0, 5000)
    expect(run(w, -Infinity, 5000, 180_000)).toEqual([])
    expect(run(w, -Infinity, 180_000, 190_000)).toMatchObject([{ silent: true, sec: 180 }])
  })
  it('another microphone, or the end, takes the report back without saying it is heard', () => {
    const w = new MicWatch()
    run(w, -97, 0, 31_000)
    expect(w.feed('Other', -97, 31_000)).toEqual([{ device: 'Mic', silent: false, sec: 0, heard: false }])
    expect(w.end()).toBeNull()
    run(w, -97, 40_000, 71_000)
    expect(w.end()).toMatchObject({ silent: false, heard: false })
  })
  it('is told once when the program and a recording both notice', () => {
    const told: boolean[] = []
    const a = new MicAlarm((e) => told.push(e.silent))
    const e = (silent: boolean): MicSilence => ({ device: 'Mic', silent, sec: 30, heard: !silent })
    a.report('stream', e(true)); a.report('recording', e(true)); a.report('stream', e(false)); a.report('recording', e(false))
    expect(told).toEqual([true, false])
  })
  it('says how long in plain words', () => {
    expect(micSilentText('Mic', 30)).toContain('for 30 seconds')
    expect(micSilentText('Mic', 180)).toContain('for 3 minutes')
  })
  it('is measured before the mix, in the stream and in a recording with its own size; not without a microphone', () => {
    const f = (a: string[]): string => a[a.indexOf('-filter_complex') + 1]
    expect(f(buildEncoderArgs({ ...DEFAULT_STREAM, audioDevice: 'Mic' }, 'win32', { appAudioPort: 5000 }))).toMatch(/^\[1:a\]astats=[^;]*RMS_level,volume=/)
    expect(f(buildRecordArgs(DEFAULT_RECORD, 'Mic', 'win32', 'f.mkv', { appAudioPort: 5000 }))).toMatch(/^\[0:a\]astats=[^;]*RMS_level,aresample=/)
    expect(f(buildEncoderArgs({ ...DEFAULT_STREAM, audioDevice: '' }, 'win32', { appAudioPort: 5000 }))).not.toContain('RMS_level')
    expect(f(buildRecordArgs(DEFAULT_RECORD, '', 'win32', 'f.mkv', { appAudioPort: 5000 }))).not.toContain('RMS_level')
  })
  it('a recording with its own size reports it, and takes it back when it ends', () => {
    class Child extends EventEmitter { stderr = new EventEmitter(); stdin = { write: () => true, end: () => {}, once: () => {}, on: () => {} }; kill() { return true } }
    let now = 0
    const kids: Child[] = [], told: MicSilence[] = []
    const d: RecordDeps = {
      settings: () => ({ ...DEFAULT_RECORD, source: 'own' }), audioDevice: () => 'Mic', ffmpegPath: () => '', platform: 'win32', findFfmpeg: () => 'ffmpeg',
      folder: () => 'D', ensureFolder: () => {}, freeBytes: () => 50 * 1024 ** 3, exists: () => false, joinPath: (f, n) => `${f}/${n}`,
      spawn: () => { const c = new Child(); kids.push(c); return c as unknown as ChildLike },
      startCapture: () => ({ stop: () => {} }), emit: () => {}, now: () => now, schedule: () => 0, cancel: () => {}, micSilent: (e) => told.push(e)
    }
    const c = new RecordController(d)
    c.start()
    for (; now < 31_000; now += 50) kids[0].stderr.emit('data', Buffer.from('[Parsed_ametadata_1 @ 0x1] lavfi.astats.Overall.RMS_level=-97.3\n'))
    expect(told).toMatchObject([{ silent: true, sec: 30 }])
    c.stop(); kids[0].emit('exit', 0)
    expect(told[1]).toMatchObject({ silent: false, heard: false })
  })
  it('the stream controller watches it for the feed too, and not when it is muted in the mixer', () => {
    const src = readFileSync('src/main/streamController.ts', 'utf8')
    const m = src.slice(src.indexOf('private onMicLevel'), src.indexOf('private tellMic'))
    expect(m).not.toContain("'live'")
    expect(m).toContain('mic.muted')
  })
})
