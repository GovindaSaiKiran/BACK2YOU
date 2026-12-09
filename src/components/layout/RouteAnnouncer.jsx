import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'

const ROUTE_TITLES = [
  { prefix: '/explore', title: 'Explore Items' },
  { prefix: '/item/', title: 'Item Details' },
  { prefix: '/report', title: 'Report Item' },
  { prefix: '/login', title: 'Sign In' },
  { prefix: '/signup', title: 'Create Account' },
  { prefix: '/dashboard', title: 'Dashboard' },
  { prefix: '/claims', title: 'Claims & Verification' },
  { prefix: '/messages', title: 'Messages' },
  { prefix: '/assistant', title: 'AI Assistant' },
  { prefix: '/accessibility', title: 'Accessibility Statement' },
  { prefix: '/privacy', title: 'Privacy & Safety' },
]

function resolvePageTitle(pathname) {
  if (pathname === '/') return 'Home'
  const match = ROUTE_TITLES.find((entry) => pathname.startsWith(entry.prefix))
  return match ? match.title : 'Page Not Found'
}

export function RouteAnnouncer() {
  const { pathname } = useLocation()
  const isFirstRender = useRef(true)
  const pageTitle = resolvePageTitle(pathname)

  useEffect(() => {
    document.title = `${pageTitle} | BACK2YOU`

    if (isFirstRender.current) {
      isFirstRender.current = false
      return
    }

    const mainEl = document.getElementById('main-content')
    if (mainEl) {
      mainEl.focus({ preventScroll: false })
    }
  }, [pathname, pageTitle])

  return (
    <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
      Navigated to {pageTitle}
    </div>
  )
}
