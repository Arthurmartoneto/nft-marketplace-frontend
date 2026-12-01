import * as React from 'react'
import { cn } from '@/lib/utils'

/**
 * `light`: campo branco dos formulários (login, cadastro, pagamento), como no layout.
 * `dark`: controles sobre o fundo da página (filtros e ordenação do catálogo).
 */
type Tone = 'light' | 'dark'

const base =
  'w-full rounded-[var(--radius-sm)] border px-3 text-sm transition-[border-color,box-shadow] duration-200 disabled:opacity-60 aria-[invalid=true]:border-danger aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-danger/60'

const tones: Record<Tone, string> = {
  light: 'border-border bg-transparent text-foreground placeholder:text-secondary hover:border-secondary focus:border-accent',
  dark: 'border-border bg-transparent text-foreground placeholder:text-secondary hover:border-secondary focus:border-accent',
}

export function Input({ className, tone = 'light', ...props }: React.ComponentProps<'input'> & { tone?: Tone }) {
  return <input className={cn(base, tones[tone], 'h-10', className)} {...props} />
}

export function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
  return <textarea className={cn(base, tones.light, 'min-h-28 py-3', className)} {...props} />
}

export function NativeSelect({ className, tone = 'light', ...props }: React.ComponentProps<'select'> & { tone?: Tone }) {
  return (
    <select
      className={cn(base, tones[tone], 'select-chevron h-10 cursor-pointer bg-background pr-10', className)}
      {...props}
    />
  )
}
