import { requireFeature } from './licenseStore'
import { useOperator } from './store'

/** Round 58: the Second Screen editor, like opening the second screen itself, is part of Pro. */
/** Round 190. */
export async function openExtrasEditor(): Promise<void> {
  if (await requireFeature('extraOutputs')) useOperator.getState().setDialog('editExtras')
}

export async function openOutput2Editor(): Promise<void> {
  if (!(await requireFeature('secondScreen'))) return
  useOperator.getState().setDialog('editOutput2')
}
