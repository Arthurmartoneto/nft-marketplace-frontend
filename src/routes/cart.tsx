import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { CouponInput, type CartItem, type Quote, type QuoteLine } from '@/contracts'
import { isApiError } from '@/api/client'
import { q } from '@/api/queries'
import { STATUS_TEXT, SummaryRows, SummarySkeleton } from '@/components/order-summary'
import { QuantityStepper } from '@/components/quantity-stepper'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Alert, Badge, Skeleton } from '@/components/ui/misc'
import { useAcceptChanges, useApplyCoupon, useCart, useRemoveCoupon, useRemoveItem, useSetQuantity } from '@/features/cart'
import { formatEth } from '@/lib/eth'
import { cn } from '@/lib/utils'
import { useSession } from '@/session/session'

export const Route = createFileRoute('/cart')({ component: CartPage })

function CartPage() {
  const cart = useCart()
  const { user } = useSession()
  const quote = useQuery({ ...q.quote(cart.owner, 'ethereum', cart.data?.version ?? -1), enabled: !!cart.data?.items.length })

  if (cart.isPending) return <CartSkeleton />
  if (cart.isError)
    return (
      <div className="mx-auto max-w-3xl px-5 py-16">
        <Alert tone="error" live title="Não foi possível carregar o carrinho" action={<Button size="sm" onClick={() => cart.refetch()}>Tentar de novo</Button>}>
          {cart.error.message}
        </Alert>
      </div>
    )

  const items = cart.data.items
  if (items.length === 0)
    return (
      <section className="mx-auto flex max-w-xl flex-col items-center gap-5 px-5 py-24 text-center">
        <h1 className="text-4xl font-semibold">Seu carrinho está vazio</h1>
        <p className="text-muted">Explore o marketplace e adicione NFTs para comprar.</p>
        <Button asChild>
          <Link to="/">Explorar NFTs</Link>
        </Button>
      </section>
    )

  const lines = new Map(quote.data?.lines.map((l) => [l.itemId, l]))
  return (
    <div className="mx-auto max-w-6xl px-5 py-10">
      <h1 className="mb-8 text-4xl font-semibold">Carrinho</h1>
      <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
        <section aria-label="Itens do carrinho" className="space-y-4">
          <ChangesAlert quote={quote.data} />
          <ul className="space-y-4" data-testid="cart-items">
            {items.map((item) => (
              <CartRow key={item.id} item={item} line={lines.get(item.id)} />
            ))}
          </ul>
        </section>
        <aside aria-labelledby="summary-title" className="h-fit space-y-6 rounded-[var(--radius-lg)] bg-surface p-6 lg:sticky lg:top-24">
          <h2 id="summary-title" className="text-xl font-semibold">
            Resumo
          </h2>
          <CouponForm couponCode={cart.data.couponCode} />
          <div aria-live="polite" aria-busy={quote.isFetching}>
            {quote.isPending ? (
              <SummarySkeleton />
            ) : quote.isError && !quote.data ? (
              <Alert tone="error" title="Não foi possível calcular o total" action={<Button size="sm" onClick={() => quote.refetch()}>Recalcular</Button>}>
                {quote.error.message}
              </Alert>
            ) : quote.data ? (
              <SummaryRows totals={quote.data} feeLabel="Taxa de rede (estimada, Ethereum)" />
            ) : null}
          </div>
          {quote.data && !quote.data.valid ? (
            <Button className="w-full" disabled aria-describedby="checkout-blocked">
              Ir para o pagamento
            </Button>
          ) : (
            <Button asChild className={cn('w-full', (!quote.data || quote.isFetching) && 'pointer-events-none opacity-50')}>
              <Link to="/checkout" aria-disabled={!quote.data || quote.isFetching}>
                Ir para o pagamento
              </Link>
            </Button>
          )}
          {quote.data && !quote.data.valid && (
            <p id="checkout-blocked" className="text-sm text-warning">
              Revise as alterações acima antes de continuar.
            </p>
          )}
          {!user && <p className="text-sm text-muted">Você vai entrar na sua conta antes de pagar. Os itens continuam no carrinho.</p>}
        </aside>
      </div>
    </div>
  )
}

function ChangesAlert({ quote }: { quote: Quote | undefined }) {
  const accept = useAcceptChanges()
  if (!quote || quote.valid) return null
  const changed = quote.lines.filter((l) => l.status !== 'ok')
  return (
    <Alert
      tone="warning"
      live
      title="Alguns itens mudaram desde que você os adicionou"
      action={
        <Button size="sm" onClick={() => accept.mutate()} loading={accept.isPending}>
          Aceitar novos valores
        </Button>
      }
    >
      <ul className="list-inside list-disc">
        {changed.map((l) => (
          <li key={l.itemId}>
            {l.name} ({l.editionName}): {STATUS_TEXT[l.status].toLowerCase()}
            {l.status === 'price-changed' && ` — agora ${formatEth(l.unitPriceEth)}`}
            {l.status === 'insufficient' && ` — restam ${l.available}`}
          </li>
        ))}
      </ul>
    </Alert>
  )
}

