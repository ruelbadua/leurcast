import { describe, expect, it } from 'vitest'
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { lowPriority } from '../src/main/lipProbe'

// Round 139's frame clock shift for the feed was taken out again in Round 140 (see tests/round140.test.ts); the lip check part stays.
describe('Round 139: the lip sync check gives way on the OBS feed', () => {
  it('its decoders get the lowest priority (a real process here)', async () => {
    const calls: [number, number][] = []
    expect(lowPriority(1234, (p, v) => { calls.push([p, v]) })).toBe(true)
    expect(calls[0][0]).toBe(1234)
    expect(lowPriority(undefined)).toBe(false)
    if (process.platform === 'linux') {
      const p = spawn('sleep', ['5'])
      try {
        expect(lowPriority(p.pid)).toBe(true)
        const nice = Number(readFileSync(`/proc/${p.pid}/stat`, 'utf8').split(') ')[1].split(' ')[16])
        expect(nice).toBe(19)
      } finally { p.kill() }
    }
  })

  it('the source: only for the feed alone (the stream keeps its checks as they were)', () => {
    const src = readFileSync('src/main/streamController.ts', 'utf8')
    expect(src).toContain('p.measure(file, from, to, this.feedOn && !isActive(this.status))')
    expect(src).toMatch(/feedOnly && this\.lipFails >= 2\) \? 60_000 : 12_000/)
  })
})
