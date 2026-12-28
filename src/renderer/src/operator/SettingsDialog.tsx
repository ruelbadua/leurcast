import { openExtrasEditor, openOutput2Editor } from './openEditors'
import { ScreenNamesEditor } from './ScreenPanel'
import { useEffect, useState } from 'react'
import { DEFAULT_SETTINGS } from '@shared/validate'
import { Archive, Info, Globe, Monitor, Palette, Settings2, SlidersHorizontal, RefreshCw, Check, Music, Settings, Copyright, Trash2, Volume2, BookOpen, KeyRound, Gauge, Sparkles } from 'lucide-react'
import { TRANSITIONS, durationFor } from '@shared/animation'
import { ACCENT_THEMES, APPEARANCES, ICON_HUES, ICON_MEANING, iconModeOf, iconPalette, isHexColor, resolveAccent, styleVars, type AccentThemeId, type AppearanceId, type IconHue, type Look, type RGB } from '@shared/appearance'
import { updateUi, useUi } from './uiPrefs'
import { PerformancePage, ScreenLayoutPage } from './SettingsPages'
import { Card, Page, Row, Toggle } from './settingsUi'
import { jumpTo } from './jumpTo'
import { LANGUAGES } from '@shared/i18n'
import { creditLine, songCredit, type CcliSettings, type CreditMode } from '@shared/ccli'
import { MIDI_COMMANDS, describeTrigger, type MidiAction, type MidiTrigger } from '@shared/midi'
import { runMidiAction, startMidi, stopMidi, useMidi } from './midiStore'
import { OUTPUT2_LOOKS, isKeyLook, type Output2Look } from '@shared/output2'
import { ApplicationPage, DataPage, WhatsNewPage } from './ApplicationPages'
import { LicensePage } from './LicenseCard'
import { LightingPage } from './LightingPage'
import { AudioPage, BiblePage } from './SettingsExtra'
import { CustomSize, EdgeBlendCard, KeyStyleRows, MappingCard } from './OutputMappingCards'
import type { Key } from '@shared/i18n'
import { Modal } from './Panels'
import { HelpButton } from './HelpButton'
import { settingsPage } from './helpStore'
import { useAppearancePreview } from './appearancePreview'
import { useMedia } from './mediaStore'
import { useOperator } from './store'
import { useThemes } from './themeStore'
import { useT } from './useT'
import { RangeInput } from './RangeInput'
import { confirmAsk } from './confirm'
import { SCREEN_SHAPES, shapeOf, sizeInShape } from '@shared/screenSizes'

const CORNERS = [['top-left', 'Top left'], ['top-right', 'Top right'], ['bottom-left', 'Bottom left'], ['bottom-right', 'Bottom right']] as const

export type Section = 'general' | 'language' | 'displays' | 'appearance' | 'screen' | 'performance' | 'logo' | 'ccli' | 'midi' | 'lighting' | 'playback' | 'audio' | 'bible' | 'data' | 'license' | 'application' | 'whatsnew'
/** The pages of Settings (round 43 adds Audio and Bible); each groups related parts (a link to any part opens the page it belongs to). */
const SECTIONS: ({ id: Section; icon: typeof Globe; hue: string; members: Section[] } & ({ key: Key; label?: undefined } | { key?: undefined; label: string }))[] = [
  { id: 'general', key: 'settings.general', icon: Settings2, hue: 'yellow', members: ['general', 'language'] },
  { id: 'displays', label: 'Screens', icon: Monitor, hue: 'blue', members: ['displays', 'logo'] },
  { id: 'appearance', label: 'Look', icon: Palette, hue: 'violet', members: ['appearance', 'screen'] },
  { id: 'playback', label: 'Live', icon: SlidersHorizontal, hue: 'green', members: ['playback', 'midi', 'lighting'] },
  { id: 'audio', label: 'Audio', icon: Volume2, hue: 'yellow', members: ['audio'] },
  { id: 'bible', label: 'Bible', icon: BookOpen, hue: 'blue', members: ['bible'] },
  { id: 'ccli', key: 'settings.ccli', icon: Copyright, hue: 'green', members: ['ccli'] },
  { id: 'data', label: 'Backup & import', icon: Archive, hue: 'violet', members: ['data'] },
  { id: 'license', label: 'Licence', icon: KeyRound, hue: 'yellow', members: ['license'] },
  // Round 155: Performance and What's New have their own pages; Application keeps the version, updates, storage and support.
  { id: 'performance', label: 'Performance', icon: Gauge, hue: 'green', members: ['performance'] },
  { id: 'whatsnew', label: 'What’s New', icon: Sparkles, hue: 'violet', members: ['whatsnew'] },
  { id: 'application', label: 'Application', icon: Info, hue: 'blue', members: ['application'] }
]
/** The page a part of Settings is on. */
export const pageOf = (part: Section): Section => SECTIONS.find((g) => g.members.includes(part))?.id ?? 'general'

const field = 'rounded-lg border border-line bg-base p-2 text-sm text-ink'
const secondary = 'rounded-lg border border-line bg-raised px-3 py-2 text-sm text-ink hover:border-muted'


/** Three sample icons (screen, music, settings) in the colours a theme gives them, so each card shows what the window will look like. */
function IconChip({ look }: { look: Look }) {
  const acc = resolveAccent(look)
  const pal = iconPalette(look.appearance)
  const hues: [RGB, RGB, RGB] = iconModeOf(look) === 'function' ? [pal.blue, pal.green, pal.yellow] : acc.stops ? [acc.stops[0], acc.stops[1] ?? acc.stops[0], acc.stops[2] ?? acc.stops[0]] : [acc.color, acc.color, acc.color]
  const css = (c: RGB) => `rgb(${c.map(Math.round).join(' ')})`
  return (
    <span aria-hidden className="flex shrink-0 items-center gap-2.5 rounded-lg border px-2.5 py-2" style={{ borderColor: css(hues[1]), background: `rgb(${hues[1].map(Math.round).join(' ')} / .12)` }}>
      <Monitor size={16} style={{ color: css(hues[0]) }} /><Music size={16} style={{ color: css(hues[1]) }} /><Settings size={16} style={{ color: css(hues[2]) }} />
    </span>
  )
}

