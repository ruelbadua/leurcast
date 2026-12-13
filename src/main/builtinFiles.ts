import { app } from 'electron'
import { join } from 'path'

/**
 * Round 44: folders of designs that ship with LeurCast (countdown designs, motion designs). Installed, they are in the app's
 * resources folder (electron-builder > extraResources); from source, in resources/ of the project.
 */
export function builtinDir(kind: 'countdowns' | 'motion' | 'bibles'): string {
  return app.isPackaged ? join(process.resourcesPath, kind) : join(app.getAppPath(), 'resources', kind)
}

/** A built-in file's name as it may appear in a URL: letters, digits and dashes, then .svg or .jpg. Nothing else is ever served. */
export const isBuiltinFileName = (name: string): boolean => /^[a-z0-9][a-z0-9-]{0,60}\.(svg|jpg)$/.test(name)
