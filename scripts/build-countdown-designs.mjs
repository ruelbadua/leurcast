#!/usr/bin/env node
/**
 * Round 44: turns countdown designs made as one SVG per length (…-1min-…svg, …-3min-…, …-5min-…, …-10min-…) into ONE template
 * per design that LeurCast can run for any length (1, 3, 5, 10, 15 minutes or any other).
 *
 *   node scripts/build-countdown-designs.mjs <folder with one sub-folder per design> <output folder>
 *
 * What it does with each design:
 *  - Digits. Every element that switches on and off with the countdown (a digit in a text, or a segment of a seven-segment
 *    digit) gets data-cd="place:digits" (place s1, s10, m1 or m10; digits = the values it shows for), worked out by playing the
 *    file's own timeline second by second. LeurCast shows and hides them from the real timer, so pausing, starting late and any
 *    length all show the right time.
 *  - Timing. Animations that run over the whole countdown (progress rings, bars, ticks, colour changes) are rewritten in terms of
 *    the length: {{D0}} = length, {{D1}} = length + 1 second, {{E:n}} = n seconds before the end (as a share of the animation),
 *    {{B:n}} = begin n seconds before the end. LeurCast fills them in and moves the SVG clock with the timer.
 *  - Styles. The SVG's <style> rules are copied onto the elements, so nothing leaks into the app's page when shown inline.
 *  - Words other than digits (STARTING SOON, MIN, SEC, TIME'S UP…) get data-cdt="n" so the operator can change them.
 *  - Content credentials and anything that could run or load something are removed; the output is checked for both.
 *
 * Writes <id>.svg (and <id>-short.svg when the design lays out short countdowns differently) plus designs.json (names, colours,
 * words). The SVG files are committed under resources/countdowns; this script only needs to run again for new designs.
 */
import { readdirSync, readFileSync, writeFileSync, mkdirSync, statSync } from 'node:fs'
import { join, basename } from 'node:path'

const [src, out] = process.argv.slice(2)
if (!src || !out) { console.error('usage: build-countdown-designs.mjs <src> <out>'); process.exit(2) }
mkdirSync(out, { recursive: true })

const NAMES = {
  'countdown-1920x1080': ['classic', 'Classic Tiles', 'Modern'], 'Countdown Gold': ['golden-rays', 'Golden Rays', 'Modern'],
  'Countdown Hex': ['hex', 'Hex Neon', 'Modern'], 'Countdown Liquid': ['liquid', 'Liquid', 'Modern'], 'Countdown Orbit': ['orbit', 'Orbit', 'Modern'],
  'Countdown Ring': ['ring', 'Ring', 'Modern'], 'Countdown Synthwave': ['synthwave', 'Synthwave', 'Modern'],
  'Countdown Forest': ['forest', 'Forest', 'Scenes'], 'Countdown Night': ['night', 'Night Lake', 'Scenes'], 'Countdown Sunrise': ['sunrise', 'Sunrise', 'Scenes'],
  'Countdown Storm': ['storm', 'Storm', 'Scenes'], 'Countdown Christmas': ['christmas', 'Christmas', 'Scenes'],
  // Round 64: the premium photo designs (one 10-minute file each; New Year is a 1-minute file).
  'countdown-aurora-10min-1920x1080': ['p-aurora', 'Aurora Sky', 'Premium'], 'countdown-bokehcity-10min-1920x1080': ['p-bokeh-city', 'City Bokeh', 'Premium'],
  'countdown-embers-10min-1920x1080': ['p-embers', 'Embers', 'Premium'], 'countdown-golddust-10min-1920x1080': ['p-gold-dust', 'Gold Dust', 'Premium'],
  'countdown-milkyway-10min-1920x1080': ['p-milky-way', 'Milky Way', 'Premium'], 'countdown-mistmountains-10min-1920x1080': ['p-mist-mountains', 'Misty Mountains', 'Premium'],
  'countdown-newyear-1min-1920x1080': ['p-new-year', 'New Year', 'Premium'], 'countdown-photo-nebula-10min-1920x1080': ['p-nebula', 'Nebula', 'Premium'],
  'countdown-planetrise-10min-1920x1080': ['p-planetrise', 'Planetrise', 'Premium'], 'countdown-prism-10min-1920x1080': ['p-prism', 'Prism', 'Premium'],
  'countdown-stormclouds-10min-1920x1080': ['p-storm-clouds', 'Storm Clouds', 'Premium'], 'countdown-underwater-10min-1920x1080': ['p-underwater', 'Underwater', 'Premium']
}

