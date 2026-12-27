import { useEffect, useState } from 'react'
import { Archive, Brush, Bug, Clock3, Cloud, ExternalLink, Globe, FileText, FolderOpen, Heart, RotateCcw, ScrollText, Shield, Sparkles } from 'lucide-react'
import { APP_DEVELOPER, PRIVACY, TERMS, WHATS_NEW, formatBytes, versionLabel, type AppInfo, type StorageUse } from '@shared/appInfo'
import { BACKUP_MODULES } from '@shared/backup'
import { DEFAULT_UPDATES, updateSource } from '@shared/updates'
import { BrandLockup } from '../components/Brand'
import { Card, Page, Row } from './settingsUi'
import { UpdatesCard } from './UpdatesCard'
import { SupportDialog } from './SupportDialog'
import { ExchangeCards } from './SettingsExtra'
import { useOperator } from './store'
import { openWithBackup } from './TransferDialog'
import { useMedia } from './mediaStore'
import { AUTO_BACKUP_KEEP, DEFAULT_AUTO_BACKUP, type AutoBackupSettings, type AutoBackupStatus } from '@shared/autoBackup'
import { CLEANUP_GRACE_DAYS, DEFAULT_CLEANUP, type CleanupKind, type CleanupStatus, type DiskUsage } from '@shared/storageCleanup'
import { Toggle } from './settingsUi'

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

/** Settings > What's New (round 155: its own page, before under Application): what each recent round changed. */
export function WhatsNewPage() {
  const info = useAppInfo()
  return (
    <Page title="What’s New" blurb={`What changed in LeurCast recently${info?.version ? `, up to version ${info.version}` : ''}. Newest first.`}>
      <Card>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,270px),1fr))] gap-3">
          {WHATS_NEW.map((g) => (
            <div key={g.title} className="flex flex-col gap-1.5 rounded-lg border border-line bg-raised/40 p-3">
              <b className="flex items-start gap-1.5 text-sm leading-snug text-ink"><Sparkles size={14} aria-hidden className="mt-0.5 shrink-0 text-preview" /> {g.title}</b>
              <ul className="flex list-disc flex-col gap-1 pl-4">{g.items.map((i) => <li key={i}>{i}</li>)}</ul>
            </div>
          ))}
        </div>
      </Card>
    </Page>
  )
}

/** Settings > Application: version, updates, storage, logs, and the project's details. */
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
    <Page title="Application" blurb="About this copy of LeurCast: version, updates, storage and support. Performance and What’s New have their own pages.">
      <Card>
        <div className="flex flex-wrap items-center gap-4">
          <BrandLockup height={40} />
          <div className="flex flex-col text-xs text-muted" data-app-version>
            <span className="text-[16px] font-semibold text-ink">Version {info?.version ?? '…'}</span>
            <span>Build {info?.build.date || 'development'}{info?.build.commit ? ` · ${info.build.commit}` : ''}</span>
            <span>Electron {info?.electron} · Chromium {info?.chrome?.split('.')[0]} · {info?.platform} {info?.arch}</span>
          </div>
        </div>
      </Card>

      <UpdatesCard />

      <Card title="Storage">
        <Row label={`LeurCast uses ${storage ? formatBytes(storage.total) : '…'}`} hint={info?.dataFolder}>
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
        <Row label="Diagnostic log" hint="What LeurCast did and any errors. Kept to 5 MB, never contains keys.">
          <div className="flex flex-wrap justify-end gap-2">
            <button className={btn} onClick={() => act(window.api.about?.openLog())}><ScrollText size={14} aria-hidden /> Open log</button>
            <button className={btn} onClick={() => act(window.api.diagnostics.openLogs())}><FolderOpen size={14} aria-hidden /> Log folder</button>
            <button className={btn} onClick={() => setDialog('diagnostics')}><FileText size={14} aria-hidden /> Report for support</button>
          </div>
        </Row>
      </Card>

      <Card title="About">
        <Row label="Developer" hint="Made by">
          <button className="flex items-center gap-1 text-sm font-semibold text-preview hover:underline" onClick={() => act(window.api.about.contact({ kind: 'site', site: 'developer' }))} title="ruel.badua.uk" data-developer-link>{APP_DEVELOPER} <ExternalLink size={12} aria-hidden /></button>
        </Row>
        <Row label="Website" hint="News, downloads, help and licences.">
          <button className={btn} onClick={() => act(window.api.about.contact({ kind: 'site', site: 'project' }))} data-project-link><Globe size={14} aria-hidden /> leurcast.badua.uk <ExternalLink size={12} aria-hidden /></button>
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
    <Page title="Backup & import" blurb="Keep a copy of everything, move LeurCast to another computer, or export and import presentations, songs and media.">
      <Card title="Backup">
        <Row label="Back up everything" hint="Songs, presentations, themes, services, CCLI history, settings and layouts, installed Bibles and media, in one file.">
          <button className={primaryBtn} disabled={busy} onClick={() => void backupAll()}><Archive size={14} aria-hidden /> {busy ? 'Saving…' : 'Back up everything…'}</button>
        </Row>
        <Row label="Choose what to back up, restore, or bring in songs" hint="Restoring never replaces or doubles what is already here; stream keys stay on each computer. Songs: OpenLyrics, ChordPro, .pro6 and .pro song files, SongSelect, LeurCast files and plain text.">
          <button className={btn} onClick={() => setDialog('transfer')}><RotateCcw size={14} aria-hidden /> Backup, restore and songs…</button>
        </Row>
      </Card>
      <AutoBackupCard />
      <StorageCleanupCard />
      <ExchangeCards />
    </Page>
  )
}

