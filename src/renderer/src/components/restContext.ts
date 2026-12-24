import { createContext } from 'react'

/**
 * Round 161: true while the slide is not seen: a full-screen video covers it, or the screen is black. Its moving parts then rest
 * instead of drawing pictures nobody sees: an SVG motion loop stops copying frames into its canvas (its own animation clock keeps
 * running, so it carries on exactly where it would be, with no restart), CSS loops and a background video pause. Measured in
 * Round 161: an SVG loop under a full-screen video kept costing ~66% of a processor core on the audience screen.
 */
export const RestContext = createContext(false)

/** CSS that pauses every animation inside the resting slide (layered motion loops, moving text), so it carries on when seen again. */
export const REST_CSS = '[data-resting] *, [data-resting] *::before, [data-resting] *::after { animation-play-state: paused !important; }'
