import { forwardRef, useId } from 'react'

export const Select = forwardRef(function Select(
  {
    label,
    id: providedId,
    options = [],
    error,
    className = '',
    containerClassName = '',
    ...rest
  },
  ref,
) {
  const generatedId = useId()
  const id = providedId || generatedId
  const errorId = error ? `${id}-error` : undefined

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

      <select
        ref={ref}
        id={id}
        aria-invalid={Boolean(error)}
        aria-describedby={errorId}
        className={`w-full min-h-11 rounded-lg border bg-surface px-3.5 py-2 text-sm sm:text-base text-text transition-colors cursor-pointer ${
          error
            ? 'border-danger focus-visible:outline-danger'
            : 'border-border-strong hover:border-text-subtle'
        } ${className}`.trim()}
        {...rest}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>

      {error ? (
        <p id={errorId} role="alert" className="text-xs font-medium text-danger">
          {error}
        </p>
      ) : null}
    </div>
  )
})
