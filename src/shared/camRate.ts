/**
 * Round 172: the log line about the stream camera's speed. Before, every camera slower than asked was put down to its low-light
 * setting, also when the camera sent everything and the computer was too busy to show it. `shown` is how many pictures a second
 * reached the page, `sent` how many the camera delivered (null when Chromium does not say).
 * Self-contained: the stream page runs this very function (pages.ts puts its source in the page).
 */
export function camRateText(name: string, size: string, want: number, shown: number, sent: number | null): string {
  const t = name + ': ' + size + ' at ' + want + ' pictures a second asked; '
  const enough = want * 0.8
  if (sent === null) {
    return t + 'it showed ' + shown + ' a second' + (shown > 0 && shown < enough ? " (fewer than asked: the camera's low-light setting in a dim room, or this computer was busy)" : '')
  }
  const s = t + 'it sent ' + sent + ' a second'
  if (sent > 0 && sent < enough) return s + " (fewer than asked: usually the camera's low-light setting in a dim room; more light, or turning off low-light compensation in the camera's own settings, gives the full rate)" + (shown < sent * 0.8 ? ', and ' + shown + ' were shown (this computer was busy)' : '')
  if (shown < enough && sent > 0) return s + ', but only ' + shown + ' were shown: the camera is fine, this computer was too busy to show them all'
  return s
}
