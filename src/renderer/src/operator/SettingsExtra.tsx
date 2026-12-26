import { MicPicker } from './MicPicker'
import { useEffect, useRef, useState } from 'react'
import { BookOpen, Download, FileDown, FileText, FileUp, Film, Image as ImageIcon, Music, Play, Sparkles, Square, Trash2, Upload, Volume2 } from 'lucide-react'
import { DEFAULT_SETTINGS } from '@shared/validate'
import { MOTION_LOOPS } from '@shared/motionLoops'
import { requireFeature } from './licenseStore'
import type { MediaType, PresentationSummary, TransferOutcome } from '@shared/types'
import { listAudioOutputs, type AudioOutputDevice } from '../lib/audioOutput'
import { SAME_AS_VIDEOS, SOUND_ROUTES, routeLabel, routeValue, setRoute, soundSink, type SoundRoute } from '@shared/audioRoutes'
import { Card, Page, Row } from './settingsUi'
import { useOperator } from './store'
import { useBible } from './bibleStore'
import { BibleCatalogDialog } from './BibleCatalog'
import { confirmAsk } from './confirm'
import { arrangementsAdded, oneLanguageNote } from './TransferDialog'
import { exportPresentationPdf } from './PrintSlides'
import { usePresentations } from './presentationStore'
import { useMedia } from './mediaStore'

const btn = 'flex items-center gap-1.5 rounded-lg border border-line bg-raised px-3 py-2 text-sm text-ink transition-colors hover:border-muted disabled:opacity-45'
const primaryBtn = 'flex items-center gap-1.5 rounded-lg bg-preview px-3.5 py-2 text-sm font-semibold text-onaccent transition hover:brightness-110 disabled:opacity-45'
const field = 'rounded-lg border border-line bg-base p-2 text-sm text-ink'
const plural = (n: number, w: string): string => `${n} ${w}${n === 1 ? '' : 's'}`

/** Runs one export or import at a time, and says how it went (a toast for success, the notice bar for a problem). */
function useRunner() {
  const showInfo = useOperator((s) => s.showInfo)
  const setNotice = useOperator((s) => s.setNotice)
  const [busy, setBusy] = useState<string | null>(null)
  const run = async (what: string, fn: () => Promise<string | null>) => {
    if (busy) return
    setBusy(what)
    try { const msg = await fn(); if (msg) showInfo(msg) } catch (e) { setNotice((e as Error).message) } finally { setBusy(null) }
  }
  return { busy, run }
}
const saved = (r: TransferOutcome | null, what: string): string | null => (r ? `${what} saved: ${r.location}` : null)

/**
 * Round 43, Settings > Backup & import: export and import by kind. Presentations (and one as a PDF), songs as text or LeurCast
 * files, media files by kind, and the built-in motion designs as moving SVG pictures.
 */
