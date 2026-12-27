/**
 * Round 202: the notes churches see in Settings › Updates and on the release page: the newest entries of What's New
 * (src/shared/appInfo.ts), written to dist/release-notes.md. Before, a file kept by hand was used, and it had stopped two rounds back.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

/** The newest entry whole, then as many whole older ones as fit (the card in LeurCast shows about 1200 letters). */
export function notesFrom(news, max = 1150) {
  const one = (n) => `${n.title.replace(/^Round \d+:\s*(.)/, (_, c) => c.toUpperCase())}\n\n${n.items.map((i) => `- ${i}`).join('\n')}`
  let text = news.length ? one(news[0]) : ''
  for (const n of news.slice(1)) { const more = `${text}\n\n${one(n)}`; if (more.length > max) break; text = more }
  return `${text}\n`
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { WHATS_NEW } = await import(pathToFileURL(join(process.cwd(), 'src/shared/appInfo.ts')).href) // Node reads TypeScript by itself since 22.18
  mkdirSync('dist', { recursive: true })
  writeFileSync('dist/release-notes.md', notesFrom(WHATS_NEW))
  console.log('✓ Release notes written from What’s New')
}
