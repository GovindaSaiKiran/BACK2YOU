import { useId, useRef } from 'react'
import { X } from 'lucide-react'
import { useFocusTrap } from '../../hooks/useFocusTrap'

export function Modal({ isOpen, onClose, title, children }) {
  const titleId = useId()
  const dialogRef = useRef(null)
  const closeRef = useRef(null)

  useFocusTrap({
    isOpen,
    containerRef: dialogRef,
    initialFocusRef: closeRef,
    onClose,
  })

  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div
        className="fixed inset-0 bg-black/55 backdrop-blur-xs"
        onClick={() => onClose?.()}
        aria-hidden="true"
      />
      <div
        ref={dialogRef}
        className="relative z-10 w-full max-w-lg rounded-2xl border border-border bg-surface shadow-lg overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <h2 id={titleId} className="text-lg font-bold text-text">
            {title}
          </h2>
          <button
            ref={closeRef}
            type="button"
            onClick={() => onClose?.()}
            aria-label="Close dialog"
            className="inline-flex items-center justify-center w-10 h-10 rounded-lg border border-border bg-surface text-text hover:bg-surface-muted transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
        <div className="p-6 max-h-[80dvh] overflow-y-auto">{children}</div>
      </div>
    </div>
  )
}
