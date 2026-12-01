import { cva, type VariantProps } from 'class-variance-authority'
import { Checkbox as C } from 'radix-ui'
import { AlertTriangle, Check, CheckCircle2, Info, XCircle } from 'lucide-react'
import { cn } from '@/lib/utils'

/** Placeholder com shimmer; respeita prefers-reduced-motion (index.css). */
export function Skeleton({ className, ...props }: React.ComponentProps<'div'>) {
  return <div aria-hidden className={cn('skeleton rounded-[var(--radius-sm)]', className)} {...props} />
}

const badge = cva('inline-flex items-center gap-1 rounded-full border border-line px-3 py-1 text-xs font-medium', {
  variants: {
    tone: {
      neutral: 'text-muted',
      primary: 'border-primary text-accent',
      success: 'bg-success/15 text-success',
      warning: 'bg-warning/15 text-warning',
      danger: 'bg-danger/15 text-danger',
    },
  },
  defaultVariants: { tone: 'neutral' },
})

export function Badge({ className, tone, ...props }: React.ComponentProps<'span'> & VariantProps<typeof badge>) {
  return <span className={cn(badge({ tone }), className)} {...props} />
}

const alertTones = {
  info: { icon: Info, cls: 'border-primary/60 bg-primary/10' },
  success: { icon: CheckCircle2, cls: 'border-success/60 bg-success/10' },
  warning: { icon: AlertTriangle, cls: 'border-warning/60 bg-warning/10' },
  error: { icon: XCircle, cls: 'border-danger/60 bg-danger/10' },
}

export function Alert({
  tone = 'info',
  title,
  children,
  action,
  className,
  live,
}: {
  tone?: keyof typeof alertTones
  title: string
  children?: React.ReactNode
  action?: React.ReactNode
  className?: string
  /** Anuncia ao aparecer (role alert/status). */
  live?: boolean
}) {
  const { icon: Icon, cls } = alertTones[tone]
  return (
    <div
      role={live ? (tone === 'error' ? 'alert' : 'status') : undefined}
      className={cn('flex flex-col gap-3 rounded-[var(--radius-md)] border p-4 sm:flex-row sm:items-start', cls, className)}
    >
      <Icon className="mt-0.5 size-5 shrink-0" aria-hidden />
      <div className="flex-1 space-y-1">
        <p className="font-semibold">{title}</p>
        {children && <div className="text-sm text-muted">{children}</div>}
      </div>
      {action}
    </div>
  )
}

export function Checkbox({ className, ...props }: React.ComponentProps<typeof C.Root>) {
  return (
    <C.Root
      className={cn(
        'grid size-5 shrink-0 place-items-center rounded-[5px] border-2 border-muted transition-colors hover:border-foreground data-[state=checked]:border-primary data-[state=checked]:bg-primary',
        className,
      )}
      {...props}
    >
      <C.Indicator>
        <Check className="size-3.5" strokeWidth={3} aria-hidden />
      </C.Indicator>
    </C.Root>
  )
}
