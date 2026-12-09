import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { ProtectedRoute } from './ProtectedRoute'

const mockUseAuth = vi.fn()

vi.mock('../../contexts/authContext', () => ({
  useAuth: () => mockUseAuth(),
}))

function LoginLocationSpy() {
  const location = useLocation()
  return (
    <div>
      <span>Login Page</span>
      <span data-testid="from-path">{location.state?.from?.pathname || ''}</span>
    </div>
  )
}

describe('ProtectedRoute', () => {
  it('renders loading status while authentication is being checked', () => {
    mockUseAuth.mockReturnValue({ isAuthenticated: false, loading: true })

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <ProtectedRoute>
          <div>Secret Dashboard</div>
        </ProtectedRoute>
      </MemoryRouter>,
    )

    expect(screen.getByRole('status')).toHaveTextContent(
      /Checking authentication status/i,
    )
    expect(screen.queryByText('Secret Dashboard')).not.toBeInTheDocument()
  })

  it('redirects unauthenticated users to /login and preserves location.state.from', () => {
    mockUseAuth.mockReturnValue({ isAuthenticated: false, loading: false })

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <Routes>
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <div>Secret Dashboard</div>
              </ProtectedRoute>
            }
          />
          <Route path="/login" element={<LoginLocationSpy />} />
        </Routes>
      </MemoryRouter>,
    )

    expect(screen.getByText('Login Page')).toBeInTheDocument()
    expect(screen.getByTestId('from-path')).toHaveTextContent('/dashboard')
    expect(screen.queryByText('Secret Dashboard')).not.toBeInTheDocument()
  })

  it('renders protected children when authenticated', () => {
    mockUseAuth.mockReturnValue({ isAuthenticated: true, loading: false })

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <ProtectedRoute>
          <div>Secret Dashboard</div>
        </ProtectedRoute>
      </MemoryRouter>,
    )

    expect(screen.getByText('Secret Dashboard')).toBeInTheDocument()
  })
})
