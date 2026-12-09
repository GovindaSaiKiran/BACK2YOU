import { lazy, Suspense } from 'react'
import { Navbar } from './Navbar'
import { Footer } from './Footer'
import { RouteAnnouncer } from './RouteAnnouncer'

const FloatingAssistant = lazy(() =>
  import('../ai/FloatingAssistant').then((m) => ({ default: m.FloatingAssistant })),
)

export function PageLayout({ children }) {
  return (
    <div className="min-h-dvh flex flex-col bg-bg text-text">
      <RouteAnnouncer />
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <Navbar />
      <main id="main-content" tabIndex={-1} className="flex-1 outline-none">
        {children}
      </main>
      <Footer />
      <Suspense fallback={null}>
        <FloatingAssistant />
      </Suspense>
    </div>
  )
}
