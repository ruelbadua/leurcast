import { describe, expect, it } from 'vitest'
import { spawnSync } from 'node:child_process'
import { audioPlan } from '../src/shared/streamMix'
import { buildEncoderArgs, DEFAULT_STREAM, isStreamSettings, micDelayOf } from '../src/shared/stream'
import { browserCameraKeepOf } from '../src/shared/browserOutput'
import { DEFAULT_CAMERA, withLayout } from '../src/shared/camera'

const HAS = spawnSync('ffmpeg', ['-version']).status === 0

describe('Round 141: microphone delay', () => {
  it('is checked and kept within -200 to 1000 ms (Round 178: also earlier)', () => {
    expect(isStreamSettings({ ...DEFAULT_STREAM, micDelayMs: 180 })).toBe(true)
    expect(isStreamSettings({ ...DEFAULT_STREAM, micDelayMs: -201 })).toBe(false)
    expect(isStreamSettings({ ...DEFAULT_STREAM, micDelayMs: -200 })).toBe(true)
    expect(isStreamSettings({ ...DEFAULT_STREAM, micDelayMs: 1500 })).toBe(false)
    expect(isStreamSettings({ ...DEFAULT_STREAM, micDelayMs: 12.5 })).toBe(false)
    expect(micDelayOf({})).toBe(0)
    expect(micDelayOf({ micDelayMs: 240 })).toBe(240)
  })
  it('only the audio device branch waits; nothing changes at 0', () => {
    expect(audioPlan({ device: true, page: true, micGain: 1, micDelayMs: 0 }).filter).not.toContain('adelay')
    const f = audioPlan({ device: true, page: true, micGain: 1, micDelayMs: 200 }).filter!
    expect(f).toMatch(/\[1:a\][^;]*adelay=200:all=1\[mic\]/)
    expect(f.split(';')[1]).not.toContain('adelay') // LeurCast's own sound keeps its timing
    expect(audioPlan({ device: true, page: false, micGain: 1, micDelayMs: 150 }).filter).toContain('adelay=150:all=1')
    const args = buildEncoderArgs({ ...DEFAULT_STREAM, audioDevice: 'Mic', micDelayMs: 120 }, 'win32', { appAudioPort: 5000 })
    // Round 178: beside LeurCast's own sound the microphone waits as long as that does (220 ms), and the setting is on top
    expect(args[args.indexOf('-filter_complex') + 1]).toContain('adelay=340:all=1')
    expect(buildEncoderArgs({ ...DEFAULT_STREAM, audioDevice: 'Mic' }, 'win32', { appAudioPort: 5000 }).join(' ')).toContain('adelay=220:all=1')
  })

  // A click on the "microphone" at 1.0 s and on LeurCast's sound at 2.0 s, through the real filter: the microphone's click comes out
  // 200 ms later, LeurCast's where it was.
  it.skipIf(!HAS)('with the real ffmpeg: the microphone comes out 200 ms later, LeurCast\'s sound unchanged', () => {
    const plan = audioPlan({ device: true, page: true, micGain: 1, meter: false, limiter: false, micDelayMs: 200 })
    const click = (at: number): string => `aevalsrc='if(between(t\\,${at}\\,${at}+0.01)\\,0.9\\,0)':s=48000:c=stereo:d=3`
    const r = spawnSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=black:s=64x36:r=30:d=3', '-f', 'lavfi', '-i', click(1), '-f', 'lavfi', '-i', click(2),
      '-filter_complex', plan.filter!, '-map', plan.map, '-ac', '1', '-f', 's16le', '-ar', '48000', '-'], { maxBuffer: 1 << 26 })
    const pcm = new Int16Array(r.stdout.buffer, r.stdout.byteOffset, r.stdout.length >> 1)
    const hits: number[] = []
    for (let i = 0; i < pcm.length; i++) if (Math.abs(pcm[i]) > 3000 && (!hits.length || i / 48 - hits[hits.length - 1] > 300)) hits.push(i / 48)
    expect(hits.length).toBe(2)
    expect(Math.abs(hits[0] - 1200)).toBeLessThan(15)
    expect(Math.abs(hits[1] - 2000)).toBeLessThan(15)
  })
})

