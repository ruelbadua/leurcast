import { LiveInput } from './LiveInput'
import { useEffect, useState } from 'react'
import { countdownEnded, countdownTimer, formatTimer, msUntilTime, runtimeOf, timerValue } from '@shared/overlays'
import { fillBackground } from '@shared/design'
import type { CountdownScreen, OverlayState } from '@shared/types'
import { COUNTDOWN_CSS, inFinalSeconds, PER_SECOND, ringFraction, countdownBackground } from '@shared/countdownFx'
import { isMotionId } from '@shared/motionLoops'
import { mediaUrl, MotionLoopView } from './OutputView'
import { CountdownDesignView } from './CountdownDesign'
import { useLayoutEffect, useRef } from 'react'
import { CD_ENTER_CSS, cdAlertOn, cdTimeText, cdVisible, findCustomDesign, timerBoxText, type CdElement, type CustomCountdownDesign } from '@shared/countdownCustom'

const ALERT = '#ff4d4f'
const fill = { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' } as const

/**
 * The countdown's picture or video. A picture is drawn as a picture and a video plays (muted, looping) on the screens; previews
 * show a still. Countdowns saved before the kind was recorded try the file as a picture first and play it as a video if it is one.
 */
function CountdownPicture({ id, kind, still }: { id: number; kind?: 'image' | 'video'; still: boolean }) {
  const [k, setK] = useState<'image' | 'video'>(kind ?? 'image')
  useEffect(() => { setK(kind ?? 'image') }, [id, kind])
  if (k === 'image') return <img src={mediaUrl('asset', id)} alt="" draggable={false} style={fill} onError={() => { if (!kind) setK('video') }} />
  if (still) return <img src={mediaUrl('thumb', id)} alt="" draggable={false} style={fill} />
  return <video src={mediaUrl('asset', id)} autoPlay muted loop playsInline style={fill} />
}

/** The countdown screen: a background, a caption and the big time. Used live (audience, stage) and in the Countdown window's preview. */
export function CountdownView({ cd, overlay, now, w, h, still = true, frozenMs, designs }: {
  cd: CountdownScreen; overlay: OverlayState; now: number; w: number; h: number; still?: boolean
  /** Show this value instead of the running timer (the editor's preview of a stopped countdown). */
  frozenMs?: number
  /** Round 58: the designs made in the Countdown designer (settings.countdownDesigns), for a countdown that uses one. */
  designs?: readonly CustomCountdownDesign[]
}) {
  const custom = findCustomDesign(designs, cd.design)
  if (custom) return <LiveCustomCountdown design={custom} cd={cd} overlay={overlay} now={now} w={w} h={h} still={still} frozenMs={frozenMs} />
  if (cd.design?.startsWith('custom:')) cd = { ...cd, design: null } // the design was deleted: the plain countdown
  if (cd.design) return <DesignedCountdown cd={cd} overlay={overlay} now={now} frozenMs={frozenMs} />
  const def = countdownTimer(cd)
  const v = timerValue(def, runtimeOf(overlay, def.id), now)
  const ms = frozenMs ?? v.ms
  const ended = frozenMs === undefined && countdownEnded(cd, runtimeOf(overlay, def.id), ms)
  const time = cd.mode === 'clock' ? new Date(now).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : formatTimer({ ...v, ms })
  const family = `"${cd.fontFamily}", "Segoe UI", system-ui, sans-serif`
  const anim = ended ? 'none' : cd.animation ?? 'none'
  const alert = !!cd.finalAlert && !ended && frozenMs === undefined && inFinalSeconds(cd.mode, ms)
  const color = alert ? ALERT : cd.color
  const shadow = cd.shadow ? '0 4px 18px rgba(0,0,0,0.65)' : 'none'
  const unit = h / 13
  const bg = cd.bgColor2 ? countdownBackground(cd) : fillBackground({ type: 'solid', color: cd.bgColor })
  const motion = cd.bgMotion && isMotionId(cd.bgMotion) ? cd.bgMotion : null
  const camera = cd.bgCamera ?? null
  const hasPicture = camera !== null || motion !== null || cd.bgAssetId !== null
  // Per-second effects replay on each new second: the key changes, so the element is drawn again and its animation restarts.
  const second = cd.mode === 'clock' || frozenMs !== undefined ? Math.floor(now / 1000) : Math.ceil(ms / 1000) // a stopped preview still shows the effect
  const cls = alert ? 'cd-alert' : anim !== 'none' && anim !== 'ring' ? `cd-${anim}` : ''
  const ring = anim === 'ring'
  const d = Math.min(h * 0.62, w * 0.5) * (cd.timeScale / 100) // the ring's diameter
  const timeSize = ring ? Math.round(d * (time.length > 5 ? 0.2 : 0.27)) : Math.round(unit * (ended ? 2.2 : 4.6) * (cd.timeScale / 100))
  const timeEl = (
    <div key={PER_SECOND.includes(anim) || alert ? second : undefined} className={cls}
      style={{ fontSize: timeSize, fontWeight: cd.bold ? 800 : 500, textShadow: shadow, lineHeight: 1, fontVariantNumeric: 'tabular-nums', color, display: 'inline-block' }}>
      {ended ? cd.endText : time}
    </div>
  )
  const stroke = Math.max(3, d * 0.028)
  const r = (d - stroke) / 2
  const circ = 2 * Math.PI * r
  const left = ringFraction(cd.mode, ms, cd.durationSec, now)
  return (
    <div className={cd.bgColor2 && cd.bgGradient?.animate && !hasPicture ? 'cd-grad' : undefined} style={{ position: 'absolute', inset: 0, width: w, height: h, background: bg, overflow: 'hidden', fontFamily: family, color: cd.color }}>
      <style>{COUNTDOWN_CSS}</style>
      {camera ? <div style={{ position: 'absolute', inset: 0 }}><LiveInput still={still} h={h} input={{ ...camera, audio: false }} /></div>
        : motion !== null ? <MotionLoopView id={motion} /> : cd.bgAssetId !== null && <CountdownPicture id={cd.bgAssetId} kind={cd.bgKind} still={still} />}
      {hasPicture && cd.bgDim > 0 && <div style={{ position: 'absolute', inset: 0, background: `rgba(0,0,0,${cd.bgDim / 100})` }} />}
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: unit * 0.4, textAlign: 'center', padding: '4%', boxSizing: 'border-box' }}>
        {cd.caption && !ended && <div style={{ fontSize: Math.round(unit * 0.9 * (cd.captionScale / 100)), fontWeight: cd.bold ? 700 : 400, textShadow: shadow, lineHeight: 1.15 }}>{cd.caption}</div>}
        {ring && !ended ? (
          <div style={{ position: 'relative', width: d, height: d, display: 'grid', placeItems: 'center', flexShrink: 0 }}>
            <svg width={d} height={d} viewBox={`0 0 ${d} ${d}`} style={{ position: 'absolute', inset: 0, transform: 'rotate(-90deg)', filter: cd.shadow ? 'drop-shadow(0 3px 10px rgba(0,0,0,.5))' : undefined }} aria-hidden>
              <circle cx={d / 2} cy={d / 2} r={r} fill="none" stroke={color} strokeOpacity={0.22} strokeWidth={stroke} />
              <circle className="cd-ring-arc" cx={d / 2} cy={d / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={circ} strokeDashoffset={circ * (1 - left)} />
            </svg>
            {timeEl}
          </div>
        ) : timeEl}
      </div>
    </div>
  )
}

