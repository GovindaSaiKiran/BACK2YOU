export function StatCard({ label, value, helper, icon: Icon, tone = 'primary' }) {
  const toneClasses = {
    primary: 'bg-primary-soft text-primary-text',
    secondary: 'bg-secondary-soft text-secondary-text',
    success: 'bg-success-soft text-success',
    warning: 'bg-warning-soft text-warning',
  }

  return (
    <div className="rounded-xl border border-border bg-surface p-5 shadow-sm flex items-start justify-between gap-4">
      <div className="space-y-1">
        <p className="text-xs font-semibold uppercase tracking-wider text-text-subtle">
          {label}
        </p>
        <p className="text-2xl sm:text-3xl font-extrabold text-text">{value}</p>
        {helper ? <p className="text-xs text-text-muted">{helper}</p> : null}
      </div>
      {Icon ? (
        <div
          className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
            toneClasses[tone] || toneClasses.primary
          }`}
        >
          <Icon className="w-5 h-5" aria-hidden="true" />
        </div>
      ) : null}
    </div>
  )
}
