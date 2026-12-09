import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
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
import { NotificationsPanel } from '../components/dashboard/NotificationsPanel'
import { ReportsListSection } from '../components/dashboard/ReportsListSection'
import { StatCard } from '../components/dashboard/StatCard'
import { useAuth } from '../contexts/authContext'
import {
  clearUserNotifications,
  fetchDashboardData,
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

/**
 * Authenticated user workspace displaying personal lost/found reports,
 * candidate matches, active claims, actionable notifications, and recent activity.
 */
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
              className={`min-h-11 px-4 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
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
                <ReportsListSection
                  headingId="lost-reports-heading"
                  title="My Lost Reports"
                  actionTo="/report?type=lost"
                  actionLabel="Report lost item"
                  emptyIcon={HelpCircle}
                  emptyTitle="No lost reports yet"
                  emptyDescription="Submit a lost item report if you misplaced something on campus."
                  reports={dashboard.myLostReports}
                  type="lost"
                />
              ) : null}

              {showFound ? (
                <ReportsListSection
                  headingId="found-reports-heading"
                  title="My Found Reports"
                  actionTo="/report?type=found"
                  actionLabel="Report found item"
                  emptyIcon={CheckCircle2}
                  emptyTitle="No found reports yet"
                  emptyDescription="Found an unattended item? Log it so its owner can verify ownership."
                  reports={dashboard.myFoundReports}
                  type="found"
                />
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

            <aside className="lg:col-span-4 space-y-6">
              <NotificationsPanel
                notifications={dashboard.notifications}
                busy={notifActionBusy}
                onMarkRead={handleMarkNotificationRead}
                onMarkAllRead={handleMarkAllRead}
                onClearAll={handleClearNotifications}
              />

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
