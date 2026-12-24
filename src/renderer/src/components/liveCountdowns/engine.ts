// @ts-nocheck
/**
 * Round 64: the engine behind the premium live countdowns (a ring that empties around the time, sparks, shock waves in the last ten
 * seconds, a burst at zero and animated digits), ported from the supplied designs. The original ran on its own clock with keyboard
 * controls; here LeurCast's timer drives it (`get()` is read every frame), so every screen shows the same time, pausing and joining
 * late included. It draws in 1920×1080 units scaled to the canvas, so small previews cost little.
 *
 * Returns a function that stops it.
 */
export interface LiveFrameState {
  /** Seconds left as the timer shows them, and the countdown's length. */
  secLeft: number
  lengthSec: number
  /** Seconds into the countdown (moves on its own between updates while running). */
  elapsedSec: number
  running: boolean
  /** Words above the time ('' for none). */
  label: string
  hideDigits: boolean
}
/**
 * Round 65: how hard the live countdowns work. 'full' draws every frame with every spark; 'light' draws 30 frames a second with
 * fewer sparks, a smaller picture and no film grain, for a modest projector computer; 'auto' starts full and turns light by itself
 * when the computer cannot keep up (under about 40 frames a second for a few seconds while the window is visible).
 */
export type LiveQuality = 'auto' | 'full' | 'light'
let quality: LiveQuality = 'auto'
export const setLiveCountdownQuality = (q: LiveQuality): void => { quality = q === 'full' || q === 'light' ? q : 'auto' }
export const liveCountdownQuality = (): LiveQuality => quality

/** Whether a window that has been drawing at these frame times should turn light (Auto): the average is under `minFps`. */
export function tooSlow(frameMs: number[], minFps = 40, minFrames = 90): boolean {
  if (frameMs.length < minFrames) return false
  const avg = frameMs.reduce((a, b) => a + b, 0) / frameMs.length
  return avg > 1000 / minFps
}

export interface LiveOptions {
  /** Round 65: turns the scene's own colours round the colour wheel (degrees, −180…180); the ring keeps its two colours. */
  hue?: number
  /** Round 66: the scene's brightness in percent (40…160); the ring and digits are not changed. */
  bright?: number
}

export interface LiveTheme { c1: string; c2: string; digit?: string; noAutoSparks?: boolean; init(env: unknown): void; ring(a: unknown): void; draw(ctx: CanvasRenderingContext2D, t: number, dt: number): void }

