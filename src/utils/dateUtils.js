export function toMillis(value) {
  if (!value) return null
  if (typeof value?.toMillis === 'function') {
    return value.toMillis()
  }
  if (typeof value?.toDate === 'function') {
    const ms = value.toDate().getTime()
    return Number.isNaN(ms) ? null : ms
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

export function prefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}
