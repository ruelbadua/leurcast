import { initialStreamProgram, reduceStreamProgram, slideVideo, streamSlideProblem, streamVideoEndsIn, type StreamProgramCommand, type StreamProgramState } from '@shared/streamProgram'
import { isSlide } from '@shared/validate'
import { sceneLayoutTarget, sceneSteps, type SceneInfo, type SceneResolver, type SceneStep, type StreamScene } from '@shared/streamScenes'

/** Round 142: checks a command from the operator window (anything else is refused). */
export function parseStreamProgramCommand(x: unknown): StreamProgramCommand | null {
  if (typeof x !== 'object' || x === null) return null
  const c = x as Record<string, unknown>
  if (c.type === 'follow' && c.endLive === true) return { type: 'follow', endLive: true }
  if (c.type === 'follow' || c.type === 'black' || c.type === 'countdown' || c.type === 'stopScene') return { type: c.type }
  if (c.type === 'scene' && typeof c.id === 'string' && /^[a-z0-9-]{1,40}$/i.test(c.id)) return { type: 'scene', id: c.id }
  if (c.type === 'video' && (c.op === 'play' || c.op === 'pause' || c.op === 'restart' || c.op === 'loop')) return { type: 'video', op: c.op }
  if (c.type === 'send' && isSlide(c.slide) && (c.cut === undefined || typeof c.cut === 'boolean')) return c.cut ? { type: 'send', slide: c.slide, cut: true } : { type: 'send', slide: c.slide }
  return null // 'videoEnded' only ever comes from the engine's own timer
}

export interface StreamProgramDeps {
  onChange(s: StreamProgramState, before: StreamProgramState): void
  /** Round 143: a video's length and name from the media library (null: not there, or deleted). */
  videoInfo?(id: number): { durMs: number; title: string } | null
  now?(): number
  /** Round 143: a video's length read from its file (ms, 0 when unknown), for a video the library has no length for yet. */
  probeLength?(id: number): Promise<number>
  /** Round 145: a saved pre-service scene (null: not saved). */
  scene?(id: string): StreamScene | null
  /** Round 145: the slides and videos a scene names, as they are now. */
  resolver?: SceneResolver
  /** Round 145: ms left on the countdown screen's countdown (null: a clock, or not started). */
  countdownLeft?(): number | null
  /** Round 145: start the countdown screen's countdown if it has not been started (a scene that shows it). */
  startCountdown?(): void
  log?(level: 'info' | 'warn', msg: string): void
  /** Round 148: put a saved stream layout on the stream (null: no layout), for a scene that names one. */
  useLayout?(id: string | null, why: string): void
}

/** If a video's length is still unknown this long after it started, the scene moves on (it cannot tell when the video ends). */
export const SCENE_VIDEO_UNKNOWN_MS = 20_000
interface SceneRun { scene: StreamScene; steps: SceneStep[]; i: number; started: boolean; lastLeft: number | null; failures: number; note: string; plays: number }

/**
 * Round 142: the stream's own content (see shared/streamProgram.ts), kept in the main process next to the audience's live state and
 * changed only by its own commands. It is not saved: after a restart the stream follows the audience screen, as it always did.
 * Round 143: it also keeps the clock of a video playing on the stream alone, and ends it on time (a timer, as nothing else plays it).
 */
