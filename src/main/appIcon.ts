import { app, nativeImage, type NativeImage } from 'electron'
import { existsSync } from 'fs'
import { join } from 'path'

/**
 * The LeurCast icon for every window: the title bar, the taskbar button and Alt+Tab. Without it, Windows shows the Electron icon
 * whenever LeurCast runs from source (npm run dev), and for windows Windows cannot match to the installed program. Installed, the
 * icon comes from the app's resources folder (electron-builder > extraResources); from source, from build/.
 */
let cached: NativeImage | null | undefined

export function appIcon(): NativeImage | undefined {
  if (cached !== undefined) return cached ?? undefined
  const names = process.platform === 'win32' ? ['icon.ico', 'icon.png'] : ['icon.png']
  const dirs = app.isPackaged ? [process.resourcesPath] : [join(app.getAppPath(), 'build')]
  const file = dirs.flatMap((d) => names.map((n) => join(d, n))).find((p) => existsSync(p))
  const img = file ? nativeImage.createFromPath(file) : null
  cached = img && !img.isEmpty() ? img : null
  return cached ?? undefined
}
