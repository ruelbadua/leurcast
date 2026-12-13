import { FEATURES, type Feature, type PaidPlan } from './license'
import { PRICES } from './contact'

/**
 * Round 57: what each plan includes, in one place, for the Licence card and for LeurCast's website (docs/website/, made from this
 * by `npm run website:plans`). Paid features come from FEATURES (what the app actually checks); Free lists what needs no licence.
 */
export interface PlanItem { title: string; what: string }

export const FREE_ITEMS: PlanItem[] = [
  { title: 'Services, templates, run sheets and timing', what: 'Unlimited services with songs, Scripture, media, presentations and countdowns; service templates, printed run sheets and a service clock.' },
  { title: 'Songs, chords, transposing, CCLI reports', what: 'An unlimited song library with chords, arrangements, transposing, chord charts, imports from other programs and CCLI usage reports.' },
  { title: 'Stage display, chords and presenter notes on stage', what: 'A stage display for the band and speaker with chords, notes, timers and layouts, on a screen or any tablet.' },
  { title: 'Presentations and PowerPoint/PDF import', what: 'A slide designer with templates and animation, and PowerPoint and PDF import.' },
  { title: 'Five Bibles included, every Bible format', what: 'King James, ASV, Reina-Valera 1909, Louis Segond and the World English Bible come with LeurCast; more download in one click, and every common Bible file imports.' },
  { title: 'Media library, built-in motion loops, 3 countdown designs', what: 'Pictures, videos and moving backgrounds, with video conversion and markers.' },
  { title: 'One audience screen, phone remote, background music', what: 'Black, clear and freeze, transitions, the phone and tablet remote, background music with ducking.' },
  { title: 'Viewer chat and viewer counts', what: 'Read the YouTube, Twitch and Facebook live chat and see how many are watching, with any streaming software.' },
  { title: 'Backup, restore and automatic updates', what: 'Everything you make is yours on every plan: open, change, export and back it up at any time.' }
]

export const PLAN_BLURBS: Record<'free' | PaidPlan, { name: string; tagline: string }> = {
  free: { name: 'LeurCast Free', tagline: 'Everything a church needs to run a whole service, on any number of computers. Free for good.' },
  pro: { name: 'LeurCast Pro', tagline: 'Production scale and automation: a second screen, one-button looks, timelines, lighting, Stream Deck and Planning Center.' },
  studio: { name: 'LeurCast Studio', tagline: 'Everything in Pro, plus built-in streaming and broadcast cameras.' }
}

const items = (tier: PaidPlan): PlanItem[] => (Object.keys(FEATURES) as Feature[]).filter((f) => FEATURES[f].tier === tier).map((f) => ({ title: FEATURES[f].label, what: FEATURES[f].what }))

export interface WebsitePlan { id: 'free' | PaidPlan; name: string; tagline: string; price: { amount: number; regular: number; currency: 'USD'; terms: string } | null; adds: PlanItem[]; includes: string | null }
/** The three plans as the website shows them: Free, Pro (adds to Free) and Studio (adds to Pro). */
export function websitePlans(): WebsitePlan[] {
  const price = (p: PaidPlan) => ({ amount: PRICES[p].sale, regular: PRICES[p].regular, currency: 'USD' as const, terms: 'One-time purchase for one computer; every update of the same major version included.' })
  return [
    { id: 'free', ...PLAN_BLURBS.free, price: null, adds: FREE_ITEMS, includes: null },
    { id: 'pro', ...PLAN_BLURBS.pro, price: price('pro'), adds: items('pro'), includes: 'Everything in Free' },
    { id: 'studio', ...PLAN_BLURBS.studio, price: price('studio'), adds: items('studio'), includes: 'Everything in Pro' }
  ]
}

/** The notes under the plans (true on every plan). */
export const PLAN_NOTES: string[] = [
  'A 30-day trial with every Studio feature starts on first run: no card, no sign-up. Afterwards LeurCast carries on as Free.',
  'Nothing you make is ever locked: songs, services and media open, change, export and back up on every plan, and nothing is deleted when a trial or licence ends.',
  'No account and no phone-home: licences are checked on the computer, and work without internet.',
  'For Windows 10 and 11 (64-bit).'
]
