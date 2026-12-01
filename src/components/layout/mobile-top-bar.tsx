import { useCanGoBack, useRouter } from '@tanstack/react-router'
import { ChevronLeft } from 'lucide-react'

/**
 * Barra superior das telas internas no mobile (detalhe, carrinho, pagamento…):
 * botão de voltar, título centralizado e uma ação opcional à direita.
 * Só aparece abaixo de `lg`; no desktop o cabeçalho global cumpre esse papel.
 */
export function MobileTopBar({ title, action, fallback = '/' }: { title?: string; action?: React.ReactNode; fallback?: string }) {
  const router = useRouter()
  const canGoBack = useCanGoBack()
  return (
    <div className="flex items-center justify-between gap-3 px-6 pb-4 pt-6 lg:hidden">
      <button
        type="button"
        aria-label="Voltar"
        onClick={() => (canGoBack ? router.history.back() : void router.navigate({ to: fallback }))}
        className="relative grid size-9 shrink-0 place-items-center rounded-full border after:absolute after:-inset-1 after:content-[''] border-line bg-surface text-accent transition-colors hover:bg-surface-2"
      >
        <ChevronLeft className="size-5" aria-hidden />
      </button>
      {title && <p className="flex-1 truncate text-center text-lg font-bold" aria-hidden>{title}</p>}
      <div className="grid min-w-9 shrink-0 place-items-center">{action}</div>
    </div>
  )
}