/**
 * Round 44: the countdown drawn by a built-in design. The length is the countdown's own (any number of minutes); "to a time"
 * countdowns use the time that was left when the screen first showed it, and the clock shows hours and minutes.
 */
/** Where a built-in design's own clock should be: its length, the time left, how far in, and whether it runs on its own. */
export interface BuiltinClock { lengthSec: number; secLeft: number; elapsedSec: number; running: boolean }

function useBuiltinClock(cd: CountdownScreen, overlay: OverlayState, now: number, frozenMs?: number): BuiltinClock {
  const def = countdownTimer(cd)
  const rt = runtimeOf(overlay, def.id)
  const v = timerValue(def, rt, now)
  const toTimeLen = useRef(0)
  let length = cd.durationSec, left = (frozenMs ?? v.ms) / 1000, running = frozenMs === undefined && rt.status === 'running'
  if (cd.mode === 'toTime') {
    if (frozenMs === undefined) left = msUntilTime(cd.toTime, now) / 1000 // past zero it goes on in, as after a countdown of so many minutes
    toTimeLen.current = Math.max(toTimeLen.current, Math.ceil(left), 60)
    length = toTimeLen.current
    running = frozenMs === undefined
  } else if (cd.mode === 'clock') {
    const d = new Date(now)
    return { lengthSec: 3600, secLeft: d.getHours() * 60 + d.getMinutes(), elapsedSec: (now / 1000) % 3600, running: true }
  }
  const elapsed = frozenMs !== undefined || cd.mode === 'toTime' ? length - left
    : (rt.elapsedMs + (rt.status === 'running' && rt.startedAt !== null ? now - rt.startedAt : 0)) / 1000
  return { lengthSec: length, secLeft: Math.max(0, left), elapsedSec: elapsed, running }
}

