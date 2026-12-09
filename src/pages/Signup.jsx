import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { AlertCircle, Check, Circle, Eye, EyeOff, Lock, Mail, User } from 'lucide-react'
import { Badge } from '../components/common/Badge'
import { Button } from '../components/common/Button'
import { GoogleIcon } from '../components/common/GoogleIcon'
import { Input } from '../components/common/Input'
import { useAuth } from '../contexts/authContext'
import { getFriendlyAuthError, signInWithGoogle, signUpWithEmail } from '../services/authService'
import { getPasswordStrength, signupSchema } from '../utils/validation'

export function Signup() {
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
  const [signupInProgress, setSignupInProgress] = useState(false)
  const [googleSubmitting, setGoogleSubmitting] = useState(false)

  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(signupSchema),
    defaultValues: {
      fullName: '',
      email: '',
      password: '',
      confirmPassword: '',
      acceptTerms: false,
    },
    mode: 'onTouched',
  })

  const passwordValue = useWatch({ control, name: 'password', defaultValue: '' })
  const strength = getPasswordStrength(passwordValue)

  if (!authLoading && isAuthenticated && !signupInProgress) {
    return <Navigate to={redirectTo} replace />
  }

  async function onSubmit(data) {
    setAuthError('')
    setSignupInProgress(true)
    try {
      await signUpWithEmail(data)
      await refreshProfile()
      navigate(redirectTo, { replace: true })
    } catch (error) {
      setAuthError(getFriendlyAuthError(error))
    } finally {
      setSignupInProgress(false)
    }
  }

  async function handleGoogleSignIn() {
    setAuthError('')
    setGoogleSubmitting(true)
    setSignupInProgress(true)
    try {
      await signInWithGoogle({ rememberMe: true })
      await refreshProfile()
      navigate(redirectTo, { replace: true })
    } catch (error) {
      setAuthError(getFriendlyAuthError(error))
    } finally {
      setGoogleSubmitting(false)
      setSignupInProgress(false)
    }
  }

  return (
    <div className="max-w-md mx-auto px-4 sm:px-6 py-12 sm:py-16">
      <div className="rounded-2xl border border-border bg-surface p-6 sm:p-8 shadow-sm space-y-6">
        <div className="space-y-2">
          <Badge tone="primary">Account Registration</Badge>
          <h1 className="text-2xl font-extrabold tracking-tight text-text">
            Create your BACK2YOU account
          </h1>
          <p className="text-sm text-text-muted">
            Report lost or found items and manage ownership verification securely.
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
            label="Full name"
            type="text"
            autoComplete="name"
            icon={User}
            required
            placeholder="Alex Rivera"
            error={errors.fullName?.message}
            {...register('fullName')}
          />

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

          <div className="space-y-2">
            <label htmlFor="signup-password" className="block text-sm font-medium text-text">
              Password{' '}
              <span className="text-danger" aria-hidden="true">
                *
              </span>
            </label>

            <div className="relative">
              <Lock
                className="w-4 h-4 text-text-subtle absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="signup-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                aria-invalid={Boolean(errors.password)}
                aria-describedby={
                  errors.password
                    ? 'signup-password-error signup-password-strength'
                    : 'signup-password-strength'
                }
                placeholder="At least 8 characters"
                className={`w-full min-h-11 rounded-lg border bg-surface pl-10 pr-12 py-2 text-sm sm:text-base text-text placeholder:text-text-subtle transition-colors ${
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
                className="absolute right-0.5 top-1/2 -translate-y-1/2 w-11 h-11 inline-flex items-center justify-center rounded-md text-text-muted hover:text-text hover:bg-surface-muted cursor-pointer"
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
                id="signup-password-error"
                role="alert"
                className="text-xs font-medium text-danger"
              >
                {errors.password.message}
              </p>
            ) : null}

            {/* Password strength guidance */}
            <div
              id="signup-password-strength"
              aria-live="polite"
              className="rounded-lg border border-border bg-bg p-3 space-y-2"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="text-text-subtle">Password strength</span>
                <span className="font-semibold text-text">{strength.label}</span>
              </div>
              <div className="grid grid-cols-4 gap-1.5" aria-hidden="true">
                {[1, 2, 3, 4].map((level) => (
                  <div
                    key={level}
                    className={`h-1.5 rounded-full transition-colors ${
                      strength.score >= level
                        ? strength.score >= 3
                          ? 'bg-success'
                          : 'bg-warning'
                        : 'bg-border'
                    }`}
                  />
                ))}
              </div>
              {strength.checks.length > 0 ? (
                <ul className="space-y-1 pt-1">
                  {strength.checks.map((check) => (
                    <li
                      key={check.label}
                      className={`flex items-center gap-1.5 text-xs ${
                        check.met ? 'text-success' : 'text-text-subtle'
                      }`}
                    >
                      {check.met ? (
                        <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      ) : (
                        <Circle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      )}
                      <span>
                        <span className="sr-only">{check.met ? 'Met: ' : 'Not met: '}</span>
                        {check.label}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </div>

          <Input
            label="Confirm password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            icon={Lock}
            required
            placeholder="Re-enter your password"
            error={errors.confirmPassword?.message}
            {...register('confirmPassword')}
          />

          <div className="space-y-1.5 pt-1">
            <div className="flex items-center gap-2.5 min-h-11">
              <input
                id="accept-terms"
                type="checkbox"
                aria-invalid={Boolean(errors.acceptTerms)}
                aria-describedby={errors.acceptTerms ? 'accept-terms-error' : undefined}
                className="w-5 h-5 rounded border-border-strong accent-primary cursor-pointer shrink-0"
                {...register('acceptTerms')}
              />
              <label htmlFor="accept-terms" className="text-xs text-text-muted leading-relaxed py-2 cursor-pointer">
                I acknowledge the{' '}
                <Link to="/privacy" className="text-primary-text font-medium hover:underline">
                  Privacy &amp; Safety guidelines
                </Link>
                .
              </label>
            </div>
            {errors.acceptTerms ? (
              <p
                id="accept-terms-error"
                role="alert"
                className="text-xs font-medium text-danger"
              >
                {errors.acceptTerms.message}
              </p>
            ) : null}
          </div>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            disabled={isSubmitting || googleSubmitting || !isFirebaseConfigured}
            className="w-full"
          >
            {isSubmitting ? 'Creating account...' : 'Create account'}
          </Button>
        </form>

        <p className="text-sm text-center text-text-muted pt-2 border-t border-border">
          Already have an account?{' '}
          <Link
            to={
              safeQueryRedirect
                ? `/login?redirect=${encodeURIComponent(safeQueryRedirect)}`
                : '/login'
            }
            state={location.state}
            className="font-semibold text-primary-text hover:underline"
          >
            Sign in
          </Link>
        </p>
      </div>
    </div>
  )
}
