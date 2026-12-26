/** Round 186: closing LeurCast. */
import { readFileSync, readdirSync } from 'fs'
import { join } from 'path'
import { expect, it, vi } from 'vitest'
const on = vi.hoisted(() => vi.fn())
vi.mock('electron', () => ({ app: { on, getPath: () => '' } }))
vi.mock('../src/main/log', () => ({ log: vi.fn() }))
import { atQuit } from '../src/main/atQuit'
import { log } from '../src/main/log'

it('runs every closing step in order from one listener, also after one that fails', () => {
  const done: number[] = []
  for (let i = 0; i < 20; i++) atQuit(() => { if (i === 3) throw new Error('no'); done.push(i) })
  expect(on).toHaveBeenCalledTimes(1)
  expect(on.mock.calls[0][0]).toBe('will-quit')
  on.mock.calls[0][1]()
  expect(done).toEqual(Array.from({ length: 20 }, (_, i) => i).filter((i) => i !== 3))
  expect(log).toHaveBeenCalledTimes(1)
})
it('is the only place that listens, and the library is closed last', () => {
  const dir = join(__dirname, '..', 'src', 'main')
  const users = readdirSync(dir).filter((f) => f.endsWith('.ts') && readFileSync(join(dir, f), 'utf8').includes("on('will-quit'"))
  expect(users).toEqual(['atQuit.ts'])
  const steps = readFileSync(join(dir, 'index.ts'), 'utf8').split('\n').filter((l) => /\batQuit\(/.test(l))
  expect(steps.at(-1)).toContain('closeDb(db)')
})