/** The little window drawing on a style card: sidebar, two panels, accent pill. */
function StyleThumb({ look }: { look: Look }) {
  return (
    <span aria-hidden style={{ ...styleVars(look), colorScheme: undefined } as React.CSSProperties} className="flex h-11 w-16 shrink-0 gap-1 overflow-hidden rounded-lg border border-line bg-base p-1.5">
      <span className="w-2.5 rounded-sm bg-panel ring-1 ring-line" />
      <span className="flex flex-1 flex-col gap-1"><span className="h-2.5 rounded-xs bg-raised ring-1 ring-preview/60" /><span className="h-2.5 rounded-xs bg-raised" /></span>
    </span>
  )
}

function AppearancePage() {
  const { settings, saveSetting } = useOperator()
  const preview = useAppearancePreview()
  const [draft, setDraft] = useState(settings.accentColor)
  const [editing, setEditing] = useState(false) // the custom colour is being tried and not applied yet
  const [scaleDraft, setScaleDraft] = useState<number | null>(null) // the scale while the slider is being dragged
  const rest = () => preview.set({ accentTheme: editing ? 'custom' : null })
  useEffect(() => () => useAppearancePreview.getState().clear(), []) // leaving the page puts the saved look back
  useEffect(() => setDraft(settings.accentColor), [settings.accentColor])
  const saved: Look = { appearance: settings.appearance, accentTheme: settings.accentTheme as AccentThemeId, accentColor: settings.accentColor }
  const customOpen = editing || saved.accentTheme === 'custom'
  const draftOk = isHexColor(draft)
  const shownLook: Look = { ...saved, accentTheme: (preview.accentTheme ?? saved.accentTheme) as AccentThemeId, accentColor: preview.accentColor ?? saved.accentColor }
  const shownAccent = resolveAccent(shownLook)
  const dirty = customOpen && draftOk && (draft.toLowerCase() !== settings.accentColor.toLowerCase() || saved.accentTheme !== 'custom')
  const card = (on: boolean) => `flex items-center gap-3 rounded-xl border px-3 py-3 text-left ${on ? 'border-preview bg-preview/10' : 'border-line bg-raised hover:border-muted'}`
  return (
    <Page title="Appearance" blurb="Pick an interface style and an accent theme separately. Any style works with any accent. Point at one to try it on the whole window.">
      <Card title="Interface style">
        <p>The color of the windows, panels and text in the operator window.</p>
        <div role="radiogroup" aria-label="Interface style" className="grid grid-cols-2 gap-2" onMouseLeave={() => preview.set({ appearance: null })}>
          {APPEARANCES.map((a) => {
            const on = settings.appearance === a.id
            return (
              <button key={a.id} role="radio" aria-checked={on} aria-label={a.name}
                onMouseEnter={() => preview.set({ appearance: a.id as AppearanceId })} onFocus={() => preview.set({ appearance: a.id as AppearanceId })} onBlur={() => preview.set({ appearance: null })}
                onClick={() => { void saveSetting('appearance', a.id); preview.set({ appearance: null }) }} className={`${card(on)}`}>
                <StyleThumb look={{ ...saved, appearance: a.id }} />
                <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-ink">{a.name}</span><span className="block text-xs text-muted">{a.blurb}</span></span>
                {on && <Check size={16} className="shrink-0 text-preview" aria-hidden />}
              </button>
            )
          })}
        </div>
      </Card>
      <Card title="Accent theme">
        <p>Colors the icons, active states and main buttons. Prism Slate gives every kind of icon its own color; Aurora Prism fades across the accents.</p>
        <div role="radiogroup" aria-label="Accent theme" className="grid grid-cols-2 gap-2" onMouseLeave={rest}>
          {ACCENT_THEMES.map((t) => {
            const on = settings.accentTheme === t.id
            const look: Look = { ...saved, accentTheme: t.id, accentColor: t.id === 'custom' ? (draftOk ? draft : settings.accentColor) : saved.accentColor }
            return (
              <button key={t.id} role="radio" aria-checked={on} aria-label={t.name}
                onMouseEnter={() => preview.set({ accentTheme: t.id })} onFocus={() => preview.set({ accentTheme: t.id })} onBlur={rest}
                onClick={() => { if (t.id === 'custom') { setEditing(true); preview.set({ accentTheme: 'custom', accentColor: draftOk ? draft : settings.accentColor }); return } setEditing(false); void saveSetting('accentTheme', t.id); preview.set({ accentTheme: null, accentColor: null }) }}
                className={`${card(on)} ${t.iconMode === 'function' || t.id === 'aurora-prism' || t.id === 'custom' ? 'col-span-2' : ''}`}>
                <IconChip look={look} />
                <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-ink">{t.name}</span><span className="block text-xs text-muted">{t.blurb}</span></span>
                {on && <Check size={16} className="shrink-0 text-preview" aria-hidden />}
              </button>
            )
          })}
        </div>
        {iconModeOf(shownLook) === 'function' && (
          <div aria-label="Icon colors" className="grid grid-cols-1 gap-1.5 rounded-lg border border-line bg-panel p-3 sm:grid-cols-2">
            {ICON_HUES.map((h) => (
              <div key={h} className="flex items-center gap-2 text-xs"><span className="h-3 w-3 shrink-0 rounded-full" style={{ background: `var(--ic-${h})` }} /><span className="font-semibold capitalize text-ink">{h}</span><span className="text-muted">{ICON_MEANING[h]}</span></div>
            ))}
          </div>
        )}
        {customOpen && (
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-line bg-panel p-3">
            <input type="color" aria-label="Custom accent colour" value={draftOk ? draft : '#19c98a'} className="h-9 w-14 cursor-pointer border border-line bg-base p-0.5"
              onChange={(e) => { setDraft(e.target.value); preview.set({ accentTheme: 'custom', accentColor: e.target.value }) }} />
            <input aria-label="Custom accent colour as hex" value={draft} maxLength={7} spellCheck={false} className={`${field} w-28 font-mono`}
              onChange={(e) => { const v = e.target.value; setDraft(v); if (isHexColor(v)) preview.set({ accentTheme: 'custom', accentColor: v }) }} />
            <button disabled={!dirty} className="rounded-lg bg-preview px-3 py-2 text-sm font-semibold text-onaccent"
              onClick={() => { void saveSetting('accentColor', draft.toLowerCase()).then(() => saveSetting('accentTheme', 'custom')); setEditing(false); preview.set({ accentTheme: null, accentColor: null }) }}>Apply colour</button>
            <button className={secondary} onClick={() => { setEditing(false); setDraft(settings.accentColor); preview.set({ accentTheme: null, accentColor: null }) }}>Revert</button>
            {!draftOk && <span className="text-live">Use six hex digits, like #19c98a.</span>}
          </div>
        )}
        {shownAccent.adjusted && <p>This accent is adjusted slightly on this interface style so icons and text stay readable.</p>}
      </Card>
      <IconColorsCard look={shownLook} />
      <Card title="Layout">
        <Row label="Preview and Live monitors" hint="In the right column, the slides and service order get the whole middle. Above the slides is the older layout.">
          <select aria-label="Where the monitors go" className={field} value={settings.monitorDock} onChange={(e) => void saveSetting('monitorDock', e.target.value)}>
            <option value="rail">Right column</option><option value="top">Above the slides</option>
          </select>
        </Row>
        <Row label="Play videos and motion loops in previews" hint="The Preview and Live monitors, video items and the slide card being previewed or pointed at move like the audience screen (without sound). Off is recommended: the computer then spends its effort on the audience screen.">
          <Toggle on={settings.livePreviews !== false} label="Play videos and motion loops in previews" onChange={(v) => void saveSetting('livePreviews', v)} />
        </Row>
      </Card>
      <Card title="Size">
        <p>Changes the operator window only. The audience, stage and browser screens are never affected.</p>
        <Row label={`Interface scale (${scaleDraft ?? settings.uiScale}%)`} hint="Makes the whole operator window larger or smaller. It changes when you let go of the slider.">
          <RangeInput min={70} max={160} step={5} value={settings.uiScale} aria-label="Interface scale" commit="release" onDraft={setScaleDraft}
            onChange={(e) => { setScaleDraft(null); void saveSetting('uiScale', Number(e.target.value)) }} />
        </Row>
        <div>
          <button className={secondary} onClick={() => { void saveSetting('uiScale', 100); void saveSetting('appearance', DEFAULT_SETTINGS.appearance); void saveSetting('accentTheme', DEFAULT_SETTINGS.accentTheme) }}>Reset appearance</button>
        </div>
      </Card>
    </Page>
  )
}

const ICON_PRESETS: { name: string; colors: Record<IconHue, string> }[] = [
  { name: 'Vivid', colors: { red: '#ff4d5e', orange: '#ff9f1c', yellow: '#ffd23f', green: '#2ee59d', blue: '#3da5ff', indigo: '#7b7dff', violet: '#c86bff' } },
  { name: 'Pastel', colors: { red: '#f4a6ae', orange: '#f8c48f', yellow: '#f3e19a', green: '#a8e6c3', blue: '#a6cdf2', indigo: '#b7b9f3', violet: '#d9b3f2' } },
  { name: 'Warm', colors: { red: '#e8505b', orange: '#f08a4b', yellow: '#f9c74f', green: '#90be6d', blue: '#43aa8b', indigo: '#577590', violet: '#b56576' } },
  { name: 'Cool', colors: { red: '#ef6f6c', orange: '#f4a259', yellow: '#e9d985', green: '#5bc0be', blue: '#4ea8de', indigo: '#5e60ce', violet: '#7400b8' } }
]

/** Icon colours: colour icons by what they do with any accent theme (as Prism Slate does), and pick your own colour for each kind. */
function IconColorsCard({ look }: { look: Look }) {
  const ui = useUi()
  const ic = ui.icons
  const set = (p: Partial<typeof ic>) => updateUi((u) => ({ ...u, icons: { ...u.icons, ...p } }), 250)
  const theme = iconPalette(look.appearance)
  const hex = (rgb: RGB) => `#${rgb.map((n) => Math.round(n).toString(16).padStart(2, '0')).join('')}`
  const modes: { id: typeof ic.mode; label: string; hint: string }[] = [
    { id: 'theme', label: 'As the theme', hint: iconModeOf(look) === 'function' ? 'This theme colours icons by what they do.' : 'This theme uses the accent for icons.' },
    { id: 'function', label: 'By what they do', hint: 'Each kind of icon has its own colour, with any theme.' },
    { id: 'accent', label: 'All in the accent', hint: 'Every icon in the accent colour.' }
  ]
  return (
    <Card title="Icon colours">
      <div role="radiogroup" aria-label="How icons are coloured" className="grid grid-cols-3 gap-2">
        {modes.map((m) => (
          <button key={m.id} role="radio" aria-checked={ic.mode === m.id} onClick={() => set({ mode: m.id })}
            className={`rounded-xl border px-3 py-2.5 text-left ${ic.mode === m.id ? 'border-preview bg-preview/10' : 'border-line bg-raised hover:border-muted'}`}>
            <span className="block text-sm font-semibold text-ink">{m.label}</span><span className="block text-xs text-muted">{m.hint}</span>
          </button>
        ))}
      </div>
      <Row label="Use my own icon colours" hint="Choose the colour for each kind of icon. The ones you leave alone keep the theme’s colour.">
        <Toggle on={ic.custom} label="Use my own icon colours" onChange={(v) => set({ custom: v })} />
      </Row>
      {ic.custom && (
        <div className="flex flex-col gap-2 rounded-lg border border-line bg-panel p-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-muted">Start from</span>
            {ICON_PRESETS.map((p) => (
              <button key={p.name} onClick={() => set({ colors: { ...p.colors } })} className="flex items-center gap-1.5 rounded-full border border-line bg-raised px-2.5 py-1 text-ink hover:border-muted">
                <span className="flex">{ICON_HUES.map((h) => <span key={h} className="-mr-1 h-3 w-3 rounded-full ring-1 ring-panel" style={{ background: p.colors[h] }} />)}</span><span className="ml-1">{p.name}</span>
              </button>
            ))}
            <button onClick={() => set({ colors: {} })} className="ml-auto text-muted underline hover:text-ink">Theme colours</button>
          </div>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {ICON_HUES.map((h) => {
              const own = ic.colors[h]
              return (
                <label key={h} className="flex items-center gap-2 rounded-lg px-1.5 py-1 text-xs hover:bg-raised">
                  <input type="color" aria-label={`Colour for ${ICON_MEANING[h]}`} value={own ?? hex(theme[h])} onChange={(e) => set({ colors: { ...ic.colors, [h]: e.target.value } })} className="h-7 w-9 shrink-0 cursor-pointer rounded-sm border border-line bg-base p-0.5" />
                  <span className="min-w-0 flex-1"><span className="block font-semibold capitalize text-ink">{h}{own ? '' : ' · theme'}</span><span className="block truncate text-muted">{ICON_MEANING[h]}</span></span>
                  {own && <button type="button" onClick={(e) => { e.preventDefault(); const c = { ...ic.colors }; delete c[h]; set({ colors: c }) }} className="text-muted hover:text-ink" aria-label={`Use the theme colour for ${h}`}>Reset</button>}
                </label>
              )
            })}
          </div>
        </div>
      )}
    </Card>
  )
}

const CREDIT_OPTIONS: { id: CreditMode; label: string }[] = [
  { id: 'off', label: 'Never' }, { id: 'first', label: 'First slide of each song' }, { id: 'last', label: 'Last slide of each song' },
  { id: 'firstLast', label: 'First and last slides' }, { id: 'all', label: 'Every slide' }
]

/** Song credits on screen (copyright, CCLI song number, the church's license) and counting songs for the CCLI report. */
function CcliPage({ title }: { title: string }) {
  const { settings, saveSetting, setDialog } = useOperator()
  const cc = settings.ccli
  const [license, setLicense] = useState(cc.licenseNumber)
  useEffect(() => setLicense(cc.licenseNumber), [cc.licenseNumber])
  const save = (patch: Partial<CcliSettings>) => void saveSetting('ccli', { ...cc, ...patch })
  const licenseOk = /^[0-9A-Za-z -]{0,20}$/.test(license)
  const sample = creditLine(songCredit({ title: 'Amazing Grace', author: 'John Newton', copyright: 'Public Domain', ccliNumber: '22025' }), license.trim())
  return (
    <Page title={title} blurb="Most song licenses ask you to show the song's copyright when its words are projected, and to report which songs you used.">
      <Card title="Your license">
        <Row label="CCLI License number" hint="Printed on your CCLI certificate. Shown after each song's details.">
          <input aria-label="CCLI License number" value={license} maxLength={20} placeholder="e.g. 1234567" className={`${field} w-40 font-mono ${licenseOk ? '' : 'border-live'}`}
            onChange={(e) => setLicense(e.target.value)} onBlur={() => { const v = license.trim(); if (licenseOk && v !== cc.licenseNumber) save({ licenseNumber: v }) }} />
        </Row>
        {!licenseOk && <span className="text-live">Use letters, digits, spaces and dashes only.</span>}
      </Card>
      <Card title="Credits on the audience screen">
        <Row label="Show the song credit on" hint="Songs with no author, copyright or CCLI number show nothing.">
          <select aria-label="Show the song credit on" className={field} value={cc.creditMode} onChange={(e) => save({ creditMode: e.target.value as CreditMode })}>
            {CREDIT_OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
        </Row>
        <Row label={`Text size (${cc.creditScale}%)`}>
          <RangeInput min={50} max={200} step={10} value={cc.creditScale} aria-label="Credit text size" onChange={(e) => save({ creditScale: Number(e.target.value) })} />
        </Row>
        <div aria-label="Example credit" className="relative overflow-hidden rounded-lg border border-line" style={{ aspectRatio: '16 / 9', background: '#14233f' }}>
          <div className="absolute inset-0 grid place-items-center px-6 text-center text-lg font-bold text-white" style={{ textShadow: '0 2px 6px rgba(0,0,0,.6)' }}>Amazing grace, how sweet the sound<br />that saved a wretch like me</div>
          {cc.creditMode !== 'off' && <div className="absolute inset-x-0 bottom-2 px-4 text-center text-white/85" style={{ fontSize: Math.max(8, Math.round(10 * cc.creditScale / 100)), textShadow: '0 1px 3px rgba(0,0,0,.7)' }}>{sample}</div>}
        </div>
        <span>Fill in a song's details in the song editor under <i>Copyright, license, language and tags</i>. Clear text hides the credit with the words.</span>
      </Card>
      <Card title="Usage report">
        <Row label="Count songs for the CCLI report" hint="Each song once per day it goes live. Rehearsal never counts.">
          <Toggle on={cc.recordUsage} label="Count songs" onChange={(v) => save({ recordUsage: v })} />
        </Row>
        <div><button className={secondary} onClick={() => setDialog('ccliReport')}>Open the usage report…</button></div>
      </Card>
    </Page>
  )
}

const actionValue = (a: MidiAction): string => (a.type === 'macro' ? `macro:${a.macroId}` : a.type)
const actionFrom = (v: string): MidiAction => (v.startsWith('macro:') ? { type: 'macro', macroId: v.slice(6) } : { type: v } as MidiAction)

/** MIDI notes, controllers and program changes that run macros and live commands. "Learn" fills in whatever key or pad you press next. */
function MidiPage({ title }: { title: string }) {
  const { settings, saveSetting } = useOperator()
  const midi = settings.midi
  const { status, inputs, last, learning, setLearning } = useMidi()
  const [learnFor, setLearnFor] = useState<string | null>(null) // trigger id waiting for a press ('new' = a new trigger)
  // Listen while this page is open, so devices and presses show up before MIDI control is turned on.
  useEffect(() => { void startMidi(); return () => { setLearning(null); if (!useOperator.getState().settings.midi.enabled) stopMidi() } }, [setLearning])
  const save = (triggers: MidiTrigger[], enabled = midi.enabled) => void saveSetting('midi', { enabled, triggers })
  const patch = (id: string, p: Partial<MidiTrigger>) => save(midi.triggers.map((t) => (t.id === id ? { ...t, ...p } : t)))
  const learn = (id: string) => {
    setLearnFor(id)
    setLearning((input, press) => {
      setLearnFor(null)
      const got = { input, kind: press.kind, channel: press.channel, number: press.number }
      const now = useOperator.getState().settings.midi
      if (id === 'new') save([...now.triggers, { id: crypto.randomUUID(), ...got, action: { type: 'next' } }], now.enabled)
      else save(now.triggers.map((t) => (t.id === id ? { ...t, ...got } : t)), now.enabled)
    })
  }
  const recent = last && Date.now() - last.at < 4000 ? describeTrigger({ ...last.press, input: last.input }) : null
  return (
    <Page title={title} blurb="Use a pad controller, a keyboard, a lighting desk or a DAW to change slides and run macros. MIDI only works while LeurCast's main window is open.">
      <Card>
        <Row label="Use MIDI control" hint={status === 'unsupported' ? 'This computer does not offer MIDI to apps.' : status === 'denied' ? 'MIDI access was refused.' : inputs.length ? `Devices: ${inputs.join(', ')}` : 'No MIDI device is connected.'}>
          <Toggle on={midi.enabled} label="Use MIDI control" onChange={(v) => save(midi.triggers, v)} />
        </Row>
        <div aria-live="polite" className="rounded-lg border border-line bg-panel px-3 py-2 font-mono text-xs">{learning ? 'Press a key, pad or button on your MIDI device…' : recent ? `Received: ${recent}` : 'Waiting for MIDI…'}</div>
      </Card>
      <Card title="Triggers">
        {midi.triggers.length === 0 && <p>No triggers yet. Press <b>Learn a new trigger</b>, then press a key or pad.</p>}
        <ul className="flex flex-col gap-2">
          {midi.triggers.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-raised/50 p-2">
              <button className={`${secondary} min-w-[190px] text-left font-mono text-xs ${learnFor === t.id ? 'border-preview text-preview' : ''}`} title="Press, then press the key or pad to use" onClick={() => learn(t.id)}>
                {learnFor === t.id ? 'Press a key…' : describeTrigger(t)}
              </button>
              <select aria-label="Device" className={field} value={t.input} onChange={(e) => patch(t.id, { input: e.target.value })}>
                <option value="">Any device</option>
                {[...new Set([...inputs, ...(t.input ? [t.input] : [])])].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
              <span aria-hidden>→</span>
              <select aria-label="Action" className={`${field} min-w-0 flex-1`} value={actionValue(t.action)} onChange={(e) => patch(t.id, { action: actionFrom(e.target.value) })}>
                <optgroup label="Live">{MIDI_COMMANDS.map((c) => <option key={c.type} value={c.type}>{c.label}</option>)}</optgroup>
                {settings.macros.length > 0 && <optgroup label="Macros">{settings.macros.map((m) => <option key={m.id} value={`macro:${m.id}`}>{m.name}</option>)}</optgroup>}
                {t.action.type === 'macro' && !settings.macros.some((m) => m.id === (t.action as { macroId: string }).macroId) && <option value={actionValue(t.action)}>(deleted macro)</option>}
              </select>
              <button className={secondary} title="Run this action now" onClick={() => runMidiAction(t.action)}>Test</button>
              <button aria-label="Remove trigger" className="rounded-lg p-2 text-muted hover:text-live" onClick={() => save(midi.triggers.filter((x) => x.id !== t.id))}><Trash2 size={15} /></button>
            </li>
          ))}
        </ul>
        <div className="flex gap-2">
          <button className={secondary} disabled={status === 'unsupported' || midi.triggers.length >= 128} onClick={() => learn('new')}>{learnFor === 'new' ? 'Press a key, pad or button…' : 'Learn a new trigger'}</button>
          {learnFor && <button className={secondary} onClick={() => { setLearnFor(null); setLearning(null) }}>Cancel</button>}
        </div>
        <span>Controllers fire once when pushed past half way. Notes fire on key down. Rehearsal mode applies as usual.</span>
      </Card>
    </Page>
  )
}

type DisplayTab = 'screens' | 'second' | 'shape' | 'blend'
const DISPLAY_TABS: { id: DisplayTab; label: string }[] = [
  { id: 'screens', label: 'Screens' }, { id: 'second', label: 'Second screen' }, { id: 'shape', label: 'Shape & mapping' }, { id: 'blend', label: 'Edge blending' }
]
/** Displays & Output is long, so it is split into four tabs (one card group each). */
function DisplayTabs({ tab, onTab }: { tab: DisplayTab; onTab: (t: DisplayTab) => void }) {
  return (
    <div role="tablist" aria-label="Displays and output" className="flex flex-wrap gap-1 rounded-xl border border-line bg-base/50 p-1" data-display-tabs>
      {DISPLAY_TABS.map((d) => (
        <button key={d.id} role="tab" data-help={`${d.id}-tab`} aria-selected={tab === d.id} onClick={() => onTab(d.id)}
          className={`flex-1 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm transition-colors ${tab === d.id ? 'bg-preview font-semibold text-onaccent shadow-card' : 'text-muted hover:bg-raised hover:text-ink'}`}>{d.label}</button>
      ))}
    </div>
  )
}

let firstSection: Section = 'general'
/**
 * Opens Settings on the page that holds `s`, and scrolls to the exact place: the card named `anchor` (see jumpTo), or else the
 * part `s` itself (so Performance, which shares the Application page, is scrolled to rather than left below the fold).
 */
export function openSettingsAt(s: Section, anchor?: string): void {
  firstSection = pageOf(s)
  const open = useOperator.getState().dialog === 'settings'
  if (open) window.dispatchEvent(new CustomEvent('leurcast:settings-page', { detail: pageOf(s) }))
  else useOperator.getState().setDialog('settings')
  void jumpTo(anchor ?? `section-${s}`)
}

export function SettingsDialog() {
  const { settings, displays, saveSetting, refreshDisplays, audience, live, cmd } = useOperator()
  const themes = useThemes((s) => s.themes)
  const t = useT()
  const [section, setSection] = useState<Section>(() => { const s = firstSection; firstSection = 'general'; return s })
  useEffect(() => {
    const go = (e: Event) => { const p = (e as CustomEvent<Section>).detail; firstSection = 'general'; setSection(p) }
    window.addEventListener('leurcast:settings-page', go)
    return () => window.removeEventListener('leurcast:settings-page', go)
  }, [])
  useEffect(() => { settingsPage.now = section; return () => { settingsPage.now = null } }, [section])
  const [displayTab, setDisplayTab] = useState<DisplayTab>('screens')
  const show = (part: Section): boolean => (SECTIONS.find((g) => g.id === section)?.members ?? [section]).includes(part)
  const openPicker = useMedia((s) => s.openPicker)
  const logo = useMedia((s) => s.assets.find((a) => a.id === settings.watermark.assetId))
  const wm = settings.watermark
  const setWm = (patch: Partial<typeof wm>) => void saveSetting('watermark', { ...wm, ...patch })
  const shape = shapeOf(settings.outputWidth, settings.outputHeight)
  const sizes = shape?.sizes ?? []
  const setSize = (w: number, h: number) => void saveSetting('outputWidth', w).then(() => saveSetting('outputHeight', h))
  return (
    <Modal title={t('settings.title')} width={900} headerExtra={<HelpButton what={t('settings.title')} />}>
      {/* Round 166: the page list fits the dialog's height. Its 12 rows were 48 px each (620 px), so on a window under about 760 px
          tall, or with a larger Interface scale, the list got its own scroll bar. Now each row takes an equal share of the height
          (at most 46 px, at least 30 px), so the list only scrolls on a window too short for 12 rows of 30 px. */}
      <div className="-mx-5 -my-4 grid h-[min(640px,calc(100vh-8rem))] grid-cols-[210px_1fr]">
        <nav role="tablist" aria-orientation="vertical" aria-label={t('settings.title')} data-settings-nav className="flex min-h-0 flex-col gap-0.5 overflow-y-auto border-r border-line bg-base/40 p-2">
          {SECTIONS.map((s) => (
            <button key={s.id} role="tab" aria-selected={section === s.id} onClick={() => setSection(s.id)} style={{ flex: '0 1 46px', minHeight: 30 }}
              className={`flex items-center gap-2.5 rounded-lg px-2 text-left text-sm leading-tight ${section === s.id ? 'bg-preview/15 font-semibold text-preview ring-1 ring-inset ring-preview/40' : 'text-muted hover:translate-x-0.5 hover:bg-raised hover:text-ink'}`}>
              <span className="grid aspect-square h-[min(2rem,calc(100%-6px))] shrink-0 place-items-center rounded-full" style={{ background: `color-mix(in srgb, var(--ic-${s.hue}) 16%, transparent)`, color: `var(--ic-${s.hue})` }}><s.icon size={16} aria-hidden /></span> {s.key ? t(s.key) : s.label}
            </button>
          ))}
        </nav>
        <div className="min-h-0 overflow-y-auto p-5">
          {show('general') && (<div data-anchor="section-general" className="scroll-mt-3 pb-6">
            <Page title={t('settings.general')} blurb="The basics: what this church is called and where to find the main tools.">
              <Card>
                <label className="flex flex-col gap-1">Church name
                  <input key={settings.churchName} defaultValue={settings.churchName} maxLength={80} className={field}
                    onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== settings.churchName) void saveSetting('churchName', v) }} />
                  <span>Shown in the top bar.</span>
                </label>
              </Card>
              <Card title="Starting and closing">
                <Row label="Splash screen" hint="The LeurCast logo animation, full screen, while the app opens (about 3 seconds). Takes effect the next time LeurCast starts.">
                  <Toggle on={settings.splashScreen !== false} label="Show the splash screen" onChange={(v) => void saveSetting('splashScreen', v)} />
                </Row>
                <Row label="Ask before closing" hint="A question when you close LeurCast, saying what would stop (the stream, a recording, the audience screen).">
                  <Toggle on={settings.confirmQuit !== false} label="Ask before closing" onChange={(v) => void saveSetting('confirmQuit', v)} />
                </Row>
              </Card>
            </Page>
          </div>)}
          {show('language') && (<div data-anchor="section-language" className="scroll-mt-3 pb-6">
            <Page title={t('settings.language')} blurb={t('settings.languageHint')}>
              <Card>
                <Row label={t('settings.language')} hint="Menus, the top bar, controls and Settings.">
                  <select aria-label={t('settings.language')} className={field} value={settings.language} onChange={(e) => void saveSetting('language', e.target.value)}>
                    {LANGUAGES.map((l) => <option key={l.code} value={l.code} lang={l.code}>{l.name}</option>)}
                  </select>
                </Row>
              </Card>
            </Page>
          </div>)}
          {show('displays') && (<div data-anchor="section-displays" className="scroll-mt-3 pb-6">
            <Page title={t('settings.displays')} blurb="Where the audience and stage screens appear, and how they are drawn.">
              <DisplayTabs tab={displayTab} onTab={setDisplayTab} />
              {displayTab === 'screens' && <>
              <Card title="Screen names"><ScreenNamesEditor /></Card>
              <Card title="Screens">
                <div className="flex flex-col gap-1">
                  <label htmlFor="aud" className="text-sm font-medium text-ink">Audience display</label>
                  <div className="flex gap-2">
                    <select id="aud" className={`${field} flex-1`} value={settings.audienceDisplayId ?? ''} onChange={(e) => void saveSetting('audienceDisplayId', e.target.value === '' ? null : Number(e.target.value))}>
                      <option value="">Automatic (first extra display)</option>
                      {displays.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
                    </select>
                    <button onClick={() => void refreshDisplays()} className={`flex items-center gap-1.5 ${secondary}`}><RefreshCw size={14} /> Refresh</button>
                  </div>
                  <span>With one display, the audience screen opens in a window instead of covering the operator screen.</span>
                </div>
                <label className="flex flex-col gap-1"><span className="text-sm font-medium text-ink">Stage display</span>
                  <select className={field} value={settings.stageDisplayId ?? ''} onChange={(e) => void saveSetting('stageDisplayId', e.target.value === '' ? null : Number(e.target.value))}>
                    <option value="">Automatic (a display that is not the main or audience one)</option>
                    {displays.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
                  </select>
                  <span>For the worship leader and musicians. Choose what appears on it in Stage Display.</span>
                </label>
                <label className="flex flex-col gap-1"><span className="text-sm font-medium text-ink">Second Screen display</span>
                  <select data-second-screen-display className={field} value={settings.output2.displayId ?? ''} onChange={(e) => void saveSetting('output2', { ...settings.output2, displayId: e.target.value === '' ? null : Number(e.target.value) })}>
                    <option value="">Automatic (a display that is not the main, audience or stage one)</option>
                    {displays.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
                  </select>
                  <span>Another projector or TV: the lobby, an overflow room or the back wall. Open it with Screen 2 in the top bar; choose what it shows under Second screen.</span>
                </label>
              </Card>
              <Card title="Live countdowns">
                <label className="flex flex-col gap-1"><span className="text-sm font-medium text-ink">How hard the premium live countdowns work</span>
                  <select data-live-countdowns className={field} value={settings.liveCountdowns ?? 'auto'} onChange={(e) => void saveSetting('liveCountdowns', e.target.value as 'auto' | 'full' | 'light')}>
                    <option value="auto">Automatic (full, lighter by itself if this computer cannot keep up)</option>
                    <option value="full">Full: every frame, every spark</option>
                    <option value="light">Lighter: 30 frames a second, fewer sparks, no film grain</option>
                  </select>
                  <span>For Aurora Ribbons, Golden Bokeh, Nebula Swirl, Stage Beams and Deep Ocean. Lighter suits a modest projector computer that runs a countdown through a long pre-service. The digits stay exact either way.</span>
                </label>
              </Card>
              <Card title="Set up the projector">
                <div className="flex flex-wrap items-center gap-2">
                  <button className={secondary} onClick={async () => {
                    if (audience.open && audience.mode === 'fullscreen' && !await confirmAsk('This briefly shows a number on every screen, including the audience screen. Continue?')) return
                    void window.api.displays.identify()
                  }}>Identify displays</button>
                  <button aria-pressed={live.testPattern} className={`rounded-lg border px-3 py-2 text-sm ${live.testPattern ? 'border-warn text-warn' : 'border-line bg-raised text-ink hover:border-muted'}`}
                    onClick={() => cmd({ type: 'testPattern' })}>{live.testPattern ? 'Hide test pattern' : 'Show test pattern on the audience screen'}</button>
                </div>
                <span>The test pattern shows the safe margins. Go Live or Clear all removes it.</span>
              </Card>
              </>}
              {displayTab === 'second' && (
              <Card title="Second audience screen">
                <button className={`${secondary} self-start`} onClick={() => void openOutput2Editor()} data-open-output2-editor>Open the Second Screen editor…</button>
                <button className={`${secondary} self-start`} onClick={() => void openExtrasEditor()} data-open-extras-editor>Extra outputs (LED side walls, more screens)…</button>
                <p>Another projector or TV that shows the service too: a second wall, the lobby, an overflow room, or a big-text screen at the back. Open it with <b>Screen 2</b> in the top bar. It never takes the audience or stage display.</p>
                <Row label="Display">
                  <select aria-label="Second screen display" className={field} value={settings.output2.displayId ?? ''} onChange={(e) => void saveSetting('output2', { ...settings.output2, displayId: e.target.value === '' ? null : Number(e.target.value) })}>
                    <option value="">Automatic (a free display)</option>
                    {displays.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
                  </select>
                </Row>
                <div role="radiogroup" aria-label="What the second screen shows" className="grid gap-2">
                  {OUTPUT2_LOOKS.map((l) => (
                    <label key={l.id} className={`flex cursor-pointer items-start gap-3 rounded-lg border p-2.5 ${settings.output2.look === l.id ? 'border-preview bg-preview/10' : 'border-line bg-raised hover:border-muted'}`}>
                      <input type="radio" name="output2look" className="mt-0.5" checked={settings.output2.look === l.id} onChange={() => void saveSetting('output2', { ...settings.output2, look: l.id as Output2Look })} />
                      <span><span className="block text-sm font-medium text-ink">{l.label}</span><span className="block text-xs">{l.hint}</span></span>
                    </label>
                  ))}
                </div>
                {settings.output2.look === 'words' && (
                  <Row label={`Text size (${settings.output2.wordsScale}%)`}><RangeInput min={60} max={200} step={10} value={settings.output2.wordsScale} aria-label="Second screen text size" onChange={(e) => void saveSetting('output2', { ...settings.output2, wordsScale: Number(e.target.value) })} /></Row>
                )}
                {isKeyLook(settings.output2.look) && <KeyStyleRows settings={settings} saveSetting={saveSetting} />}
                <span>Video plays on both screens in step; sound comes only from the main audience screen. Rehearsal holds both screens.</span>
              </Card>
              )}
              {displayTab === 'shape' && <>
              <Card title="Shape and size">
                <Row label="Screen shape" hint="Applies everywhere: previews, the audience screen, the phone remote and browser sources.">
                  <select className={field} value={shape?.id ?? 'custom'} aria-label="Aspect ratio"
                    onChange={(e) => { const to = SCREEN_SHAPES.find((x) => x.id === e.target.value); if (to) { const z = sizeInShape(to, settings.outputHeight); setSize(z.w, z.h) } }}>
                    {SCREEN_SHAPES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
                    {!shape && <option value="custom">Custom ({settings.outputWidth} × {settings.outputHeight})</option>}
                  </select>
                </Row>
                <Row label="Output resolution" hint="Small sizes are light for older computers; 4K and up suit 4K TVs, projectors and LED walls (the computer works harder).">
                  <select className={field} aria-label="Output resolution" value={`${settings.outputWidth}x${settings.outputHeight}`} onChange={(e) => { const [w, h] = e.target.value.split('x').map(Number); setSize(w, h) }}>
                    {sizes.map((z) => <option key={z.w} value={`${z.w}x${z.h}`}>{z.w} × {z.h} · {z.label}</option>)}
                    {!sizes.some((z) => z.w === settings.outputWidth && z.h === settings.outputHeight) && <option value={`${settings.outputWidth}x${settings.outputHeight}`}>{settings.outputWidth} × {settings.outputHeight} (custom)</option>}
                  </select>
                </Row>
                <CustomSize settings={settings} saveSetting={saveSetting} />
              </Card>
              <MappingCard settings={settings} saveSetting={saveSetting} />
              </>}
              {displayTab === 'blend' && <EdgeBlendCard settings={settings} saveSetting={saveSetting} />}
            </Page>
          </div>)}
          {show('appearance') && <div data-anchor="section-appearance" className="scroll-mt-3 pb-6"><AppearancePage /></div>}
          {show('logo') && (<div data-anchor="section-logo" className="scroll-mt-3 pb-6">
            <Page title={t('settings.logo')} blurb="A logo that stays in one corner of the audience screen across every slide. Black screen hides it.">
              <Card>
                <Row label="Show the logo on the audience screen"><Toggle on={wm.enabled} label="Show the logo" onChange={(v) => { if (wm.assetId) setWm({ enabled: v }) }} /></Row>
                <div className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate">{wm.assetId ? (logo ? logo.name : 'Image chosen') : 'No image chosen yet'}</span>
                  <button className={secondary} onClick={() => openPicker({ title: 'Choose your logo', types: ['image'], onPick: (a) => setWm({ assetId: a.id, enabled: true }) })}>{wm.assetId ? 'Change…' : 'Choose…'}</button>
                  {wm.assetId && <button className={secondary} onClick={() => setWm({ assetId: null, enabled: false })}>Remove</button>}
                </div>
              </Card>
              <Card title="Placement">
                <Row label="Corner"><select className={field} value={wm.corner} onChange={(e) => setWm({ corner: e.target.value as typeof wm.corner })}>{CORNERS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Row>
                <Row label={`Size (${wm.sizePct}% of the screen width)`}><RangeInput aria-label="Logo size" min={3} max={40} step={1} value={wm.sizePct} onChange={(e) => setWm({ sizePct: Number(e.target.value) })} /></Row>
                <Row label={`Opacity (${wm.opacity}%)`}><RangeInput aria-label="Logo opacity" min={10} max={100} step={5} value={wm.opacity} onChange={(e) => setWm({ opacity: Number(e.target.value) })} /></Row>
                <Row label="Also show it on the stage display"><Toggle on={wm.showOnStage} label="Show on the stage display" onChange={(v) => setWm({ showOnStage: v })} /></Row>
              </Card>
            </Page>
          </div>)}
          {show('ccli') && <CcliPage title={t('settings.ccli')} />}
          {show('midi') && <div data-anchor="section-midi" className="scroll-mt-3 pb-6"><MidiPage title={t('settings.midi')} /></div>}
          {show('lighting') && <div data-anchor="section-lighting" className="scroll-mt-3 pb-6"><LightingPage title="Lighting (DMX)" /></div>}
          {show('performance') && <div data-anchor="section-performance" className="scroll-mt-3 pb-6"><PerformancePage /></div>}
          {show('screen') && <div data-anchor="section-screen" className="scroll-mt-3 pb-6"><ScreenLayoutPage /></div>}
          {show('license') && <div data-anchor="section-license" className="scroll-mt-3 pb-6"><LicensePage /></div>}
          {show('application') && <div data-anchor="section-application" className="scroll-mt-3 pb-6"><ApplicationPage /></div>}
          {show('whatsnew') && <div data-anchor="section-whatsnew" className="scroll-mt-3 pb-6"><WhatsNewPage /></div>}
          {show('data') && <div data-anchor="section-data" className="scroll-mt-3 pb-6"><DataPage /></div>}
          {show('audio') && <div data-anchor="section-audio" className="scroll-mt-3 pb-6"><AudioPage /></div>}
          {show('bible') && <div data-anchor="section-bible" className="scroll-mt-3 pb-6"><BiblePage /></div>}
          {show('playback') && (<div data-anchor="section-playback" className="scroll-mt-3 pb-6">
            <Page title={t('settings.playbackThemes')} blurb="How slides change, what happens with video and audio, and the look new songs start with.">
              <Card title="Transitions">
                <Row label="Transition" hint="A slide with its own transition (from PowerPoint, or set in the editor) uses that one.">
                  <select className={field} value={settings.transitionType} onChange={(e) => void saveSetting('transitionType', e.target.value)}>{TRANSITIONS.map((tr) => <option key={tr.type} value={tr.type}>{tr.label}</option>)}</select>
                </Row>
                <div className="flex flex-col gap-1.5">
                  <span className="text-sm font-medium text-ink">Length of each transition</span>
                  <span>Each transition keeps its own length. Choosing a transition (here, in the control bar, or from a macro or look) uses its length.</span>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
                    {TRANSITIONS.filter((tr) => tr.type !== 'cut').map((tr) => {
                      const ms = durationFor(tr.type, settings.transitionDurations ?? {})
                      return (
                        <label key={tr.type} className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 ${settings.transitionType === tr.type ? 'border-preview' : 'border-line'}`}>
                          <span className="text-ink">{tr.short}</span>
                          <span className="flex items-center gap-1"><input key={`${tr.type}:${ms}`} type="number" min={0} max={5000} step={50} defaultValue={ms} aria-label={`${tr.short} length in milliseconds`} className={`${field} w-24`}
                            onBlur={(e) => {
                              const v = Number(e.target.value)
                              if (!Number.isInteger(v) || v < 0 || v > 5000 || v === ms) return
                              void saveSetting('transitionDurations', { ...(settings.transitionDurations ?? {}), [tr.type]: v }).then(() => { if (settings.transitionType === tr.type) void saveSetting('transitionMs', v) })
                            }} /> ms</span>
                        </label>
                      )
                    })}
                  </div>
                </div>
              </Card>
              <Card title="Video and audio">
                <Row label="Start a video or sound when I pick it in the Media library"><Toggle on={settings.videoAutoplay} label="Autoplay media" onChange={(v) => void saveSetting('videoAutoplay', v)} /></Row>
                <Row label="Move to the next slide when a file finishes"><Toggle on={settings.advanceAfterMedia} label="Advance after media" onChange={(v) => void saveSetting('advanceAfterMedia', v)} /></Row>
                <div className="flex items-center gap-2"><button className={secondary} onClick={() => void window.api.media.openFolder()}>Open media folder</button><span>Imported files are copied here. Sound plays through the Windows default output device.</span></div>
              </Card>
              <Card title="Second language">
                <p>Songs can carry the same words in a second language (Slides tab, or a <code>---</code> line in the lyrics). It is shown under the main words.</p>
                <Row label="Show second-language lines" hint="Turn them off for a service without changing any song."><Toggle on={settings.secondLanguage.show} label="Show second language" onChange={(v) => void saveSetting('secondLanguage', { ...settings.secondLanguage, show: v })} /></Row>
                <Row label={`Size (${settings.secondLanguage.scale}% of the main words)`}><RangeInput min={40} max={100} step={5} value={settings.secondLanguage.scale} aria-label="Second language size" onChange={(e) => void saveSetting('secondLanguage', { ...settings.secondLanguage, scale: Number(e.target.value) })} /></Row>
                <Row label="Colour"><input type="color" aria-label="Second language colour" value={settings.secondLanguage.color} className="h-8 w-14 cursor-pointer border border-line bg-base p-0.5" onChange={(e) => void saveSetting('secondLanguage', { ...settings.secondLanguage, color: e.target.value })} /></Row>
                <Row label="Italic"><Toggle on={settings.secondLanguage.italic} label="Italic second language" onChange={(v) => void saveSetting('secondLanguage', { ...settings.secondLanguage, italic: v })} /></Row>
              </Card>
              <Card title="Song themes">
                <Row label="Theme for new songs">
                  <select className={field} value={settings.defaultThemeId ?? ''} onChange={(e) => void saveSetting('defaultThemeId', e.target.value === '' ? null : Number(e.target.value))}>
                    <option value="">Plain (no theme)</option>
                    {themes.map((th) => <option key={th.id} value={th.id}>{th.name}</option>)}
                  </select>
                </Row>
              </Card>
            </Page>
          </div>)}
        </div>
      </div>
    </Modal>
  )
}
