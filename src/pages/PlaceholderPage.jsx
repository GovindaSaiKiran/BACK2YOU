import { Construction } from 'lucide-react'
import { Badge } from '../components/common/Badge'
import { Button } from '../components/common/Button'

export function PlaceholderPage({ title, description, badgeText = 'Placeholder page' }) {
  return (
    <section className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
      <div className="rounded-2xl border border-border bg-surface p-8 sm:p-10 shadow-sm space-y-5">
        <Badge tone="secondary" icon={Construction}>
          {badgeText}
        </Badge>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-text">
          {title}
        </h1>
        <p className="text-base text-text-muted leading-relaxed">{description}</p>
        <div className="pt-2 flex flex-wrap gap-3">
          <Button to="/" variant="primary">
            Back to home
          </Button>
        </div>
      </div>
    </section>
  )
}
