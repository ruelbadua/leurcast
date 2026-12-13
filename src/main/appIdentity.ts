import { app } from 'electron'
import { existsSync } from 'fs'
import { join } from 'path'

import { APP_NAME, legacyDataFolder } from '@shared/appName'

/** Imported first by the main process, before anything reads the data folder: the app's name, and its (possibly earlier) data folder. */
app.setName(APP_NAME)
const legacy = legacyDataFolder(app.getPath('appData'), existsSync)
app.setPath('userData', legacy ?? join(app.getPath('appData'), APP_NAME))
// Windows groups the taskbar button and picks its icon by this id: the same one the installer uses (electron-builder appId),
// so LeurCast has its own button and icon, also when it runs from source.
if (process.platform === 'win32') app.setAppUserModelId('org.church.worshippresenter')
