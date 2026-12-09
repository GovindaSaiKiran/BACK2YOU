import { ArrowRight, Calendar, CheckCheck, CheckCircle2, HelpCircle, MapPin, Tag } from 'lucide-react'
import { Badge } from '../common/Badge'
import { Button } from '../common/Button'
import { makeFallbackImage } from '../../services/itemService'

export function ItemCard({ item }) {
  const isLost = item.status === 'lost'
  const isResolved = item.status === 'resolved'
  const badgeTone = isResolved ? 'neutral' : isLost ? 'warning' : 'success'
  const badgeIcon = isResolved ? CheckCheck : isLost ? HelpCircle : CheckCircle2
  const badgeLabel = isResolved ? 'Resolved' : isLost ? 'Lost' : 'Found'

  function handleImageError(e) {
    e.currentTarget.onerror = null
    e.currentTarget.src = makeFallbackImage(item.category, item.status)
  }

  return (
    <article className="rounded-xl border border-border bg-surface shadow-sm overflow-hidden flex flex-col justify-between hover:border-border-strong transition-colors">
      <div>
        <div className="aspect-16/10 bg-surface-muted overflow-hidden border-b border-border">
          <img
            src={item.image || makeFallbackImage(item.category, item.status)}
            alt={item.imageAlt || `${badgeLabel} ${item.category || 'item'}: ${item.title || 'Reported item'}`}
            onError={handleImageError}
            className="w-full h-full object-cover"
            loading="lazy"
          />
        </div>

        <div className="p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge
              tone={badgeTone}
              icon={badgeIcon}
            >
              {badgeLabel}
            </Badge>
            <Badge tone="neutral" icon={Tag}>
              {item.category}
            </Badge>
          </div>

          <h2 className="text-base sm:text-lg font-bold text-text leading-snug">
            {item.title}
          </h2>

          <p className="text-sm text-text-muted leading-relaxed line-clamp-2">
            {item.shortDescription}
          </p>

          <dl className="pt-1 space-y-1.5 text-xs text-text-subtle">
            <div className="flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <dt className="sr-only">Location</dt>
              <dd>{item.location}</dd>
            </div>
            <div className="flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <dt className="sr-only">Report date</dt>
              <dd>{item.reportedAtLabel}</dd>
            </div>
          </dl>
        </div>
      </div>

      <div className="px-5 pb-5 pt-1">
        <Button to={`/item/${item.id}`} variant="outline" className="w-full">
          View details
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </Button>
      </div>
    </article>
  )
}
