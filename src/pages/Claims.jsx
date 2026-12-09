import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Flag,
  MessageSquare,
  PackageCheck,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react'
import { Badge } from '../components/common/Badge'
import { Button } from '../components/common/Button'
import { EmptyState } from '../components/common/EmptyState'
import { Modal } from '../components/common/Modal'
import { useAuth } from '../contexts/authContext'
import {
  CLAIM_STATUS_LABELS,
  RECOVERY_STEPS,
  fetchUserClaims,
  flagSuspiciousClaim,
  updateClaimStatus,
} from '../services/claimService'
import { formatTimestamp } from '../services/dashboardService'

const CLAIM_TABS = [
  { id: 'all', label: 'All claims' },
  { id: 'submitted', label: 'Submitted claims' },
  { id: 'received', label: 'Received claims' },
]

function getStatusBadgeProps(status) {
  switch (status) {
    case 'verified':
    case 'returned':
      return { tone: 'success', icon: CheckCircle2 }
    case 'rejected':
      return { tone: 'danger', icon: XCircle }
    default:
      return { tone: 'warning', icon: Clock }
  }
}

export function Claims() {
  const { user } = useAuth()
  const uid = user?.uid || null
  const [searchParams] = useSearchParams()
  const requestedClaimId = searchParams.get('claim')
  const [filter, setFilter] = useState('all')
  const tabRefs = useRef({})
  const [reloadNonce, setReloadNonce] = useState(0)
  const [claimsState, setClaimsState] = useState({
    uid: null,
    nonce: -1,
    claims: [],
    error: '',
  })
  const [actionError, setActionError] = useState('')
  const [updatingClaimId, setUpdatingClaimId] = useState(null)
  const [selectedClaim, setSelectedClaim] = useState(null)
  const [flaggingClaim, setFlaggingClaim] = useState(null)
  const [flagReason, setFlagReason] = useState('')

  const loading =
    Boolean(uid) &&
    (claimsState.uid !== uid || claimsState.nonce !== reloadNonce)
  const claims = uid && claimsState.uid === uid ? claimsState.claims : []
  const error = uid && claimsState.uid === uid ? claimsState.error : ''

  function loadClaims() {
    setReloadNonce((n) => n + 1)
  }

  useEffect(() => {
    if (!uid) return undefined
    let cancelled = false

    fetchUserClaims(uid)
      .then((result) => {
        if (!cancelled) {
          setClaimsState({
            uid,
            nonce: reloadNonce,
            claims: Array.isArray(result?.all) ? result.all : [],
            error: '',
          })
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setClaimsState({
            uid,
            nonce: reloadNonce,
            claims: [],
            error: err?.message || 'Unable to load claims from Firestore.',
          })
        }
      })

    return () => {
      cancelled = true
    }
  }, [uid, reloadNonce])

  async function handleStatusChange(claim, nextStatus, nextRecoveryStep) {
    setActionError('')
    setUpdatingClaimId(claim.id)
    try {
      await updateClaimStatus(claim.id, {
        status: nextStatus,
        recoveryStep: nextRecoveryStep,
        conversationId: claim.conversationId,
        recipientUid: claim.claimantUid,
        itemId: claim.itemId,
        itemTitle: claim.itemTitle,
      })

      const nextStatusLabel = CLAIM_STATUS_LABELS[nextStatus] || nextStatus
      setClaimsState((prev) => ({
        ...prev,
        claims: prev.claims.map((c) =>
          c.id === claim.id
            ? {
                ...c,
                status: nextStatus,
                statusLabel: nextStatusLabel,
                recoveryStep: nextRecoveryStep,
              }
            : c,
        ),
      }))
      setSelectedClaim((prev) =>
        prev && prev.id === claim.id
          ? {
              ...prev,
              status: nextStatus,
              statusLabel: nextStatusLabel,
              recoveryStep: nextRecoveryStep,
            }
          : prev,
      )
    } catch (err) {
      setActionError(err?.message || 'Unable to update claim status.')
    } finally {
      setUpdatingClaimId(null)
    }
  }

  async function handleFlagSubmit(event) {
    event.preventDefault()
    if (!flaggingClaim) return
    setActionError('')
    setUpdatingClaimId(flaggingClaim.id)
    try {
      await flagSuspiciousClaim(flaggingClaim.id, flagReason)
      setClaimsState((prev) => ({
        ...prev,
        claims: prev.claims.map((c) =>
          c.id === flaggingClaim.id
            ? {
                ...c,
                flaggedForReview: true,
                flagReason: flagReason.trim(),
                status: 'rejected',
                statusLabel: CLAIM_STATUS_LABELS.rejected,
                recoveryStep: 2,
              }
            : c,
        ),
      }))
      setFlaggingClaim(null)
      setFlagReason('')
    } catch (err) {
      setActionError(err?.message || 'Unable to flag claim.')
    } finally {
      setUpdatingClaimId(null)
    }
  }

  const filteredClaims = claims.filter((claim) =>
    filter === 'all' ? true : claim.direction === filter,
  )

  function handleTabKeyDown(event, index) {
    let nextIndex = null
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % CLAIM_TABS.length
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + CLAIM_TABS.length) % CLAIM_TABS.length
    else if (event.key === 'Home') nextIndex = 0
    else if (event.key === 'End') nextIndex = CLAIM_TABS.length - 1
    if (nextIndex === null) return
    event.preventDefault()
    const nextTab = CLAIM_TABS[nextIndex]
    setFilter(nextTab.id)
    tabRefs.current[nextTab.id]?.focus()
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-2">
          <Badge tone="neutral" icon={ShieldCheck}>
            Ownership verification
          </Badge>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-text">
            Claims &amp; Ownership Verification
          </h1>
          <p className="text-sm sm:text-base text-text-muted max-w-2xl">
            Track submitted and received claims, review private ownership verification
            responses, and coordinate safe recovery.
          </p>
        </div>

        <Button to="/explore" variant="outline">
          Explore items
        </Button>
      </div>

      <div
        role="tablist"
        aria-label="Filter claims"
        className="flex flex-wrap gap-2 border-b border-border pb-3"
      >
        {CLAIM_TABS.map((tab, index) => {
          const isSelected = filter === tab.id
          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[tab.id] = el
              }}
              id={`claims-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-controls="claims-tabpanel"
              tabIndex={isSelected ? 0 : -1}
              onClick={() => setFilter(tab.id)}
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
        id="claims-tabpanel"
        role="tabpanel"
        aria-labelledby={`claims-tab-${filter}`}
        className="space-y-5"
      >

      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <Button variant="outline" size="sm" onClick={loadClaims}>
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            Retry
          </Button>
        </div>
      ) : null}

      {actionError ? (
        <div
          role="alert"
          className="rounded-xl border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{actionError}</span>
        </div>
      ) : null}

      {loading ? (
        <div role="status" aria-live="polite" className="space-y-4">
          <span className="sr-only">Loading claims...</span>
          {[1, 2].map((item) => (
            <div
              key={item}
              className="rounded-2xl border border-border bg-surface p-6 space-y-4 animate-pulse"
            >
              <div className="h-5 w-48 rounded bg-surface-muted" />
              <div className="h-6 w-72 rounded bg-surface-muted" />
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[1, 2, 3, 4].map((step) => (
                  <div key={step} className="h-9 rounded-lg bg-surface-muted" />
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : filteredClaims.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title="No claims in this view"
          description={
            filter === 'all'
              ? 'You have not submitted or received any ownership claims yet.'
              : `No ${filter} claims found.`
          }
          action={
            <Button to="/explore" variant="primary">
              Explore reported items
            </Button>
          }
        />
      ) : (
        <div className="space-y-5">
          {filteredClaims.map((claim) => {
            const badgeProps = getStatusBadgeProps(claim.status)
            const isOwnerReviewer =
              user?.uid && claim.ownerOrFinderUid === user.uid
            const isBusy = updatingClaimId === claim.id

            const isHighlighted = Boolean(requestedClaimId && claim.id === requestedClaimId)

            return (
              <article
                key={claim.id}
                className={`rounded-2xl border bg-surface p-6 shadow-sm space-y-5 ${
                  isHighlighted
                    ? 'border-primary ring-2 ring-primary/25'
                    : 'border-border'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        tone={
                          claim.direction === 'submitted' ? 'secondary' : 'neutral'
                        }
                      >
                        {claim.direction === 'submitted'
                          ? 'Submitted claim'
                          : 'Received claim'}
                      </Badge>
                      <Badge tone={badgeProps.tone} icon={badgeProps.icon}>
                        {claim.statusLabel}
                      </Badge>
                      {claim.flaggedForReview ? (
                        <Badge tone="danger" icon={Flag}>
                          Flagged for review
                        </Badge>
                      ) : null}
                    </div>

                    <h2 className="text-lg font-bold text-text">
                      <Link
                        to={`/item/${claim.itemId}`}
                        className="hover:text-primary-text transition-colors"
                      >
                        {claim.itemTitle}
                      </Link>
                    </h2>

                    <p className="text-xs text-text-subtle">
                      Participant: {claim.otherPartyAlias} &middot;{' '}
                      {formatTimestamp(claim.createdAt)}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2 shrink-0">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setSelectedClaim(claim)}
                    >
                      Claim details
                    </Button>
                    <Button
                      to={`/messages?claim=${claim.id}`}
                      variant="primary"
                      size="sm"
                    >
                      <MessageSquare className="w-4 h-4" aria-hidden="true" />
                      Open messages
                    </Button>
                  </div>
                </div>

                {isOwnerReviewer &&
                (claim.status === 'pending' || claim.status === 'verified') ? (
                  <div className="rounded-xl border border-border bg-bg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <p className="text-xs font-semibold uppercase tracking-wider text-text-subtle">
                        Reviewer Actions
                      </p>
                      <p className="text-xs text-text-muted">
                        {claim.status === 'pending'
                          ? 'Review the claimant’s private verification response and confirm or reject ownership.'
                          : 'Once you have handed off the item, mark this claim as returned.'}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2 shrink-0">
                      {claim.status === 'pending' ? (
                        <>
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={isBusy}
                            onClick={() => {
                              setFlagReason('')
                              setFlaggingClaim(claim)
                            }}
                          >
                            <Flag className="w-4 h-4 text-danger" aria-hidden="true" />
                            Flag suspicious
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={isBusy}
                            onClick={() =>
                              handleStatusChange(claim, 'rejected', 2)
                            }
                          >
                            <XCircle className="w-4 h-4" aria-hidden="true" />
                            Reject
                          </Button>
                          <Button
                            variant="primary"
                            size="sm"
                            disabled={isBusy}
                            onClick={() =>
                              handleStatusChange(claim, 'verified', 3)
                            }
                          >
                            <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                            Verify ownership
                          </Button>
                        </>
                      ) : (
                        <Button
                          variant="primary"
                          size="sm"
                          disabled={isBusy}
                          onClick={() =>
                            handleStatusChange(claim, 'returned', 4)
                          }
                        >
                          <PackageCheck className="w-4 h-4" aria-hidden="true" />
                          Mark returned
                        </Button>
                      )}
                    </div>
                  </div>
                ) : null}

                {/* Recovery Progress */}
                <div className="space-y-2 pt-2 border-t border-border">
                  <p className="text-xs font-semibold uppercase tracking-wider text-text-subtle">
                    Recovery progress
                  </p>
                  <ol className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(claim.recoverySteps || RECOVERY_STEPS).map(
                      (stepLabel, index) => {
                        const stepNum = index + 1
                        const completed = stepNum <= claim.recoveryStep
                        return (
                          <li
                            key={stepLabel}
                            className={`rounded-lg border px-3 py-2 text-xs font-medium flex items-center gap-2 ${
                              completed
                                ? 'border-success/30 bg-success-soft text-success'
                                : 'border-border bg-bg text-text-subtle'
                            }`}
                          >
                            <span className="font-bold">{stepNum}.</span>
                            <span className="truncate">{stepLabel}</span>
                          </li>
                        )
                      },
                    )}
                  </ol>
                </div>
              </article>
            )
          })}
        </div>
      )}
      </div>

      <Modal
        isOpen={Boolean(selectedClaim)}
        onClose={() => setSelectedClaim(null)}
        title="Claim Details"
      >
        {selectedClaim ? (
          <div className="space-y-4 text-sm text-text-muted">
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-text-subtle">
                Item
              </p>
              <p className="font-bold text-text">{selectedClaim.itemTitle}</p>
            </div>

            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-text-subtle">
                Status &amp; Participant
              </p>
              <p className="text-text font-medium">
                {selectedClaim.statusLabel} &middot; {selectedClaim.otherPartyAlias}
              </p>
            </div>

            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-text-subtle">
                Private verification response
              </p>
              <p className="rounded-xl border border-border bg-bg p-3.5 text-text whitespace-pre-wrap">
                {selectedClaim.verificationResponse ||
                  'No verification details provided.'}
              </p>
            </div>

            <div className="pt-2 flex flex-wrap justify-end gap-2">
              <Button variant="outline" onClick={() => setSelectedClaim(null)}>
                Close
              </Button>
              {user?.uid &&
              selectedClaim.ownerOrFinderUid === user.uid &&
              selectedClaim.status === 'pending' ? (
                <>
                  <Button
                    variant="outline"
                    disabled={updatingClaimId === selectedClaim.id}
                    onClick={() =>
                      handleStatusChange(selectedClaim, 'rejected', 2)
                    }
                  >
                    Reject
                  </Button>
                  <Button
                    variant="primary"
                    disabled={updatingClaimId === selectedClaim.id}
                    onClick={() =>
                      handleStatusChange(selectedClaim, 'verified', 3)
                    }
                  >
                    Verify ownership
                  </Button>
                </>
              ) : null}
              <Button
                to={`/messages?claim=${selectedClaim.id}`}
                variant="primary"
                onClick={() => setSelectedClaim(null)}
              >
                Go to claim chat
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        isOpen={Boolean(flaggingClaim)}
        onClose={() => {
          if (!updatingClaimId) setFlaggingClaim(null)
        }}
        title="Flag Suspicious Claim"
      >
        <form onSubmit={handleFlagSubmit} className="space-y-4 text-sm">
          <p className="text-text-muted leading-relaxed">
            Flagging rejects the claim and records the reason for campus lost &amp; found
            moderation review.
          </p>
          <div className="space-y-1.5">
            <label htmlFor="flag-reason" className="block text-sm font-medium text-text">
              Reason for flagging{' '}
              <span className="text-danger" aria-hidden="true">
                *
              </span>
            </label>
            <textarea
              id="flag-reason"
              rows={3}
              required
              minLength={5}
              maxLength={300}
              value={flagReason}
              onChange={(e) => setFlagReason(e.target.value)}
              placeholder="e.g., Verification details do not match, requesting off-platform payment, or repeated spam claims."
              className="w-full rounded-lg border border-border-strong bg-surface px-3.5 py-2 text-sm text-text placeholder:text-text-subtle"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setFlaggingClaim(null)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={Boolean(updatingClaimId) || flagReason.trim().length < 5}
            >
              Submit flag
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
