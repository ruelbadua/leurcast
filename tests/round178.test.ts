import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { APP_AUDIO_RATE, PcmPump, PUMP_FRAME_BYTES, TARGET_MS } from '../src/shared/appAudio'
import { CameraDelay, micLead, micWait, parseCameraNote, SOUND_WAIT_MS } from '../src/shared/liveSync'
import { AUDIO_RATE, fit, type Lips, shiftArgs, shiftedName, verdict } from '../src/shared/lipLag'
import { buildRecordArgs, DEFAULT_RECORD } from '../src/shared/record'
import { LipCheck } from '../src/main/lipCheck'
import { DEFAULT_STREAM, isStreamSettings } from '../src/shared/stream'

vi.mock('electron', () => ({ app: {}, BrowserWindow: class {}, session: {}, protocol: {} }))

const HAS = spawnSync('ffmpeg', ['-version']).status === 0

describe('Round 178: the microphone is placed by when it was really heard', () => {
  const at = { wallMs: 1_800_000_000_500, tickMs: 90_000_700 }
  const line = (kind: string, start: string): string => `Input #0, rawvideo, from 'tcp://x':\n  Duration: N/A, start: 0.000000, bitrate: 1 kb/s\nInput #1, ${kind}, from 'audio=Mic':\n  Duration: N/A, start: ${start}, bitrate: 1411 kb/s\n`
  it('reads its start by the clock it was stamped with', () => {
    expect(micLead(line('pulse', '1800000000.452000'), at)).toEqual({ leadMs: 48, how: 'clock' })
    expect(micLead(line('dshow', '90000.200000'), at)).toEqual({ leadMs: 500, how: 'clock' }) // DirectShow counts from Windows' start
  })
  it('counts at least one piece of sound, and the usual 500 ms when the driver keeps its own size', () => {
    expect(micLead(line('dshow', '90000.690000'), at)).toEqual({ leadMs: 50, how: 'clock' }) // stamped on arrival
    expect(micLead(line('dshow', '12.000000'), at)).toEqual({ leadMs: 50, how: 'block' })
    expect(micLead(`unable to set audio buffer size 50 to pin, using pin anyway...\n${line('dshow', '12.0')}`, at)).toEqual({ leadMs: 500, how: 'block' })
  })
  it('waits until ffmpeg has opened the microphone, and never takes the picture input for it', () => {
    expect(micLead('', at)).toBeNull()
    expect(micLead("Input #0, rawvideo, from 'pipe:':\n  Duration: N/A, start: 0.000000", at)).toBeNull()
  })
  it('the pump begins that much earlier, with silence, once', () => {
    let t = 5000
    const p = new PcmPump(() => t, () => 1_000_000 + t)
    p.begin(500)
    expect(p.startedAt).toBe(1_004_500)
    expect(p.pull().length / PUMP_FRAME_BYTES).toBe(APP_AUDIO_RATE / 2)
    t += 20
    expect(p.pull().length / PUMP_FRAME_BYTES).toBe((APP_AUDIO_RATE * 20) / 1000)
  })
  it('the microphone waits as long as LeurCast\'s own sound; by hand it moves both ways', () => {
    expect(SOUND_WAIT_MS).toBe(TARGET_MS + 20)
    expect(micWait(0, true)).toBe(220); expect(micWait(-200, true)).toBe(20); expect(micWait(100, false)).toBe(100); expect(micWait(-100, false)).toBe(0)
    expect(isStreamSettings({ ...DEFAULT_STREAM, autoSync: false })).toBe(true)
    expect(isStreamSettings({ ...DEFAULT_STREAM, autoSync: 1 })).toBe(false)
  })
})

