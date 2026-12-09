const TONE_CLASSES = {
  neutral: 'bg-surface-muted text-text-muted border-border',
  primary: 'bg-primary-soft text-primary-text border-transparent',
  secondary: 'bg-secondary-soft text-secondary-text border-transparent',
  success: 'bg-success-soft text-success border-transparent',
  warning: 'bg-warning-soft text-warning border-transparent',
  danger: 'bg-danger-soft text-danger border-transparent',
}

export function Badge({ children, tone = 'neutral', icon: Icon, className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${TONE_CLASSES[tone] || TONE_CLASSES.neutral} ${className}`.trim()}
    >
      {Icon ? <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" /> : null}
      <span>{children}</span>
    </span>
  )
}
