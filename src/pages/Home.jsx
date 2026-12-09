import { motion } from 'framer-motion'
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  Clock,
  FileSearch,
  Lock,
  MapPin,
  MessageSquare,
  PackageCheck,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { Badge } from '../components/common/Badge'
import { Button } from '../components/common/Button'

const TRUST_INDICATORS = [
  {
    title: 'Intelligent matching',
    description:
      'Compares item descriptions, visual cues, and campus context to surface relevant candidates.',
    icon: Sparkles,
  },
  {
    title: 'Privacy-conscious verification',
    description:
      'Private ownership details stay hidden from public listings until a claim is verified.',
    icon: ShieldCheck,
  },
  {
    title: 'Simple recovery process',
    description:
      'Structured steps guide reporters and finders from match discovery to safe handoff.',
    icon: CheckCircle2,
  },
]

const HOW_IT_WORKS_STEPS = [
  {
    step: '01',
    title: 'Report an item',
    description:
      'Submit a lost or found report with a clear description, approximate location, time, and an optional photo.',
  },
  {
    step: '02',
    title: 'Discover potential matches',
    description:
      'Review candidate reports surfaced by category, description similarity, and nearby campus zones.',
  },
  {
    step: '03',
    title: 'Verify ownership and reconnect',
    description:
      'Answer private verification prompts and coordinate a safe pickup through claim-linked messaging.',
  },
]

const FEATURES = [
  {
    title: 'Image-based matching',
    description:
      'Upload photos of found or missing items so visual attributes can be compared alongside text details.',
    icon: Camera,
  },
  {
    title: 'Intelligent description comparison',
    description:
      'Cross-references brand, colour, markings, and item traits even when reporters use different phrasing.',
    icon: FileSearch,
  },
  {
    title: 'Secure ownership verification',
    description:
      'Protects sensitive identifiers—like serial numbers or lock-screen details—for private claim checks.',
    icon: Lock,
  },
  {
    title: 'Location and time-based matching',
    description:
      'Prioritizes reports from the same building, transit stop, or timeframe to narrow down candidates.',
    icon: MapPin,
  },
  {
    title: 'Claim-linked communication',
    description:
      'Keeps conversations tied to an active claim so personal contact details are never exposed publicly.',
    icon: MessageSquare,
  },
  {
    title: 'Recovery tracking',
    description:
      'Follow each report from submission through verification and confirmed return with clear status updates.',
    icon: PackageCheck,
  },
]

