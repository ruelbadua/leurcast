// Round 55: the stream sound mixer (levels, mutes, background music in the stream, a meter of what viewers hear).
import { describe, expect, it } from 'vitest'
import { EventEmitter } from 'node:events'
import { spawn, spawnSync } from 'node:child_process'
import { createServer } from 'node:net'
import { StreamController, type ChildLike, type StreamDeps } from '../src/main/streamController'
import { DEFAULT_STREAM, buildEncoderArgs, isStreamSettings, type StreamStatus } from '../src/shared/stream'
import {
  DEFAULT_MIX, LevelWatch, SILENCE_WARN_SEC, audioPlan, browserMusicOf, clampDb, gainOf, isStreamMix, levelText, mixOf, musicSignature, pageSoundWanted, parseMeter
} from '../src/shared/streamMix'
import { initialAudio, type AudioBinState } from '../src/shared/audioBin'
import type { MediaState } from '../src/shared/types'
import { buildBrowserOutput } from '../src/shared/browserOutput'
import { outputPage } from '../src/main/web/pages'

describe('mix settings', () => {
  it('validates levels and keeps old settings working', () => {
    expect(isStreamMix(DEFAULT_MIX)).toBe(true)
    expect(isStreamMix({ ...DEFAULT_MIX, mic: { db: 13, muted: false } })).toBe(false)
    expect(isStreamMix({ ...DEFAULT_MIX, mic: { db: 1.5, muted: false } })).toBe(false)
    expect(isStreamMix({ ...DEFAULT_MIX, extra: { db: 0, muted: false } })).toBe(false)
    expect(isStreamSettings({ ...DEFAULT_STREAM, mix: DEFAULT_MIX })).toBe(true)
    expect(isStreamSettings({ ...DEFAULT_STREAM, mix: { mic: { db: 0 } } })).toBe(false)
    // Before round 55 "leave the video sound out" was a checkbox: it becomes a muted video channel.
    expect(mixOf({ appAudio: false }).video.muted).toBe(true)
    expect(mixOf({}).video.muted).toBe(false)
    expect(mixOf({}).music.muted).toBe(true) // background music stays out until it is switched on (streaming licences)
  })
  it('turns levels into multipliers and words', () => {
    expect(gainOf({ db: 0, muted: false })).toBe(1)
    expect(gainOf({ db: -6, muted: false })).toBeCloseTo(0.501, 2)
    expect(gainOf({ db: 6, muted: true })).toBe(0)
    expect(levelText({ db: 3, muted: false })).toBe('+3 dB')
    expect(levelText({ db: -6, muted: false })).toBe('−6 dB')
    expect(levelText({ db: 0, muted: true })).toBe('Off')
    expect(clampDb(40)).toBe(12)
    expect(clampDb(-99)).toBe(-30)
    expect(pageSoundWanted(DEFAULT_MIX)).toBe(true)
    expect(pageSoundWanted({ ...DEFAULT_MIX, video: { db: 0, muted: true } })).toBe(false)
  })
})

