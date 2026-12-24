import { spawn } from 'node:child_process'
import { existsSync, statSync } from 'node:fs'
import { delimiter, dirname, join } from 'node:path'
import { listAudioDevicesArgs, listPulseSourcesArgs, parseDshowAudioDevices, parsePulseSources, type AudioInput } from '@shared/stream'

const exe = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg'
const isFile = (p: string): boolean => { try { return statSync(p).isFile() } catch { return false } }

/**
 * Finds ffmpeg. A location chosen in the settings is used as-is (and is an error if it is wrong, so a typo is never hidden).
 * Otherwise: a copy shipped inside the app, one next to the program, then the system PATH.
 */
export function findFfmpeg(configured: string): string | null {
  if (configured.trim() !== '') return isFile(configured.trim()) ? configured.trim() : null
  const candidates = [
    join(process.resourcesPath ?? '', 'ffmpeg', exe),
    join(dirname(process.execPath), exe),
    ...(process.env.PATH ?? '').split(delimiter).filter(Boolean).map((d) => join(d, exe))
  ]
  return candidates.find(isFile) ?? null
}

/**
 * Audio inputs the encoder can listen to: what ffmpeg itself can open, so a name in the list is one the stream and recordings can
 * really use. Windows: DirectShow (the name is also what people see). Round 163: Linux too (PulseAudio / PipeWire), with each
 * input's own name. Elsewhere (macOS) there is no list and the operator types the device.
 */
export function listAudioInputs(ffmpegPath: string): Promise<AudioInput[]> {
  const win = process.platform === 'win32'
  if (!win && process.platform !== 'linux') return Promise.resolve([])
  return new Promise((resolve) => {
    let out = ''
    const p = spawn(ffmpegPath, win ? listAudioDevicesArgs() : listPulseSourcesArgs(), { windowsHide: true })
    const done = (): void => resolve(win ? parseDshowAudioDevices(out).map((id) => ({ id, label: id })) : parsePulseSources(out))
    const timer = setTimeout(() => { p.kill(); done() }, 8000)
    p.stderr.on('data', (c: Buffer) => { out += c.toString('utf8') })
    p.stdout.on('data', (c: Buffer) => { out += c.toString('utf8') }) // -sources writes its list here
    p.on('error', () => { clearTimeout(timer); resolve([]) })
    p.on('close', () => { clearTimeout(timer); done() })
  })
}
/** The inputs' ids only (what the stream settings store). */
export const listAudioDevices = async (ffmpegPath: string): Promise<string[]> => (await listAudioInputs(ffmpegPath)).map((d) => d.id)

export const ffmpegExists = (p: string): boolean => existsSync(p)
