import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseAst } from 'vite'
import { en } from '../src/shared/i18n/en'

/**
 * Round 213: the names of the buttons, fields and menu lines in a screen's source file, as a person sees them. The manual's test uses
 * it to report what is not explained yet. It reads names written in the file; a name that only exists while the app runs (the title
 * of a song) is left out.
 */
export interface Control { name: string; line: number }
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the parser's nodes, read by their type only
type Node = any
const TAGS = new Set(['button', 'input', 'select', 'textarea', 'summary'])
const PARTS = /(Slider|Toggle|Num|Range|Check|Switch|Field|Btn|Button|IconButton|Tool)$/
const NAMES = ['aria-label', 'label', 'name', 'placeholder', 'title']
const tagOf = (el: Node): string => (el.name.type === 'JSXIdentifier' ? el.name.name : '')
const attrOf = (el: Node, name: string): Node => el.attributes.find((a: Node) => a.type === 'JSXAttribute' && a.name.name === name)

/** Every way a piece of the code can read: `open ? 'Hide' : 'Show'` is two names. */
function words(n: Node): string[] {
  switch (n?.type) {
    case 'JSXExpressionContainer': case 'ParenthesizedExpression': case 'TSAsExpression': return words(n.expression)
    case 'Literal': return typeof n.value === 'string' ? [n.value] : []
    case 'TemplateLiteral': return n.expressions.length === 0 ? [n.quasis[0].value.cooked] : []
    case 'JSXText': return [n.value.replace(/\s+/g, ' ')]
    case 'ConditionalExpression': return [...words(n.consequent), ...words(n.alternate)]
    case 'LogicalExpression': return n.operator === '&&' ? words(n.right) : [...words(n.left), ...words(n.right)]
    case 'CallExpression': {
      const key = n.arguments[0]
      if (key?.type === 'Literal' && key.value in en) return [en[key.value as keyof typeof en]]
      return n.callee.type === 'Identifier' && /^(label|named)$/.test(n.callee.name) ? words(key) : []
    }
    case 'JSXElement': return attrOf(n.openingElement, 'aria-hidden') || TAGS.has(tagOf(n.openingElement)) ? [] : inside(n.children)
    case 'JSXFragment': return inside(n.children)
    default: return []
  }
}
function inside(children: Node[]): string[] {
  const parts = children.map((c) => words(c).map((x) => x.trim()).filter(Boolean)).filter((w) => w.length > 0)
  return parts.length > 1 && parts.every((w) => w.length === 1) ? [parts.map((w) => w[0]).join(' ')] : parts.flat()
}
const clean = (s: string): string => s.replace(/&amp;/g, '&').replace(/&rsquo;/g, '’').replace(/\s+/g, ' ').trim()

export function controlsOf(file: string): Control[] {
  const code = readFileSync(join(__dirname, '..', file), 'utf8'), out: Control[] = [], seen = new Set<string>()
  const add = (n: Node, names: string[]): void => {
    for (const x of names.map(clean)) if (/[A-Za-z]{2}/.test(x) && !seen.has(x)) { seen.add(x); out.push({ name: x, line: code.slice(0, n.start).split('\n').length }) }
  }
  const attr = (el: Node, name: string): string[] => words(attrOf(el, name)?.value).filter(Boolean)
  const visit = (n: Node, label: Node | null): void => {
    if (!n || typeof n !== 'object') return
    if (Array.isArray(n)) { for (const x of n) visit(x, label); return }
    if (n.type === 'JSXElement') {
      const el = n.openingElement, tag = tagOf(el)
      if (TAGS.has(tag) || (/^[A-Z]/.test(tag) && PARTS.test(tag))) {
        const said = attr(el, 'aria-label'), text = tag === 'select' ? [] : inside(n.children), around = label ? inside(label.children) : []
        add(n, said.length ? said : text.length ? text : around.length ? around : NAMES.map((a) => attr(el, a)).find((x) => x.length > 0) ?? [])
      }
      if (tag === 'label') label = n
    }
    // Menu lines and tabs written as a list: { label: 'Duplicate', icon: …, run: … }
    if (n.type === 'ObjectExpression') {
      const get = (k: string): Node => n.properties.find((p: Node) => p.type === 'Property' && (p.key.name ?? p.key.value) === k)?.value
      if (get('label') && (get('run') || get('onClick') || get('icon'))) add(n, words(get('label')))
    }
    for (const k in n) if (k !== 'type' && k !== 'start' && k !== 'end' && typeof n[k] === 'object') visit(n[k], label)
  }
  visit(parseAst(code, { lang: 'tsx' }, file).body, null)
  return out
}
