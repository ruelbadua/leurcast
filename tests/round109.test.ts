import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { FEATURES, PLAN_FEATURES, can, initialLicenseState, type LicenseState } from '../src/shared/license'
import { countdownFeature, loopFeature } from '../src/shared/planGates'
import { COUNTDOWN_DESIGNS } from '../src/shared/countdownDesigns'
import { MOTION_LOOPS } from '../src/shared/motionLoops'
import { SVG_MOTIONS } from '../src/shared/motionDesigns'
import { isDefaultRouting, SAME_AS_VIDEOS } from '../src/shared/audioRoutes'
import { BIBLE_CATALOG } from '../src/shared/bibleCatalog'
import { FREE_ITEMS } from '../src/shared/plans'

const read = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8')
const plan = (p: 'free' | 'pro' | 'studio'): LicenseState => ({ ...initialLicenseState(), status: p === 'free' ? 'free' : 'licensed', plan: p, features: PLAN_FEATURES[p] })

describe('Round 109: the new Free, Pro and Studio line-up', () => {
  it('puts each feature in the plan the website lists', () => {
    const pro = ['secondScreen', 'extraOutputs', 'webContent', 'stock', 'motionLoops', 'backgroundMusic', 'remoteUsers', 'motionEditor', 'countdownDesigns', 'planningCenter', 'bibles']
    const studio = ['automation', 'premium', 'stream', 'ptz', 'streamBackup', 'controlApi']
    expect(PLAN_FEATURES.pro.slice().sort()).toEqual(pro.sort())
    expect(Object.keys(FEATURES).filter((f) => FEATURES[f as keyof typeof FEATURES].tier === 'studio').sort()).toEqual(studio.sort())
    expect(PLAN_FEATURES.studio.length).toBe(pro.length + studio.length)
    expect(PLAN_FEATURES.free).toEqual([])
    // macros and Stream Deck moved to Studio for every licence, old or new
    expect(can(plan('pro'), 'automation')).toBe(false)
    expect(can(plan('pro'), 'controlApi')).toBe(false)
    expect(can(plan('studio'), 'automation')).toBe(true)
  })

  it('motion loops: 34 built-in need Pro, 22 motion designs Studio, imported and your own are free', () => {
    expect(MOTION_LOOPS.length).toBe(34)
    expect(SVG_MOTIONS.length).toBe(22)
    expect(MOTION_LOOPS.every((m) => loopFeature(m.id) === 'motionLoops')).toBe(true)
    expect(SVG_MOTIONS.every((m) => loopFeature(m.id) === 'premium')).toBe(true)
    expect(loopFeature('a-12')).toBeNull()
    expect(loopFeature('u-abc')).toBeNull()
    expect(loopFeature(null)).toBeNull()
  })

  it('countdowns: 3 free, 9 more Modern and Scenes need Pro, 17 Premium and Live need Studio', () => {
    const need = COUNTDOWN_DESIGNS.map((d) => countdownFeature(d.id))
    expect(need.filter((f) => f === null).length).toBe(3)
    expect(need.filter((f) => f === 'countdownDesigns').length).toBe(9)
    expect(need.filter((f) => f === 'premium').length).toBe(17)
    expect(COUNTDOWN_DESIGNS.filter((d) => d.group === 'Modern' || d.group === 'Scenes').length).toBe(12)
    expect(countdownFeature('no-such-design')).toBeNull()
  })

  it('the five Bibles that come with LeurCast stay free; other downloads and imports are checked in the main process', () => {
    expect(BIBLE_CATALOG.filter((b) => b.bundled).map((b) => b.abbreviation).sort()).toEqual(['ASV', 'KJV', 'LSG', 'RVR1909', 'WEB'])
    const ipc = read('src/main/ipc.ts')
    expect(ipc).toContain("ipcMain.handle('bible:preview', (e) => { operatorOnly(e); ctx.license.require('bibles')")
    expect(ipc).toContain("if (!BIBLE_CATALOG.find((b) => b.id === v)?.bundled) ctx.license.require('bibles')")
  })

  it('speakers: default routing is free, any other device needs Pro; the music player is checked when music starts', () => {
    expect(isDefaultRouting(undefined)).toBe(true)
    expect(isDefaultRouting({ media: '', audio: SAME_AS_VIDEOS, camera: SAME_AS_VIDEOS, music: '', preview: '' })).toBe(true)
    expect(isDefaultRouting({ music: 'dev-2' })).toBe(false)
    expect(read('src/main/ipc.ts')).toContain("if (key === 'audioOutput' && !isDefaultRouting(")
    expect(read('src/main/index.ts')).toContain("checkPlay: () => license.require('backgroundMusic')")
  })

  it('the Free list no longer offers what moved to paid plans', () => {
    const free = JSON.stringify(FREE_ITEMS)
    for (const gone of ['Websites and YouTube', '56', 'download in one click', 'speakers you choose', 'background music with ducking']) expect(free).not.toContain(gone)
  })
})
