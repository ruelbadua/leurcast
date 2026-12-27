import type { SlideElement, TransitionType } from './types'

// ---------- Slide-to-slide transitions ----------

export const TRANSITIONS: { type: TransitionType; label: string; short: string }[] = [
  { type: 'cut', label: 'Cut (instant)', short: 'Cut' },
  { type: 'dissolve', label: 'Dissolve (crossfade)', short: 'Dissolve' },
  { type: 'fade', label: 'Fade (through the background)', short: 'Fade' },
  { type: 'push', label: 'Push (slides in from the right)', short: 'Push' },
  { type: 'rise', label: 'Rise (slides up from below)', short: 'Rise' },
  { type: 'zoom', label: 'Zoom (settles in)', short: 'Zoom' },
  { type: 'wipe', label: 'Wipe (left to right)', short: 'Wipe' },
  // Round 179
  { type: 'cover', label: 'Cover (slides over from the right)', short: 'Cover' },
  { type: 'drop', label: 'Drop (slides down from above)', short: 'Drop' },
  { type: 'circle', label: 'Circle (opens from the middle)', short: 'Circle' },
  // Round 193
  { type: 'back', label: 'Push back (slides in from the left)', short: 'Push back' },
  { type: 'lift', label: 'Lift (both slides move up)', short: 'Lift' },
  { type: 'split', label: 'Curtain (opens to both sides)', short: 'Curtain' },
  { type: 'diagonal', label: 'Diagonal (from corner to corner)', short: 'Diagonal' },
  { type: 'diamond', label: 'Diamond (opens from the middle)', short: 'Diamond' },
  { type: 'blur', label: 'Soft focus (comes out of a blur)', short: 'Soft focus' },
  { type: 'far', label: 'Step back (settles from large)', short: 'Step back' },
  { type: 'turn', label: 'Page turn (swings round)', short: 'Page turn' }
]

export const isTransitionType = (v: unknown): v is TransitionType => TRANSITIONS.some((t) => t.type === v)

/** A sensible length for each transition until the operator sets their own (a push needs a little longer than a dissolve to read well). */
export const DEFAULT_TRANSITION_MS: Record<TransitionType, number> = { cut: 0, dissolve: 400, fade: 600, push: 500, rise: 500, zoom: 450, wipe: 600, cover: 500, drop: 500, circle: 700, back: 500, lift: 600, split: 700, diagonal: 700, diamond: 700, blur: 700, far: 600, turn: 700 }

export type TransitionDurations = Partial<Record<TransitionType, number>>
export const isTransitionDurations = (x: unknown): x is TransitionDurations =>
  typeof x === 'object' && x !== null && !Array.isArray(x) &&
  Object.entries(x).every(([k, v]) => isTransitionType(k) && typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 5000)

/** How long a transition lasts: its own saved length, else its default. */
export const durationFor = (type: TransitionType, saved: TransitionDurations): number => saved[type] ?? DEFAULT_TRANSITION_MS[type]

/**
 * Each transition keeps its own length. `transitionMs` is always the length of the chosen transition, so every screen reads one number.
 * - Choosing a transition (control bar, Settings, a macro or a look) brings back that transition's length.
 * - Changing the length saves it for the transition that is chosen.
 */
export function transitionFollowUps(key: string, value: unknown, s: { transitionType: TransitionType; transitionDurations: TransitionDurations }): Record<string, unknown> {
  if (key === 'transitionType' && isTransitionType(value)) return { transitionMs: durationFor(value, s.transitionDurations) }
  if (key === 'transitionMs' && typeof value === 'number') return { transitionDurations: { ...s.transitionDurations, [s.transitionType]: value } }
  return {}
}

/**
 * CSS `animation` values for the layer that is leaving (`out`) and the one arriving (`in`).
 * `undefined` means "leave that layer alone". The keyframes live in index.css and in the browser-source page.
 * A layer being replaced stays underneath until the animation ends, so every transition below
 * still looks right if the animation of the old layer is skipped.
 */
/**
 * How the leaving slide and the arriving one move. Round 193: `words` is for the leaving words where they lie on a background of their own (the audience
 * screen draws the two apart), so that the old words go as the new slide comes over them instead of staying until the end.
 */
export function transitionAnimations(type: TransitionType, ms: number): { out?: string; in?: string; words?: string } {
  if (type === 'cut' || ms <= 0) return {}
  const half = Math.round(ms / 2)
  switch (type) {
    case 'dissolve': return { in: `fadein ${ms}ms ease both`, words: `fadeout ${ms}ms ease both` }
    case 'fade': return { out: `fadeout ${half}ms ease both`, in: `fadein ${half}ms ease ${half}ms both` }
    case 'push': return { out: `pushout ${ms}ms ease both`, in: `pushin ${ms}ms ease both` }
    case 'rise': return { out: `fadeout ${ms}ms ease both`, in: `risein ${ms}ms ease both` }
    case 'zoom': return { out: `fadeout ${ms}ms ease both`, in: `zoomin ${ms}ms ease both` }
    case 'wipe': return { in: `wipein ${ms}ms ease both`, words: `wipeout ${ms}ms ease both` }
    case 'cover': return { in: `pushin ${ms}ms cubic-bezier(.2,.7,.2,1) both`, words: `coverout ${ms}ms cubic-bezier(.2,.7,.2,1) both` }
    case 'drop': return { in: `dropin ${ms}ms cubic-bezier(.2,.7,.2,1) both`, words: `dropout ${ms}ms cubic-bezier(.2,.7,.2,1) both` }
    case 'circle': return { in: `circlein ${ms}ms ease-in-out both`, words: `circleout ${ms}ms ease-in-out both` }
    case 'back': return { out: `backout ${ms}ms ease both`, in: `backin ${ms}ms ease both` }
    case 'lift': return { out: `liftout ${ms}ms ease both`, in: `liftin ${ms}ms ease both` }
    case 'split': return { in: `splitin ${ms}ms ease-in-out both`, words: `splitout ${ms}ms ease-in-out both` }
    case 'diagonal': return { in: `diagonalin ${ms}ms ease-in-out both`, words: `diagonalout ${ms}ms ease-in-out both` }
    case 'diamond': return { in: `diamondin ${ms}ms ease-in-out both`, words: `diamondout ${ms}ms ease-in-out both` }
    case 'blur': return { in: `blurin ${ms}ms ease both`, words: `fadeout ${ms}ms ease both` }
    case 'far': return { in: `farin ${ms}ms cubic-bezier(.2,.7,.2,1) both`, words: `fadeout ${ms}ms cubic-bezier(.2,.7,.2,1) both` }
    case 'turn': return { out: `fadeout ${ms}ms ease both`, in: `turnin ${ms}ms cubic-bezier(.2,.7,.2,1) both` }
  }
}