/** Round 58/60: a design of your own, on the screens: the timer's time, and the built-in design's clock when it is drawn over one. */
function LiveCustomCountdown({ design, cd, overlay, now, w, h, still, frozenMs }: {
  design: CustomCountdownDesign; cd: CountdownScreen; overlay: OverlayState; now: number; w: number; h: number; still: boolean; frozenMs?: number
}) {
  const def = countdownTimer(cd)
  const v = timerValue(def, runtimeOf(overlay, def.id), now)
  const ms = frozenMs ?? v.ms
  const ended = frozenMs === undefined && countdownEnded(cd, runtimeOf(overlay, def.id), ms)
  const clock = cd.mode === 'clock' ? new Date(now).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : null
  const builtin = useBuiltinClock(cd, overlay, now, frozenMs)
  return <CustomCountdownView design={design} ms={ms} ended={ended} clock={clock} fraction={ringFraction(cd.mode, ms, cd.durationSec, now)} w={w} h={h} still={still} builtinClock={builtin} />
}

function DesignedCountdown({ cd, overlay, now, frozenMs }: { cd: CountdownScreen; overlay: OverlayState; now: number; frozenMs?: number }) {
  const c = useBuiltinClock(cd, overlay, now, frozenMs)
  return <CountdownDesignView id={cd.design as string} lengthSec={c.lengthSec} look={cd.designLook} secLeft={c.secLeft} elapsedSec={c.elapsedSec} running={c.running} />
}

/**
 * Round 58: a countdown made in the Countdown designer: its background, then each box in order (words, the timer in its format,
 * shapes and the progress bar or ring). Sizes are shares of the screen, so it looks the same on every screen and in the previews.
 */
export function CustomCountdownView({ design, ms, ended, clock, fraction, w, h, still = true, selected, builtinClock, animate = true, entrances = animate }: {
  design: CustomCountdownDesign; ms: number; ended: boolean; clock: string | null; fraction: number; w: number; h: number; still?: boolean
  /** The designer marks the box being edited (hidden boxes are drawn faintly there). */
  selected?: string | null
  /** Round 60: the built-in design's own clock, when the design is drawn over one (otherwise it is worked out from `ms`). */
  builtinClock?: BuiltinClock
  /** Round 60: false for small thumbnails: no entrances and no moving boxes. */
  animate?: boolean
  /** Whether boxes come in with their entrances (the designer plays them only on Replay, so a box being edited stays in view). */
  entrances?: boolean
}) {
  const b = design.background
  const bg = b.kind === 'none' || b.kind === 'builtin' ? (b.kind === 'builtin' ? '#000' : 'transparent') : b.kind === 'gradient' ? `linear-gradient(${b.angle}deg, ${b.color}, ${b.color2})` : b.color
  const motion = b.kind === 'motion' && b.motion && isMotionId(b.motion) ? b.motion : null
  const picture = b.kind === 'image' && b.assetId !== null ? b.assetId : null
  const builtin = b.kind === 'builtin' && b.builtin ? b.builtin : null
  const secLeft = Math.max(0, ms / 1000)
  const bc = builtinClock ?? { lengthSec: Math.max(60, Math.ceil(secLeft / Math.max(0.0001, fraction || 1))), secLeft, elapsedSec: 0, running: false }
  if (!builtinClock) bc.elapsedSec = bc.lengthSec - secLeft
  const second = Math.ceil(ms / 1000)
  let endShown = false
  return (
    <div data-custom-countdown={design.id} style={{ position: 'absolute', inset: 0, width: w, height: h, background: bg, overflow: 'hidden' }}>
      <style>{COUNTDOWN_CSS + CD_ENTER_CSS}</style>
      {builtin !== null && <CountdownDesignView id={builtin} lengthSec={bc.lengthSec} look={b.look} secLeft={bc.secLeft} elapsedSec={bc.elapsedSec} running={bc.running} hideDigits={!!b.hideDigits} />}
      {motion !== null && <MotionLoopView id={motion} />}
      {picture !== null && <CountdownPicture id={picture} kind={b.assetKind} still={still} />}
      {(motion !== null || picture !== null || builtin !== null) && b.dim > 0 && <div style={{ position: 'absolute', inset: 0, background: `rgba(0,0,0,${b.dim / 100})` }} />}
      {design.elements.map((e) => {
        const designer = selected !== undefined
        const vis = cdVisible(e, ended, clock !== null ? null : Math.ceil(ms / 1000 - 1e-6))
        if (!vis && !designer) return null
        let text = ''
        if (e.kind === 'text') text = e.text
        if (e.kind === 'timer') {
          if (clock !== null) text = clock
          else if (ended) {
            // At zero the first full timer shows the design's end words; split minutes and seconds show 00.
            if (e.format === 'minutes' || e.format === 'seconds') text = '00'
            else if (!endShown) { text = design.endText; endShown = true } else text = ''
          } else text = timerBoxText(e, cdTimeText(ms, e.format))
        }
        return <CdBox key={e.id} e={e} text={text} fraction={fraction} w={w} h={h} faint={!vis && designer} animate={animate} entrances={entrances} second={second} alert={cdAlertOn(e, ms, ended)} />
      })}
    </div>
  )
}

