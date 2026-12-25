/**
 * Round 163: the microphone / sound input, as the operator sees it.
 *
 * How sound input works in LeurCast (why there was no picker on the main screen): LeurCast's windows never open a microphone
 * (permissions.ts: the room sound reaches the speakers through the sound desk, and a microphone opened in a window would feed
 * back). The only part that listens to one is the encoder (ffmpeg) for the stream, the program recording and the feed for OBS and
 * vMix. It opens the device named in the streaming settings (`stream.audioDevice`), by the name ffmpeg itself lists, so there is
 * one setting and it lives with the stream. This module only describes that setting for the picker; it opens nothing.
 */
export interface AudioInput { id: string; label: string }

export type MicUse = 'stream' | 'recording' | 'none'

export interface MicView {
  /** The name to show for the chosen input ('' = none). */
  label: string
  /** Whether the chosen input is in the list now (null: no list on this computer, or nothing is chosen). */
  found: boolean | null
  /** What uses the input right now. */
  use: MicUse
  /** A choice made now waits for the next recording (that recording opened the device itself). */
  waitsForNext: boolean
  /** One plain sentence on what a change does now. */
  note: string
}

export const inputLabel = (device: string, inputs: readonly AudioInput[]): string =>
  !device ? '' : (inputs.find((i) => i.id === device)?.label ?? device)

const streamOn = (s: string): boolean => s !== 'idle' && s !== 'error'
const recordOn = (r: string): boolean => r === 'recording' || r === 'starting' || r === 'stopping'

export function micView(o: { device: string; inputs: readonly AudioInput[]; listed: boolean; streamState: string; recordState: string; recordOwnEncoder: boolean }): MicView {
  const label = inputLabel(o.device, o.inputs)
  const found = !o.device || !o.listed || o.inputs.length === 0 ? null : o.inputs.some((i) => i.id === o.device)
  const recOwn = recordOn(o.recordState) && o.recordOwnEncoder
  const use: MicUse = streamOn(o.streamState) ? 'stream' : recordOn(o.recordState) ? 'recording' : 'none'
  const note = recOwn
    ? 'A new choice is used at once: this recording (its own size and quality) goes on in a new part with the new input. The picture does not stop, the sound pauses for about a second, and the parts are joined into one file when the recording stops.'
    : use !== 'none'
      ? 'A new choice is used at once: the sound pauses for about a second, the picture carries on, viewers stay connected and the recording keeps going. If the input cannot be opened, the previous one comes back.'
      : 'Used by the stream, recordings and the OBS / vMix feed when they start. Nothing listens to it until then.'
  return { label, found, use, waitsForNext: false, note } // Round 165: an own-size recording switches too (a new part)
}

/** Whether two lists name the same inputs (a refresh that found nothing new changes nothing on screen). */
export const sameInputs = (a: readonly AudioInput[], b: readonly AudioInput[]): boolean =>
  a.length === b.length && a.every((x, i) => x.id === b[i].id && x.label === b[i].label)
