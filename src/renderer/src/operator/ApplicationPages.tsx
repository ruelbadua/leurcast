import { useEffect, useState } from 'react'
import { Archive, Bug, ExternalLink, Globe, FileText, FolderOpen, Heart, RotateCcw, ScrollText, Shield, Sparkles } from 'lucide-react'
import { APP_DEVELOPER, PRIVACY, TERMS, WHATS_NEW, formatBytes, versionLabel, type AppInfo, type StorageUse } from '@shared/appInfo'
import { BACKUP_MODULES } from '@shared/backup'
import { DEFAULT_UPDATES, updateSource } from '@shared/updates'
import { BrandLockup } from '../components/Brand'
import { Card, Page, Row } from './settingsUi'
import { UpdatesCard } from './UpdatesCard'
import { SupportDialog } from './SupportDialog'
import { ExchangeCards } from './SettingsExtra'
import { useOperator } from './store'

const btn = 'flex items-center gap-1.5 rounded-lg border border-line bg-raised px-3 py-2 text-sm text-ink transition-colors hover:border-muted disabled:opacity-45'
const primaryBtn = 'flex items-center gap-1.5 rounded-lg bg-preview px-3.5 py-2 text-sm font-semibold text-onaccent transition hover:brightness-110 disabled:opacity-45'

let cached: AppInfo | null = null
/** The app's version and build (read once). */
export function useAppInfo(): AppInfo | null {
  const [info, setInfo] = useState<AppInfo | null>(cached)
  useEffect(() => {
    if (cached) return
    void window.api.about?.info().then((i) => { if (i && typeof i === 'object' && 'version' in i) { cached = i; setInfo(i) } }).catch(() => undefined)
  }, [])
  return info
}