/** Round 194: the opening circle in the leaving words ('circleout' makes it larger; 106.07% of the way to the corners is circle(75%), where 'circlein' ends). */
export const HOLE_MASK = 'radial-gradient(circle farthest-corner at 50% 50%, transparent var(--hole), #000 var(--hole))'

// ---------- Per-element build animations (presentation text boxes and pictures) ----------

export type ElementAnimType = 'none' | 'appear' | 'fade' | 'slide-up' | 'slide-down' | 'slide-left' | 'slide-right' | 'zoom' | 'pop' | 'wipe-from-left' | 'wipe-from-right' | 'wipe-from-top' | 'wipe-from-bottom'
  // Round 179: more ways in and out. 'fly-…' comes all the way from outside the slide; the last three bring the words in piece by piece.
  | 'bounce' | 'drop' | 'flip' | 'spin-in' | 'swing' | 'stretch' | 'blur' | 'fly-left' | 'fly-right' | 'fly-up' | 'fly-down' | 'typewriter' | 'words' | 'letters'
  // Round 193
  | 'tilt-up' | 'turn-over' | 'whirl' | 'roll' | 'grow-up' | 'unfold' | 'zoom-out' | 'stamp' | 'dash' | 'jelly-in' | 'drift' | 'shine-in' | 'iris' | 'split' | 'diamond' | 'words-fade'
/** Round 179: how a movement speeds up and slows down. Missing = smooth, as before. */
export type AnimEase = 'smooth' | 'linear' | 'ease-in' | 'ease-out' | 'spring'
export const ANIM_EASES: { id: AnimEase; label: string }[] = [
  { id: 'smooth', label: 'Smooth' }, { id: 'linear', label: 'Even speed' }, { id: 'ease-in', label: 'Slow start' }, { id: 'ease-out', label: 'Slow end' }, { id: 'spring', label: 'Springy' }
]
export interface ElementAnimation {
  type: ElementAnimType
  delayMs: number // after its click (or after the slide appears, for step 0)
  durationMs: number
  /** Which click brings it in: 0 plays by itself when the slide goes live, 1 on the first Next, and so on. */
  step?: number
  /** Leaves instead of arriving: it is visible until its click, then fades away. */
  exit?: boolean
  ease?: AnimEase
  /** Round 78: what the same object does on later clicks (as PowerPoint allows): leave, come back, an emphasis, or a motion path. */
  then?: AnimFollow[]
}

/** Round 78: one more effect on an object after (or instead of) its first one. */
export type FollowKind = 'enter' | 'exit' | 'emphasis' | 'move'
export type EmphasisType = 'pulse' | 'spin' | 'grow' | 'teeter' | 'flash' | 'transparency'
  // Round 80: more of PowerPoint's emphasis effects
  | 'color' | 'darken' | 'lighten' | 'desaturate' | 'complementary' | 'boldflash' | 'underline' | 'wave'
  // Round 84: style emphasis that stays (italic, a different font)
  | 'italic' | 'font'
  // Round 179
  | 'float' | 'shake'
  // Round 193
  | 'heartbeat' | 'breathe' | 'hop' | 'tada' | 'sway' | 'nudge' | 'shine' | 'colours' | 'turn'
export const EMPHASIS_TYPES: readonly EmphasisType[] = ['pulse', 'spin', 'grow', 'teeter', 'flash', 'transparency', 'color', 'darken', 'lighten', 'desaturate', 'complementary', 'boldflash', 'underline', 'wave', 'italic', 'font', 'float', 'shake', 'heartbeat', 'breathe', 'hop', 'tada', 'sway', 'nudge', 'shine', 'colours', 'turn']
/** Round 80: the names the editor shows for each effect. */
export const EFFECT_NAMES: Record<string, string> = {
  pulse: 'Pulse', spin: 'Spin', grow: 'Grow or shrink', teeter: 'Teeter', flash: 'Flash', transparency: 'See-through', color: 'Change colour', darken: 'Darken',
  lighten: 'Lighten', desaturate: 'Grey (desaturate)', complementary: 'Complementary colour', boldflash: 'Bold flash', underline: 'Underline', wave: 'Wave', italic: 'Italic', font: 'Change font', move: 'Motion path', float: 'Float', shake: 'Shake',
  heartbeat: 'Heartbeat', breathe: 'Breathe', hop: 'Hop', tada: 'Celebrate', sway: 'Sway', nudge: 'Nudge', shine: 'Shine', colours: 'All colours', turn: 'Keep turning'
}
/** Round 179: emphasis that ends where it began, so it can repeat (`repeat`). */
export const REPEATABLE: readonly EmphasisType[] = ['pulse', 'float', 'shake', 'teeter', 'flash', 'boldflash', 'wave', 'heartbeat', 'breathe', 'hop', 'tada', 'sway', 'nudge', 'shine', 'colours', 'turn']
/** Round 80: how many points a curved motion path keeps (after its start), sampled evenly along the curve. */
export const PATH_POINTS = 8
export interface AnimFollow {
  kind: FollowKind
  type: ElementAnimType | EmphasisType | 'move' // enter: an entrance; exit: 'fade'; emphasis: one of EMPHASIS_TYPES; move: 'move'
  step: number
  delayMs: number
  durationMs: number
  dx?: number; dy?: number // move: how far, in percent of the slide's width and height
  scale?: number // grow: the size it ends at (1 = as it was)
  turn?: number // spin: degrees it turns
  opacity?: number // transparency: how much shows afterwards (0 to 1)
  /** Round 80, move: a curved path as PATH_POINTS points after its start (x, y pairs in percent of the slide), the last one = dx, dy. */
  path?: number[]
  /** Round 80, color: the colour it changes to (#rrggbb). */
  color?: string
  /** Round 84, font: the font family it changes to. */
  font?: string
  ease?: AnimEase
  /** Round 179, emphasis that ends where it began: how many times it plays; 0 = until the slide leaves. */
  repeat?: number
  /** Round 179, exit on step 0: leaves by itself after its delay. (Without it a step 0 exit never plays, as PowerPoint files expect.) */
  auto?: boolean
}
export const MAX_FOLLOW = 12

export const MAX_BUILD_STEPS = 60

