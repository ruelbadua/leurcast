import type { IpcMain, IpcMainInvokeEvent } from 'electron'
import type { SqlDb } from './migrate'
import type { SettingsStore } from './settings'
import type { SecretStore } from './secrets'
import type { Feature } from '@shared/license'
import { isPcoCredentials, isPcoId, type PcoCredentials, type PcoPlan, type PcoReply, type PcoStatus } from '@shared/planningCenter'
import { PcoError, PlanningCenter, importPlan, importSteps, librarySongs, planDate, previewRows, serviceName } from './planningCenter'


/** The Planning Center import (Pro): token, service types, plans, a preview, and the import itself. */
export function registerPlanningCenter(
  ipcMain: IpcMain, operatorOnly: (e: IpcMainInvokeEvent) => void, db: SqlDb, settings: SettingsStore,
  ctx: { license: { require(f: Feature): void }; planningCenter?: { key: SecretStore; fetch?: typeof fetch; base?: string } }
): void {
  const store = ctx.planningCenter?.key
  const creds = (): PcoCredentials | null => {
    const raw = store?.get() ?? ''
    const i = raw.indexOf(':')
    const c = i > 0 ? { appId: raw.slice(0, i), secret: raw.slice(i + 1) } : null
    return c && isPcoCredentials(c) ? c : null
  }
  const base = ctx.planningCenter?.base
  const pco = new PlanningCenter(creds, ctx.planningCenter?.fetch, base)
  const status = (): PcoStatus => ({ hasToken: !!creds(), canBeStored: store?.persistent ?? false })
  // The plans last listed, so an import uses Planning Center's own name and date for the plan the operator picked.
  const plans = new Map<string, PcoPlan>()
  const names = new Map<string, string>()
  const said = (e: unknown): string => (e instanceof PcoError || e instanceof Error ? e.message : 'Something went wrong.')
  const run = async <T>(e: IpcMainInvokeEvent, fn: () => Promise<T> | T): Promise<PcoReply<T>> => {
    operatorOnly(e)
    try { ctx.license.require('planningCenter') } catch (err) { return { ok: false, error: (err as Error).message } }
    try { return { ok: true, value: await fn() } } catch (err) { return { ok: false, error: said(err) } }
  }

  ipcMain.handle('pco:status', (e) => { operatorOnly(e); return status() })
  ipcMain.handle('pco:setToken', (e, raw: unknown) => run(e, async () => {
    if (!store) throw new Error('Planning Center is not available.')
    if (raw === null) { store.clear(); return { ...status(), organisation: '' } }
    const c = typeof raw === 'object' && raw ? { appId: String((raw as { appId?: unknown }).appId ?? '').trim(), secret: String((raw as { secret?: unknown }).secret ?? '').trim() } : null
    if (!c || !isPcoCredentials(c)) throw new Error('Paste the Application ID and the Secret of a Personal Access Token (long strings of letters and digits).')
    // Checked before it is kept, so a typo is caught here and not in the middle of a Saturday import.
    const organisation = await new PlanningCenter(() => c, ctx.planningCenter?.fetch, base).check()
    store.set(`${c.appId}:${c.secret}`)
    return { ...status(), organisation }
  }))
  ipcMain.handle('pco:serviceTypes', (e) => run(e, async () => {
    const list = await pco.serviceTypes()
    for (const t of list) names.set(t.id, t.name)
    return list
  }))
  ipcMain.handle('pco:plans', (e, st: unknown) => run(e, async () => {
    if (!isPcoId(st)) throw new Error('Choose a service type.')
    const list = await pco.plans(st)
    for (const p of list) plans.set(`${st}/${p.id}`, p)
    return list
  }))
  ipcMain.handle('pco:preview', (e, st: unknown, plan: unknown) => run(e, async () => {
    if (!isPcoId(st) || !isPcoId(plan)) throw new Error('Choose a plan.')
    const items = await pco.items(st, plan)
    const { steps, warnings } = importSteps(items, librarySongs(db), settings.get('songMaxLines'))
    const p = plans.get(`${st}/${plan}`)
    return { name: p ? serviceName(names.get(st) ?? '', p) : 'Planning Center service', rows: previewRows(steps), warnings }
  }))
  ipcMain.handle('pco:import', (e, st: unknown, plan: unknown) => run(e, async () => {
    if (!isPcoId(st) || !isPcoId(plan)) throw new Error('Choose a plan.')
    const items = await pco.items(st, plan)
    if (items.length === 0) throw new Error('That plan has no items yet.')
    const p = plans.get(`${st}/${plan}`)
    return importPlan(db, p ? serviceName(names.get(st) ?? '', p) : 'Planning Center service', p ? planDate(p) : null, items, settings.get('songMaxLines'))
  }))
}
