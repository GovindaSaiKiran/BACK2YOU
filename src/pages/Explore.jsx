import { useEffect, useState } from 'react'
import { AlertCircle, PlusCircle, RefreshCw, Search } from 'lucide-react'
import { Badge } from '../components/common/Badge'
import { Button } from '../components/common/Button'
import { EmptyState } from '../components/common/EmptyState'
import { LoadingState } from '../components/common/LoadingState'
import { ItemFilters } from '../components/items/ItemFilters'
import { ItemGrid } from '../components/items/ItemGrid'
import {
  fetchItems,
  getItemCategories,
  getItemLocations,
} from '../services/itemService'

const INITIAL_FILTERS = {
  query: '',
  status: 'all',
  category: 'all',
  location: 'all',
  dateRange: 'all',
}

export function Explore() {
  const [filters, setFilters] = useState(INITIAL_FILTERS)
  const [reloadCount, setReloadCount] = useState(0)
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const categories = getItemCategories()
  const [knownLocations, setKnownLocations] = useState(() => getItemLocations())

  const hasActiveFilters =
    filters.query.trim() !== '' ||
    filters.status !== 'all' ||
    filters.category !== 'all' ||
    filters.location !== 'all' ||
    filters.dateRange !== 'all'

  useEffect(() => {
    let cancelled = false

    fetchItems(filters)
      .then((results) => {
        if (!cancelled) {
          setItems(results)
          setKnownLocations((prev) => {
            const merged = new Set(prev)
            for (const item of results) {
              if (item.location?.trim()) {
                merged.add(item.location.trim())
              }
            }
            return Array.from(merged).sort((a, b) => a.localeCompare(b))
          })
          setError('')
          setLoading(false)
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setItems([])
          setError(
            err?.message ||
              'Unable to load item reports right now. Please try again.',
          )
          setLoading(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [filters, reloadCount])

  function handleFilterChange(key, value) {
    setError('')
    setLoading(true)
    setFilters((prev) => ({ ...prev, [key]: value }))
  }

  function handleReset() {
    setError('')
    setLoading(true)
    setFilters(INITIAL_FILTERS)
  }

  function handleRetry() {
    setError('')
    setLoading(true)
    setReloadCount((c) => c + 1)
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-2">
          <Badge tone="primary">Live campus &amp; community reports</Badge>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-text">
            Explore Lost &amp; Found Reports
          </h1>
          <p className="text-sm sm:text-base text-text-muted max-w-2xl">
            Search and filter active lost and found reports. Private verification details
            remain hidden until an authorized claim is started.
          </p>
        </div>

        <Button to="/report" variant="primary" className="shrink-0">
          <PlusCircle className="w-4 h-4" aria-hidden="true" />
          Report an item
        </Button>
      </div>

      <ItemFilters
        filters={filters}
        categories={categories}
        locations={knownLocations}
        onChange={handleFilterChange}
        onReset={handleReset}
        hasActiveFilters={hasActiveFilters}
      />

      <div className="flex items-center justify-between gap-4">
        <p aria-live="polite" className="text-sm text-text-muted">
          {loading
            ? 'Loading item reports...'
            : error
              ? 'Could not load reports'
              : `Showing ${items.length} ${items.length === 1 ? 'report' : 'reports'}`}
        </p>
      </div>

      {loading ? (
        <LoadingState count={6} />
      ) : error ? (
        <div
          role="alert"
          className="rounded-2xl border border-danger/30 bg-danger-soft/60 p-6 sm:p-8 text-center space-y-4"
        >
          <div className="w-11 h-11 rounded-xl bg-danger/10 text-danger flex items-center justify-center mx-auto">
            <AlertCircle className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="text-lg font-bold text-text">Unable to load reports</h2>
            <p className="text-sm text-text-muted">{error}</p>
          </div>
          <Button variant="primary" size="sm" onClick={handleRetry}>
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            Try again
          </Button>
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={Search}
          title={hasActiveFilters ? 'No matching reports found' : 'No reports submitted yet'}
          description={
            hasActiveFilters
              ? 'Try broadening your search terms or clearing one of the active filters.'
              : 'There are no lost or found item reports in the database yet. Be the first to submit one.'
          }
          action={
            hasActiveFilters ? (
              <Button variant="primary" onClick={handleReset}>
                Reset all filters
              </Button>
            ) : (
              <Button to="/report" variant="primary">
                Report an item
              </Button>
            )
          }
        />
      ) : (
        <ItemGrid items={items} />
      )}
    </div>
  )
}