export function ExchangeCards() {
  const { busy, run } = useRunner()
  const saveNow = useOperator((s) => s.saveNow)
  const loadSongs = useOperator((s) => s.loadSongs)
  const setDialog = useOperator((s) => s.setDialog)
  const [pres, setPres] = useState<PresentationSummary[]>([])
  const [presId, setPresId] = useState<number | ''>('')
  const [motion, setMotion] = useState<string>('all')
  useEffect(() => {
    void window.api.presentations.list({ query: '', templates: false, trashed: false }).then((l) => { setPres(l); setPresId((v) => (v === '' && l[0] ? l[0].id : v)) }).catch(() => setPres([]))
  }, [])

  const exportMedia = (types: MediaType[], label: string) => run(label, async () => {
    const r = await window.api.transfer.exportMedia(types)
    return r ? `${plural(r.count, 'file')} copied to ${r.location}${r.skipped ? ` (${r.skipped} missing from the media folder)` : ''}` : null
  })
  const importSongs = () => run('songs-in', async () => {
    const p = await window.api.transfer.previewSongs()
    if (!p) return null
    const fresh = p.items.filter((it) => it.duplicates.length === 0).map((it) => it.song)
    const dupes = p.items.length - fresh.length
    // Round 188: a song that is already here still gets the arrangements it does not have.
    const gains = p.items.filter((it) => it.duplicates.length > 0 && it.adds).map((it) => it.song)
    if (gains.length) await saveNow()
    const arr = gains.length ? await window.api.transfer.addArrangements(gains) : { added: 0, notes: [] }
    if (arr.added) await useOperator.getState().rereadSong()
    const more = `${arr.added ? ` ${arrangementsAdded(arr.added)}` : ''}${arr.notes.length ? ` ${arr.notes.join(' ')}` : ''}${p.errors.length ? ` ${p.errors.join(' ')}` : ''}`
    if (!fresh.length && arr.added) return `All ${plural(p.items.length, 'song')} are already in your library.${more}`
    if (!fresh.length) throw new Error(p.items.length ? `All ${plural(p.items.length, 'song')} are already in your library.` : `No songs could be read from those files.${p.errors.length ? ` ${p.errors.join(' ')}` : ''}`)
    const r = await window.api.transfer.importSongs(fresh)
    await loadSongs()
    return `Imported ${plural(r.created, 'song')}${dupes ? `; ${dupes} already here (skipped)` : ''}${r.failed.length ? `; ${r.failed.length} could not be saved` : ''}.${more}`
  })
  const importMotion = () => run('motion-in', async () => {
    const r = await window.api.media.importMotion()
    if (!r) return null
    await useMedia.getState().load()
    if (!r.added.length && !r.duplicates.length) throw new Error(r.errors.join(' ') || 'No motion loop was imported.')
    return `Imported ${plural(r.added.length, 'motion loop')}${r.duplicates.length ? `; ${r.duplicates.length} already in the library (now under Motion loops)` : ''}${r.errors.length ? `; ${r.errors.length} could not be imported` : ''}.`
  })
  const importMedia = () => run('media-in', async () => {
    const r = await window.api.media.importDialog()
    if (!r) return null
    await useMedia.getState().load()
    return `Imported ${plural(r.added.length, 'file')}${r.duplicates.length ? `; ${r.duplicates.length} already in the library` : ''}${r.errors.length ? `; ${r.errors.length} could not be imported` : ''}.`
  })

  return (
    <>
      <Card title="Presentations">
        <Row label="Export presentations" hint="Every presentation and template, with the pictures and videos they use, in one file. Import it on another computer below.">
          <button className={btn} disabled={!!busy} onClick={() => void run('pres-out', async () => { await saveNow(); return saved(await window.api.transfer.exportPresentations(), 'Presentations') })}><FileDown size={14} aria-hidden /> {busy === 'pres-out' ? 'Saving…' : 'Export…'}</button>
        </Row>
        <Row label="Import presentations" hint="From a presentations export or a full backup. Presentations you already have are not doubled.">
          <button className={btn} disabled={!!busy} onClick={() => void run('pres-in', async () => {
            const r = await window.api.transfer.importPresentations()
            if (!r) return null
            await usePresentations.getState().load()
            return `Presentations: ${r.added} added, ${r.existing} already here${r.media ? `, ${plural(r.media, 'media file')} added` : ''}.${r.warnings.length ? ` ${r.warnings.join(' ')}` : ''}`
          })}><FileUp size={14} aria-hidden /> Import…</button>
        </Row>
        <Row label="Save a presentation as PDF" hint="One slide per page, drawn exactly as on the screen (videos show as their background colour).">
          <div className="flex items-center gap-2">
            <select aria-label="Presentation to save as PDF" className={`${field} max-w-[220px]`} value={presId} onChange={(e) => setPresId(e.target.value ? Number(e.target.value) : '')}>
              {pres.length === 0 && <option value="">No presentations yet</option>}
              {pres.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
            </select>
            <button className={btn} disabled={!!busy || presId === ''} onClick={() => void run('pdf', async () => { await saveNow(); return saved(await exportPresentationPdf(Number(presId)), 'PDF') })}><FileText size={14} aria-hidden /> {busy === 'pdf' ? 'Making…' : 'PDF…'}</button>
          </div>
        </Row>
        <Row label="Import PowerPoint, PDF or photos" hint="Becomes a presentation, with its pictures kept out of the media library.">
          <button className={btn} onClick={() => setDialog('importSlides')}><Upload size={14} aria-hidden /> Import slides…</button>
        </Row>
      </Card>
      <Card title="Songs">
        <Row label="Export all songs" hint="Text: one .txt file per song, with [Verse] and [Chorus] headings, readable anywhere. ChordPro: one .cho file per song with its chords, for musicians’ chord apps. JSON: one LeurCast file with formatting, chords, arrangements and built-in moving backgrounds. Your own pictures and videos go into a backup, not into a song file.">
          <div className="flex max-w-[260px] flex-wrap justify-end gap-2">
            <button className={btn} disabled={!!busy} onClick={() => void run('songs-txt', async () => { await saveNow(); const r = await window.api.transfer.exportSongs('all', 'text'); return r ? `${plural(r.count, 'song')} saved as text: ${r.location}` : null })}><FileDown size={14} aria-hidden /> Text…</button>
            <button className={btn} disabled={!!busy} onClick={() => void run('songs-cho', async () => { await saveNow(); const r = await window.api.transfer.exportSongs('all', 'chordpro'); return r ? `${plural(r.count, 'song')} saved as ChordPro: ${r.location}.${oneLanguageNote(r)}` : null })}><FileDown size={14} aria-hidden /> ChordPro…</button>
            <button className={btn} disabled={!!busy} onClick={() => void run('songs-json', async () => { await saveNow(); const r = await window.api.transfer.exportSongs('all', 'native'); return r ? `${plural(r.count, 'song')} saved: ${r.location}` : null })}><FileDown size={14} aria-hidden /> JSON…</button>
          </div>
        </Row>
        <Row label="Import songs" hint="Text (.txt) or JSON files, and OpenLyrics, ChordPro, SongSelect, .pro6 and .pro. Songs already in your library are skipped; arrangements they do not have are added. To pick songs one by one, use Backup, restore and songs.">
          <button className={btn} disabled={!!busy} onClick={() => void importSongs()}><FileUp size={14} aria-hidden /> {busy === 'songs-in' ? 'Importing…' : 'Import…'}</button>
        </Row>
      </Card>
      <Card title="Media">
        <Row label="Export media files" hint="Copies the files out of the media library into a folder you choose, under their library names.">
          <div className="flex flex-wrap justify-end gap-2">
            <button className={btn} disabled={!!busy} onClick={() => void exportMedia(['video'], 'm-video')}><Film size={14} aria-hidden /> Videos…</button>
            <button className={btn} disabled={!!busy} onClick={() => void exportMedia(['audio'], 'm-audio')}><Music size={14} aria-hidden /> Audio…</button>
            <button className={btn} disabled={!!busy} onClick={() => void exportMedia(['image'], 'm-image')}><ImageIcon size={14} aria-hidden /> Images…</button>
          </div>
        </Row>
        <Row label="Export motion designs (SVG)" hint="The built-in motion backgrounds as moving SVG pictures, at the audience screen's size. They move in any web browser and can be imported back as pictures.">
          <div className="flex items-center gap-2">
            <select aria-label="Motion design to export" className={`${field} max-w-[180px]`} value={motion} onChange={(e) => setMotion(e.target.value)}>
              <option value="all">All {MOTION_LOOPS.length} designs</option>
              {MOTION_LOOPS.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
            <button className={btn} disabled={!!busy} onClick={async () => { if (!(await requireFeature('motionLoops'))) return; void run('motion', async () => { const r = await window.api.transfer.exportMotion(motion === 'all' ? 'all' : [motion]); return r ? `${plural(r.count, 'motion design')} saved: ${r.location}` : null }) }}><Sparkles size={14} aria-hidden /> SVG…</button>
          </div>
        </Row>
        <Row label="Import motion loops (SVG, GIF)" hint="Moving SVG designs and animated GIFs. They go to the media library under Motion loops, and to Motion… in every background chooser, next to the built-in loops.">
          <button className={btn} disabled={!!busy} onClick={() => void importMotion()} data-settings-import-motion><Sparkles size={14} aria-hidden /> {busy === 'motion-in' ? 'Importing…' : 'Import motion loop…'}</button>
        </Row>
        <Row label="Import media" hint="Videos (MP4, WebM; MOV, MKV and AVI are converted), audio (MP3, WAV, M4A, OGG, FLAC), images (JPG, PNG, WebP, GIF) and SVG pictures and motion designs.">
          <button className={primaryBtn} disabled={!!busy} onClick={() => void importMedia()}><Upload size={14} aria-hidden /> {busy === 'media-in' ? 'Importing…' : 'Import media…'}</button>
        </Row>
      </Card>
    </>
  )
}

type Side = 'both' | 'left' | 'right'
type Sinkable = HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> }

/**
 * A short three-note chime on one output (and one side, to check the left and right speakers are not swapped). The sound goes
 * through an audio element so it can be sent to the chosen device, exactly like the room's videos and music.
 */
export async function playTestTone(deviceId: string, side: Side = 'both', onLevel?: (v: number) => void): Promise<void> {
  const ctx = new AudioContext()
  try {
    const out = ctx.createMediaStreamDestination()
    const pan = ctx.createStereoPanner()
    pan.pan.value = side === 'left' ? -1 : side === 'right' ? 1 : 0
    const meter = ctx.createAnalyser()
    meter.fftSize = 512
    pan.connect(meter)
    pan.connect(out)
    const t0 = ctx.currentTime + 0.05
    ;[523.25, 659.25, 783.99].forEach((f, i) => {
      const o = ctx.createOscillator(); const g = ctx.createGain()
      o.type = 'sine'; o.frequency.value = f
      const at = t0 + i * 0.32
      g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.35, at + 0.02); g.gain.exponentialRampToValueAtTime(0.001, at + 0.6)
      o.connect(g).connect(pan); o.start(at); o.stop(at + 0.65)
    })
    const el = new Audio() as Sinkable
    el.srcObject = out.stream
    if (deviceId && el.setSinkId) await el.setSinkId(deviceId).catch(() => { throw new Error('That sound output is not available. Is it plugged in?') })
    await el.play()
    const buf = new Uint8Array(meter.fftSize)
    const end = performance.now() + 1400
    await new Promise<void>((done) => {
      const tick = () => {
        meter.getByteTimeDomainData(buf)
        let peak = 0
        for (const b of buf) peak = Math.max(peak, Math.abs(b - 128) / 128)
        onLevel?.(peak)
        if (performance.now() < end) requestAnimationFrame(tick); else done()
      }
      tick()
    })
    el.pause()
    el.srcObject = null
    onLevel?.(0)
  } finally {
    void ctx.close().catch(() => undefined)
  }
}