export function startLiveCountdown(cv: HTMLCanvasElement, TH: LiveTheme, colors: { c1: string; c2: string }, get: () => LiveFrameState, opts: LiveOptions = {}): () => void {
  const W = 1920, H = 1080, CX = 960, CY = 548, TAU = Math.PI * 2, R = 380
  const ctx = cv.getContext('2d')
  if (!ctx) return () => {}
  let S = 1 // canvas pixels per design unit
  let lite = quality === 'light', autoLite = false
  const hue = Math.max(-180, Math.min(180, Math.round(Number(opts.hue) || 0)))
  const bright = Math.max(40, Math.min(160, Math.round(Number(opts.bright) || 100)))
  const sceneFilter = [hue ? `hue-rotate(${hue}deg)` : '', bright !== 100 ? `brightness(${bright}%)` : ''].filter(Boolean).join(' ')
  let scene = null, sctx = null // the scene drawn on its own first when its colours are turned
  const fit = () => {
    const r = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1)
    const w = Math.max(64, Math.min(lite ? 1280 : W, Math.round((r.width || W) * dpr)))
    if (cv.width !== w) { cv.width = w; cv.height = Math.round(w * H / W) }
    S = cv.width / W
    if (sceneFilter) {
      if (!scene) { scene = document.createElement('canvas'); sctx = scene.getContext('2d') }
      if (scene.width !== cv.width || scene.height !== cv.height) { scene.width = cv.width; scene.height = cv.height }
    }
  }
  fit()
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(fit) : null
  ro?.observe(cv)

  function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
  const rnd = mulberry(20261209)
  const rr = (a, b) => a + (b - a) * rnd()
  const hex = (h) => { h = h.replace('#', ''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)] }
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
  const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c }
  const sprite = (size, stops) => { const c = canvas(size, size), x = c.getContext('2d'); const g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2); stops.forEach((s) => g.addColorStop(s[0], s[1])); x.fillStyle = g; x.fillRect(0, 0, size, size); return c }
  TH.init({ W, H, CX, CY, TAU, rnd, rr, hex, mix, rgba, canvas, sprite })

  const c1 = hex(colors.c1), c2 = hex(colors.c2), WHITE = [255, 255, 255]
  const gl = [c1, c2].map((c) => sprite(64, [[0, rgba(c, 1)], [0.3, rgba(c, 0.4)], [1, rgba(c, 0)]]))
  const glW = sprite(64, [[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,.5)'], [1, 'rgba(255,255,255,0)']])
  const core = (() => { const s = 1000, k = canvas(s, s), x = k.getContext('2d'); const g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); g.addColorStop(0, 'rgba(0,0,0,.6)'); g.addColorStop(0.74, 'rgba(0,0,0,.46)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, s, s); return k })()
  const vig = (() => { const k = canvas(W, H), x = k.getContext('2d'); const g = x.createRadialGradient(CX, H / 2, H * 0.38, CX, H / 2, W * 0.62); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.72)'); x.fillStyle = g; x.fillRect(0, 0, W, H); return k })()
  const grainPat = (() => { const k = canvas(256, 256), x = k.getContext('2d'), d = x.createImageData(256, 256); for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255 } x.putImageData(d, 0, 0); return ctx.createPattern(k, 'repeat') })()

  const sparks = [], waves = []
  let T = 0
  const A = {
    ctx, CX, CY, R, TAU, rnd, rr, mix, rgba, hex, c1, c2, gl, glW, sprite, canvas,
    T: 0, dt: 0, vf: 1, finished: false, running: true, rem: 0, ds: 0, pulseFin: 1, secAge: 0,
    pos: (th, r) => [CX + Math.sin(th) * r, CY - Math.cos(th) * r],
    spark(x, y, vx, vy, l, s, c) {
      if (lite && rnd() < 0.5) return // half the sparks when light
      sparks.push({ x, y, vx, vy, l, m: l, s, c: c | 0 }); const cap = lite ? 220 : 560; if (sparks.length > cap) sparks.splice(0, sparks.length - cap)
    },
    conic(vf) { if (ctx.createConicGradient) { const g = ctx.createConicGradient(-Math.PI / 2, CX, CY); g.addColorStop(0, rgba(c1, 1)); g.addColorStop(Math.max(vf, 0.002), rgba(c2, 1)); g.addColorStop(1, rgba(c2, 1)); return g } return rgba(c1, 1) },
    makeFlow(n, o = {}) { const a = []; for (let i = 0; i < n; i++) a.push({ a: rnd() * TAU, w: (o.wmin ?? 0.1) + Math.pow(rnd(), 1.6) * (o.wspan ?? 0.55), ro: (rnd() + rnd() + rnd() - 1.5) * (o.spread ?? 40), ph: rnd() * TAU, fr: 0.3 + rnd() * 1.2, s: (o.smin ?? 0.7) + Math.pow(rnd(), 3) * (o.sspan ?? 3.2), col: mix(c1, c2, rnd()), tw: rnd() * TAU }); return a },
    drawFlow(list, o = {}) {
      ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'
      const off = o.off || 0, trail = o.trail ?? 0.3, dim = o.dim ?? 0.2
      for (const p of list) {
        p.a = (p.a + p.w * A.dt) % TAU
        const r = R + off + p.ro + Math.sin(A.T * p.fr + p.ph) * (o.wob ?? 10)
        const act = (A.finished || p.a < TAU * A.vf) ? 1 : dim
        const al = act * (0.5 + 0.5 * Math.sin(A.T * 2 + p.tw)) * 0.85 + 0.05, th = p.a - Math.PI / 2
        ctx.strokeStyle = rgba(p.col, al * 0.6); ctx.lineWidth = p.s * 0.8
        ctx.beginPath(); ctx.arc(CX, CY, r, th - p.w * trail, th); ctx.stroke()
        if (p.s > 1.7) {
          const x = CX + Math.cos(th) * r, y = CY + Math.sin(th) * r, z = p.s * 5; ctx.globalAlpha = al * 0.8; ctx.drawImage(glW, x - z, y - z, z * 2, z * 2)
          if (o.star && p.s > 2.2) { ctx.globalAlpha = al * 0.5; ctx.strokeStyle = rgba(p.col, 1); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x - z * 1.6, y); ctx.lineTo(x + z * 1.6, y); ctx.moveTo(x, y - z * 1.6); ctx.lineTo(x, y + z * 1.6); ctx.stroke() }
          ctx.globalAlpha = 1
        }
      }
    },
    headSparks(th) {
      for (let i = 0; i < 3; i++) {
        const nx = Math.sin(th), ny = -Math.cos(th), tx = Math.cos(th), ty = Math.sin(th)
        const vt = rr(20, 95), vn = rr(-50, 150), l = rr(0.7, 1.8)
        A.spark(CX + nx * R, CY + ny * R, tx * vt + nx * vn + rr(-15, 15), ty * vt + ny * vn + rr(-15, 15), l, rr(0.8, 3), rnd() < 0.5 ? 0 : 1)
      }
    }
  }

  const FONT = '"Helvetica Neue","Segoe UI","Inter","Roboto",system-ui,sans-serif'
  const FS = 240
  ctx.font = `200 ${FS}px ${FONT}`
  let CW = 0; for (const d of '0123456789') CW = Math.max(CW, ctx.measureText(d).width)
  CW *= 0.99; const COLW = CW * 0.42

  let finished = false, lastShown = -1
  const boot = performance.now(); let last = boot
  // The timer's last reading and when it came, for smooth movement between updates.
  let seen = null, seenAt = boot

  function addWave(delay = 0, big = false) { waves.push({ t0: T + delay, dur: big ? 2.4 : 1.1, reach: big ? 560 : 150, al: big ? 0.9 : 0.5 }) }
  function burst() {
    for (let i = 0; i < (lite ? 140 : 280); i++) { const th = rnd() * TAU, v = rr(60, 430), l = rr(0.8, 2.3); sparks.push({ x: CX + Math.sin(th) * R, y: CY - Math.cos(th) * R, vx: Math.sin(th) * v + rr(-30, 30), vy: -Math.cos(th) * v + rr(-30, 30), l, m: l, s: rr(1, 4.5), c: rnd() < 0.5 ? 0 : 1 }) }
    addWave(0, true); addWave(0.35, true); addWave(0.7, true)
  }

  const MODE = TH.digit || 'roll'
  const DUR = MODE === 'flip' ? 0.7 : 0.62
  const cells = []
  const E3 = (k) => 1 - Math.pow(1 - k, 3)
  const back = (k) => { const a = 1.70158, b = a + 1; return 1 + b * Math.pow(k - 1, 3) + a * Math.pow(k - 1, 2) }
  const PIV = FS * 0.36
  // Round 162: a changing digit (blurred as it zooms, rolls or flips) is drawn on a small canvas of its own and then copied in. A blur
  // drawn straight onto the picture made the browser blur a layer the size of the whole picture, twice a frame: most of a live
  // countdown's drawing time. The small canvas gets the same drawing (place, size, glow, blur) and is copied with the same
  // transparency, so the picture is the same.
  let scratch = null, sx2 = null
  function glyph(ch, cx, by, ia, o) {
    const alpha = Math.max(0, Math.min(1, ia * (o.a ?? 1)))
    ctx.save()
    ctx.translate(cx, by - PIV + (o.dy || 0)); ctx.scale(o.sx ?? 1, o.sy ?? 1)
    if (!(o.b > 0.5) || alpha <= 0) { ctx.globalAlpha = alpha; if (alpha > 0) ctx.fillText(ch, 0, PIV); ctx.restore(); return }
    const m = ctx.getTransform()
    const k = 1 / Math.max(0.05, Math.min(Math.abs(o.sx ?? 1), Math.abs(o.sy ?? 1)))
    const pad = (o.b * 3 + 110) * k, lx = -FS * 0.75 - pad, ly = PIV - FS * 1.1 - pad, lw = FS * 1.5 + 2 * pad, lh = FS * 1.6 + 2 * pad
    const pts = [[lx, ly], [lx + lw, ly], [lx, ly + lh], [lx + lw, ly + lh]].map(([x, y]) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f])
    const bx = Math.max(0, Math.floor(Math.min(...pts.map((p) => p[0])))), byy = Math.max(0, Math.floor(Math.min(...pts.map((p) => p[1]))))
    const ex = Math.min(cv.width, Math.ceil(Math.max(...pts.map((p) => p[0])))), ey = Math.min(cv.height, Math.ceil(Math.max(...pts.map((p) => p[1]))))
    if (ex <= bx || ey <= byy) { ctx.restore(); return }
    if (!scratch) { scratch = canvas(1, 1); sx2 = scratch.getContext('2d') }
    if (scratch.width < ex - bx || scratch.height < ey - byy) { scratch.width = Math.max(scratch.width, ex - bx); scratch.height = Math.max(scratch.height, ey - byy) }
    const x = sx2
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.filter = 'none'; x.shadowBlur = 0; x.clearRect(0, 0, ex - bx, ey - byy)
    x.setTransform(m.a, m.b, m.c, m.d, m.e - bx, m.f - byy)
    x.font = ctx.font; x.textAlign = ctx.textAlign; x.textBaseline = ctx.textBaseline; x.fillStyle = ctx.fillStyle
    x.shadowColor = ctx.shadowColor; x.shadowBlur = ctx.shadowBlur; x.shadowOffsetX = 0; x.shadowOffsetY = 0
    x.filter = `blur(${o.b * S}px)`
    x.fillText(ch, 0, PIV)
    x.filter = 'none'; x.shadowBlur = 0
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.shadowBlur = 0; ctx.shadowColor = 'transparent'; ctx.filter = 'none'; ctx.globalAlpha = alpha
    ctx.drawImage(scratch, 0, 0, ex - bx, ey - byy, bx, byy, ex - bx, ey - byy)
    ctx.restore()
  }
  function drawCell(ch, i, w, cx, by, ia) {
    const c = cells[i] || (cells[i] = { cur: ch, prev: null, t0: -9 })
    if (c.cur !== ch) { c.prev = c.cur; c.cur = ch; c.t0 = T }
    const k = Math.min(1, (T - c.t0) / DUR)
    if (ch === ':' || c.prev === null || k >= 1) { glyph(ch, cx, by, ia, {}); return }
    const e = E3(k), p = c.prev
    ctx.shadowBlur = (46 + 46 * (1 - k)) * S
    switch (MODE) {
      case 'scale': glyph(p, cx, by, ia, { a: 1 - e, sx: 1 + 0.3 * e, sy: 1 + 0.3 * e, b: 9 * e }); glyph(ch, cx, by, ia, { a: e, sx: 0.72 + 0.28 * e, sy: 0.72 + 0.28 * e, b: 11 * (1 - e) }); break
      case 'zoom': glyph(p, cx, by, ia, { a: 1 - e, sx: 1 + 0.9 * e, sy: 1 + 0.9 * e, b: 16 * e }); glyph(ch, cx, by, ia, { a: e, sx: 0.5 + 0.5 * e, sy: 0.5 + 0.5 * e, b: 18 * (1 - e) }); break
      case 'flip': if (k < 0.5) { glyph(p, cx, by, ia, { sy: Math.max(0.001, 1 - E3(k * 2)), b: 3 * k }) } else { glyph(ch, cx, by, ia, { sy: Math.max(0.001, E3((k - 0.5) * 2)), b: 3 * (1 - k) }) } break
      case 'drop': glyph(p, cx, by, ia, { a: 1 - e, dy: FS * 0.5 * e, b: 6 * e }); glyph(ch, cx, by, ia, { a: Math.min(1, k * 3), dy: -FS * 0.6 * (1 - back(k)), b: 7 * (1 - e) }); break
      default: glyph(p, cx, by, ia, { a: 1 - e, dy: -FS * 0.45 * e, b: 7 * e }); glyph(ch, cx, by, ia, { a: e, dy: FS * 0.45 * (1 - e), b: 7 * (1 - e) })
    }
    ctx.filter = 'none'
  }

  let raf = 0, stopped = false
  // Frame times for the frame-rate readout (data-fps on the canvas) and for Auto.
  const times = []; let fpsAt = boot, fpsN = 0, prevRaf = boot
  cv.dataset.lite = lite ? '1' : '0'
  function frame(now) {
    if (stopped) return
    raf = requestAnimationFrame(frame)
    const visible = typeof document === 'undefined' || !document.hidden
    if (visible && now - prevRaf < 250) { times.push(now - prevRaf); if (times.length > 90) times.shift() } else times.length = 0
    prevRaf = now
    if (quality === 'auto' && !autoLite && now - boot > 2000 && tooSlow(times)) autoLite = true // stays light from then on
    const want = quality === 'light' || (quality === 'auto' && autoLite)
    if (want !== lite) { lite = want; cv.dataset.lite = lite ? '1' : '0'; fit(); times.length = 0 }
    if (lite && now - last < 1000 / 30 - 4) return // 30 frames a second when light
    fpsN++; if (now - fpsAt >= 1000) { cv.dataset.fps = String(Math.round(fpsN * 1000 / (now - fpsAt))); fpsN = 0; fpsAt = now }
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now; T = (now - boot) / 1000
    const st = get()
    if (!seen || st.secLeft !== seen.secLeft || st.running !== seen.running) { seen = st; seenAt = now }
    const total = Math.max(1, st.lengthSec)
    // A plain countdown moves on smoothly between timer updates (never more than a second ahead); anything else (the current
    // time shown as a countdown) is drawn as given.
    const steady = Math.abs(st.lengthSec - st.elapsedSec - st.secLeft) < 1.5
    let rem = Math.max(0, st.secLeft - (st.running && steady ? Math.min(1, (now - seenAt) / 1000) : 0))
    const ds = Math.ceil(Math.max(0, st.secLeft) - 1e-6)
    if (st.secLeft <= 0) { rem = 0; if (!finished) { finished = true; burst() } } else if (finished) { finished = false; sparks.length = 0; waves.length = 0 }
    if (ds !== lastShown) { if (lastShown >= 0 && ds > 0 && ds <= 10 && ds < lastShown) addWave(); lastShown = ds }
    const frac = Math.min(1, rem / total)
    const ease = 1 - Math.pow(1 - Math.min(1, T / 2.2), 3)
    const vf = finished ? 1 : Math.min(frac, ease)
    const pulseFin = finished ? 0.75 + 0.25 * Math.sin(T * 3) : 1
    const running = st.running && !finished
    Object.assign(A, { T, dt, vf, finished, running, rem, ds, pulseFin, secAge: finished ? 1 : 1 - (rem % 1 || 1) })

    if (sceneFilter && sctx) {
      // The scene on its own canvas, then turned round the colour wheel in one step (a filter on every drawing call would be slow).
      sctx.setTransform(S, 0, 0, S, 0, 0); TH.draw(sctx, T, dt)
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1
      ctx.filter = sceneFilter; ctx.drawImage(scene, 0, 0); ctx.filter = 'none'
      ctx.setTransform(S, 0, 0, S, 0, 0)
    } else {
      ctx.setTransform(S, 0, 0, S, 0, 0)
      TH.draw(ctx, T, dt)
    }
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1
    ctx.drawImage(core, CX - 500, CY - 500)

    ctx.save(); TH.ring(A); ctx.restore()
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.lineCap = 'butt'

    if (!TH.noAutoSparks && !finished && vf > 0.003 && running) A.headSparks(TAU * vf)

    ctx.globalCompositeOperation = 'lighter'
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i]; s.l -= dt; if (s.l <= 0) { sparks.splice(i, 1); continue }
      s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 0.985; s.vy *= 0.985; s.vy -= 6 * dt
      const a = s.l / s.m, z = s.s * 4; ctx.globalAlpha = a * 0.9; ctx.drawImage(gl[s.c], s.x - z, s.y - z, z * 2, z * 2)
    }
    ctx.globalAlpha = 1

    ctx.lineCap = 'butt'
    for (let i = waves.length - 1; i >= 0; i--) {
      const w = waves[i], age = T - w.t0; if (age < 0) continue; const k = age / w.dur; if (k > 1) { waves.splice(i, 1); continue }
      const a = Math.pow(1 - k, 2) * w.al, r = R + 20 + k * w.reach
      ctx.strokeStyle = rgba(mix(c1, c2, k), a); ctx.lineWidth = 2 + (1 - k) * 7; ctx.beginPath(); ctx.arc(CX, CY, r, 0, TAU); ctx.stroke()
    }
    ctx.globalCompositeOperation = 'source-over'

    const ia = Math.min(1, T / 1.2)
    if (!st.hideDigits) {
      const mm = Math.floor(ds / 60) % 100, ss = ds % 60
      const str = String(mm).padStart(2, '0') + ':' + String(ss).padStart(2, '0')
      let width = 0; for (const ch of str) width += ch === ':' ? COLW : CW
      let sc = 1
      if (finished) sc = 1 + 0.02 * Math.sin(T * 3)
      else if (ds <= 10) sc = 1 + 0.035 * Math.exp(-(1 - (rem % 1 || 1)) * 7)
      ctx.save()
      ctx.translate(CX, CY); ctx.scale(sc, sc); ctx.translate(-CX, -CY)
      ctx.font = `200 ${FS}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'
      const tg = ctx.createLinearGradient(0, CY - 110, 0, CY + 110); tg.addColorStop(0, '#ffffff'); tg.addColorStop(1, rgba(mix(WHITE, c1, 0.5), 1))
      ctx.fillStyle = tg; ctx.shadowColor = rgba(c1, 0.6)
      let x = CX - width / 2; const by = CY + FS * 0.35
      for (let i = 0; i < str.length; i++) {
        const ch = str[i], w = ch === ':' ? COLW : CW
        ctx.shadowBlur = (finished ? 70 : 46) * S
        if (ch === ':') { const a = ia * (0.55 + 0.45 * Math.abs(Math.sin(Math.PI * rem))); ctx.globalAlpha = 1; glyph(ch, x + w / 2, by, a, {}) }
        else drawCell(ch, i, w, x + w / 2, by, ia)
        x += w
      }
      ctx.restore(); ctx.shadowBlur = 0; ctx.shadowColor = 'transparent'; ctx.filter = 'none'
    }

    const label = (st.label || '').toUpperCase()
    if (label) {
      ctx.globalAlpha = Math.min(1, T / 1.6); ctx.textAlign = 'center'
      ctx.font = `500 30px ${FONT}`; if ('letterSpacing' in ctx) ctx.letterSpacing = '16px'; ctx.fillStyle = 'rgba(255,255,255,.78)'; ctx.fillText(label, CX + 8, CY - 140)
      if ('letterSpacing' in ctx) ctx.letterSpacing = '0px'
      ctx.globalAlpha = 1
    }

    ctx.drawImage(vig, 0, 0)
    if (!lite) {
      ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = 0.07; ctx.fillStyle = grainPat
      ctx.save(); ctx.translate((Math.random() * 256) | 0, (Math.random() * 256) | 0); ctx.fillRect(-256, -256, W + 256, H + 256); ctx.restore()
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1
    }
    if (T < 1) { ctx.fillStyle = `rgba(0,0,0,${1 - T})`; ctx.fillRect(0, 0, W, H) }
  }
  raf = requestAnimationFrame(frame)
  return () => { stopped = true; cancelAnimationFrame(raf); ro?.disconnect() }
}