function CartRow({ item, line }: { item: CartItem; line: QuoteLine | undefined }) {
  const setQty = useSetQuantity()
  const remove = useRemoveItem()
  const max = Math.max(1, Math.min(item.available, item.maxPerOrder))
  const status = line?.status ?? 'ok'
  const err = setQty.error && isApiError(setQty.error) ? setQty.error.message : null
  return (
    <li
      className={cn('flex gap-4 rounded-[var(--radius-lg)] bg-surface p-4', status !== 'ok' && 'ring-2 ring-warning')}
      data-testid="cart-item"
      data-item-id={item.id}
      aria-busy={setQty.isPending || remove.isPending}
    >
      <img src={item.imageUrl} alt="" width={96} height={96} className="size-20 shrink-0 rounded-[var(--radius-sm)] object-cover sm:size-24" />
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="truncate font-semibold">
              <Link to="/nft/$nftId" params={{ nftId: item.nftId }} search={{ edition: item.editionId }} className="hover:underline">
                {item.name}
              </Link>
            </h2>
            <p className="text-sm text-muted">{item.editionName}</p>
          </div>
          <div className="text-right font-mono">
            <p data-testid="item-unit-price">{formatEth(item.unitPriceEth)}</p>
            {status !== 'ok' && <Badge tone={status === 'price-changed' ? 'warning' : 'danger'}>{STATUS_TEXT[status]}</Badge>}
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <QuantityStepper
            value={item.quantity}
            max={max}
            disabled={setQty.isPending || item.available === 0}
            onChange={(quantity) => quantity !== item.quantity && setQty.mutate({ itemId: item.id, quantity })}
            label={`Quantidade de ${item.name}`}
          />
          <Button variant="ghost" size="sm" onClick={() => remove.mutate({ itemId: item.id, name: item.name })} loading={remove.isPending}>
            <Trash2 aria-hidden /> Remover
          </Button>
        </div>
        <p className="text-xs text-muted">
          {item.available === 0 ? 'Sem estoque' : `${item.available} disponíve${item.available === 1 ? 'l' : 'is'} · máx. ${item.maxPerOrder} por pedido`}
        </p>
        {err && (
          <p className="text-sm text-danger" role="alert">
            {err}
          </p>
        )}
      </div>
    </li>
  )
}

function CouponForm({ couponCode }: { couponCode: string | null }) {
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const apply = useApplyCoupon()
  const remove = useRemoveCoupon()

  if (couponCode)
    return (
      <div className="flex items-center justify-between gap-3 rounded-[var(--radius-sm)] bg-success/10 p-3">
        <p className="text-sm">
          Cupom <strong className="font-mono">{couponCode}</strong> aplicado
        </p>
        <Button variant="link" size="sm" onClick={() => remove.mutate()} loading={remove.isPending}>
          Remover cupom
        </Button>
      </div>
    )

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const parsed = CouponInput.safeParse({ code })
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Cupom inválido')
    setError(null)
    try {
      await apply.mutateAsync(parsed.data.code)
      setCode('')
    } catch (err) {
      setError(isApiError(err) ? (err.fields.code ?? err.message) : 'Não foi possível aplicar o cupom')
      document.getElementById('coupon-code')?.focus()
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-2">
      <Field id="coupon-code" label="Cupom de desconto" error={error ?? undefined}>
        {(a) => (
          <div className="flex gap-2">
            <Input {...a} value={code} onChange={(e) => setCode(e.target.value)} placeholder="Ex.: BEMVINDO10" className="uppercase" autoComplete="off" />
            <Button type="submit" variant="secondary" className="bg-surface-2" loading={apply.isPending}>
              Aplicar
            </Button>
          </div>
        )}
      </Field>
    </form>
  )
}

function CartSkeleton() {
  return (
    <div className="mx-auto max-w-6xl px-5 py-10" aria-busy="true" aria-label="Carregando carrinho">
      <Skeleton className="mb-8 h-10 w-48" />
      <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
        <div className="space-y-4">
          {[0, 1].map((i) => (
            <Skeleton key={i} className="h-36 rounded-[var(--radius-lg)]" />
          ))}
        </div>
        <div className="space-y-4 rounded-[var(--radius-lg)] bg-surface p-6">
          <Skeleton className="h-7 w-32" />
          <SummarySkeleton />
        </div>
      </div>
    </div>
  )
}
