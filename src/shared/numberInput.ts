/** A number typed into a value box ("250", "250 %", "-12°", "0,25 em", "−5"), rounded to `decimals` and kept within min..max.
 *  Returns null when the text is not a number, so the box can go back to the value it had. */
export function parseNumberInput(text: string, min: number, max: number, decimals = 0): number | null {
  const t = text.replace(/[\s%°]|px|em/gi, '').replace(/[−–]/g, '-').replace(',', '.')
  if (!/^[-+]?(\d+(\.\d*)?|\.\d+)$/.test(t)) return null
  return clampRound(Number(t), min, max, decimals)
}

export function clampRound(v: number, min: number, max: number, decimals = 0): number {
  const f = 10 ** decimals
  const r = Math.round(Math.min(max, Math.max(min, v)) * f) / f
  return Object.is(r, -0) ? 0 : r
}

/** A value shown in a box: whole numbers as they are, others with the given number of decimals. */
export function formatNumber(v: number, decimals = 0): string {
  return decimals > 0 ? v.toFixed(decimals) : String(Math.round(v))
}
