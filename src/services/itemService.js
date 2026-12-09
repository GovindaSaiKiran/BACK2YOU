import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
} from 'firebase/firestore'
import {
  db,
  firebaseConfigError,
  isFirebaseConfigured,
} from '../lib/firebase'

export const ITEM_CATEGORIES = [
  'Electronics',
  'Wallets',
  'Documents',
  'Accessories',
  'Bags',
  'Keys',
  'Books',
]

export const ITEM_LOCATIONS = [
  'Science Library',
  'Student Union',
  'Engineering Hall',
  'North Quad',
  'Campus Transit Hub',
  'Sports Complex',
  'Arts & Humanities Building',
]

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'near',
  'from',
  'that',
  'this',
  'have',
  'has',
  'was',
  'were',
  'are',
  'lost',
  'found',
  'item',
  'left',
  'inside',
  'around',
])

export function getItemCategories() {
  return ITEM_CATEGORIES
}

export function getItemLocations() {
  return ITEM_LOCATIONS
}

function ensureFirestoreReady() {
  if (!isFirebaseConfigured || !db) {
    throw new Error(firebaseConfigError || 'Firebase Firestore is not configured.')
  }
}

function compressImageToDataUrl(file, maxDimension = 720, quality = 0.72) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file)
    const img = new Image()

    img.onload = () => {
      try {
        URL.revokeObjectURL(objectUrl)
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height))
        const width = Math.max(1, Math.round(img.width * scale))
        const height = Math.max(1, Math.round(img.height * scale))

        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          reject(new Error('Could not initialize image canvas.'))
          return
        }
        ctx.drawImage(img, 0, 0, width, height)
        const dataUrl = canvas.toDataURL('image/jpeg', quality)
        if (dataUrl.length > 450000) {
          resolve(canvas.toDataURL('image/jpeg', 0.5))
          return
        }
        resolve(dataUrl)
      } catch (err) {
        reject(err)
      }
    }

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('Could not read the selected image file.'))
    }

    img.src = objectUrl
  })
}

