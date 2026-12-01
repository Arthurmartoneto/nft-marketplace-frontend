import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { CouponInput, type CartItem, type Quote, type QuoteLine } from '@/contracts'
import { isApiError } from '@/api/client'
import { q } from '@/api/queries'
import { Breadcrumb, CTA } from '@/components/checkout/parts'
import { MobileTopBar } from '@/components/layout/mobile-top-bar'
import { NftCard, NftCardSkeleton } from '@/components/nft-card'
import { STATUS_TEXT, SummaryRows, SummarySkeleton } from '@/components/order-summary'
import { QuantityStepper } from '@/components/quantity-stepper'
import { Button } from '@/components/ui/button'
import { Alert, Badge, Skeleton } from '@/components/ui/misc'
import { useAcceptChanges, useApplyCoupon, useCart, useRemoveCoupon, useRemoveItem, useSetQuantity } from '@/features/cart'
import { formatEth } from '@/lib/eth'
import { cn } from '@/lib/utils'
import { useSession } from '@/session/session'

export const Route = createFileRoute('/cart')({ component: CartPage })

/** Colunas da tabela no desktop: miniatura | NFT | Preço | Edições | Total | remover. */
const ROW_COLS = 'lg:grid-cols-[70px_minmax(0,1fr)_110px_110px_120px_44px] xl:grid-cols-[70px_minmax(0,1fr)_138px_137px_152px_44px]'
const LAYOUT = 'grid lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-x-10 xl:grid-cols-[minmax(0,1fr)_332px] xl:gap-x-[86px]'

function CartPage() {
  const cart = useCart()
  const { user } = useSession()
  const quote = useQuery({ ...q.quote(cart.owner, 'ethereum', cart.data?.version ?? -1), enabled: !!cart.data?.items.length })

  if (cart.isPending) return <CartSkeleton />
  if (cart.isError)
    return (
      <div className="mx-auto max-w-[1200px]">
        <MobileTopBar title="Carrinho de NFTs" />
        <div className="mx-auto max-w-3xl px-6 py-10 lg:py-16">
          <Alert tone="error" live title="Não foi possível carregar o carrinho" action={<Button size="sm" onClick={() => cart.refetch()}>Tentar de novo</Button>}>
            {cart.error.message}
          </Alert>
        </div>
      </div>
    )

  const items = cart.data.items
  if (items.length === 0)
    return (
      <div className="mx-auto max-w-[1200px]">
        <MobileTopBar title="Carrinho de NFTs" />
        <div className="lg:max-[1247px]:px-6">
          <Breadcrumb current="Carrinho" />
        </div>
        <section className="mx-auto flex max-w-xl flex-col items-center gap-5 px-6 py-16 text-center lg:py-24">
          <h1 className="text-2xl font-bold">Seu carrinho está vazio</h1>
          <p className="text-muted">Explore o mercado e adicione NFTs para comprar.</p>
          <Button asChild className={cn(CTA, 'w-full sm:w-auto sm:min-w-64')}>
            <Link to="/">Explorar NFTs</Link>
          </Button>
        </section>
      </div>
    )

  const lines = new Map(quote.data?.lines.map((l) => [l.itemId, l]))
  const blocked = !!quote.data && !quote.data.valid
  return (
    <div className="mx-auto max-w-[1200px] lg:pb-16 lg:max-[1247px]:px-6">
      <MobileTopBar title="Carrinho de NFTs" />
      <Breadcrumb current="Carrinho" />
      <h1 className="sr-only">Carrinho</h1>
      <div className={LAYOUT}>
        <section aria-label="Itens do carrinho" className="space-y-4 px-6 lg:space-y-3 lg:px-0">
          <ChangesAlert quote={quote.data} />
          {/* Cabeçalho visual da tabela; cada célula das linhas repete o rótulo para leitores de tela. */}
          <div aria-hidden className={cn('hidden border-b border-line pb-3 font-medium lg:grid', ROW_COLS)}>
            <span className="col-span-2">NFTs</span>
            <span>Preço</span>
            <span>Edições</span>
            <span>Total</span>
          </div>
          <ul className="space-y-4 lg:space-y-3" data-testid="cart-items">
            {items.map((item) => (
              <CartRow key={item.id} item={item} line={lines.get(item.id)} />
            ))}
          </ul>
        </section>

        <aside
          aria-labelledby="summary-title"
          className="mt-8 space-y-5 rounded-t-[28px] bg-surface px-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-6 lg:sticky lg:top-24 lg:mt-0 lg:h-fit lg:rounded-none lg:bg-transparent lg:p-0"
        >
          <h2 id="summary-title" className="sr-only text-lg font-bold lg:not-sr-only lg:border-b lg:border-line lg:pb-3">
            Resumo da carteira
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
              <SummaryRows totals={quote.data} estimated />
            ) : null}
          </div>
          <div className="space-y-3 pt-1">
            {blocked ? (
              <Button className={cn(CTA, 'w-full')} disabled aria-describedby="checkout-blocked">
                Ir para o pagamento
              </Button>
            ) : (
              <Button asChild className={cn(CTA, 'w-full', (!quote.data || quote.isFetching) && 'pointer-events-none opacity-50')}>
                <Link to="/checkout" aria-disabled={!quote.data || quote.isFetching}>
                  Ir para o pagamento
                </Link>
              </Button>
            )}
            {blocked && (
              <p id="checkout-blocked" className="text-sm text-warning">
                Revise as alterações acima antes de continuar.
              </p>
            )}
            {!user && <p className="text-sm text-muted">Você vai entrar na sua conta antes de pagar. Os itens continuam no carrinho.</p>}
            <Link to="/" className="flex min-h-11 items-center justify-center text-sm text-accent underline-offset-4 hover:underline">
              Continuar explorando
            </Link>
          </div>
        </aside>
      </div>
      <AlsoViewed excludeIds={items.map((i) => i.nftId)} />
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
            {l.status === 'price-changed' && (
              <>
                {' — agora '}
                <span className="whitespace-nowrap">{formatEth(l.unitPriceEth)}</span>
              </>
            )}
            {l.status === 'insufficient' && ` — restam ${l.available}`}
          </li>
        ))}
      </ul>
    </Alert>
  )
}

