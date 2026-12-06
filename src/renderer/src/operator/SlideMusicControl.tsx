import { Music, X } from 'lucide-react'
import type { SlideMusic } from '@shared/types'
import { useMedia } from './mediaStore'

/**
 * Round 44: background music for a slide. When the slide goes on screen the chosen song starts in the background music player and
 * keeps playing (looping) through the next slides, until a slide set to "Stop the music" fades it out or you stop it yourself.
 * Going back to a slide whose song is already playing never restarts it.
 */
export function SlideMusicControl({ music, onChange, field, btn }: { music: SlideMusic | undefined; onChange: (m: SlideMusic | undefined) => void; field: string; btn: string }) {
  const openPicker = useMedia((s) => s.openPicker)
  const choose = () => openPicker({ title: 'Choose background music', types: ['audio'], onPick: (a) => onChange({ assetId: a.id, title: a.name.slice(0, 200), action: 'play', volume: music?.volume }) })
  return (
    <div className="flex flex-col gap-1.5" data-slide-music>
      <span className="flex items-center gap-1.5 text-ink"><Music size={14} aria-hidden /> Background music</span>
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="Background music when this slide goes on screen" className={field} value={!music ? '' : music.action}
          onChange={(e) => {
            const v = e.target.value
            if (v === '') onChange(undefined)
            else if (v === 'stop') onChange({ assetId: 0, title: '', action: 'stop' })
            else if (music?.action === 'play') onChange(music)
            else choose()
          }}>
          <option value="">No change</option>
          <option value="play">Play a song…</option>
          <option value="stop">Stop the music</option>
        </select>
        {music?.action === 'play' && <>
          <button className={btn} onClick={choose} title="Choose another song" data-slide-music-title>{music.title || 'Song'}</button>
          <label className="flex items-center gap-1.5">Volume
            <input type="range" min={0} max={100} step={5} value={music.volume ?? 80} aria-label="Music volume" onChange={(e) => onChange({ ...music, volume: Number(e.target.value) })} />
            <span className="w-9 text-right tabular-nums">{music.volume ?? 80}%</span>
          </label>
        </>}
        {music && <button className={btn} aria-label="Remove the background music" onClick={() => onChange(undefined)}><X size={13} aria-hidden /></button>}
      </div>
      <span className="text-[11px]">Starts in the background music player when this slide goes on screen and keeps playing over the next slides. Add audio files to the media library first.</span>
    </div>
  )
}