/** Settings > Audio: which output plays what, and a test sound on each. */
export function AudioPage() {
  const out = useOperator((s) => s.settings.audioOutput) ?? DEFAULT_SETTINGS.audioOutput
  const save = useOperator((s) => s.saveSetting)
  const setNotice = useOperator((s) => s.setNotice)
  const [devices, setDevices] = useState<AudioOutputDevice[]>([])
  const [testing, setTesting] = useState<string | null>(null)
  const [level, setLevel] = useState(0)
  const [named, setNamed] = useState(true)
  const load = () => { void listAudioOutputs().then((d) => { setDevices(d); setNamed(d.every((x) => !!x.label)) }).catch(() => setDevices([])) }
  useEffect(() => {
    load()
    navigator.mediaDevices?.addEventListener?.('devicechange', load)
    return () => navigator.mediaDevices?.removeEventListener?.('devicechange', load)
  }, [])
  const pick = (r: SoundRoute, id: string) => {
    const label = devices.find((d) => d.deviceId === id)?.label ?? ''
    // Round 109: other speakers than the default are part of Pro (the main process checks it again).
    if (id !== '' && id !== SAME_AS_VIDEOS) void requireFeature('backgroundMusic').then((ok) => { if (ok) void save('audioOutput', setRoute(out, r, id, label)) })
    else void save('audioOutput', setRoute(out, r, id, label))
  }
  const test = async (key: string, id: string, side: Side) => {
    if (testing) return
    setTesting(key)
    try { await playTestTone(id, side, setLevel) } catch (e) { setNotice((e as Error).message) } finally { setTesting(null); setLevel(0) }
  }
  /** Device names stay blank until the app may use a microphone; asking once fills them in. */
  const showNames = async () => {
    try { const s = await navigator.mediaDevices.getUserMedia({ audio: true }); s.getTracks().forEach((t) => t.stop()) } catch { setNotice('Windows did not allow the microphone, so the outputs keep their numbers instead of names.') }
    load()
  }
  const output = (r: SoundRoute) => {
    const which = r.key
    const id = routeValue(out, r)
    const real = soundSink(out, r.kind) // what the test plays on (a "same as videos" route tests the videos' output)
    const known = !id || id === SAME_AS_VIDEOS || devices.some((d) => d.deviceId === id)
    return (
      <div key={r.kind} className="flex flex-col gap-2 rounded-lg border border-line p-3" data-sound-route={r.kind}>
        <div><div className="text-sm font-medium text-ink">{r.label}</div><div className="mt-0.5 text-xs text-muted">{r.hint}</div></div>
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label={r.label} className={`${field} min-w-0 flex-1`} value={id} onChange={(e) => pick(r, e.target.value)}>
            {r.follows && <option value={SAME_AS_VIDEOS}>Same as videos</option>}
            <option value="">This computer’s default output</option>
            {id && id !== SAME_AS_VIDEOS && !known && <option value={id}>{routeLabel(out, r) || 'Saved output'} (not connected)</option>}
            {devices.map((d, i) => <option key={d.deviceId} value={d.deviceId}>{d.label || `Sound output ${i + 1}`}</option>)}
          </select>
          {(['left', 'both', 'right'] as Side[]).map((side) => (
            <button key={side} className={btn} disabled={!!testing} aria-label={`Test ${r.label}${side === 'both' ? '' : `, ${side} speaker`}`} onClick={() => void test(`${which}:${side}`, real, side)}>
              {testing === `${which}:${side}` ? <Square size={13} aria-hidden /> : side === 'both' ? <Play size={13} aria-hidden /> : null}
              {side === 'both' ? 'Test' : side === 'left' ? 'L' : 'R'}
            </button>
          ))}
        </div>
        {!known && <p className="text-xs text-warn">The saved output is not connected now, so the computer’s default output is used.</p>}
        <div className="h-1.5 overflow-hidden rounded-full bg-raised" aria-hidden>
          <div className="h-full rounded-full bg-preview transition-[width] duration-75" style={{ width: testing?.startsWith(`${which}:`) ? `${Math.min(100, Math.round(level * 160))}%` : '0%' }} />
        </div>
      </div>
    )
  }
  return (
    <Page title="Audio" blurb="Choose the microphone or sound desk input for the stream and recordings, and the speakers or sound card for each kind of sound.">
      <Card title="Microphone / sound input">
        <p className="mb-2 text-xs text-muted">What the stream, recordings and the OBS / vMix feed hear: a microphone, or your sound desk’s output. The same choice is on the Mic button beside Black screen and in the streaming settings. Levels, mute and the lip-sync delay are in Streaming › Sound mixer.</p>
        <MicPicker />
      </Card>
      <Card title="Where each sound goes">
        {SOUND_ROUTES.map(output)}
        <p>Each kind of sound can go to its own speakers: videos to the main speakers, background music to the foyer, the camera to the stream desk, the preview to the operator’s headphones. Send sound to the speakers, a USB sound card or the mixing desk. Test plays a short chime; L and R play it on one side only, to check the speakers are the right way round. If a chosen output is unplugged, the sound plays on the computer’s default output instead of going silent.</p>
        <div className="flex flex-wrap gap-2">
          <button className={btn} onClick={load}><Volume2 size={14} aria-hidden /> Look for outputs again</button>
          {!named && devices.length > 0 && <button className={btn} onClick={() => void showNames()}>Show output names</button>}
        </div>
      </Card>
    </Page>
  )
}

