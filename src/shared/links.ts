/**
 * Round 185: settings that point at things in the library: the default theme, slideshow props, stream scenes, scheduled items, service
 * start times, timelines and slide macro cues. A restore gives those things new numbers, so the settings follow; one whose target is
 * not here is left out (and counted), never left pointing at something else.
 */
import { baseSlideId } from './arrangements'
import type { SlideCues } from './macros'
import type { ScheduledAction } from './schedule'
import type { ServiceStarts } from './serviceStart'
import { timelineKey, type Timelines } from './timeline'
import type { PropDef } from './types'
import type { StreamScene } from './streamScenes'

/** Each gives where the old one is now, or null when it is not in this library. */
export interface LinkMaps {
  theme(id: number): number | null
  presentation(id: number): number | null
  playlist(id: number): number | null
  item(id: number): number | null
  slide(id: string): string | null
}

/** A cue key taken apart: a service item's own slide, a slide of a song or presentation (with "~2" for a repeat), or neither. */
export function cueTarget(key: string): { item: number; rest: string } | { slide: string; rest: string } | null {
  const it = /^item:(\d{1,15}):(.+)$/.exec(key)
  if (it) return { item: Number(it[1]), rest: it[2] }
  if (key.includes(':')) return null // a slide from the Bible or Quick show, not in the library
  const slide = baseSlideId(key)
  return { slide, rest: key.slice(slide.length) }
}

/** The linked settings in `st` with their targets as they are here. Other settings are untouched. */
export function mapSettingsLinks(st: Record<string, unknown>, m: LinkMaps): { settings: Record<string, unknown>; lost: number } {
  const out: Record<string, unknown> = { ...st }
  let lost = 0
  const got = <T>(v: T | null): T | null => { if (v === null) lost++; return v }
  const entries = <T>(v: unknown): [string, T][] => (v && typeof v === 'object' && !Array.isArray(v) ? Object.entries(v as Record<string, T>) : [])
  const isRow = (x: unknown): boolean => !!x && typeof x === 'object'
  if (typeof st.defaultThemeId === 'number') out.defaultThemeId = got(m.theme(st.defaultThemeId))
  if (Array.isArray(st.props)) {
    out.props = (st.props as PropDef[]).map((p) => {
      if (!isRow(p) || typeof p.presentationId !== 'number') return p
      const { presentationId, ...rest } = p
      const id = got(m.presentation(presentationId))
      return id === null ? rest : { ...rest, presentationId: id }
    })
  }
  if (Array.isArray(st.streamScenes)) {
    out.streamScenes = (st.streamScenes as StreamScene[]).map((s) => (!isRow(s) || !Array.isArray(s.items) ? s : {
      ...s, items: s.items.flatMap((it): StreamScene['items'] => {
        if (it?.kind !== 'slides') return [it]
        const id = got(m.presentation(it.presentationId))
        return id === null ? [] : [{ ...it, presentationId: id }]
      })
    }))
  }
  if (Array.isArray(st.schedule)) {
    out.schedule = (st.schedule as ScheduledAction[]).flatMap((a) => {
      if (!isRow(a) || a.do?.type !== 'goLiveItem') return [a]
      const playlistId = m.playlist(a.do.playlistId), itemId = m.item(a.do.itemId)
      if (playlistId === null || itemId === null) { lost++; return [] }
      return [{ ...a, do: { ...a.do, playlistId, itemId } }]
    })
  }
  if (st.serviceStarts) {
    out.serviceStarts = Object.fromEntries(entries<string>(st.serviceStarts).flatMap(([k, t]) => { const id = got(m.playlist(Number(k))); return id === null ? [] : [[String(id), t]] })) satisfies ServiceStarts
  }
  if (st.timelines) {
    out.timelines = Object.fromEntries(entries<Timelines[string]>(st.timelines).flatMap(([k, c]) => {
      const id = got(m.item(Number(k.replace(/^item:/, ''))))
      return id === null ? [] : [[timelineKey(id), c]]
    })) satisfies Timelines
  }
  if (st.slideCues) {
    out.slideCues = Object.fromEntries(entries<string>(st.slideCues).flatMap(([k, macro]) => {
      const t = cueTarget(k)
      if (!t) return [[k, macro]]
      if ('item' in t) { const id = got(m.item(t.item)); return id === null ? [] : [[`item:${id}:${t.rest}`, macro]] }
      const id = got(m.slide(t.slide))
      return id === null ? [] : [[`${id}${t.rest}`, macro]]
    })) satisfies SlideCues
  }
  return { settings: out, lost }
}
