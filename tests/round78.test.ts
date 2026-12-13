import { describe, expect, it } from 'vitest'
import { promises as fs } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import { isAnimFollow, isElementAnimation, maxBuildStep, MAX_FOLLOW, timelineState, type ElementAnimation } from '../src/shared/animation'
import { combineEffects, parseTiming, type AnimEntry } from '../src/shared/pptx'
import { parseXml } from '../src/shared/xml'
import { unitsOf } from '../src/shared/pptxLayers'
import { postersAfterImport } from '../src/main/videoPoster'
import type { SlideElement } from '../src/shared/types'

const size = { w: 20, h: 10 }
const enterExit: ElementAnimation = { type: 'fade', delayMs: 0, durationMs: 500, step: 1, then: [{ kind: 'exit', type: 'fade', step: 3, delayMs: 0, durationMs: 400 }] }

describe('Round 78: an object’s whole timeline', () => {
  it('comes in on its click and goes out on a later one', () => {
    expect(timelineState(enterExit, 0, size).hidden).toBe(true)
    const inNow = timelineState(enterExit, 1, size)
    expect(inNow.hidden).toBe(false)
    expect(inNow.animation).toContain('el-fade')
    expect(timelineState(enterExit, 2, size)).toMatchObject({ hidden: false })
    expect(timelineState(enterExit, 2, size).animation).toBeUndefined()
    const outNow = timelineState(enterExit, 3, size)
    expect(outNow.hidden).toBe(false) // still shown while it fades out
    expect(outNow.animation).toContain('el-exit 400ms')
    expect(timelineState(enterExit, 3, size, false).hidden).toBe(true) // without animation it is simply gone
    expect(timelineState(enterExit, 4, size).hidden).toBe(true)
  })
  it('an exit on the first step never hides the object as the slide appears', () => {
    const a: ElementAnimation = { type: 'none', delayMs: 0, durationMs: 500, step: 0, then: [{ kind: 'exit', type: 'fade', step: 0, delayMs: 0, durationMs: 500 }] }
    expect(timelineState(a, 0, size).hidden).toBe(false)
  })
  it('a motion path moves the object and it stays there on later clicks', () => {
    const a: ElementAnimation = { type: 'none', delayMs: 0, durationMs: 500, step: 0, then: [{ kind: 'move', type: 'move', step: 1, delayMs: 0, durationMs: 800, dx: 10, dy: -5 }] }
    expect(timelineState(a, 0, size).translate).toBeUndefined()
    const now = timelineState(a, 1, size)
    expect(now.animation).toContain('el-move 800ms')
    expect(now.vars).toMatchObject({ '--tx0': '0%', '--ty0': '0%', '--tx1': '50%', '--ty1': '-50%' }) // in the object's own size
    expect(now.translate).toBe('50% -50%')
    const later = timelineState(a, 2, size)
    expect(later.translate).toBe('50% -50%')
    expect(later.animation).toBeUndefined()
  })
  it('grow, spin and transparency build on each other and persist', () => {
    const a: ElementAnimation = {
      type: 'none', delayMs: 0, durationMs: 500, step: 0, then: [
        { kind: 'emphasis', type: 'grow', step: 1, delayMs: 0, durationMs: 500, scale: 1.5 },
        { kind: 'emphasis', type: 'spin', step: 2, delayMs: 0, durationMs: 500, turn: 90 },
        { kind: 'emphasis', type: 'transparency', step: 3, delayMs: 0, durationMs: 500, opacity: 0.25 },
        { kind: 'emphasis', type: 'grow', step: 4, delayMs: 0, durationMs: 500, scale: 2 }
      ]
    }
    expect(timelineState(a, 1, size)).toMatchObject({ scale: 1.5, vars: { '--s0': '1', '--s1': '1.5' } })
    expect(timelineState(a, 2, size)).toMatchObject({ scale: 1.5, rotate: 90, vars: { '--r0': '0deg', '--r1': '90deg' } })
    expect(timelineState(a, 3, size)).toMatchObject({ opacity: 0.25, rotate: 90 })
    expect(timelineState(a, 4, size)).toMatchObject({ scale: 3, vars: { '--s0': '1.5', '--s1': '3' } })
  })
  it('pulse, teeter and flash play on their click and leave nothing behind', () => {
    const a: ElementAnimation = { type: 'none', delayMs: 0, durationMs: 500, step: 0, then: [{ kind: 'emphasis', type: 'pulse', step: 1, delayMs: 0, durationMs: 600 }] }
    const now = timelineState(a, 1, size)
    expect(now.animation).toContain('el-pulse 600ms')
    expect(now.scale).toBeUndefined()
    expect(timelineState(a, 2, size).animation).toBeUndefined()
    expect(timelineState(a, 1, size, false).animation).toBeUndefined()
  })
  it('the follow-on effects are checked and count towards the slide’s clicks', () => {
    expect(isAnimFollow({ kind: 'move', type: 'move', step: 2, delayMs: 0, durationMs: 500, dx: 5, dy: 5 })).toBe(true)
    expect(isAnimFollow({ kind: 'emphasis', type: 'explode', step: 2, delayMs: 0, durationMs: 500 })).toBe(false)
    expect(isAnimFollow({ kind: 'move', type: 'move', step: -1, delayMs: 0, durationMs: 500 })).toBe(false)
    expect(isElementAnimation(enterExit)).toBe(true)
    const tooMany = { ...enterExit, then: Array.from({ length: MAX_FOLLOW + 1 }, () => enterExit.then![0]) }
    expect(isElementAnimation(tooMany)).toBe(false)
    const el = { id: 'a', kind: 'text', x: 0, y: 0, w: 20, h: 10, animation: enterExit } as unknown as SlideElement
    expect(maxBuildStep([el])).toBe(3)
  })
})

