import { Link } from 'react-router-dom'
import { Badge } from '../common/Badge'
import { Button } from '../common/Button'
import { EmptyState } from '../common/EmptyState'
import { formatTimestamp } from '../../services/dashboardService'

/**
 * Shared dashboard card section for rendering either a user's lost or found
 * reports list with an empty state and report shortcut action.
 */
export function ReportsListSection({
  headingId,
  title,
  actionTo,
  actionLabel,
  emptyIcon,
  emptyTitle,
  emptyDescription,
  reports,
  type = 'lost',
}) {
  return (
    <section
      aria-labelledby={headingId}
      className="rounded-2xl border border-border bg-surface p-6 shadow-sm space-y-4"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id={headingId} className="text-lg font-bold text-text">
          {title}
        </h2>
        <Button to={actionTo} variant="ghost" size="sm">
          {actionLabel}
        </Button>
      </div>

      {reports.length === 0 ? (
        <EmptyState
          icon={emptyIcon}
          title={emptyTitle}
          description={emptyDescription}
          action={
            <Button to={actionTo} variant="outline" size="sm">
              {actionLabel}
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {reports.map((report) => (
            <div
              key={report.id}
              className="rounded-xl border border-border bg-bg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-1">
                <Link
                  to={`/item/${report.id}`}
                  className="text-sm sm:text-base font-bold text-text hover:text-primary-text transition-colors"
                >
                  {report.title}
                </Link>
                <p className="text-xs text-text-subtle">
                  {report.location || 'Campus'} &middot;{' '}
                  {formatTimestamp(report.reportedAt || report.createdAt)}
                </p>
              </div>

              {type === 'found' ? (
                <Badge tone={report.status === 'resolved' ? 'neutral' : 'success'}>
                  {report.status === 'resolved' ? 'Resolved' : 'Found'}
                </Badge>
              ) : (
                <Badge tone="warning">Lost</Badge>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
