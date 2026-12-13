// Round 44: turns the motion design SVGs (one folder of 1920x1080 animated SVGs) into LeurCast's built-in SVG motion loops:
//   node scripts/build-motion-designs.mjs <folder> resources/motion
// Each file is checked (nothing that runs, nothing fetched from outside), stripped of editor metadata and copied as svg-<id>.svg;
// the catalogue lines for src/shared/motionDesigns.ts are printed. Thumbnails are made separately (resources/motion/thumbs).
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

const [src, out] = process.argv.slice(2)
if (!src || !out) { console.error('usage: build-motion-designs.mjs <folder> <out>'); process.exit(1) }
mkdirSync(out, { recursive: true })

const GROUPS = { dark: 'Dark', event: 'Event', studio: 'Studio' }
const RENAME = { 'church-worship-background-soft': ['worship-soft', 'Soft Worship', 'Worship'], 'worship-sunrise-pro': ['worship-sunrise', 'Worship Sunrise', 'Worship'], 'cinematic-light-ribbon': ['light-ribbon', 'Light Ribbon', 'Event'], 'event-motion-background': ['event-motion', 'Event Motion', 'Event'] }
const title = (s) => s.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ')

function check(svg, name) {
  const bad = [/<script/i, /\son\w+\s*=/i, /<foreignObject/i, /(?:xlink:)?href\s*=\s*"(?!#|data:image\/(?:png|jpeg|jpg|gif|webp);base64,)/i, /javascript:/i, /url\(\s*(?!['"]?#)/i, /@import/i, /<iframe/i, /<!ENTITY/i]
  for (const re of bad) if (re.test(svg)) throw new Error(`${name}: refused (${re})`)
}
function palette(svg) {
  const n = new Map()
  for (const m of svg.replace(/data:image\/[^"]*/g, '').matchAll(/#[0-9a-fA-F]{6}\b/g)) { const c = m[0].toLowerCase(); n.set(c, (n.get(c) ?? 0) + 1) }
  return [...n].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([c]) => c)
}

const lines = []
for (const f of readdirSync(src).filter((x) => x.endsWith('.svg')).sort()) {
  const base = f.replace(/\.svg$/, '')
  let [id, name, group] = RENAME[base] ?? []
  if (!id) {
    const m = base.match(/^(dark|event|studio)-(?:\d+-)?(.+)$/)
    if (!m) throw new Error(`no name for ${f}`)
    id = `${m[1]}-${m[2]}`; name = title(m[2]); group = GROUPS[m[1]]
  }
  let svg = readFileSync(join(src, f), 'utf8')
    .replace(/<c2pa:manifest>[\s\S]*?<\/c2pa:manifest>/g, '').replace(/\s+xmlns:c2pa="[^"]*"/g, '').replace(/<metadata>[\s\S]*?<\/metadata>/g, '')
  check(svg, f)
  writeFileSync(join(out, `svg-${id}.svg`), svg)
  lines.push(`  { id: 'svg-${id}', name: ${JSON.stringify(name)}, group: '${group}', colors: ${JSON.stringify(palette(svg))} },`)
  console.error(`svg-${id}`, `${(svg.length / 1024).toFixed(0)} KB`)
}
console.log(lines.join('\n'))
