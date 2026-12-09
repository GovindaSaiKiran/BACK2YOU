import { useEffect, useId, useRef, useState } from 'react'
import { ImagePlus, Trash2, Upload } from 'lucide-react'
import { Button } from '../common/Button'
import { validateImageFile } from '../../utils/validation'

export function ImageUploader({ file, onFileChange }) {
  const inputId = useId()
  const errorId = `${inputId}-error`
  const fileInputRef = useRef(null)
  const previewUrlRef = useRef('')
  const [error, setError] = useState('')
  const [previewUrl, setPreviewUrl] = useState('')

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current)
      }
    }
  }, [])

  function updatePreview(nextFile) {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current)
      previewUrlRef.current = ''
    }
    if (nextFile) {
      const nextUrl = URL.createObjectURL(nextFile)
      previewUrlRef.current = nextUrl
      setPreviewUrl(nextUrl)
    } else {
      setPreviewUrl('')
    }
  }

  function handleSelect(event) {
    const selected = event.target.files?.[0]
    if (!selected) return

    const validationError = validateImageFile(selected)
    if (validationError) {
      setError(validationError)
      updatePreview(null)
      onFileChange(null)
      event.target.value = ''
      return
    }

    setError('')
    updatePreview(selected)
    onFileChange(selected)
  }

  function handleRemove() {
    setError('')
    updatePreview(null)
    onFileChange(null)
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  return (
    <div className="space-y-3">
      <label htmlFor={inputId} className="block text-sm font-medium text-text">
        Item photo <span className="text-text-subtle font-normal">(optional)</span>
      </label>

      <input
        ref={fileInputRef}
        id={inputId}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleSelect}
        aria-describedby={error ? errorId : `${inputId}-hint`}
        className="sr-only"
      />

      {!file ? (
        <div className="rounded-xl border-2 border-dashed border-border-strong bg-surface-muted/40 p-6 sm:p-8 text-center space-y-3">
          <div className="w-11 h-11 rounded-xl bg-primary-soft text-primary-text flex items-center justify-center mx-auto">
            <ImagePlus className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-medium text-text">
              Add a photo to support visual matching
            </p>
            <p id={`${inputId}-hint`} className="text-xs text-text-subtle">
              JPEG, PNG, or WebP up to 5 MB. Avoid uploading photos that reveal sensitive
              ID numbers.
            </p>
          </div>
          <div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="w-4 h-4" aria-hidden="true" />
              Choose image file
            </Button>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-border bg-surface p-4 space-y-4">
          <div className="aspect-16/10 max-h-72 w-full rounded-lg overflow-hidden bg-surface-muted border border-border">
            {previewUrl ? (
              <img
                src={previewUrl}
                alt={`Preview of ${file.name}`}
                className="w-full h-full object-contain"
              />
            ) : null}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-text truncate">{file.name}</p>
              <p className="text-xs text-text-subtle">
                {(file.size / 1024).toFixed(0)} KB &middot; {file.type}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
              >
                Replace
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={handleRemove}>
                <Trash2 className="w-4 h-4 text-danger" aria-hidden="true" />
                Remove
              </Button>
            </div>
          </div>
        </div>
      )}

      {error ? (
        <p id={errorId} role="alert" className="text-xs font-medium text-danger">
          {error}
        </p>
      ) : null}
    </div>
  )
}