function makeFallbackImage(category = 'Item', status = 'lost') {
  const palette =
    status === 'found'
      ? { bg: '#DCFCE7', accent: '#15803D' }
      : status === 'resolved'
        ? { bg: '#F1F5F9', accent: '#475569' }
        : { bg: '#FEF3C7', accent: '#B45309' }

  const safeLabel = String(category || 'Item').replace(/[<>&"']/g, '')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400" role="img" aria-label="${safeLabel} without uploaded photo">
    <rect width="640" height="400" fill="${palette.bg}"/>
    <circle cx="320" cy="175" r="78" fill="${palette.accent}" fill-opacity="0.12"/>
    <g transform="translate(284, 139) scale(3)" fill="none" stroke="${palette.accent}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <rect width="18" height="18" x="3" y="3" rx="2" ry="2"/>
      <circle cx="9" cy="9" r="2"/>
      <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>
    </g>
    <text x="320" y="302" text-anchor="middle" font-family="Inter, system-ui, sans-serif" font-size="18" font-weight="600" fill="${palette.accent}">${safeLabel}</text>
    <text x="320" y="330" text-anchor="middle" font-family="Inter, system-ui, sans-serif" font-size="13" fill="${palette.accent}" fill-opacity="0.8">No photo provided</text>
  </svg>`
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}

function toMillis(value) {
  if (!value) return null
  if (typeof value?.toMillis === 'function') {
    return value.toMillis()
  }
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.getTime()
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null
  }
  if (typeof value === 'string') {
    const ms = new Date(value).getTime()
    return Number.isNaN(ms) ? null : ms
  }
  if (typeof value?.seconds === 'number') {
    return value.seconds * 1000
  }
  return null
}

function formatDateLabel(ms) {
  if (!ms) return 'Date unavailable'
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(ms))
}

export function normalizeItemDoc(docSnap) {
  const data = docSnap.data() || {}
  const reportedAtMs = toMillis(data.reportedAt) ?? toMillis(data.createdAt)
  const description = data.description || ''
  const shortDescription =
    description.length > 140 ? `${description.slice(0, 137).trimEnd()}...` : description
  const imageUrl = data.imageUrl || null
  const title = data.title || 'Untitled Report'
  const category = data.category || 'Accessories'
  const status = data.status || 'lost'

  return {
    id: docSnap.id,
    reporterUid: data.reporterUid || '',
    reporterAlias: data.reporterAlias || 'Campus Member',
    status,
    title,
    category,
    description,
    shortDescription,
    fullDescription: description,
    location: data.location || '',
    locationDetail: data.locationDetail || '',
    reportedAt: data.reportedAt || null,
    reportedAtMs,
    reportedAtLabel: formatDateLabel(reportedAtMs),
    imageUrl,
    image: imageUrl || makeFallbackImage(category, status),
    imageAlt: imageUrl ? `${title} photo` : `${title} placeholder image`,
    hasPrivateVerification: Boolean(data.hasPrivateVerification),
    aiAttributes: data.aiAttributes || null,
    createdAt: data.createdAt || null,
    updatedAt: data.updatedAt || null,
  }
}

export async function fetchItems(filters = {}) {
  ensureFirestoreReady()

  const {
    query: searchQuery = '',
    status = 'all',
    category = 'all',
    location = 'all',
    dateRange = 'all',
  } = filters

  const itemsQuery = query(
    collection(db, 'items'),
    orderBy('createdAt', 'desc'),
    limit(200),
  )
  const snapshot = await getDocs(itemsQuery)
  const allItems = snapshot.docs.map(normalizeItemDoc)
  const normalizedQuery = searchQuery.trim().toLowerCase()
  const nowMs = Date.now()

  return allItems.filter((item) => {
    if (status !== 'all' && item.status !== status) {
      return false
    }
    if (category !== 'all' && item.category !== category) {
      return false
    }
    if (location !== 'all' && item.location !== location) {
      return false
    }
    if (dateRange !== 'all') {
      const itemMs = item.reportedAtMs ?? toMillis(item.createdAt)
      if (!itemMs) return false
      const diffHours = (nowMs - itemMs) / (1000 * 60 * 60)
      if (dateRange === '24h' && diffHours > 24) return false
      if (dateRange === '3d' && diffHours > 72) return false
      if (dateRange === '7d' && diffHours > 168) return false
    }
    if (normalizedQuery) {
      const searchable = `${item.title} ${item.description} ${item.category} ${item.location} ${item.locationDetail}`.toLowerCase()
      if (!searchable.includes(normalizedQuery)) {
        return false
      }
    }
    return true
  })
}

export async function fetchItemById(id, currentUid = null) {
  ensureFirestoreReady()
  if (!id) return null

  const itemRef = doc(db, 'items', id)
  const itemSnap = await getDoc(itemRef)
  if (!itemSnap.exists()) {
    return null
  }

  const item = normalizeItemDoc(itemSnap)

  if (currentUid && item.reporterUid === currentUid) {
    try {
      const privateRef = doc(db, 'items', id, 'private', 'verification')
      const privateSnap = await getDoc(privateRef)
      if (privateSnap.exists()) {
        const privateData = privateSnap.data() || {}
        const privateHint = privateData.privateHint ?? privateData.hint ?? ''
        item.privateHint = privateHint
        item.hasPrivateVerification = item.hasPrivateVerification || Boolean(privateHint)
      }
    } catch {
      // Ignore private read failure so public item details still load cleanly
    }
  }

  return item
}

function extractKeywords(text) {
  const tokens = String(text || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length >= 3 && !STOP_WORDS.has(word))
  return new Set(tokens)
}

export async function findCandidateMatches(item) {
  ensureFirestoreReady()
  if (!item || (item.status !== 'lost' && item.status !== 'found')) {
    return []
  }

  const targetStatus = item.status === 'lost' ? 'found' : 'lost'
  const candidatesQuery = query(
    collection(db, 'items'),
    where('status', '==', targetStatus),
    limit(50),
  )

  const snapshot = await getDocs(candidatesQuery)
  const itemKeywords = extractKeywords(`${item.title} ${item.description}`)
  const itemTimeMs = item.reportedAtMs ?? toMillis(item.createdAt)

  const scored = []

  for (const docSnap of snapshot.docs) {
    if (docSnap.id === item.id) continue
    const candidate = normalizeItemDoc(docSnap)

    let score = 0
    const reasons = []

    if (candidate.category && candidate.category === item.category) {
      score += 40
      reasons.push(`Same category (${candidate.category})`)
    }

    if (candidate.location && candidate.location === item.location) {
      score += 30
      reasons.push(`Same location (${candidate.location})`)
    }

    const candidateKeywords = extractKeywords(
      `${candidate.title} ${candidate.description}`,
    )
    const overlap = [...itemKeywords].filter((word) => candidateKeywords.has(word))
    if (overlap.length > 0) {
      score += Math.min(40, overlap.length * 10)
      reasons.push(`Shared keywords: ${overlap.slice(0, 3).join(', ')}`)
    }

    const candidateTimeMs = candidate.reportedAtMs ?? toMillis(candidate.createdAt)
    if (itemTimeMs && candidateTimeMs) {
      const diffHours = Math.abs(itemTimeMs - candidateTimeMs) / (1000 * 60 * 60)
      if (diffHours <= 24) {
        score += 20
        reasons.push('Reported within 24 hours')
      } else if (diffHours <= 168) {
        score += 10
        reasons.push('Reported within 7 days')
      }
    }

    if (score >= 30) {
      scored.push({
        id: candidate.id,
        title: candidate.title,
        status: candidate.status,
        category: candidate.category,
        location: candidate.location,
        reportedAtLabel: candidate.reportedAtLabel,
        image: candidate.image,
        score,
        reason: reasons.join(' · '),
      })
    }
  }

  scored.sort((a, b) => b.score - a.score)
  return scored.slice(0, 4)
}

export async function submitItemReport({
  reportType,
  title,
  category,
  description,
  location,
  locationDetail = '',
  dateTime,
  privateHint = '',
  imageFile = null,
  user,
}) {
  ensureFirestoreReady()

  if (!user?.uid) {
    throw new Error('You must be signed in to submit an item report.')
  }

  let imageUrl = null
  if (imageFile) {
    imageUrl = await compressImageToDataUrl(imageFile)
  }

  const parsedDate = dateTime ? new Date(dateTime) : new Date()
  const reportedAt = Number.isNaN(parsedDate.getTime())
    ? serverTimestamp()
    : Timestamp.fromDate(parsedDate)

  const trimmedHint = String(privateHint || '').trim()
  const reporterAlias =
    user.displayName?.trim() ||
    user.email?.split('@')[0] ||
    'Campus Member'

  const docRef = await addDoc(collection(db, 'items'), {
    reporterUid: user.uid,
    reporterAlias,
    status: reportType,
    title: title.trim(),
    category,
    description: description.trim(),
    location,
    locationDetail: String(locationDetail || '').trim(),
    reportedAt,
    imageUrl,
    hasPrivateVerification: Boolean(trimmedHint),
    aiAttributes: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })

  if (trimmedHint) {
    await setDoc(doc(db, 'items', docRef.id, 'private', 'verification'), {
      privateHint: trimmedHint,
      updatedAt: serverTimestamp(),
    })
  }

  return {
    id: docRef.id,
    reportType,
    title: title.trim(),
    category,
    location,
    imageUrl,
    hasImage: Boolean(imageUrl),
    hasPrivateVerification: Boolean(trimmedHint),
  }
}
