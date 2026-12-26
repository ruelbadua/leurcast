import { describe, expect, it } from 'vitest'
import { EventEmitter } from 'node:events'
import { PcmPump } from '../src/shared/appAudio'
import { LIMITER_FILTER, audioPlan } from '../src/shared/streamMix'
import { DEFAULT_RECORD, buildRecordArgs, type RecordStatus } from '../src/shared/record'
import { RecordController, type RecordDeps } from '../src/main/recordController'
import type { ChildLike } from '../src/main/streamController'

/** A page that delivers sound in uneven bursts (and sometimes stalls), at a clock that runs `drift` faster than the pump's. */
function simulate(drift: number, seconds = 60) {
  let now = 0
  const pump = new PcmPump(() => now)
  let produced = 0, phase = 0, last = 0, clicks = 0, maxBuffered = 0, seed = 7
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
  let nextPush = 0, nextPull = 0, stallUntil = -1
  for (now = 0; now < seconds * 1000; now += 1) {
    if (now >= nextPush) {
      if (now >= stallUntil && rnd() < 0.03) stallUntil = now + 150
      if (now >= stallUntil) {
        const due = Math.floor((now * (1 + drift)) * 48) - produced // samples the page's clock has made by now (catches up after a stall)
        if (due > 0) {
          const a = new Float32Array(due * 2)
          for (let i = 0; i < due; i++) { const v = 0.5 * Math.sin(phase); phase += 2 * Math.PI * 440 / 48000; a[2 * i] = v; a[2 * i + 1] = v }
          pump.push(a); produced += due
        }
      }
      nextPush = now + 10 + Math.floor(rnd() * 30)
    }
    if (now >= nextPull) {
      const b = pump.pull()
      for (let i = 0; i + 3 < b.length; i += 8) { const s = b.readFloatLE(i); if (Math.abs(s - last) > 2500 / 32767) clicks++; last = s }
      maxBuffered = Math.max(maxBuffered, pump.bufferedMs)
      nextPull = now + 20 + Math.floor(rnd() * 16) - 8
    }
  }
  return { clicks, maxBuffered }
}

describe('round 101: clean stream sound (no crackle)', () => {
  it('uneven, stalling page sound at a drifting clock gives no clicks, and the buffer stays bounded', () => {
    for (const drift of [0, 0.0005, -0.0005, 0.002, -0.002]) {
      const r = simulate(drift)
      expect(r.clicks, `drift ${drift}`).toBe(0)
      expect(r.maxBuffered, `drift ${drift}`).toBeLessThan(700)
    }
  })
  it('the mix gets a peak limiter (it can be turned off), and the meter reads after it', () => {
    const p = audioPlan({ device: true, page: true, micGain: 1, limiter: true })
    expect(p.filter).toContain(`volume=2,${LIMITER_FILTER}`) // Round 134: device timestamps are evened out on the device's own branch
    expect(audioPlan({ device: true, page: true, micGain: 1, limiter: false }).filter).not.toContain('alimiter')
    expect(audioPlan({ device: true, page: false, micGain: 1, limiter: true }).filter).toContain('alimiter')
  })
})

describe('round 101: recordings that finish properly', () => {
  const rec = { ...DEFAULT_RECORD, width: 1280, height: 720, fps: 30 }
  it('a steady frame clock (no read-time stamps), constant frame rate, and -shortest so closing the picture ends the file', () => {
    const a = buildRecordArgs(rec, 'Mixer', 'win32', 'x.mkv').join(' ')
    expect(a).not.toContain('use_wallclock_as_timestamps')
    expect(a).toContain('-framerate 30 -i pipe:0')
    expect(a).toContain('-fps_mode cfr')
    expect(a).toContain('-shortest')
    expect(a).toContain('aresample=async=48:flags=res:first_pts=0')
    expect(buildRecordArgs(rec, 'Mixer', 'win32', 'x.mkv', { legacyVsync: true }).join(' ')).toMatch(/-vsync cfr(?!.*fps_mode)/)
  })
  it('LeurCast’s own sound is mixed in when its port is given; without a microphone it is the only sound', () => {
    const both = buildRecordArgs(rec, 'Mixer', 'win32', 'x.mkv', { appAudioPort: 5000 }).join(' ')
    expect(both).toContain('tcp://127.0.0.1:5000')
    expect(both).toContain('amix=inputs=2')
    const only = buildRecordArgs(rec, '', 'win32', 'x.mkv', { appAudioPort: 5000 }).join(' ')
    expect(only).toContain('tcp://127.0.0.1:5000')
    expect(only).not.toContain('anullsrc')
    expect(buildRecordArgs(rec, '', 'win32', 'x.mkv').join(' ')).toContain('anullsrc')
  })
})

