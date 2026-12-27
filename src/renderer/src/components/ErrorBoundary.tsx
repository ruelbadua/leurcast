import { Component, type ErrorInfo, type ReactNode } from 'react'

/** Round 52: sends an error from this window to the log file. Never throws (the bridge may be missing in a test page). */
export function reportError(where: string, error: unknown): void {
  try {
    const e = error instanceof Error ? error : new Error(typeof error === 'string' ? error : 'Unknown error')
    window.api?.diagnostics?.report?.({ where, message: e.message || String(e), stack: e.stack })
  } catch { /* nothing more can be done */ }
}

/** Errors that escape React (timers, promises, event handlers) are logged too. */
export function watchWindowErrors(where: string): void {
  window.addEventListener('error', (e) => reportError(where, e.error ?? e.message))
  window.addEventListener('unhandledrejection', (e) => reportError(`${where} promise`, e.reason))
}

interface Props {
  /** A short name for the log, e.g. "operator". */
  where: string
  /**
   * 'panel': the operator sees what happened and can try again (the audience screen is not affected).
   * 'quiet': an output window shows nothing (black, or see-through) and quietly tries again, so a viewer never sees an error.
   */
  mode: 'panel' | 'quiet'
  children: ReactNode
}
interface State { error: Error | null; tries: number }

/**
 * Round 52: keeps one fault in a screen from blanking a whole window during a service. Without it, React removes everything
 * on an error it cannot handle.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, tries: 0 }
  private timer: ReturnType<typeof setTimeout> | null = null

  static getDerivedStateFromError(error: Error): Partial<State> { return { error } }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    reportError(this.props.where, Object.assign(new Error(error.message), { stack: `${error.stack ?? ''}\n${info.componentStack ?? ''}` }))
    // Output windows try again by themselves, more slowly each time, so a fault that keeps coming back does not spin.
    if (this.props.mode === 'quiet') this.timer = setTimeout(this.retry, Math.min(30_000, 1500 * 2 ** this.state.tries))
  }

  componentWillUnmount(): void { if (this.timer) clearTimeout(this.timer) }

  private retry = (): void => { this.timer = null; this.setState((s) => ({ error: null, tries: s.tries + 1 })) }

  render(): ReactNode {
    if (!this.state.error) return this.props.children
    if (this.props.mode === 'quiet') return <div aria-hidden style={{ position: 'fixed', inset: 0 }} />
    return (
      <div role="alert" className="grid h-full place-items-center bg-base p-6 text-ink" data-error-boundary>
        <div className="flex max-w-md flex-col gap-3 rounded-xl border border-line bg-panel p-5 shadow-pop">
          <b className="text-[16px]">Something went wrong on this screen</b>
          <p className="text-sm text-muted">The audience screen and the stream are not affected. Try again, or reload this window; your songs and services are saved.</p>
          <code className="max-h-24 overflow-auto rounded-sm bg-base p-2 text-xs text-muted">{this.state.error.message}</code>
          <div className="flex gap-2">
            <button className="rounded-lg bg-preview px-3 py-2 text-sm font-semibold text-onaccent" onClick={this.retry}>Try again</button>
            <button className="rounded-lg border border-line bg-raised px-3 py-2 text-sm" onClick={() => window.location.reload()}>Reload window</button>
          </div>
          <p className="text-xs text-muted">The details are in the log: Settings › Application › Diagnostics.</p>
        </div>
      </div>
    )
  }
}
