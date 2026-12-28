import { readFileSync, writeFileSync } from 'node:fs'
import { dialog } from 'electron'
import { isLangCode, pickLanguage, translate, type Key, type LangCode } from '@shared/i18n'
import { plainMessage } from '@shared/plainError'
import type { Answer, FoundBackup } from './libraryStart'

/** Round 229: the chosen language, also in a small file: the library that keeps it cannot be read when it is damaged. */
export function keepLanguage(file: string, language: string): void {
  try { if (isLangCode(language)) writeFileSync(file, language) } catch { /* only for that question; the computer's language is used */ }
}
/** The language chosen in LeurCast, else the computer's own when it is one of ours, else English. */
export function startLanguage(file: string, computer: readonly string[]): LangCode {
  try { const v = readFileSync(file, 'utf8').trim(); if (isLangCode(v)) return v } catch { /* never written */ }
  return pickLanguage(computer)
}

/** Round 203: the question when the library file is damaged (see libraryStart.ts). Round 229: in the operator's language. */
export async function askAboutLibrary(lang: LangCode, newest: FoundBackup | null, problem: string | null): Promise<Answer> {
  const t = (key: Key, params?: Record<string, string>): string => translate(lang, key, params)
  for (;;) {
    const choices: { label: string; answer: Answer | 'choose' }[] = [
      ...(newest ? [{ label: t('lib.use', { date: newest.at.toLocaleString(lang, { dateStyle: 'medium', timeStyle: 'short' }) }), answer: { do: 'restore', path: newest.path } as Answer }] : []),
      { label: t('lib.choose'), answer: 'choose' }, { label: t('lib.empty'), answer: { do: 'empty' } }, { label: t('lib.quit'), answer: { do: 'quit' } }]
    const r = await dialog.showMessageBox({
      type: 'warning', title: 'LeurCast', noLink: true, buttons: choices.map((c) => c.label), defaultId: 0, cancelId: choices.length - 1,
      message: t(problem ? 'lib.badBackup' : 'lib.damaged'), detail: `${problem ? `${plainMessage(problem)}\n\n` : ''}${t('lib.about')}`
    })
    const a = choices[r.response]?.answer ?? { do: 'quit' }
    if (a !== 'choose') return a
    const f = await dialog.showOpenDialog({ title: t('lib.chooseTitle'), properties: ['openFile'], filters: [{ name: t('lib.file'), extensions: ['shepbackup'] }] })
    if (!f.canceled && f.filePaths[0]) return { do: 'restore', path: f.filePaths[0] }
  }
}