class FakeChild extends EventEmitter {
  ended = false; stderr = new EventEmitter()
  stdin = { write: () => true, end: () => { this.ended = true }, once: () => {}, on: () => {} }
  kill() { return true }
}
describe('round 101: the recorder', () => {
  function make() {
    const children: FakeChild[] = []; const spawned: string[][] = []; const statuses: RecordStatus[] = []; const audio: Float32Array[] = []
    let onAudio: ((a: Float32Array) => void) | undefined
    const d: RecordDeps = {
      settings: () => DEFAULT_RECORD, audioDevice: () => '', ffmpegPath: () => '', platform: 'win32', findFfmpeg: () => 'ffmpeg',
      folder: () => 'D:\\Rec', ensureFolder: () => {}, freeBytes: () => 50 * 1024 ** 3, exists: () => false, joinPath: (f, n) => `${f}\\${n}`,
      spawn: (_c, a) => { const c = new FakeChild(); children.push(c); spawned.push(a); return c as unknown as ChildLike },
      startCapture: (_w, _h, _f, _fr, oa) => { onAudio = oa; return { stop: () => {} } },
      appAudio: { port: () => 4321, push: (a) => audio.push(a) },
      emit: (s) => statuses.push(s), schedule: () => 0, cancel: () => {},
      pacer: () => ({ push() {}, start() {}, stop() {}, running: true, sent: 0, skipped: 0 }) as never
    }
    return { c: new RecordController(d), children, spawned, statuses, audio, sound: (a: Float32Array) => onAudio?.(a) }
  }
  it('feeds the page’s sound to the recording', () => {
    const h = make(); h.c.start()
    expect(h.spawned[0].join(' ')).toContain('tcp://127.0.0.1:4321')
    h.sound(new Float32Array(4))
    expect(h.audio).toHaveLength(1)
  })
  it('with an ffmpeg older than 5.1 it records again once with -vsync, to the same file', () => {
    const h = make(); h.c.start()
    h.children[0].stderr.emit('data', Buffer.from("Unrecognized option 'fps_mode'.\nError splitting the argument list: Option not found\n"))
    h.children[0].emit('exit', 1)
    expect(h.spawned).toHaveLength(2)
    expect(h.spawned[1].join(' ')).toContain('-vsync cfr')
    expect(h.spawned[1].at(-1)).toBe(h.spawned[0].at(-1))
    expect(h.c.get().state).not.toBe('error')
    h.children[1].emit('exit', 1) // a second failure is reported, not retried again
    expect(h.spawned).toHaveLength(2)
  })
})

import { editorFor } from '../src/shared/editorRoute'
import { placeSlides } from '../src/shared/songOps'
import { EMBED_REFERER, withEmbedReferer } from '../src/main/frameHeaders'
import type { SongSection } from '../src/shared/types'

describe('round 101: Edit opens the editor that fits the item', () => {
  const slide = (p: object = {}) => ({ type: 'slide' as const, refId: null, missing: false, custom: { title: 'T', text: 'Hello', background: '#000', media: null, ...p } })
  it('countdown, motion loop, song, text slide', () => {
    expect(editorFor(slide({ countdown: { mode: 'duration', durationSec: 300, toTime: '10:00', caption: '' } }))).toBe('countdown')
    expect(editorFor(slide({ text: '', media: { assetId: 0, kind: 'motion', motion: 'aurora', dim: 20, fit: 'cover' } }))).toBe('motion')
    expect(editorFor(slide({ text: '', media: { assetId: 0, kind: 'motion', motion: 'aurora', dim: 20, fit: 'cover' } }), 'background')).toBe('text')
    expect(editorFor(slide({ media: { assetId: 0, kind: 'motion', motion: 'aurora', dim: 20, fit: 'cover' } }))).toBe('text') // words on a loop: a text slide
    expect(editorFor({ type: 'song', refId: 4, missing: false, custom: null })).toBe('song')
    expect(editorFor({ type: 'song', refId: 4, missing: false, custom: null }, 'background')).toBe('songSlide')
    expect(editorFor(slide())).toBe('text')
    expect(editorFor({ type: 'bible', refId: null, missing: false, custom: null })).toBe('bible')
    expect(editorFor({ type: 'song', refId: 4, missing: true, custom: null })).toBe('none')
  })
})

describe('round 101: dragging song slides', () => {
  const s = (id: string): SongSection['slides'][number] => ({ id, body: id, background: null, media: null } as never)
  const song: SongSection[] = [{ id: 'v', kind: 'verse', label: 'Verse', slides: [s('a'), s('b'), s('c')] }, { id: 'c', kind: 'chorus', label: 'Chorus', slides: [s('d')] }]
  const ids = (x: SongSection[]) => x.map((sec) => `${sec.id}:${sec.slides.map((y) => y.id).join('')}`).join(' ')
  it('moves one slide before another, to a section end, or several at once in song order', () => {
    expect(ids(placeSlides(song, ['c'], 'v', 'a'))).toBe('v:cab c:d')
    expect(ids(placeSlides(song, ['a'], 'v', null))).toBe('v:bca c:d')
    expect(ids(placeSlides(song, ['c', 'a'], 'c', 'd'))).toBe('v:b c:acd')
    expect(ids(placeSlides(song, ['d'], 'v', 'b'))).toBe('v:adbc') // the emptied chorus goes, as with the move buttons
  })
  it('dropping picked slides on one of themselves gathers them there; on itself or somewhere unknown changes nothing', () => {
    expect(ids(placeSlides(song, ['a', 'c'], 'v', 'a'))).toBe('v:acb c:d')
    expect(placeSlides(song, ['b'], 'v', 'b')).toBe(song)
    expect(placeSlides(song, ['b'], 'x', null)).toBe(song)
    expect(placeSlides(song, ['zz'], 'v', null)).toBe(song)
  })
})

describe('round 101: YouTube in a frame knows which site it is in', () => {
  it('a frame request with no Referer (the installed app is a file:// page) names LeurCast’s website; an https one is kept', () => {
    expect(withEmbedReferer({ Accept: '*/*' })).toEqual({ Accept: '*/*', Referer: EMBED_REFERER })
    expect(withEmbedReferer({ referer: 'file:///C:/x/index.html' }).Referer).toBe(EMBED_REFERER)
    expect(withEmbedReferer({ Referer: 'http://127.0.0.1:5000/' }).Referer).toBe(EMBED_REFERER)
    const kept = { Referer: 'https://example.org/' }
    expect(withEmbedReferer(kept)).toBe(kept)
  })
})
