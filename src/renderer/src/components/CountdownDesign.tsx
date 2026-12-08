import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { countdownDesign, designFile, digitsFor, instantiateDesign, parseDigitTag, type DesignLook, type DigitPlace } from '@shared/countdownDesigns'

/**
 * Round 44: a built-in countdown design (shared/countdownDesigns). The template is fetched once per window, filled in for the
 * countdown's length, drawn inline, and then driven by the real timer: the digits shown are the timer's, and the SVG's own clock
 * (progress rings, bars, colour changes, the last ten seconds) is moved to the same moment, so every screen agrees even when the
 * countdown was paused, restarted or a window opened late.
 */

const cache = new Map<string, Promise<string>>()
export const designThumbUrl = (id: string): string => `media://countdown/thumbs/${id}.jpg`
export const designTemplateUrl = (file: string): string => `media://countdown/${file}.svg`
function loadTemplate(file: string): Promise<string> {
  let p = cache.get(file)
  if (!p) {
    p = fetch(designTemplateUrl(file)).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.text() })
    p.catch(() => cache.delete(file))
    cache.set(file, p)
  }
  return p
}

let seq = 0

/**
 * `secLeft`: what the countdown shows now (whole seconds are taken by rounding up, as the time on screen). `elapsedSec`: how far
 * into the countdown the design's clock should be. `running`: the clock moves on its own between updates; otherwise it holds.
 */
export function CountdownDesignView({ id, lengthSec, look, secLeft, elapsedSec, running, hideDigits = false }: {
  id: string; lengthSec: number; look?: DesignLook; secLeft: number; elapsedSec: number; running: boolean
  /** Round 60: a design of your own over a built-in one can hide its digits and show a timer box instead. */
  hideDigits?: boolean
}) {
  const design = countdownDesign(id)
  const file = design ? designFile(design, lengthSec) : null
  const [template, setTemplate] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const prefix = useMemo(() => `cdd${++seq}-`, [])
  const host = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let live = true
    setFailed(false)
    if (!file) return
    loadTemplate(file).then((t) => { if (live) setTemplate(t) }, () => { if (live) setFailed(true) })
    return () => { live = false }
  }, [file])

  const html = useMemo(() => (template ? instantiateDesign(template, lengthSec, look, prefix) : ''), [template, lengthSec, look, prefix])

  // The digits by place, with a copy made for a digit the template never drew (a design made for 5 minutes shown for 15).
  const digits = useRef<{ el: Element; place: DigitPlace; shows: number[] }[]>([])
  useLayoutEffect(() => {
    const root = host.current
    digits.current = []
    if (!root || !html) return
    const all = [...root.querySelectorAll('[data-cd]')]
    for (const el of all) {
      const t = parseDigitTag(el.getAttribute('data-cd'))
      if (t) digits.current.push({ el, place: t.place, shows: t.digits })
    }
    for (const place of ['m10', 'm1', 's10', 's1'] as DigitPlace[]) {
      const texts = digits.current.filter((d) => d.place === place && d.el.tagName.toLowerCase() === 'text')
      if (!texts.length) continue
      const have = new Set(texts.flatMap((d) => d.shows))
      for (let n = 0; n <= 9; n++) {
        if (have.has(n)) continue
        const copy = texts[0].el.cloneNode(true) as Element
        for (const c of [...copy.childNodes]) if (c.nodeType === 3) c.textContent = ''
        copy.insertBefore(copy.ownerDocument.createTextNode(String(n)), copy.firstChild)
        copy.setAttribute('data-cd', `${place}:${n}`)
        texts[0].el.parentNode?.insertBefore(copy, texts[0].el.nextSibling)
        digits.current.push({ el: copy, place, shows: [n] })
      }
    }
  }, [html])

  // Show the digits for the time now.
  useLayoutEffect(() => {
    const d = digitsFor(Math.ceil(Math.max(0, secLeft) - 1e-6))
    for (const x of digits.current) (x.el as SVGElement).style.opacity = !hideDigits && x.shows.includes(d[x.place]) ? '1' : '0'
  }, [secLeft, html, hideDigits])

  // Keep the design's own clock with the timer: jump only when it has drifted, so animations run smoothly in between.
  useEffect(() => {
    const svg = host.current?.querySelector('svg') as SVGSVGElement | null
    if (!svg || typeof svg.setCurrentTime !== 'function') return
    const want = Math.max(0, elapsedSec)
    if (Math.abs(svg.getCurrentTime() - want) > 0.35) svg.setCurrentTime(want)
    if (running) svg.unpauseAnimations()
    else { svg.pauseAnimations(); svg.setCurrentTime(want) }
  }, [elapsedSec, running, html])

  if (!design || failed) return <div style={{ position: 'absolute', inset: 0, background: '#000' }} data-design-missing={id} />
  return <div ref={host} data-countdown-design={id} style={{ position: 'absolute', inset: 0, overflow: 'hidden' }} dangerouslySetInnerHTML={{ __html: html }} />
}
