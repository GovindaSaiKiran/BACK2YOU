export function LoadingState({ label = 'Loading items...', count = 6 }) {
  return (
    <div role="status" aria-live="polite" aria-label={label}>
      <span className="sr-only">{label}</span>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {Array.from({ length: count }).map((_, index) => (
          <div
            key={index}
            className="rounded-xl border border-border bg-surface overflow-hidden animate-pulse"
          >
            <div className="aspect-16/10 bg-surface-muted" />
            <div className="p-5 space-y-3">
              <div className="flex justify-between gap-2">
                <div className="h-5 w-20 rounded-full bg-surface-muted" />
                <div className="h-5 w-24 rounded-full bg-surface-muted" />
              </div>
              <div className="h-5 w-3/4 rounded bg-surface-muted" />
              <div className="h-4 w-full rounded bg-surface-muted" />
              <div className="h-4 w-2/3 rounded bg-surface-muted" />
              <div className="pt-2 h-10 w-full rounded-lg bg-surface-muted" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
