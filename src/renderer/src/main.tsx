import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import './index.css'
// Round 52: each window loads only its own code, so the audience, second and stage screens no longer parse the whole operator.
const Operator = lazy(() => import('./operator/Operator').then((m) => ({ default: m.Operator })))
const Audience = lazy(() => import('./audience/Audience').then((m) => ({ default: m.Audience })))
const ExtraOutput = lazy(() => import('./audience/ExtraOutput').then((m) => ({ default: m.ExtraOutput })))
const StageWindow = lazy(() => import('./stage/StageWindow').then((m) => ({ default: m.StageWindow })))
import { extraIdOf } from '@shared/extraOutputs'
import { MotionDesignsSync } from './components/MotionDesignView'
import { setReplacedFiles } from './components/mediaScheme'
import { AddedFonts } from './components/AddedFonts'
import { ErrorBoundary, watchWindowErrors } from './components/ErrorBoundary'

const route = window.location.hash.replace(/^#\/?/, '')
const extra = extraIdOf(route)
const where = route === 'audience' || route === 'output2' || route === 'stage' ? route : extra ? 'extra' : 'operator'
watchWindowErrors(where)
window.api.media.onReplaced(setReplacedFiles)
void window.api.media.replacedFiles().then(setReplacedFiles).catch(() => undefined)

// Round 52: a fault in one screen no longer blanks the window. Output windows stay dark and retry; the operator can try again.
const screen = route === 'audience' ? <Audience /> : route === 'output2' ? <Audience second /> : route === 'stage' ? <StageWindow /> : extra ? <ExtraOutput id={extra} /> : <Operator />
createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode><ErrorBoundary where={where} mode={where === 'operator' ? 'panel' : 'quiet'}><AddedFonts /><MotionDesignsSync /><Suspense fallback={null}>{screen}</Suspense></ErrorBoundary></StrictMode>
)
