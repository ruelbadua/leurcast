import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { wallMarks } from '../src/shared/cameraWall'
import { DEFAULT_CAMERA, type CameraSettings } from '../src/shared/camera'
import { DEFAULT_UI, normalizeUiPrefs } from '../src/shared/uiPrefs'
import { noRoomForBoth } from '../src/renderer/src/operator/design/designUi'

const read = (p: string): string => readFileSync(p, 'utf8')
const cams = (over: Partial<CameraSettings> = {}): CameraSettings => ({
  ...DEFAULT_CAMERA, deviceId: 'a', deviceLabel: 'A',
  sources: [{ id: 'c1', name: 'Pulpit', deviceId: 'a', deviceLabel: 'A', mirror: false }, { id: 'c2', name: 'Band', deviceId: 'b', deviceLabel: 'B', mirror: false }], ...over
})

describe('round 200: live camera pictures in the operator window', () => {
  it('marks the camera that is chosen, on the stream, on the projector', () => {
    const off = cams({ stream: { ...DEFAULT_CAMERA.stream, layout: 'off' }, screen: { ...DEFAULT_CAMERA.screen, layout: 'off' } })
    expect(wallMarks(off, 'c1')).toEqual({ chosen: true, stream: false, screen: false })
    const on = { ...off, stream: { ...off.stream, layout: 'full' as const } }
    expect(wallMarks(on, 'c1')).toEqual({ chosen: true, stream: true, screen: false })
    expect(wallMarks(on, 'c2')).toEqual({ chosen: false, stream: false, screen: false })
    expect(wallMarks(on, 'c9')).toEqual({ chosen: false, stream: false, screen: false })
  })
  it('marks the second camera of the Equal layout too', () => {
    const c = cams({ stream: { ...DEFAULT_CAMERA.stream, layout: 'equal', second: 'c2' } })
    expect(wallMarks(c, 'c2')).toMatchObject({ chosen: false, stream: true })
  })
  it('opens no camera until the operator asks for the pictures, and remembers the choice', () => {
    expect(DEFAULT_UI.cameraPictures).toBe(false)
    expect(normalizeUiPrefs({ cameraPictures: true }).cameraPictures).toBe(true)
    expect(normalizeUiPrefs({ cameraPictures: 'yes' }).cameraPictures).toBe(false)
    expect(read('src/renderer/src/operator/CameraViews.tsx')).toContain('{pictures && <CameraPictures')
    expect(read('src/main/index.ts')).toContain("ipcMain.handle('cameraWall:shots', (e, seen: unknown) => { fromOperator(e);")
  })
})

it('round 200: the slide designer keeps room for the slide in a small window', () => {
  expect(noRoomForBoth(687)).toBe(true) // 1100 px at 160%
  expect(noRoomForBoth(1088)).toBe(false) // 1100 px at 100%
  expect(noRoomForBoth(1900)).toBe(false)
})
it('round 200: a cut-off name keeps its beginning in the Arabic window', () => {
  expect(read('src/renderer/src/index.css')).toContain("[dir='rtl'] .truncate { unicode-bidi: plaintext; }")
})
