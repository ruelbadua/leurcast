import { useEffect, useState } from 'react'

/**
 * Round 65: a progress bar in the corner of the operator window while LeurCast makes a smaller copy of a large picture or video loop
 * for an exported countdown design (Round 64). It goes away by itself when the copy is done.
 */
export function ShrinkProgress() {
  const [p, setP] = useState<{ label: string; attempt: number; percent: number } | null>(null)
  const [stopping, setStopping] = useState(false)
  useEffect(() => {
    const off = window.api.countdownFile?.onShrinkProgress?.((x) => { setP(x.done ? null : x); if (x.done) setStopping(false) })
    return () => { off?.() }
  }, [])
  if (!p) return null
  return (
    <div role="status" aria-live="polite" data-shrink-progress={p.percent}
      className="fixed bottom-20 right-4 z-[60] flex w-80 flex-col gap-2 rounded-xl border border-line bg-panel p-3 text-sm text-ink shadow-card">
      <span className="font-medium">Making a smaller copy…</span>
      <span className="truncate text-xs text-muted" title={p.label}>The {p.label}{p.attempt ? ' (a smaller size, as the first copy was still too large)' : ''}</span>
      <div className="h-2 overflow-hidden rounded-full bg-raised" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={p.percent} aria-label="Smaller copy">
        <div className="h-full rounded-full bg-preview transition-[width] duration-200" style={{ width: `${Math.max(2, p.percent)}%` }} />
      </div>
      <div className="flex items-center justify-between">
        <button data-shrink-cancel disabled={stopping} className="rounded-lg border border-line px-2.5 py-1 text-xs text-ink hover:border-muted disabled:opacity-50"
          onClick={() => { setStopping(true); void window.api.countdownFile.cancelShrink().catch(() => undefined) }}>{stopping ? 'Stopping…' : 'Cancel'}</button>
        <span className="text-xs tabular-nums text-muted">{p.percent}%</span>
      </div>
      <span className="text-[11px] text-muted">Cancel leaves this background out of the file (the other computer gets a gradient).</span>
    </div>
  )
}
