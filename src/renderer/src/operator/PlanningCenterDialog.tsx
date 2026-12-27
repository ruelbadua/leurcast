import { localDay } from '@shared/ccli'
import { useEffect, useState } from 'react'
import { CalendarCheck, CheckCircle2, FilePlus2, KeyRound, Library, Square } from 'lucide-react'
import type { PcoPlan, PcoPreview, PcoServiceType, PcoStatus } from '@shared/planningCenter'
import { Modal } from './Panels'
import { btn, field } from './controlUi'
import { useOperator } from './store'
import { requireFeature } from './licenseStore'

/**
 * Round 55: a service from Planning Center Services. Three steps: the Personal Access Token (once), the plan, then a preview of
 * what each item becomes (a song already in the library, a new song from Planning Center's words, or a blank slide holding its
 * place) before anything is added.
 */
export function PlanningCenterDialog() {
  const { setDialog, loadPlaylists, loadSongs, openPlaylist, showInfo } = useOperator()
  const [status, setStatus] = useState<PcoStatus | null>(null)
  const [editToken, setEditToken] = useState(false)
  const [appId, setAppId] = useState('')
  const [secret, setSecret] = useState('')
  const [types, setTypes] = useState<PcoServiceType[]>([])
  const [type, setType] = useState('')
  const [plans, setPlans] = useState<PcoPlan[]>([])
  const [plan, setPlan] = useState('')
  const [preview, setPreview] = useState<PcoPreview | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const pco = window.api.planningCenter

  const loadTypes = async () => {
    setBusy('types'); setError(null)
    const r = await pco.serviceTypes()
    setBusy(null)
    if (!r.ok) { setError(r.error); return }
    setTypes(r.value)
    if (r.value.length === 1) void pickType(r.value[0].id)
    if (r.value.length === 0) setError('This Planning Center account has no service types in Services.')
  }
  useEffect(() => {
    void (async () => {
      if (!(await requireFeature('planningCenter'))) { setDialog(null); return }
      const s = await pco.status()
      setStatus(s)
      if (s.hasToken) void loadTypes(); else setEditToken(true)
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const saveToken = async () => {
    setBusy('token'); setError(null)
    const r = await pco.setToken({ appId: appId.trim(), secret: secret.trim() })
    setBusy(null)
    if (!r.ok) { setError(r.error); return }
    setStatus(r.value); setEditToken(false); setSecret('')
    showInfo(`Connected to Planning Center (${r.value.organisation}).`)
    void loadTypes()
  }
  const forget = async () => { const r = await pco.setToken(null); if (r.ok) { setStatus(r.value); setEditToken(true); setTypes([]); setPlans([]); setPreview(null) } }

  const pickType = async (id: string) => {
    setType(id); setPlan(''); setPlans([]); setPreview(null); setError(null)
    if (!id) return
    setBusy('plans')
    const r = await pco.plans(id)
    setBusy(null)
    if (!r.ok) { setError(r.error); return }
    setPlans(r.value)
    if (r.value.length === 0) setError('No plans in this service type yet.')
  }
  const pickPlan = async (id: string) => {
    setPlan(id); setPreview(null); setError(null)
    if (!id) return
    setBusy('preview')
    const r = await pco.preview(type, id)
    setBusy(null)
    if (!r.ok) { setError(r.error); return }
    setPreview(r.value)
  }
  const doImport = async () => {
    setBusy('import'); setError(null)
    const r = await pco.importPlan(type, plan)
    setBusy(null)
    if (!r.ok) { setError(r.error); return }
    await Promise.all([loadPlaylists(), loadSongs()])
    await openPlaylist(r.value.playlistId)
    setDialog(null)
    const { songsAdded: n, blanks: b } = r.value
    showInfo(`Service imported${n ? `, with ${n} new song${n === 1 ? '' : 's'}` : ''}.${b ? ` ${b} item${b === 1 ? ' is a blank slide' : 's are blank slides'} to fill in (see each item's notes).` : ''}`)
  }

  const upcoming = (p: PcoPlan) => !p.sortDate || p.sortDate.slice(0, 10) >= localDay(new Date())
  const icon = (b: PcoPreview['rows'][number]['becomes']) => b === 'library' ? <Library size={14} className="shrink-0 text-ok" aria-label="In your library" /> : b === 'new' ? <FilePlus2 size={14} className="shrink-0 text-preview" aria-label="New song" /> : <Square size={14} className="shrink-0 text-muted" aria-label="Blank slide" />

  return (
    <Modal title="Import from Planning Center" width={620}>
      <div className="flex flex-col gap-3 text-xs text-muted" data-pco-dialog>
        {status && editToken && (
          <div className="flex flex-col gap-2 rounded-sm border border-line p-3">
            <p className="flex items-center gap-1.5 text-ink"><KeyRound size={14} aria-hidden /> Connect LeurCast to Planning Center (once)</p>
            <ol className="ml-4 list-decimal space-y-0.5">
              <li>Sign in at <b className="text-ink">api.planningcenteronline.com</b> with an account that can see your plans in Services.</li>
              <li>Under <b className="text-ink">Personal Access Tokens</b>, choose New Personal Access Token and give it a name, such as LeurCast.</li>
              <li>Copy its Application ID and Secret here.</li>
            </ol>
            <label className="flex flex-col gap-1">Application ID<input className={field} value={appId} onChange={(e) => setAppId(e.target.value)} autoComplete="off" spellCheck={false} data-pco-app /></label>
            <label className="flex flex-col gap-1">Secret<input className={field} type="password" value={secret} onChange={(e) => setSecret(e.target.value)} autoComplete="off" spellCheck={false} data-pco-secret /></label>
            <p>{status.canBeStored ? 'The token is kept encrypted on this computer. LeurCast only reads plans; it never changes anything in Planning Center.' : 'This computer cannot protect the token, so it is kept only until you close LeurCast.'}</p>
            <div className="flex justify-end gap-2">
              {status.hasToken && <button className={btn} onClick={() => setEditToken(false)}>Keep the saved token</button>}
              <button className={btn} disabled={!appId.trim() || !secret.trim() || busy === 'token'} onClick={() => void saveToken()}>{busy === 'token' ? 'Checking…' : 'Connect'}</button>
            </div>
          </div>
        )}

        {status?.hasToken && !editToken && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">Service type
                <select className={field} value={type} onChange={(e) => void pickType(e.target.value)} disabled={busy === 'types'} data-pco-type>
                  <option value="">{busy === 'types' ? 'Loading…' : 'Choose…'}</option>
                  {types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </label>
              <label className="flex flex-col gap-1">Plan
                <select className={field} value={plan} onChange={(e) => void pickPlan(e.target.value)} disabled={!type || busy === 'plans'} data-pco-plan>
                  <option value="">{busy === 'plans' ? 'Loading…' : 'Choose…'}</option>
                  {plans.some(upcoming) && <optgroup label="Coming up">{plans.filter(upcoming).map((p) => <option key={p.id} value={p.id}>{[p.dates, p.title].filter(Boolean).join(' – ') || 'Plan'}</option>)}</optgroup>}
                  {plans.some((p) => !upcoming(p)) && <optgroup label="Recent">{plans.filter((p) => !upcoming(p)).map((p) => <option key={p.id} value={p.id}>{[p.dates, p.title].filter(Boolean).join(' – ') || 'Plan'}</option>)}</optgroup>}
                </select>
              </label>
            </div>
            {busy === 'preview' && <p>Reading the plan…</p>}
            {preview && (
              <div className="flex flex-col gap-2" data-pco-preview>
                <p className="flex items-center gap-1.5 text-ink"><CalendarCheck size={14} aria-hidden /> {preview.name}</p>
                <ul className="max-h-72 overflow-y-auto rounded-sm border border-line">
                  {preview.rows.map((r, i) => (
                    <li key={i} className="flex items-center gap-2 border-b border-line px-2 py-1.5 last:border-b-0" data-pco-row={r.becomes}>
                      {icon(r.becomes)}
                      <span className="min-w-0 flex-1 truncate text-ink">{r.title}</span>
                      <span className="shrink-0 text-right">{r.detail}</span>
                    </li>
                  ))}
                  {preview.rows.length === 0 && <li className="px-2 py-3 text-center">This plan has no items yet.</li>}
                </ul>
                {preview.warnings.map((w, i) => <p key={i} className="text-warn">{w}</p>)}
              </div>
            )}
          </>
        )}

        {error && <p role="alert" className="text-live">{error}</p>}
        <div className="flex items-center justify-between gap-2">
          {status?.hasToken && !editToken
            ? <span className="flex gap-2"><button className={btn} onClick={() => setEditToken(true)}>Change token</button><button className={btn} onClick={() => void forget()}>Forget token</button></span>
            : <span />}
          <span className="flex gap-2">
            <button className={btn} onClick={() => setDialog(null)}>Cancel</button>
            {!editToken && <button className={btn} disabled={!preview || preview.rows.length === 0 || busy === 'import'} onClick={() => void doImport()} data-pco-import>
              <CheckCircle2 size={14} aria-hidden /> {busy === 'import' ? 'Importing…' : 'Import as a new service'}
            </button>}
          </span>
        </div>
      </div>
    </Modal>
  )
}
