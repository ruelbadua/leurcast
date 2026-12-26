import { readFileSync } from 'node:fs'
import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, describe, expect, it } from 'vitest'
import { collectBackup } from '../src/main/backup'
import { ensureDirs } from '../src/main/mediaFiles'
import { createPresentation } from '../src/main/presentationRepo'
import { buildBrowserOutput } from '../src/shared/browserOutput'
import { cameraBusyNotice, DEFAULT_CAMERA, streamHasCamera, withLayout } from '../src/shared/camera'
import { cutPerson } from '../src/shared/cutOut'
import { isFx } from '../src/shared/design'
import { DESIGNS } from '../src/shared/designLibrary'
import { elementDraw } from '../src/shared/elementDraw'
import { DEFAULT_FORMAT } from '../src/shared/format'
import { initialLive } from '../src/shared/liveReducer'
import { allObjects, blankElement, newShape } from '../src/shared/slideEdit'
import { testDb } from './helpers'

const file = (p: string): string => readFileSync(join(__dirname, '../src', p), 'utf8')

describe('round 180: the welcome tour points at the right place', () => {
  it('takes the interface scale out of what it measures, and keeps the arrow keys', () => {
    const tour = file('renderer/src/operator/Tour.tsx')
    expect(tour).toContain('top: r.top / z, left: r.left / z, width: r.width / z, height: r.height / z')
    expect(tour).toContain("document.body.dataset.keyCapture = '1'")
  })
})

describe('round 180: Ctrl+A', () => {
  it('picks every object that can be seen, locked ones too', () => {
    const at = { x: 0, y: 0, w: 10, h: 10 }
    expect(allObjects([blankElement('a', 'text', at), { ...blankElement('b', 'shape', at), locked: true }, { ...blankElement('c', 'image', at), hidden: true }])).toEqual(['a', 'b'])
  })
})

describe('round 180: even corners', () => {
  it('rounds a wide box as much across as down; slides made before keep their look', () => {
    expect(elementDraw.clipCss('rounded', { radius: 50, even: true }, 500, 100).borderRadius).toBe('50px')
    expect(elementDraw.clipCss('rounded', { radius: 40 }, 500, 100).borderRadius).toBe('40%')
    expect(elementDraw.clipCss('rounded', undefined, 500, 100).borderRadius).toBe('18%')
    expect(newShape('a', 'rounded').fx).toEqual({ radius: 18, even: true })
    expect(isFx({ radius: 18, even: true })).toBe(true); expect(isFx({ even: 1 })).toBe(false)
  })
  it('every ready design uses them', () => {
    let n = 0
    const oval = DESIGNS.flatMap((d) => d.make(() => `e${++n}`).elements.filter((e) => e.shape === 'rounded' && !e.fx?.even).map(() => d.id))
    expect(oval).toEqual([])
  })
})

describe('round 180: cutting out a person', () => {
  const picture = (W: number, H: number): Uint8ClampedArray => { // a red block in front of a blue room
    const p = new Uint8ClampedArray(W * H * 4)
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const inside = x >= W * 0.3 && x < W * 0.7 && y >= H * 0.2; p.set(inside ? [200, 40, 30, 255] : [30, 60, 160, 255], (y * W + x) * 4) }
    return p
  }
  it('moves a rough mask onto the edges of the picture', () => {
    const w = 80, h = 60, W = 320, H = 240, full = picture(W, H), mask = new Uint8Array(w * h)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (x >= 25 && x < 55 && y >= 13) mask[y * w + x] = 255 // one point too narrow or wide
    const kept = cutPerson(full, W, H, picture(w, h), w, h, mask)
    const alpha = (x: number, y: number): number => full[(y * W + x) * 4 + 3]
    expect(kept).toBeGreaterThan(0.25); expect(kept).toBeLessThan(0.4)
    expect(alpha(160, 150)).toBe(255); expect(alpha(20, 150)).toBe(0); expect(alpha(300, 20)).toBe(0)
    expect(alpha(102, 150)).toBeGreaterThan(200); expect(alpha(90, 150)).toBeLessThan(60)
  })
  it('leaves the picture alone when nobody is in it', () => {
    const full = picture(80, 60)
    expect(cutPerson(full, 80, 60, picture(80, 60), 80, 60, new Uint8Array(80 * 60))).toBe(0)
    expect(full[3]).toBe(255)
  })
})

