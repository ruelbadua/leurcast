import { describe, expect, it } from 'vitest'
import { DEFAULT_CAMERA, cameraBusyNotice, cameraChanges, cameraOutputs, withLayout, layoutShort, type CameraSettings } from '../src/shared/camera'
import { FrameClock } from '../src/shared/stream'

describe('Round 140: the frame clock no longer shifts its timeline for the feed', () => {
  it('Round 139\'s shift is gone: the clock has no forgive switch', () => {
    const c = new FrameClock(30, () => true) as unknown as Record<string, unknown>
    expect('forgive' in c).toBe(false)
    expect('shift' in c).toBe(false)
  })
})

describe('Round 140: the Camera on bar shows both outputs', () => {
  const both = (screen: CameraSettings['screen']['layout'], stream: CameraSettings['stream']['layout']): CameraSettings =>
    withLayout(withLayout({ ...DEFAULT_CAMERA, deviceLabel: 'HP 5MP Camera' }, 'screen', screen), 'stream', stream)

  it('a projector camera left on is reported even when the stream shows slides', () => {
    const o = cameraOutputs(both('full', 'off'))
    expect(o).toEqual({ screen: 'full', stream: 'off', screenCamera: true, streamCamera: false })
    expect(layoutShort(o.screen)).toBe('Camera')
    expect(layoutShort(o.stream)).toBe('Slides')
  })

  it('"Slides" for one output turns its camera off and leaves the other alone', () => {
    const c = withLayout(both('pip', 'pip'), 'screen', 'off')
    expect(cameraOutputs(c)).toMatchObject({ screenCamera: false, streamCamera: true, stream: 'pip' })
  })

  it('each change of a layout is one log line naming the output', () => {
    const a = both('off', 'pip')
    expect(cameraChanges(a, withLayout(a, 'both', 'full'))).toEqual([
      'Camera: the projector (audience screen) now shows "Camera only" (was "Slides only (no camera)")',
      'Camera: the stream, the feed for OBS and vMix and the recording now show "Camera only" (was "Camera in a corner over the slides")'
    ])
    expect(cameraChanges(a, { ...a })).toEqual([])
    expect(cameraChanges(null, a)).toEqual([])
  })
})

describe('Round 140: the operator hears when another program holds the camera', () => {
  it('the user\'s log line becomes a notice naming the camera and what to do', () => {
    const line = 'The stream could not open the camera HP 5MP Camera (04f2:b7e9): NotReadableError Device in use (the slides fill the picture; trying again in 5 s)'
    const n = cameraBusyNotice(line)
    expect(n).toContain('HP 5MP Camera (04f2:b7e9) is in use by another program')
    expect(n).toContain('OBS')
  })
  it('other camera lines (no permission, not found, opened) give no notice', () => {
    expect(cameraBusyNotice('The stream could not open the camera X: NotAllowedError Permission denied (…)')).toBeNull()
    expect(cameraBusyNotice('The stream could not open the camera X: NotFoundError Requested device not found (…)')).toBeNull()
    expect(cameraBusyNotice('Stream camera opened: X 1280x720')).toBeNull()
  })
})
