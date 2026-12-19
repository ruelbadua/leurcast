import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { EventEmitter } from 'node:events'
import { PAGE_SOUND_DELAY_MS, PcmPump, PictureSoundLineUp, SINC_TABLE, pageSoundDelayMs } from '../src/shared/appAudio'
import { RecordController, type RecordDeps } from '../src/main/recordController'
import type { ChildLike } from '../src/main/streamController'
import { DEFAULT_RECORD } from '../src/shared/record'
import { vi } from 'vitest'
import { applyReport, initialMedia, reduceMedia } from '../src/shared/mediaReducer'
import { browserMediaOf } from '../src/shared/browserOutput'
import { SOUND_TAP_JS, SOUND_TAP_PATH, soundTapSource } from '../src/main/web/pages'

/** In-place radix-2 FFT (re, im), length a power of two. */
function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]] }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len
    for (let i = 0; i < n; i += len) {
      for (let k = 0; k < len / 2; k++) {
        const wr = Math.cos(ang * k), wi = Math.sin(ang * k)
        const ar = re[i + k + len / 2], ai = im[i + k + len / 2]
        const xr = ar * wr - ai * wi, xi = ar * wi + ai * wr
        re[i + k + len / 2] = re[i + k] - xr; im[i + k + len / 2] = im[i + k] - xi
        re[i + k] += xr; im[i + k] += xi
      }
    }
  }
}

/** Distortion + noise of a tone, in dB below the tone (Blackman-Harris window, tone = the strongest bin ± 12 bins). */
function thdN(x: Float64Array): number {
  const n = x.length
  const re = new Float64Array(n), im = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    const t = i / n
    re[i] = x[i] * (0.35875 - 0.48829 * Math.cos(2 * Math.PI * t) + 0.14128 * Math.cos(4 * Math.PI * t) - 0.01168 * Math.cos(6 * Math.PI * t))
  }
  fft(re, im)
  const p = new Float64Array(n / 2)
  for (let i = 1; i < n / 2; i++) p[i] = re[i] * re[i] + im[i] * im[i]
  let k = 1
  for (let i = 1; i < n / 2; i++) if (p[i] > p[k]) k = i
  let tone = 0, rest = 0
  for (let i = 1; i < n / 2; i++) { if (Math.abs(i - k) <= 12) tone += p[i]; else rest += p[i] }
  return 10 * Math.log10(rest / tone)
}

/** A page that hands its 1 kHz tone over in uneven pieces (sometimes stalling), at a clock `drift` faster than the pump's. */
function run(drift: number, seconds = 40, freq = 1000) {
  let now = 0
  const pump = new PcmPump(() => now)
  let produced = 0, phase = 0, seed = 11
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
  let nextPush = 0, nextPull = 0, stallUntil = -1
  const out: number[] = []
  for (now = 0; now < seconds * 1000; now += 1) {
    if (now >= nextPush) {
      if (now >= stallUntil && rnd() < 0.02) stallUntil = now + 120
      if (now >= stallUntil) {
        const due = Math.floor(now * (1 + drift) * 48) - produced
        if (due > 0) {
          const a = new Float32Array(due * 2)
          for (let i = 0; i < due; i++) { const v = 0.5 * Math.sin(phase); phase += (2 * Math.PI * freq) / 48000; a[2 * i] = v; a[2 * i + 1] = v }
          pump.push(a); produced += due
        }
      }
      nextPush = now + 10 + Math.floor(rnd() * 25)
    }
    if (now >= nextPull) {
      const b = pump.pull()
      for (let i = 0; i + 3 < b.length; i += 4) out.push(b.readInt16LE(i) / 32768)
      nextPull = now + 20 + Math.floor(rnd() * 10) - 5
    }
  }
  return { pump, out: Float64Array.from(out) }
}

/** Sample-to-sample jumps far bigger than a 1 kHz tone at 0.5 can make (a click), after the first second. */
function clicks(x: Float64Array): number {
  let c = 0
  for (let i = 48000; i < x.length; i++) if (Math.abs(x[i] - x[i - 1]) > 0.5 * 2 * Math.PI * 1000 / 48000 * 1.5) c++
  return c
}