// A slide's click sequence the way PowerPoint saves it.
const effect = (spid: string, cls: string, preset: string, inner = '', sub = '0') =>
  `<p:par><p:cTn id="9" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst><p:par><p:cTn id="10" presetID="${preset}" presetClass="${cls}" presetSubtype="${sub}" fill="hold" nodeType="clickEffect"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>${inner}<p:set><p:cBhvr><p:cTn id="11" dur="600"/><p:tgtEl><p:spTgt spid="${spid}"/></p:tgtEl></p:cBhvr></p:set></p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par>`
const click = (...effects: string[]) =>
  `<p:par><p:cTn id="5" fill="hold"><p:stCondLst><p:cond delay="indefinite"/></p:stCondLst><p:childTnLst>${effects.join('')}</p:childTnLst></p:cTn></p:par>`
const slide = (...clicks: string[]) =>
  `<p:sld xmlns:p="p" xmlns:a="a"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/></p:nvGrpSpPr>` +
  `<p:sp><p:nvSpPr><p:cNvPr id="2" name="Title"/></p:nvSpPr><p:spPr/></p:sp>` +
  `<p:sp><p:nvSpPr><p:cNvPr id="3" name="Star"/></p:nvSpPr><p:spPr/></p:sp>` +
  `</p:spTree></p:cSld><p:timing><p:tnLst><p:par><p:cTn id="1" nodeType="tmRoot"><p:childTnLst><p:seq><p:cTn id="2" nodeType="mainSeq"><p:childTnLst>${clicks.join('')}</p:childTnLst></p:cTn></p:seq></p:childTnLst></p:cTn></p:par></p:tnLst></p:timing></p:sld>`

const deck = slide(
  click(effect('3', 'entr', '10')),
  click(effect('3', 'emph', '8', '<p:animRot by="5400000"><p:cBhvr><p:cTn id="12" dur="600"/><p:tgtEl><p:spTgt spid="3"/></p:tgtEl></p:cBhvr></p:animRot>')),
  click(effect('3', 'emph', '6', '<p:animScale><p:cBhvr><p:cTn id="13" dur="600"/><p:tgtEl><p:spTgt spid="3"/></p:tgtEl></p:cBhvr><p:by x="200000" y="200000"/></p:animScale>')),
  click(effect('2', 'path', '42', '<p:animMotion path="M 0 0 L 0.25 0.1 E"><p:cBhvr><p:cTn id="14" dur="600"/><p:tgtEl><p:spTgt spid="2"/></p:tgtEl></p:cBhvr></p:animMotion>')),
  click(effect('3', 'exit', '10'))
)

