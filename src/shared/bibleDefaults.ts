import { THEME_PRESETS } from './themes'
import type { BibleOptions, BibleSettings } from './types'

const look = THEME_PRESETS.find((p) => p.name === 'Bible reading') ?? THEME_PRESETS[0]

export const DEFAULT_BIBLE_OPTIONS: BibleOptions = {
  versesPerSlide: 2, maxChars: 260, showVerseNumbers: true, showReference: true, referenceStyle: 'full', showTranslation: true,
  background: 'transparent', media: null, format: { ...look.data.format } // transparent like every new slide; a colour or theme can be chosen
}
export const DEFAULT_BIBLE_SETTINGS: BibleSettings = { translation: null, recents: [], options: DEFAULT_BIBLE_OPTIONS }

/** The Bible background before slides became transparent by default (a saved setting still holding it is moved to transparent once). */
export const OLD_BIBLE_BACKGROUND = look.data.background
