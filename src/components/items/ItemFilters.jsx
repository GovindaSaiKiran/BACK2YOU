import { RotateCcw, Search } from 'lucide-react'
import { Button } from '../common/Button'
import { Input } from '../common/Input'
import { Select } from '../common/Select'

const STATUS_OPTIONS = [
  { value: 'all', label: 'All reports' },
  { value: 'lost', label: 'Lost' },
  { value: 'found', label: 'Found' },
]

const DATE_OPTIONS = [
  { value: 'all', label: 'Any date' },
  { value: '24h', label: 'Last 24 hours' },
  { value: '3d', label: 'Last 3 days' },
  { value: '7d', label: 'Last 7 days' },
]

export function ItemFilters({
  filters,
  categories,
  locations,
  onChange,
  onReset,
  hasActiveFilters,
}) {
  const categoryOptions = [
    { value: 'all', label: 'All categories' },
    ...categories.map((cat) => ({ value: cat, label: cat })),
  ]

  const locationOptions = [
    { value: 'all', label: 'All locations' },
    ...locations.map((loc) => ({ value: loc, label: loc })),
  ]

  return (
    <section
      aria-label="Filter items"
      className="rounded-2xl border border-border bg-surface p-4 sm:p-5 shadow-sm space-y-4"
    >
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
        <div className="md:col-span-5">
          <Input
            label="Search items"
            type="search"
            icon={Search}
            placeholder="Search by item name, description, or building..."
            value={filters.query}
            onChange={(e) => onChange('query', e.target.value)}
          />
        </div>

        <div className="md:col-span-2">
          <Select
            label="Report type"
            value={filters.status}
            options={STATUS_OPTIONS}
            onChange={(e) => onChange('status', e.target.value)}
          />
        </div>

        <div className="md:col-span-2">
          <Select
            label="Category"
            value={filters.category}
            options={categoryOptions}
            onChange={(e) => onChange('category', e.target.value)}
          />
        </div>

        <div className="md:col-span-3 flex items-end gap-2">
          <Select
            label="Location"
            containerClassName="flex-1"
            value={filters.location}
            options={locationOptions}
            onChange={(e) => onChange('location', e.target.value)}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-border">
        <div className="w-full sm:w-52">
          <Select
            label="Date window"
            value={filters.dateRange}
            options={DATE_OPTIONS}
            onChange={(e) => onChange('dateRange', e.target.value)}
          />
        </div>

        {hasActiveFilters ? (
          <Button variant="ghost" size="sm" onClick={onReset} className="mt-2 sm:mt-6">
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            Clear all filters
          </Button>
        ) : null}
      </div>
    </section>
  )
}
