import { create } from 'zustand'
import { STAGE_AUTO_KINDS, stageAutoOn, stageLayoutNow, type StageKindNow } from '@shared/stageAuto'
import { layoutById } from '@shared/stage'
import type { StageLayout } from '@shared/types'
import { useOperator } from './store'

/** Round 190: what kind of slide the stage was last told is live. */
export const useStageNow = create<{ kind: StageKindNow }>(() => ({ kind: 'other' }))

/** The layout on the stage now, and whether it was picked by itself. */
export function useStageLayoutNow(): { auto: boolean; layout: StageLayout; sees: string } {
  const settings = useOperator((s) => s.settings), kind = useStageNow((s) => s.kind)
  return { auto: stageAutoOn(settings), sees: STAGE_AUTO_KINDS.find((k) => k.id === kind)?.now ?? '', layout: layoutById(settings.stageLayouts, stageLayoutNow(settings, kind)) }
}
/** The layout open in an editor. With Auto on, opening one to edit it does not put it on the stage; without, it does (as it always did). */
const useEdited = create<{ id: string | null }>(() => ({ id: null }))
export function useEditedLayout(): { auto: boolean; layout: StageLayout; pick: (id: string) => void } {
  const settings = useOperator((s) => s.settings), save = useOperator((s) => s.saveSetting), now = useStageLayoutNow(), id = useEdited((s) => s.id)
  return {
    auto: now.auto, layout: now.auto && id ? layoutById(settings.stageLayouts, id) : now.layout,
    pick: (next) => { useEdited.setState({ id: next }); if (!now.auto) void save('stageLayoutId', next) }
  }
}