export { versionLabel }

const when = (t: number): string => new Date(t).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const days = (ms: number): number => Math.max(1, Math.ceil(ms / 86_400_000))

/** Round 69: Settings › Backup & import › Automatic backups. */
function AutoBackupCard() {
  const { settings, saveSetting, setDialog, setNotice, showInfo } = useOperator()
  const s: AutoBackupSettings = settings.autoBackup ?? DEFAULT_AUTO_BACKUP
  const [st, setSt] = useState<AutoBackupStatus | null>(null)
  const [busy, setBusy] = useState(false)
  const load = (): void => { void window.api.backup.autoStatus().then(setSt).catch(() => undefined) }
  useEffect(() => { load(); return window.api.backup.onAutoChanged(load) }, [settings.autoBackup]) // eslint-disable-line react-hooks/exhaustive-deps
  const set = (p: Partial<AutoBackupSettings>): void => { void saveSetting('autoBackup', { ...s, ...p }) }
  const now = async (): Promise<void> => {
    setBusy(true)
    try { const f = await window.api.backup.autoRunNow(); if (f) showInfo(`Backup saved: ${f.name} (${formatBytes(f.bytes)})`) } catch (e) { setNotice((e as Error).message) } finally { setBusy(false); load() }
  }
  const restore = async (name: string): Promise<void> => {
    try { openWithBackup(await window.api.backup.autoPreview(name)); setDialog('transfer') } catch (e) { setNotice((e as Error).message) }
  }
  const choose = async (): Promise<void> => { const f = await window.api.backup.autoChooseFolder(); if (f) set({ folder: f }) }
  const [clouds, setClouds] = useState<{ label: string; path: string }[]>([])
  useEffect(() => { void window.api.backup.autoCloudFolders().then(setClouds).catch(() => undefined) }, [])
  return (
    <Card title="Automatic backups">
      <Row label="Back up by itself" hint="Songs, presentations, themes, services, CCLI history, settings and Bibles, in a backup file LeurCast writes on its own. If LeurCast was closed when one was due, it is made a few minutes after the next start.">
        <span data-auto-backup-toggle><Toggle on={s.enabled} onChange={(v) => set({ enabled: v })} label="Automatic backups" /></span>
      </Row>
      <Row label="How often" hint="Each backup is a separate file, so an older one is there if something went wrong yesterday.">
        <select aria-label="How often" className="rounded-lg border border-line bg-raised px-2 py-1.5 text-sm text-ink" value={s.every} onChange={(e) => set({ every: e.target.value as 'day' | 'week' })} data-auto-backup-every>
          <option value="day">Every day</option><option value="week">Every week</option>
        </select>
      </Row>
      <Row label="Keep" hint="Older automatic backups are deleted when a new one is made. Backups you saved yourself are never touched.">
        <select aria-label="How many to keep" className="rounded-lg border border-line bg-raised px-2 py-1.5 text-sm text-ink" value={s.keep} onChange={(e) => set({ keep: Number(e.target.value) })} data-auto-backup-keep>
          {[...new Set([...AUTO_BACKUP_KEEP, s.keep])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>The newest {n}</option>)}
        </select>
      </Row>
      <Row label="Include media files" hint="Pictures, videos and sound too. The files can be very large; a backup with media waits while you stream or record.">
        <Toggle on={s.media} onChange={(v) => set({ media: v })} label="Include media files" />
      </Row>
      <Row label="Folder" hint={st?.folder ?? (s.folder || 'LeurCast’s own Backups folder')}>
        <div className="flex flex-wrap justify-end gap-2">
          <button className={btn} onClick={() => void choose()} data-auto-backup-folder><FolderOpen size={14} aria-hidden /> Choose…</button>
          {s.folder && <button className={btn} onClick={() => set({ folder: '' })}>Use the default</button>}
          <button className={btn} onClick={() => void window.api.backup.autoOpenFolder().catch((e: Error) => setNotice(e.message))}>Open</button>
        </div>
      </Row>
      {clouds.length > 0 ? (
        <div className="flex flex-col gap-2" data-auto-backup-clouds>
          <p>Cloud drives on this computer. A backup there is copied off this computer too, so it survives a broken disk or a stolen laptop:</p>
          <div className="flex flex-wrap gap-2">
            {clouds.map((c) => {
              const on = s.folder === c.path
              return (
                <button key={c.path} className={on ? primaryBtn : btn} title={c.path} aria-pressed={on} onClick={() => set({ folder: c.path })} data-auto-backup-cloud={c.label}>
                  <Cloud size={14} aria-hidden /> {on ? `Backing up to ${c.label}` : `Use ${c.label}`}
                </button>
              )
            })}
          </div>
        </div>
      ) : (
        <p>A folder that a cloud drive (OneDrive, Google Drive, Dropbox, iCloud) keeps in step also keeps the backups off this computer, so they survive a broken disk. None was found on this computer; choose its folder with Choose… if you use one.</p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button className={primaryBtn} disabled={busy || st?.running} onClick={() => void now()} data-auto-backup-now><Archive size={14} aria-hidden /> {busy || st?.running ? 'Backing up…' : 'Back up now'}</button>
        <span data-auto-backup-last>{st?.lastAt ? `Last backup ${when(st.lastAt)}` : 'No automatic backup yet'}{s.enabled && st?.nextAt ? ` · next ${st.nextAt <= Date.now() ? 'in a few minutes' : when(st.nextAt)}` : ''}</span>
      </div>
      {st?.lastError && <p className="text-live" role="alert">{st.lastError}</p>}
      {st && st.files.length > 0 && (
        <ul className="flex flex-col divide-y divide-line rounded-lg border border-line" data-auto-backup-files>
          {st.files.map((f) => (
            <li key={f.name} className="flex items-center gap-3 px-3 py-2" data-auto-backup-file={f.name}>
              <Clock3 size={14} aria-hidden className="shrink-0" />
              <span className="min-w-0 flex-1 text-ink">{when(f.at)}<span className="ml-2 text-muted">{formatBytes(f.bytes)}</span></span>
              <button className={btn} onClick={() => void restore(f.name)} data-auto-backup-restore><RotateCcw size={14} aria-hidden /> Restore…</button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

const KIND: Record<CleanupKind, string> = { slidePicture: 'Slide picture of a removed presentation', deleted: 'In the media library’s Deleted list', stray: 'Left over in the media folder', thumb: 'Thumbnail' }

/** Round 69: Settings › Backup & import › Storage cleanup. */
function StorageCleanupCard() {
  const { settings, saveSetting, setNotice, showInfo } = useOperator()
  const auto = (settings.storageCleanup ?? DEFAULT_CLEANUP).auto
  const [st, setSt] = useState<CleanupStatus | null>(null)
  const [busy, setBusy] = useState(false)
  const load = (): void => { void window.api.cleanup.status().then(setSt).catch(() => undefined) }
  useEffect(load, [])
  const run = async (): Promise<void> => {
    setBusy(true)
    try {
      const r = await window.api.cleanup.run()
      showInfo(r.count ? `Removed ${r.count} unused file${r.count === 1 ? '' : 's'} (${formatBytes(r.bytes)})` : 'Nothing to remove yet')
      void useMedia.getState().load()
    } catch (e) { setNotice((e as Error).message) } finally { setBusy(false); load() }
  }
  return (
    <Card title="Storage cleanup">
      <p>Removes LeurCast’s own copies of pictures and videos that nothing uses any more: not a song, a slide, a presentation, a template or theme, a service, a setting, nor the media library. A file goes only after it has stayed unused for {CLEANUP_GRACE_DAYS} days; one that is used again in that time is kept. Files in the media library are never removed, used or not.</p>
      <Row label="Clean up by itself" hint={`Once a day while LeurCast is open.${st?.lastRunAt ? ` Last time ${when(st.lastRunAt)}${st.lastRemoved ? `: ${st.lastRemoved.count ? `${st.lastRemoved.count} removed, ${formatBytes(st.lastRemoved.bytes)} freed` : 'nothing to remove'}` : ''}.` : ''}`}>
        <span data-cleanup-toggle><Toggle on={auto} onChange={(v) => void saveSetting('storageCleanup', { auto: v })} label="Clean up by itself" /></span>
      </Row>
      {st?.usage && <UsageBar u={st.usage} />}
      <div className="flex flex-wrap items-center gap-3" data-cleanup-summary>
        <button className={primaryBtn} disabled={busy || !st?.ready.count} onClick={() => void run()} data-cleanup-run><Brush size={14} aria-hidden /> {busy ? 'Cleaning up…' : st?.ready.count ? `Remove ${st.ready.count} now (${formatBytes(st.ready.bytes)})` : 'Nothing to remove now'}</button>
        <span>{st ? (st.waiting.count ? `${st.waiting.count} unused file${st.waiting.count === 1 ? '' : 's'} (${formatBytes(st.waiting.bytes)}) waiting${st.nextReadyAt ? `, the first can go in ${days(st.nextReadyAt - Date.now())} day${days(st.nextReadyAt - Date.now()) === 1 ? '' : 's'}` : ''}` : 'No unused files waiting') : 'Looking…'}</span>
      </div>
      {st && st.items.length > 0 && (
        <details className="rounded-lg border border-line bg-raised/30 p-3">
          <summary className="cursor-pointer text-sm text-ink">What would be removed</summary>
          <ul className="mt-2 flex max-h-56 flex-col gap-1 overflow-auto" data-cleanup-items>
            {st.items.map((i, n) => (
              <li key={n} className="flex items-center gap-3" data-cleanup-item={i.kind}>
                <span className="min-w-0 flex-1 truncate text-ink" title={i.label}>{i.label}<span className="ml-2 text-muted">{KIND[i.kind]}</span></span>
                <span className="shrink-0 tabular-nums">{formatBytes(i.bytes)}</span>
                <span className="w-28 shrink-0 text-right">{i.readyAt <= Date.now() ? 'Can go now' : `In ${days(i.readyAt - Date.now())} days`}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </Card>
  )
}

/** Round 70: how much disk the media folder uses, by kind, and the free space on that disk. */
function UsageBar({ u }: { u: DiskUsage }) {
  const parts: { k: keyof DiskUsage; label: string; cls: string }[] = [
    { k: 'library', label: 'Media library', cls: 'bg-emerald-500' },
    { k: 'slides', label: 'Slide pictures', cls: 'bg-sky-500' },
    { k: 'deleted', label: 'Deleted', cls: 'bg-amber-500' },
    { k: 'thumbs', label: 'Thumbnails', cls: 'bg-violet-500' },
    { k: 'other', label: 'Left over', cls: 'bg-rose-500' }
  ]
  const total = Math.max(1, u.total)
  return (
    <div className="flex flex-col gap-2" data-cleanup-usage>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-ink">The media folder uses <b data-cleanup-usage-total>{formatBytes(u.total)}</b></span>
        {u.free !== null && <span data-cleanup-usage-free>{formatBytes(u.free)} free on this disk</span>}
      </div>
      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-raised" role="img" aria-label={parts.map((p) => `${p.label} ${formatBytes(u[p.k] as number)}`).join(', ')}>
        {parts.map((p) => (u[p.k] as number) > 0 && <span key={p.k} className={p.cls} style={{ width: `${Math.max(0.5, ((u[p.k] as number) / total) * 100)}%` }} />)}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {parts.map((p) => (
          <span key={p.k} className="flex items-center gap-1.5" data-cleanup-usage-part={p.k}><span className={`inline-block h-2 w-2 rounded-full ${p.cls}`} aria-hidden />{p.label} {formatBytes(u[p.k] as number)}</span>
        ))}
      </div>
    </div>
  )
}
