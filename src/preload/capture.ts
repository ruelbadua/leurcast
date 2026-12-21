import { contextBridge, ipcRenderer } from 'electron'

/**
 * The hidden window that draws the stream: its only bridge is handing over the sound of the video it plays (stereo, 48 kHz,
 * float samples), so the stream carries it. Nothing else of LeurCast is reachable from this page.
 */
contextBridge.exposeInMainWorld('leurcastCapture', {
  audio: (samples: Float32Array): void => {
    if (samples instanceof Float32Array && samples.length > 0 && samples.length <= 48_000) ipcRenderer.send('capture:audio', samples)
  },
  // Round 123: a line for LeurCast's log about the stream's camera (opened, or why it could not be).
  status: (text: string): void => { if (typeof text === 'string' && text.length > 0) ipcRenderer.send('capture:status', text.slice(0, 400)) }
})
