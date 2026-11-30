import * as React from 'react'
import { cn } from '@/lib/utils'

const base =
  'w-full rounded-[var(--radius-lg)] border border-border bg-white px-5 text-base text-[#2b2b2b] placeholder:text-[#6b6b6b] disabled:opacity-60 aria-[invalid=true]:border-danger aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-danger/60'

export function Input({ className, ...props }: React.ComponentProps<'input'>) {
  return <input className={cn(base, 'h-12', className)} {...props} />
}

export function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
  return <textarea className={cn(base, 'min-h-28 py-3', className)} {...props} />
}

export function NativeSelect({ className, ...props }: React.ComponentProps<'select'>) {
  return <select className={cn(base, 'h-12 pr-3', className)} {...props} />
}