describe('Round 178: a microphone whose clock is a little off stays with the picture in a long recording', () => {
  it.skipIf(!HAS)('110 ppm over 20 minutes, through the recorder\'s own filter: within 5 ms all the time (it was up to 100 ms)', () => {
    const args = buildRecordArgs(DEFAULT_RECORD, 'Mic', 'win32', 'x.mkv', {}), g = args[args.indexOf('-filter_complex') + 1]
    const fix = /aresample=[^,]*/.exec(g)![0]
    const r = spawnSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', `aevalsrc='if(lt(mod(t,60),0.01),0.8*sin(2*PI*1000*t),0)':s=48000:d=1200,asetpts=PTS*1.00011,${fix}`, '-ac', '1', '-ar', '8000', '-f', 'f32le', '-'], { maxBuffer: 1 << 28 })
    const p = new Float32Array(r.stdout.buffer.slice(r.stdout.byteOffset, r.stdout.byteOffset + r.stdout.length)), at: number[] = []
    for (let i = 0; i < p.length; i++) if (Math.abs(p[i]) > 0.2 && (!at.length || i - at[at.length - 1] > 4000)) at.push(i)
    expect(at.length).toBe(20)
    at.forEach((i, k) => expect(Math.abs(i / 8 - k * 60_000 * 1.00011)).toBeLessThan(5))
  }, 60_000)
})

describe('Round 178: the camera\'s delay', () => {
  it('reads the page\'s note and nothing else', () => {
    expect(parseCameraNote('LCCAM {"on":1,"ms":84,"fps":29.9}')).toEqual({ on: true, ms: 84, fps: 29.9 })
    expect(parseCameraNote('LCCAM {"on":1,"ms":9000,"fps":30}')).toBeNull()
    expect(parseCameraNote('LCCAM nonsense')).toBeNull(); expect(parseCameraNote('LCSYNC {}')).toBeNull()
  })
  it('follows slowly, ignores small changes, and goes back when no camera is shown', () => {
    const c = new CameraDelay()
    expect(c.value(0)).toBe(0)
    c.feed({ on: true, ms: 100, fps: 30 }) // and one picture inside the camera
    expect(c.measured).toEqual({ ms: 133, fps: 30 })
    expect(c.value(100)).toBe(10)
    for (let t = 200; t <= 5000; t += 100) c.value(t)
    expect(c.value(5000)).toBe(133)
    for (let i = 0; i < 5; i++) c.feed({ on: true, ms: 110, fps: 30 })
    expect(c.value(9000)).toBe(133)
    c.feed({ on: false, ms: 0, fps: 0 })
    expect(c.value(9020)).toBeGreaterThan(125)
    expect(c.value(20000)).toBe(0)
  })
  it('a wild reading cannot move it, and it has a limit', () => {
    const c = new CameraDelay()
    for (const ms of [60, 62, 1900, 61, 63]) c.feed({ on: true, ms, fps: 30 })
    c.value(0); expect(c.value(60_000)).toBeLessThan(100)
    for (let i = 0; i < 5; i++) c.feed({ on: true, ms: 1900, fps: 30 })
    expect(c.value(120_000)).toBe(500)
  })
})

