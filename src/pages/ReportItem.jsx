import { useState } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  HelpCircle,
  Loader2,
  Lock,
  LogIn,
  MapPin,
  PackageSearch,
  Sparkles,
} from 'lucide-react'
import { Badge } from '../components/common/Badge'
import { Button } from '../components/common/Button'
import { Input } from '../components/common/Input'
import { Select } from '../components/common/Select'
import { ImageUploader } from '../components/items/ImageUploader'
import { useAuth } from '../contexts/authContext'
import { analyzeImageFile } from '../services/aiService'
import {
  getItemCategories,
  getItemLocations,
  submitItemReport,
} from '../services/itemService'
import { reportItemSchema } from '../utils/validation'

const STEPS = [
  { id: 1, label: 'Report type' },
  { id: 2, label: 'Item details' },
  { id: 3, label: 'Photo' },
  { id: 4, label: 'Review' },
]

export function ReportItem() {
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const { user, profile, loading: authLoading, isAuthenticated } = useAuth()

  const initialType =
    searchParams.get('type') === 'found'
      ? 'found'
      : searchParams.get('type') === 'lost'
        ? 'lost'
        : ''

  const [step, setStep] = useState(1)
  const [imageFile, setImageFile] = useState(null)
  const [aiAttributes, setAiAttributes] = useState(null)
  const [analyzingImage, setAnalyzingImage] = useState(false)
  const [analyzeError, setAnalyzeError] = useState('')
  const [privateHint, setPrivateHint] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [submissionResult, setSubmissionResult] = useState(null)

  const categories = getItemCategories()
  const locations = getItemLocations()

  const {
    register,
    handleSubmit,
    trigger,
    control,
    setValue,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(reportItemSchema),
    defaultValues: {
      reportType: initialType,
      title: '',
      category: '',
      description: '',
      location: '',
      locationDetail: '',
      dateTime: '',
    },
    mode: 'onTouched',
  })

  const values = useWatch({ control })

  async function handleNextStep() {
    if (step === 1) {
      const valid = await trigger('reportType')
      if (!valid) return
      setStep(2)
      return
    }
    if (step === 2) {
      const valid = await trigger([
        'title',
        'category',
        'description',
        'location',
        'locationDetail',
        'dateTime',
      ])
      if (!valid) return
      setStep(3)
      return
    }
    if (step === 3) {
      setStep(4)
    }
  }

  function handlePrevStep() {
    setSubmitError('')
    setStep((prev) => Math.max(1, prev - 1))
  }

  async function onSubmit(data) {
    if (!user?.uid) {
      setSubmitError('Please sign in before submitting a report.')
      return
    }

    setSubmitting(true)
    setSubmitError('')

    try {
      const result = await submitItemReport({
        ...data,
        privateHint,
        imageFile,
        aiAttributes,
        user: {
          uid: user.uid,
          displayName: profile?.displayName || user.displayName || '',
          email: user.email || '',
        },
      })
      setSubmissionResult(result)
    } catch (err) {
      setSubmitError(
        err?.message || 'Unable to submit your report right now. Please try again.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  function handleStartOver() {
    reset({
      reportType: '',
      title: '',
      category: '',
      description: '',
      location: '',
      locationDetail: '',
      dateTime: '',
    })
    setPrivateHint('')
    setImageFile(null)
    setAiAttributes(null)
    setAnalyzeError('')
    setSubmitError('')
    setSubmissionResult(null)
    setStep(1)
  }

  async function handleAnalyzePhoto() {
    if (!imageFile || analyzingImage) return
    setAnalyzingImage(true)
    setAnalyzeError('')
    try {
      const res = await analyzeImageFile(imageFile, values.title || '')
      if (res?.attributes) {
        setAiAttributes(res.attributes)
      }
    } catch (err) {
      setAnalyzeError(
        err?.message || 'Unable to analyze the image right now. You can continue without AI analysis.',
      )
    } finally {
      setAnalyzingImage(false)
    }
  }

  function handleApplyAiSuggestions() {
    if (!aiAttributes) return
    if (aiAttributes.category && categories.includes(aiAttributes.category)) {
      setValue('category', aiAttributes.category, { shouldValidate: true })
    }
    if (aiAttributes.structured_description) {
      const currentDesc = (values.description || '').trim()
      const nextDesc = currentDesc
        ? `${currentDesc} ${aiAttributes.structured_description}`.slice(0, 600)
        : aiAttributes.structured_description.slice(0, 600)
      setValue('description', nextDesc, { shouldValidate: true })
    }
  }

  if (authLoading) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div
          role="status"
          aria-live="polite"
          className="rounded-2xl border border-border bg-surface p-8 animate-pulse space-y-4"
        >
          <span className="sr-only">Checking sign-in status...</span>
          <div className="h-6 w-40 rounded bg-surface-muted" />
          <div className="h-8 w-2/3 rounded bg-surface-muted" />
          <div className="h-32 w-full rounded-xl bg-surface-muted" />
        </div>
      </div>
    )
  }

  if (!isAuthenticated) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div className="rounded-2xl border border-border bg-surface p-6 sm:p-10 shadow-sm space-y-6 text-center">
          <div className="w-12 h-12 rounded-xl bg-primary-soft text-primary-text flex items-center justify-center mx-auto">
            <LogIn className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <Badge tone="primary">Authentication required</Badge>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-text">
              Sign in to report an item
            </h1>
            <p className="text-sm sm:text-base text-text-muted max-w-lg mx-auto">
              Signing in lets you attach a protected private verification hint, track
              potential matches, and receive ownership claims securely.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row justify-center gap-3 pt-2">
            <Button
              to={`/login?redirect=${encodeURIComponent(`${location.pathname}${location.search}`)}`}
              variant="primary"
              size="lg"
            >
              Sign in
            </Button>
            <Button
              to={`/signup?redirect=${encodeURIComponent(`${location.pathname}${location.search}`)}`}
              variant="outline"
              size="lg"
            >
              Create account
            </Button>
          </div>
          <div>
            <Button to="/explore" variant="ghost" size="sm">
              Browse existing reports instead
            </Button>
          </div>
        </div>
      </div>
    )
  }

  if (submissionResult) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div className="rounded-2xl border border-border bg-surface p-6 sm:p-10 shadow-sm space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-success-soft text-success flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
            </div>
            <div>
              <Badge tone="success">Report published</Badge>
              <h1 className="text-xl sm:text-2xl font-extrabold text-text mt-1">
                Item report submitted
              </h1>
            </div>
          </div>

          <p className="text-sm text-text-muted leading-relaxed">
            Your report is now live and searchable in Explore. Any private verification
            hint you added is stored separately and hidden from public listings.
          </p>

          <dl className="rounded-xl border border-border bg-bg p-5 space-y-3 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-text-subtle">Report ID</dt>
              <dd className="font-semibold text-text font-mono text-xs sm:text-sm">
                {submissionResult.id}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-text-subtle">Report Type</dt>
              <dd className="font-semibold text-text capitalize">
                {submissionResult.reportType}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-text-subtle">Item Name</dt>
              <dd className="font-semibold text-text">{submissionResult.title}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-text-subtle">Category</dt>
              <dd className="font-semibold text-text">{submissionResult.category}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-text-subtle">Location</dt>
              <dd className="font-semibold text-text">{submissionResult.location}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-text-subtle">Photo Attached</dt>
              <dd className="font-semibold text-text">
                {submissionResult.hasImage ? 'Yes' : 'No'}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-text-subtle">Private Verification Hint</dt>
              <dd className="font-semibold text-text">
                {submissionResult.hasPrivateVerification ? 'Stored privately' : 'None'}
              </dd>
            </div>
          </dl>

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <Button
              to={`/item/${submissionResult.id}`}
              variant="primary"
              className="flex-1"
            >
              View published report
            </Button>
            <Button to="/explore" variant="outline">
              Explore reports
            </Button>
            <Button variant="ghost" onClick={handleStartOver}>
              Report another
            </Button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-8">
      <div className="space-y-2">
        <Badge tone="primary" icon={PackageSearch}>
          Structured report flow
        </Badge>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-text">
          Report a Lost or Found Item
        </h1>
        <p className="text-sm sm:text-base text-text-muted">
          Provide accurate details to help surface potential matches while keeping private
          verification evidence protected.
        </p>
      </div>

      {/* Step Progress Indicator */}
      <nav aria-label="Report progress">
        <ol className="grid grid-cols-4 gap-2 sm:gap-3">
          {STEPS.map((item) => {
            const isCurrent = item.id === step
            const isCompleted = item.id < step
            return (
              <li
                key={item.id}
                aria-current={isCurrent ? 'step' : undefined}
                className={`rounded-xl border px-3 py-2.5 text-xs sm:text-sm transition-colors ${
                  isCurrent
                    ? 'border-primary bg-primary-soft text-primary-text font-semibold'
                    : isCompleted
                      ? 'border-success/30 bg-success-soft text-success font-medium'
                      : 'border-border bg-surface text-text-subtle'
                }`}
              >
                <span className="flex items-center gap-1 text-[11px] uppercase tracking-wider opacity-80">
                  {isCompleted ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  ) : null}
                  Step {item.id}
                  {isCompleted ? <span className="sr-only"> (completed)</span> : null}
                </span>
                <span className="truncate block">{item.label}</span>
              </li>
            )
          })}
        </ol>
      </nav>

      <form
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="rounded-2xl border border-border bg-surface p-6 sm:p-8 shadow-sm space-y-6"
      >
        {step === 1 ? (
          <fieldset className="space-y-4">
            <legend className="text-lg sm:text-xl font-bold text-text">
              What would you like to report?
            </legend>
            <p className="text-sm text-text-muted">
              Choose whether you misplaced a belonging or found an item someone else may be
              looking for.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <button
                type="button"
                onClick={() =>
                  setValue('reportType', 'lost', { shouldValidate: true })
                }
                aria-pressed={values.reportType === 'lost'}
                className={`text-left rounded-xl border-2 p-5 transition-colors cursor-pointer space-y-2 ${
                  values.reportType === 'lost'
                    ? 'border-primary bg-primary-soft/60'
                    : 'border-border bg-bg hover:border-border-strong'
                }`}
              >
                <div className="flex items-center justify-between">
                  <HelpCircle className="w-5 h-5 text-warning" aria-hidden="true" />
                  {values.reportType === 'lost' ? (
                    <Badge tone="primary">Selected</Badge>
                  ) : null}
                </div>
                <p className="text-base font-bold text-text">I lost something.</p>
                <p className="text-xs text-text-muted leading-relaxed">
                  Report a missing belonging and check for matching found items.
                </p>
              </button>

              <button
                type="button"
                onClick={() =>
                  setValue('reportType', 'found', { shouldValidate: true })
                }
                aria-pressed={values.reportType === 'found'}
                className={`text-left rounded-xl border-2 p-5 transition-colors cursor-pointer space-y-2 ${
                  values.reportType === 'found'
                    ? 'border-primary bg-primary-soft/60'
                    : 'border-border bg-bg hover:border-border-strong'
                }`}
              >
                <div className="flex items-center justify-between">
                  <CheckCircle2 className="w-5 h-5 text-success" aria-hidden="true" />
                  {values.reportType === 'found' ? (
                    <Badge tone="primary">Selected</Badge>
                  ) : null}
                </div>
                <p className="text-base font-bold text-text">I found something.</p>
                <p className="text-xs text-text-muted leading-relaxed">
                  Log an item you discovered so its owner can verify and reclaim it.
                </p>
              </button>
            </div>

            {errors.reportType ? (
              <p role="alert" className="text-xs font-medium text-danger">
                {errors.reportType.message}
              </p>
            ) : null}
          </fieldset>
        ) : null}

        {step === 2 ? (
          <div className="space-y-5">
            <h2 className="text-lg sm:text-xl font-bold text-text">Item Details</h2>

            <Input
              label="Item name"
              required
              placeholder="e.g., Matte Black Wireless Earbuds Case"
              error={errors.title?.message}
              {...register('title')}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Select
                label="Category"
                required
                options={[
                  { value: '', label: 'Select a category' },
                  ...categories.map((cat) => ({ value: cat, label: cat })),
                ]}
                error={errors.category?.message}
                {...register('category')}
              />

              <Input
                label="Approximate date and time"
                type="datetime-local"
                required
                error={errors.dateTime?.message}
                {...register('dateTime')}
              />
            </div>

            <div className="space-y-2.5">
              <Input
                label="Campus or area location"
                required
                icon={MapPin}
                list="campus-location-suggestions"
                placeholder="Type any campus building, gate, hostel, or pick below..."
                hint="Enter any exact location on campus or choose a common spot below."
                error={errors.location?.message}
                {...register('location')}
              />
              <datalist id="campus-location-suggestions">
                {locations.map((loc) => (
                  <option key={loc} value={loc} />
                ))}
              </datalist>

              <div className="flex flex-wrap gap-1.5" aria-label="Common campus locations">
                {locations.map((loc) => {
                  const isSelected = values.location?.trim() === loc
                  return (
                    <button
                      key={loc}
                      type="button"
                      onClick={() =>
                        setValue('location', loc, { shouldValidate: true, shouldTouch: true })
                      }
                      aria-pressed={isSelected}
                      className={`min-h-11 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                        isSelected
                          ? 'border-primary bg-primary-soft text-primary-text font-semibold'
                          : 'border-border bg-bg text-text-muted hover:text-text hover:border-border-strong'
                      }`}
                    >
                      {loc}
                    </button>
                  )
                })}
              </div>
            </div>

            <Input
              label="Specific spot or landmark (optional)"
              placeholder="e.g., 2nd floor quiet table near window, Shuttle Bay 2, Room 302"
              error={errors.locationDetail?.message}
              {...register('locationDetail')}
            />

            <div className="space-y-1.5">
              <label htmlFor="item-description" className="block text-sm font-medium text-text">
                Public description{' '}
                <span className="text-danger" aria-hidden="true">
                  *
                </span>
              </label>
              <textarea
                id="item-description"
                rows={4}
                placeholder="Describe color, brand, size, and general condition. Keep secret identifiers (like PINs or serial numbers) in the private hint below."
                aria-invalid={Boolean(errors.description)}
                aria-describedby={errors.description ? 'item-description-error' : undefined}
                className={`w-full rounded-lg border bg-surface px-3.5 py-2.5 text-sm sm:text-base text-text placeholder:text-text-subtle transition-colors ${
                  errors.description
                    ? 'border-danger focus-visible:outline-danger'
                    : 'border-border-strong hover:border-text-subtle'
                }`}
                {...register('description')}
              />
              {errors.description ? (
                <p
                  id="item-description-error"
                  role="alert"
                  className="text-xs font-medium text-danger"
                >
                  {errors.description.message}
                </p>
              ) : null}
            </div>

            <div className="rounded-xl border border-border bg-surface-muted/50 p-4 space-y-2">
              <label
                htmlFor="private-verification-hint"
                className="flex items-center gap-2 text-sm font-medium text-text"
              >
                <Lock className="w-4 h-4 text-primary-text" aria-hidden="true" />
                Private verification hint{' '}
                <span className="text-xs font-normal text-text-subtle">(optional)</span>
              </label>
              <textarea
                id="private-verification-hint"
                rows={2}
                maxLength={400}
                value={privateHint}
                onChange={(e) => setPrivateHint(e.target.value)}
                aria-describedby="private-verification-hint-help"
                placeholder="e.g., Custom Bluetooth device name, sticker inside lid, or initials engraved on back (never shown publicly)."
                className="w-full rounded-lg border border-border-strong bg-surface px-3.5 py-2 text-sm text-text placeholder:text-text-subtle hover:border-text-subtle transition-colors"
              />
              <p id="private-verification-hint-help" className="text-xs text-text-muted">
                Stored in a private verification record visible only to you. Never
                displayed on public listings.
              </p>
            </div>
          </div>
        ) : null}

        {step === 3 ? (
          <div className="space-y-4">
            <h2 className="text-lg sm:text-xl font-bold text-text">Upload Item Image</h2>
            <p className="text-sm text-text-muted">
              A clear photo helps confirm visual traits. You can skip this step if you do
              not have a photo available.
            </p>
            <ImageUploader
              file={imageFile}
              onFileChange={(nextFile) => {
                setImageFile(nextFile)
                setAiAttributes(null)
                setAnalyzeError('')
              }}
            />

            {imageFile ? (
              <div className="rounded-xl border border-border bg-bg p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <p className="text-sm font-semibold text-text flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-primary-text" aria-hidden="true" />
                      AI Visual Attribute Extraction
                    </p>
                    <p className="text-xs text-text-muted">
                      Extract colors, category, and visible traits to improve candidate
                      matching.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={analyzingImage}
                    onClick={handleAnalyzePhoto}
                  >
                    {analyzingImage ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        Analyzing...
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4" aria-hidden="true" />
                        Analyze photo with AI
                      </>
                    )}
                  </Button>
                </div>

                {analyzeError ? (
                  <p role="alert" className="text-xs font-medium text-danger">
                    {analyzeError}
                  </p>
                ) : null}

                {aiAttributes ? (
                  <div className="rounded-lg border border-border bg-surface p-3.5 space-y-2 text-xs">
                    <div className="flex flex-wrap gap-1.5">
                      <Badge tone="primary">{aiAttributes.category}</Badge>
                      {(aiAttributes.primary_colors || []).map((color) => (
                        <Badge key={color} tone="neutral">
                          {color}
                        </Badge>
                      ))}
                      {(aiAttributes.visible_attributes || []).slice(0, 4).map((attr) => (
                        <Badge key={attr} tone="secondary">
                          {attr}
                        </Badge>
                      ))}
                    </div>
                    <p className="text-text-muted leading-relaxed">
                      <strong className="text-text">Extracted summary:</strong>{' '}
                      {aiAttributes.structured_description}
                    </p>
                    <div className="pt-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={handleApplyAiSuggestions}
                      >
                        Append extracted summary to description
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}

        {step === 4 ? (
          <div className="space-y-5">
            <h2 className="text-lg sm:text-xl font-bold text-text">Review Your Report</h2>

            <dl className="rounded-xl border border-border bg-bg p-5 space-y-3 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-text-subtle">Report Type</dt>
                <dd className="font-semibold text-text capitalize">
                  {values.reportType === 'lost' ? 'Lost item' : 'Found item'}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-text-subtle">Item Name</dt>
                <dd className="font-semibold text-text">{values.title}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-text-subtle">Category</dt>
                <dd className="font-semibold text-text">{values.category}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-text-subtle">Location</dt>
                <dd className="font-semibold text-text text-right">
                  {values.location}
                  {values.locationDetail?.trim() ? ` (${values.locationDetail.trim()})` : ''}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-text-subtle">Approximate Date &amp; Time</dt>
                <dd className="font-semibold text-text">{values.dateTime}</dd>
              </div>
              <div className="pt-2 border-t border-border space-y-1">
                <dt className="text-text-subtle">Public Description</dt>
                <dd className="text-text leading-relaxed">{values.description}</dd>
              </div>
              <div className="pt-2 border-t border-border space-y-1">
                <dt className="text-text-subtle flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-primary-text" aria-hidden="true" />
                  Private Verification Hint (never public)
                </dt>
                <dd className="text-text leading-relaxed">
                  {privateHint.trim() ? privateHint.trim() : 'None provided'}
                </dd>
              </div>
              <div className="pt-2 border-t border-border flex justify-between gap-4">
                <dt className="text-text-subtle">Photo</dt>
                <dd className="font-semibold text-text">
                  {imageFile ? imageFile.name : 'None attached'}
                </dd>
              </div>
            </dl>

            {submitError ? (
              <div
                role="alert"
                className="rounded-xl border border-danger/30 bg-danger-soft/60 p-4 flex items-start gap-2.5 text-sm text-danger"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{submitError}</span>
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Navigation Controls */}
        <div className="pt-4 border-t border-border flex items-center justify-between gap-3">
          {step > 1 ? (
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={handlePrevStep}
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              Previous
            </Button>
          ) : (
            <div />
          )}

          {step < 4 ? (
            <Button type="button" variant="primary" onClick={handleNextStep}>
              Next
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Button>
          ) : (
            <Button type="submit" variant="primary" disabled={submitting}>
              {submitting ? 'Submitting report...' : 'Submit report'}
            </Button>
          )}
        </div>
      </form>
    </div>
  )
}
