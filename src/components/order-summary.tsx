import type { Coupon, QuoteLine } from '@/contracts'
import { formatEth } from '@/lib/eth'
import { Skeleton } from './ui/misc'

interface Totals {
  subtotalEth: string
  discountEth: string
  networkFeeEth: string
  totalEth: string
  coupon: Coupon | null
}

/** Resumo de valores. Os números vêm sempre da API (cotação ou snapshot do pedido). */
export function SummaryRows({ totals, feeLabel = 'Taxa de rede' }: { totals: Totals; feeLabel?: string }) {
  return (
    <dl className="space-y-3 font-mono text-sm" data-testid="summary">
      <div className="flex justify-between gap-4">
        <dt className="text-muted">Subtotal</dt>
        <dd className="whitespace-nowrap" data-testid="summary-subtotal">{formatEth(totals.subtotalEth, 6)}</dd>
      </div>
      <div className="flex justify-between gap-4">
        <dt className="text-muted">Desconto{totals.coupon ? ` (${totals.coupon.code})` : ''}</dt>
        <dd className="whitespace-nowrap" data-testid="summary-discount">{totals.discountEth === '0' ? '—' : `− ${formatEth(totals.discountEth, 6)}`}</dd>
      </div>
      <div className="flex justify-between gap-4">
        <dt className="text-muted">{feeLabel}</dt>
        <dd className="whitespace-nowrap" data-testid="summary-fee">{formatEth(totals.networkFeeEth, 6)}</dd>
      </div>
      <div className="flex justify-between gap-4 border-t border-white/10 pt-3 text-base font-bold">
        <dt>Total</dt>
        <dd className="whitespace-nowrap" data-testid="summary-total">{formatEth(totals.totalEth, 6)}</dd>
      </div>
    </dl>
  )
}

export function SummarySkeleton() {
  return (
    <div className="space-y-3" aria-hidden data-testid="summary-skeleton">
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex justify-between">
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-5 w-28" />
        </div>
      ))}
      <div className="flex justify-between border-t border-white/10 pt-3">
        <Skeleton className="h-6 w-16" />
        <Skeleton className="h-6 w-32" />
      </div>
    </div>
  )
}

export const STATUS_TEXT: Record<QuoteLine['status'], string> = {
  ok: '',
  'price-changed': 'Preço alterado',
  insufficient: 'Quantidade acima do disponível',
  unavailable: 'Esgotado',
}

