// Round 162: draws each still, blurred part of a countdown SVG once (in Chromium, the same engine that shows it) and puts the picture
// in its place, so the screen no longer blurs it again every frame. Parts are found by their filter; only parts with nothing moving
// inside are taken. Usage: node scripts/flatten-countdowns.mjs <repo folder> <in.svg> <out.svg> <the design's colours, comma-separated> [scale, 1]
import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
const [root, inPath, outPath, colorsArg, scaleArg] = process.argv.slice(2)
const scale = Number(scaleArg || 1)
// colours the operator can change in this design: a part that uses one stays as it is, so the change still reaches it
const locked = (colorsArg || '').toLowerCase().split(',').filter(Boolean)
const MAX_PIC = 400 * 1024
const require = createRequire(root + '/package.json')
const { chromium } = require('playwright-core')
const src = readFileSync(inPath, 'utf8')
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
// placeholders as instantiateDesign fills them (timing only; the still parts have none)
const filled = src.replace(/\{\{D(\d+)\}\}/g, '300').replace(/\{\{B:(-?[\d.]+)\}\}/g, '0').replace(/\{\{E[01]:[\d.]+\}\}/g, '0.5')
await page.setContent(`<!doctype html><body style="margin:0">${filled}</body>`)
const found = await page.evaluate((locked) => {
  const svg = document.querySelector('svg')
  const out = []
  const all = [...svg.querySelectorAll('[filter]')]
  all.forEach((el, i) => {
    const m = (el.getAttribute('filter') || '').match(/url\(#(\w+)\)/)
    if (!m) return
    if (el.closest('defs,pattern,symbol,mask,clipPath')) return
    if (el.querySelector('animate,animateTransform,animateMotion,set')) return
    if (el.querySelector('[href],[*|href],text,image,foreignObject') || el.matches('use,text,image')) return
    if (el.closest('[data-cdt]') || el.querySelector('[data-cdt]')) return
    // its own filter and the paints it uses must have nothing that moves or that the operator can recolour
    const seen = new Set(); const parts = [el.outerHTML]
    const visit = (html) => { for (const r of html.matchAll(/url\(#([^)]+)\)|href="#([^"]+)"/g)) { const id = r[1] || r[2]; if (seen.has(id)) continue; seen.add(id); const d = document.getElementById(id); if (d) { parts.push(d.outerHTML); visit(d.outerHTML) } } }
    visit(el.outerHTML)
    const text = parts.join('').toLowerCase()
    if (/<animate|<set\b/.test(text) || text.includes('{{')) return
    if (locked.some((c) => text.includes(c))) return
    let a = el.parentElement, moving = false
    while (a && a !== svg) { if ([...a.children].some((c) => /^(animate|set)$/i.test(c.tagName) && !/^(transform|opacity)$/.test(c.getAttribute('attributeName') || ''))) moving = true; a = a.parentElement }
    if (moving) return
    const f = document.getElementById(m[1])
    const sd = Math.max(0, ...[...f.querySelectorAll('feGaussianBlur,feDropShadow')].map((b) => Number(b.getAttribute('stdDeviation')) || 0))
    const bb = el.getBBox()
    const sw = Math.max(0, ...[el, ...el.querySelectorAll('*')].map((e) => (getComputedStyle(e).stroke !== 'none' ? parseFloat(getComputedStyle(e).strokeWidth) || 0 : 0)))
    const pad = Math.ceil(sd * 4 + sw + 2)
    const ctm = el.getCTM(); const k = ctm ? Math.max(1, Math.hypot(ctm.a, ctm.b), Math.hypot(ctm.c, ctm.d)) : 1
    out.push({ i, k, filter: m[1], x: Math.floor(bb.x - pad), y: Math.floor(bb.y - pad), w: Math.ceil(bb.width + 2 * pad) + 1, h: Math.ceil(bb.height + 2 * pad) + 1, html: el.outerHTML })
  })
  const defs = [...svg.querySelectorAll(':scope > defs')].map((d) => d.outerHTML).join('')
  return { out, defs, total: all.length }
}, locked)
console.log('parts', found.out.length, found.out.map((p) => `${p.filter} ${p.w}x${p.h}`).join(', '))
const pics = []
for (const p of found.out) {
  const W = Math.ceil(p.w * scale * p.k), H = Math.ceil(p.h * scale * p.k)
  const p2 = await browser.newPage({ viewport: { width: W, height: H } })
  await p2.setContent(`<!doctype html><body style="margin:0;background:transparent"><svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="${p.x} ${p.y} ${p.w} ${p.h}" style="display:block">${found.defs}${p.html}</svg></body>`)
  const png = await p2.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: W, height: H } })
  await p2.close()
  if (png.length > MAX_PIC) { pics.push(null); console.log('kept (picture too big)', p.filter, png.length); continue }
  pics.push(`<image data-flat="" x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" preserveAspectRatio="none" href="data:image/png;base64,${png.toString('base64')}"/>`)
}
await browser.close()
// put each picture where its part was: the parts are found again in the source text by their order among filtered elements
let k = 0, n = 0
const targets = new Map(found.out.map((p, j) => [p.i, j]))
const tagRe = /<(\w+)\b[^>]*\sfilter="url\(#\w+\)"[^>]*?(\/?)>/g
let out = '', last = 0, m
while ((m = tagRe.exec(src))) {
  const idx = k++
  if (!targets.has(idx) || pics[targets.get(idx)] === null) continue
  // where the element ends: self-closed, or its closing tag at the same depth
  let end
  if (m[2] === '/') end = m.index + m[0].length
  else {
    const name = m[1]; let depth = 1; const re = new RegExp(`<(/?)${name}\\b[^>]*?(/?)>`, 'g'); re.lastIndex = m.index + m[0].length; let t
    while ((t = re.exec(src))) { if (t[2] === '/') continue; depth += t[1] ? -1 : 1; if (depth === 0) { end = t.index + t[0].length; break } }
  }
  out += src.slice(last, m.index) + pics[targets.get(idx)]; last = end; n++
  tagRe.lastIndex = end
}
out += src.slice(last)
if (k !== found.total) throw new Error(`filtered elements counted differently (${k} in text, ${found.total} in the page)`)
writeFileSync(outPath, out)
console.log('replaced', n, 'bytes', src.length, '->', out.length)