/** The box's place on the screen (with its rotation and opacity), then its entrance, then what is in it. */
function CdBox({ e, text, fraction, w, h, faint, animate, entrances, second, alert }: {
  e: CdElement; text: string; fraction: number; w: number; h: number; faint: boolean; animate: boolean; entrances: boolean; second: number; alert: boolean
}) {
  const bw = (e.w / 100) * w, bh = (e.h / 100) * h
  const place: React.CSSProperties = {
    position: 'absolute', left: `${e.x}%`, top: `${e.y}%`, width: `${e.w}%`, height: `${e.h}%`, opacity: (faint ? 0.35 : 1) * (e.opacity / 100),
    transform: e.rotation ? `rotate(${e.rotation}deg)` : undefined
  }
  const enter = entrances && e.enter && e.enter !== 'none' ? e.enter : null
  const enterStyle: React.CSSProperties = { position: 'absolute', inset: 0, animation: enter ? `cde-${enter} ${e.enterDuration ?? 0.8}s cubic-bezier(.2,.8,.3,1) ${e.enterDelay ?? 0}s both` : undefined }
  // The box's own animation: a loop runs on; one that plays on each new second starts again (the key changes) every second.
  const anim = animate && e.anim && e.anim !== 'none' ? e.anim : null
  const cls = alert && animate ? 'cd-alert' : anim ? `cd-${anim}` : undefined
  const perSecond = (anim && PER_SECOND.includes(anim)) || alert
  return (
    <div style={place} data-cd-box-anim={anim ?? undefined} data-cd-enter={enter ?? undefined}>
      <div style={enterStyle}>
        <CdContent key={perSecond ? second : undefined} e={e} text={text} fraction={fraction} h={h} bw={bw} bh={bh} cls={cls} alert={alert} />
      </div>
    </div>
  )
}

