import { Clock } from 'lucide-react'

export function ActivityCard({ title, time, badge = null }) {
  return (
    <div className="flex items-start justify-between gap-3 py-3 border-b border-border last:border-b-0">
      <div className="space-y-0.5 min-w-0">
        <p className="text-sm font-medium text-text">{title}</p>
        <p className="flex items-center gap-1.5 text-xs text-text-subtle">
          <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{time}</span>
        </p>
      </div>
      {badge}
    </div>
  )
}
