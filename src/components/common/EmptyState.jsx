import { SearchX } from 'lucide-react'

export function EmptyState({
  icon: Icon = SearchX,
  title,
  description,
  action = null,
}) {
  return (
    <div
      role="status"
      className="rounded-2xl border border-border bg-surface p-8 sm:p-12 text-center space-y-4 max-w-xl mx-auto"
    >
      <div className="w-12 h-12 rounded-xl bg-surface-muted text-text-muted flex items-center justify-center mx-auto">
        <Icon className="w-6 h-6" aria-hidden="true" />
      </div>
      <div className="space-y-1.5">
        <h2 className="text-lg font-bold text-text">{title}</h2>
        <p className="text-sm text-text-muted leading-relaxed">{description}</p>
      </div>
      {action ? <div className="pt-1 flex justify-center">{action}</div> : null}
    </div>
  )
}
