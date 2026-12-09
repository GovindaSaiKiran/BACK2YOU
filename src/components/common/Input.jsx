import { forwardRef, useId } from 'react'

export const Input = forwardRef(function Input(
  {
    label,
    id: providedId,
    error,
    hint,
    icon: Icon,
    className = '',
    containerClassName = '',
    ...rest
  },
  ref,
) {
  const generatedId = useId()
  const id = providedId || generatedId
  const errorId = error ? `${id}-error` : undefined
  const hintId = hint ? `${id}-hint` : undefined
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined

  return (
    <div className={`space-y-1.5 ${containerClassName}`.trim()}>
      {label ? (
        <label htmlFor={id} className="block text-sm font-medium text-text">
          {label}
          {rest.required ? (
            <span className="text-danger ml-0.5" aria-hidden="true">
              *
            </span>
          ) : null}
        </label>
      ) : null}

      <div className="relative">
        {Icon ? (
          <Icon
            className="w-4 h-4 text-text-subtle absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
        ) : null}
        <input
          ref={ref}
          id={id}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          className={`w-full min-h-11 rounded-lg border bg-surface px-3.5 py-2 text-sm sm:text-base text-text placeholder:text-text-subtle transition-colors ${
            Icon ? 'pl-10' : ''
          } ${
            error
              ? 'border-danger focus-visible:outline-danger'
              : 'border-border-strong hover:border-text-subtle'
          } ${className}`.trim()}
          {...rest}
        />
      </div>

      {hint && !error ? (
        <p id={hintId} className="text-xs text-text-subtle">
          {hint}
        </p>
      ) : null}

      {error ? (
        <p id={errorId} role="alert" className="text-xs font-medium text-danger">
          {error}
        </p>
      ) : null}
    </div>
  )
})
