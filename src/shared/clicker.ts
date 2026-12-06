/**
 * Presentation clickers and wireless remotes (Logitech, Kensington, Targus, phone "keyboard" apps) send ordinary keys:
 * PageDown / PageUp for next and previous, sometimes the arrow keys, and "." or B for a black screen. The operator window has
 * these as shortcuts; the audience, second and stage screens hand them over too, so a clicker keeps working when one of those
 * windows has the keyboard focus (after a click on the projector, for example).
 */
export type ClickerAction = 'next' | 'previous' | 'black'

export function clickerAction(e: { key: string; ctrlKey?: boolean; altKey?: boolean; metaKey?: boolean }): ClickerAction | null {
  if (e.ctrlKey || e.altKey || e.metaKey) return null
  switch (e.key) {
    case 'PageDown': case 'ArrowRight': case 'ArrowDown': case ' ': case 'Enter': return 'next'
    case 'PageUp': case 'ArrowLeft': case 'ArrowUp': case 'Backspace': return 'previous'
    case '.': case 'b': case 'B': return 'black'
    default: return null
  }
}
