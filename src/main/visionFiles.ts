import { app } from 'electron'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

/** The face and person finder's files (lipCheck.ts, cutOut.ts): beside the app when installed, from node_modules and resources in development. */
export function visionFile(name: string): string {
  if (app.isPackaged) return join(process.resourcesPath, 'lips', name)
  return /\.(task|tflite)$/.test(name) ? join(app.getAppPath(), 'resources', 'lips', name) : join(app.getAppPath(), 'node_modules', '@mediapipe', 'tasks-vision', name)
}

/** Round 201: an installer built without these files (a package not installed on the building computer) gives a clear message. */
export function needVisionFiles(names: string[], what: string): void {
  if (names.every((n) => existsSync(visionFile(n)))) return
  throw new Error(app.isPackaged ? `This copy of LeurCast was built without the files for ${what}. Install a newer version of LeurCast.` : `The files for ${what} are missing. Run npm install, then start LeurCast again.`)
}