/**
 * Um único item, duas composições por CSS: cartão arredondado no mobile
 * (imagem | dados | controles) e linha de tabela no desktop.
 */
function CartRow({ item, line }: { item: CartItem; line: QuoteLine | undefined }) {
  const setQty = useSetQuantity()
  const remove = useRemoveItem()
  const max = Math.max(1, Math.min(item.available, item.maxPerOrder))
  const status = line?.status ?? 'ok'
  const err = setQty.error && isApiError(setQty.error) ? setQty.error.message : null
  return (
    <li
      className={cn(
        'grid grid-cols-[96px_minmax(0,1fr)_auto_44px] grid-rows-[auto_auto_1fr] overflow-hidden rounded-2xl bg-surface lg:min-h-[70px] lg:grid-rows-1 lg:items-center lg:rounded-none',
        ROW_COLS,
        status !== 'ok' && 'ring-2 ring-warning',
      )}
      data-testid="cart-item"
      data-item-id={item.id}
      aria-busy={setQty.isPending || remove.isPending}
    >
      <img
        src={item.imageUrl}
        alt=""
        width={96}
        height={96}
        className="row-span-3 h-full min-h-24 w-24 rounded-2xl object-cover lg:row-span-1 lg:size-[70px] lg:min-h-0 lg:self-start lg:rounded-lg"
      />
      <div className="col-span-2 col-start-2 row-start-1 min-w-0 pl-3 pt-2 lg:col-span-1 lg:col-start-2 lg:py-1 lg:pl-4">
        <h2 className="line-clamp-2 break-words font-bold">
          <Link to="/nft/$nftId" params={{ nftId: item.nftId }} search={{ edition: item.editionId }} className="hover:underline">
            {item.name}
          </Link>
        </h2>
        <p className="text-sm text-muted">Edição: {item.editionName}</p>
        <p className="text-xs text-muted">
          {item.available === 0 ? 'Sem estoque' : `${item.available} disponíve${item.available === 1 ? 'l' : 'is'} · máx. ${item.maxPerOrder} por pedido`}
        </p>
        {status !== 'ok' && (
          <Badge tone={status === 'price-changed' ? 'warning' : 'danger'} className="mt-1">
            {STATUS_TEXT[status]}
          </Badge>
        )}
        {err && (
          <p className="mt-1 text-sm text-danger" role="alert">
            {err}
          </p>
        )}
      </div>
      <p className="col-start-2 row-start-2 whitespace-nowrap pl-3 pt-1 text-sm text-muted lg:col-start-3 lg:row-start-1 lg:pl-0 lg:pt-0 lg:text-base lg:font-bold lg:text-accent">
        <span className="sr-only">Preço unitário: </span>
        <span data-testid="item-unit-price">{formatEth(item.unitPriceEth)}</span>
        <span className="lg:hidden"> cada</span>
      </p>
      <div className="col-span-2 col-start-3 row-span-2 row-start-2 self-center justify-self-end lg:col-span-1 lg:col-start-4 lg:row-span-1 lg:row-start-1 lg:justify-self-start">
        <QuantityStepper
          value={item.quantity}
          max={max}
          disabled={setQty.isPending || item.available === 0}
          onChange={(quantity) => quantity !== item.quantity && setQty.mutate({ itemId: item.id, quantity })}
          label={`Quantidade de ${item.name}`}
        />
      </div>
      <p className="col-start-2 row-start-3 whitespace-nowrap pb-2 pl-3 text-lg font-bold text-accent lg:col-start-5 lg:row-start-1 lg:pb-0 lg:pl-0 lg:text-base">
        <span className="sr-only">Total do item: </span>
        {line ? formatEth(line.lineTotalEth) : <Skeleton className="inline-block h-5 w-20 align-middle" />}
      </p>
      <Button
        variant="ghost"
        size="icon"
        className="col-start-4 row-start-1 size-11 text-accent hover:bg-surface-2 lg:col-start-6"
        onClick={() => remove.mutate({ itemId: item.id, name: item.name })}
        loading={remove.isPending}
        aria-label="Remover"
        title={`Remover ${item.name}`}
      >
        {!remove.isPending && <Trash2 aria-hidden />}
      </Button>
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
      <div className="flex flex-wrap items-center justify-between gap-x-3 rounded-2xl border border-line bg-background px-4 py-2 lg:rounded-[var(--radius-sm)] lg:border-border lg:bg-transparent">
        <p className="text-sm">
          Cupom <strong className="text-accent">{couponCode}</strong> aplicado
        </p>
        <Button variant="link" size="sm" className="min-h-11 lg:min-h-9" onClick={() => remove.mutate()} loading={remove.isPending}>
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
      <label htmlFor="coupon-code" className="sr-only text-sm font-bold lg:not-sr-only lg:block">
        Cupom de desconto
      </label>
      {/* Mobile: pílula com o botão dentro; desktop: campo reto com o botão acoplado. */}
      <div className="flex items-center rounded-full border border-border bg-background p-1 pl-4 outline-offset-2 outline-accent has-[input:focus-visible]:outline-2 has-[[aria-invalid=true]]:border-danger lg:items-stretch lg:rounded-[var(--radius-sm)] lg:bg-transparent lg:p-0">
        <input
          id="coupon-code"
          aria-invalid={!!error}
          aria-describedby={error ? 'coupon-code-error' : undefined}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="Código promocional"
          autoComplete="off"
          className="h-11 min-w-0 flex-1 text-ellipsis bg-transparent pr-3 text-sm uppercase text-foreground outline-none placeholder:normal-case placeholder:text-secondary lg:h-10 lg:px-3 lg:placeholder:text-xs"
        />
        <Button
          type="submit"
          loading={apply.isPending}
          className="h-11 rounded-full bg-transparent bg-linear-to-r from-primary to-primary/85 px-5 lg:h-10 lg:rounded-none lg:rounded-r-[var(--radius-sm)] lg:bg-primary lg:bg-none lg:px-5"
        >
          Aplicar
        </Button>
      </div>
      {error && (
        <p id="coupon-code-error" className="text-sm text-danger">
          <span aria-hidden>⚠ </span>
          {error}
        </p>
      )}
    </form>
  )
}