/** A made-up speaker: the mouth opens and closes at random, the voice is noise that follows it `lateMs` later. */
function speaker(sec: number, lateMs: number, seed: number, together = true): { lips: Lips[]; pcm: Float32Array } {
  let s = seed
  const rnd = (): number => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff }
  const track = (): ((t: number) => number) => { const a = Array.from({ length: 9 }, () => [1 + rnd() * 5, rnd() * 6.28, rnd()]); return (t) => a.reduce((v, [f, p, w]) => v + w * Math.sin(6.283 * f * t + p), 0) / 3 }
  const mouth = track(), other = track(), voice = together ? mouth : other
  const lips = Array.from({ length: sec * 25 }, (_, i): Lips => { const m = 0.1 + 0.05 * mouth((i + 0.5) / 25) + 0.01 * rnd(); return [m, m * 2, m + 0.2] })
  const pcm = Float32Array.from({ length: sec * AUDIO_RATE }, (_, i) => (rnd() - 0.5) * 0.2 * Math.exp(voice(i / AUDIO_RATE - lateMs / 1000)))
  return { lips, pcm }
}
describe('Round 178: lips and voice in a file', () => {
  const many = (n: number, late: number, together = true): ReturnType<typeof verdict> => verdict(Array.from({ length: n }, (_, i) => { const x = speaker(20, late, 77 + i * 991, together); return fit(x.lips, x.pcm) }).flat())
  it('finds how far apart they are, in both directions', () => {
    for (const ms of [200, 0, -150]) {
      const v = many(5, ms)
      expect(v.found).toBe(true)
      if (v.found) { expect(Math.abs(v.ms - ms)).toBeLessThanOrEqual(20); expect(v.sure).toBe(true) }
    }
  }, 60_000)
  it('says nothing for a voice that is not the face\'s, too little of a face, silence, or no face', () => {
    expect(many(5, 0, false).found).toBe(false)
    expect(many(1, 200)).toMatchObject({ found: false, why: 'too-little' })
    const x = speaker(20, 0, 5)
    expect(fit(x.lips, new Float32Array(x.pcm.length))).toEqual([])
    expect(verdict(fit(x.lips.map(() => null), x.pcm))).toMatchObject({ found: false, why: 'no-face' })
  }, 60_000)
  it('names the copy beside the original', () => {
    expect(shiftedName('C:\\Videos\\LeurCast-1.mkv', 1)).toBe('C:\\Videos\\LeurCast-1 (lip sync).mkv')
    expect(shiftedName('/a.b/x.mp4', 3)).toBe('/a.b/x (lip sync 3).mp4')
  })
  it.skipIf(!HAS)('with the real ffmpeg: the copy is moved by exactly that much and nothing is encoded again', () => {
    const d = mkdtempSync(join(tmpdir(), 'r178-'))
    try {
      const f = join(d, 'a.mkv')
      spawnSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=s=160x90:r=25:d=2', '-f', 'lavfi', '-i', 'sine=d=2', '-c:v', 'libx264', '-g', '10', '-bf', '0', '-c:a', 'aac', f])
      const first = (file: string, k: string): number => Number(spawnSync('ffprobe', ['-v', 'error', '-select_streams', k, '-show_entries', 'packet=pts_time', '-read_intervals', '%+#1', '-of', 'csv=p=0', file]).stdout.toString().split(',')[0])
      const hash = (file: string): string => spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-map', '0:v', '-c', 'copy', '-f', 'h264', '-']).stdout.toString('base64')
      const gap = first(f, 'v') - first(f, 'a')
      for (const ms of [200, -150]) {
        const o = shiftedName(f, ms > 0 ? 1 : 2)
        expect(spawnSync('ffmpeg', shiftArgs(f, o, ms)).status).toBe(0)
        expect(Math.round((first(o, 'v') - first(o, 'a') - gap) * 1000)).toBe(ms)
        expect(hash(o)).toBe(hash(f))
      }
    } finally { rmSync(d, { recursive: true, force: true }) }
  })
})

describe('Round 178: the check\'s window', () => {
  const s = readFileSync('src/main/lipCheck.ts', 'utf8')
  it('has no network, preload or Node, and gives way to a stream or recording', () => {
    expect(s).toContain("connect-src lips:"); expect(s).toContain('sandbox: true, contextIsolation: true, nodeIntegration: false')
    expect(s).not.toContain('preload'.concat(':')); expect(s).toMatch(/if \(this\.d\.busy\(\)\) \{ interrupted = true/)
  })
  it('the window never names a file to check or change', () => {
    const p = readFileSync('src/preload/index.ts', 'utf8')
    expect(p).toContain("ipcRenderer.invoke('sync:fix')"); expect(p).toContain("ipcRenderer.invoke('sync:check', last)")
  })
})

describe('Round 178: the recorder starts with the same allowance as the stream', () => {
  it('LeurCast\'s own sound counts as 20 ms in the page before the first piece of it arrives (85 ms put the picture up to 65 ms late)', () => {
    expect(readFileSync('src/main/appAudioFeed.ts', 'utf8')).toMatch(/private pageDelayMs = WORKLET_SOUND_DELAY_MS\b/)
  })
})

describe('Round 178: the file check says why it must wait', () => {
  it('refuses with the reason it is given, before anything starts', async () => {
    const c = new LipCheck({ ffmpeg: () => '/usr/bin/ffmpeg', busy: () => 'Try again in 20 seconds.', progress: () => {}, log: () => {} })
    await expect(c.check('/nothing.mkv')).rejects.toThrow('Try again in 20 seconds.')
    await expect(c.fix('/nothing.mkv', 100)).rejects.toThrow('Try again in 20 seconds.')
  })
})