export const ELEMENT_ANIMATIONS: { type: ElementAnimType; label: string }[] = [
  { type: 'none', label: 'None' },
  { type: 'appear', label: 'Appear (instantly)' },
  { type: 'fade', label: 'Fade in' },
  { type: 'slide-up', label: 'Slide up' },
  { type: 'slide-down', label: 'Slide down' },
  { type: 'slide-left', label: 'Slide in from the right' },
  { type: 'slide-right', label: 'Slide in from the left' },
  { type: 'zoom', label: 'Zoom in' },
  { type: 'pop', label: 'Pop' },
  { type: 'wipe-from-left', label: 'Wipe from the left' },
  { type: 'wipe-from-right', label: 'Wipe from the right' },
  { type: 'wipe-from-top', label: 'Wipe from the top' },
  { type: 'wipe-from-bottom', label: 'Wipe from the bottom' },
  { type: 'bounce', label: 'Bounce' },
  { type: 'drop', label: 'Drop and settle' },
  { type: 'flip', label: 'Flip' },
  { type: 'spin-in', label: 'Spin in' },
  { type: 'swing', label: 'Swing' },
  { type: 'stretch', label: 'Stretch open' },
  { type: 'blur', label: 'Blur in' },
  { type: 'fly-left', label: 'Fly in from the right edge' },
  { type: 'fly-right', label: 'Fly in from the left edge' },
  { type: 'fly-up', label: 'Fly in from the bottom edge' },
  { type: 'fly-down', label: 'Fly in from the top edge' },
  { type: 'typewriter', label: 'Typewriter (letter by letter)' },
  { type: 'words', label: 'Word by word' },
  { type: 'letters', label: 'Letters rise' },
  // Round 193
  { type: 'words-fade', label: 'Words fade in' },
  { type: 'zoom-out', label: 'Settle from large' },
  { type: 'drift', label: 'Drift up' },
  { type: 'shine-in', label: 'Out of the light' },
  { type: 'iris', label: 'Open as a circle' },
  { type: 'split', label: 'Open to both sides' },
  { type: 'diamond', label: 'Open as a diamond' },
  { type: 'unfold', label: 'Unfold' },
  { type: 'grow-up', label: 'Grow up' },
  { type: 'tilt-up', label: 'Tilt up' },
  { type: 'turn-over', label: 'Turn over' },
  { type: 'whirl', label: 'Whirl round' },
  { type: 'roll', label: 'Roll in' },
  { type: 'stamp', label: 'Stamp' },
  { type: 'dash', label: 'Dash in' },
  { type: 'jelly-in', label: 'Jelly' }
]
/** Round 179: entrances that move the words, not the box. Anything that is not text fades in instead. */
export const TEXT_ENTRANCES: readonly ElementAnimType[] = ['typewriter', 'words', 'letters', 'words-fade']
/** Round 179: ways out. Each is the entrance of the same name played backwards ('fade' keeps its Round 78 form). */
export const EXIT_ANIMATIONS: { type: ElementAnimType; label: string }[] = [
  { type: 'fade', label: 'Fade out' }, { type: 'appear', label: 'Disappear (instantly)' },
  { type: 'slide-up', label: 'Sink away' }, { type: 'slide-down', label: 'Rise away' }, { type: 'slide-left', label: 'Slide out to the right' }, { type: 'slide-right', label: 'Slide out to the left' },
  { type: 'zoom', label: 'Shrink away' }, { type: 'pop', label: 'Pop out' }, { type: 'bounce', label: 'Bounce out' }, { type: 'flip', label: 'Flip away' }, { type: 'spin-in', label: 'Spin away' },
  { type: 'stretch', label: 'Squeeze shut' }, { type: 'blur', label: 'Blur away' },
  { type: 'fly-left', label: 'Fly out to the right edge' }, { type: 'fly-right', label: 'Fly out to the left edge' }, { type: 'fly-up', label: 'Fly out at the bottom' }, { type: 'fly-down', label: 'Fly out at the top' },
  { type: 'wipe-from-left', label: 'Wipe away to the left' }, { type: 'wipe-from-right', label: 'Wipe away to the right' }, { type: 'wipe-from-top', label: 'Wipe away upwards' }, { type: 'wipe-from-bottom', label: 'Wipe away downwards' },
  // Round 193
  { type: 'zoom-out', label: 'Grow and vanish' }, { type: 'drift', label: 'Drift away' }, { type: 'shine-in', label: 'Into the light' }, { type: 'iris', label: 'Close as a circle' }, { type: 'split', label: 'Close from both sides' }, { type: 'diamond', label: 'Close as a diamond' },
  { type: 'unfold', label: 'Fold up' }, { type: 'grow-up', label: 'Sink down' }, { type: 'tilt-up', label: 'Tilt away' }, { type: 'turn-over', label: 'Turn away' }, { type: 'whirl', label: 'Whirl away' }, { type: 'roll', label: 'Roll away' }, { type: 'dash', label: 'Dash off' }
]

export const MAX_ANIM_DELAY_MS = 20000
export const MAX_ANIM_DURATION_MS = 5000
export const DEFAULT_ELEMENT_ANIMATION: ElementAnimation = { type: 'fade', delayMs: 0, durationMs: 500 }

const intIn = (v: unknown, lo: number, hi: number): boolean => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi
const numIn = (v: unknown, lo: number, hi: number): boolean => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi

