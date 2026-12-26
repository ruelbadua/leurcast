/** Round 192: every editor opens at the slide designer's size, extra outputs can open at the start. */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { isExtraOutputs, newExtraOutput, opensAtStart, type ExtraOutput } from '../src/shared/extraOutputs'
import { stageVisual } from '../src/shared/stage'

const dir = join(__dirname, '../src/renderer/src/operator')
const src = (f: string): string => readFileSync(join(dir, f), 'utf8')
const out = (id: string, p: Partial<ExtraOutput> = {}): ExtraOutput => ({ ...newExtraOutput(id, 1), ...p })

describe('one size for every editor', () => {
  it('has no option for a smaller or larger window', () => {
    expect(src('EditorShell.tsx')).not.toMatch(/\bwide[?:=]|max-w-\[1500px\]/)
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.tsx'))) expect(src(f), f).not.toMatch(/<EditorShell[^>]*\swide\b/)
  })
  it('is used by all of them', () => {
    for (const f of ['SlideDesigner', 'SongStudio', 'CountdownEditor', 'CountdownDesigner', 'AudienceEditor', 'StageEditor', 'Output2Editor', 'ExtraOutputsEditor', 'RemoteDesigner']) expect(src(f + '.tsx'), f).toContain('<EditorShell')
  })
  it('lets the picture take the room there is', () => {
    for (const f of ['SongStudio', 'CountdownEditor', 'CountdownDesigner', 'AudienceEditor', 'StageEditor', 'Output2Editor', 'ExtraOutputsEditor']) {
      expect(src(f + '.tsx'), f).toContain('fit-room'); expect(src(f + '.tsx'), f).toContain("'--fit'")
    }
  })
})

describe('stage layout preview', () => {
  it('keeps its sample words: only a real video takes the place of the words', () => {
    const words = { text: 'Words', media: null, elements: null, black: false }
    expect(stageVisual(words, null)).toBe('text')
    expect(readFileSync(join(dir, '../stage/StageView.tsx'), 'utf8')).toContain('stageVisual(f, media?.asset?.id ? media : null)')
  })
})

describe('extra outputs at the start', () => {
  const list = [out('a', { atStart: true }), out('b'), out('c', { atStart: true })]
  it('opens the marked ones, with a second display and Pro only', () => {
    expect(opensAtStart(list, 2, true)).toEqual(['a', 'c'])
    expect(opensAtStart(list, 1, true)).toEqual([]); expect(opensAtStart(list, 3, false)).toEqual([]); expect(opensAtStart([], 2, true)).toEqual([])
  })
  it('accepts outputs saved before, and only yes or no', () => {
    expect(isExtraOutputs(list)).toBe(true); expect(isExtraOutputs([out('a')])).toBe(true)
    expect(isExtraOutputs([{ ...out('a'), atStart: 'yes' }])).toBe(false)
  })
})
