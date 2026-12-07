// The page's only way to the Licence Maker's main process.
const { contextBridge, ipcRenderer } = require('electron')
const call = (name) => (...a) => ipcRenderer.invoke(`maker:${name}`, ...a)
contextBridge.exposeInMainWorld('maker', Object.fromEntries(
  ['state', 'chooseDir', 'keygen', 'parseRequest', 'issue', 'release', 'check', 'list', 'issuedText', 'openFile', 'saveAs', 'openFolder', 'mail'].map((n) => [n, call(n)])
))