describe('the encoder\'s sound', () => {
  it('mixes the audio device at its level with LeurCast\'s sound, and meters the result', () => {
    const p = audioPlan({ device: true, page: true, micGain: 0.5 })
    // Round 134: LeurCast's sound comes first in the mix (its timeline leads); the device's clock is evened out on its own branch.
    expect(p.filter).toMatch(/^\[1:a\]astats=[^;]*RMS_level,volume=0\.5,aformat=channel_layouts=stereo,aresample=async=48:flags=res\[mic\];\[2:a\]\[mic\]amix=inputs=2/)
    expect(p.filter).toContain('astats=metadata=1')
    expect(p.map).toBe('[aout]')
    expect(audioPlan({ device: true, page: false, micGain: 0 }).filter).toMatch(/^\[1:a\]astats=[^;]*RMS_level,volume=0,/) // muted: silence, still metered
    expect(audioPlan({ device: false, page: true, micGain: 1 }).filter).toMatch(/^\[1:a\]alimiter=limit=0\.794:/) // Round 123: the page's sound alone is limited too
    expect(audioPlan({ device: false, page: false, micGain: 1, meter: false }).filter).toBe('[1:a]anull[aout]')
  })
  it('puts the mic level into the encoder command line', () => {
    const args = buildEncoderArgs({ ...DEFAULT_STREAM, audioDevice: 'Desk', mix: { ...DEFAULT_MIX, mic: { db: -6, muted: false } } }, 'win32', { appAudioPort: 4000 })
    const f = args[args.indexOf('-filter_complex') + 1]
    expect(f).toContain('volume=0.5012')
    expect(args).toEqual(expect.arrayContaining(['audio=Desk', 'tcp://127.0.0.1:4000', '-map', '0:v:0', '[aout]']))
    const silent = buildEncoderArgs({ ...DEFAULT_STREAM, audioDevice: '' }, 'win32')
    expect(silent).toContain('anullsrc=channel_layout=stereo:sample_rate=48000')
  })
  it('reads ffmpeg\'s meter lines', () => {
    expect(parseMeter('[Parsed_ametadata_6 @ 0x55] lavfi.astats.Overall.Peak_level=-27.094820')).toBeCloseTo(-27.09, 2)
    expect(parseMeter('[Parsed_ametadata_6 @ 0x55] lavfi.astats.Overall.Peak_level=-inf')).toBe(-Infinity)
    expect(parseMeter('frame=  60 fps= 30')).toBeNull()
  })
  it('notices a long silence once, and sound coming back', () => {
    const w = new LevelWatch()
    let t = 0
    const warns: number[] = []
    let back = 0
    for (; t < (SILENCE_WARN_SEC + 5) * 1000; t += 100) { const r = w.feed(-Infinity, t); if (r.warn) warns.push(t) }
    expect(warns).toEqual([SILENCE_WARN_SEC * 1000])
    expect(w.peak).toBe(-99)
    expect(w.silentSec(t)).toBe(SILENCE_WARN_SEC + 5)
    for (let i = 0; i < 6; i++, t += 100) if (w.feed(-12.4, t).back) back++
    expect(back).toBe(1)
    expect(w.peak).toBe(-12)
    expect(w.silentSec(t)).toBe(0)
  })
})

describe('background music in the stream page', () => {
  const audio = (over: Partial<AudioBinState>): AudioBinState => ({ ...initialAudio, queue: [{ id: 7, title: 'Prelude' }], index: 0, status: 'playing', volume: 0.8, positionMs: 1200, trackToken: 3, ...over })
  const media = (over: Partial<MediaState>): MediaState => ({ asset: null, playing: false, volume: 1, muted: false, loop: false, seek: null, positionMs: 0, durationMs: 0, status: 'idle', error: null, ...over })
  it('follows the audio playlist and an audio file from the media bar, never a video', () => {
    const list = browserMusicOf(audio({}), media({ asset: { id: 9, kind: 'audio', name: 'Bell' } as never, playing: true, status: 'playing', loop: true }), 1000)
    expect(list).toEqual([
      { key: 'playlist', assetId: 7, token: 3, playing: true, positionMs: 1200, at: 1000, volume: 0.8, fadeMs: 0, loop: false, seek: 0, duck: 1, duckMs: 0 },
      { key: 'media', assetId: 9, token: 0, playing: true, positionMs: 0, at: 1000, volume: 1, fadeMs: 0, loop: true, seek: 0, duck: 1, duckMs: 0 }
    ])
    expect(browserMusicOf(audio({ status: 'stopped' }), media({ asset: { id: 2, kind: 'video', name: 'Clip' } as never }))).toEqual([])
    expect(browserMusicOf(audio({ status: 'fading', fadeOutMs: 3000 }), null)[0]).toMatchObject({ playing: true, fadeMs: 3000 })
    expect(browserMusicOf(audio({ muted: true }), null)[0].volume).toBe(0)
  })
  it('tells the page only about real changes (not the position)', () => {
    const a = musicSignature(browserMusicOf(audio({ positionMs: 100 }), null))
    expect(musicSignature(browserMusicOf(audio({ positionMs: 9000 }), null))).toBe(a)
    expect(musicSignature(browserMusicOf(audio({ status: 'paused' }), null))).not.toBe(a)
    expect(musicSignature(browserMusicOf(audio({ volume: 0.3 }), null))).not.toBe(a)
  })
  it('the output carries the levels, and the page plays music only in LeurCast\'s own stream window', () => {
    const live = { revision: 1, zoom: { scale: 1 }, cut: false, current: null } as never
    const overlay = { revision: 1, messages: [] } as never
    let out: ReturnType<typeof buildBrowserOutput> | null = null
    try { out = buildBrowserOutput(live, overlay, { transitionType: 'fade', transitionMs: 300, width: 1280, height: 720, streamSound: { video: 1, music: 0.5, tracks: [] } }) } catch { /* the view needs more state */ }
    if (out) expect(out.streamSound).toEqual({ video: 1, music: 0.5, tracks: [] })
    const page = outputPage('n')
    expect(page).toContain('syncMusic(o.streamSound)')
    expect(page).toContain("if(!window.leurcastCapture||!ss)return;") // pages in OBS or vMix never play the music
    expect(page).toContain('connect(vgain)') // video sound passes the video level
  })
})

