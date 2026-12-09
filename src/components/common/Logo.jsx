import { Link } from 'react-router-dom'

export function Logo({ to = '/', className = '' }) {
  return (
    <Link
      to={to}
      className={`inline-flex items-center gap-2.5 text-text font-extrabold tracking-tight text-lg sm:text-xl rounded-lg py-1 ${className}`.trim()}
      aria-label="BACK2YOU home"
    >
      <span
        className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-primary text-white shadow-sm shrink-0"
        aria-hidden="true"
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M9 14 4 9l5-5" />
          <path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5v0a5.5 5.5 0 0 1-5.5 5.5H11" />
        </svg>
      </span>
      <span className="flex items-baseline">
        <span>BACK</span>
        <span className="text-primary-text">2</span>
        <span>YOU</span>
      </span>
    </Link>
  )
}
