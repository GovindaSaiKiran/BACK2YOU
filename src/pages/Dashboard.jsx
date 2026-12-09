import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  FileText,
  HelpCircle,
  MessageSquare,
  PlusCircle,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { Badge } from '../components/common/Badge'
import { Button } from '../components/common/Button'
import { EmptyState } from '../components/common/EmptyState'
import { ActivityCard } from '../components/dashboard/ActivityCard'
import { StatCard } from '../components/dashboard/StatCard'
import { useAuth } from '../contexts/authContext'
import {
  clearUserNotifications,
  fetchDashboardData,
  formatTimestamp,
  markAllNotificationsRead,
  markNotificationRead,
} from '../services/dashboardService'

const TABS = [
  { id: 'all', label: 'Overview' },
  { id: 'lost', label: 'My lost reports' },
  { id: 'found', label: 'My found reports' },
  { id: 'matches', label: 'Potential matches' },
  { id: 'claims', label: 'Active claims' },
]

const EMPTY_DASHBOARD = {
  myLostReports: [],
  myFoundReports: [],
  potentialMatches: [],
  notifications: [],
  claims: [],
  recentActivity: [],
}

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

export function Dashboard() {
  const { user, profile } = useAuth()
  const uid = user?.uid || null
  const displayName =
    profile?.displayName || user?.displayName || user?.email || 'Member'

  const [activeTab, setActiveTab] = useState('all')
  const tabRefs = useRef({})
  const [reloadNonce, setReloadNonce] = useState(0)
  const [dashboardState, setDashboardState] = useState({
    uid: null,
    nonce: -1,
    data: EMPTY_DASHBOARD,
    error: '',
  })
  const [actionError, setActionError] = useState('')
  const [notifActionBusy, setNotifActionBusy] = useState(false)

  const loading =
    Boolean(uid) &&
    (dashboardState.uid !== uid || dashboardState.nonce !== reloadNonce)
  const dashboard =
    uid && dashboardState.uid === uid ? dashboardState.data : EMPTY_DASHBOARD
  const error =
    actionError || (uid && dashboardState.uid === uid ? dashboardState.error : '')

  function loadDashboard() {
    setActionError('')
    setReloadNonce((n) => n + 1)
  }

  useEffect(() => {
    if (!uid) return undefined
    let cancelled = false

    fetchDashboardData(uid)
      .then((data) => {
        if (!cancelled) {
          setDashboardState({ uid, nonce: reloadNonce, data, error: '' })
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setDashboardState({
            uid,
            nonce: reloadNonce,
            data: EMPTY_DASHBOARD,
            error:
              err?.message ||
              'Unable to load your dashboard data from Firestore.',
          })
        }
      })

    return () => {
      cancelled = true
    }
  }, [uid, reloadNonce])

  async function handleMarkNotificationRead(notificationId) {
    if (!notificationId) return
    setDashboardState((prev) => ({
      ...prev,
      data: {
        ...prev.data,
        notifications: prev.data.notifications.map((n) =>
          n.id === notificationId ? { ...n, read: true } : n,
        ),
      },
    }))
    try {
      await markNotificationRead(notificationId)
    } catch {
      loadDashboard()
    }
  }

  async function handleMarkAllRead() {
    const unreadIds = dashboard.notifications
      .filter((n) => !n.read)
      .map((n) => n.id)
    if (!unreadIds.length) return

    setNotifActionBusy(true)
    setActionError('')
    setDashboardState((prev) => ({
      ...prev,
      data: {
        ...prev.data,
        notifications: prev.data.notifications.map((n) => ({ ...n, read: true })),
      },
    }))
    try {
      await markAllNotificationsRead(unreadIds)
    } catch (err) {
      setActionError(err?.message || 'Failed to mark notifications as read.')
      loadDashboard()
    } finally {
      setNotifActionBusy(false)
    }
  }

  async function handleClearNotifications() {
    if (!uid || !dashboard.notifications.length) return
    setNotifActionBusy(true)
    setActionError('')
    try {
      await clearUserNotifications(uid)
      setDashboardState((prev) => ({
        ...prev,
        data: { ...prev.data, notifications: [] },
      }))
    } catch (err) {
      setActionError(err?.message || 'Failed to clear notifications.')
    } finally {
      setNotifActionBusy(false)
    }
  }

  const showLost = activeTab === 'all' || activeTab === 'lost'
  const showFound = activeTab === 'all' || activeTab === 'found'
  const showMatches = activeTab === 'all' || activeTab === 'matches'
  const showClaims = activeTab === 'all' || activeTab === 'claims'

  const activeClaimsCount = dashboard.claims.filter(
    (c) => c.status === 'pending' || c.status === 'verified',
  ).length

  function handleTabKeyDown(event, index) {
    let nextIndex = null
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % TABS.length
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + TABS.length) % TABS.length
    else if (event.key === 'Home') nextIndex = 0
    else if (event.key === 'End') nextIndex = TABS.length - 1
    if (nextIndex === null) return
    event.preventDefault()
    const nextTab = TABS[nextIndex]
    setActiveTab(nextTab.id)
    tabRefs.current[nextTab.id]?.focus()
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12 space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-2">
          <Badge tone="neutral">Authenticated workspace</Badge>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-text">
            Welcome back, {displayName}
          </h1>
          <p className="text-sm sm:text-base text-text-muted">
            Manage your lost and found reports, candidate matches, and active ownership
            claims.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Button to="/messages" variant="outline">
            <MessageSquare className="w-4 h-4" aria-hidden="true" />
            Messages
          </Button>
          <Button to="/report" variant="primary">
            <PlusCircle className="w-4 h-4" aria-hidden="true" />
            New report
          </Button>
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <Button variant="outline" size="sm" onClick={loadDashboard}>
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            Retry
          </Button>
        </div>
      ) : null}

      {/* Summary Cards */}
      <section
        aria-label="Summary metrics"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <StatCard
          label="My lost reports"
          value={loading ? '—' : dashboard.myLostReports.length}
          helper="Active lost listings"
          icon={HelpCircle}
          tone="warning"
        />
        <StatCard
          label="My found reports"
          value={loading ? '—' : dashboard.myFoundReports.length}
          helper="Items logged for return"
          icon={CheckCircle2}
          tone="success"
        />
        <StatCard
          label="Potential matches"
          value={loading ? '—' : dashboard.potentialMatches.length}
          helper="Category & location signals"
          icon={Sparkles}
          tone="secondary"
        />
        <StatCard
          label="Active claims"
          value={loading ? '—' : activeClaimsCount}
          helper="In verification / handoff"
          icon={ShieldCheck}
          tone="primary"
        />
      </section>

      {/* Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Dashboard sections"
        className="flex flex-wrap gap-2 border-b border-border pb-3"
      >
        {TABS.map((tab, index) => {
          const isSelected = activeTab === tab.id
          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[tab.id] = el
              }}
              id={`dashboard-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-controls="dashboard-tabpanel"
              tabIndex={isSelected ? 0 : -1}
              onClick={() => setActiveTab(tab.id)}
              onKeyDown={(e) => handleTabKeyDown(e, index)}
              className={`min-h-10 px-4 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                isSelected
                  ? 'bg-primary text-white font-semibold'
                  : 'bg-surface border border-border text-text-muted hover:text-text hover:bg-surface-muted'
              }`}
            >
              {tab.label}
            </button>
          )
        })}
      </div>

      <div
        id="dashboard-tabpanel"
        role="tabpanel"
        aria-labelledby={`dashboard-tab-${activeTab}`}
      >

      {loading ? (
        <div
          role="status"
          aria-live="polite"
          className="grid grid-cols-1 lg:grid-cols-12 gap-6"
        >
          <span className="sr-only">Loading dashboard...</span>
          <div className="lg:col-span-8 space-y-6">
            {[1, 2].map((item) => (
              <div
                key={item}
                className="rounded-2xl border border-border bg-surface p-6 space-y-4 animate-pulse"
              >
                <div className="h-6 w-40 rounded bg-surface-muted" />
                <div className="h-16 w-full rounded-xl bg-surface-muted" />
                <div className="h-16 w-full rounded-xl bg-surface-muted" />
              </div>
            ))}
          </div>
          <div className="lg:col-span-4 space-y-6">
            <div className="rounded-2xl border border-border bg-surface p-5 space-y-3 animate-pulse">
              <div className="h-5 w-32 rounded bg-surface-muted" />
              <div className="h-20 w-full rounded-xl bg-surface-muted" />
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 space-y-6">
            {showLost ? (
              <section
                aria-labelledby="lost-reports-heading"
                className="rounded-2xl border border-border bg-surface p-6 shadow-sm space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 id="lost-reports-heading" className="text-lg font-bold text-text">
                    My Lost Reports
                  </h2>
                  <Button to="/report?type=lost" variant="ghost" size="sm">
                    Report lost item
                  </Button>
                </div>
                {dashboard.myLostReports.length === 0 ? (
                  <EmptyState
                    icon={HelpCircle}
                    title="No lost reports yet"
                    description="Submit a lost item report if you misplaced something on campus."
                    action={
                      <Button to="/report?type=lost" variant="outline" size="sm">
                        Report lost item
                      </Button>
                    }
                  />
                ) : (
                  <div className="space-y-3">
                    {dashboard.myLostReports.map((report) => (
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
                        <Badge tone="warning">Lost</Badge>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            ) : null}

            {showFound ? (
              <section
                aria-labelledby="found-reports-heading"
                className="rounded-2xl border border-border bg-surface p-6 shadow-sm space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 id="found-reports-heading" className="text-lg font-bold text-text">
                    My Found Reports
                  </h2>
                  <Button to="/report?type=found" variant="ghost" size="sm">
                    Report found item
                  </Button>
                </div>
                {dashboard.myFoundReports.length === 0 ? (
                  <EmptyState
                    icon={CheckCircle2}
                    title="No found reports yet"
                    description="Found an unattended item? Log it so its owner can verify ownership."
                    action={
                      <Button to="/report?type=found" variant="outline" size="sm">
                        Report found item
                      </Button>
                    }
                  />
                ) : (
                  <div className="space-y-3">
                    {dashboard.myFoundReports.map((report) => (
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
                        <Badge
                          tone={report.status === 'resolved' ? 'neutral' : 'success'}
                        >
                          {report.status === 'resolved' ? 'Resolved' : 'Found'}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            ) : null}

            {showMatches ? (
              <section
                aria-labelledby="matches-heading"
                className="rounded-2xl border border-border bg-surface p-6 shadow-sm space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 id="matches-heading" className="text-lg font-bold text-text">
                    Potential Matches
                  </h2>
                  <Button to="/explore" variant="ghost" size="sm">
                    Browse all items
                  </Button>
                </div>
                {dashboard.potentialMatches.length === 0 ? (
                  <EmptyState
                    icon={Sparkles}
                    title="No candidate matches right now"
                    description="When another report shares your item's category, location, or keywords, it will appear here."
                  />
                ) : (
                  <div className="space-y-3">
                    {dashboard.potentialMatches.map((match) => (
                      <div
                        key={match.id}
                        className="rounded-xl border border-border bg-bg p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm font-bold text-text">
                            {match.lostTitle} &harr; {match.foundTitle}
                          </p>
                          <span className="text-xs text-text-subtle">
                            {match.location}
                          </span>
                        </div>
                        <p className="text-xs text-text-muted">{match.note}</p>
                        <div className="flex flex-wrap gap-2">
                          <Button
                            to={`/item/${match.targetItemId || match.foundItemId}`}
                            variant="outline"
                            size="sm"
                          >
                            Inspect item
                          </Button>
                          <Button to="/claims" variant="primary" size="sm">
                            View claims
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            ) : null}

            {showClaims ? (
              <section
                aria-labelledby="claims-heading"
                className="rounded-2xl border border-border bg-surface p-6 shadow-sm space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 id="claims-heading" className="text-lg font-bold text-text">
                    Active Claims
                  </h2>
                  <Button to="/claims" variant="ghost" size="sm">
                    View all claims
                  </Button>
                </div>
                {dashboard.claims.length === 0 ? (
                  <EmptyState
                    icon={ShieldCheck}
                    title="No claims yet"
                    description="Claims you submit or receive on reported items will appear here."
                    action={
                      <Button to="/explore" variant="outline" size="sm">
                        Explore items
                      </Button>
                    }
                  />
                ) : (
                  <div className="space-y-3">
                    {dashboard.claims.slice(0, 5).map((claim) => {
                      const tone =
                        claim.status === 'verified' || claim.status === 'returned'
                          ? 'success'
                          : claim.status === 'rejected'
                            ? 'danger'
                            : 'primary'
                      return (
                        <div
                          key={claim.id}
                          className="rounded-xl border border-border bg-bg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-1">
                            <Link
                              to="/claims"
                              className="text-sm font-bold text-text hover:text-primary-text transition-colors"
                            >
                              {claim.itemTitle}
                            </Link>
                            <p className="text-xs text-text-subtle">
                              {claim.direction === 'submitted'
                                ? 'Submitted'
                                : 'Received'}{' '}
                              &middot; {claim.otherPartyAlias}
                            </p>
                          </div>
                          <Badge tone={tone}>{claim.statusLabel}</Badge>
                        </div>
                      )
                    })}
                  </div>
                )}
              </section>
            ) : null}
          </div>

          {/* Right Column: Notifications & Recent Activity */}
          <aside className="lg:col-span-4 space-y-6">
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
                {dashboard.notifications.length > 0 ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={notifActionBusy}
                      onClick={handleMarkAllRead}
                      className="min-h-10 px-2 text-xs font-medium text-primary-text hover:underline cursor-pointer disabled:opacity-50"
                    >
                      Mark read
                    </button>
                    <button
                      type="button"
                      disabled={notifActionBusy}
                      onClick={handleClearNotifications}
                      className="min-h-10 px-2 text-xs font-medium text-text-subtle hover:text-text cursor-pointer disabled:opacity-50"
                    >
                      Clear
                    </button>
                  </div>
                ) : null}
              </div>

              {dashboard.notifications.length === 0 ? (
                <EmptyState
                  icon={Bell}
                  title="No notifications"
                  description="You are all caught up on alerts."
                />
              ) : (
                <ul className="space-y-3">
                  {dashboard.notifications.map((notif) => {
                    const isUnread = !notif.read
                    const targetUrl = getNotificationTarget(notif)
                    const claimChatUrl =
                      notif.type === 'claim' && notif.relatedId
                        ? `/messages?claim=${encodeURIComponent(notif.relatedId)}`
                        : null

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
                            onClick={() => {
                              if (isUnread) {
                                handleMarkNotificationRead(notif.id)
                              }
                            }}
                            className="text-sm font-semibold text-text hover:text-primary-text transition-colors focus-visible:underline"
                          >
                            {notif.title}
                          </Link>
                          {isUnread ? (
                            <button
                              type="button"
                              onClick={() => handleMarkNotificationRead(notif.id)}
                              className="min-h-10 inline-flex items-center cursor-pointer shrink-0"
                              aria-label="Mark notification as read"
                              title="Mark as read"
                            >
                              <Badge tone="primary">New</Badge>
                            </button>
                          ) : null}
                        </div>
                        <Link
                          to={targetUrl}
                          onClick={() => {
                            if (isUnread) {
                              handleMarkNotificationRead(notif.id)
                            }
                          }}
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
                              onClick={() => {
                                if (isUnread) {
                                  handleMarkNotificationRead(notif.id)
                                }
                              }}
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
                                onClick={() => {
                                  if (isUnread) {
                                    handleMarkNotificationRead(notif.id)
                                  }
                                }}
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

            <section
              aria-labelledby="activity-heading"
              className="rounded-2xl border border-border bg-surface p-5 shadow-sm space-y-3"
            >
              <div className="flex items-center gap-2">
                <FileText
                  className="w-4 h-4 text-secondary-text"
                  aria-hidden="true"
                />
                <h2 id="activity-heading" className="text-base font-bold text-text">
                  Recent Activity
                </h2>
              </div>
              {dashboard.recentActivity.length === 0 ? (
                <p className="text-xs text-text-muted py-2">
                  Your recent report and claim activity will appear here.
                </p>
              ) : (
                <div>
                  {dashboard.recentActivity.map((act) => (
                    <ActivityCard key={act.id} title={act.title} time={act.time} />
                  ))}
                </div>
              )}
            </section>
          </aside>
        </div>
      )}
      </div>
    </div>
  )
}