/** Settings > Bible: installed translations, importing a Bible file (Zefania or any XML Bible, and more), and downloading one. */
export function BiblePage() {
  const { translations, importFile, removeTranslation, busy, error, message, load } = useBible()
  const [catalog, setCatalog] = useState(false)
  const first = useRef(true)
  useEffect(() => { if (first.current) { first.current = false; void load() } }, [load])
  return (
    <Page title="Bible" blurb="Add Bible translations to show Scripture: import a file you have, or download a free one.">
      <Card title="Import a Bible file">
        <Row label="Import translation" hint="Zefania XML and any other XML Bible (OSIS, USFX, OpenSong, Holy Bible XML / Beblia, and XML that marks books, chapters and verses), plus USFM, LeurCast .json and plain text with one verse per line. You check the name and copyright before it is installed.">
          <button className={primaryBtn} disabled={busy !== null} onClick={() => void importFile()}><Upload size={14} aria-hidden /> {busy ? busy : 'Import Bible…'}</button>
        </Row>
        <Row label="Add a Bible" hint="Free public-domain translations: five come with LeurCast, the others are downloaded once.">
          <button className={btn} disabled={busy !== null} onClick={() => setCatalog(true)}><Download size={14} aria-hidden /> Choose…</button>
        </Row>
        {error && <p className="text-xs text-live" role="alert">{error}</p>}
        {message && <p className="text-xs text-ok">{message}</p>}
      </Card>
      <Card title={`Installed (${translations.length})`}>
        {translations.length === 0 && <p>No translation installed yet.</p>}
        <ul className="flex flex-col gap-1">
          {translations.map((t) => (
            <li key={t.id} className="flex items-center gap-2 rounded-lg border border-line px-3 py-2">
              <BookOpen size={15} className="shrink-0 text-muted" aria-hidden />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm text-ink">{t.abbreviation} — {t.name}</div>
                <div className="truncate text-xs text-muted">{t.verseCount.toLocaleString()} verses{t.language ? ` · ${t.language}` : ''}{t.copyright ? ` · ${t.copyright}` : ''}</div>
              </div>
              <button aria-label={`Remove ${t.abbreviation}`} title="Remove this translation" className="rounded-sm p-1.5 text-muted hover:text-live"
                onClick={async () => { if (await confirmAsk(`Remove ${t.name} from this computer? Service items that use it show as missing until you import it again.`)) void removeTranslation(t) }}><Trash2 size={14} /></button>
            </li>
          ))}
        </ul>
      </Card>
      {catalog && <BibleCatalogDialog onClose={() => setCatalog(false)} />}
    </Page>
  )
}
