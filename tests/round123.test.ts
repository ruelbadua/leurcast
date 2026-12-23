import { describe, expect, it } from 'vitest'
import { PcmPump, PUMP_FRAME_BYTES, APP_AUDIO_RATE } from '../src/shared/appAudio'
import { audioPlan, LIMITER_FILTER } from '../src/shared/streamMix'
import { buildRecordArgs, DEFAULT_RECORD } from '../src/shared/record'
import { buildEncoderArgs, DEFAULT_STREAM } from '../src/shared/stream'
import { outputPage, SOUND_TAP_JS } from '../src/main/web/pages'
import { PAGE_SOUND_DELAY_MS, WORKLET_PIECE, WORKLET_SOUND_DELAY_MS } from '../src/main/streamController'

// Round 123 (user: "a recurring crumpling or crinkling-paper-like sound", "audio distortion", the camera missing from the stream).

function tone(frames: number, amp: number, f = 1000, ph0 = 0): Float32Array {
  const a = new Float32Array(frames * 2)
  for (let i = 0; i < frames; i++) { const v = amp * Math.sin(ph0 + (2 * Math.PI * f * i) / APP_AUDIO_RATE); a[i * 2] = v; a[i * 2 + 1] = v }
  return a
}

describe('round 123: the pump hands ffmpeg 32-bit float sound', () => {
  it('8 bytes a frame, and sound louder than full scale is not cut off (the limiter in ffmpeg handles it)', () => {
    expect(PUMP_FRAME_BYTES).toBe(8)
    let t = 0
    const p = new PcmPump(() => t, () => t)
    p.pull()
    for (let k = 0; k < 20; k++) p.push(tone(4800, 1.5)) // 2 s of a tone 3.5 dB over full scale
    let peak = 0
    for (let k = 0; k < 40; k++) {
      t += 20
      const b = p.pull()
      expect(b.length % 8).toBe(0)
      for (let i = 0; i < b.length; i += 4) peak = Math.max(peak, Math.abs(b.readFloatLE(i)))
    }
    expect(peak).toBeGreaterThan(1.2) // s16 used to clip this at 1.0: the distortion in the user's recording
    expect(peak).toBeLessThan(1.51)
  })
  it('a broken value (Infinity, NaN) never reaches ffmpeg', () => {
    let t = 0
    const p = new PcmPump(() => t, () => t)
    p.pull()
    const a = tone(48000, 0.5); a[5000] = Infinity; a[6001] = NaN
    p.push(a)
    let bad = 0
    for (let k = 0; k < 40; k++) { t += 20; const b = p.pull(); for (let i = 0; i < b.length; i += 4) { const v = b.readFloatLE(i); if (!Number.isFinite(v) || Math.abs(v) > 8) bad++ } }
    expect(bad).toBe(0)
  })
  it('after a long pause it makes at most a second of sound at once (the "Array buffer allocation failed" crash)', () => {
    let t = 0
    const p = new PcmPump(() => t, () => t)
    p.pull()
    t += 3 * 3600_000 // three hours "due"
    const b = p.pull()
    expect(b.length).toBeLessThanOrEqual(APP_AUDIO_RATE * PUMP_FRAME_BYTES)
    t += 20
    expect(p.pull().length).toBeLessThan(APP_AUDIO_RATE * PUMP_FRAME_BYTES * 0.05) // and then goes on at the normal pace
  })
  it('startedAt is wall-clock time, while the pace comes from the monotonic clock', () => {
    let t = 10, w = 1_800_000_000_000
    const p = new PcmPump(() => t, () => w)
    p.pull(); t += 1000; w += 5000 // the wall clock jumps (time sync); the pump is not thrown off
    expect(p.startedAt).toBe(1_800_000_000_000)
    expect(p.pull().length).toBe(APP_AUDIO_RATE * PUMP_FRAME_BYTES) // exactly one second of sound for one second
  })
})

describe('round 123: the limiter', () => {
  it('sits at -2 dBFS (room for the AAC encoder\'s overshoot) and is on the page\'s sound alone too', () => {
    expect(LIMITER_FILTER).toContain('limit=0.794')
    expect(audioPlan({ device: false, page: true, micGain: 1 }).filter).toMatch(/^\[1:a\]alimiter=limit=0\.794:/)
    expect(audioPlan({ device: false, page: false, micGain: 1, meter: false }).filter).toBe('[1:a]anull[aout]') // silence: nothing to limit
  })
  it('the stream and the recording read the app sound as f32le', () => {
    const s = buildEncoderArgs({ ...DEFAULT_STREAM, audioDevice: '' }, 'linux', { appAudioPort: 4000 })
    expect(s.slice(s.indexOf('tcp://127.0.0.1:4000') - 9, s.indexOf('tcp://127.0.0.1:4000'))).toContain('f32le')
    const r = buildRecordArgs(DEFAULT_RECORD, '', 'linux', 'x.mkv', { appAudioPort: 4000 })
    expect(r.slice(r.indexOf('tcp://127.0.0.1:4000') - 9, r.indexOf('tcp://127.0.0.1:4000'))).toContain('f32le')
    expect(r[r.indexOf('-filter_complex') + 1]).toContain('alimiter=limit=0.794')
  })
})

describe('round 123: the stream page', () => {
  it('takes its sound with an audio worklet served from its own address, 1024 frames a piece', () => {
    const page = outputPage('N')
    expect(page).toContain("audioWorklet.addModule('/output/sound-tap.js')")
    expect(page).toContain('createScriptProcessor') // the fallback where a worklet cannot start
    expect(SOUND_TAP_JS).toContain("registerProcessor('leurcast-tap'")
    expect(SOUND_TAP_JS).toContain(`new Float32Array(${WORKLET_PIECE * 2})`)
    expect(WORKLET_SOUND_DELAY_MS).toBeLessThan(PAGE_SOUND_DELAY_MS)
  })
  it('never changes the video\'s playback rate in the stream (the time-stretch was the crinkle)', () => {
    const page = outputPage('N')
    expect(page).toContain('if(lead2.playbackRate!==1)lead2.playbackRate=1;')
    expect(page).toContain('var lead2=fgAud||fgVid;')
  })
  it('finds the camera by its name when the saved id does not fit, and keeps the camera above the video', () => {
    const page = outputPage('N')
    expect(page).toContain('function camFind(')
    expect(page).toContain('<div id="stage"><div id="slides"></div><div id="fg"></div><div id="cam"></div><div id="cam2"></div></div>') // Round 152: the second camera after the first
    expect(page).toContain('[slidesEl,fgEl,camEl]')
  })
})