describe('Round 78: PowerPoint emphasis, motion paths and several effects per object', () => {
  it('reads emphasis and motion-path effects with their amounts', () => {
    const tally = { unsupported: 0, extra: 0, approximated: 0 }
    const e = parseTiming(parseXml(deck), tally)
    expect(e.map((x) => [x.shapeId, x.kind, x.follow.type, x.follow.step])).toEqual([
      ['3', 'enter', 'fade', 1], ['3', 'emphasis', 'spin', 2], ['3', 'emphasis', 'grow', 3], ['2', 'move', 'move', 4], ['3', 'exit', 'fade', 5]
    ])
    expect(e[1].follow.turn).toBe(90)
    expect(e[2].follow.scale).toBe(2)
    expect(e[3].follow).toMatchObject({ dx: 25, dy: 10 })
    expect(tally).toEqual({ unsupported: 0, extra: 0, approximated: 0 })
  })
  it('a curved path or an emphasis LeurCast has no match for is counted as approximated', () => {
    const tally = { unsupported: 0, extra: 0, approximated: 0 }
    const e = parseTiming(parseXml(slide(
      click(effect('2', 'path', '0', '<p:animMotion path="M 0 0 C 0.1 0.2 0.3 0.4 0.5 0.5 E"/>')),
      click(effect('2', 'emph', '99'))
    )), tally)
    expect(e[0].follow).toMatchObject({ dx: 50, dy: 50 })
    expect(e[1].follow.type).toBe('pulse')
    expect(tally.approximated).toBe(1) // Round 80: the curve is followed now; only the unknown emphasis is approximated
  })
  it('combines one object’s effects into its first appearance and what follows', () => {
    const e = parseTiming(parseXml(deck))
    const star = combineEffects(e.filter((x) => x.shapeId === '3'))!
    expect(star).toMatchObject({ type: 'fade', step: 1 })
    expect(star.then!.map((f) => `${f.kind}:${f.type}@${f.step}`)).toEqual(['emphasis:spin@2', 'emphasis:grow@3', 'exit:fade@5'])
    const title = combineEffects(e.filter((x) => x.shapeId === '2'))!
    expect(title).toMatchObject({ type: 'none', step: 0 }) // shown from the start, then moves
    expect(title.then![0]).toMatchObject({ kind: 'move', step: 4 })
    expect(combineEffects([] as AnimEntry[])).toBeNull()
  })
  it('the exact import makes one layer per object with every effect on it', () => {
    const { units, missing } = unitsOf(deck)
    expect(missing).toBe(0)
    expect(units.map((u) => u.id)).toEqual(['2', '3']) // the title moves, so it is a layer too
    expect(units[1].anim.then).toHaveLength(3)
    expect(units[0].anim.type).toBe('none')
  })
})

describe('Round 78: video posters right after import', () => {
  it('queues only videos, and makes posters only for those still without one', async () => {
    let run: (() => void) | null = null
    const made: number[] = []
    const n = postersAfterImport(
      [{ id: 1, type: 'video' }, { id: 2, type: 'image' }, { id: 3, type: 'video' }, { id: 4, type: 'audio' }],
      { has: (id) => id === 1, make: async (id) => { made.push(id) }, waitMs: 10, later: (fn) => { run = fn } }
    )
    expect(n).toBe(2)
    expect(made).toEqual([])
    run!()
    await new Promise((r) => setTimeout(r, 0))
    expect(made).toEqual([3])
  })
  it('nothing is queued when no video was added', () => {
    expect(postersAfterImport([{ id: 2, type: 'image' }], { has: () => false, make: async () => null })).toBe(0)
  })
  it('a failing poster does not stop the next one', async () => {
    const made: number[] = []
    let run: (() => void) | null = null
    postersAfterImport([{ id: 5, type: 'video' }, { id: 6, type: 'video' }], {
      has: () => false, make: async (id) => { if (id === 5) throw new Error('bad'); made.push(id) }, later: (fn) => { run = fn }
    })
    run!()
    await new Promise((r) => setTimeout(r, 0))
    expect(made).toEqual([6])
  })
  it('keeps a poster made earlier when the operator window sends details without one', async () => {
    const { saveMeta } = await import('../src/main/mediaFiles')
    const dir = await fs.mkdtemp(join(tmpdir(), 'cd78-'))
    const thumbs = join(dir, 'thumbs')
    await fs.mkdir(thumbs)
    await fs.writeFile(join(thumbs, '7.jpg'), 'x')
    const rows = new Map<number, Record<string, unknown>>([[7, { id: 7, thumbnail_path: 'thumbs/7.jpg' }]])
    const db = {
      prepare: (sql: string) => ({
        get: (id: number) => (sql.includes('thumbnail_path FROM') ? { thumbnail_path: rows.get(id)!.thumbnail_path } : rows.get(id)),
        run: (...args: unknown[]) => { if (sql.startsWith('UPDATE media_assets SET width')) rows.get(7)!.thumbnail_path = args[3]; return { changes: 1 } },
        all: () => []
      })
    }
    try {
      let updated = false
      const db2 = { prepare: (sql: string) => { const p = db.prepare(sql); return { ...p, run: (...a: unknown[]) => { if (sql.startsWith('UPDATE media_assets SET width')) updated = true; return p.run(...a) } } } }
      await saveMeta(db2 as never, { root: dir, thumbs } as never, 7, { width: 1920, height: 1080, durationMs: 1000, thumbnail: null, probeError: null }).catch(() => null)
      expect(updated).toBe(true)
      expect(rows.get(7)!.thumbnail_path).toBe('thumbs/7.jpg')
    } finally { await fs.rm(dir, { recursive: true, force: true }) }
  })
})