describe('Round 118: clean sound for the stream and the recording', () => {
  it('the pump passes a drifting, bursty 1 kHz tone with distortion + noise under -70 dB and no clicks', () => {
    for (const drift of [0, 0.0001, -0.0001, 0.0005, -0.0005, 0.0015, -0.0015]) {
      const { pump, out } = run(drift)
      const seg = out.subarray(48000 * 8, 48000 * 8 + 65536) // after it settled
      expect(thdN(seg), `drift ${drift}`).toBeLessThan(-70)
      expect(clicks(out), `drift ${drift}`).toBe(0)
      expect(pump.drops, `drift ${drift}`).toBe(0)
      expect(pump.bufferedMs, `drift ${drift}`).toBeLessThan(450)
    }
  })

  it('high notes come through cleanly too (a straight-line resampler smeared them)', () => {
    const { out } = run(0.0007, 30, 12000)
    expect(thdN(out.subarray(48000 * 10, 48000 * 10 + 65536))).toBeLessThan(-60)
  })

  it('the speed correction stays tiny and changes slowly', () => {
    let now = 0
    const pump = new PcmPump(() => now)
    let produced = 0, maxStep = 0, last = 1, maxDev = 0
    for (now = 0; now < 120_000; now += 20) {
      const due = Math.floor(now * 1.001 * 48) - produced
      if (due > 0) { pump.push(new Float32Array(due * 2)); produced += due }
      pump.pull()
      maxStep = Math.max(maxStep, Math.abs(pump.speed - last)); last = pump.speed
      maxDev = Math.max(maxDev, Math.abs(pump.speed - 1))
    }
    expect(maxDev).toBeLessThanOrEqual(0.002 + 1e-9)
    expect(maxStep).toBeLessThanOrEqual(0.001 * 0.02 + 1e-9) // at most 0.1% a second
    expect(pump.drops).toBe(0)
  })

  it('the interpolator has unity gain at every fractional position', () => {
    for (let ph = 0; ph <= 512; ph += 37) {
      let s = 0
      for (let k = 0; k < 16; k++) s += SINC_TABLE[ph * 16 + k]
      expect(Math.abs(s - 1)).toBeLessThan(1e-6)
    }
  })

  it('the audience screen\'s report time is kept, and a seek or a new file forgets it', () => {
    const loaded = reduceMedia(initialMedia, { type: 'load', asset: { id: 3, kind: 'video', title: 'V' }, autoplay: true })
    expect(loaded.positionAt).toBeUndefined()
    expect(browserMediaOf(loaded)?.at).toBe(0) // not known: the stream copy runs on its own
    const reported = applyReport(loaded, { positionMs: 5000, durationMs: 60000, status: 'playing', error: null }, 1_000_000)
    expect(reported.positionAt).toBe(1_000_000)
    expect(browserMediaOf(reported)?.at).toBe(1_000_000) // the time it was measured, not the time it was sent
    const seeked = reduceMedia(reported, { type: 'seek', ms: 20000 })
    expect(seeked.positionAt).toBeUndefined()
    expect(reduceMedia(reported, { type: 'load', asset: { id: 4, kind: 'video', title: 'W' }, autoplay: true }).positionAt).toBeUndefined()
  })

  it('the stream page never changes the video speed and only follows a recent report', () => {
    const src = readFileSync('src/main/web/pages.ts', 'utf8')
    expect(src).not.toMatch(/playbackRate=Math\.abs\(d\)/)
    expect(src).not.toContain('0.96:1.04')
    expect(src).toContain('if(fgVid.playbackRate!==1)fgVid.playbackRate=1;')
    expect(src).toContain('if(age<0||age>3000)return null;')
    expect(src).toContain('if(Math.abs(d)>1.5){fgSeekAt=t;fadeSeek(fgVid,r)}')
    expect(src).toContain('t-fgSeekAt>15000')
  })

  it('the sound is taken on the audio thread (AudioWorklet), with the old processor only as a fallback', () => {
    const src = readFileSync('src/main/web/pages.ts', 'utf8')
    expect(src).toContain("actx.audioWorklet.addModule('/output/sound-tap.js?'+cred)")
    expect(src).toContain('.catch(oldTap)')
    expect(SOUND_TAP_PATH).toBe('/output/sound-tap.js')
    expect(SOUND_TAP_JS).toContain("registerProcessor('cuedeck-tap'")
    expect(SOUND_TAP_JS).toContain('this.port.postMessage(this.buf,[this.buf.buffer])')
    // The policy names this one file on this server, and nothing for a Host that is not a plain address.
    expect(soundTapSource('127.0.0.1:52345')).toBe('127.0.0.1:52345/output/sound-tap.js')
    expect(soundTapSource('studio-pc.local')).toBe('studio-pc.local/output/sound-tap.js')
    expect(soundTapSource('[::1]:8080')).toBe('')
    expect(soundTapSource("evil; script-src *")).toBe('')
    expect(soundTapSource(undefined)).toBe('')
    const server = readFileSync('src/main/webServer.ts', 'utf8')
    expect(server).toContain("outputPage(nonce), 'https', phone, soundTapSource(req.headers.host)")
  })
})

