import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore'
import { db, firebaseConfigError, isFirebaseConfigured } from '../lib/firebase'
import { fetchUserClaims } from './claimService'

function ensureFirestoreReady() {
  if (!isFirebaseConfigured || !db) {
    throw new Error(firebaseConfigError || 'Firebase Firestore is not configured.')
  }
}

export function toMillis(timestamp) {
  if (!timestamp) return 0
  if (typeof timestamp.toMillis === 'function') return timestamp.toMillis()
  if (typeof timestamp.toDate === 'function') return timestamp.toDate().getTime()
  const parsed = new Date(timestamp).getTime()
  return Number.isNaN(parsed) ? 0 : parsed
}

export function formatTimestamp(timestamp, fallback = 'Just now') {
  const ms = toMillis(timestamp)
  if (!ms) return fallback
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(ms))
}

function tokenize(text) {
  return (text || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length >= 3)
}

function computeCandidateMatches(myItems, publicItems, uid) {
  const candidates = []
  const seenPairs = new Set()

  for (const myItem of myItems) {
    if (myItem.status !== 'lost' && myItem.status !== 'found') continue
    const targetStatus = myItem.status === 'lost' ? 'found' : 'lost'
    const myTokens = new Set(tokenize(`${myItem.title} ${myItem.description}`))

    for (const other of publicItems) {
      if (other.id === myItem.id || other.reporterUid === uid) continue
      if (other.status !== targetStatus) continue
      if (other.category !== myItem.category) continue

      const lostItem = myItem.status === 'lost' ? myItem : other
      const foundItem = myItem.status === 'found' ? myItem : other
      const pairKey = `${lostItem.id}__${foundItem.id}`
      if (seenPairs.has(pairKey)) continue

      const otherTokens = tokenize(`${other.title} ${other.description}`)
      const sharedTokens = otherTokens.filter((token) => myTokens.has(token))
      const sameLocation =
        myItem.location && other.location && myItem.location === other.location

      if (!sameLocation && sharedTokens.length === 0) continue

      seenPairs.add(pairKey)
      const reasons = [`Same category (${myItem.category})`]
      if (sameLocation) reasons.push(`same location (${myItem.location})`)
      if (sharedTokens.length > 0) {
        reasons.push(`matching keywords (${sharedTokens.slice(0, 3).join(', ')})`)
      }

      candidates.push({
        id: `candidate-${pairKey}`,
        lostItemId: lostItem.id,
        lostTitle: lostItem.title,
        foundItemId: foundItem.id,
        foundTitle: foundItem.title,
        targetItemId: other.id,
        targetType: other.status,
        location: other.location || myItem.location || 'Campus',
        note: `Matched by ${reasons.join(' · ')}.`,
      })
    }
  }

  return candidates.slice(0, 6)
}

export async function fetchDashboardData(uid) {
  ensureFirestoreReady()

  if (!uid) {
    return {
      myLostReports: [],
      myFoundReports: [],
      potentialMatches: [],
      notifications: [],
      claims: [],
      recentActivity: [],
    }
  }

  const itemsCollection = collection(db, 'items')
  const notificationsCollection = collection(db, 'notifications')
  const matchesCollection = collection(db, 'matches')

  const myItemsQuery = query(
    itemsCollection,
    where('reporterUid', '==', uid),
    orderBy('createdAt', 'desc'),
  )
  const notificationsQuery = query(
    notificationsCollection,
    where('recipientUid', '==', uid),
    orderBy('createdAt', 'desc'),
  )

  const [myItemsSnap, notificationsSnap, claimsResult] = await Promise.all([
    getDocs(myItemsQuery),
    getDocs(notificationsQuery),
    fetchUserClaims(uid),
  ])

  const myItems = myItemsSnap.docs.map((docSnap) => ({
    id: docSnap.id,
    ...docSnap.data(),
  }))

  const myLostReports = myItems.filter((item) => item.status === 'lost')
  const myFoundReports = myItems.filter(
    (item) => item.status === 'found' || item.status === 'resolved',
  )

  const notifications = notificationsSnap.docs.map((docSnap) => ({
    id: docSnap.id,
    ...docSnap.data(),
  }))

  let storedMatches = []
  try {
    const [lostMatchesSnap, foundMatchesSnap] = await Promise.all([
      getDocs(query(matchesCollection, where('lostReporterUid', '==', uid))),
      getDocs(query(matchesCollection, where('foundReporterUid', '==', uid))),
    ])
    const matchMap = new Map()
    for (const snap of [lostMatchesSnap, foundMatchesSnap]) {
      for (const docSnap of snap.docs) {
        const data = docSnap.data()
        if (data.status === 'dismissed') continue
        matchMap.set(docSnap.id, {
          id: docSnap.id,
          lostItemId: data.lostItemId,
          lostTitle: data.lostTitle || 'Lost item',
          foundItemId: data.foundItemId,
          foundTitle: data.foundTitle || 'Found item',
          targetItemId:
            data.lostReporterUid === uid ? data.foundItemId : data.lostItemId,
          location: data.location || 'Campus',
          note: data.matchReason || 'Potential match identified.',
        })
      }
    }
    storedMatches = Array.from(matchMap.values())
  } catch {
    storedMatches = []
  }

  let candidateMatches = storedMatches
  if (candidateMatches.length === 0 && (myLostReports.length > 0 || myFoundReports.length > 0)) {
    try {
      const publicItemsSnap = await getDocs(
        query(itemsCollection, orderBy('createdAt', 'desc'), limit(40)),
      )
      const publicItems = publicItemsSnap.docs.map((docSnap) => ({
        id: docSnap.id,
        ...docSnap.data(),
      }))
      candidateMatches = computeCandidateMatches(myItems, publicItems, uid)
    } catch {
      candidateMatches = []
    }
  }

  const recentActivity = [
    ...myItems.map((item) => ({
      id: `item-${item.id}`,
      title: `Reported ${item.status} item: ${item.title}`,
      time: formatTimestamp(item.createdAt || item.reportedAt),
      ts: toMillis(item.createdAt || item.reportedAt),
    })),
    ...claimsResult.all.map((claim) => ({
      id: `claim-${claim.id}`,
      title:
        claim.direction === 'submitted'
          ? `Submitted claim for ${claim.itemTitle}`
          : `Received claim for ${claim.itemTitle}`,
      time: formatTimestamp(claim.createdAt),
      ts: claim.createdAtMs,
    })),
  ]
    .sort((a, b) => b.ts - a.ts)
    .slice(0, 6)

  return {
    myLostReports,
    myFoundReports,
    potentialMatches: candidateMatches,
    notifications,
    claims: claimsResult.all,
    recentActivity,
  }
}

export async function markNotificationRead(notificationId) {
  ensureFirestoreReady()
  if (!notificationId) return
  await updateDoc(doc(db, 'notifications', notificationId), {
    read: true,
  })
}

export async function markAllNotificationsRead(notificationIds = []) {
  ensureFirestoreReady()
  if (!notificationIds.length) return
  const batch = writeBatch(db)
  for (const id of notificationIds) {
    batch.update(doc(db, 'notifications', id), { read: true })
  }
  await batch.commit()
}

export async function clearUserNotifications(uid) {
  ensureFirestoreReady()
  if (!uid) return
  const snap = await getDocs(
    query(collection(db, 'notifications'), where('recipientUid', '==', uid)),
  )
  if (snap.empty) return
  const batch = writeBatch(db)
  for (const docSnap of snap.docs) {
    batch.delete(docSnap.ref)
  }
  await batch.commit()
}
