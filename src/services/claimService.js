import {
  addDoc,
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore'
import { db, ensureFirestoreReady } from '../lib/firebase'
import { toMillis } from '../utils/dateUtils'

export const RECOVERY_STEPS = [
  'Claim submitted',
  'Ownership check',
  'Handoff scheduled',
  'Returned',
]

export const CLAIM_STATUS_LABELS = {
  pending: 'Pending verification',
  verified: 'Verified',
  rejected: 'Rejected',
  returned: 'Returned',
}

function normalizeClaimDoc(docSnap, direction) {
  const data = docSnap.data() || {}
  const otherPartyAlias =
    direction === 'submitted'
      ? data.ownerOrFinderName || 'Item Reporter'
      : data.claimantName || 'Claimant'

  return {
    id: docSnap.id,
    ...data,
    direction,
    otherPartyAlias,
    statusLabel: CLAIM_STATUS_LABELS[data.status] || data.status || 'Pending verification',
    recoveryStep: typeof data.recoveryStep === 'number' ? data.recoveryStep : 1,
    recoverySteps: RECOVERY_STEPS,
    createdAtMs: toMillis(data.createdAt) ?? 0,
  }
}

export const MAX_REJECTED_CLAIM_ATTEMPTS = 2
export const REJECTED_CLAIM_COOLDOWN_MS = 15 * 60 * 1000 // 15 minutes
export const MAX_ACTIVE_CLAIMS_PER_USER = 5

export async function fetchUserClaimForItem(itemId, uid) {
  ensureFirestoreReady()
  if (!itemId || !uid) return null

  const existingQuery = query(
    collection(db, 'claims'),
    where('claimantUid', '==', uid),
    where('itemId', '==', itemId),
    limit(10),
  )
  const snap = await getDocs(existingQuery)
  const claims = snap.docs
    .map((d) => normalizeClaimDoc(d, 'submitted'))
    .sort((a, b) => b.createdAtMs - a.createdAtMs)

  return (
    claims.find((c) => c.status === 'pending' || c.status === 'verified') || null
  )
}

async function getClaimAttemptPolicyStatus(itemId, uid) {
  const existingQuery = query(
    collection(db, 'claims'),
    where('claimantUid', '==', uid),
    where('itemId', '==', itemId),
    limit(10),
  )
  const activeUserQuery = query(
    collection(db, 'claims'),
    where('claimantUid', '==', uid),
    limit(20),
  )

  const [itemClaimsSnap, userClaimsSnap] = await Promise.all([
    getDocs(existingQuery),
    getDocs(activeUserQuery),
  ])

  const itemClaims = itemClaimsSnap.docs
    .map((d) => normalizeClaimDoc(d, 'submitted'))
    .sort((a, b) => b.createdAtMs - a.createdAtMs)

  const activeClaim = itemClaims.find(
    (c) => c.status === 'pending' || c.status === 'verified',
  )
  if (activeClaim) {
    throw new Error('You already have an active claim on this item.')
  }

  const rejectedClaims = itemClaims.filter((c) => c.status === 'rejected')
  if (rejectedClaims.length >= MAX_REJECTED_CLAIM_ATTEMPTS) {
    throw new Error(
      'Maximum verification attempts reached for this item. Please contact campus lost & found staff.',
    )
  }

  if (rejectedClaims.length > 0) {
    const latestRejectedMs =
      toMillis(rejectedClaims[0].updatedAt) || rejectedClaims[0].createdAtMs
    const elapsed = Date.now() - latestRejectedMs
    if (latestRejectedMs > 0 && elapsed < REJECTED_CLAIM_COOLDOWN_MS) {
      const waitMins = Math.max(
        1,
        Math.ceil((REJECTED_CLAIM_COOLDOWN_MS - elapsed) / 60000),
      )
      throw new Error(
        `Please wait ${waitMins} minute${waitMins === 1 ? '' : 's'} before submitting another verification attempt for this item.`,
      )
    }
  }

  const totalPendingUserClaims = userClaimsSnap.docs.filter(
    (d) => d.data()?.status === 'pending',
  ).length
  if (totalPendingUserClaims >= MAX_ACTIVE_CLAIMS_PER_USER) {
    throw new Error(
      `You have reached the limit of ${MAX_ACTIVE_CLAIMS_PER_USER} simultaneous pending claims.`,
    )
  }

  return rejectedClaims.length + 1
}

export async function submitClaim({
  item,
  claimantUid,
  claimantName,
  verificationResponse,
}) {
  ensureFirestoreReady()

  if (!item?.id || !item?.reporterUid) {
    throw new Error('This item report is missing required reporter information.')
  }
  if (!claimantUid) {
    throw new Error('You must be signed in to submit an ownership claim.')
  }
  if (item.status === 'resolved') {
    throw new Error('This item has already been marked as resolved.')
  }
  if (claimantUid === item.reporterUid) {
    throw new Error('You cannot submit a claim on your own item report.')
  }

  const attemptNumber = await getClaimAttemptPolicyStatus(item.id, claimantUid)

  const trimmedResponse = (verificationResponse || '').trim()
  if (!trimmedResponse) {
    throw new Error('Please provide ownership verification details.')
  }

  const safeClaimantName = (claimantName || '').trim() || 'Claimant'
  const safeOwnerName = (item.reporterAlias || '').trim() || 'Item Reporter'
  const itemTitle = item.title || 'Reported item'

  const claimRef = await addDoc(collection(db, 'claims'), {
    itemId: item.id,
    itemTitle,
    claimantUid,
    claimantName: safeClaimantName,
    ownerOrFinderUid: item.reporterUid,
    ownerOrFinderName: safeOwnerName,
    status: 'pending',
    recoveryStep: 1,
    attemptNumber,
    flaggedForReview: false,
    verificationResponse: trimmedResponse,
    conversationId: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })

  const conversationRef = await addDoc(collection(db, 'conversations'), {
    claimId: claimRef.id,
    itemId: item.id,
    itemTitle,
    participantUids: [claimantUid, item.reporterUid],
    participantNames: {
      [claimantUid]: safeClaimantName,
      [item.reporterUid]: safeOwnerName,
    },
    status: CLAIM_STATUS_LABELS.pending,
    lastMessageText: '',
    lastMessageAt: serverTimestamp(),
    createdAt: serverTimestamp(),
  })

  await updateDoc(doc(db, 'claims', claimRef.id), {
    conversationId: conversationRef.id,
  })

  await addDoc(collection(db, 'notifications'), {
    recipientUid: item.reporterUid,
    type: 'claim',
    title: `New claim on ${itemTitle}`,
    body: `${safeClaimantName} submitted an ownership claim for your review.`,
    relatedId: claimRef.id,
    read: false,
    createdAt: serverTimestamp(),
  })

  return {
    claimId: claimRef.id,
    conversationId: conversationRef.id,
  }
}

export async function fetchUserClaims(uid) {
  ensureFirestoreReady()

  if (!uid) {
    return { submitted: [], received: [], all: [] }
  }

  const claimsCollection = collection(db, 'claims')
  const submittedQuery = query(
    claimsCollection,
    where('claimantUid', '==', uid),
    orderBy('createdAt', 'desc'),
    limit(50),
  )
  const receivedQuery = query(
    claimsCollection,
    where('ownerOrFinderUid', '==', uid),
    orderBy('createdAt', 'desc'),
    limit(50),
  )

  const [submittedSnap, receivedSnap] = await Promise.all([
    getDocs(submittedQuery),
    getDocs(receivedQuery),
  ])

  const submitted = submittedSnap.docs.map((d) => normalizeClaimDoc(d, 'submitted'))
  const received = receivedSnap.docs.map((d) => normalizeClaimDoc(d, 'received'))
  const all = [...submitted, ...received].sort((a, b) => b.createdAtMs - a.createdAtMs)

  return { submitted, received, all }
}

export async function updateClaimStatus(
  claimId,
  { status, recoveryStep, conversationId, recipientUid, itemId, itemTitle } = {},
) {
  ensureFirestoreReady()

  if (!claimId) {
    throw new Error('Claim ID is required.')
  }

  const updates = {
    updatedAt: serverTimestamp(),
  }
  if (status !== undefined) {
    updates.status = status
  }
  if (recoveryStep !== undefined) {
    updates.recoveryStep = recoveryStep
  }

  await updateDoc(doc(db, 'claims', claimId), updates)

  if (status === 'returned' && itemId) {
    try {
      await updateDoc(doc(db, 'items', itemId), {
        status: 'resolved',
        updatedAt: serverTimestamp(),
      })
    } catch {
      // Non-fatal if item status cannot be updated
    }

    // Close any competing pending claims on the same item and notify those claimants
    try {
      const competingSnap = await getDocs(
        query(
          collection(db, 'claims'),
          where('itemId', '==', itemId),
          limit(25),
        ),
      )
      for (const compDoc of competingSnap.docs) {
        const compData = compDoc.data() || {}
        if (compDoc.id === claimId || compData.status !== 'pending') continue
        await updateDoc(compDoc.ref, {
          status: 'rejected',
          recoveryStep: 2,
          updatedAt: serverTimestamp(),
        })
        if (compData.claimantUid) {
          await addDoc(collection(db, 'notifications'), {
            recipientUid: compData.claimantUid,
            type: 'claim',
            title: 'Item returned to verified owner',
            body: itemTitle
              ? `Another claim for "${itemTitle}" was completed and the item is now marked returned.`
              : 'This item has been returned to its verified owner.',
            relatedId: compDoc.id,
            read: false,
            createdAt: serverTimestamp(),
          })
        }
      }
    } catch {
      // Non-fatal if competing claims query requires an index or fails
    }
  }

  if (conversationId && status) {
    try {
      await updateDoc(doc(db, 'conversations', conversationId), {
        status: CLAIM_STATUS_LABELS[status] || status,
      })
    } catch {
      // Non-fatal if conversation cannot be updated separately
    }
  }

  if (recipientUid && status) {
    try {
      const statusLabel = CLAIM_STATUS_LABELS[status] || status
      await addDoc(collection(db, 'notifications'), {
        recipientUid,
        type: 'claim',
        title: `Claim ${statusLabel.toLowerCase()}`,
        body: itemTitle
          ? `Your claim for "${itemTitle}" is now ${statusLabel.toLowerCase()}.`
          : `Claim status updated to ${statusLabel.toLowerCase()}.`,
        relatedId: claimId,
        read: false,
        createdAt: serverTimestamp(),
      })
    } catch {
      // Non-fatal notification failure
    }
  }
}

export async function flagSuspiciousClaim(claimId, reason) {
  ensureFirestoreReady()
  if (!claimId) {
    throw new Error('Claim ID is required.')
  }
  const trimmedReason = String(reason || '').trim()
  if (trimmedReason.length < 5) {
    throw new Error('Please provide a brief reason for flagging this claim.')
  }
  await updateDoc(doc(db, 'claims', claimId), {
    flaggedForReview: true,
    flagReason: trimmedReason.slice(0, 300),
    status: 'rejected',
    recoveryStep: 2,
    updatedAt: serverTimestamp(),
  })
}
