import type { SqlDb as Db } from './migrate'
import { migrateLayouts } from '@shared/streamLayout'
import { OLD_BIBLE_BACKGROUND } from '../shared/bibleDefaults'
import { AUTO_LAYOUT, stageAutoFull } from '@shared/stageAuto'
import type { Settings } from '@shared/types'
import { DEFAULT_SETTINGS, validateSetting } from '@shared/validate'
import { transitionFollowUps } from '@shared/animation'

type Listener = (key: keyof Settings, all: Settings) => void

export class SettingsStore {
  private cache: Settings
  /** Round 178: the microphone delay set aside when LeurCast began to measure lip sync (0: there was none). */
  oldMicDelay = 0
  private listeners = new Set<Listener>()

  constructor(private db: Db) {
    this.cache = { ...DEFAULT_SETTINGS }
    const rows = db.prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[]
    for (const r of rows) {
      try {
        const v = JSON.parse(r.value)
        // Ignore stored values that no longer validate; fall back to safe defaults.
        if (r.key in DEFAULT_SETTINGS && validateSetting(r.key, v).ok) {
          ;(this.cache as unknown as Record<string, unknown>)[r.key] = v
        }
      } catch {
        /* corrupt row: keep default */
      }
    }
    // Settings saved before window styles and accent themes were separate: keep the look the person had.
    const has = (k: string) => rows.some((r) => r.key === k)
    const raw = (k: string): unknown => { try { return JSON.parse(rows.find((r) => r.key === k)?.value ?? 'null') } catch { return null } }
    if (!has('appearance') && raw('theme') === 'light') this.cache.appearance = 'daylight'
    if (!has('accentTheme') && has('accentColor')) this.cache.accentTheme = 'custom'
    // Saved before each transition had its own length: the one length the operator chose belongs to the transition they chose.
    if (!has('transitionDurations') && has('transitionMs')) this.cache.transitionDurations = { [this.cache.transitionType]: this.cache.transitionMs }
    // New slides are transparent (round 39): a Bible setting still on the old default colour moves over once. A colour the
    // operator chose is kept, and so is anything chosen after this (the move happens only once).
    if (this.getInternal('migrated.bibleTransparent') !== true) {
      const b = this.cache.bible
      if (b?.options?.background === OLD_BIBLE_BACKGROUND) this.cache.bible = { ...b, options: { ...b.options, background: 'transparent' } }
      if (has('bible')) this.write('bible', this.cache.bible)
      this.setInternal('migrated.bibleTransparent', true)
    }
    // Round 79: moving previews in the operator window and a second copy of the playing video on the stage display cost the
    // audience screen its smoothness on ordinary church computers. Once, both are turned to the lighter choice (the operator can
    // turn them back on in Settings › Performance); Best quality keeps its moving previews.
    if (this.getInternal('migrated.r79Lighter') !== true) {
      if (this.cache.livePreviews && this.cache.performance?.profile !== 'quality') { this.cache.livePreviews = false; this.write('livePreviews', false) }
      if (this.cache.videoCopies !== 'always' && this.cache.videoCopies !== 'still') { this.cache.videoCopies = 'still'; this.write('videoCopies', 'still') }
      this.setInternal('migrated.r79Lighter', true)
    }
    // Round 83: the operator asked for the Live monitor and stage display to show the playing video moving again. Once, the still
    // picture becomes "play it; a still picture if the audience screen struggles", which steps back by itself when needed.
    // Round 147: the one stream layout of Round 146 becomes the first saved layout ("Layout 1"), still in use if it was.
    if (this.getInternal('migrated.r147Layouts') !== true) {
      const m = migrateLayouts(this.cache.streamLayout, this.cache.streamLayouts)
      if (m) { this.cache.streamLayouts = m.saved; this.cache.streamLayout = m.current; this.write('streamLayouts', m.saved); this.write('streamLayout', m.current) }
      this.setInternal('migrated.r147Layouts', true)
    }
    // Round 178: a microphone delay set by hand before made up for errors that are now measured and corrected (and that moved while it was
    // set): on top of the correction it would put the microphone late. Once, it starts at 0 again; the log keeps the old value.
    if (this.getInternal('migrated.r178Sync') !== true) {
      const st = this.cache.stream
      if (st?.micDelayMs) { this.oldMicDelay = st.micDelayMs; this.cache.stream = { ...st, micDelayMs: 0 }; this.write('stream', this.cache.stream) }
      this.setInternal('migrated.r178Sync', true)
    }
    if (this.getInternal('migrated.r83VideoCopies') !== true) {
      if (this.cache.videoCopies === 'still') { this.cache.videoCopies = 'auto'; this.write('videoCopies', 'auto') }
      this.setInternal('migrated.r83VideoCopies', true)
    }
  }

  all(): Settings { return this.cache }
  get<K extends keyof Settings>(key: K): Settings[K] { return this.cache[key] }
  onChange(fn: Listener): void { this.listeners.add(fn) }

  set(key: string, value: unknown): Settings {
    // Round 190: the stage layout "auto" (a phone, a macro, a look) means: by itself again. A layout chosen by hand turns that off.
    if (key === 'stageLayoutId' && value === AUTO_LAYOUT) return this.set('stageAuto', { ...stageAutoFull(this.cache.stageAuto), on: true })
    const v = validateSetting(key, value)
    if (!v.ok) throw new Error(v.error)
    // Linked settings change together (a transition and its own length), in one step, before anyone is told.
    const by = key === 'stageLayoutId' ? { stageAuto: { ...stageAutoFull(this.cache.stageAuto), on: false } } : transitionFollowUps(key, value, this.cache)
    const follow = Object.entries(by).filter(([k, v]) => validateSetting(k, v).ok)
    this.write(key, value)
    for (const [k, v] of follow) this.write(k, v)
    this.cache = { ...this.cache, [key]: value, ...Object.fromEntries(follow) }
    for (const k of [key, ...follow.map(([k]) => k)]) this.listeners.forEach((l) => l(k as keyof Settings, this.cache))
    return this.cache
  }

  /** Internal keys (not part of Settings), e.g. last live session for recovery. */
  setInternal(key: string, value: unknown): void { this.write(key, value) }
  getInternal(key: string): unknown {
    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined
    if (!row) return undefined
    try { return JSON.parse(row.value) } catch { return undefined }
  }

  private write(key: string, value: unknown): void {
    this.db
      .prepare(`INSERT INTO settings(key, value, updated_at) VALUES (?, ?, ?)
                ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`)
      .run(key, JSON.stringify(value), new Date().toISOString())
  }
}