export class StreamProgramEngine {
  private state: StreamProgramState = initialStreamProgram
  private endTimer: ReturnType<typeof setTimeout> | null = null
  private run: SceneRun | null = null
  private stepTimer: ReturnType<typeof setTimeout> | null = null
  private zeroTimer: ReturnType<typeof setInterval> | null = null
  private d: StreamProgramDeps
  constructor(d: StreamProgramDeps | ((s: StreamProgramState, before: StreamProgramState) => void)) {
    this.d = typeof d === 'function' ? { onChange: d } : d
  }
  get(): StreamProgramState { return this.state }
  private now(): number { return this.d.now?.() ?? Date.now() }
  /**
   * Applies a command. A slide the stream cannot show alone throws the reason, for the operator. Round 145: content sent by the
   * operator (a slide, the countdown, Follow audience) ends a running scene; black and the video's buttons do not.
   */
  dispatch(c: StreamProgramCommand, by?: string): StreamProgramState {
    // Round 149: who sent it goes into the log when it ends a scene (the user's log had a scene end with "the stream follows the
    // audience screen" and nothing to say where that came from).
    this.by = by ?? ''
    try { return this.dispatchNow(c) } finally { this.by = '' }
  }
  private by = ''
  private dispatchNow(c: StreamProgramCommand): StreamProgramState {
    if (c.type === 'scene') return this.startScene(c.id)
    if (c.type === 'stopScene') { this.stopScene('stopped'); return this.state }
    if (c.type === 'sceneInfo') return this.state // only the engine says where its scene is
    if (c.type === 'send') this.check(c.slide)
    // Round 149: End Live clears the audience screen; a pre-service scene on the stream plays on (the user's log: End Live during
    // a two-video scene ended it in the middle of the first video). Stop scene or Follow audience in the stream bar still end it.
    if (c.type === 'follow' && c.endLive && this.run) {
      this.d.log?.('info', `End Live cleared the audience screen; the scene "${this.run.scene.name}" plays on on the stream (stop it in the stream bar)`)
      return this.state
    }
    if (c.type === 'send' || c.type === 'countdown' || c.type === 'follow') this.stopScene(c.type === 'follow' ? 'follow' : 'replaced')
    return this.apply(c)
  }
  private check(slide: import('@shared/types').Slide): void {
    const why = streamSlideProblem(slide); if (why) throw new Error(why)
    const v = slideVideo(slide)
    if (v && !this.d.videoInfo?.(v.id)) throw new Error(`The video "${v.title}" is not in the media library any more.`)
  }
  private apply(c: StreamProgramCommand): StreamProgramState {
    if (c.type === 'send') this.check(c.slide)
    const before = this.state
    this.state = reduceStreamProgram(this.state, c, { now: this.now(), videoInfo: this.d.videoInfo })
    if (this.state !== before) {
      this.armEnd(); this.d.onChange(this.state, before)
      const v = this.state.video
      if (c.type === 'send' && v && v.durMs <= 0 && this.d.probeLength) {
        const id = v.assetId
        void this.d.probeLength(id).then((ms) => { if (ms > 0) this.dispatch({ type: 'videoLength', assetId: id, durMs: ms }) }).catch(() => {})
      }
    }
    else if (c.type === 'videoEnded') this.armEnd() // woke a moment early: wait for the rest
    // Round 145: a scene's video ended: the scene moves on.
    if (c.type === 'videoEnded' && this.state !== before && this.run && this.run.steps[this.run.i]?.kind === 'video') setTimeout(() => this.videoDone(), 0)
    return this.state
  }

  // ---- Round 145: pre-service scenes (shared/streamScenes.ts)

  /** Plays a saved scene on the stream from its first step. Throws why it cannot (not saved, nothing in it can play). */
  startScene(id: string): StreamProgramState {
    const scene = this.d.scene?.(id)
    if (!scene) throw new Error('That scene is not saved any more.')
    const r = this.d.resolver
    const { steps, skipped } = r ? sceneSteps(scene, r) : { steps: [], skipped: [] }
    if (steps.length === 0) throw new Error(skipped.length ? `Nothing in "${scene.name}" can play on the stream: ${skipped.join('; ')}.` : `"${scene.name}" is empty. Add the countdown, a video or slides to it first.`)
    this.stopScene('scene')
    if (steps.some((s) => s.kind === 'countdown')) this.d.startCountdown?.()
    const note = skipped.length ? `Left out: ${skipped.join('; ')}.` : ''
    this.run = { scene, steps, i: -1, started: false, lastLeft: null, failures: 0, note, plays: 0 }
    this.d.log?.('info', `The stream plays the scene "${scene.name}" (${steps.length} step${steps.length === 1 ? '' : 's'}${scene.followAtZero ? ', following the audience screen when the countdown reaches zero' : ''})${note ? '. ' + note : ''}`)
    const lay = sceneLayoutTarget(scene.layout)
    if (lay !== undefined) this.layout(lay, `the scene "${scene.name}" started`)
    if (scene.followAtZero) { this.zeroTimer = setInterval(() => this.checkZero(), 250); this.zeroTimer.unref?.() }
    this.next()
    return this.state
  }

  /** Ends the running scene. The stream keeps what it shows now, unless `why` is 'follow' (the caller follows the audience). */
  stopScene(why: 'stopped' | 'replaced' | 'follow' | 'zero' | 'scene'): void {
    if (this.stepTimer) { clearTimeout(this.stepTimer); this.stepTimer = null }
    if (this.zeroTimer) { clearInterval(this.zeroTimer); this.zeroTimer = null }
    const r = this.run
    this.run = null
    if (r && why !== 'scene') this.d.log?.('info', `The scene "${r.scene.name}" ${why === 'zero' ? 'ended: the countdown reached zero, so the stream follows the audience screen' : why === 'stopped' ? 'was stopped (the stream keeps what it shows)' : why === 'follow' ? 'ended: the stream follows the audience screen' : 'ended: other content was sent to the stream'}${this.by && why !== 'zero' ? ` (${this.by})` : ''}`)
    if (this.state.scene) this.apply({ type: 'sceneInfo', scene: null })
    // Round 148: the layout for after the scene (not when another scene takes over: that one sets its own).
    const end = r && why !== 'scene' ? sceneLayoutTarget(r.scene.endLayout) : undefined
    if (r && end !== undefined) this.layout(end, `the scene "${r.scene.name}" ended`)
  }
  private layout(id: string | null, why: string): void {
    try { this.d.useLayout?.(id, why) } catch (e) { this.d.log?.('warn', `The stream layout could not be changed (${why}): ${e instanceof Error ? e.message : String(e)}`) }
  }

