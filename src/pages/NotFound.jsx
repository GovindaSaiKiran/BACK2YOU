import { Button } from '../components/common/Button'

export function NotFound() {
  return (
    <section className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-20 text-center space-y-5">
      <p className="text-sm font-bold uppercase tracking-wider text-primary-text">404</p>
      <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-text">
        Page not found
      </h1>
      <p className="text-base text-text-muted">
        The page you are looking for does not exist or may have moved.
      </p>
      <div className="pt-2 flex justify-center gap-3">
        <Button to="/" variant="primary">
          Return home
        </Button>
        <Button to="/explore" variant="outline">
          Explore items
        </Button>
      </div>
    </section>
  )
}
