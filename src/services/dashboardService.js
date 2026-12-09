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
import { db, ensureFirestoreReady } from '../lib/firebase'
import { formatTimestamp, toMillis } from '../utils/dateUtils'
import { scoreCandidateMatch } from '../utils/matching'
import { fetchUserClaims } from './claimService'

export { formatTimestamp, toMillis }

function computeCandidateMatches(myItems, publicItems, uid) {
  const candidates = []
  const seenPairs = new Set()

  for (const myItem of myItems) {
    if (myItem.status !== 'lost' && myItem.status !== 'found') continue

    for (const other of publicItems) {
      if (other.id === myItem.id || other.reporterUid === uid) continue
      const match = scoreCandidateMatch(myItem, other)
      if (!match) continue

      const lostItem = myItem.status === 'lost' ? myItem : other
      const foundItem = myItem.status === 'found' ? myItem : other
      const pairKey = `${lostItem.id}__${foundItem.id}`
      if (seenPairs.has(pairKey)) continue

      seenPairs.add(pairKey)
      candidates.push({
        id: `candidate-${pairKey}`,
        lostItemId: lostItem.id,
        lostTitle: lostItem.title,
        foundItemId: foundItem.id,
        foundTitle: foundItem.title,
        targetItemId: other.id,
        targetType: other.status,
        location: other.location || myItem.location || 'Campus',
        score: match.score,
        note: `Matched by ${match.reason}.`,
      })
    }
  }

  candidates.sort((a, b) => b.score - a.score)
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
    limit(50),
  )
  const notificationsQuery = query(
    notificationsCollection,
    where('recipientUid', '==', uid),
    orderBy('createdAt', 'desc'),
    limit(50),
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
      getDocs(query(matchesCollection, where('lostReporterUid', '==', uid), limit(50))),
      getDocs(query(matchesCollection, where('foundReporterUid', '==', uid), limit(50))),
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
  } catch (err) {
    console.warn('Unable to load stored matches:', err)
    storedMatches = []
  }

  let candidateMatches = storedMatches
  if (candidateMatches.length === 0 && (myLostReports.length > 0 || myFoundReports.length > 0)) {
    try {
      const publicItemsSnap = await getDocs(
        query(itemsCollection, orderBy('createdAt', 'desc'), limit(50)),
      )
      const publicItems = publicItemsSnap.docs.map((docSnap) => ({
        id: docSnap.id,
        ...docSnap.data(),
      }))
      candidateMatches = computeCandidateMatches(myItems, publicItems, uid)
    } catch (err) {
      console.warn('Unable to compute candidate matches:', err)
      candidateMatches = []
    }
  }

  const recentActivity = [
    ...myItems.map((item) => ({
      id: `item-${item.id}`,
      title: `Reported ${item.status} item: ${item.title}`,
      time: formatTimestamp(item.createdAt || item.reportedAt),
      ts: toMillis(item.createdAt || item.reportedAt) ?? 0,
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