export function isAnimFollow(x: unknown): x is AnimFollow {
  if (typeof x !== 'object' || x === null) return false
  const f = x as Record<string, unknown>
  const typeOk = f.kind === 'enter' ? ELEMENT_ANIMATIONS.some((t) => t.type === f.type && t.type !== 'none')
    : f.kind === 'exit' ? EXIT_ANIMATIONS.some((t) => t.type === f.type)
      : f.kind === 'emphasis' ? (EMPHASIS_TYPES as readonly unknown[]).includes(f.type)
        : f.kind === 'move' ? f.type === 'move' : false
  const easeOk = (v: unknown): boolean => v === undefined || ANIM_EASES.some((x) => x.id === v)
  return typeOk && easeOk(f.ease) && (f.repeat === undefined || intIn(f.repeat, 0, 50)) && (f.auto === undefined || typeof f.auto === 'boolean') && intIn(f.step, 0, MAX_BUILD_STEPS) && intIn(f.delayMs, 0, MAX_ANIM_DELAY_MS) && intIn(f.durationMs, 50, MAX_ANIM_DURATION_MS) &&
    (f.dx === undefined || numIn(f.dx, -300, 300)) && (f.dy === undefined || numIn(f.dy, -300, 300)) &&
    (f.scale === undefined || numIn(f.scale, 0.05, 10)) && (f.turn === undefined || numIn(f.turn, -3600, 3600)) && (f.opacity === undefined || numIn(f.opacity, 0, 1)) &&
    (f.path === undefined || (f.kind === 'move' && Array.isArray(f.path) && f.path.length === PATH_POINTS * 2 && f.path.every((n) => numIn(n, -300, 300)))) &&
    (f.color === undefined || (typeof f.color === 'string' && /^#[0-9a-f]{6}$/i.test(f.color))) &&
    (f.font === undefined || (typeof f.font === 'string' && f.font.length > 0 && f.font.length <= 100 && !/[;{}<>"\\]/.test(f.font)))
}

export function isElementAnimation(x: unknown): x is ElementAnimation {
  if (typeof x !== 'object' || x === null) return false
  const a = x as Record<string, unknown>
  return ELEMENT_ANIMATIONS.some((t) => t.type === a.type) &&
    intIn(a.delayMs, 0, MAX_ANIM_DELAY_MS) && intIn(a.durationMs, 50, MAX_ANIM_DURATION_MS) &&
    (a.step === undefined || intIn(a.step, 0, MAX_BUILD_STEPS)) &&
    (a.exit === undefined || typeof a.exit === 'boolean') && (a.ease === undefined || ANIM_EASES.some((x) => x.id === a.ease)) &&
    (a.then === undefined || (Array.isArray(a.then) && a.then.length <= MAX_FOLLOW && a.then.every(isAnimFollow)))
}

/** The `animation` CSS value for one element, or undefined when it should simply appear. */
export function elementAnimationCss(a: ElementAnimation | null | undefined): string | undefined {
  if (!a || a.type === 'none') return undefined
  // `both` keeps the element hidden during its delay and leaves it in place afterwards.
  if (a.exit) return `el-exit ${a.durationMs}ms ease ${a.delayMs}ms both`
  return `el-${a.type} ${a.durationMs}ms cubic-bezier(.2,.7,.2,1) ${a.delayMs}ms both`
}

/** Round 80: one later effect in words, for the presentation editor ("Spin 90°", "Motion path (curved), 40% right"). */
export function describeFollow(f: AnimFollow): string {
  if (f.kind === 'enter') return `Comes in (${ELEMENT_ANIMATIONS.find((t) => t.type === f.type)?.label.toLowerCase() ?? f.type})`
  if (f.kind === 'exit') return f.type === 'fade' ? 'Goes out (fade)' : `Goes out (${EXIT_ANIMATIONS.find((t) => t.type === f.type)?.label.toLowerCase() ?? f.type})`
  if (f.kind === 'move') {
    const dir = (v: number | undefined, pos: string, neg: string): string => (v ? `${Math.abs(Math.round(v))}% ${v > 0 ? pos : neg}` : '')
    const where = [dir(f.dx, 'right', 'left'), dir(f.dy, 'down', 'up')].filter(Boolean).join(', ')
    return `${EFFECT_NAMES.move}${f.path ? ' (curved)' : ''}${where ? `, ${where}` : ''}`
  }
  const name = EFFECT_NAMES[f.type] ?? f.type
  if (f.type === 'spin') return `${name} ${Math.round(f.turn ?? 360)}°`
  if (f.type === 'grow') return `${name} to ${Math.round((f.scale ?? 1.5) * 100)}%`
  if (f.type === 'transparency') return `${name} (${Math.round((f.opacity ?? 0.5) * 100)}% shows)`
  if (f.type === 'color') return f.color ? `${name} to ${f.color}` : `${name} (theme colour, not shown)`
  if (f.type === 'font') return f.font ? `${name} to ${f.font}` : name
  return name
}

/** Round 80: the animation after removing later effect `index` (an object with nothing left has no animation at all). */
export function withoutFollow(a: ElementAnimation, index: number): ElementAnimation | null {
  const then = (a.then ?? []).filter((_, i) => i !== index)
  const next: ElementAnimation = { ...a }
  if (then.length) next.then = then; else delete next.then
  return next.type === 'none' && !next.then ? null : next
}

/** How many clicks a slide has: the highest click number among its animations. 0 when it builds by itself or not at all. */
export function maxBuildStep(elements: readonly SlideElement[] | null | undefined): number {
  return (elements ?? []).reduce((m, e) => {
    const a = e.animation
    if (!a) return m
    const own = a.type !== 'none' ? a.step ?? 0 : 0
    return Math.max(m, own, ...(a.then ?? []).map((f) => f.step))
  }, 0)
}

/**
 * What one element does at click number `build`: whether it is hidden, and whether its animation plays right now.
 * Before its click it is hidden; at its click it plays; after it, it simply stays. An element that leaves does the reverse.
 */
export function buildState(a: ElementAnimation | null | undefined, build: number): { hidden: boolean; play: boolean } {
  if (!a || a.type === 'none') return { hidden: false, play: false }
  const step = a.step ?? 0
  if (a.exit) return { hidden: build > step, play: build === step && step > 0 }
  return { hidden: step > build, play: step === build }
}

/** What one object looks like at click number `build`, with everything its effects did on earlier clicks. */
export interface TimelineState {
  hidden: boolean
  animation?: string // CSS animations playing at this click
  vars: Record<string, string> // CSS variables those animations read
  translate?: string; scale?: number; rotate?: number; opacity?: number // where earlier clicks left it (unset = untouched)
  /** Round 80: a colour, filter or underline that an emphasis left on it. */
  color?: string; filter?: string; underline?: boolean
  /** Round 84: italic or a font that a style emphasis left on it. */
  italic?: boolean; font?: string
  /** Round 179: the words come in piece by piece at this click. */
  words?: { type: 'typewriter' | 'words' | 'letters' | 'words-fade'; delayMs: number; durationMs: number }
}

/**
 * Round 78: an object's whole timeline: its first effect (`animation` itself) and the ones after it (`then`), click by click.
 * `size` is the object's own width and height in percent of the slide, to turn a motion path into a move of the object.
 */
export type TimelineFn = (a: ElementAnimation | null | undefined, build: number, size: { w: number; h: number; x?: number; y?: number }, animate?: boolean) => TimelineState
/**
 * Round 179: made by a function that needs nothing from outside it, so the stream page (main/web/pages.ts) runs this very code too.
 * Before, the page played only an object's first effect, all at once: click animations did not wait for their click on the stream.
 */
export function makeTimeline(): TimelineFn {
const PATH_POINTS = 8
// The look a colour emphasis leaves on an object (Round 80).
const FILTERS: Record<string, string> = { darken: 'brightness(0.55)', lighten: 'brightness(1.5)', desaturate: 'grayscale(1)', complementary: 'hue-rotate(180deg)' }
const EASES: Record<string, string> = { smooth: 'cubic-bezier(.2,.7,.2,1)', linear: 'linear', 'ease-in': 'cubic-bezier(.5,0,.75,0)', 'ease-out': 'cubic-bezier(.16,1,.3,1)', spring: 'cubic-bezier(.34,1.56,.64,1)' }
const WORDS = ['typewriter', 'words', 'letters', 'words-fade']
return function timelineState(a, build, size, animate = true): TimelineState {
  const none: TimelineState = { hidden: false, vars: {} }
  if (!a) return none
  const first: AnimFollow[] = a.type === 'none' ? [] : [{ kind: a.exit ? 'exit' : 'enter', type: a.exit ? 'fade' : a.type, step: a.step ?? 0, delayMs: a.delayMs, durationMs: a.durationMs, ...(a.ease ? { ease: a.ease } : {}) }]
  const all = [...first, ...(a.then ?? [])].sort((x, y) => x.step - y.step || x.delayMs - y.delayMs)
  if (all.length === 0) return none
  const vis = all.filter((f) => f.kind === 'enter' || f.kind === 'exit')
  let visible = vis.length === 0 || vis[0].kind !== 'enter'
  let tx = 0, ty = 0, sc = 1, rot = 0, op = 1
  const anims: string[] = []
  const vars: Record<string, string> = {}
  const pct = (d: number, of: number) => `${Math.round((d / Math.max(0.1, of)) * 10000) / 100}%`
  let moved = false, grown = false, turned = false, faded = false, tinted = false
  let came = false, words: TimelineState['words']
  let color: string | undefined, filter: string | undefined, underline = false, italic = false, font: string | undefined
  for (const f of all) {
    if (f.step > build) break
    const now = f.step === build && animate
    const curve = (f.ease && EASES[f.ease]) || EASES.smooth
    const ease = `${f.durationMs}ms ${curve} ${f.delayMs}ms both`
    // From (or to) just outside the slide, whatever the object's place and size.
    const fly = (p: string): boolean => {
      if (f.type.indexOf('fly-') !== 0) return false
      const x = size.x ?? 0, y = size.y ?? 0
      vars[`--${p}x`] = f.type === 'fly-left' ? pct(102 - x, size.w) : f.type === 'fly-right' ? pct(-(x + size.w + 2), size.w) : '0%'
      vars[`--${p}y`] = f.type === 'fly-up' ? pct(102 - y, size.h) : f.type === 'fly-down' ? pct(-(y + size.h + 2), size.h) : '0%'
      return true
    }
    if (f.kind === 'enter') {
      if (f.step < build) visible = true
      else { visible = true; if (now) {
        if (WORDS.indexOf(f.type) >= 0) words = { type: f.type as 'words', delayMs: f.delayMs, durationMs: f.durationMs }
        else if (fly('i')) anims.push(`el-fly ${ease}`)
        else anims.push(f.type === 'appear' ? `el-appear 50ms linear ${f.delayMs}ms both` : `el-${f.type} ${ease}`)
        came = true
      } }
    } else if (f.kind === 'exit') {
      // As before Round 78: an exit on step 0 never plays by itself (the object would vanish as the slide appears).
      // Round 179: one marked `auto` does leave by itself; still pictures (thumbnails, the editor) keep showing it.
      if (f.auto && f.step === 0 && !animate) continue
      if (f.step < build) visible = false
      else if (f.step > 0 || f.auto) {
        if (now) {
          visible = true
          // After an entrance on the same click the way out must not hold the object's look while it waits.
          const fill = came ? 'forwards' : 'both'
          if (f.type === 'fade') anims.push(`el-exit ${f.durationMs}ms ${f.ease ? curve : 'ease'} ${f.delayMs}ms ${fill}`)
          else if (f.type === 'appear') anims.push(`el-exit 50ms linear ${f.delayMs}ms ${fill}`)
          else if (fly('o')) anims.push(`el-fly-out ${f.durationMs}ms ${f.ease ? curve : EASES['ease-in']} ${f.delayMs}ms ${fill}`)
          else anims.push(`el-${f.type} ${f.durationMs}ms ${curve} ${f.delayMs}ms 1 reverse ${fill}`)
        } else visible = false
      }
    } else if (f.kind === 'move') {
      const nx = tx + (f.dx ?? 0), ny = ty + (f.dy ?? 0)
      if (now && !moved && f.path && f.path.length === PATH_POINTS * 2) {
        // Round 80: a curved path follows its curve, through points sampled evenly along it. Round 181: even speed from point to point
        // (the keyframes slow the first and the last bit): with one easing for all, the object stopped and started at every point.
        vars['--p0x'] = pct(tx, size.w); vars['--p0y'] = pct(ty, size.h)
        for (let k = 1; k <= PATH_POINTS; k++) { vars[`--p${k}x`] = pct(tx + f.path[k * 2 - 2], size.w); vars[`--p${k}y`] = pct(ty + f.path[k * 2 - 1], size.h) }
        anims.push(`el-path ${f.durationMs}ms linear ${f.delayMs}ms both`); moved = true
      }
      if (now && !moved) { vars['--tx0'] = pct(tx, size.w); vars['--ty0'] = pct(ty, size.h); anims.push(`el-move ${f.durationMs}ms ${f.ease ? curve : 'ease-in-out'} ${f.delayMs}ms both`); moved = true }
      tx = nx; ty = ny
      if (now) { vars['--tx1'] = pct(tx, size.w); vars['--ty1'] = pct(ty, size.h) }
    } else if (f.type === 'grow' || f.type === 'spin' || f.type === 'transparency') {
      if (f.type === 'grow') {
        if (now && !grown) { vars['--s0'] = String(sc); anims.push(`el-grow ${ease}`); grown = true }
        sc *= f.scale ?? 1.5
        if (now) vars['--s1'] = String(Math.round(sc * 1000) / 1000)
      } else if (f.type === 'spin') {
        if (now && !turned) { vars['--r0'] = `${rot}deg`; anims.push(`el-spin ${f.durationMs}ms ease-in-out ${f.delayMs}ms both`); turned = true }
        rot += f.turn ?? 360
        if (now) vars['--r1'] = `${rot}deg`
      } else {
        if (now && !faded) { vars['--o0'] = String(op); anims.push(`el-transparency ${ease}`); faded = true }
        op = f.opacity ?? 0.5
        if (now) vars['--o1'] = String(op)
      }
    } else if (f.type === 'color' || FILTERS[f.type]) {
      // Round 80: colour emphasis stays after its click. A new colour recolours text and shapes; the others are a filter.
      const before = filter
      if (f.type === 'color') color = f.color ?? color
      else filter = [filter, FILTERS[f.type]].filter(Boolean).join(' ')
      if (now && !tinted && filter !== before) { vars['--f0'] = before ?? 'none'; vars['--f1'] = filter ?? 'none'; anims.push(`el-tint ${ease}`); tinted = true }
    } else if (f.type === 'underline') {
      underline = true
    } else if (f.type === 'italic') {
      italic = true
    } else if (f.type === 'font') {
      font = f.font ?? font
    } else if (now) {
      // Pulse, teeter, flash, bold flash and wave play and end where they started.
      vars['--s1'] ??= String(sc); vars['--r1'] ??= `${rot}deg`
      anims.push(`el-${f.type} ${f.durationMs}ms ease-in-out ${f.delayMs}ms ${f.repeat === undefined || f.repeat === 1 ? '' : f.repeat === 0 ? 'infinite ' : `${f.repeat} `}${f.type === 'flash' ? '' : 'both'}`.trim())
    }
  }
  if (!moved) { vars['--tx1'] = pct(tx, size.w); vars['--ty1'] = pct(ty, size.h) }
  vars['--s1'] ??= String(sc); vars['--r1'] ??= `${rot}deg`
  const out: TimelineState = { hidden: !visible, vars, ...(anims.length ? { animation: anims.join(', ') } : {}) }
  if (tx !== 0 || ty !== 0) out.translate = `${pct(tx, size.w)} ${pct(ty, size.h)}`
  if (sc !== 1) out.scale = sc
  if (rot !== 0) out.rotate = rot
  if (op !== 1) out.opacity = op
  if (color) out.color = color
  if (filter) out.filter = filter
  if (underline) out.underline = true
  if (italic) out.italic = true
  if (font) out.font = font
  if (words) out.words = words
  return out
}
}
export const timelineState: TimelineFn = makeTimeline()


// ---------- One slide's own transition (from a PowerPoint slide, or chosen in the editor) ----------

export interface SlideTransition { type: TransitionType; durationMs: number }
export const isSlideTransition = (x: unknown): x is SlideTransition => {
  if (typeof x !== 'object' || x === null) return false
  const t = x as Record<string, unknown>
  return isTransitionType(t.type) && typeof t.durationMs === 'number' && Number.isInteger(t.durationMs) && t.durationMs >= 0 && t.durationMs <= 3000
}

/** Total time until the last element has finished building in (so the operator knows when a slide is "done"). */
export function buildDurationMs(elements: readonly SlideElement[]): number {
  return elements.reduce((max, e) => (e.animation && e.animation.type !== 'none' ? Math.max(max, e.animation.delayMs + e.animation.durationMs) : max), 0)
}

/** Gives every element the same animation, one after another (top to bottom, then left to right). */
export function buildInOrder(elements: readonly SlideElement[], type: ElementAnimType, stepMs: number, durationMs = 500): SlideElement[] {
  const order = [...elements].sort((a, b) => a.y - b.y || a.x - b.x).map((e) => e.id)
  const step = Math.max(0, Math.min(Math.floor(MAX_ANIM_DELAY_MS / Math.max(1, elements.length)), Math.round(stepMs)))
  return elements.map((e) => ({ ...e, animation: type === 'none' ? null : { type, delayMs: order.indexOf(e.id) * step, durationMs } }))
}

/** Removes every animation from the elements. */
export const clearAnimations = (elements: readonly SlideElement[]): SlideElement[] => elements.map((e) => ({ ...e, animation: null }))

/**
 * The keyframes every renderer needs for the transitions and element animations above.
 * index.css carries a copy for the app windows; the browser-source page injects this string. A test keeps the two in step.
 */
export const ANIMATION_KEYFRAMES_CSS = `
@keyframes fadein { from { opacity: 0 } to { opacity: 1 } }
@keyframes fadeout { from { opacity: 1 } to { opacity: 0 } }
@keyframes pushin { from { transform: translateX(100%) } to { transform: translateX(0) } }
@keyframes pushout { from { transform: translateX(0) } to { transform: translateX(-100%) } }
@keyframes risein { from { transform: translateY(14%); opacity: 0 } to { transform: translateY(0); opacity: 1 } }
@keyframes zoomin { from { transform: scale(.92); opacity: 0 } to { transform: scale(1); opacity: 1 } }
@keyframes wipein { from { clip-path: inset(0 100% 0 0) } to { clip-path: inset(0 0 0 0) } }
@keyframes el-fade { from { opacity: 0 } to { opacity: 1 } }
@keyframes el-slide-up { from { opacity: 0; transform: translateY(12%) } to { opacity: 1; transform: translateY(0) } }
@keyframes el-slide-down { from { opacity: 0; transform: translateY(-12%) } to { opacity: 1; transform: translateY(0) } }
@keyframes el-slide-left { from { opacity: 0; transform: translateX(12%) } to { opacity: 1; transform: translateX(0) } }
@keyframes el-slide-right { from { opacity: 0; transform: translateX(-12%) } to { opacity: 1; transform: translateX(0) } }
@keyframes el-zoom { from { opacity: 0; transform: scale(.85) } to { opacity: 1; transform: scale(1) } }
@keyframes el-pop { 0% { opacity: 0; transform: scale(.7) } 70% { opacity: 1; transform: scale(1.06) } 100% { opacity: 1; transform: scale(1) } }
@keyframes el-appear { from { opacity: 0 } to { opacity: 1 } }
@keyframes el-exit { from { opacity: 1 } to { opacity: 0 } }
@keyframes el-move { from { translate: var(--tx0) var(--ty0) } to { translate: var(--tx1) var(--ty1) } }
@keyframes el-grow { from { scale: var(--s0) } to { scale: var(--s1) } }
@keyframes el-spin { from { rotate: var(--r0) } to { rotate: var(--r1) } }
@keyframes el-transparency { from { opacity: var(--o0) } to { opacity: var(--o1) } }
@keyframes el-pulse { 0%, 100% { scale: var(--s1) } 50% { scale: calc(var(--s1) * 1.12) } }
@keyframes el-teeter { 0%, 100% { rotate: var(--r1) } 20%, 60% { rotate: calc(var(--r1) + 5deg) } 40%, 80% { rotate: calc(var(--r1) - 5deg) } }
@keyframes el-flash { 0%, 50%, 100% { opacity: 1 } 25%, 75% { opacity: .1 } }
@keyframes el-path { 0% { translate: var(--p0x) var(--p0y); animation-timing-function: cubic-bezier(.5,0,.5,.5) } 12.5% { translate: var(--p1x) var(--p1y) } 25% { translate: var(--p2x) var(--p2y) } 37.5% { translate: var(--p3x) var(--p3y) } 50% { translate: var(--p4x) var(--p4y) } 62.5% { translate: var(--p5x) var(--p5y) } 75% { translate: var(--p6x) var(--p6y) } 87.5% { translate: var(--p7x) var(--p7y); animation-timing-function: cubic-bezier(.5,.5,.5,1) } 100% { translate: var(--p8x) var(--p8y) } }
@keyframes el-boldflash { 0%, 100% { scale: var(--s1) } 30%, 60% { scale: calc(var(--s1) * 1.05); filter: brightness(1.35) contrast(1.2) } }
@keyframes el-wave { 0%, 100% { translate: var(--tx1) var(--ty1) } 25% { translate: var(--tx1) calc(var(--ty1) - 6%) } 75% { translate: var(--tx1) calc(var(--ty1) + 6%) } }
@keyframes el-tint { from { filter: var(--f0) } to { filter: var(--f1) } }
@keyframes el-wipe-from-left { from { clip-path: inset(-50% 100% -50% -50%) } to { clip-path: inset(-50%) } }
@keyframes el-wipe-from-right { from { clip-path: inset(-50% -50% -50% 100%) } to { clip-path: inset(-50%) } }
@keyframes el-wipe-from-top { from { clip-path: inset(-50% -50% 100% -50%) } to { clip-path: inset(-50%) } }
@keyframes el-wipe-from-bottom { from { clip-path: inset(100% -50% -50% -50%) } to { clip-path: inset(-50%) } }
@keyframes dropin { from { transform: translateY(-100%) } to { transform: translateY(0) } }
@keyframes circlein { from { clip-path: circle(0% at 50% 50%) } to { clip-path: circle(75% at 50% 50%) } }
@keyframes el-bounce { 0% { opacity: 0; transform: scale(.3) } 55% { opacity: 1; transform: scale(1.08) } 75% { transform: scale(.96) } 100% { opacity: 1; transform: scale(1) } }
@keyframes el-drop { 0% { opacity: 0; transform: translateY(-70%) } 60% { opacity: 1; transform: translateY(5%) } 80% { transform: translateY(-2%) } 100% { opacity: 1; transform: translateY(0) } }
@keyframes el-flip { from { opacity: 0; transform: perspective(1200px) rotateY(-90deg) } to { opacity: 1; transform: perspective(1200px) rotateY(0deg) } }
@keyframes el-spin-in { from { opacity: 0; transform: rotate(-180deg) scale(.4) } to { opacity: 1; transform: rotate(0deg) scale(1) } }
@keyframes el-swing { 0% { opacity: 0; transform: rotate(-14deg) } 45% { opacity: 1; transform: rotate(7deg) } 70% { transform: rotate(-3deg) } 100% { opacity: 1; transform: rotate(0deg) } }
@keyframes el-stretch { from { opacity: 0; transform: scaleX(0) } to { opacity: 1; transform: scaleX(1) } }
@keyframes el-blur { from { opacity: 0; filter: blur(22px) } to { opacity: 1; filter: blur(0px) } }
@keyframes el-fly { from { transform: translate(var(--ix), var(--iy)) } to { transform: translate(0, 0) } }
@keyframes el-fly-out { from { transform: translate(0, 0) } to { transform: translate(var(--ox), var(--oy)) } }
@keyframes el-float { 0%, 100% { translate: var(--tx1) var(--ty1) } 50% { translate: var(--tx1) calc(var(--ty1) - 5%) } }
@keyframes el-shake { 0%, 100% { translate: var(--tx1) var(--ty1) } 15%, 45%, 75% { translate: calc(var(--tx1) - 2%) var(--ty1) } 30%, 60%, 90% { translate: calc(var(--tx1) + 2%) var(--ty1) } }
@keyframes backin { from { transform: translateX(-100%) } to { transform: translateX(0) } }
@keyframes backout { from { transform: translateX(0) } to { transform: translateX(100%) } }
@keyframes liftin { from { transform: translateY(100%) } to { transform: translateY(0) } }
@keyframes liftout { from { transform: translateY(0) } to { transform: translateY(-100%) } }
@keyframes splitin { from { clip-path: inset(0 50% 0 50%) } to { clip-path: inset(0 0 0 0) } }
@keyframes diagonalin { from { clip-path: polygon(0 0, 0 0, -100% 100%, -100% 100%) } to { clip-path: polygon(0 0, 200% 0, 100% 100%, -100% 100%) } }
@keyframes diamondin { from { clip-path: polygon(50% 50%, 50% 50%, 50% 50%, 50% 50%) } to { clip-path: polygon(50% -50%, 150% 50%, 50% 150%, -50% 50%) } }
@keyframes blurin { from { opacity: 0; filter: blur(18px) } to { opacity: 1; filter: blur(0px) } }
@keyframes farin { from { transform: scale(1.18); opacity: 0 } to { transform: scale(1); opacity: 1 } }
@keyframes splitout { from { clip-path: polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, 50% 0, 50% 100%, 50% 100%, 50% 0, 0 0) } to { clip-path: polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, 0 0, 0 100%, 100% 100%, 100% 0, 0 0) } }
@keyframes diagonalout { from { clip-path: polygon(0 0, 300% 0, 300% 100%, -100% 100%) } to { clip-path: polygon(200% 0, 300% 0, 300% 100%, 100% 100%) } }
@keyframes diamondout { from { clip-path: polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, 50% 50%, 50% 50%, 50% 50%, 50% 50%, 50% 50%, 0 0) } to { clip-path: polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, 50% -50%, 150% 50%, 50% 150%, -50% 50%, 50% -50%, 0 0) } }
@keyframes wipeout { from { clip-path: inset(0 0 0 0) } to { clip-path: inset(0 0 0 100%) } }
@keyframes coverout { from { clip-path: inset(0 0 0 0) } to { clip-path: inset(0 100% 0 0) } }
@keyframes dropout { from { clip-path: inset(0 0 0 0) } to { clip-path: inset(100% 0 0 0) } }
@property --hole { syntax: '<percentage>'; inherits: false; initial-value: 0% }
@keyframes circleout { from { --hole: 0% } to { --hole: 106.07% } }
@keyframes turnin { from { transform: perspective(calc(var(--sw, 1920) * 1.25px)) rotateY(80deg); opacity: 0 } 35% { opacity: 1 } to { transform: perspective(calc(var(--sw, 1920) * 1.25px)) rotateY(0deg); opacity: 1 } }
@keyframes el-tilt-up { from { opacity: 0; transform: perspective(calc(var(--sw, 1920) * .625px)) translateY(20%) rotateX(-70deg) } to { opacity: 1; transform: perspective(calc(var(--sw, 1920) * .625px)) translateY(0) rotateX(0deg) } }
@keyframes el-turn-over { from { opacity: 0; transform: perspective(calc(var(--sw, 1920) * .625px)) rotateX(90deg) } 60% { opacity: 1; transform: perspective(calc(var(--sw, 1920) * .625px)) rotateX(-12deg) } to { opacity: 1; transform: perspective(calc(var(--sw, 1920) * .625px)) rotateX(0deg) } }
@keyframes el-whirl { from { opacity: 0; transform: perspective(calc(var(--sw, 1920) * .625px)) rotateY(-360deg) scale(.5) } 40% { opacity: 1 } to { opacity: 1; transform: perspective(calc(var(--sw, 1920) * .625px)) rotateY(0deg) scale(1) } }
@keyframes el-roll { from { opacity: 0; transform: translateX(-60%) rotate(-120deg) } to { opacity: 1; transform: translateX(0) rotate(0deg) } }
@keyframes el-grow-up { from { opacity: 0; transform: translateY(50%) scaleY(0) } 15% { opacity: 1 } to { opacity: 1; transform: translateY(0) scaleY(1) } }
@keyframes el-unfold { from { opacity: 0; transform: scaleY(0) } 15% { opacity: 1 } to { opacity: 1; transform: scaleY(1) } }
@keyframes el-zoom-out { from { opacity: 0; transform: scale(1.6) } to { opacity: 1; transform: scale(1) } }
@keyframes el-stamp { 0% { opacity: 0; transform: scale(2.4) rotate(-10deg) } 55% { opacity: 1; transform: scale(.94) rotate(0deg) } 75% { transform: scale(1.03) } 100% { opacity: 1; transform: scale(1) } }
@keyframes el-dash { 0% { opacity: 0; transform: translateX(60%) skewX(-24deg) } 60% { opacity: 1; transform: translateX(-3%) skewX(12deg) } 80% { transform: translateX(1%) skewX(-4deg) } 100% { opacity: 1; transform: translateX(0) skewX(0deg) } }
@keyframes el-jelly-in { 0% { opacity: 0; transform: scale(.4, .4) } 35% { opacity: 1; transform: scale(1.18, .84) } 55% { transform: scale(.9, 1.1) } 75% { transform: scale(1.05, .96) } 100% { opacity: 1; transform: scale(1, 1) } }
@keyframes el-drift { from { opacity: 0; transform: translateY(30%) scale(.97); filter: blur(8px) } to { opacity: 1; transform: translateY(0) scale(1); filter: blur(0px) } }
@keyframes el-shine-in { 0% { opacity: 0; filter: brightness(4) blur(12px) } 45% { opacity: 1; filter: brightness(2.2) blur(3px) } 100% { opacity: 1; filter: brightness(1) blur(0px) } }
@keyframes el-iris { from { clip-path: circle(0% at 50% 50%) } to { clip-path: circle(150% at 50% 50%) } }
@keyframes el-split { from { clip-path: inset(-50% 50% -50% 50%) } to { clip-path: inset(-50%) } }
@keyframes el-diamond { from { clip-path: polygon(50% 50%, 50% 50%, 50% 50%, 50% 50%) } to { clip-path: polygon(50% -200%, 300% 50%, 50% 300%, -200% 50%) } }
@keyframes el-heartbeat { 0%, 28%, 56%, 100% { scale: var(--s1) } 14%, 42% { scale: calc(var(--s1) * 1.14) } }
@keyframes el-breathe { 0%, 100% { scale: var(--s1); opacity: 1 } 50% { scale: calc(var(--s1) * 1.05); opacity: .78 } }
@keyframes el-hop { 0%, 60%, 100% { translate: var(--tx1) var(--ty1) } 25% { translate: var(--tx1) calc(var(--ty1) - 18%) } 78% { translate: var(--tx1) calc(var(--ty1) - 6%) } }
@keyframes el-tada { 0%, 100% { scale: var(--s1); rotate: var(--r1) } 15% { scale: calc(var(--s1) * .92); rotate: calc(var(--r1) - 3deg) } 35%, 55%, 75% { scale: calc(var(--s1) * 1.1); rotate: calc(var(--r1) + 3deg) } 45%, 65%, 85% { scale: calc(var(--s1) * 1.1); rotate: calc(var(--r1) - 3deg) } }
@keyframes el-sway { 0%, 100% { rotate: var(--r1) } 25% { rotate: calc(var(--r1) + 2.5deg) } 75% { rotate: calc(var(--r1) - 2.5deg) } }
@keyframes el-nudge { 0%, 100% { translate: var(--tx1) var(--ty1) } 50% { translate: calc(var(--tx1) + 6%) var(--ty1) } }
@keyframes el-shine { 50% { filter: brightness(1.7) } }
@keyframes el-colours { from { filter: hue-rotate(0deg) } to { filter: hue-rotate(360deg) } }
@keyframes el-turn { from { rotate: var(--r1); animation-timing-function: linear } to { rotate: calc(var(--r1) + 360deg) } }
`

/** Round 179: how long click `step` of a slide takes until everything on it has settled (what repeats for ever counts once). */
export function stepDurationMs(elements: readonly SlideElement[], step: number): number {
  let max = 0
  for (const e of elements) {
    const a = e.animation
    if (!a) continue
    if (a.type !== 'none' && (a.step ?? 0) === step && !(a.exit && step === 0)) max = Math.max(max, a.delayMs + (a.type === 'appear' ? 0 : a.durationMs))
    for (const f of a.then ?? []) if (f.step === step) max = Math.max(max, f.delayMs + f.durationMs * Math.max(1, f.repeat ?? 1))
  }
  return max
}
/** Round 179: the same slide with every click played by itself, one after another: for announcement loops, where nobody clicks. */
export function withoutClicks(elements: SlideElement[]): SlideElement[] {
  const steps = maxBuildStep(elements)
  if (steps === 0) return elements
  const at: number[] = [0]
  for (let i = 0; i < steps; i++) at.push(at[i] + stepDurationMs(elements, i) + 150)
  return elements.map((e) => {
    const a = e.animation
    if (!a) return e
    const step = a.step ?? 0
    const then: AnimFollow[] = (a.then ?? []).map((f) => ({ ...f, step: 0, delayMs: f.delayMs + at[f.step], ...(f.kind === 'exit' && f.step > 0 ? { auto: true } : {}) }))
    // An object whose first effect is its way out has no entrance: the way out joins the later effects.
    if (a.exit) return { ...e, animation: { type: 'none' as const, delayMs: 0, durationMs: 0, then: [...(step > 0 ? [{ kind: 'exit' as const, type: 'fade' as const, step: 0, delayMs: a.delayMs + at[step], durationMs: a.durationMs, auto: true }] : []), ...then] } }
    return { ...e, animation: { ...a, step: 0, delayMs: a.delayMs + at[step], ...(then.length ? { then } : {}) } }
  })
}
