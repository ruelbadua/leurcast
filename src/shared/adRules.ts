/**
 * Round 190: advertisements are left out of the Find lyrics browser, and only there. Requests to the well-known advertising networks are
 * not made, and the boxes search engines and pages mark as advertising are hidden. Nothing else about a page is changed: a page that
 * asks for ads to be allowed, or for a sign-in, is shown as it is, and the operator can switch this off.
 */
const AD_HOSTS = [
  'doubleclick.net', 'googlesyndication.com', 'googleadservices.com', 'adservice.google.com', 'adnxs.com', 'amazon-adsystem.com', 'adsrvr.org', 'criteo.com', 'criteo.net', 'taboola.com', 'outbrain.com', 'rubiconproject.com',
  'pubmatic.com', 'openx.net', 'casalemedia.com', 'indexww.com', '3lift.com', 'sharethrough.com', 'sovrn.com', 'lijit.com', 'media.net', 'mgid.com', 'revcontent.com', 'teads.tv', 'smartadserver.com', 'adform.net', 'yieldmo.com',
  'gumgum.com', 'bidswitch.net', '33across.com', 'ads-twitter.com', 'adcolony.com', 'propellerads.com', 'popads.net', 'popcash.net', 'adsterra.com', 'exoclick.com', 'infolinks.com', 'kargo.com', 'undertone.com', 'primis.tech',
  'connatix.com', 'adthrive.com', 'mediavine.com', 'ezoic.net', 'zergnet.com', 'adroll.com', 'moatads.com', 'imasdk.googleapis.com', 'bat.bing.com', 'adzerk.net', 'buysellads.com', 'carbonads.com', 'contextweb.com', 'nativo.com',
  'stackadapt.com', 'triplelift.com', 'liftoff.io', 'vidoomy.com', 'aniview.com', 'spotxchange.com', 'springserve.com', 'ad.gt', 'adsafeprotected.com'
]
const hosts = new Set(AD_HOSTS)
/** A request a page makes for advertising. The page itself (what the operator opened) is never asked about. */
export function isAdRequest(url: string): boolean {
  let host: string
  try { host = new URL(url).hostname } catch { return false }
  for (let at = host; at.includes('.'); at = at.slice(at.indexOf('.') + 1)) if (hosts.has(at)) return true
  return false
}

const HIDE = [
  'ins.adsbygoogle', 'iframe[id^="google_ads_iframe"]', 'div[id^="google_ads_iframe"]', 'div[id^="div-gpt-ad"]', 'iframe[src*="doubleclick.net"]', 'iframe[src*="googlesyndication.com"]', 'amp-ad', 'amp-embed[type="taboola"]',
  '.OUTBRAIN', 'div[id^="taboola-"]', '[data-ad-slot]', '[data-ad-unit]'
]
const HIDE_ON: [RegExp, string[]][] = [
  [/(^|\.)google\.[a-z.]+$/, ['#tads', '#tadsb', '#bottomads', '#taw [data-text-ad]', '[data-text-ad]', '.commercial-unit-desktop-top', '.commercial-unit-desktop-rhs']],
  [/(^|\.)bing\.com$/, ['li.b_ad', '.b_adTop', '.b_adBottom', '#b_pole .b_ad', '.adsMvCarousel']],
  [/(^|\.)duckduckgo\.com$/, ['[data-testid="ad"]', 'li[data-layout="ad"]', '.results--ads', '.result--ad', '.badge--ad-wrap']]
]
/** The style that hides advertising boxes on a page. */
export function adCss(url: string): string {
  let host = ''
  try { host = new URL(url).hostname } catch { /* the general rules */ }
  return `${[...HIDE, ...HIDE_ON.filter(([re]) => re.test(host)).flatMap(([, s]) => s)].join(',')}{display:none!important}`
}
