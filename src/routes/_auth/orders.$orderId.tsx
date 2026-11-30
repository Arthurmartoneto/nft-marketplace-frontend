import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { CheckCircle2, Clock, ExternalLink, XCircle } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { NETWORK_LABEL, type Order } from '@/contracts'
import { isApiError } from '@/api/client'
import { q } from '@/api/queries'
import { SummaryRows } from '@/components/order-summary'
import { NotFound } from '@/components/route-states'
import { Button } from '@/components/ui/button'
import { Alert, Badge, Skeleton } from '@/components/ui/misc'
import { formatEth } from '@/lib/eth'
import { shortAddress } from '@/lib/utils'
import { useSession } from '@/session/session'

export const Route = createFileRoute('/_auth/orders/$orderId')({ component: OrderPage })

function OrderPage() {
  const { orderId } = Route.useParams()
  const { user } = useSession()
  const order = useQuery({ ...q.order(user?.id ?? '_', orderId), enabled: !!user })

  if (!user) return null
  if (order.isPending)
    return (
      <div className="mx-auto max-w-3xl space-y-4 px-5 py-12" aria-busy="true" aria-label="Carregando pedido">
        <Skeleton className="h-12 w-2/3" />
        <Skeleton className="h-48" />
      </div>
    )
  if (order.isError) {
    if (isApiError(order.error) && order.error.code === 'NOT_FOUND') return <NotFound title="Pedido não encontrado" message="Este pedido não existe ou não pertence à sua conta." />
    return (
      <div className="mx-auto max-w-3xl px-5 py-16">
        <Alert tone="error" live title="Não foi possível carregar o pedido" action={<Button size="sm" onClick={() => order.refetch()}>Tentar de novo</Button>}>
          {order.error.message}
        </Alert>
      </div>
    )
  }
  return <OrderView order={order.data} />
}

function OrderView({ order }: { order: Order }) {
  const headingRef = useRef<HTMLHeadingElement>(null)
  // Ao mudar de estado (evento order.updated), o foco vai para o título novo.
  useEffect(() => {
    headingRef.current?.focus()
  }, [order.status])

  return (
    <div className="mx-auto max-w-3xl px-5 py-12" data-testid="order-page" data-status={order.status}>
      {order.status === 'pending' && (
        <header className="mb-8 space-y-3 text-center">
          <Clock className="mx-auto size-14 animate-pulse text-warning" aria-hidden />
          <h1 ref={headingRef} tabIndex={-1} className="text-3xl font-semibold outline-none sm:text-4xl">
            Aguardando confirmação do pagamento
          </h1>
          <p className="text-muted" role="status">
            O pedido foi criado e está sendo processado na rede {NETWORK_LABEL[order.network]}. Pode fechar ou recarregar a página: o estado é recuperado
            automaticamente e nenhuma nova compra é feita.
          </p>
        </header>
      )}
      {order.status === 'confirmed' && (
        <header className="mb-8 space-y-3 text-center">
          <CheckCircle2 className="mx-auto size-14 text-success" aria-hidden />
          <h1 ref={headingRef} tabIndex={-1} className="text-3xl font-semibold outline-none sm:text-4xl">
            Compra confirmada
          </h1>
          <p className="text-muted">Os NFTs já estão na sua carteira {shortAddress(order.walletAddress)}.</p>
        </header>
      )}
      {order.status === 'rejected' && (
        <header className="mb-8 space-y-3 text-center">
          <XCircle className="mx-auto size-14 text-danger" aria-hidden />
          <h1 ref={headingRef} tabIndex={-1} className="text-3xl font-semibold outline-none sm:text-4xl">
            Pagamento recusado
          </h1>
          <p className="text-muted">{order.failureReason ?? 'A transação não foi concluída.'} Seus itens continuam no carrinho.</p>
          <div className="flex justify-center gap-3 pt-2">
            <Button asChild>
              <Link to="/cart">Voltar ao carrinho</Link>
            </Button>
          </div>
        </header>
      )}

      <section aria-labelledby="receipt-title" className="space-y-6 rounded-[var(--radius-lg)] bg-surface p-5 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="receipt-title" className="text-xl font-semibold">
            {order.status === 'confirmed' ? 'Recibo' : 'Detalhes do pedido'}
          </h2>
          <Badge tone={order.status === 'confirmed' ? 'success' : order.status === 'rejected' ? 'danger' : 'warning'} data-testid="order-status">
            {order.status === 'confirmed' ? 'Confirmado' : order.status === 'rejected' ? 'Recusado' : 'Pendente'}
          </Badge>
        </div>
        <dl className="grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted">Pedido</dt>
            <dd className="font-mono" data-testid="order-id">
              {order.id}
            </dd>
          </div>
          <div>
            <dt className="text-muted">Data</dt>
            <dd>{new Date(order.createdAt).toLocaleString('pt-BR')}</dd>
          </div>
          {order.status === 'confirmed' && order.txHash && (
            <div className="sm:col-span-2">
              <dt className="text-muted">Transação (simulada)</dt>
              <dd className="flex flex-wrap items-center gap-2 font-mono">
                <span className="break-all" data-testid="tx-hash">
                  {order.txHash}
                </span>
                {order.explorerUrl && (
                  <a href={order.explorerUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[#c9a3ff] underline">
                    Ver no explorador (simulado) <ExternalLink className="size-4" aria-hidden />
                    <span className="sr-only">(abre em nova aba)</span>
                  </a>
                )}
              </dd>
            </div>
          )}
          <div>
            <dt className="text-muted">Colecionador</dt>
            <dd>
              {order.buyer.fullName} · {order.buyer.email}
            </dd>
          </div>
          <div>
            <dt className="text-muted">Rede · carteira</dt>
            <dd>
              {NETWORK_LABEL[order.network]} · <span className="font-mono">{shortAddress(order.walletAddress)}</span>
            </dd>
          </div>
        </dl>

        <ul className="divide-y divide-white/10" data-testid="receipt-lines">
          {order.lines.map((l) => (
            <li key={l.itemId} className="flex items-center gap-4 py-3">
              <img src={l.imageUrl} alt="" width={48} height={48} className="size-12 rounded-[var(--radius-sm)]" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{l.name}</p>
                <p className="text-sm text-muted">
                  {l.editionName} · {l.quantity} × {formatEth(l.unitPriceEth)}
                </p>
              </div>
              <p className="font-mono text-sm">{formatEth(l.lineTotalEth, 6)}</p>
            </li>
          ))}
        </ul>
        {/* Snapshot do pedido: valores gravados na criação, independentes do catálogo atual. */}
        <SummaryRows totals={order} />
      </section>

      <div className="mt-8 flex justify-center">
        <Button variant="outline" asChild>
          <Link to="/">Continuar explorando</Link>
        </Button>
      </div>
    </div>
  )
}
