import { useSyncExternalStore } from 'react'
import { X } from 'lucide-react'
import { dismiss, getAnnouncements, subscribeAnnouncements, type Announcement } from '@/lib/announcer'
import { cn } from '@/lib/utils'

const toneCls: Record<Announcement['tone'], string> = {
  info: 'border-primary',
  success: 'border-success',
  warning: 'border-warning',
  error: 'border-danger',
}
const toneLabel: Record<Announcement['tone'], string> = { info: 'Aviso', success: 'Sucesso', warning: 'Atenção', error: 'Erro' }

/** Toasts visíveis + regiões aria-live sempre presentes no DOM (para serem anunciadas). */
export function Toaster() {
  const items = useSyncExternalStore(subscribeAnnouncements, getAnnouncements, getAnnouncements)
  return (
    <>
      <div className="sr-only" role="status" aria-live="polite" data-testid="live-polite">
        {items.filter((i) => i.tone !== 'error').map((i) => (
          <p key={i.id}>{i.message}</p>
        ))}
      </div>
      <div className="sr-only" role="alert" aria-live="assertive" data-testid="live-assertive">
        {items.filter((i) => i.tone === 'error').map((i) => (
          <p key={i.id}>{i.message}</p>
        ))}
      </div>
      <div className="pointer-events-none fixed inset-x-4 top-4 z-[60] lg:bottom-4 lg:top-auto flex flex-col items-end gap-2 sm:left-auto sm:w-96">
        {items.map((i) => (
          <div
            key={i.id}
            data-testid="toast"
            data-tone={i.tone}
            className={cn('pointer-events-auto flex w-full items-start gap-3 rounded-[var(--radius-md)] border-l-4 bg-surface p-4 shadow-xl', toneCls[i.tone])}
          >
            <p className="flex-1 text-sm" aria-hidden>
              <strong className="mr-1">{toneLabel[i.tone]}:</strong>
              {i.message}
            </p>
            <button type="button" onClick={() => dismiss(i.id)} className="rounded p-1 hover:bg-surface-2" aria-label="Dispensar aviso">
              <X className="size-4" aria-hidden />
            </button>
          </div>
        ))}
      </div>
    </>
  )
}
