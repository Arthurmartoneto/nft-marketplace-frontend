import * as React from 'react'
import { Dialog as D } from 'radix-ui'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'

/** Diálogo/drawer (Radix): foco preso, Esc fecha, foco volta ao gatilho. */
export const Dialog = D.Root
export const DialogTrigger = D.Trigger
export const DialogClose = D.Close

export function DialogContent({
  title,
  description,
  children,
  className,
  side = 'center',
  returnFocusTo,
}: {
  title: string
  description?: string
  children: React.ReactNode
  className?: string
  side?: 'center' | 'right' | 'left'
  /** Diálogo controlado sem <DialogTrigger>: elemento que recebe o foco ao fechar. */
  returnFocusTo?: HTMLElement | null
}) {
  const pos =
    side === 'right'
      ? 'right-0 top-0 h-dvh w-full max-w-sm rounded-l-[var(--radius-lg)]'
      : side === 'left'
        ? 'left-0 top-0 h-dvh w-full max-w-sm rounded-r-[var(--radius-lg)]'
        : 'left-1/2 top-1/2 max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-[var(--radius-lg)]'
  return (
    <D.Portal>
      <D.Overlay className="fixed inset-0 z-40 bg-background/80" />
      <D.Content
        className={cn('fixed z-50 flex flex-col overflow-y-auto border-line bg-surface p-6 shadow-2xl', pos, className)}
        onCloseAutoFocus={(e) => {
          if (!returnFocusTo) return
          e.preventDefault()
          returnFocusTo.focus()
        }}
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <D.Title className="text-lg font-bold">{title}</D.Title>
            <D.Description className={description ? 'mt-1 text-sm text-muted' : 'sr-only'}>{description ?? title}</D.Description>
          </div>
          <D.Close className="grid size-10 place-items-center rounded-full text-accent hover:bg-surface-2" aria-label="Fechar">
            <X className="size-5" aria-hidden />
          </D.Close>
        </div>
        {children}
      </D.Content>
    </D.Portal>
  )
}
