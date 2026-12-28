import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

const asked: { message: string; detail: string; buttons: string[] }[] = []
let press = 0
vi.mock('electron', () => ({ dialog: {
  showMessageBox: async (o: { message: string; detail: string; buttons: string[] }) => { asked.push(o); return { response: press } },
  showOpenDialog: async () => ({ canceled: false, filePaths: ['/x.shepbackup'] })
} }))
import { askAboutLibrary, keepLanguage, startLanguage } from '../src/main/libraryQuestion'

const dir = mkdtempSync(join(tmpdir(), 'lc229-')), file = join(dir, 'language.txt')
afterAll(() => rmSync(dir, { recursive: true, force: true }))
beforeEach(() => { asked.length = 0 })

describe('Round 229: the question about a damaged library', () => {
  it('uses the chosen language, else the computer’s, else English', () => {
    expect(startLanguage(file, ['fil-PH', 'en-US'])).toBe('tl')
    expect(startLanguage(file, ['de-DE'])).toBe('en')
    keepLanguage(file, 'ko'); expect(startLanguage(file, ['en-US'])).toBe('ko')
    keepLanguage(file, 'nonsense'); expect(readFileSync(file, 'utf8')).toBe('ko')
    writeFileSync(file, '\u0000\u0000'); expect(startLanguage(file, ['fr'])).toBe('fr')
    keepLanguage(join(dir, 'no', 'such', 'folder'), 'es') // never stops LeurCast
  })
  it('asks in that language and gives the right answers', async () => {
    const newest = { path: '/b', at: new Date(2026, 11, 24, 9, 30) }
    press = 0; expect(await askAboutLibrary('es', newest, null)).toEqual({ do: 'restore', path: '/b' })
    expect(asked[0].message).toContain('dañado'); expect(asked[0].buttons).toHaveLength(4); expect(asked[0].buttons[0]).toMatch(/24 dic 2026/)
    press = 1; expect(await askAboutLibrary('es', newest, null)).toEqual({ do: 'restore', path: '/x.shepbackup' })
    press = 2; expect(await askAboutLibrary('ar', newest, null)).toEqual({ do: 'empty' })
    press = 2; expect(await askAboutLibrary('en', null, 'boom')).toEqual({ do: 'quit' })
    expect(asked.at(-1)!.message).toBe('That backup could not be used')
  })
})
