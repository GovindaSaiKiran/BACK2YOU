import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { AlertCircle, Eye, EyeOff, Lock, Mail } from 'lucide-react'
import { Badge } from '../components/common/Badge'
import { Button } from '../components/common/Button'
import { Input } from '../components/common/Input'
import { Modal } from '../components/common/Modal'
import { useAuth } from '../contexts/AuthContext'
import {
  getFriendlyAuthError,
  requestPasswordReset,
  signInWithEmail,
  signInWithGoogle,
} from '../services/authService'
import { loginSchema } from '../utils/validation'

function GoogleIcon() {
  return (
    <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  )
}

export function Login() {
  const {
    isAuthenticated,
    loading: authLoading,
    isFirebaseConfigured,
    firebaseConfigError,
    refreshProfile,
  } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const rawRedirect = searchParams.get('redirect') || ''
  const safeQueryRedirect =
    rawRedirect.startsWith('/') && !rawRedirect.startsWith('//') ? rawRedirect : ''
  const from = location.state?.from
  const redirectTo =
    safeQueryRedirect ||
    (from?.pathname ? `${from.pathname}${from.search || ''}` : '/dashboard')

  const [showPassword, setShowPassword] = useState(false)
  const [authError, setAuthError] = useState('')
  const [googleSubmitting, setGoogleSubmitting] = useState(false)
  const [resetModalOpen, setResetModalOpen] = useState(false)
  const [resetEmail, setResetEmail] = useState('')
  const [resetFeedback, setResetFeedback] = useState({ type: '', message: '' })
  const [resetSubmitting, setResetSubmitting] = useState(false)

  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
      rememberMe: true,
    },
    mode: 'onTouched',
  })

  if (!authLoading && isAuthenticated && !googleSubmitting) {
    return <Navigate to={redirectTo} replace />
  }

  async function onSubmit(data) {
    setAuthError('')
    try {
      await signInWithEmail(data)
      navigate(redirectTo, { replace: true })
    } catch (error) {
      setAuthError(getFriendlyAuthError(error))
    }
  }

  async function handleGoogleSignIn() {
    setAuthError('')
    setGoogleSubmitting(true)
    try {
      await signInWithGoogle({ rememberMe: getValues('rememberMe') })
      await refreshProfile()
      navigate(redirectTo, { replace: true })
    } catch (error) {
      setAuthError(getFriendlyAuthError(error))
    } finally {
      setGoogleSubmitting(false)
    }
  }

  async function handleResetSubmit(event) {
    event.preventDefault()
    const trimmed = resetEmail.trim()
    if (!trimmed) {
      setResetFeedback({ type: 'error', message: 'Please enter your email address.' })
      return
    }
    setResetSubmitting(true)
    setResetFeedback({ type: '', message: '' })
    try {
      await requestPasswordReset(trimmed)
      setResetFeedback({
        type: 'success',
        message: `Password reset email sent to ${trimmed}. Check your inbox.`,
      })
    } catch (error) {
      setResetFeedback({ type: 'error', message: getFriendlyAuthError(error) })
    } finally {
      setResetSubmitting(false)
    }
  }

  return (
    <div className="max-w-md mx-auto px-4 sm:px-6 py-12 sm:py-16">
      <div className="rounded-2xl border border-border bg-surface p-6 sm:p-8 shadow-sm space-y-6">
        <div className="space-y-2">
          <Badge tone="primary">Secure Sign In</Badge>
          <h1 className="text-2xl font-extrabold tracking-tight text-text">
            Sign in to BACK2YOU
          </h1>
          <p className="text-sm text-text-muted">
            Access your reports, potential matches, and claim-linked messages.
          </p>
        </div>

        {!isFirebaseConfigured ? (
          <div
            role="alert"
            className="rounded-xl border border-danger/30 bg-danger-soft p-4 flex items-start gap-2.5 text-sm text-danger"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{firebaseConfigError}</span>
          </div>
        ) : null}

        {authError ? (
          <div
            role="alert"
            className="rounded-xl border border-danger/30 bg-danger-soft p-4 flex items-start gap-2.5 text-sm text-danger"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{authError}</span>
          </div>
        ) : null}

        <Button
          type="button"
          variant="outline"
          size="lg"
          onClick={handleGoogleSignIn}
          disabled={googleSubmitting || isSubmitting || !isFirebaseConfigured}
          aria-busy={googleSubmitting}
          className="w-full"
        >
          <GoogleIcon />
          <span>{googleSubmitting ? 'Connecting to Google...' : 'Continue with Google'}</span>
        </Button>

        <div className="relative flex items-center">
          <div className="grow border-t border-border" aria-hidden="true" />
          <span className="shrink-0 px-3 text-xs font-medium text-text-subtle">
            or continue with email
          </span>
          <div className="grow border-t border-border" aria-hidden="true" />
        </div>

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          <Input
            label="Email address"
            type="email"
            autoComplete="email"
            icon={Mail}
            required
            placeholder="you@university.edu"
            error={errors.email?.message}
            {...register('email')}
          />

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="login-password" className="block text-sm font-medium text-text">
                Password{' '}
                <span className="text-danger" aria-hidden="true">
                  *
                </span>
              </label>
              <button
                type="button"
                onClick={() => {
                  setResetFeedback({ type: '', message: '' })
                  setResetModalOpen(true)
                }}
                className="text-xs font-medium text-primary-text hover:underline cursor-pointer"
              >
                Forgot password?
              </button>
            </div>

            <div className="relative">
              <Lock
                className="w-4 h-4 text-text-subtle absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                aria-invalid={Boolean(errors.password)}
                aria-describedby={errors.password ? 'login-password-error' : undefined}
                placeholder="Enter your password"
                className={`w-full min-h-11 rounded-lg border bg-surface pl-10 pr-11 py-2 text-sm sm:text-base text-text placeholder:text-text-subtle transition-colors ${
                  errors.password
                    ? 'border-danger focus-visible:outline-danger'
                    : 'border-border-strong hover:border-text-subtle'
                }`}
                {...register('password')}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
                className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 inline-flex items-center justify-center rounded-md text-text-muted hover:text-text hover:bg-surface-muted cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Eye className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>

            {errors.password ? (
              <p
                id="login-password-error"
                role="alert"
                className="text-xs font-medium text-danger"
              >
                {errors.password.message}
              </p>
            ) : null}
          </div>

          <div className="flex items-center gap-2.5 pt-1">
            <input
              id="remember-me"
              type="checkbox"
              className="w-4 h-4 rounded border-border-strong accent-primary cursor-pointer"
              {...register('rememberMe')}
            />
            <label htmlFor="remember-me" className="text-sm text-text-muted cursor-pointer">
              Remember me on this device
            </label>
          </div>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            disabled={isSubmitting || googleSubmitting || !isFirebaseConfigured}
            className="w-full"
          >
            {isSubmitting ? 'Signing in...' : 'Sign in'}
          </Button>
        </form>

        <p className="text-sm text-center text-text-muted pt-2 border-t border-border">
          Don&apos;t have an account?{' '}
          <Link
            to={
              safeQueryRedirect
                ? `/signup?redirect=${encodeURIComponent(safeQueryRedirect)}`
                : '/signup'
            }
            state={location.state}
            className="font-semibold text-primary-text hover:underline"
          >
            Create an account
          </Link>
        </p>
      </div>

      <Modal
        isOpen={resetModalOpen}
        onClose={() => setResetModalOpen(false)}
        title="Reset Password"
      >
        <form onSubmit={handleResetSubmit} className="space-y-4">
          <p className="text-sm text-text-muted">
            Enter the email address associated with your account and we will send a
            password reset link.
          </p>
          <Input
            label="Email address"
            type="email"
            value={resetEmail}
            onChange={(e) => setResetEmail(e.target.value)}
            placeholder="you@university.edu"
          />
          {resetFeedback.message ? (
            <p
              role={resetFeedback.type === 'error' ? 'alert' : 'status'}
              className={`text-xs font-medium ${
                resetFeedback.type === 'error' ? 'text-danger' : 'text-success'
              }`}
            >
              {resetFeedback.message}
            </p>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setResetModalOpen(false)}>
              Close
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={resetSubmitting || !isFirebaseConfigured}
            >
              {resetSubmitting ? 'Sending...' : 'Send reset link'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
