import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'

const read = (p: string): string => readFileSync(p, 'utf8')

describe('Round 115: what is in Preview always moves', () => {
  it('the card in Preview plays whatever the performance profile; pointed-at cards follow the setting', () => {
    const src = read('src/renderer/src/operator/SlideCollection.tsx')
    expect(src).toContain('const play = (previewed && previewMove) || (livePreviews && pointed)') // Round 116: not with Light
    expect(src).not.toContain('const play = livePreviews && active')
    expect(src.match(/visual\(s, isPrev, hovered === s\.id\)/g)?.length).toBe(2)
  })

  it('the Preview monitor plays its video or motion loop with still previews on', () => {
    const src = read('src/renderer/src/operator/Monitors.tsx')
    const monitor = src.slice(src.indexOf('export function PreviewMonitor'), src.indexOf('function AudienceMirror'))
    expect(monitor).toContain('const play = usePreviewMoves()') // Round 116
    // The Live monitor still follows the setting (it shows what the audience sees; the screens themselves always move).
    expect(src.slice(src.indexOf('function AudienceMirror'))).toContain("settings.livePreviews !== false")
  })

  it('a video item starts playing in the preview by itself, on this computer only', () => {
    const src = read('src/renderer/src/operator/PlaylistBody.tsx')
    expect(src).toMatch(/data-local-preview[^>]*autoPlay/)
  })
})
