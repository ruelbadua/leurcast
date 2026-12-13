import { describe, expect, it } from 'vitest'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ALL_FEATURES, FEATURES } from '../src/shared/license'
import { PLAN_NOTES, websitePlans, type WebsitePlan } from '../src/shared/plans'

/**
 * Round 57: docs/website/ holds the plan list for LeurCast's website, made from src/shared/plans.ts (and so from the features the
 * app really checks). `npm run website:plans` rewrites the files; this test fails when they are out of date.
 */
const dir = join(__dirname, '..', 'docs', 'website')
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const MADE = 'Made from src/shared/plans.ts by `npm run website:plans`. Change it there, not here.'

function markdown(plans: WebsitePlan[]): string {
  const out = ['# LeurCast plans', '', `<!-- ${MADE} -->`, '']
  for (const p of plans) {
    out.push(`## ${p.name}${p.price ? ` · $${p.price.amount} (regular $${p.price.regular})` : ' · Free'}`, '', p.tagline, '')
    if (p.price) out.push(`*${p.price.terms}*`, '')
    if (p.includes) out.push(`**${p.includes}, plus:**`, '')
    for (const i of p.adds) out.push(`- **${i.title}**: ${i.what}`)
    out.push('')
  }
  out.push('## Good to know', '', ...PLAN_NOTES.map((n) => `- ${n}`), '')
  return out.join('\n')
}

function html(plans: WebsitePlan[]): string {
  const card = (p: WebsitePlan) => [
    `  <article class="cuedeck-plan cuedeck-plan--${p.id}">`,
    `    <h3>${esc(p.name)}</h3>`,
    p.price ? `    <p class="cuedeck-plan__price"><strong>$${p.price.amount}</strong> <s>$${p.price.regular}</s> <span>one-time</span></p>` : '    <p class="cuedeck-plan__price"><strong>Free</strong></p>',
    `    <p class="cuedeck-plan__tagline">${esc(p.tagline)}</p>`,
    p.includes ? `    <p class="cuedeck-plan__includes">${esc(p.includes)}, plus:</p>` : '',
    '    <ul>',
    ...p.adds.map((i) => `      <li><strong>${esc(i.title)}</strong> <span>${esc(i.what)}</span></li>`),
    '    </ul>',
    p.price ? `    <p class="cuedeck-plan__terms">${esc(p.price.terms)}</p>` : '',
    '  </article>'
  ].filter(Boolean).join('\n')
  return [`<!-- ${MADE} -->`, '<section class="cuedeck-plans">', ...plans.map(card),
    '  <ul class="cuedeck-plans__notes">', ...PLAN_NOTES.map((n) => `    <li>${esc(n)}</li>`), '  </ul>', '</section>', ''].join('\n')
}

function files(): Record<string, string> {
  const plans = websitePlans()
  return {
    'cuedeck-plans.json': `${JSON.stringify({ format: 'cuedeck/plans', version: 1, plans, notes: PLAN_NOTES }, null, 2)}\n`,
    'cuedeck-plans.md': markdown(plans),
    'cuedeck-plans.html': html(plans)
  }
}

describe('Round 57: the plan list for the website', () => {
  it('lists every paid feature the app checks, once, under its plan', () => {
    const plans = websitePlans()
    const paid = plans.filter((p) => p.price).flatMap((p) => p.adds.map((i) => i.title))
    expect([...paid].sort()).toEqual(ALL_FEATURES.map((f) => FEATURES[f].label).sort())
    expect(plans.map((p) => p.id)).toEqual(['free', 'pro', 'studio'])
  })
  it('docs/website is up to date (npm run website:plans)', () => {
    if (process.env.CUEDECK_WRITE_PLANS === '1') mkdirSync(dir, { recursive: true })
    for (const [name, text] of Object.entries(files())) {
      const f = join(dir, name)
      if (process.env.CUEDECK_WRITE_PLANS === '1') writeFileSync(f, text)
      expect(existsSync(f) ? readFileSync(f, 'utf8') : '', name).toBe(text)
    }
  })
})
