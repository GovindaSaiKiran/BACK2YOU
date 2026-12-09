import { Link } from 'react-router-dom'
import { Bell } from 'lucide-react'
import { Badge } from '../common/Badge'
import { EmptyState } from '../common/EmptyState'
import { formatTimestamp } from '../../services/dashboardService'

function getNotificationTarget(notif) {
  if (!notif) return '/claims'
  if (notif.type === 'claim') {
    return notif.relatedId
      ? `/claims?claim=${encodeURIComponent(notif.relatedId)}`
      : '/claims'
  }
  if (notif.type === 'message') {
    return notif.relatedId
      ? `/messages?conversation=${encodeURIComponent(notif.relatedId)}`
      : '/messages'
  }
  if (notif.type === 'match') {
    return notif.relatedId
      ? `/item/${encodeURIComponent(notif.relatedId)}`
      : '/explore'
  }
  return '/claims'
}

/**
 * Clickable notifications feed allowing direct navigation to claims, messages,
 * or candidate item details while marking unread items as read.
 */
export function NotificationsPanel({
  notifications,
  busy,
  onMarkRead,
  onMarkAllRead,
  onClearAll,
}) {
  return (
    <section
      aria-labelledby="notifications-heading"
      className="rounded-2xl border border-border bg-surface p-5 shadow-sm space-y-4"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Bell className="w-4 h-4 text-primary-text" aria-hidden="true" />
          <h2 id="notifications-heading" className="text-base font-bold text-text">
            Notifications
          </h2>
        </div>
        {notifications.length > 0 ? (
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={busy}
              onClick={onMarkAllRead}
              className="min-h-11 px-2.5 text-xs font-medium text-primary-text hover:underline cursor-pointer disabled:opacity-50"
            >
              Mark read
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onClearAll}
              className="min-h-11 px-2.5 text-xs font-medium text-text-subtle hover:text-text cursor-pointer disabled:opacity-50"
            >
              Clear
            </button>
          </div>
        ) : null}
      </div>

      {notifications.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="No notifications"
          description="You are all caught up on alerts."
        />
      ) : (
        <ul className="space-y-3">
          {notifications.map((notif) => {
            const isUnread = !notif.read
            const targetUrl = getNotificationTarget(notif)
            const claimChatUrl =
              notif.type === 'claim' && notif.relatedId
                ? `/messages?claim=${encodeURIComponent(notif.relatedId)}`
                : null

            const markIfUnread = () => {
              if (isUnread) {
                onMarkRead(notif.id)
              }
            }

            return (
              <li
                key={notif.id}
                className={`rounded-xl border p-3.5 space-y-2 transition-colors ${
                  isUnread
                    ? 'border-primary/30 bg-primary-soft/35 hover:border-primary/60'
                    : 'border-border bg-bg hover:border-border-strong'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <Link
                    to={targetUrl}
                    onClick={markIfUnread}
                    className="text-sm font-semibold text-text hover:text-primary-text transition-colors focus-visible:underline"
                  >
                    {notif.title}
                  </Link>
                  {isUnread ? (
                    <button
                      type="button"
                      onClick={() => onMarkRead(notif.id)}
                      className="min-h-11 px-1 inline-flex items-center cursor-pointer shrink-0"
                      aria-label="Mark notification as read"
                      title="Mark as read"
                    >
                      <Badge tone="primary">New</Badge>
                    </button>
                  ) : null}
                </div>

                <Link
                  to={targetUrl}
                  onClick={markIfUnread}
                  className="block text-xs text-text-muted leading-relaxed hover:text-text transition-colors"
                >
                  {notif.body || notif.detail}
                </Link>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px]">
                  <span className="text-text-subtle">
                    {formatTimestamp(notif.createdAt)}
                  </span>
                  <div className="flex items-center gap-3">
                    <Link
                      to={targetUrl}
                      onClick={markIfUnread}
                      className="font-semibold text-primary-text hover:underline"
                    >
                      {notif.type === 'claim'
                        ? 'Review claim'
                        : notif.type === 'message'
                          ? 'Open message'
                          : 'View details'}
                    </Link>
                    {claimChatUrl ? (
                      <Link
                        to={claimChatUrl}
                        onClick={markIfUnread}
                        className="font-semibold text-secondary-text hover:underline"
                      >
                        Open chat
                      </Link>
                    ) : null}
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
