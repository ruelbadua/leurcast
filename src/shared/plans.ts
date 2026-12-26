import { FEATURES, type Feature, type PaidPlan } from './license'
import { PRICES } from './contact'

/**
 * Round 57: what each plan includes, in one place, for the Licence card and for LeurCast's website (docs/website/, made from this
 * by `npm run website:plans`). Paid features come from FEATURES (what the app actually checks); Free lists what needs no licence.
 */
export interface PlanItem { title: string; what: string }

export const FREE_ITEMS: PlanItem[] = [
  { title: 'Services, templates, run sheets and timing', what: 'Unlimited services with songs, Scripture, media, presentations and countdowns; service templates, printed run sheets, a service clock, hotkeys, and Prepare and Service modes.' },
  { title: 'Songs, chords (Nashville), transposing, CCLI reports', what: 'An unlimited song library with chords, arrangements, transposing, a second language, a background per slide, chord charts and lyric sheets, imports from other programs (OpenLyrics, ProPresenter and more) and CCLI usage reports.' },
  { title: 'Stage display, chords and presenter notes on stage', what: 'A stage display for the band and speaker with chords, notes, timers, the next slide and your own layouts, on a screen or any tablet (scan a QR code).' },
  { title: 'Presentations and PowerPoint/PDF import', what: 'A slide designer with eight resize handles, rotation, snapping, word-by-word formatting and touch-screen support; slides with video, cameras and background music; PowerPoint import that keeps click animations, and PDF import.' },
  { title: 'Five Bibles', what: 'King James, ASV, Reina-Valera 1909, Louis Segond and the World English Bible come with LeurCast, and two translations can show side by side.' },
  { title: 'Media library, 3 countdown designs', what: 'Pictures and videos, plus your own imported motion loops; video conversion, markers and posters; countdowns in the service with three ready-made designs.' },
  { title: 'Quick Show, lower thirds and announcements', what: 'Put a line of text, a photo, a video or a lower third on screen in one click, from the computer or the phone; announcements, props and a scoreboard over the slides.' },
  { title: 'One audience screen, phone remote', what: 'Black, clear and freeze, transitions, and a phone and tablet remote that runs slides, Scripture, Quick Show and videos.' },
  { title: 'Cameras, OBS and vMix', what: 'Cameras on slides with green-screen removal and camera sound; switch scenes in OBS and vMix from LeurCast and the phone remote.' },
  { title: 'Viewer chat and viewer counts', what: 'Read the YouTube, Twitch and Facebook live chat and see how many are watching, with any streaming software.' },
  { title: 'Backups, restore and automatic updates', what: 'Automatic backups to any folder (a cloud folder keeps them off the computer), one-file backup and restore, storage cleanup and automatic updates. Everything you make is yours on every plan.' }
]

export const PLAN_BLURBS: Record<'free' | PaidPlan, { name: string; tagline: string }> = {
  free: { name: 'LeurCast Free', tagline: 'Everything a church needs to run a whole service, on any number of computers. Free for good.' },
  pro: { name: 'LeurCast Pro', tagline: 'More for every service: a second screen, LED side walls and extra outputs, websites and YouTube, built-in motion loops, more countdowns and the Countdown designer, background music, more Bibles and Planning Center.' },
  studio: { name: 'LeurCast Studio', tagline: 'Everything in Pro, plus automation, the premium designs, built-in streaming, broadcast cameras and Stream Deck control.' }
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
