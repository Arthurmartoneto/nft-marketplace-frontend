import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { NETWORK_LABEL, type Order } from '@/contracts'
import { q } from '@/api/queries'
import { AccountShell } from '@/components/account-nav'
import { EmptyState, formatDateTime, ListSkeleton, listRow, OrderStatusBadge, rowAction, SectionHeader } from '@/components/account/parts'
import { accountButton } from '@/components/account/styles'
import { Button } from '@/components/ui/button'
import { Alert } from '@/components/ui/misc'
import { formatEth } from '@/lib/eth'
import { useSession } from '@/session/session'

export const Route = createFileRoute('/_auth/account/activity')({ component: ActivityPage })

/** Histórico de pedidos do usuário (`GET /orders`), do mais recente ao mais antigo. */
function ActivityPage() {
  const { user } = useSession()
  const orders = useQuery({ ...q.orders(user?.id ?? '_'), enabled: !!user })
  if (!user) return null
  return (
    <AccountShell title="Atividade">
      <section aria-labelledby="activity-title">
        <SectionHeader id="activity-title" title="Atividade">
          Seus pedidos, do mais recente ao mais antigo. Abra um pedido para ver o recibo completo.
        </SectionHeader>
        {orders.isPending ? (
          <ListSkeleton label="Carregando pedidos" />
        ) : orders.isError ? (
          <Alert tone="error" live title="Não foi possível carregar seus pedidos" action={<Button size="sm" onClick={() => orders.refetch()}>Tentar de novo</Button>}>
            {orders.error.message}
          </Alert>
        ) : orders.data.items.length === 0 ? (
          <EmptyState
            title="Você ainda não fez nenhum pedido"
            action={
              <Button asChild className={accountButton}>
                <Link to="/" hash="catalogo">
                  Explorar o catálogo
                </Link>
              </Button>
            }
          >
            Quando você comprar um NFT, o pedido aparece aqui com o estado do pagamento e o recibo.
          </EmptyState>
        ) : (
          <ul className="space-y-3" data-testid="activity-list">
            {orders.data.items.map((o) => (
              <OrderRow key={o.id} order={o} />
            ))}
          </ul>
        )}
      </section>
    </AccountShell>
  )
}

const MAX_THUMBS = 3

function OrderRow({ order }: { order: Order }) {
  const units = order.lines.reduce((n, l) => n + l.quantity, 0)
  const extra = order.lines.length - MAX_THUMBS
  return (
    <li className={listRow} data-testid="activity-order" data-order-id={order.id} data-status={order.status}>
      <div className="flex shrink-0 items-center gap-2" aria-hidden>
        {order.lines.slice(0, MAX_THUMBS).map((l) => (
          <img key={l.itemId} src={l.imageUrl} alt="" width={56} height={56} loading="lazy" className="size-14 rounded-lg object-cover" />
        ))}
        {extra > 0 && <span className="text-sm text-muted">+{extra}</span>}
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        <h3 className="break-all font-bold">Pedido {order.id}</h3>
        <p className="text-sm text-muted">
          {/* Mobile: a data ocupa a própria linha, para o "·" não ficar órfão na quebra. */}
          <time dateTime={order.createdAt} className="max-sm:block">
            {formatDateTime(order.createdAt)}
          </time>
          <span className="max-sm:sr-only"> · </span>
          {units} {units === 1 ? 'item' : 'itens'} · {NETWORK_LABEL[order.network]}
        </p>
        <p className="truncate text-sm text-muted">{order.lines.map((l) => l.name).join(', ')}</p>
      </div>
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 lg:flex-col lg:items-end">
        <OrderStatusBadge status={order.status} />
        <p className="whitespace-nowrap font-bold text-accent" data-testid="activity-total">
          <span className="sr-only">Total: </span>
          {formatEth(order.totalEth, 6)}
        </p>
      </div>
      <Button asChild variant="outline" className={rowAction}>
        <Link to="/orders/$orderId" params={{ orderId: order.id }}>
          Ver recibo<span className="sr-only"> do pedido {order.id}</span>
        </Link>
      </Button>
    </li>
  )
}
