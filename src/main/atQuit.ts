import { app } from 'electron'
import { log } from './log'

/**
 * Round 186: what has to be stopped or saved when LeurCast closes, in the order it was asked for (the library closes last).
 * One listener does all of it: with one for each, Electron warned of a memory leak that was not there. A step that fails is
 * noted, and does not keep the steps after it from running.
 */
const steps: (() => void)[] = []

export function runAtQuit(list: readonly (() => void)[], failed: (e: unknown) => void): void {
  for (const step of list) { try { step() } catch (e) { failed(e) } }
}

export function atQuit(step: () => void): void {
  if (!steps.length) app.on('will-quit', () => runAtQuit(steps, (e) => log('warn', 'A step while closing failed', e)))
  steps.push(step)
}