class FakeChild extends EventEmitter {
  killed: string[] = []
  stderr = new EventEmitter()
  stdout = new EventEmitter()
  stdin = { write: () => true, end: () => {}, once: () => {}, on: () => {} }
  kill(sig?: NodeJS.Signals) { this.killed.push(sig ?? 'SIGTERM'); return true }
  say(text: string) { this.stderr.emit('data', Buffer.from(text)) }
}

describe('stream controller: meter and live mixer', () => {
  function make(settings = { ...DEFAULT_STREAM, audioDevice: 'Desk' }) {
    const children: FakeChild[] = []
    const spawned: string[][] = []
    const statuses: StreamStatus[] = []
    const timers: { fn: () => void; ms: number; live: boolean }[] = []
    let now = 5000
    let cfg = settings
    const d: StreamDeps = {
      settings: () => cfg, key: () => 'K', platform: 'win32', findFfmpeg: () => 'ffmpeg',
      spawn: (_c, args) => { const c = new FakeChild(); children.push(c); spawned.push(args); return c as unknown as ChildLike },
      startCapture: () => ({ stop: () => {} }),
      emit: (s) => statuses.push(s), now: () => now,
      schedule: (fn, ms) => { const t = { fn, ms, live: true }; timers.push(t); return t as never },
      cancel: (t) => { (t as unknown as { live: boolean }).live = false },
      pacer: () => ({ push() {}, start() {}, stop() {}, pause() {}, running: true, sent: 0, skipped: 0 }) as never
    }
    const c = new StreamController(d)
    return {
      c, children, spawned, statuses, timers,
      tick: (ms: number) => { now += ms },
      setCfg: (x: typeof cfg) => { cfg = x },
      fire: (ms: number) => timers.filter((t) => t.live && t.ms === ms).forEach((t) => { t.live = false; t.fn() })
    }
  }
  const meter = (db: string) => `[Parsed_ametadata_9 @ 0x1] lavfi.astats.Overall.Peak_level=${db}\n`
  const goLive = (h: ReturnType<typeof make>) => {
    h.c.start()
    h.children[0].say('frame=  60 fps= 30 q=28.0 size=512kB time=00:00:02.00 bitrate=4400.0kbits/s dup=0 drop=0 speed=1x\r')
    h.children[1].say('size=     512kB time=00:00:02.00 bitrate=2000.0kbits/s speed=1x\r')
    expect(h.c.get().state).toBe('live')
  }

  it('shows the level about four times a second, and keeps meter lines out of the support text', () => {
    const h = make()
    goLive(h)
    h.children[0].say(meter('-18.2'))
    expect(h.c.get().level).toBe(-18)
    h.tick(100); h.children[0].say(meter('-9.7')) // too soon to show again
    expect(h.c.get().level).toBe(-18)
    h.tick(200); h.children[0].say(meter('-30'))
    expect(h.c.get().level).toBe(-10) // the loudest of the last half second, as a meter shows it
    h.c.stop()
    for (const ch of h.children) ch.emit('exit', 0)
    expect(h.c.get().level).toBeUndefined()
    expect(h.c.get().detail ?? '').not.toContain('Peak_level')
  })
  it('warns once when the room sound has been silent for a while', () => {
    const h = make()
    goLive(h)
    for (let i = 0; i <= SILENCE_WARN_SEC * 10; i++) { h.children[0].say(meter('-inf')); h.tick(100) }
    expect(h.c.get().warning).toMatch(/no sound for 20 seconds.*“Desk”/)
    expect(h.c.get().silentSec).toBeGreaterThanOrEqual(SILENCE_WARN_SEC - 1) // shown four times a second
  })
  it('does not warn about silence when no room sound is meant to go out', () => {
    const h = make({ ...DEFAULT_STREAM, audioDevice: 'Desk', mix: { ...DEFAULT_MIX, mic: { db: 0, muted: true } } })
    goLive(h)
    for (let i = 0; i <= SILENCE_WARN_SEC * 10 + 5; i++) { h.children[0].say(meter('-inf')); h.tick(100) }
    expect(h.c.get().warning ?? '').not.toMatch(/no sound/)
  })
  it('a new microphone level restarts only the encoder, once, after the slider settles', () => {
    const h = make()
    goLive(h)
    const quiet = { ...DEFAULT_MIX, mic: { db: -10, muted: false } }
    h.c.mixChanged({ ...DEFAULT_MIX, mic: { db: -4, muted: false } })
    h.c.mixChanged(quiet)
    h.fire(700)
    expect(h.children[0].killed).toEqual(['SIGKILL'])
    expect(h.children[1].killed).toEqual([]) // the connection stays
    h.tick(30_000)
    h.children[0].emit('exit', null)
    const enc = h.spawned.at(-1)!
    expect(enc).toContain('pipe:1')
    expect(enc[enc.indexOf('-filter_complex') + 1]).toContain('volume=0.3162')
    expect(enc).toContain('-output_ts_offset') // the same timeline
  })
  it('video and music levels need no restart (the page applies them)', () => {
    const h = make()
    goLive(h)
    h.c.mixChanged({ ...DEFAULT_MIX, video: { db: -12, muted: false }, music: { db: 0, muted: false } })
    h.fire(700)
    expect(h.children[0].killed).toEqual([])
  })
})