const clean = (s) => s.replace(/<c2pa:manifest>[\s\S]*?<\/c2pa:manifest>/g, '').replace(/\s+xmlns:c2pa="[^"]*"/g, '')

/** Copies the <style> rules (simple selectors only: tag, .class, tag.class) onto the elements, then drops the <style>. */
function inlineStyles(s) {
  const rules = []
  for (const m of s.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)) {
    for (const r of m[1].matchAll(/([^{}]+)\{([^{}]*)\}/g)) for (const sel of r[1].split(',')) rules.push([sel.trim(), r[2].trim().replace(/;$/, '').replace(/"/g, "'")])
  }
  s = s.replace(/<style[^>]*>[\s\S]*?<\/style>/g, '')
  if (!rules.length) return s
  return s.replace(/<(\w+)((?:\s[^<>]*?)?)(\/?)>/g, (all, tag, attrs, self) => {
    if (tag === 'svg' || tag === 'defs') return all
    const cls = (attrs.match(/\sclass="([^"]*)"/) || [])[1]?.split(/\s+/) ?? []
    const decl = []
    for (const [sel, body] of rules) {
      const [t, c] = sel.includes('.') ? sel.split('.') : [sel, null]
      if ((t === '' || t === tag) && (c === null || cls.includes(c))) decl.push(body)
    }
    if (!decl.length) return all
    let a = attrs.replace(/\sclass="[^"]*"/, '')
    const own = (a.match(/\sstyle="([^"]*)"/) || [])[1]
    a = a.replace(/\sstyle="[^"]*"/, '')
    return `<${tag}${a} style="${[...decl, own].filter(Boolean).join(';')}"${self}>`
  })
}

/** The displayed time at second t of a T-second countdown, as digits per place. */
const places = (r) => ({ s1: r % 10, s10: Math.floor((r % 60) / 10), m1: Math.floor(r / 60) % 10, m10: Math.floor(r / 600) % 10 })

function visibleAt(keyTimes, values, dur, t) {
  const kt = keyTimes.split(';').map(Number), vs = values.split(';')
  let v = vs[0]
  for (let i = 0; i < kt.length; i++) if (kt[i] * dur <= t + 0.5) v = vs[i]
  return Number(v) > 0
}

/** Rewrites one file into a template. Returns the template, the digits found and the layout key (where each place is drawn). */
/** Every keyTime used in a file with its length, for telling "n seconds before the end" from "a share of the countdown". */
function keyTimeSet(raw, T) {
  const set = new Set()
  for (const m of raw.matchAll(/<animate\w*[^>]*>/g)) {
    if (!new RegExp(`dur="${T}s"`).test(m[0])) continue
    for (const k of (m[0].match(/keyTimes="([^"]*)"/)?.[1] ?? '').split(';')) set.add(Number(k).toFixed(3))
  }
  return set
}

function templatize(raw, T, other = null) {
  let s = inlineStyles(clean(raw))
  const D1 = T + 1
  const digitRe = new RegExp(`<(\\w+)((?:\\s[^<>]*?)?)>([^<]*)<animate((?:\\s[^<>]*?)?)\\s*/>`, 'g')
  const isDigitAnim = (a) => /attributeName="opacity"/.test(a) && /calcMode="discrete"/.test(a) && new RegExp(`dur="${D1}s"`).test(a)
  const total = [...s.matchAll(/<animate\s[^>]*>/g)].filter((m) => isDigitAnim(m[0])).length
  let mapped = 0
  const layout = []
  s = s.replace(digitRe, (all, tag, attrs, text, anim) => {
    if (!isDigitAnim(anim)) return all
    const kt = anim.match(/keyTimes="([^"]*)"/)[1], vs = anim.match(/values="([^"]*)"/)[1]
    const vis = []
    for (let t = 0; t <= T; t++) vis.push([places(T - t), visibleAt(kt, vs, D1, t)])
    if (vis.every((v) => v[1] === vis[0][1])) {
      // Always on or always off over this length: a digit text whose place never changes here (the tens of minutes in a
      // 5-minute file). Its place is worked out below from where it is drawn; anything else is not a digit.
      if (tag !== 'text' || !/^\d$/.test(text.trim())) return all
      mapped++
      const a = attrs.replace(/\sopacity="[^"]*"/, '')
      return `<${tag}${a} opacity="0" data-cd="?${(attrs.match(/\sx="([^"]*)"/) || [])[1] ?? ''}:${text.trim()}">${text}`
    }
    for (const p of ['s1', 's10', 'm1', 'm10']) {
      const map = new Map()
      let ok = true
      for (const [pl, on] of vis) {
        const d = pl[p]
        if (map.has(d) && map.get(d) !== on) { ok = false; break }
        map.set(d, on)
      }
      if (!ok) continue
      const shows = [...map].filter(([, on]) => on).map(([d]) => d).sort()
      if (!shows.length) continue
      mapped++
      layout.push(`${p}:${(attrs.match(/\s(?:x|transform|points)="[^"]*"/g) || []).map((x) => x.trim()).join(' ')}`)
      const a = attrs.replace(/\sopacity="[^"]*"/, '')
      return `<${tag}${a} opacity="0" data-cd="${p}:${shows.join(',')}">${text}`
    }
    throw new Error(`no digit place fits element <${tag}${attrs.slice(0, 80)}>`)
  })
  if (mapped !== total) throw new Error(`digit animations: ${total}, rewritten: ${mapped}`)
  // Digit texts that never changed: same x as a known place, or else the one place no element took (the tens of minutes).
  const xPlace = new Map()
  for (const m of s.matchAll(/<text\b[^<>]*?\sx="([^"]*)"[^<>]*?data-cd="(s1|s10|m1|m10):/g)) xPlace.set(m[1], m[2])
  const taken = new Set(xPlace.values())
  s = s.replace(/data-cd="\?([^:"]*):(\d)"/g, (m, x, d) => {
    let p = xPlace.get(x)
    if (!p) { p = ['m10', 'm1', 's10', 's1'].find((q) => !taken.has(q)); if (!p) throw new Error('no place for a fixed digit'); xPlace.set(x, p); taken.add(p) }
    layout.push(`${p}:x="${x}"`)
    return `data-cd="${p}:${d}"`
  })

  // Whole-countdown timing in terms of the length.
  s = s.replace(/<(animate\w*)(\s[^<>]*?)(\/?)>/g, (all, tag, attrs, self) => {
    let a = attrs
    const dm = a.match(/\sdur="([\d.]+)s"/)
    const dur = dm ? Number(dm[1]) : null
    const tok = dur === T ? '{{D0}}' : dur === D1 ? '{{D1}}' : null
    if (tok) {
      a = a.replace(/\sdur="[\d.]+s"/, ` dur="${tok}s"`)
      a = a.replace(/\skeyTimes="([^"]*)"/, (m, kt) => ` keyTimes="${kt.split(';').map((k) => {
        const abs = Number(k) * dur, left = T - abs
        const n = [3, 5, 10, 15, 20, 30, 60].find((x) => Math.abs(left - x) < 0.02)
        if (n === undefined || abs <= 0) return k
        // Seen in a file of another length? A share of the countdown stays the same there; "n seconds before the end" moves.
        if (other) {
          const end = ((other.T - n) / (other.T + (tok === '{{D1}}' ? 1 : 0))).toFixed(3)
          if (!other.keys.has(end) && other.keys.has(Number(k).toFixed(3))) return k
        }
        return `{{E${tok === '{{D1}}' ? '1' : '0'}:${n}}}`
      }).join(';')}"`)
    }
    a = a.replace(/\sbegin="([\d.]+)s"/, (m, b) => {
      const left = T - Number(b)
      return Number(b) >= T - 60 && left >= -1.001 ? ` begin="{{B:${+left.toFixed(3)}}}s"` : m
    })
    return `<${tag}${a}${self}>`
  })

  s = completeSegments(s)

  // Words other than digits.
  const words = []
  s = s.replace(/<text((?:\s[^<>]*?)?)>([^<]+)</g, (all, attrs, text) => {
    if (/data-cd=/.test(attrs) || /^[\s\d:.]*$/.test(text)) return all
    words.push(text.trim())
    return `<text${attrs} data-cdt="${words.length - 1}">${text}<`
  })
  return { svg: s, words, layout: [...new Set(layout)].sort().join('|'), digits: mapped }
}