function CdContent({ e, text, fraction, h, bw, bh, cls, alert }: { e: CdElement; text: string; fraction: number; h: number; bw: number; bh: number; cls?: string; alert: boolean }) {
  const radius = e.style === 'ellipse' ? '50%' : `${(e.radius / 100) * Math.min(bw, bh)}px`
  const border = e.border > 0 && e.kind !== 'progress' ? `${Math.max(1, (e.border / 1000) * h)}px solid ${e.borderColor}` : undefined
  const hexA = (c: string, a: number) => `${c}${Math.round(Math.max(0, Math.min(1, a)) * 255).toString(16).padStart(2, '0')}`
  const fill = e.fill ? hexA(e.fill, e.fillOpacity / 100) : 'transparent'
  const box: React.CSSProperties = { position: 'absolute', inset: 0, boxSizing: 'border-box' }
  if (e.kind === 'progress') {
    const f = Math.max(0, Math.min(1, fraction))
    if (e.style === 'ring') {
      const d = Math.min(bw, bh), sw = Math.max(2, ((e.border || 8) / 100) * d), r = (d - sw) / 2, c = 2 * Math.PI * r
      return (
        <div className={cls} style={{ ...box, display: 'grid', placeItems: 'center' }}>
          <svg width={d} height={d} viewBox={`0 0 ${d} ${d}`} style={{ transform: 'rotate(-90deg)' }} aria-hidden>
            <circle cx={d / 2} cy={d / 2} r={r} fill="none" stroke={e.trackColor} strokeOpacity={0.22} strokeWidth={sw} />
            <circle cx={d / 2} cy={d / 2} r={r} fill="none" stroke={e.color} strokeWidth={sw} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - f)} style={{ transition: 'stroke-dashoffset 0.9s linear' }} />
          </svg>
        </div>
      )
    }
    return (
      <div className={cls} style={{ ...box, borderRadius: radius, background: hexA(e.trackColor, 0.22), overflow: 'hidden' }}>
        <div style={{ width: `${f * 100}%`, height: '100%', background: e.color, borderRadius: radius, transition: 'width 0.9s linear' }} />
      </div>
    )
  }
  return <CdTextBox e={e} text={text} h={h} bw={bw} bh={bh} box={box} radius={radius} fill={fill} border={border} cls={cls} color={alert ? (e.alertColor ?? ALERT) : e.color} />
}

/** A text, timer or shape box. Words that would spill out of the box (a long line, "We begin in {time}" at a big size) shrink until they fit. */
function CdTextBox({ e, text, h, bw, bh, box, radius, fill, border, cls, color }: {
  e: CdElement; text: string; h: number; bw: number; bh: number; box: React.CSSProperties; radius: string; fill: string; border: string | undefined; cls?: string; color: string
}) {
  const base = (e.size / 100) * h
  const ref = useRef<HTMLSpanElement>(null)
  const [fit, setFit] = useState(1)
  // Measure again when anything that changes the words' size changes (not every second: a timer's digits keep the same width).
  useLayoutEffect(() => {
    const el = ref.current, parent = el?.parentElement
    if (!el || !parent || !parent.clientHeight) { setFit(1); return }
    let f = 1
    el.style.fontSize = `${base}px`
    while (f > 0.2 && (el.offsetHeight > parent.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1)) { f *= 0.92; el.style.fontSize = `${base * f}px` }
    setFit(f)
  }, [base, text.length, bw, bh, e.fontFamily, e.bold, e.italic, e.uppercase, e.letterSpacing, e.lineHeight, e.outline])
  const shadow = e.shadow ? `0 ${h * 0.004}px ${h * 0.014}px rgba(0,0,0,0.6)` : undefined
  const shape = e.kind === 'shape'
  return (
    <div className={shape ? cls : undefined} style={{ ...box, borderRadius: radius, background: fill, border, boxShadow: shape && e.shadow ? `0 ${h * 0.008}px ${h * 0.03}px rgba(0,0,0,0.45)` : undefined,
      display: 'flex', alignItems: e.vAlign === 'top' ? 'flex-start' : e.vAlign === 'bottom' ? 'flex-end' : 'center',
      justifyContent: e.align === 'left' ? 'flex-start' : e.align === 'right' ? 'flex-end' : 'center', padding: shape ? 0 : `0 ${h * 0.01}px` }}>
      {!shape && text !== '' && (
        <span ref={ref} className={cls} data-cd-fit={fit < 1 ? fit.toFixed(2) : undefined} style={{
          display: 'block', fontFamily: `"${e.fontFamily}", "Segoe UI", system-ui, sans-serif`, fontSize: base * fit, color, fontWeight: e.bold ? 800 : 400,
          fontStyle: e.italic ? 'italic' : 'normal', textDecoration: e.underline ? 'underline' : 'none', textTransform: e.uppercase ? 'uppercase' : 'none',
          letterSpacing: `${e.letterSpacing / 100}em`, lineHeight: e.lineHeight / 100, textAlign: e.align, whiteSpace: 'pre-wrap', textShadow: shadow,
          fontVariantNumeric: e.kind === 'timer' ? 'tabular-nums' : undefined, WebkitTextStroke: e.outline > 0 ? `${e.outline / 100}em ${e.outlineColor}` : undefined,
          paintOrder: e.outline > 0 ? 'stroke fill' : undefined, width: '100%', transformOrigin: '50% 50%'
        }}>{text}</span>
      )}
    </div>
  )
}
