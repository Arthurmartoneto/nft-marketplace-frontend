import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Clock, Copy, MailCheck, Search, X, XCircle } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { NETWORK_LABEL, type Order } from '@/contracts'
import { isApiError } from '@/api/client'
import { q } from '@/api/queries'
import { CTA, LineItems } from '@/components/checkout/parts'
import { SummaryRows } from '@/components/order-summary'
import { NotFound } from '@/components/route-states'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog'
import { announce } from '@/lib/announcer'
import { Alert, Badge, Skeleton } from '@/components/ui/misc'
import { formatEth } from '@/lib/eth'
import { cn, shortAddress } from '@/lib/utils'
import { useSession } from '@/session/session'

export const Route = createFileRoute('/_auth/orders/$orderId')({ component: OrderPage })

/** Largura do cartão de recibo do layout (578 px) + respiro lateral. */
const SHELL = 'mx-auto w-full max-w-[610px] px-4 py-8 lg:py-16'

function OrderPage() {
  const { orderId } = Route.useParams()
  const { user } = useSession()
  const order = useQuery({ ...q.order(user?.id ?? '_', orderId), enabled: !!user })

  if (!user) return null
  if (order.isPending)
    return (
      <div className={SHELL} aria-busy="true" aria-label="Carregando pedido">
        <div className="space-y-6 rounded-t-2xl border-b-[10px] border-primary bg-surface p-6 lg:rounded-none">
          <Skeleton className="mx-auto size-16 rounded-full" />
          <Skeleton className="mx-auto h-7 w-2/3" />
          <Skeleton className="h-14" />
          <Skeleton className="h-48" />
        </div>
      </div>
    )
  if (order.isError) {
    if (isApiError(order.error) && order.error.code === 'NOT_FOUND') return <NotFound title="Pedido não encontrado" message="Este pedido não existe ou não pertence à sua conta." />
    return (
      <div className="mx-auto max-w-3xl px-6 py-16">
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

  const created = new Date(order.createdAt)
  const confirmed = order.status === 'confirmed'
  const title = 'text-lg font-bold outline-none'

  return (
    <div className={SHELL} data-testid="order-page" data-status={order.status}>
      {/* Cartão de recibo: a barra espessa na base é a borda inferior. */}
      <article className="relative rounded-t-2xl border-b-[10px] border-primary bg-surface lg:rounded-none">
        <Link
          to="/"
          aria-label="Fechar e continuar explorando"
          className="absolute right-2 top-2 grid size-11 place-items-center rounded-full text-accent transition-colors hover:bg-surface-2"
        >
          <X className="size-5" aria-hidden />
        </Link>

        {order.status === 'pending' && (
          <header className="space-y-3 px-6 pb-6 pt-10 text-center sm:px-11">
            <Clock className="mx-auto size-16 animate-pulse text-warning" strokeWidth={1.5} aria-hidden />
            <h1 ref={headingRef} tabIndex={-1} className={title}>
              Aguardando confirmação do pagamento
            </h1>
            <p className="text-sm text-muted" role="status">
              O pedido foi criado e está sendo processado na rede {NETWORK_LABEL[order.network]}. Pode fechar ou recarregar a página: o estado é recuperado
              automaticamente e nenhuma nova compra é feita.
            </p>
          </header>
        )}
        {confirmed && (
          <header className="space-y-3 px-6 pb-6 pt-10 text-center sm:px-11">
            <MailCheck className="mx-auto size-16 text-accent" strokeWidth={1.5} aria-hidden />
            <h1 ref={headingRef} tabIndex={-1} className={title}>
              Compra confirmada
            </h1>
            <p className="font-bold text-muted">Seus NFTs agora estão na sua carteira</p>
          </header>
        )}
        {order.status === 'rejected' && (
          <header className="space-y-3 px-6 pb-6 pt-10 text-center sm:px-11">
            <XCircle className="mx-auto size-16 text-danger" strokeWidth={1.5} aria-hidden />
            <h1 ref={headingRef} tabIndex={-1} className={title}>
              Pagamento recusado
            </h1>
            <p className="text-sm text-muted">{order.failureReason ?? 'A transação não foi concluída.'} Seus itens continuam no carrinho.</p>
            <div className="flex justify-center pt-2">
              <Button asChild className={cn(CTA, 'w-full sm:w-auto sm:min-w-56')}>
                <Link to="/cart">Voltar ao carrinho</Link>
              </Button>
            </div>
          </header>
        )}

        {/* Faixa de metadados entre duas linhas na cor de destaque. */}
        <dl className="grid grid-cols-2 gap-y-4 border-y border-primary px-6 py-4 text-sm text-muted sm:grid-cols-[repeat(4,auto)] sm:justify-between sm:gap-x-4 sm:px-9">
          <div>
            {confirmed && order.txHash ? (
              <>
                <dt className="whitespace-nowrap font-bold">ID da transação</dt>
                <dd className="whitespace-nowrap" title={order.txHash}>
                  {shortAddress(order.txHash)}
                </dd>
              </>
            ) : (
              <>
                <dt className="font-bold">Pedido</dt>
                <dd className="break-all">{order.id}</dd>
              </>
            )}
          </div>
          <div className="border-l border-primary pl-4">
            <dt>Data</dt>
            <dd>
              <time dateTime={order.createdAt}>
                <span className="whitespace-nowrap">{created.toLocaleDateString('pt-BR')}</span>{' '}
                <span className="whitespace-nowrap">{created.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
              </time>
            </dd>
          </div>
          <div className="sm:border-l sm:border-primary sm:pl-4">
            <dt>Total</dt>
            <dd className="whitespace-nowrap">{formatEth(order.totalEth, 6)}</dd>
          </div>
          <div className="border-l border-primary pl-4">
            <dt className="font-bold">Carteira</dt>
            <dd>
              {/* Endereço e rede em linhas próprias: lado a lado não cabem na faixa e o "·" ficava órfão na quebra. */}
              <span className="block whitespace-nowrap">{shortAddress(order.walletAddress)}</span>
              <span className="block whitespace-nowrap">
                <span className="sr-only">· </span>
                {NETWORK_LABEL[order.network]}
              </span>
            </dd>
          </div>
        </dl>

        <section aria-labelledby="receipt-title" className="space-y-5 px-6 pb-10 pt-6 sm:px-11">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="receipt-title" className="font-bold">
                {confirmed ? 'Detalhes da transação' : 'Detalhes do pedido'}
              </h2>
              <Badge tone={confirmed ? 'success' : order.status === 'rejected' ? 'danger' : 'warning'} data-testid="order-status">
                {confirmed ? 'Confirmado' : order.status === 'rejected' ? 'Recusado' : 'Pendente'}
              </Badge>
            </div>
            <div aria-hidden className="mb-4 mt-2 flex justify-between gap-4 border-b border-line pb-2 font-medium">
              <span>NFTs</span>
              <span className="flex gap-8">
                <span className="hidden sm:inline">Edições</span>
                <span>Subtotal</span>
              </span>
            </div>
            <LineItems lines={order.lines} variant="plain" data-testid="receipt-lines" />
          </div>

          {/* Snapshot do pedido: valores gravados na criação, independentes do catálogo atual. */}
          <SummaryRows totals={order} className="sm:ml-auto sm:max-w-[330px]" />

          <div className="space-y-5 border-t border-line pt-5 text-center">
            <p className="text-sm text-muted">
              {confirmed
                ? `Transação (simulada) confirmada na ${NETWORK_LABEL[order.network]}. A propriedade foi transferida para sua carteira conectada e registrada na rede.`
                : order.status === 'rejected'
                  ? 'Nenhum valor foi transferido. Você pode revisar o carrinho e tentar de novo.'
                  : 'Assim que a rede confirmar o pagamento, este recibo é atualizado automaticamente.'}
            </p>

            <dl className="space-y-3 text-left text-sm">
              <div>
                <dt className="text-muted">Pedido</dt>
                <dd className="break-all" data-testid="order-id">
                  {order.id}
                </dd>
              </div>
              <div>
                <dt className="text-muted">Colecionador</dt>
                <dd className="break-words">
                  {order.buyer.fullName} · {order.buyer.email}
                </dd>
              </div>
              {confirmed && order.txHash && (
                <div>
                  <dt className="text-muted">Transação (simulada)</dt>
                  <dd className="break-all" data-testid="tx-hash">
                    {order.txHash}
                  </dd>
                </div>
              )}
            </dl>

            {confirmed && order.txHash && <SimulatedExplorer order={order} />}
          </div>
        </section>
      </article>

      <div className="mt-6 flex justify-center">
        <Link to="/" className="flex min-h-11 items-center text-sm text-accent underline-offset-4 hover:underline">
          Continuar explorando
        </Link>
      </div>
    </div>
  )
}

/**
 * Explorador de blocos simulado. A transação não existe em nenhuma rede, então não há site
 * externo para abrir: os dados do registro (os mesmos do snapshot do pedido) aparecem num diálogo.
 */
function SimulatedExplorer({ order }: { order: Order }) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(order.txHash ?? '')
      announce('Identificador da transação copiado.', 'success')
    } catch {
      announce('Não foi possível copiar. Selecione o identificador e copie manualmente.', 'error')
    }
  }
  const rows: [string, React.ReactNode][] = [
    ['Estado', 'Confirmada'],
    ['Rede', NETWORK_LABEL[order.network]],
    ['Carteira de destino', <span className="break-all">{order.walletAddress}</span>],
    ['Itens', order.lines.reduce((n, l) => n + l.quantity, 0)],
    ['Taxa de rede', <span className="whitespace-nowrap">{formatEth(order.networkFeeEth, 6)}</span>],
    ['Valor total', <span className="whitespace-nowrap font-bold text-accent">{formatEth(order.totalEth, 6)}</span>],
    ['Registrada em', new Date(order.updatedAt).toLocaleString('pt-BR', { dateStyle: 'long', timeStyle: 'short' })],
  ]
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button className="h-12 max-w-full whitespace-normal px-4 text-sm sm:text-base">
          <Search aria-hidden /> Ver no explorador (simulado)
        </Button>
      </DialogTrigger>
      <DialogContent title="Explorador simulado" description="Registro da transação neste ambiente de demonstração. Ela não existe em nenhuma rede real.">
        <div className="space-y-5 text-left" data-testid="explorer-dialog">
          <div>
            <p className="text-sm font-bold">Identificador da transação</p>
            <p className="mt-1 break-all text-sm text-muted" data-testid="explorer-tx-hash">
              {order.txHash}
            </p>
            <Button variant="outline" size="sm" className="mt-3 h-11 lg:h-9" onClick={copy}>
              <Copy aria-hidden /> Copiar identificador
            </Button>
          </div>
          <dl className="divide-y divide-line border-y border-line text-sm">
            {rows.map(([label, value]) => (
              <div key={label} className="flex items-start justify-between gap-4 py-2.5">
                <dt className="shrink-0 text-muted">{label}</dt>
                <dd className="min-w-0 text-right">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </DialogContent>
    </Dialog>
  )
}