/**
 * Seven-segment digits (shapes lit per digit) only list the digits that file happened to show: a 3-minute file never lights the
 * "5" or "9" shapes for its minutes. Each shape is placed (top, middle, bottom, or a side, upper or lower) from where it sits
 * among its place's shapes, and given the full list of digits that light it, so any time can be shown.
 */
const SEG = { top: [0, 2, 3, 5, 6, 7, 8, 9], ur: [0, 1, 2, 3, 4, 7, 8, 9], lr: [0, 1, 3, 4, 5, 6, 7, 8, 9], bottom: [0, 2, 3, 5, 6, 8, 9], ll: [0, 2, 6, 8], ul: [0, 4, 5, 6, 8, 9], mid: [2, 3, 4, 5, 6, 8, 9] }
function completeSegments(svg) {
  const polys = [...svg.matchAll(/<polygon\b([^<>]*?)(\/?)>/g)].map((m) => {
    const attr = (n) => m[1].match(new RegExp(`\\s${n}="([^"]*)"`))?.[1] ?? null
    const tag = attr('data-cd')?.match(/^(s1|s10|m1|m10):([\d,]+)$/)
    return { at: m.index, text: m[0], points: attr('points'), transform: attr('transform') ?? '', place: tag?.[1] ?? null, digits: tag ? tag[2].split(',').map(Number) : [], opacity: attr('opacity') }
  }).filter((g) => g.points)
  const shapes = new Set(polys.filter((g) => g.place).map((g) => g.points))
  if (!shapes.size) return svg
  // A digit is the shapes sharing one transform; a group with a tagged shape is that place, a group of the same shapes with none
  // (a "0" that never changes, drawn left of the minutes) is the tens of minutes.
  const groups = new Map()
  for (const g of polys) if (shapes.has(g.points)) { if (!groups.has(g.transform)) groups.set(g.transform, []); groups.get(g.transform).push(g) }
  const tx = (t) => Number(t.match(/translate\(\s*([-\d.]+)/)?.[1] ?? 0)
  const placeOf = new Map()
  for (const [t, gs] of groups) { const p = gs.find((g) => g.place)?.place; if (p) placeOf.set(t, p) }
  const m1 = [...placeOf].find(([, p]) => p === 'm1')
  if (m1 && ![...placeOf.values()].includes('m10')) for (const [t, gs] of groups) if (!placeOf.has(t) && gs.length >= 6 && tx(t) < tx(m1[0])) placeOf.set(t, 'm10')
  const edits = []
  for (const [t, place] of placeOf) {
    const gs = groups.get(t)
    const box = (g) => { const v = g.points.trim().split(/[\s,]+/).map(Number); const xs = v.filter((_, i) => i % 2 === 0), ys = v.filter((_, i) => i % 2 === 1); return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) } }
    const boxes = gs.map(box)
    const X0 = Math.min(...boxes.map((b) => b.x0)), X1 = Math.max(...boxes.map((b) => b.x1)), Y0 = Math.min(...boxes.map((b) => b.y0)), Y1 = Math.max(...boxes.map((b) => b.y1))
    gs.forEach((g, i) => {
      const bx = boxes[i], w = bx.x1 - bx.x0, h = bx.y1 - bx.y0, cx = (bx.x0 + bx.x1) / 2, fy = ((bx.y0 + bx.y1) / 2 - Y0) / (Y1 - Y0 || 1)
      const kind = w > h ? (fy < 0.25 ? 'top' : fy > 0.75 ? 'bottom' : 'mid') : (cx < (X0 + X1) / 2 ? (fy < 0.5 ? 'ul' : 'll') : (fy < 0.5 ? 'ur' : 'lr'))
      if (!g.digits.every((d) => SEG[kind].includes(d))) throw new Error(`segment ${place} ${kind} does not fit ${g.digits}`)
      const attrs = g.text.replace(/^<polygon|\/?>$/g, '').replace(/\s(opacity|data-cd)="[^"]*"/g, '')
      edits.push([g.at, g.text, `<polygon${attrs} opacity="0" data-cd="${place}:${SEG[kind].join(',')}"${g.text.endsWith('/>') ? '/>' : '>'}`])
    })
  }
  for (const [at, from, to] of edits.sort((x, y) => y[0] - x[0])) svg = svg.slice(0, at) + to + svg.slice(at + from.length)
  return svg
}

