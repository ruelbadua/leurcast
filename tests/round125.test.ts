import { describe, expect, it } from 'vitest'
import { DEVICE_CLOCK_FILTER, LIMITER_FILTER, audioPlan } from '../src/shared/streamMix'
import { buildEncoderArgs, DEFAULT_STREAM } from '../src/shared/stream'

// Round 125: the sound on YouTube crinkled while the recording of the same stream was clean. An audio device stamps its sound
// with the computer's clock, so the AAC frames' timestamps were uneven; YouTube places frames by timestamp, a player plays them in order.
describe('Round 125: even sound timestamps from an audio device', () => {
  it('evens out the device sound (alone or mixed) before the limiter, with gentle clock following', () => {
    expect(DEVICE_CLOCK_FILTER).toBe('aresample=async=48:flags=res')
    const mixed = audioPlan({ device: true, page: true, micGain: 1 }).filter!
    // Round 134: mixed, the device's clock is evened out on the device's own branch (LeurCast's sound leads the mix's timeline).
    expect(mixed).toContain(`stereo,${DEVICE_CLOCK_FILTER}[mic];[2:a][mic]amix=inputs=2:duration=first:dropout_transition=0,volume=2,${LIMITER_FILTER}`)
    const alone = audioPlan({ device: true, page: false, micGain: 0.5 }).filter!
    expect(alone).toMatch(/^\[1:a\]astats=[^;]*RMS_level,volume=0\.5,aformat=channel_layouts=stereo,aresample=async=48:flags=res,alimiter=/)
    expect(audioPlan({ device: true, page: false, micGain: 1, limiter: false }).filter).toContain(`stereo,${DEVICE_CLOCK_FILTER},asetnsamples`)
  })

  it('leaves the page-only and silent paths as they were (their timestamps already count samples)', () => {
    expect(audioPlan({ device: false, page: true, micGain: 1 }).filter).not.toContain('aresample')
    expect(audioPlan({ device: false, page: false, micGain: 1 }).filter).not.toContain('aresample')
  })

  it('reaches the encoder command line only when an audio device is chosen', () => {
    const withDevice = buildEncoderArgs({ ...DEFAULT_STREAM, audioDevice: 'Desk (USB)' }, 'win32', { appAudioPort: 5000 })
    expect(withDevice[withDevice.indexOf('-filter_complex') + 1]).toContain(DEVICE_CLOCK_FILTER)
    const pageOnly = buildEncoderArgs({ ...DEFAULT_STREAM, audioDevice: '' }, 'win32', { appAudioPort: 5000 })
    expect(pageOnly.join(' ')).not.toContain('aresample')
  })
})