export function Home() {
  return (
    <div>
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-border bg-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 lg:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
              className="lg:col-span-6 space-y-6"
            >
              <Badge tone="primary" icon={Sparkles}>
                AI-powered campus &amp; public space recovery
              </Badge>

              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-text leading-[1.12]">
                Lost something? Let&apos;s bring it{' '}
                <span className="text-primary-text">BACK2YOU</span>.
              </h1>

              <p className="text-base sm:text-lg text-text-muted max-w-xl leading-relaxed">
                Lost items shouldn&apos;t stay lost. Connect missing belongings with the people
                who found them through intelligent matching and secure ownership verification.
              </p>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
                <Button to="/report" variant="primary" size="lg">
                  Report an item
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Button>
                <Button to="/explore" variant="outline" size="lg">
                  <Search className="w-4 h-4" aria-hidden="true" />
                  Explore items
                </Button>
              </div>
            </motion.div>

            {/* Illustrative Product Preview */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.08 }}
              className="lg:col-span-6"
            >
              <div
                className="rounded-2xl border border-border bg-bg p-5 sm:p-6 shadow-md"
                aria-label="Illustrative matching scenario preview"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-border">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-text-subtle">
                      Match Preview
                    </span>
                  </div>
                  <Badge tone="secondary">Illustrative example &middot; Not live AI</Badge>
                </div>

                <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Fictional Lost Report */}
                  <div className="rounded-xl border border-border bg-surface p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <Badge tone="warning">Lost Report</Badge>
                      <span className="text-xs text-text-subtle">Sample #L-104</span>
                    </div>
                    <h2 className="text-base font-bold text-text">
                      Matte Black Wireless Earbuds Case
                    </h2>
                    <p className="text-xs text-text-muted leading-relaxed">
                      Left near the Science Library 2nd floor study tables. Small scuff on the
                      hinge.
                    </p>
                    <div className="pt-1 space-y-1 text-xs text-text-subtle">
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Science Library &middot; Floor 2</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Yesterday, ~4:30 PM</span>
                      </div>
                    </div>
                  </div>

                  {/* Fictional Found Report */}
                  <div className="rounded-xl border border-primary/30 bg-surface p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <Badge tone="success">Found Report</Badge>
                      <span className="text-xs text-text-subtle">Sample #F-209</span>
                    </div>
                    <h2 className="text-base font-bold text-text">
                      Black Earbuds Charging Case
                    </h2>
                    <p className="text-xs text-text-muted leading-relaxed">
                      Turned in at the Science Library front desk. Found beside power outlet
                      row B.
                    </p>
                    <div className="pt-1 space-y-1 text-xs text-text-subtle">
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Science Library Front Desk</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Yesterday, 5:15 PM</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-4 rounded-xl border border-border bg-surface-muted/70 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start sm:items-center gap-2.5">
                    <ShieldCheck
                      className="w-5 h-5 text-primary-text shrink-0 mt-0.5 sm:mt-0"
                      aria-hidden="true"
                    />
                    <p className="text-xs text-text-muted">
                      <strong className="text-text font-semibold">
                        Private verification step:
                      </strong>{' '}
                      Owner confirms sticker or serial details before handoff.
                    </p>
                  </div>
                  <Button to="/explore" variant="outline" size="sm" className="shrink-0">
                    Browse examples
                  </Button>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Trust Indicators */}
      <section aria-labelledby="trust-heading" className="border-b border-border bg-bg">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
          <h2 id="trust-heading" className="sr-only">
            Why BACK2YOU
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {TRUST_INDICATORS.map((item) => {
              const Icon = item.icon
              return (
                <div
                  key={item.title}
                  className="flex items-start gap-4 p-5 rounded-xl border border-border bg-surface shadow-sm"
                >
                  <div className="w-10 h-10 rounded-lg bg-primary-soft text-primary-text flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-base font-bold text-text">{item.title}</h3>
                    <p className="text-sm text-text-muted leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section
        id="how-it-works"
        aria-labelledby="how-it-works-heading"
        className="py-16 sm:py-20 bg-surface border-b border-border scroll-mt-16"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl space-y-3">
            <Badge tone="secondary">How it works</Badge>
            <h2
              id="how-it-works-heading"
              className="text-2xl sm:text-3xl font-extrabold tracking-tight text-text"
            >
              Three clear steps from report to recovery
            </h2>
            <p className="text-base text-text-muted">
              Designed for stressful moments when something important goes missing—fast to
              submit, careful with your privacy.
            </p>
          </div>

          <ol className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6">
            {HOW_IT_WORKS_STEPS.map((item) => (
              <li
                key={item.step}
                className="rounded-xl border border-border bg-bg p-6 flex flex-col justify-between space-y-4"
              >
                <div className="space-y-3">
                  <span className="inline-flex items-center justify-center px-2.5 py-1 rounded-md bg-primary-soft text-primary-text text-xs font-bold tracking-wide">
                    Step {item.step}
                  </span>
                  <h3 className="text-lg font-bold text-text">{item.title}</h3>
                  <p className="text-sm text-text-muted leading-relaxed">
                    {item.description}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Features Section */}
      <section
        id="features"
        aria-labelledby="features-heading"
        className="py-16 sm:py-20 bg-bg border-b border-border scroll-mt-16"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl space-y-3">
            <Badge tone="primary">Platform capabilities</Badge>
            <h2
              id="features-heading"
              className="text-2xl sm:text-3xl font-extrabold tracking-tight text-text"
            >
              Built for accurate matching and safe handoffs
            </h2>
            <p className="text-base text-text-muted">
              Every capability is structured around protecting ownership proof while helping
              legitimate owners find their belongings.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {FEATURES.map((feature) => {
              const Icon = feature.icon
              return (
                <article
                  key={feature.title}
                  className="rounded-xl border border-border bg-surface p-6 shadow-sm space-y-3"
                >
                  <div className="w-11 h-11 rounded-lg bg-secondary-soft text-secondary-text flex items-center justify-center">
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <h3 className="text-lg font-bold text-text">{feature.title}</h3>
                  <p className="text-sm text-text-muted leading-relaxed">
                    {feature.description}
                  </p>
                </article>
              )
            })}
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section aria-labelledby="final-cta-heading" className="py-16 sm:py-20 bg-surface">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="rounded-2xl border border-border bg-bg p-8 sm:p-12 text-center space-y-6 shadow-sm">
            <h2
              id="final-cta-heading"
              className="text-2xl sm:text-3xl font-extrabold tracking-tight text-text"
            >
              Every lost item deserves a way back.
            </h2>
            <p className="text-base text-text-muted max-w-xl mx-auto">
              Whether you misplaced something on campus or turned in an item you found,
              start a structured report in under two minutes.
            </p>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 pt-1">
              <Button to="/report?type=lost" variant="primary" size="lg">
                Report lost item
              </Button>
              <Button to="/report?type=found" variant="secondary" size="lg">
                Report found item
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
