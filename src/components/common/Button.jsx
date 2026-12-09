import { forwardRef } from 'react'
import { Link } from 'react-router-dom'

const VARIANT_CLASSES = {
  primary:
    'bg-primary text-white hover:bg-primary-hover shadow-sm border border-transparent',
  secondary:
    'bg-secondary text-white hover:bg-secondary-hover shadow-sm border border-transparent',
  outline:
    'bg-surface text-text border border-border-strong hover:bg-surface-muted',
  ghost:
    'bg-transparent text-text-muted hover:text-text hover:bg-surface-muted border border-transparent',
}

const SIZE_CLASSES = {
  sm: 'min-h-10 px-3.5 py-1.5 text-sm gap-1.5',
  md: 'min-h-11 px-5 py-2.5 text-sm sm:text-base gap-2',
  lg: 'min-h-12 px-6 py-3 text-base gap-2.5',
}

export const Button = forwardRef(function Button(
  {
    children,
    variant = 'primary',
    size = 'md',
    to,
    href,
    className = '',
    type = 'button',
    disabled = false,
    ...rest
  },
  ref,
) {
  const baseClasses =
    'inline-flex items-center justify-center font-semibold rounded-lg transition-colors duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed select-none whitespace-nowrap'
  const composed = `${baseClasses} ${VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary} ${SIZE_CLASSES[size] || SIZE_CLASSES.md} ${className}`.trim()

  if (to) {
    return (
      <Link ref={ref} to={to} className={composed} {...rest}>
        {children}
      </Link>
    )
  }

  if (href) {
    return (
      <a ref={ref} href={href} className={composed} {...rest}>
        {children}
      </a>
    )
  }

  return (
    <button ref={ref} type={type} disabled={disabled} className={composed} {...rest}>
      {children}
    </button>
  )
})