/** "Colecionadores também viram": destaques do catálogo que ainda não estão no carrinho (só no desktop, como no layout). */
function AlsoViewed({ excludeIds }: { excludeIds: string[] }) {
  const featured = useQuery(q.featured())
  const list = featured.data?.items.filter((n) => !excludeIds.includes(n.id)).slice(0, 5) ?? []
  // Seção complementar: sem dados (erro ou tudo já no carrinho) ela simplesmente não aparece.
  if (!featured.isPending && list.length === 0) return null
  return (
    <section aria-labelledby="also-viewed-title" className="mt-24 hidden lg:block">
      <h2 id="also-viewed-title" className="border-b border-line pb-3 text-lg font-bold text-accent">
        Colecionadores também viram
      </h2>
      <ul className="mt-8 grid grid-cols-4 gap-6 xl:grid-cols-5" aria-busy={featured.isPending}>
        {featured.isPending
          ? [0, 1, 2, 3, 4].map((i) => (
              <li key={i} className={cn(i === 4 && 'hidden xl:block')}>
                <NftCardSkeleton />
              </li>
            ))
          : list.map((n, i) => (
              <li key={n.id} className={cn(i === 4 && 'hidden xl:block')}>
                <NftCard nft={n} />
              </li>
            ))}
      </ul>
    </section>
  )
}

function CartSkeleton() {
  return (
    <div className="mx-auto max-w-[1200px] lg:pb-16 lg:max-[1247px]:px-6" aria-busy="true" aria-label="Carregando carrinho">
      <MobileTopBar title="Carrinho de NFTs" />
      <Breadcrumb current="Carrinho" />
      <div className={LAYOUT}>
        <div className="space-y-4 px-6 lg:space-y-3 lg:px-0">
          <Skeleton className="hidden h-9 lg:block" />
          {[0, 1].map((i) => (
            <Skeleton key={i} className="h-28 rounded-2xl lg:h-[70px] lg:rounded-none" />
          ))}
        </div>
        <div className="mt-8 space-y-5 rounded-t-[28px] bg-surface px-6 py-6 lg:mt-0 lg:rounded-none lg:bg-transparent lg:p-0">
          <Skeleton className="hidden h-7 w-48 lg:block" />
          <Skeleton className="h-12 rounded-full lg:rounded-[var(--radius-sm)]" />
          <SummarySkeleton />
        </div>
      </div>
    </div>
  )
}
