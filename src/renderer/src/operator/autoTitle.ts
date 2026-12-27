/**
 * Round 199: anything the operator can see only in part says it in full under the pointer.
 *  - a name cut off with "…" shows the whole name;
 *  - a button that is only an icon shows what it does (its label for screen readers).
 * One listener for the whole window, so no list, dialog or button has to remember it. It never replaces a tip a part already has,
 * and takes its own away when the pointer leaves, so a changed name is never shown as it was.
 */
const MAX = 400

/** Whether the text of `e` is cut off (one line with "…", or a set number of lines). */
export function isCut(e: { scrollWidth: number; clientWidth: number; scrollHeight: number; clientHeight: number }, style: { overflowX: string; textOverflow: string; webkitLineClamp?: string }): boolean {
  if (style.overflowX === 'visible') return false
  if (style.textOverflow === 'ellipsis' && e.scrollWidth > e.clientWidth + 1) return true
  return !!style.webkitLineClamp && style.webkitLineClamp !== 'none' && e.scrollHeight > e.clientHeight + 1
}

/** The tip for what is under the pointer, and the element it belongs to; null when it needs none (or has its own). */
export function tipFor(target: Element): { el: HTMLElement; text: string } | null {
  if (target.closest('[title]:not([title=""])')) return null
  for (let e: Element | null = target, n = 0; e && n < 5; e = e.parentElement, n++) {
    if (!(e instanceof HTMLElement)) continue
    if (isCut(e, getComputedStyle(e))) return { el: e, text: (e.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX) }
    if (e.matches('button, [role=button], [role=tab], [role=switch]')) {
      const label = e.getAttribute('aria-label')
      return label && !e.innerText.trim() ? { el: e, text: label } : null
    }
  }
  return null
}

export function startAutoTitles(doc: Document = document): () => void {
  let mine: { el: HTMLElement; text: string } | null = null
  const drop = (): void => { if (mine && mine.el.getAttribute('title') === mine.text) mine.el.removeAttribute('title'); mine = null }
  const over = (ev: PointerEvent): void => {
    const t = ev.target
    if (!(t instanceof Element) || ev.buttons) return
    if (mine?.el.contains(t)) return
    drop()
    const tip = tipFor(t)
    if (tip?.text) { tip.el.setAttribute('title', tip.text); mine = tip }
  }
  doc.addEventListener('pointerover', over, { passive: true })
  doc.addEventListener('pointerdown', drop, { passive: true })
  doc.documentElement.addEventListener('pointerleave', drop)
  return () => { drop(); doc.removeEventListener('pointerover', over); doc.removeEventListener('pointerdown', drop); doc.documentElement.removeEventListener('pointerleave', drop) }
}
