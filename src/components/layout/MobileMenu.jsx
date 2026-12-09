import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { X } from 'lucide-react'
import { Button } from '../common/Button'
import { Logo } from '../common/Logo'

export function MobileMenu({
  isOpen,
  onClose,
  navLinks,
  onSectionClick,
  isAuthenticated,
  userLabel,
  onSignOut,
}) {
  const closeButtonRef = useRef(null)

  useEffect(() => {
    if (!isOpen) return

    closeButtonRef.current?.focus()

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    document.body.style.overflow = 'hidden'

    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = ''
    }
  }, [isOpen, onClose])

  if (!isOpen) return null

  return (
    <div
      id="mobile-navigation-drawer"
      className="fixed inset-0 z-50 lg:hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Mobile navigation"
    >
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="fixed inset-y-0 right-0 w-full max-w-xs bg-surface border-l border-border shadow-lg flex flex-col">
        <div className="flex items-center justify-between px-5 h-16 border-b border-border">
          <Logo onClick={onClose} />
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="inline-flex items-center justify-center w-10 h-10 rounded-lg border border-border bg-surface text-text hover:bg-surface-muted transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <nav aria-label="Mobile primary" className="flex-1 overflow-y-auto px-4 py-5 space-y-1">
          {navLinks.map((item) =>
            item.sectionId ? (
              <Link
                key={item.label}
                to={`/#${item.sectionId}`}
                onClick={(e) => {
                  onSectionClick(e, item.sectionId)
                  onClose()
                }}
                className="flex items-center min-h-11 px-3 rounded-lg text-base font-medium text-text hover:bg-surface-muted transition-colors"
              >
                {item.label}
              </Link>
            ) : (
              <Link
                key={item.label}
                to={item.to}
                onClick={onClose}
                className="flex items-center min-h-11 px-3 rounded-lg text-base font-medium text-text hover:bg-surface-muted transition-colors"
              >
                {item.label}
              </Link>
            ),
          )}
        </nav>

        <div className="p-4 border-t border-border space-y-2.5 bg-surface-muted/40">
          {isAuthenticated ? (
            <>
              <Button to="/dashboard" variant="outline" className="w-full" onClick={onClose}>
                {userLabel || 'Dashboard'}
              </Button>
              <Button
                variant="primary"
                className="w-full"
                onClick={() => {
                  onClose()
                  onSignOut?.()
                }}
              >
                Sign out
              </Button>
            </>
          ) : (
            <>
              <Button to="/login" variant="outline" className="w-full" onClick={onClose}>
                Sign in
              </Button>
              <Button to="/signup" variant="primary" className="w-full" onClick={onClose}>
                Get started
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
