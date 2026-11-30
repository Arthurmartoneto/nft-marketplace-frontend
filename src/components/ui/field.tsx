import * as React from 'react'
import { cn } from '@/lib/utils'

export interface FieldA11y {
  id: string
  'aria-invalid': boolean
  'aria-describedby'?: string
}

interface FieldProps {
  id: string
  label: string
  error?: string
  hint?: string
  className?: string
  /** Recebe os atributos que ligam label, dica e erro ao controle. */
  children: (a11y: FieldA11y) => React.ReactNode
}

/** Campo com label, dica e erro associados (aria-describedby). */
export function Field({ id, label, error, hint, className, children }: FieldProps) {
  const hintId = hint ? `${id}-hint` : undefined
  const errorId = error ? `${id}-error` : undefined
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      {children({ id, 'aria-invalid': !!error, 'aria-describedby': describedBy })}
      {hint && (
        <p id={hintId} className="text-sm text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-sm text-danger">
          <span aria-hidden>⚠ </span>
          {error}
        </p>
      )}
    </div>
  )
}