function check(svg, name) {
  const bad = [/<script/i, /\son\w+\s*=/i, /<foreignObject/i, /href="(?!#|data:image\/)/i, /javascript:/i, /url\((?!#)/i, /<iframe/i, /<style/i]
  for (const re of bad) if (re.test(svg)) throw new Error(`${name}: refused (${re})`)
}

/** The colours worth offering for recolouring: the most used #rrggbb values, most used first. */
function palette(svg) {
  const n = new Map()
  for (const m of svg.matchAll(/#[0-9a-fA-F]{6}\b/g)) { const c = m[0].toLowerCase(); n.set(c, (n.get(c) ?? 0) + 1) }
  return [...n].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([c]) => c)
}

const designs = []
for (const entry of readdirSync(src).sort()) {
  const p = join(src, entry)
  const name = entry.replace(/\.svg$/, '')
  const meta = NAMES[name]
  if (!meta) { console.warn('skipped', entry); continue }
  const files = statSync(p).isDirectory() ? readdirSync(p).filter((f) => f.endsWith('.svg')).map((f) => join(p, f)) : [p]
  const byLen = new Map(files.map((f) => {
    const m = basename(f).match(/-(\d+)min-/)
    if (m) return [Number(m[1]) * 60, f]
    const durs = [...readFileSync(f, 'utf8').matchAll(/dur="(\d+)s"/g)].map((x) => Number(x[1]))
    return [Math.max(...durs.filter((d) => d % 60 === 0)), f]
  }))
  const lens = [...byLen.keys()].sort((a, b) => a - b)
  const longT = lens[lens.length - 1]
  const otherT = lens.filter((x) => x !== longT && x >= 180).pop() ?? null
  const other = otherT ? { T: otherT, keys: keyTimeSet(readFileSync(byLen.get(otherT), 'utf8'), otherT) } : null
  const long = templatize(readFileSync(byLen.get(longT), 'utf8'), longT, other)
  check(long.svg, name)
  const [id, title, group] = meta
  writeFileSync(join(out, `${id}.svg`), long.svg)
  let short = null
  const shortT = lens.find((x) => x < 600 && x >= 180) ?? null
  if (shortT && longT >= 600) {
    const t = templatize(readFileSync(byLen.get(shortT), 'utf8'), shortT, { T: longT, keys: keyTimeSet(readFileSync(byLen.get(longT), 'utf8'), longT) })
    const strip = (l) => l.split('|').filter((x) => !x.startsWith('m10')).join('|')
    if (strip(t.layout) !== strip(long.layout)) { check(t.svg, name); writeFileSync(join(out, `${id}-short.svg`), t.svg); short = `${id}-short` }
  }
  designs.push({ id, name: title, group, short, words: long.words, colors: palette(long.svg), lengths: lens.map((x) => x / 60), digits: long.digits })
  console.log(id, 'lengths', lens.map((x) => x / 60).join('/'), 'digits', long.digits, short ? '(+short layout)' : '', 'words', JSON.stringify(long.words), `${(long.svg.length / 1024).toFixed(0)} KB`)
}
writeFileSync(join(out, 'designs.json'), JSON.stringify(designs, null, 1))