/** Settings > Application: version, what is new, updates, storage, logs, and the project's details. */
export function ApplicationPage() {
  const info = useAppInfo()
  const repo = useOperator((s) => updateSource(s.settings.updates ?? DEFAULT_UPDATES))
  const [support, setSupport] = useState(false)
  const setNotice = useOperator((s) => s.setNotice)
  const setDialog = useOperator((s) => s.setDialog)
  const [storage, setStorage] = useState<StorageUse | null>(null)
  useEffect(() => { void window.api.about?.storage().then(setStorage).catch(() => undefined) }, [])
  const act = (p: Promise<unknown> | undefined) => { void p?.catch((e: Error) => setNotice(e.message)) }
  const bar = (n: number) => (storage && storage.total ? `${Math.max(2, (n / storage.total) * 100)}%` : '0%')
  return (
    <Page title="Application" blurb="About this copy of CueDeck: version, updates, storage and support.">
      <Card>
        <div className="flex flex-wrap items-center gap-4">
          <BrandLockup height={40} />
          <div className="flex flex-col text-xs text-muted" data-app-version>
            <span className="text-base font-semibold text-ink">Version {info?.version ?? '…'}</span>
            <span>Build {info?.build.date || 'development'}{info?.build.commit ? ` · ${info.build.commit}` : ''}</span>
            <span>Electron {info?.electron} · Chromium {info?.chrome?.split('.')[0]} · {info?.platform} {info?.arch}</span>
          </div>
        </div>
      </Card>

      <Card title="What’s new">
        <div className="grid gap-3 sm:grid-cols-3">
          {WHATS_NEW.map((g) => (
            <div key={g.title} className="flex flex-col gap-1.5 rounded-lg border border-line bg-raised/40 p-3">
              <b className="flex items-center gap-1.5 text-sm text-ink"><Sparkles size={14} aria-hidden className="text-preview" /> {g.title}</b>
              <ul className="flex list-disc flex-col gap-1 pl-4">{g.items.map((i) => <li key={i}>{i}</li>)}</ul>
            </div>
          ))}
        </div>
      </Card>

      <UpdatesCard />

      <Card title="Storage">
        <Row label={`CueDeck uses ${storage ? formatBytes(storage.total) : '…'}`} hint={info?.dataFolder}>
          <button className={btn} onClick={() => act(window.api.about?.openDataFolder())}><FolderOpen size={14} aria-hidden /> Open folder</button>
        </Row>
        {storage && (
          <div className="flex flex-col gap-1.5">
            <div className="flex h-2.5 overflow-hidden rounded-full bg-base" aria-hidden>
              <span className="bg-preview" style={{ width: bar(storage.media) }} /><span className="bg-ok" style={{ width: bar(storage.library) }} /><span className="bg-warn" style={{ width: bar(storage.logs) }} /><span className="bg-muted" style={{ width: bar(storage.other) }} />
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              <span><i className="mr-1 inline-block h-2 w-2 rounded-full bg-preview" />Media {formatBytes(storage.media)}</span>
              <span><i className="mr-1 inline-block h-2 w-2 rounded-full bg-ok" />Library {formatBytes(storage.library)}</span>
              <span><i className="mr-1 inline-block h-2 w-2 rounded-full bg-warn" />Logs {formatBytes(storage.logs)}</span>
              <span><i className="mr-1 inline-block h-2 w-2 rounded-full bg-muted" />Other {formatBytes(storage.other)}</span>
            </div>
          </div>
        )}
      </Card>

      <Card title="Diagnostics">
        <Row label="Diagnostic log" hint="What CueDeck did and any errors. Kept to 5 MB, never contains keys.">
          <div className="flex flex-wrap justify-end gap-2">
            <button className={btn} onClick={() => act(window.api.about?.openLog())}><ScrollText size={14} aria-hidden /> Open log</button>
            <button className={btn} onClick={() => act(window.api.diagnostics.openLogs())}><FolderOpen size={14} aria-hidden /> Log folder</button>
            <button className={btn} onClick={() => setDialog('diagnostics')}><FileText size={14} aria-hidden /> System report</button>
          </div>
        </Row>
      </Card>

      <Card title="About">
        <Row label="Developer" hint="Made by">
          <button className="flex items-center gap-1 text-sm font-semibold text-preview hover:underline" onClick={() => act(window.api.about.contact({ kind: 'site', site: 'developer' }))} title="ruel.badua.uk" data-developer-link>{APP_DEVELOPER} <ExternalLink size={12} aria-hidden /></button>
        </Row>
        <Row label="Website" hint="News, downloads, help and licences.">
          <button className={btn} onClick={() => act(window.api.about.contact({ kind: 'site', site: 'project' }))} data-project-link><Globe size={14} aria-hidden /> cuedeck.badua.uk <ExternalLink size={12} aria-hidden /></button>
        </Row>
        <Row label="Support this project" hint="Send a gift to the developer, report a problem or suggest an idea.">
          <div className="flex flex-wrap justify-end gap-2">
            <button className={btn} onClick={() => setSupport(true)} data-support-about><Heart size={14} aria-hidden className="text-live" /> Support this project</button>
            <button className={btn} disabled={!repo} onClick={() => act(window.api.about?.openProject(repo, 'issues'))}><Bug size={14} aria-hidden /> Report a problem</button>
          </div>
        </Row>
        <details className="rounded-lg border border-line bg-raised/30 p-3">
          <summary className="flex cursor-pointer items-center gap-1.5 text-sm text-ink"><FileText size={14} aria-hidden /> Terms and copyright</summary>
          <div className="mt-2 flex flex-col gap-1.5">{TERMS.map((t) => <p key={t}>{t}</p>)}</div>
        </details>
        <details className="rounded-lg border border-line bg-raised/30 p-3">
          <summary className="flex cursor-pointer items-center gap-1.5 text-sm text-ink"><Shield size={14} aria-hidden /> Privacy policy</summary>
          <div className="mt-2 flex flex-col gap-2">{PRIVACY.map((p) => <p key={p.title}><b className="text-ink">{p.title}.</b> {p.text}</p>)}</div>
        </details>
        {support && <SupportDialog onClose={() => setSupport(false)} />}
      </Card>
    </Page>
  )
}

/** Settings > Backup & import: everything in one file, restore it, and bring things in from other programs. */
export function DataPage() {
  const setDialog = useOperator((s) => s.setDialog)
  const showInfo = useOperator((s) => s.showInfo)
  const setNotice = useOperator((s) => s.setNotice)
  const [busy, setBusy] = useState(false)
  const backupAll = async () => {
    setBusy(true)
    try {
      const r = await window.api.backup.create(BACKUP_MODULES.map((m) => m.id))
      if (r) showInfo(`Backup saved (${formatBytes(r.bytes)}): ${r.location}`)
    } catch (e) { setNotice((e as Error).message) } finally { setBusy(false) }
  }
  return (
    <Page title="Backup & import" blurb="Keep a copy of everything, move CueDeck to another computer, or export and import presentations, songs and media.">
      <Card title="Backup">
        <Row label="Back up everything" hint="Songs, presentations, themes, services, CCLI history, settings and layouts, installed Bibles and media, in one file.">
          <button className={primaryBtn} disabled={busy} onClick={() => void backupAll()}><Archive size={14} aria-hidden /> {busy ? 'Saving…' : 'Back up everything…'}</button>
        </Row>
        <Row label="Choose what to back up, restore, or bring in songs" hint="Restoring never replaces or doubles what is already here; stream keys stay on each computer. Songs: OpenLyrics, .pro6 and .pro song files, SongSelect, CueDeck files and plain text.">
          <button className={btn} onClick={() => setDialog('transfer')}><RotateCcw size={14} aria-hidden /> Backup, restore and songs…</button>
        </Row>
      </Card>
      <ExchangeCards />
    </Page>
  )
}

export { versionLabel }
