/**
 * Round 46: links that go to a place, not just a page. A target is any element with data-anchor="<name>" (every titled
 * Settings card has one, named after its title; whole settings pages are named after their section). jumpTo waits for the
 * target to appear (the page may still be opening), scrolls it into view at the top of its scroll area and flashes it,
 * so it is clear where the link went.
 */
export const anchorName = (s: string): string =>
  s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/['’]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')

const find = (name: string): HTMLElement | null =>
  document.querySelector<HTMLElement>(`[data-anchor="${CSS.escape(name)}"]`)

let pending = 0
/** Scrolls to the element named `name` once it exists (up to `waitMs`), and highlights it. Resolves to whether it was found. */
export function jumpTo(name: string, waitMs = 2000): Promise<boolean> {
  const ticket = ++pending
  const started = performance.now()
  return new Promise((resolve) => {
    const tryNow = () => {
      if (ticket !== pending) return resolve(false) // a newer jump replaced this one
      const el = find(name)
      if (el && el.getClientRects().length) {
        el.scrollIntoView({ block: 'start', behavior: 'smooth' })
        el.classList.remove('anchor-flash')
        void el.offsetWidth // restart the animation when jumping to the same place twice
        el.classList.add('anchor-flash')
        window.setTimeout(() => el.classList.remove('anchor-flash'), 1800)
        const focusable = el.querySelector<HTMLElement>('[data-anchor-focus], button:not([disabled]), input, select, textarea')
        focusable?.focus({ preventScroll: true })
        return resolve(true)
      }
      if (performance.now() - started > waitMs) return resolve(false)
      requestAnimationFrame(tryNow)
    }
    requestAnimationFrame(tryNow)
  })
}
