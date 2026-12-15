import type { PlaylistItem } from './types'

/**
 * Round 101 (user: "editing a slide from the Playlist always opens Edit Text Slide"): which editor a service item's Edit opens.
 * - countdown: the Countdown editor (or the Countdown designer when the countdown uses a design made there)
 * - motion: the Motion loop editor, for an item that is only a motion loop (no words)
 * - song: the Song editor (Song Studio) on that slide; "Change background…" keeps the quick background editor
 * - the rest keep their own editors: text slide, Scripture, media, presentation slide
 */
export type EditorKind = 'countdown' | 'motion' | 'song' | 'songSlide' | 'text' | 'bible' | 'media' | 'presentation' | 'none'

export function editorFor(item: Pick<PlaylistItem, 'type' | 'custom' | 'refId' | 'missing'>, focus: 'content' | 'background' = 'content'): EditorKind {
  if (item.missing) return 'none'
  const c = item.custom
  if (item.type === 'slide' && c?.countdown) return 'countdown'
  if (item.type === 'slide' && c && c.media?.kind === 'motion' && c.media.motion && !c.text.trim() && focus === 'content') return 'motion'
  if (item.type === 'song') return item.refId === null ? 'none' : focus === 'background' ? 'songSlide' : 'song'
  if (item.type === 'slide') return c ? 'text' : 'none'
  if (item.type === 'bible') return 'bible'
  if (item.type === 'media') return 'media'
  if (item.type === 'presentation') return 'presentation'
  return 'none'
}
