import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CameraWall } from '../src/main/cameraWall'
import { WALL_ALONE_MS, WALL_EVERY_MS, WALL_FAST_MS, wallFast, wallPace } from '@shared/cameraWall'
import { isPlain } from '@shared/plainPicture'
import { placeAt, stepSlide } from '@shared/songOps'
import type { SongSection } from '@shared/types'

const src = (p: string): string => readFileSync(p, 'utf8')
const slide = (id: string): SongSection['slides'][number] => ({ id, body: id }) as SongSection['slides'][number]
const secs = [
  { id: 'v', kind: 'verse', label: 'Verse', slides: [slide('v1'), slide('v2')] },
  { id: 'c', kind: 'chorus', label: 'Chorus', slides: [slide('c1'), slide('c2')] }
] as unknown as SongSection[]

describe('Round 208: moving slides in the song editor', () => {
  it('a drop goes next to the nearer row, in that row’s section', () => {
    expect(placeAt(secs, ['c2'], 2, true)).toEqual({ sectionId: 'v', beforeId: null }) // under the last verse slide
    expect(placeAt(secs, ['c2'], 2, false)).toEqual({ sectionId: 'c', beforeId: 'c1' }) // above the first chorus slide
    expect(placeAt(secs, ['v1'], 4, true)).toEqual({ sectionId: 'c', beforeId: null })
    expect(placeAt(secs, ['c1'], 0, false)).toEqual({ sectionId: 'v', beforeId: 'v1' })
    expect(placeAt(secs, ['c1'], 1, true)).toEqual({ sectionId: 'v', beforeId: 'v2' })
  })
  it('on itself it stays', () => {
    expect(placeAt(secs, ['v1'], 0, false)).toBeNull()
    expect(placeAt(secs, ['v2'], 2, true)).toBeNull()
  })
  it('the arrow keys go one step, and over the border of a section', () => {
    expect(stepSlide(secs, ['v1'], 1)).toEqual({ sectionId: 'v', beforeId: null })
    expect(stepSlide(secs, ['v2'], 1)).toEqual({ sectionId: 'c', beforeId: 'c1' })
    expect(stepSlide(secs, ['c1'], -1)).toEqual({ sectionId: 'v', beforeId: null })
    expect(stepSlide(secs, ['c2'], -1)).toEqual({ sectionId: 'c', beforeId: 'c1' })
    expect(stepSlide(secs, ['v1'], -1)).toBeNull()
    expect(stepSlide(secs, ['c2'], 1)).toBeNull()
  })
})

describe('Round 208: delete icons', () => {
  it('are red by the class the icon really has', () => {
    const css = src('src/renderer/src/index.css')
    expect(css).toContain('svg.lucide-trash { color: rgb(var(--c-live)); }')
    expect(src('node_modules/lucide-react/dist/esm/icons/trash-2.mjs')).toMatch(/trash/)
    expect(css).not.toContain('lucide-trash2')
  })
})

describe('Round 208: posters', () => {
  const px = (n: number, f: (i: number) => number[]): number[] => Array.from({ length: n }, (_, i) => [...f(i), 255]).flat()
  it('a picture of one colour is plain, one with something on it is not', () => {
    expect(isPlain(px(400, () => [255, 255, 255]))).toBe(true)
    expect(isPlain(px(400, (i) => [250 + (i % 3), 250, 250]))).toBe(true)
    expect(isPlain(px(400, (i) => (i % 10 ? [255, 255, 255] : [0, 0, 0])))).toBe(false)
    expect(isPlain([])).toBe(false)
  })
})

describe('Round 208: the pace of the camera pictures', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })
  it('15 a second, 30 for one camera without a stream; slower when pictures are not fetched, never slower than before', () => {
    expect(wallFast(3, false)).toBe(WALL_FAST_MS)
    expect(wallFast(1, false)).toBe(WALL_ALONE_MS)
    expect(wallFast(1, true)).toBe(WALL_FAST_MS)
    expect(wallPace(WALL_FAST_MS, 30, 20)).toBe(99)
    expect(wallPace(180, 30, 30)).toBe(WALL_EVERY_MS)
    expect(wallPace(150, 30, 0)).toBe(100)
    expect(wallPace(150, 30, 5)).toBe(150)
    expect(wallPace(70, 30, 0)).toBe(WALL_FAST_MS)
  })
  it('a desk asks for the fast pace; a phone alone keeps the old one', async () => {
    const run = async (fast: boolean): Promise<number[]> => {
      const paces: number[] = []
      const d = {
        camera: () => ({ sources: [{ id: 'a', name: 'A', deviceId: 'd1' }, { id: 'b', name: 'B', deviceId: 'd2' }] }), streaming: () => false, streamShots: async () => null,
        open: () => ({ plan: () => undefined, pace: (ms: number) => { paces.push(ms) }, close: () => undefined })
      } as unknown as ConstructorParameters<typeof CameraWall>[0]
      const w = new CameraWall(d)
      let hang = (): void => undefined
      void w.next(new Map(), (cb) => { hang = cb }, fast)
      await vi.advanceTimersByTimeAsync(50)
      hang(); w.stop()
      return paces
    }
    expect(await run(true)).toEqual([WALL_FAST_MS])
    expect(await run(false)).toEqual([])
  })
  it('the stream’s page is left alone at least twice as long as it worked on the pictures', () => {
    expect(src('src/main/cameraWall.ts')).toContain('Math.max(10, this.every - took, took * 2)')
  })
})

describe('Round 208: the technician desk’s monitor', () => {
  it('asks for the page pictures and the moving video with its own sign-in; phones do not get them', () => {
    const web = src('src/main/webServer.ts')
    expect(web).toContain('deskToken(')
    expect(src('src/main/web/deskPage.ts')).toContain('&desk=1')
    expect(src('src/main/web/pages.ts')).toContain("var DESK=phone&&q.get('desk')==='1'")
  })
})
