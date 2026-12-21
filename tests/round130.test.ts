import { describe, expect, it } from 'vitest'
import { clickerAction, type KeyFocus } from '../src/shared/liveNav'
import { outputPage } from '../src/main/web/pages'

const k = (key: string, extra: Partial<{ ctrl: boolean; alt: boolean; meta: boolean; repeat: boolean }> = {}) => ({ key, ...extra })
const F = (kind: KeyFocus['kind'], empty?: boolean): KeyFocus => ({ kind, empty })

describe('Round 130: clicker keys wherever the focus is', () => {
  it('Page Down / Page Up move the slides over menus, dialogs, buttons, one-line boxes and controls', () => {
    for (const f of [F('other'), F('text', false), F('text', true), F('arrows')]) {
      expect(clickerAction(k('PageDown'), 'next', f)).toBe('next')
      expect(clickerAction(k('PageUp'), 'previous', f)).toBe('previous')
    }
  })
  it('never while writing text over several lines, or while a shortcut is being recorded', () => {
    for (const f of [F('multiline'), F('capture')]) {
      expect(clickerAction(k('PageDown'), 'next', f)).toBeNull()
      expect(clickerAction(k('ArrowRight'), 'next', f)).toBeNull()
    }
  })
  it('the arrows move the slides unless they already do something where the focus is', () => {
    expect(clickerAction(k('ArrowRight'), 'next', F('other'))).toBe('next')
    expect(clickerAction(k('ArrowLeft'), 'previous', F('other'))).toBe('previous')
    expect(clickerAction(k('ArrowRight'), 'next', F('arrows'))).toBeNull() // slider, list, tabs, menu, drop-down
    expect(clickerAction(k('ArrowRight'), 'next', F('text', false))).toBeNull() // moves the cursor in the typed text
    expect(clickerAction(k('ArrowRight'), 'next', F('text', true))).toBe('next') // an empty search box
    expect(clickerAction(k('ArrowRight', { repeat: true }), 'next', F('text', true))).toBeNull() // held down: cursor keys
  })
  it('only keys bound to Next / Previous, and never with Ctrl, Alt or the Windows key', () => {
    expect(clickerAction(k('PageDown'), null, F('other'))).toBeNull()
    expect(clickerAction(k('Space'), 'next', F('other'))).toBeNull() // Space keeps its normal rules (it presses buttons)
    expect(clickerAction(k('b'), 'next', F('other'))).toBeNull()
    for (const m of [{ ctrl: true }, { alt: true }, { meta: true }]) expect(clickerAction(k('PageDown', m), 'next', F('other'))).toBeNull()
    expect(clickerAction(k('PageDown', { repeat: true }), 'next', F('other'))).toBe('next') // holding Page Down still steps, as before
  })
})

describe('round 130: the stream page keeps its sound clock under load', () => {
  it('works its sound in 0.1 s pieces, so a busy computer does not slow the clock its videos play by', () => {
    const page = outputPage('N')
    expect(page).toContain("new AudioContext({sampleRate:48000,latencyHint:0.1})")
  })
  it('takes a video\'s sound from its own audio player and lets the muted picture follow it', () => {
    const page = outputPage('N')
    expect(page).toContain("fgAud=document.createElement('audio')")
    expect(page).toContain('function fgFollow(')
    expect(page).toContain('Math.max(0.85,Math.min(1.25,1-d*1.5))')
    expect(page).toContain('fgStopAud()')
  })
  it('the page script still parses', () => {
    const page = outputPage('N')
    const scripts = [...page.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).filter((s) => s.trim() && !s.includes('registerProcessor'))
    expect(scripts.length).toBeGreaterThan(0)
    for (const s of scripts) expect(() => new Function(s)).not.toThrow()
  })
})
