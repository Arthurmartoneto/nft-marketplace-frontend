import type { OrderStatus } from '@/contracts'
import { Badge, Skeleton } from '@/components/ui/misc'
import { sectionTitle } from './styles'

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = { pending: 'Pendente', confirmed: 'Confirmado', rejected: 'Recusado' }

const STATUS_TONE = { pending: 'warning', confirmed: 'success', rejected: 'danger' } as const

/** Estado do pedido em texto (a cor é só reforço). */
export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return (
    <Badge tone={STATUS_TONE[status]} data-testid="order-status">
      {ORDER_STATUS_LABEL[status]}
    </Badge>
  )
}

/** Data e hora do pedido no formato do recibo. */
export function formatDateTime(iso: string) {
  const d = new Date(iso)
  return `${d.toLocaleDateString('pt-BR')} ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
}

/** Título (h2) e frase de apoio das seções da conta. */
export function SectionHeader({ id, title, children }: { id: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="mb-6">
      <h2 id={id} className={sectionTitle}>
        {title}
      </h2>
      {children && <p className="mt-1 text-[13px] tracking-wide text-muted">{children}</p>}
    </div>
  )
}

/** Lista vazia: explica o que aparece aqui e oferece o próximo passo. */
export function EmptyState({ title, children, action }: { title: string; children: React.ReactNode; action: React.ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-4 rounded-2xl bg-surface p-6 lg:rounded-[var(--radius-md)]" data-testid="empty-state">
      <div className="space-y-1">
        <p className="font-bold">{title}</p>
        <p className="text-sm text-muted">{children}</p>
      </div>
      {action}
    </div>
  )
}

/** Skeleton das listas da conta, com a altura das linhas reais. */
export function ListSkeleton({ label, rows = 3 }: { label: string; rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label={label}>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-[136px] rounded-2xl lg:h-[88px] lg:rounded-[var(--radius-md)]" />
      ))}
    </div>
  )
}

/** Linha de lista da conta: cartão no mobile, linha no desktop. */
export const listRow = 'flex flex-col gap-4 rounded-2xl bg-surface p-4 lg:flex-row lg:items-center lg:rounded-[var(--radius-md)]'

/** Botão de ação das linhas: 44 px no mobile, compacto no desktop. */
export const rowAction = 'h-11 shrink-0 px-5 lg:h-10'
