import { toMillis } from './dateUtils'

export const STOP_WORDS = new Set([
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
  'not',
  'but',
  'you',
  'your',
  'its',
  'one',
  'two',
  'any',
  'all',
])

const LOCATION_STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'near',
  'around',
  'campus',
  'area',
  'spot',
])

export function tokenize(text) {
  const seen = new Set()
  const tokens = String(text || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length >= 3 && !STOP_WORDS.has(word))

  for (const token of tokens) {
    seen.add(token)
  }
  return Array.from(seen)
}

export function extractKeywords(text) {
  return new Set(tokenize(text))
}

function tokenizeLocation(text) {
  return new Set(
    String(text || '')
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((word) => word.length >= 3 && !LOCATION_STOP_WORDS.has(word)),
  )
}

export function scoreLocationMatch(locA, detailA, locB, detailB) {
  const normA = String(locA || '').trim().toLowerCase()
  const normB = String(locB || '').trim().toLowerCase()

  if (!normA || !normB) {
    return { score: 0, matchType: 'none', label: '' }
  }

  const label = String(locB || locA || '').trim()

  if (normA === normB) {
    return { score: 30, matchType: 'exact', label }
  }

  if (normA.includes(normB) || normB.includes(normA)) {
    return { score: 22, matchType: 'partial', label }
  }

  const tokensA = tokenizeLocation(`${locA || ''} ${detailA || ''}`)
  const tokensB = tokenizeLocation(`${locB || ''} ${detailB || ''}`)
  const overlap = [...tokensA].filter((token) => tokensB.has(token))

  if (overlap.length > 0) {
    return {
      score: Math.min(20, overlap.length * 10),
      matchType: 'nearby',
      label,
    }
  }

  return { score: 0, matchType: 'none', label: '' }
}

export function extractAiText(aiAttributes) {
  if (!aiAttributes || typeof aiAttributes !== 'object') return ''
  const colors = Array.isArray(aiAttributes.primary_colors)
    ? aiAttributes.primary_colors.join(' ')
    : ''
  const attrs = Array.isArray(aiAttributes.visible_attributes)
    ? aiAttributes.visible_attributes.join(' ')
    : ''
  return `${colors} ${attrs} ${aiAttributes.brand_or_markings || ''} ${
    aiAttributes.structured_description || ''
  }`
}

export function scoreCandidateMatch(baseItem, candidateItem) {
  if (!baseItem || !candidateItem) return null
  if (
    (baseItem.status !== 'lost' && baseItem.status !== 'found') ||
    (candidateItem.status !== 'lost' && candidateItem.status !== 'found')
  ) {
    return null
  }
  if (baseItem.status === candidateItem.status) return null
  if (baseItem.id && candidateItem.id && baseItem.id === candidateItem.id) {
    return null
  }

  let score = 0
  const reasons = []

  const sameCategory = Boolean(
    baseItem.category &&
      candidateItem.category &&
      String(baseItem.category).trim().toLowerCase() ===
        String(candidateItem.category).trim().toLowerCase(),
  )
  if (sameCategory) {
    score += 40
    reasons.push(`Same category (${candidateItem.category})`)
  }

  const locResult = scoreLocationMatch(
    baseItem.location,
    baseItem.locationDetail,
    candidateItem.location,
    candidateItem.locationDetail,
  )
  if (locResult.score > 0) {
    score += locResult.score
    reasons.push(
      locResult.matchType === 'exact'
        ? `Same location (${locResult.label})`
        : `Nearby location (${locResult.label})`,
    )
  }

  const baseKeywords = extractKeywords(
    `${baseItem.title || ''} ${baseItem.description || ''} ${
      baseItem.locationDetail || ''
    } ${extractAiText(baseItem.aiAttributes)}`,
  )
  const candKeywords = extractKeywords(
    `${candidateItem.title || ''} ${candidateItem.description || ''} ${
      candidateItem.locationDetail || ''
    } ${extractAiText(candidateItem.aiAttributes)}`,
  )
  const sharedKeywords = [...baseKeywords].filter((word) =>
    candKeywords.has(word),
  )
  if (sharedKeywords.length > 0) {
    score += Math.min(40, sharedKeywords.length * 10)
    reasons.push(`Shared keywords: ${sharedKeywords.slice(0, 3).join(', ')}`)
  }

  const baseTimeMs =
    baseItem.reportedAtMs ??
    toMillis(baseItem.reportedAt) ??
    toMillis(baseItem.createdAt)
  const candTimeMs =
    candidateItem.reportedAtMs ??
    toMillis(candidateItem.reportedAt) ??
    toMillis(candidateItem.createdAt)

  if (baseTimeMs && candTimeMs) {
    const diffHours = Math.abs(baseTimeMs - candTimeMs) / (1000 * 60 * 60)
    if (diffHours <= 24) {
      score += 20
      reasons.push('Reported within 24 hours')
    } else if (diffHours <= 72) {
      score += 15
      reasons.push('Reported within 3 days')
    } else if (diffHours <= 168) {
      score += 10
      reasons.push('Reported within 7 days')
    }
  }

  // Cross-category candidates require both strong keyword or location+keyword evidence
  if (!sameCategory) {
    const hasCrossCategorySignal =
      (locResult.score > 0 && sharedKeywords.length > 0) ||
      sharedKeywords.length >= 2
    if (!hasCrossCategorySignal) {
      return null
    }
  }

  if (score < 30) {
    return null
  }

  const signalStrength =
    score >= 70
      ? 'Strong signal'
      : score >= 50
        ? 'Moderate signal'
        : 'Possible overlap'

  return {
    score,
    signalStrength,
    reasons,
    reason: reasons.join(' · '),
    sameCategory,
    locationMatch: locResult.matchType,
    sharedKeywords,
  }
}
