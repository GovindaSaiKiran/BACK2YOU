import {
  addDoc,
  collection,
  doc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore'
import { db, firebaseConfigError, isFirebaseConfigured } from '../lib/firebase'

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

function ensureFirestoreReady() {
  if (!isFirebaseConfigured || !db) {
    throw new Error(firebaseConfigError || 'Firebase Firestore is not configured.')
  }
}

function toMillis(timestamp) {
  if (!timestamp) return 0
  if (typeof timestamp.toMillis === 'function') return timestamp.toMillis()
  if (typeof timestamp.toDate === 'function') return timestamp.toDate().getTime()
  const parsed = new Date(timestamp).getTime()
  return Number.isNaN(parsed) ? 0 : parsed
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
    createdAtMs: toMillis(data.createdAt),
  }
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
  if (claimantUid === item.reporterUid) {
    throw new Error('You cannot submit a claim on your own item report.')
  }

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
  )
  const receivedQuery = query(
    claimsCollection,
    where('ownerOrFinderUid', '==', uid),
    orderBy('createdAt', 'desc'),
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