class FakeChild extends EventEmitter {
  stderr = new EventEmitter()
  stdin = { write: () => true, end: () => {}, once: () => {}, on: () => {} }
  kill() { return true }
}

describe('Round 118: picture and sound line up in recordings', () => {
  it('the line-up gives the moment the page played the first sound sample, and moves only for a real change', () => {
    const l = new PictureSoundLineUp(25)
    expect(l.next(-1, 200, 0)).toBeNull() // no sound yet
    expect(l.next(10_000, 200, 10_000)).toBe(10_000 - 200 - 25)
    for (let i = 0; i < 50; i++) expect(l.next(10_000, 205, 10_040 + i * 40)).toBeNull() // a few ms: left alone
    let moved: number | null = null
    for (let i = 0; i < 200 && moved === null; i++) moved = l.next(10_000, 260, 12_100 + i * 40)
    expect(moved).not.toBeNull()
    expect(moved!).toBeLessThan(10_000 - 200 - 25 - 15)
  })

  it('the recorder tells its picture clock when the sound began, minus the sound waiting', () => {
    vi.useFakeTimers()
    try {
      const aligned: number[] = []
      let timing: { startedAt: number; bufferedMs: number; pieceFrames: number } | null = null
      const logs: string[] = []
      const d: RecordDeps = {
        settings: () => DEFAULT_RECORD, audioDevice: () => '', ffmpegPath: () => '', platform: 'win32', findFfmpeg: () => 'ffmpeg',
        folder: () => 'D:\\Rec', ensureFolder: () => {}, freeBytes: () => 50 * 1024 ** 3, exists: () => false, joinPath: (f, n) => `${f}\\${n}`,
        spawn: () => new FakeChild() as unknown as ChildLike,
        startCapture: () => ({ stop: () => {} }),
        appAudio: { port: () => 4321, push: () => {}, timing: () => timing },
        emit: () => {}, schedule: () => 0, cancel: () => {}, log: (_l, m) => logs.push(m),
        pacer: () => ({ push() {}, start() {}, stop() {}, running: true, sent: 0, skipped: 0, align: (o: number) => aligned.push(o) }) as never
      }
      const c = new RecordController(d)
      c.start()
      vi.advanceTimersByTime(200)
      expect(aligned).toHaveLength(0) // ffmpeg has not connected for the sound yet
      const start = Date.now()
      timing = { startedAt: start, bufferedMs: 200, pieceFrames: 1024 }
      vi.advanceTimersByTime(100)
      expect(aligned).toHaveLength(1)
      // In the picture clock's time base (performance.now): the sound's start, 200 ms waiting and the page's delay earlier.
      const expected = performance.now() - (Date.now() - (start - 200 - PAGE_SOUND_DELAY_MS))
      expect(Math.abs(aligned[0] - expected)).toBeLessThan(60)
      expect(logs.some((m) => m.startsWith('Recording picture lined up with its sound'))).toBe(true)
      c.stop()
      const n = aligned.length
      vi.advanceTimersByTime(2000)
      expect(aligned).toHaveLength(n)
    } finally { vi.useRealTimers() }
  })

  it('the page delay follows the sound tap the page uses', () => {
    expect(pageSoundDelayMs(1024)).toBe(PAGE_SOUND_DELAY_MS)
    expect(pageSoundDelayMs(0)).toBe(PAGE_SOUND_DELAY_MS) // not known yet: the page normally uses the audio thread
    expect(pageSoundDelayMs(2048)).toBe(85)
    const p = new PcmPump(() => 0)
    p.push(new Float32Array(2048)); p.push(new Float32Array(4096))
    expect(p.pieceFrames).toBe(1024)
  })

  it('the pump starts with the full amount waiting, so it does not play slow at the start to build it up', () => {
    let now = 0
    const p = new PcmPump(() => now)
    const speeds: number[] = []
    let produced = 0
    for (now = 0; now < 30_000; now += 20) {
      const due = Math.floor(now * 48) - produced
      if (due > 0) { p.push(new Float32Array(due * 2)); produced += due }
      p.pull(); speeds.push(p.speed)
    }
    expect(Math.max(...speeds.map((v) => Math.abs(v - 1)))).toBe(0) // same clocks: never a correction
    expect(p.bufferedMs).toBeGreaterThan(170); expect(p.bufferedMs).toBeLessThan(230)
  })
})