describe('Round 141: the stream page keeps the camera warm', () => {
  const both = (screen: 'off' | 'full', stream: 'off' | 'full') => withLayout(withLayout({ ...DEFAULT_CAMERA, deviceId: 'x', deviceLabel: 'Cam' }, 'screen', screen), 'stream', stream)
  it('only while neither the stream nor the projector shows it', () => {
    expect(browserCameraKeepOf(both('off', 'off'))).toMatchObject({ deviceId: 'x', deviceLabel: 'Cam' })
    expect(browserCameraKeepOf(both('off', 'full'))).toBeNull() // in use: the page has it anyway
    expect(browserCameraKeepOf(both('full', 'off'))).toBeNull() // the projector wants it: let it go
    expect(browserCameraKeepOf(null)).toBeNull()
  })
})

describe('Round 141: the saved recording is checked', () => {
  it('reads ffmpeg\'s Duration line', async () => {
    const { parseSavedFile, savedFileProblem } = await import('../src/shared/record')
    const ok = parseSavedFile('Input #0, matroska,webm, from \'a.mkv\':\n  Duration: 00:00:06.62, start: 0.000000, bitrate: 1200 kb/s')
    expect(ok).toEqual({ durationSec: 6.62, startSec: 0 })
    expect(savedFileProblem(ok, 9)).toBeNull()
    // The user's file: 26,113.24 minutes for a few seconds.
    const bad = parseSavedFile('  Duration: 435:13:14.40, start: 0.000000, bitrate: 0 kb/s')
    expect(bad.durationSec).toBeCloseTo(1_566_794.4, 1)
    expect(savedFileProblem(bad, 8)).toMatch(/435\.2 h long, but it recorded for 8\.0 s/)
    expect(savedFileProblem({ durationSec: 7, startSec: 1_566_790 }, 8)).toMatch(/start at/)
    expect(savedFileProblem(parseSavedFile('moov atom not found'), 8)).toMatch(/could not read/)
  })
})

describe('Round 141: the microphone delay in a recording drawn on its own', () => {
  it('waits on the device only', async () => {
    const { buildRecordArgs } = await import('../src/shared/record')
    const rec = { width: 1280, height: 720, fps: 30, quality: 'standard', encoder: 'libx264' } as never
    const f = (o: object) => { const a = buildRecordArgs(rec, 'Mic', 'win32', 'x.mkv', o); return a[a.indexOf('-filter_complex') + 1] }
    expect(f({ appAudioPort: 5000, micDelayMs: 160 })).toMatch(/^\[0:a\][^;]*adelay=380:all=1\[mic\];\[1:a\][^;]*\[app\]/)
    expect(f({ appAudioPort: 5000 })).toContain('adelay=220:all=1')
    expect(f({})).not.toContain('adelay')
    const noMic = buildRecordArgs(rec, '', 'win32', 'x.mkv', { appAudioPort: 5000, micDelayMs: 160 })
    expect(noMic[noMic.indexOf('-filter_complex') + 1]).not.toContain('adelay')
  })
})

describe('Round 142: advice for a reader of the feed that fell behind', () => {
  it('names this computer or the network, never more buffering', async () => {
    const { feedDropAdvice } = await import('../src/main/streamController')
    expect(feedDropAdvice('the program at 127.0.0.1')).toMatch(/Encoding overloaded/)
    expect(feedDropAdvice('the program at 10.111.1.223')).toMatch(/Wi-Fi/)
    expect(feedDropAdvice('the program at 10.111.1.223')).not.toMatch(/Buffering/)
  })
})
