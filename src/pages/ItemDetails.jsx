import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  EyeOff,
  HelpCircle,
  Lock,
  LogIn,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Tag,
  UserCheck,
} from 'lucide-react'
import { Badge } from '../components/common/Badge'
import { Button } from '../components/common/Button'
import { EmptyState } from '../components/common/EmptyState'
import { Modal } from '../components/common/Modal'
import { useAuth } from '../contexts/authContext'
import { fetchUserClaimForItem, submitClaim } from '../services/claimService'
import { fetchItemById, findCandidateMatches, makeFallbackImage } from '../services/itemService'

export function ItemDetails() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user, profile, isAuthenticated } = useAuth()

  const [reloadCount, setReloadCount] = useState(0)
  const [loadedState, setLoadedState] = useState({
    key: null,
    item: null,
    error: '',
  })
  const [matchesState, setMatchesState] = useState({
    itemId: null,
    items: [],
    loading: false,
    error: '',
  })

  const [claimModalOpen, setClaimModalOpen] = useState(false)
  const [verificationResponse, setVerificationResponse] = useState('')
  const [claimError, setClaimError] = useState('')
  const [submittingClaim, setSubmittingClaim] = useState(false)
  const [existingClaimState, setExistingClaimState] = useState({
    key: null,
    claim: null,
  })

  const currentKey = `${id}:${user?.uid || 'anon'}:${reloadCount}`
  const loading = loadedState.key !== currentKey
  const item = loadedState.key === currentKey ? loadedState.item : null
  const loadError = loadedState.key === currentKey ? loadedState.error : ''

  useEffect(() => {
    let cancelled = false

    fetchItemById(id, user?.uid || null)
      .then((found) => {
        if (!cancelled) {
          setLoadedState({ key: currentKey, item: found, error: '' })
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadedState({
            key: currentKey,
            item: null,
            error: err?.message || 'Unable to load item details right now.',
          })
        }
      })

    return () => {
      cancelled = true
    }
  }, [currentKey, id, user?.uid])

  useEffect(() => {
    if (!item?.id) return undefined
    let cancelled = false

    findCandidateMatches(item)
      .then((results) => {
        if (!cancelled) {
          setMatchesState({
            itemId: item.id,
            items: results,
            loading: false,
            error: '',
          })
        }
      })
      .catch(() => {
        if (!cancelled) {
          setMatchesState({
            itemId: item.id,
            items: [],
            loading: false,
            error: 'Could not check candidate matches right now.',
          })
        }
      })

    return () => {
      cancelled = true
    }
  }, [item])

  const matchesLoading = Boolean(item?.id) && matchesState.itemId !== item.id
  const candidateMatches =
    item?.id && matchesState.itemId === item.id ? matchesState.items : []
  const matchesError =
    item?.id && matchesState.itemId === item.id ? matchesState.error : ''

  const claimLookupKey =
    item?.id && user?.uid && item.reporterUid !== user.uid
      ? `${item.id}:${user.uid}`
      : null

  useEffect(() => {
    if (!claimLookupKey || !item?.id || !user?.uid) return undefined
    let cancelled = false

    fetchUserClaimForItem(item.id, user.uid)
      .then((claim) => {
        if (!cancelled) {
          setExistingClaimState({ key: claimLookupKey, claim })
        }
      })
      .catch(() => {
        if (!cancelled) {
          setExistingClaimState({ key: claimLookupKey, claim: null })
        }
      })

    return () => {
      cancelled = true
    }
  }, [claimLookupKey, item?.id, user?.uid])

  const existingClaim =
    claimLookupKey && existingClaimState.key === claimLookupKey
      ? existingClaimState.claim
      : null

  function handleOpenClaimModal() {
    setClaimError('')
    setVerificationResponse('')
    setClaimModalOpen(true)
  }

  async function handleClaimSubmit(event) {
    event.preventDefault()
    if (!item || !user?.uid) return

    const trimmedResponse = verificationResponse.trim()
    if (trimmedResponse.length < 10) {
      setClaimError(
        'Please provide at least 10 characters describing identifying details or proof.',
      )
      return
    }
    if (trimmedResponse.length > 1000) {
      setClaimError('Verification response must be 1000 characters or fewer.')
      return
    }

    setSubmittingClaim(true)
    setClaimError('')

    try {
      const claimantName =
        profile?.displayName?.trim() ||
        user.displayName?.trim() ||
        user.email?.split('@')[0] ||
        'Campus Member'

      const result = await submitClaim({
        item,
        claimantUid: user.uid,
        claimantName,
        verificationResponse: trimmedResponse,
      })

      setClaimModalOpen(false)
      navigate(`/messages?claim=${result.claimId}`)
    } catch (err) {
      setClaimError(
        err?.message || 'Unable to submit your claim right now. Please try again.',
      )
    } finally {
      setSubmittingClaim(false)
    }
  }

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div
          role="status"
          aria-live="polite"
          className="rounded-2xl border border-border bg-surface p-8 animate-pulse space-y-6"
        >
          <span className="sr-only">Loading item details...</span>
          <div className="h-6 w-32 rounded bg-surface-muted" />
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-6 aspect-16/10 rounded-xl bg-surface-muted" />
            <div className="lg:col-span-6 space-y-4">
              <div className="h-8 w-3/4 rounded bg-surface-muted" />
              <div className="h-4 w-full rounded bg-surface-muted" />
              <div className="h-4 w-2/3 rounded bg-surface-muted" />
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (loadError) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div
          role="alert"
          className="rounded-2xl border border-danger/30 bg-danger-soft/60 p-8 text-center space-y-4"
        >
          <div className="w-11 h-11 rounded-xl bg-danger/10 text-danger flex items-center justify-center mx-auto">
            <AlertCircle className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h1 className="text-xl font-bold text-text">Unable to load report</h1>
            <p className="text-sm text-text-muted">{loadError}</p>
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            <Button
              variant="primary"
              size="sm"
              onClick={() => setReloadCount((c) => c + 1)}
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              Retry
            </Button>
            <Button to="/explore" variant="outline" size="sm">
              Back to Explore
            </Button>
          </div>
        </div>
      </div>
    )
  }

  if (!item) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <EmptyState
          title="Item report not found"
          description="We could not find an item report matching that ID. It may have been removed or the link is invalid."
          action={
            <Button to="/explore" variant="primary">
              Back to Explore
            </Button>
          }
        />
      </div>
    )
  }

  const isLost = item.status === 'lost'
  const isResolved = item.status === 'resolved'
  const isOwnReport = Boolean(user?.uid && item.reporterUid === user.uid)

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
      <div>
        <Button to="/explore" variant="ghost" size="sm">
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back to Explore
        </Button>
      </div>

      {/* Public Item Information */}
      <section
        aria-labelledby="public-item-heading"
        className="rounded-2xl border border-border bg-surface p-6 sm:p-8 shadow-sm space-y-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-border">
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              tone={isResolved ? 'neutral' : isLost ? 'warning' : 'success'}
              icon={isLost ? HelpCircle : CheckCircle2}
            >
              {isResolved
                ? 'Resolved'
                : isLost
                  ? 'Lost Report'
                  : 'Found Report'}
            </Badge>
            <Badge tone="neutral" icon={Tag}>
              {item.category}
            </Badge>
            {isOwnReport ? <Badge tone="primary">Your report</Badge> : null}
          </div>
          <span className="text-xs font-medium text-text-subtle">
            Public Listing &middot; {item.id.slice(0, 10).toUpperCase()}
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-6 rounded-xl border border-border bg-surface-muted overflow-hidden">
            <img
              src={item.image}
              alt={item.imageAlt}
              onError={(e) => {
                e.currentTarget.onerror = null
                e.currentTarget.src = makeFallbackImage(item.category, item.status)
              }}
              className="w-full h-auto object-cover"
            />
          </div>

          <div className="lg:col-span-6 space-y-5">
            <h1
              id="public-item-heading"
              className="text-2xl sm:text-3xl font-extrabold tracking-tight text-text leading-tight"
            >
              {item.title}
            </h1>

            <p className="text-sm sm:text-base text-text-muted leading-relaxed">
              {item.fullDescription}
            </p>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-border text-sm">
              <div className="space-y-1">
                <dt className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-text-subtle">
                  <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                  Location
                </dt>
                <dd className="font-medium text-text">{item.location}</dd>
                {item.locationDetail ? (
                  <dd className="text-xs text-text-muted">{item.locationDetail}</dd>
                ) : null}
              </div>

              <div className="space-y-1">
                <dt className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-text-subtle">
                  <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                  Reported
                </dt>
                <dd className="font-medium text-text">{item.reportedAtLabel}</dd>
              </div>

              <div className="space-y-1 sm:col-span-2">
                <dt className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-text-subtle">
                  <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  Report source
                </dt>
                <dd className="font-medium text-text">
                  {item.reporterAlias}{' '}
                  <span className="text-xs font-normal text-text-subtle">
                    (direct contact details withheld)
                  </span>
                </dd>
              </div>
            </dl>

            <div className="pt-2 flex flex-col sm:flex-row gap-3">
              {isOwnReport ? (
                <Button to="/claims" variant="primary" size="lg" className="flex-1">
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  Review claims on your reports
                </Button>
              ) : existingClaim ? (
                <>
                  <Button
                    to={`/messages?claim=${existingClaim.id}`}
                    variant="primary"
                    size="lg"
                    className="flex-1"
                  >
                    <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                    Open claim chat
                  </Button>
                  <Button
                    to={`/claims?claim=${existingClaim.id}`}
                    variant="outline"
                    size="lg"
                  >
                    View your active claim
                  </Button>
                </>
              ) : isResolved ? (
                <Button variant="outline" size="lg" disabled className="flex-1">
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  Item marked resolved
                </Button>
              ) : (
                <Button
                  variant="primary"
                  size="lg"
                  onClick={handleOpenClaimModal}
                  className="flex-1"
                >
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  {isLost ? 'I found this item' : 'Submit ownership claim'}
                </Button>
              )}
              <Button to="/report" variant="outline" size="lg">
                File a related report
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Private Verification Separation */}
      <section
        aria-labelledby="private-verification-heading"
        className="rounded-2xl border border-border bg-surface-muted/60 p-6 sm:p-7 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Lock className="w-5 h-5 text-primary-text" aria-hidden="true" />
            <h2 id="private-verification-heading" className="text-lg font-bold text-text">
              Private Verification Information
            </h2>
          </div>
          <Badge tone="primary" icon={EyeOff}>
            Protected from public view
          </Badge>
        </div>

        <p className="text-sm text-text-muted leading-relaxed">
          To prevent fraudulent claims, specific identifying evidence (such as serial
          numbers, card details, or personal contact info) is never displayed on public
          listings.
        </p>

        {isOwnReport ? (
          <div className="rounded-xl border border-border bg-surface p-4 text-sm text-text-muted space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary-text">
              Visible only to you (report creator)
            </p>
            {item.privateHint ? (
              <p className="text-text">{item.privateHint}</p>
            ) : (
              <p>No private verification hint was attached to this report.</p>
            )}
          </div>
        ) : (
          <div className="rounded-xl border border-border bg-surface p-4 text-sm text-text-muted flex items-start gap-2.5">
            <Lock className="w-4 h-4 text-primary-text shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <strong className="text-text font-semibold">
                {item.hasPrivateVerification
                  ? 'Private verification hint stored:'
                  : 'Private claim verification:'}
              </strong>{' '}
              {item.hasPrivateVerification
                ? 'The reporter attached a protected verification hint that is hidden from public view. Submit identifying proof in your claim for the reporter to review.'
                : 'Submit specific identifying details in your ownership claim so the reporter can verify the match privately.'}
            </div>
          </div>
        )}
      </section>

      {/* Candidate Matches */}
      <section
        aria-labelledby="potential-matches-heading"
        className="rounded-2xl border border-border bg-surface p-6 sm:p-7 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-secondary-text" aria-hidden="true" />
            <h2 id="potential-matches-heading" className="text-lg font-bold text-text">
              Potential Matches
            </h2>
          </div>
          <Badge tone="secondary">Automated candidate matching</Badge>
        </div>

        {matchesLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 animate-pulse">
            <div className="h-28 rounded-xl bg-surface-muted" />
            <div className="h-28 rounded-xl bg-surface-muted" />
          </div>
        ) : matchesError ? (
          <p className="text-sm text-text-muted">{matchesError}</p>
        ) : candidateMatches.length > 0 ? (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {candidateMatches.map((match) => (
                <Link
                  key={match.id}
                  to={`/item/${match.id}`}
                  className="block rounded-xl border border-border bg-bg p-4 hover:border-primary transition-colors space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Badge tone={match.status === 'lost' ? 'warning' : 'success'}>
                        {match.status === 'lost' ? 'Lost' : 'Found'}
                      </Badge>
                      {match.signalStrength ? (
                        <Badge tone="secondary">{match.signalStrength}</Badge>
                      ) : null}
                    </div>
                    <span className="text-xs text-text-subtle">{match.location}</span>
                  </div>
                  <h3 className="text-base font-bold text-text">{match.title}</h3>
                  {match.reasons?.length > 0 ? (
                    <ul className="flex flex-wrap gap-1.5" aria-label="Matched signals">
                      {match.reasons.map((sig) => (
                        <li
                          key={sig}
                          className="text-[11px] px-2 py-0.5 rounded-md border border-border bg-surface text-text-muted"
                        >
                          {sig}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-text-muted leading-relaxed">
                      {match.reason}
                    </p>
                  )}
                </Link>
              ))}
            </div>
            <p className="text-xs text-text-subtle">
              Match signals reflect shared attributes (category, location, keywords, and
              timing) to help discovery—they do not prove ownership.
            </p>
          </div>
        ) : (
          <p className="text-sm text-text-muted">
            No matching opposite-status reports were found yet. Check back as new reports
            are submitted.
          </p>
        )}
      </section>

      {/* Real Ownership Claim Modal */}
      <Modal
        isOpen={claimModalOpen}
        onClose={() => {
          if (!submittingClaim) setClaimModalOpen(false)
        }}
        title={isLost ? 'Report Found Match' : 'Submit Ownership Claim'}
      >
        {!isAuthenticated ? (
          <div className="space-y-4 text-sm text-text-muted leading-relaxed">
            <div className="rounded-xl border border-border bg-surface-muted/60 p-4 flex items-start gap-3">
              <LogIn className="w-5 h-5 text-primary-text shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-semibold text-text">Sign in required</p>
                <p>
                  To prevent spam and keep verification private, please sign in or create an
                  account before submitting a claim and opening claim-linked messaging.
                </p>
              </div>
            </div>
            <div className="pt-2 flex flex-wrap justify-end gap-2.5">
              <Button variant="outline" onClick={() => setClaimModalOpen(false)}>
                Close
              </Button>
              <Button
                to={`/signup?redirect=${encodeURIComponent(`/item/${item.id}`)}`}
                variant="outline"
                onClick={() => setClaimModalOpen(false)}
              >
                Create account
              </Button>
              <Button
                to={`/login?redirect=${encodeURIComponent(`/item/${item.id}`)}`}
                variant="primary"
                onClick={() => setClaimModalOpen(false)}
              >
                Sign in
              </Button>
            </div>
          </div>
        ) : isOwnReport ? (
          <div className="space-y-4 text-sm text-text-muted">
            <p>You cannot submit an ownership claim on your own report.</p>
            <div className="flex justify-end">
              <Button variant="outline" onClick={() => setClaimModalOpen(false)}>
                Close
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleClaimSubmit} className="space-y-4 text-sm">
            <p className="text-text-muted leading-relaxed">
              Your verification details are shared privately with{' '}
              <strong className="text-text">{item.reporterAlias}</strong> and open a
              claim-linked conversation.
            </p>

            <div className="space-y-1.5">
              <label
                htmlFor="verification-response"
                className="block text-sm font-medium text-text"
              >
                {isLost
                  ? 'Where did you find it & identifying details'
                  : 'Private ownership verification details'}{' '}
                <span className="text-danger" aria-hidden="true">
                  *
                </span>
              </label>
              <textarea
                id="verification-response"
                rows={4}
                required
                aria-invalid={Boolean(claimError)}
                aria-describedby={
                  claimError
                    ? 'verification-response-error verification-response-hint'
                    : 'verification-response-hint'
                }
                value={verificationResponse}
                onChange={(e) => setVerificationResponse(e.target.value)}
                placeholder={
                  isLost
                    ? 'Describe where and when you found this item and any distinguishing marks so the owner can confirm.'
                    : 'Describe unique details only the owner would know (e.g., contents, sticker, engraving, serial suffix, or lock-screen wallpaper).'
                }
                disabled={submittingClaim}
                className="w-full rounded-lg border border-border-strong bg-surface px-3.5 py-2.5 text-sm text-text placeholder:text-text-subtle focus-visible:outline-primary"
              />
              <p id="verification-response-hint" className="text-xs text-text-subtle">
                Minimum 10 characters. Keep sensitive details concise and accurate.
              </p>
            </div>

            {claimError ? (
              <div
                id="verification-response-error"
                role="alert"
                className="rounded-lg border border-danger/30 bg-danger-soft/60 px-3.5 py-2.5 text-xs font-medium text-danger"
              >
                {claimError}
              </div>
            ) : null}

            <div className="pt-2 flex flex-wrap justify-end gap-2.5">
              <Button
                type="button"
                variant="outline"
                disabled={submittingClaim}
                onClick={() => setClaimModalOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={submittingClaim}>
                {submittingClaim ? 'Submitting claim...' : 'Submit claim'}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  )
}