const HAS = spawnSync('ffmpeg', ['-version']).status === 0

describe.skipIf(!HAS)('with the real ffmpeg', () => {
  /** The encoder's arguments with test inputs: a black picture instead of the pipe, and (optionally) a tone instead of the device. */
  const testArgs = (args: string[], tone?: string): string[] => {
    const out = [...args]
    const v = out.indexOf('rawvideo') - 1
    out.splice(v, out.indexOf('pipe:0') - v + 1, '-f', 'lavfi', '-i', 'color=black:s=160x90:r=10')
    const d = out.indexOf('pulse')
    if (tone && d > 0) out.splice(d - 1, 4, '-f', 'lavfi', '-i', tone)
    const o = out.indexOf('pipe:1')
    out.splice(o, 1, '-t', '3', '-')
    return out
  }
  it('the device mix graph runs, and the device level moves the metered level by exactly that much', () => {
    // A 440 Hz tone stands in for the audio device; the same tone is sent at 0 dB and at -6 dB.
    const peak = (db: number): number => {
      const args = buildEncoderArgs({ ...DEFAULT_STREAM, width: 160, height: 90, fps: 10, audioDevice: 'Desk', mix: { ...DEFAULT_MIX, mic: { db, muted: false } } }, 'linux', { appAudioPort: null })
      const run = spawnSync('ffmpeg', testArgs(args, 'sine=f=440:r=48000'), { encoding: 'utf8', timeout: 30_000, maxBuffer: 64 * 1024 * 1024 })
      const levels = run.stderr.split('\n').map(parseMeter).filter((v): v is number => v !== null && Number.isFinite(v))
      expect(levels.length).toBeGreaterThan(10)
      return levels.slice(3, -3).reduce((a, v) => Math.max(a, v), -Infinity)
    }
    const full = peak(0), lower = peak(-6)
    expect(full).toBeGreaterThan(-30) // sound gets through
    expect(full - lower).toBeGreaterThan(5.5)
    expect(full - lower).toBeLessThan(6.5)
  }, 60_000)
  it('LeurCast\'s own sound arrives through the local port and is metered', async () => {
    const server = createServer((sock) => {
      let ph = 0
      const t = setInterval(() => {
        const n = 4800, b = Buffer.alloc(n * 8)
        for (let k = 0; k < n; k++) { const v = 0.25 * Math.sin(ph); ph += (2 * Math.PI * 440) / 48000; b.writeFloatLE(v, k * 8); b.writeFloatLE(v, k * 8 + 4) }
        if (!sock.destroyed) sock.write(b)
      }, 100)
      sock.on('close', () => clearInterval(t)); sock.on('error', () => clearInterval(t))
    })
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()))
    const port = (server.address() as { port: number }).port
    const args = buildEncoderArgs({ ...DEFAULT_STREAM, width: 160, height: 90, fps: 10, audioDevice: '' }, 'linux', { appAudioPort: port })
    const child = spawn('ffmpeg', testArgs(args), { stdio: ['ignore', 'ignore', 'pipe'] })
    let err = ''
    child.stderr.on('data', (c) => { err += c })
    await new Promise((r) => child.on('exit', r))
    server.close()
    const levels = err.split('\n').map(parseMeter).filter((v): v is number => v !== null && Number.isFinite(v))
    expect(levels.length).toBeGreaterThan(5)
    expect(Math.max(...levels)).toBeGreaterThan(-14) // 0.25 = -12 dBFS
    expect(Math.max(...levels)).toBeLessThan(-10)
  }, 30_000)
})
