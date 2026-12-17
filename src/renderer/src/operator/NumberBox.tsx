import { useEffect, useRef, useState } from 'react'
import { clampRound, formatNumber, parseNumberInput } from '@shared/numberInput'

/**
 * The small box beside a slider where an exact value can be typed. Typing does not change anything until Enter is pressed or the
 * box is left; Escape puts the old value back. Up/Down change the value by one step (Shift: ten steps) at once. A value outside
 * min..max is brought inside it, and text that is not a number is ignored.
 */
export function NumberBox({ value, shown, min, max, step = 1, decimals = 0, unit = '', label, onChange, testId }: {
  value: number
  /** What to show while the slider beside it is dragged (before the value is saved). */
  shown?: number
  min: number; max: number; step?: number; decimals?: number; unit?: string
  label: string
  onChange: (v: number) => void
  testId?: string
}) {
  const [text, setText] = useState(formatNumber(value, decimals))
  const [typing, setTyping] = useState(false)
  const cancelled = useRef(false) // Escape: leaving the box must not apply what was typed
  useEffect(() => { if (!typing) setText(formatNumber(value, decimals)) }, [value, decimals, typing])
  const commit = (): void => {
    setTyping(false)
    if (cancelled.current) { cancelled.current = false; setText(formatNumber(value, decimals)); return }
    const v = parseNumberInput(text, min, max, decimals)
    if (v === null) { setText(formatNumber(value, decimals)); return }
    setText(formatNumber(v, decimals))
    if (v !== value) onChange(v)
  }
  return (
    <span className="flex shrink-0 items-center rounded-sm border border-line bg-base pr-1.5 focus-within:border-preview">
      <input data-number-box={testId ?? label} aria-label={`${label} value`} inputMode="decimal" spellCheck={false}
        value={typing ? text : formatNumber(shown ?? value, decimals)}
        onFocus={(e) => { setTyping(true); setText(formatNumber(value, decimals)); e.currentTarget.select() }}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
          else if (e.key === 'Escape') { e.stopPropagation(); cancelled.current = true; e.currentTarget.blur() }
          else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault()
            const base = parseNumberInput(text, min, max, decimals) ?? value
            const v = clampRound(base + (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1), min, max, decimals)
            setText(formatNumber(v, decimals))
            if (v !== value) onChange(v)
          }
        }}
        className="w-12 bg-transparent py-0.5 pl-1.5 text-right text-xs tabular-nums text-ink outline-none" />
      {unit && <span className="ml-0.5 text-xs text-muted">{unit.trim()}</span>}
    </span>
  )
}
