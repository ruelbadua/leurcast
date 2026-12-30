import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const src = (f: string) => readFileSync(`src/renderer/src/operator/${f}.tsx`, 'utf8')

describe('Round 232: the media library, timers and show control keep their tools in place', () => {
  it('each stands in WorkPage, without room for the floating buttons', () => {
    for (const [f, label] of [['MediaViews', 'Media library'], ['ShowSetup', 'Timers, messages and props'], ['ControlViews', 'Show control']])
      expect(src(f)).toContain(`<WorkPage label="${label}" floating={false}`)
    const ws = src('Workspace')
    expect(ws).toMatch(/framed = .*mode === 'media'.*mode === 'control'.*mode === 'show' && timers/)
  })
  it('every button of the media rows keeps its name when only its picture fits', () => {
    const media = src('MediaViews')
    for (const name of ['Import files…', 'Import motion loop…', 'Stock backgrounds…', 'Restore']) expect(media).toContain(`aria-label="${name}"`)
    expect(media).not.toContain('aria-label="Picked files"') // no bar that pushes the files down
  })
  it('good news leaves by itself, an error stays', () => {
    expect(src('MediaViews')).toContain('if (busy || !message?.ok) return')
  })
})
