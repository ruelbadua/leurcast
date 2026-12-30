import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const src = (f: string) => readFileSync(`src/renderer/src/operator/${f}.tsx`, 'utf8')

describe('Round 231: two rows in Presentations and Songs too', () => {
  it('both have the same tools for the slides, and no row of their own for picking', () => {
    for (const f of ['PresentationViews', 'SongEditor']) {
      expect(src(f)).toContain('<SlideTools many={many}')
      expect(src(f)).not.toMatch(/data-(pres|song)-picks/)
    }
    expect(src('PresentationViews')).toContain('<AddContentBar target="presentation" compact trailing={tools} />')
    expect(src('PlaylistBody')).toContain('<BackgroundButton picked=') // one button for all three pages
  })
  it('Duplicate and Delete need two picked slides', () => {
    expect(src('PresentationViews').match(/disabled: some\.length < 2/g)).toHaveLength(2)
    expect(src('SongEditor').match(/disabled: picked\.size < 2/g)).toHaveLength(2)
  })
  it('a presentation follows only what is on the audience screen, so editing never jumps', () => {
    expect(src('PresentationViews')).toContain('follow={selectedId && live.current?.id === selectedId ? selectedId : null}')
    expect(src('SongEditor')).toContain('follow={selectedId}')
  })
  it('the help finds the Arrangements button, also while they are closed', () => {
    expect(readFileSync('src/shared/helpCenter.ts', 'utf8')).toContain(`arrangements: at('songs', '[data-help="arrangements"]'`)
    expect(src('SongEditor')).toContain('data-help="arrangements"')
  })
})
