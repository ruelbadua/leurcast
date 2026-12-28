import { useLayoutEffect, useRef, type RefObject } from 'react'
import type { KeyStyle } from '@shared/output2'
import { largestFit } from '@shared/textFit'

/** The second screen's own way of showing words ("Words only", Fill and Key). The screen and its editor's preview draw the same thing. */
const FONT = '"Segoe UI", "Nirmala UI", "Malgun Gothic", "Microsoft YaHei", system-ui, sans-serif'

/**
 * Round 225: the words have the chosen size, and only words that would be cut off are drawn smaller, as large as the room allows.
 * The size is set on the element itself, before anything is painted, and everything in it is in `em`.
 */
function useFit(ref: RefObject<HTMLDivElement | null>, size: number, room: number, ...of: unknown[]): void {
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.fontSize = `${largestFit(size, (px) => { el.style.fontSize = `${px}px`; return el.offsetHeight <= room })}px`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size, room, ...of])
}

/** "Words only": the live words in large plain text on black. */
export function PlainWords({ words, alt, w, h, scale, altColor }: { words: string; alt?: string; w: number; h: number; scale: number; altColor: string }) {
  const ref = useRef<HTMLDivElement>(null)
  // The 5% edge is measured from the width on all four sides.
  useFit(ref, Math.round((h / 11) * (scale / 100)), h - w * 0.1, words, alt, w)
  return (
    <div style={{ position: 'absolute', inset: 0, width: w, height: h, background: '#000', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '5%', boxSizing: 'border-box', textAlign: 'center', fontFamily: FONT }}>
      <div ref={ref} data-plain-words>
        <div style={{ color: '#fff', fontWeight: 700, lineHeight: 1.25, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{words}</div>
        {words && alt && <div style={{ color: altColor, fontSize: '0.7em', fontStyle: 'italic', lineHeight: 1.25, marginTop: '0.4em', whiteSpace: 'pre-wrap' }}>{alt}</div>}
      </div>
    </div>
  )
}

/** The words of the fill and the key: across the bottom or in the middle, with or without a band behind. */
export function KeyWords({ words, alt, w, h, ks, altColor }: { words: string; alt?: string; w: number; h: number; ks: KeyStyle; altColor: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const lower = ks.layout === 'lower'
  useFit(ref, Math.round((h / (lower ? 16 : 11)) * (ks.size / 100)), h * 0.88, words, alt, w, lower, ks.band)
  if (!words) return null
  return (
    <div ref={ref} data-key-words style={{
      position: 'absolute', left: lower ? '6%' : '8%', right: lower ? '6%' : '8%', ...(lower ? { bottom: '6%' } : { top: '50%', transform: 'translateY(-50%)' }),
      padding: ks.band ? '0.35em 0.7em' : 0, borderRadius: '0.25em', background: ks.band ? `rgba(0,0,0,${ks.bandOpacity / 100})` : 'transparent', textAlign: 'center', fontFamily: FONT
    }}>
      <div style={{ color: '#fff', fontWeight: 700, lineHeight: 1.2, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', textShadow: ks.band ? 'none' : '0 2px 6px rgba(0,0,0,.8)' }}>{words}</div>
      {alt && <div style={{ color: altColor, fontSize: '0.7em', fontStyle: 'italic', lineHeight: 1.2, marginTop: '0.3em', whiteSpace: 'pre-wrap' }}>{alt}</div>}
    </div>
  )
}
