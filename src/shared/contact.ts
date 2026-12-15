import type { PaidPlan } from './license'

/** Round 48/50: where orders and support go, the prices, and the links the app may open for them. Pure, so main and the renderer agree. */

/** The developer's address for orders, licences and support. */
export const CONTACT_EMAIL = 'itpro.bhadz@gmail.com'

/** One-time prices in US dollars: the regular price and the current discounted price. */
export const PRICES: Record<PaidPlan, { regular: number; sale: number }> = {
  pro: { regular: 25, sale: 20 },
  studio: { regular: 30, sale: 25 }
}
export const usd = (n: number): string => `$${n}`

/** Round 50: LeurCast's website (project page, and where Pro and Studio licences are bought) and the developer's website. */
export const PROJECT_URL = 'https://leurcast.badua.uk/'
export const DEVELOPER_URL = 'https://ruel.badua.uk/'
export type Site = 'project' | 'developer' | 'buy'
export const SITE_URLS: Record<Site, string> = { project: PROJECT_URL, developer: DEVELOPER_URL, buy: PROJECT_URL }

/** How a message is sent: the computer's mail app, or Gmail in the browser. */
export type MailVia = 'app' | 'gmail'

export interface Mail { subject: string; body: string }

const REQUEST = /^CDREQ1\.[A-Za-z0-9_-]{8,2000}$/

/** The order e-mail: plan, price and the request code, so the licence can be made from the reply alone. */
export function orderMail(plan: PaidPlan, requestCode: string, name: string): Mail {
  const p = PRICES[plan]
  const title = plan === 'studio' ? 'LeurCast Studio' : 'LeurCast Pro'
  const code = REQUEST.test(requestCode) ? requestCode : '(copy the request code from Settings › Licence and paste it here)'
  return {
    subject: `Order ${title} licence`,
    body: [
      `Hello Ruel,`, ``,
      `I would like to order ${title} (${usd(p.sale)}, discounted from ${usd(p.regular)}), a one-time licence for one computer.`, ``,
      `Licensed to: ${name.trim().slice(0, 120) || '(church or your name)'}`, ``,
      `Request code:`, code, ``,
      `Please send me the payment details. Thank you!`
    ].join('\n')
  }
}

/** A message to the developer about supporting the project (a gift sent by GCash, or to ask for other ways). */
export function supportMail(): Mail {
  return {
    subject: 'Supporting LeurCast',
    body: [`Hello Ruel,`, ``, `I would like to support LeurCast.`, ``, `Thank you for making LeurCast!`].join('\n')
  }
}

/** A mail link for the chosen way of sending. Always to CONTACT_EMAIL. */
export function mailUrl(m: Mail, via: MailVia): string {
  const q = (s: string) => encodeURIComponent(s)
  return via === 'gmail'
    ? `https://mail.google.com/mail/?view=cm&fs=1&to=${q(CONTACT_EMAIL)}&su=${q(m.subject)}&body=${q(m.body)}`
    : `mailto:${CONTACT_EMAIL}?subject=${q(m.subject)}&body=${q(m.body)}`
}

/** What the renderer may ask main to open. Main builds the URL itself, so only the developer's address and the two websites can be opened this way. */
export type ContactRequest =
  | { kind: 'order'; plan: PaidPlan; via: MailVia; requestCode: string; name: string }
  | { kind: 'support'; via: MailVia }
  | { kind: 'site'; site: Site }

/** The URL for a request from the renderer, or null when the request is not one of the allowed shapes. */
export function contactUrl(r: unknown): string | null {
  if (!r || typeof r !== 'object') return null
  const x = r as Record<string, unknown>
  const via = x.via === 'gmail' ? 'gmail' : x.via === 'app' ? 'app' : null
  if (x.kind === 'order' && (x.plan === 'pro' || x.plan === 'studio') && via && typeof x.requestCode === 'string' && typeof x.name === 'string')
    return mailUrl(orderMail(x.plan, x.requestCode, x.name), via)
  if (x.kind === 'support' && via) return mailUrl(supportMail(), via)
  if (x.kind === 'site' && (x.site === 'project' || x.site === 'developer' || x.site === 'buy')) return SITE_URLS[x.site]
  return null
}
