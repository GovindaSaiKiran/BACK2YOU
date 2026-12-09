import { useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { LogOut, Menu } from 'lucide-react'
import { useAuth } from '../../contexts/authContext'
import { Button } from '../common/Button'
import { Logo } from '../common/Logo'
import { ThemeToggle } from '../common/ThemeToggle'
import { MobileMenu } from './MobileMenu'

const NAV_LINKS = [
  { label: 'Home', to: '/' },
  { label: 'Explore', to: '/explore' },
  { label: 'AI Assistant', to: '/assistant' },
  { label: 'How it works', sectionId: 'how-it-works' },
  { label: 'Features', sectionId: 'features' },
]

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const { isAuthenticated, user, profile, signOut } = useAuth()

  async function handleSignOut() {
    await signOut()
    navigate('/')
  }

  function handleSectionClick(event, sectionId) {
    if (location.pathname === '/') {
      const target = document.getElementById(sectionId)
      if (target) {
        event.preventDefault()
        const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
        target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' })
      }
    }
  }

  return (
    <header className="sticky top-0 z-40 bg-surface/95 backdrop-blur-sm border-b border-border">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <Logo />

        <nav aria-label="Primary" className="hidden lg:flex items-center gap-1">
          {NAV_LINKS.map((item) =>
            item.sectionId ? (
              <Link
                key={item.label}
                to={`/#${item.sectionId}`}
                onClick={(e) => handleSectionClick(e, item.sectionId)}
                className="inline-flex items-center min-h-11 px-3.5 py-2 rounded-lg text-sm font-medium text-text-muted hover:text-text hover:bg-surface-muted transition-colors"
              >
                {item.label}
              </Link>
            ) : (
              <NavLink
                key={item.label}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `inline-flex items-center min-h-11 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? 'text-primary-text bg-primary-soft font-semibold'
                      : 'text-text-muted hover:text-text hover:bg-surface-muted'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ),
          )}
        </nav>

        <div className="flex items-center gap-2.5">
          <ThemeToggle />

          <div className="hidden lg:flex items-center gap-2.5">
            {isAuthenticated ? (
              <>
                <Button to="/dashboard" variant="ghost" size="sm">
                  {profile?.displayName || user?.displayName || 'Dashboard'}
                </Button>
                <Button variant="outline" size="sm" onClick={handleSignOut}>
                  <LogOut className="w-4 h-4" aria-hidden="true" />
                  Sign out
                </Button>
              </>
            ) : (
              <>
                <Button to="/login" variant="ghost" size="sm">
                  Sign in
                </Button>
                <Button to="/signup" variant="primary" size="sm">
                  Get started
                </Button>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
            aria-expanded={mobileOpen}
            aria-controls="mobile-navigation-drawer"
            className="lg:hidden inline-flex items-center justify-center w-11 h-11 rounded-lg border border-border bg-surface text-text hover:bg-surface-muted transition-colors cursor-pointer"
          >
            <Menu className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <MobileMenu
        isOpen={mobileOpen}
        onClose={() => setMobileOpen(false)}
        navLinks={NAV_LINKS}
        onSectionClick={handleSectionClick}
        isAuthenticated={isAuthenticated}
        userLabel={profile?.displayName || user?.displayName || user?.email || 'Dashboard'}
        onSignOut={handleSignOut}
      />
    </header>
  )
}
