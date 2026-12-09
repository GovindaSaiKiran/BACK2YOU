import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../../contexts/authContext'

export function ProtectedRoute({ children }) {
  const { isAuthenticated, loading } = useAuth()
  const location = useLocation()

  if (loading) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-16 text-center space-y-3"
      >
        <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin mx-auto" />
        <p className="text-sm text-text-muted">Checking authentication status...</p>
      </div>
    )
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  return children
}
