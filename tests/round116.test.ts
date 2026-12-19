import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { effectiveProfile, previewMoves, profileEffects } from '../src/shared/performance'

const read = (p: string): string => readFileSync(p, 'utf8')
const weak = { cores: 4, totalMemMB: 8192, gpuAccelerated: true }
const mid = { cores: 6, totalMemMB: 16384, gpuAccelerated: true }
const strong = { cores: 12, totalMemMB: 32768, gpuAccelerated: true }

describe('Round 116: the Light profile keeps the Preview still', () => {
  it('effectiveProfile resolves Auto from the hardware', () => {
    expect(effectiveProfile('saver', strong)).toBe('saver')
    expect(effectiveProfile('quality', weak)).toBe('quality')
    expect(effectiveProfile('auto', weak)).toBe('saver')
    expect(effectiveProfile(undefined, mid)).toBe('balanced')
    expect(effectiveProfile('auto', strong)).toBe('quality')
    expect(effectiveProfile('auto', { ...strong, gpuAccelerated: false })).toBe('saver')
    expect(effectiveProfile('auto', null)).toBe('balanced')
  })

  it('previewMoves: still with Light, moving with Balanced and Best quality', () => {
    expect(previewMoves('saver', strong)).toBe(false)
    expect(previewMoves('saver', null)).toBe(false)
    expect(previewMoves('balanced', weak)).toBe(true)
    expect(previewMoves('balanced', null)).toBe(true)
    expect(previewMoves('quality', weak)).toBe(true)
    expect(previewMoves('auto', weak)).toBe(false)
    expect(previewMoves(undefined, weak)).toBe(false)
    expect(previewMoves('auto', mid)).toBe(true)
    expect(previewMoves('auto', strong)).toBe(true)
    // Until the hardware is known, Auto stays still rather than start a video on a slow computer.
    expect(previewMoves('auto', null)).toBe(false)
    expect(previewMoves(undefined, undefined)).toBe(false)
  })

  it('Light still reduces motion and turns live previews off', () => {
    expect(profileEffects('saver').livePreviews).toBe(false)
  })

  it('the three Preview places use the shared hook', () => {
    for (const f of ['SlideCollection', 'Monitors', 'PlaylistBody']) {
      const src = read(`src/renderer/src/operator/${f}.tsx`)
      expect(src).toContain("import { usePreviewMoves } from './perfStore'")
      expect(src).toContain('usePreviewMoves()')
    }
    const pl = read('src/renderer/src/operator/PlaylistBody.tsx')
    expect(pl).toContain('autoPlay={previewMove}')
    expect(pl).toContain("preload={previewMove ? 'auto' : 'metadata'}")
    expect(read('src/renderer/src/operator/perfStore.ts')).toContain('export function usePreviewMoves')
  })

  it('the help and settings texts say Light keeps the Preview still', () => {
    expect(read('src/shared/help.ts')).toContain('With the Light profile (also Auto when it picks Light) the Preview shows a still picture')
    expect(read('src/renderer/src/operator/SettingsPages.tsx')).toContain('except with the Light profile')
    expect(read('src/renderer/src/operator/SettingsDialog.tsx')).toContain('except with the Light profile')
    expect(read('src/shared/performance.ts')).toContain('also the slide in Preview')
  })
})
