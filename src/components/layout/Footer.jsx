import { Link } from 'react-router-dom'
import { Logo } from '../common/Logo'

const PRODUCT_LINKS = [
  { label: 'Explore items', to: '/explore' },
  { label: 'Report an item', to: '/report' },
  { label: 'AI Assistant', to: '/assistant' },
  { label: 'Dashboard', to: '/dashboard' },
  { label: 'Claims', to: '/claims' },
  { label: 'Messages', to: '/messages' },
]

const TRUST_LINKS = [
  { label: 'Accessibility statement', to: '/accessibility' },
  { label: 'Privacy & safety', to: '/privacy' },
  { label: 'Sign in', to: '/login' },
  { label: 'Create account', to: '/signup' },
]

const CURRENT_YEAR = new Date().getFullYear()

export function Footer() {

  return (
    <footer className="border-t border-border bg-surface mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 lg:gap-12">
          <div className="md:col-span-5 space-y-3">
            <Logo />
            <p className="text-sm text-text-muted max-w-sm leading-relaxed">
              Lost something? Let intelligence bring it back. Built for campuses and public
              spaces with privacy-conscious verification and accessible recovery workflows.
            </p>
          </div>

          <div className="md:col-span-3 space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-text">
              Platform
            </h2>
            <ul className="space-y-2">
              {PRODUCT_LINKS.map((link) => (
                <li key={link.to}>
                  <Link
                    to={link.to}
                    className="inline-flex items-center min-h-10 text-sm text-text-muted hover:text-primary-text transition-colors"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-4 space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-text">
              Trust &amp; Accessibility
            </h2>
            <ul className="space-y-2">
              {TRUST_LINKS.map((link) => (
                <li key={link.to}>
                  <Link
                    to={link.to}
                    className="inline-flex items-center min-h-10 text-sm text-text-muted hover:text-primary-text transition-colors"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-text-subtle">
          <p>&copy; {CURRENT_YEAR} BACK2YOU. Intelligent Lost &amp; Found platform.</p>
          <p>
            WCAG 2.2 AA oriented design &middot; Privacy-first verification
          </p>
        </div>
      </div>
    </footer>
  )
}
