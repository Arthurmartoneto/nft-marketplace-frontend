import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Download } from 'lucide-react'
import type { Order } from '@/contracts'
import { q } from '@/api/queries'
import { AccountShell } from '@/components/account-nav'
import { EmptyState, formatDateTime, ListSkeleton, listRow, rowAction, SectionHeader } from '@/components/account/parts'
import { accountButton } from '@/components/account/styles'
import { Button } from '@/components/ui/button'
import { Alert } from '@/components/ui/misc'
import { announce } from '@/lib/announcer'
import { formatEth } from '@/lib/eth'
import { downloadTextFile, receiptText } from '@/lib/receipt'
import { useSession } from '@/session/session'

export const Route = createFileRoute('/_auth/account/downloads')({ component: DownloadsPage })

/** Recibos dos pedidos confirmados (`GET /orders?status=confirmed`), baixados como arquivo de texto. */
function DownloadsPage() {
  const { user } = useSession()
  const orders = useQuery({ ...q.confirmedOrders(user?.id ?? '_'), enabled: !!user })
  if (!user) return null
  return (
    <AccountShell title="Arquivos baixados">
      <section aria-labelledby="downloads-title">
        <SectionHeader id="downloads-title" title="Arquivos baixados">
          Recibos das suas compras confirmadas. O arquivo (.txt) é gerado no navegador com os valores gravados no pedido.
        </SectionHeader>
        {orders.isPending ? (
          <ListSkeleton label="Carregando recibos" />
        ) : orders.isError ? (
          <Alert tone="error" live title="Não foi possível carregar seus recibos" action={<Button size="sm" onClick={() => orders.refetch()}>Tentar de novo</Button>}>
            {orders.error.message}
          </Alert>
        ) : orders.data.items.length === 0 ? (
          <EmptyState
            title="Nenhum recibo disponível"
            action={
              <Button asChild className={accountButton}>
                <Link to="/" hash="catalogo">
                  Explorar o catálogo
                </Link>
              </Button>
            }
          >
            Os recibos aparecem aqui quando uma compra é confirmada. Pedidos pendentes ou recusados ficam em Atividade.
          </EmptyState>
        ) : (
          <ul className="space-y-3" data-testid="downloads-list">
            {orders.data.items.map((o) => (
              <ReceiptRow key={o.id} order={o} />
            ))}
          </ul>
        )}
      </section>
    </AccountShell>
  )
}

function ReceiptRow({ order }: { order: Order }) {
  const filename = `recibo-${order.id}.txt`
  const download = () => {
    try {
      downloadTextFile(filename, receiptText(order))
      announce(`Recibo do pedido ${order.id} baixado (${filename}).`, 'success')
    } catch {
      announce('Não foi possível gerar o arquivo do recibo. Tente de novo.', 'error')
    }
  }
  return (
    <li className={listRow} data-testid="download-order" data-order-id={order.id}>
      <div className="min-w-0 flex-1 space-y-1">
        <h3 className="break-all font-bold">{filename}</h3>
        <p className="text-sm text-muted">
          {/* Mobile: data e total em linhas próprias, para o "·" não ficar órfão na quebra. */}
          <span className="max-sm:block">
            Pedido de <time dateTime={order.createdAt}>{formatDateTime(order.createdAt)}</time>
          </span>
          <span className="max-sm:sr-only"> · </span>
          <span className="whitespace-nowrap">{formatEth(order.totalEth, 6)}</span>
        </p>
        <p className="truncate text-sm text-muted">{order.lines.map((l) => l.name).join(', ')}</p>
      </div>
      <Link
        to="/orders/$orderId"
        params={{ orderId: order.id }}
        className="inline-flex min-h-11 shrink-0 items-center rounded-[var(--radius-sm)] text-sm text-accent underline-offset-4 hover:underline lg:min-h-0"
      >
        Ver pedido<span className="sr-only"> {order.id}</span>
      </Link>
      <Button type="button" className={rowAction} onClick={download}>
        <Download aria-hidden />
        Baixar recibo<span className="sr-only"> do pedido {order.id}</span>
      </Button>
    </li>
  )
}
