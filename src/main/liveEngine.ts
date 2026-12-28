import { initialLive, reduceLive } from '@shared/liveReducer'
import type { LiveCommand, LiveState } from '@shared/types'

type Listener = (s: LiveState) => void

/**
 * Single source of truth for what the audience sees. Lives in the main process.
 *
 * Rehearsal mode: the operator keeps working normally (`get()`), but `output()`, which every audience, stage and
 * browser screen reads, stops following. Leaving rehearsal puts the operator's view back to what the outputs
 * still show, so nothing jumps onto the projector when rehearsal ends.
 *
 * Round 224: the stage display can follow a rehearsal (`stageToo`), for the speaker and the band. It reads `stage()`; everything the
 * audience can see still reads `output()`. Each rehearsal starts with the stage held.
 */
export class LiveEngine {
  private working: LiveState = initialLive
  private published: LiveState = initialLive
  private outListeners = new Set<Listener>()
  private stageListeners = new Set<Listener>()
  private opListeners = new Set<Listener>()

  /** The operator's state (what macros and the control bar act on). */
  get(): LiveState { return this.working }
  /** What the audience, the stage and the browser sources see. */
  output(): LiveState { return this.published }

  /** What the stage display sees. */
  stage(): LiveState { return this.working.rehearsal && this.working.stageToo ? this.working : this.published }

  /** Called when the audience-facing state changes. */
  subscribe(fn: Listener): void { this.outListeners.add(fn) }
  /** Called when what the stage display sees changes. */
  subscribeStage(fn: Listener): void { this.stageListeners.add(fn) }
  /** Called when the operator's state changes. */
  subscribeWorking(fn: Listener): void { this.opListeners.add(fn) }

  dispatch(cmd: LiveCommand): LiveState {
    this.working = reduceLive(this.working, cmd)
    if (!this.working.rehearsal) {
      this.published = this.working
      this.outListeners.forEach((l) => l(this.published))
    }
    if (!this.working.rehearsal || this.working.stageToo) this.stageListeners.forEach((l) => l(this.stage()))
    this.opListeners.forEach((l) => l(this.working))
    return this.working
  }

  setRehearsal(on: boolean, stageToo = false): LiveState {
    if (on === this.working.rehearsal) return on ? this.setStageToo(stageToo) : this.working
    if (on) {
      this.working = { ...this.working, rehearsal: true, stageToo, revision: this.working.revision + 1 }
      if (stageToo) this.stageListeners.forEach((l) => l(this.working))
    } else {
      this.working = { ...this.published, rehearsal: false, revision: this.working.revision + 1 }
      this.published = this.working
      this.outListeners.forEach((l) => l(this.published))
      this.stageListeners.forEach((l) => l(this.published))
    }
    this.opListeners.forEach((l) => l(this.working))
    return this.working
  }

  /** The stage display starts or stops following in the middle of a rehearsal. */
  private setStageToo(on: boolean): LiveState {
    if (on === !!this.working.stageToo) return this.working
    this.working = { ...this.working, stageToo: on, revision: this.working.revision + 1 }
    // A screen takes nothing older than what it has, so what the audience sees is given to the stage with the newest number.
    const s = on ? this.working : { ...this.published, revision: this.working.revision }
    this.stageListeners.forEach((l) => l(s))
    this.opListeners.forEach((l) => l(this.working))
    return this.working
  }
}