  /** What the operator, phones and the stream page see of a step. */
  private stepInfo(r: SceneRun, st: SceneStep): SceneInfo {
    // Round 149: the next step's video (when it is another video than this one), for the stream page to load in advance.
    const nx = r.steps.length > 1 ? r.steps[(r.i + 1) % r.steps.length] : null
    const nv = nx && nx.kind === 'video' ? slideVideo(nx.slide)?.id : undefined
    const cv = st.kind === 'video' ? slideVideo(st.slide)?.id : undefined
    return { id: r.scene.id, name: r.scene.name, step: r.i + 1, steps: r.steps.length, label: st.kind === 'video' && st.times ? `${st.label} (${r.plays + 1} of ${st.times})` : st.label, followAtZero: r.scene.followAtZero, ...(r.note ? { note: r.note } : {}), ...(nv !== undefined && nv !== cv ? { nextVideo: nv } : {}), ...(st.transition ? { transition: st.transition } : {}) }
  }

  /** Round 174: a scene's video ended: once more when its step says so, else the next step. */
  private videoDone(): void {
    const r = this.run, st = r?.steps[r.i]
    if (!r || st?.kind !== 'video') return
    r.plays++
    if (r.plays >= (st.times ?? 1) || !this.state.video) { this.next(); return }
    this.apply({ type: 'video', op: 'restart' })
    this.apply({ type: 'sceneInfo', scene: this.stepInfo(r, st) })
  }

  /** The scene's next step (round again after the last). */
  private next(): void {
    const r = this.run
    if (!r) return
    if (this.stepTimer) { clearTimeout(this.stepTimer); this.stepTimer = null }
    const again = r.started && r.steps.length === 1
    r.i = (r.i + 1) % r.steps.length
    r.started = true
    r.plays = 0
    const st = r.steps[r.i]
    // Round 150: the step's information (with its own transition) is set in the same change as its content, so the stream page
    // sees the transition into the step together with the new picture.
    const info = this.stepInfo(r, st)
    try {
      if (st.kind === 'countdown') this.apply({ type: 'countdown', scene: info })
      else if (again && st.kind === 'video' && this.state.video) this.apply({ type: 'video', op: 'restart' })
      else if (!again || this.state.mode !== 'own') { this.check(st.slide); this.apply({ type: 'send', slide: st.slide, scene: info }) }
      r.failures = 0
    } catch (e) {
      // A video or presentation removed while the scene runs: on to the next step (and stop if none can play any more).
      r.failures++
      this.d.log?.('warn', `The scene "${r.scene.name}" left out "${st.label}": ${e instanceof Error ? e.message : String(e)}`)
      if (r.failures >= r.steps.length) { this.stopScene('stopped'); return }
      this.stepTimer = setTimeout(() => this.next(), 0)
      return
    }
    if (this.run !== r) return
    this.apply({ type: 'sceneInfo', scene: info }) // (no change when the content's change already carried it)
    const ms = st.kind === 'video' ? null : st.ms
    if (ms !== null) this.stepTimer = setTimeout(() => this.next(), ms)
    else this.stepTimer = setTimeout(() => { if (this.run === r && (this.state.video?.durMs ?? 0) <= 0) { this.d.log?.('warn', `The length of "${st.label}" is not known; the scene moves on`); this.next() } }, SCENE_VIDEO_UNKNOWN_MS)
    this.stepTimer.unref?.()
  }

  /** Follow the audience screen when the countdown reaches zero (a countdown to a time starts over at once: that counts too). */
  private checkZero(): void {
    const r = this.run
    if (!r) return
    const left = this.d.countdownLeft?.() ?? null
    const prev = r.lastLeft
    r.lastLeft = left
    if (left === null || prev === null) return
    if ((prev > 0 && left <= 0) || (prev <= 1_500 && left > prev + 60_000)) {
      this.stopScene('zero')
      this.apply({ type: 'follow' })
    }
  }
  private armEnd(): void {
    if (this.endTimer) { clearTimeout(this.endTimer); this.endTimer = null }
    const ms = streamVideoEndsIn(this.state.video, this.now())
    if (ms === null) return
    this.endTimer = setTimeout(() => { this.endTimer = null; this.dispatch({ type: 'videoEnded' }) }, ms + 20)
    this.endTimer.unref?.()
  }
  dispose(): void {
    if (this.endTimer) clearTimeout(this.endTimer); this.endTimer = null
    if (this.stepTimer) clearTimeout(this.stepTimer); this.stepTimer = null
    if (this.zeroTimer) clearInterval(this.zeroTimer); this.zeroTimer = null
    this.run = null
  }
}
