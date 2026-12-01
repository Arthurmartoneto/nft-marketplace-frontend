import { ShoppingCart } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { QuantityStepper } from '@/components/quantity-stepper'

export interface PurchaseProps {
  name: string
  qty: number
  max: number
  onQty: (v: number) => void
  /** Total já formatado (preço da edição × quantidade). */
  total: string
  pending: boolean
  onAdd: () => void
  onBuy: () => void
}

/** Desktop: stepper + "COMPRAR" + carrinho + (favoritar, via `children`) em uma linha, como no layout. */
export function DesktopPurchase({ name, qty, max, onQty, total, pending, onAdd, onBuy, children }: PurchaseProps & { children?: React.ReactNode }) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <QuantityStepper value={qty} max={max} onChange={onQty} label={`Quantidade de ${name}`} />
        <div className="flex flex-wrap items-center gap-2">
          {/* O layout diz "COMPRAR"; o nome acessível mantém "Comprar agora" (contém o texto visível). */}
          <Button className="min-w-[130px] uppercase" aria-label="Comprar agora" onClick={onBuy} disabled={pending}>
            Comprar
          </Button>
          <Button variant="outline" className="w-10 px-0" aria-label="Adicionar ao carrinho" title="Adicionar ao carrinho" onClick={onAdd} loading={pending}>
            {!pending && <ShoppingCart aria-hidden />}
          </Button>
          {children}
        </div>
      </div>
      <p className="text-sm text-muted">
        Total:{' '}
        <span className="font-bold text-accent" data-testid="detail-total">
          {total}
        </span>{' '}
        · máximo {max} {max === 1 ? 'unidade' : 'unidades'} nesta edição.
      </p>
    </div>
  )
}

/** Mobile: barra fixa no rodapé com quantidade, total, CTA em pílula e carrinho. */
export function MobilePurchaseBar({ name, qty, max, onQty, total, pending, onAdd, onBuy }: PurchaseProps) {
  return (
    <div
      role="region"
      aria-label="Comprar este NFT"
      // z acima do botão flutuante do painel de cenários (z-35) e abaixo dos diálogos (overlay z-40) e dos toasts (z-60).
      className="fixed inset-x-0 bottom-0 z-[36] rounded-t-[32px] border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <div className="space-y-4 px-6 pb-6 pt-5">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="text-sm font-bold text-muted" aria-hidden>
              Qtd.
            </span>
            <QuantityStepper value={qty} max={max} onChange={onQty} label={`Quantidade de ${name}`} />
          </div>
          <p className="whitespace-nowrap text-xl font-bold text-accent">
            <span className="sr-only">Total: </span>
            <span data-testid="detail-total">{total}</span>
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button className="h-[60px] flex-1 rounded-full text-base" onClick={onBuy} disabled={pending}>
            Comprar agora
          </Button>
          <Button
            variant="secondary"
            size="icon"
            className="size-[60px] border border-line bg-background text-accent hover:bg-surface-2"
            aria-label="Adicionar ao carrinho"
            onClick={onAdd}
            loading={pending}
          >
            {!pending && <ShoppingCart aria-hidden />}
          </Button>
        </div>
      </div>
    </div>
  )
}
