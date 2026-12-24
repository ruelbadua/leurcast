import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { deskPage, DESK_ICONS, ICON_TONES, TONED_ICONS } from '../src/main/web/deskPage'

const src = readFileSync(join(__dirname, '..', 'src/main/web/deskPage.ts'), 'utf8')
const html = deskPage('n0nce', 'Grace')
const script = src.slice(src.indexOf('<script nonce'), src.indexOf('</script>'))

describe('Round 156: technician desk on phones, tablets and computers', () => {
  it('picks phone, tablet or desktop from the screen and follows rotation', () => {
    expect(script).toContain("function deviceOf(){var w=window.innerWidth,h=window.innerHeight,coarse=window.matchMedia&&window.matchMedia('(pointer: coarse)').matches;if(w<700||(coarse&&Math.min(w,h)<500))return 'phone';if(w<1100)return 'tablet';return 'desktop'}")
    expect(script).toContain("window.addEventListener('resize',applyDevice)")
    expect(script).toContain("'orientationchange'")
    expect(script).toContain("r.dataset.orient=o")
  })
  it('a phone gets its own layout: a bottom tab bar with More, a live bar, touch-size controls', () => {
    expect(html).toContain('id="more"')
    expect(html).toContain('id="sheet"')
    expect(html).toContain('id="mini"')
    expect(src).toContain('html[data-device=phone] nav{position:fixed;left:0;right:0;bottom:0')
    expect(src).toContain('html[data-device=phone] header{backdrop-filter:none}') // a filter would trap the fixed bar inside the header
    expect(src).toContain('html[data-device=phone] button{min-height:44px}')
    expect(src).toContain('html[data-device=phone][data-orient=land]')
    expect(src).toContain('html[data-device=tablet] nav{overflow:visible')
    // Desktop rules are unchanged.
    expect(src).toContain('@media (max-width:1000px){.layout{grid-template-columns:minmax(0,1fr)}#rail{position:static;order:-1}')
    // A tap leaves no hover highlight on touch screens.
    expect(src).toContain('@media (hover:hover){nav button:hover')
  })
  it('every icon has a colour by what it does, from one small palette with light and dark versions', () => {
    for (const k of Object.keys(DESK_ICONS)) expect(ICON_TONES[k], k).toBeDefined()
    expect(new Set(Object.values(ICON_TONES)).size).toBe(7)
    for (const k of Object.keys(DESK_ICONS)) expect(TONED_ICONS[k]).toContain(`class="ico t-${ICON_TONES[k]}"`)
    for (const t of ['blue', 'red', 'green', 'amber', 'violet', 'cyan', 'grey']) {
      expect(src).toMatch(new RegExp(`:root\\{[^}]*--t-${t}:#`))
      expect(src).toMatch(new RegExp(`html\\[data-theme=light\\]\\{[^}]*--t-${t}:#`))
    }
    expect(src).toContain('button.primary .ico,button.danger .ico,button.confirm .ico{color:inherit}')
    expect(ICON_TONES.stream).toBe('red'); expect(ICON_TONES.play).toBe('green'); expect(ICON_TONES.camera).toBe('cyan')
  })
  it('light or dark follows the device until the person picks one, and is remembered', () => {
    expect(script).toContain("(prefers-color-scheme: light)")
    expect(script).toContain("store.theme=themeNow()==='light'?'dark':'light';save()")
    expect(html).toContain('id="theme"')
  })
  it('keeps the page rules: no inline styles, no outside addresses, no backslashes in the script', () => {
    expect(html).not.toMatch(/\sstyle="/)
    // Round 158: the one outside address is the YouTube picture host of a YouTube slide's thumbnail (pictures only, in the CSP).
    // round 158/159: the only outside addresses are YouTube's and Vimeo's picture addresses (see round159.test.ts)
    expect(['https://i.ytimg.com/vi/', 'https://vimeo.com/api/oembed.json', 'https://vimeo.com/', 'https://i.vimeocdn.com/'].reduce((h, u) => h.split(u).join(''), html)).not.toMatch(/https?:\/\//)
    expect(script).not.toContain('\\')
  })
  it('long names never push a card wider than the screen (the Audio lists in Round 156)', () => {
    // A plain 1fr column grows to the longest unbroken name; every grid column must be able to shrink.
    const cols = [...src.matchAll(/grid-template-columns:([^;}]*)/g)].map((m) => m[1])
    for (const c of cols) expect(c, c).toMatch(/minmax\(0,1fr\)|minmax\(\d+px/)
    expect(src).toContain('.grid2>*,.g2>*,.g3>*,.stats>*{min-width:0}')
    expect(src).toContain('h3>input{flex:1 1 120px;min-width:0;max-width:220px;margin-left:auto}')
    expect(src).toContain('.list{min-width:0;overflow-x:hidden;overflow-y:auto}')
    expect(src).toContain('-webkit-line-clamp:2')
    expect(script).toContain('s.textContent=m.title;s.title=m.title')
  })
})