describe('round 180: cameras', () => {
  const cam = { ...DEFAULT_CAMERA, deviceId: 'one', deviceLabel: 'Camera 1' }
  it("knows when LeurCast's own previews must leave a camera to the stream", () => {
    const on = withLayout(cam, 'stream', 'full')
    expect(streamHasCamera(on, true)).toBe(true); expect(streamHasCamera(on, false)).toBe(false)
    expect(streamHasCamera(withLayout(cam, 'stream', 'off'), true)).toBe(false)
    expect(streamHasCamera(on, true, { deviceId: 'one', label: 'Camera 1' })).toBe(true); expect(streamHasCamera(on, true, { deviceId: 'two', label: 'Camera 2' })).toBe(false)
  })
  it('says that the camera before it stays when it does', () => {
    const line = 'The stream could not open the camera Camera 2: NotReadableError Device in use '
    expect(cameraBusyNotice(line + '(the camera before it stays on the stream; trying again)')).toContain('keep the camera they had')
    expect(cameraBusyNotice(line + '(the slides fill the picture; trying again)')).toContain('show the slides instead')
  })
  const out = (slideCamera?: boolean): ReturnType<typeof buildBrowserOutput> => buildBrowserOutput(initialLive, { revision: 0, timers: [], messages: [], props: [] } as never, { transitionType: 'cut', transitionMs: 0, width: 1920, height: 1080, media: null, camera: cam, slideCamera } as never)
  it('a camera on a slide goes to the stream only while no screen has it', () => {
    expect(out(true).slideCamera).toMatchObject({ deviceId: 'one', deviceLabel: 'Camera 1' })
    expect(out(false).slideCamera).toBeUndefined(); expect(out().slideCamera).toBeUndefined()
  })
})

describe('round 180: the stream page breaks lines where the projector does', () => {
  it('works out the letter size at the size of the audience screen, then scales it', () => {
    const src = /function textPx\(part\)\{.*\}/.exec(file('main/web/pages.ts'))![0]
    const px = new Function('lastO', 'H', `${src};return textPx`)({ height: 1080 }, () => 720) as (n: number) => number
    expect(px(1.1)).toBeCloseTo(Math.round((1080 / 13) * 1.1) * 720 / 1080, 2)
  })
  it('uses the same letter shapes as the app', () => {
    const want = "font-feature-settings: 'cv11', 'ss01'"
    expect(file('renderer/src/index.css')).toContain(want); expect(file('main/web/pages.ts')).toContain(want.replaceAll(': ', ':').replace("', '", "','"))
  })
})

describe('round 180: sharing designs', () => {
  const clean: string[] = []
  afterEach(() => { while (clean.length) rmSync(clean.pop()!, { recursive: true, force: true }) })
  it('puts only the chosen ones in the file', async () => {
    const tmp = mkdtempSync(join(tmpdir(), 'cd-')); clean.push(tmp)
    const db = testDb(), dirs = await ensureDirs(join(tmp, 'media'))
    const make = (title: string): number => createPresentation(db, { title, category: 'general', isTemplate: true, background: 'transparent', backgroundMedia: null, format: DEFAULT_FORMAT, slides: [] } as never).id
    make('Private'); const id = make('Shared')
    const c = await collectBackup(db, dirs, ['presentations'], new Date(), undefined, { usedFiles: true, presentationIds: [id] })
    expect(c.manifest.presentations.map((p) => p.title)).toEqual(['Shared'])
  })
})
