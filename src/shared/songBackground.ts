import type { SongFull } from './types'

/** Round 166: how many slides of these songs show their own background (a picture of their own, or "no background"), which covers the song's. */
export const ownBackgroundSlides = (songs: Pick<SongFull, 'sections'>[]): { own: number; total: number } => {
  let own = 0, total = 0
  for (const s of songs) for (const sec of s.sections) for (const sl of sec.slides) { total++; if (sl.media !== undefined && sl.media !== null) own++ }
  return { own, total }
}
