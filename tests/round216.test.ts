import { describe, expect, it } from 'vitest'
import { readFileSync } from 'fs'

/** A window is gone a moment after close(); a status read before that says "open", and may reach the operator last. */
describe('round 216: closing a screen', () => {
  const src = readFileSync('src/main/windows.ts', 'utf8')
  it.each(['closeAudience', 'closeStage', 'closeOutput2', 'closeExtra'])('%s waits until the window is gone before it answers', (name) => {
    const body = src.slice(src.indexOf(`async ${name}(`)).slice(0, 260)
    expect(body).toMatch(/await closeAndWait\([^\n]*\)[\s\S]*return this\./)
  })
})
