import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Check, Plug, Unplug } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Buyer, NETWORK_LABEL, WALLET_PROVIDER_LABEL, type Network, type Quote, type Wallet, type WalletConnection } from '@/contracts'
import { isApiError } from '@/api/client'
import { api } from '@/api/endpoints'
import { q } from '@/api/queries'
import { STATUS_TEXT, SummaryRows, SummarySkeleton } from '@/components/order-summary'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input, NativeSelect } from '@/components/ui/input'
import { Alert, Badge, Skeleton } from '@/components/ui/misc'
import { useAcceptChanges, useCart } from '@/features/cart'
import { sameValues, usePlaceOrder } from '@/features/checkout'
import { announce } from '@/lib/announcer'
import { formatEth } from '@/lib/eth'
import { useZodForm } from '@/lib/form'
import { cn, shortAddress } from '@/lib/utils'
import { loadCheckoutDraft, saveCheckoutDraft, useSession } from '@/session/session'

export const Route = createFileRoute('/_auth/checkout')({ component: CheckoutPage })

const STEPS = ['Seus dados', 'Carteira e rede', 'Revisão'] as const

function CheckoutPage() {
  const { user } = useSession()
  const cart = useCart()
  const pending = useQuery({ ...q.pendingOrders(user?.id ?? '_'), enabled: !!user })

  if (!user) return null
  if (cart.isPending) return <CheckoutSkeleton />
  if (cart.isError)
    return (
      <div className="mx-auto max-w-3xl px-5 py-16">
        <Alert tone="error" live title="Não foi possível carregar o carrinho" action={<Button size="sm" onClick={() => cart.refetch()}>Tentar de novo</Button>}>
          {cart.error.message}
        </Alert>
      </div>
    )

  const pendingOrder = pending.data?.items[0]
  if (cart.data.items.length === 0)
    return (
      <section className="mx-auto flex max-w-xl flex-col items-center gap-5 px-5 py-24 text-center">
        <h1 className="text-4xl font-semibold">Nada para pagar</h1>
        {pendingOrder ? (
          <>
            <p className="text-muted">Você tem um pedido aguardando confirmação.</p>
            <Button asChild>
              <Link to="/orders/$orderId" params={{ orderId: pendingOrder.id }}>
                Acompanhar pedido
              </Link>
            </Button>
          </>
        ) : (
          <>
            <p className="text-muted">Seu carrinho está vazio.</p>
            <Button asChild>
              <Link to="/">Explorar NFTs</Link>
            </Button>
          </>
        )}
      </section>
    )

  return <Checkout userId={user.id} defaultName={user.name} defaultEmail={user.email} owner={cart.owner} cartVersion={cart.data.version} pendingOrderId={pendingOrder?.id} />
}

function Checkout({
  userId,
  defaultName,
  defaultEmail,
  owner,
  cartVersion,
  pendingOrderId,
}: {
  userId: string
  defaultName: string
  defaultEmail: string
  owner: string
  cartVersion: number
  pendingOrderId?: string
}) {
  const navigate = useNavigate()
  const [draft] = useState(() => loadCheckoutDraft(userId))
  const [step, setStep] = useState(draft?.step ?? 0)
  const buyerForm = useZodForm(Buyer, draft?.buyer ?? { fullName: defaultName, email: defaultEmail, country: 'Brasil' }, 'buyer')
  const [walletId, setWalletId] = useState<string | null>(draft?.walletId ?? null)
  const [network, setNetwork] = useState<Network | null>((draft?.network as Network | null) ?? null)
  const [connection, setConnection] = useState<WalletConnection | null>(null)

  // Rascunho salvo a cada mudança: sobrevive a refresh e à expiração da sessão.
  useEffect(() => {
    saveCheckoutDraft({ userId, buyer: buyerForm.values as Buyer, walletId, network, step })
  }, [userId, buyerForm.values, walletId, network, step])

  const goTo = (s: number) => {
    setStep(s)
    requestAnimationFrame(() => document.getElementById('step-title')?.focus())
  }

  return (
    <div className="mx-auto max-w-6xl px-5 py-10">
      <h1 className="mb-6 text-4xl font-semibold">Pagamento</h1>
      {pendingOrderId && (
        <Alert tone="info" title="Você já tem um pedido aguardando confirmação" className="mb-6" action={<Button size="sm" variant="outline" asChild><Link to="/orders/$orderId" params={{ orderId: pendingOrderId }}>Acompanhar</Link></Button>}>
          Não é preciso comprar de novo: o pedido pendente continua sendo processado.
        </Alert>
      )}
      <ol className="mb-8 flex flex-wrap gap-2 sm:gap-4" aria-label="Etapas do pagamento">
        {STEPS.map((label, i) => (
          <li key={label} aria-current={i === step ? 'step' : undefined} className={cn('flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold', i === step ? 'bg-primary' : i < step ? 'bg-surface-2' : 'bg-surface text-muted')}>
            <span aria-hidden className="grid size-6 place-items-center rounded-full bg-black/25 font-mono text-xs">
              {i < step ? <Check className="size-3.5" /> : i + 1}
            </span>
            {label}
            {i < step && <span className="sr-only">(concluída)</span>}
          </li>
        ))}
      </ol>

      <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
        <section aria-labelledby="step-title" className="rounded-[var(--radius-lg)] bg-surface p-5 sm:p-8">
          <h2 id="step-title" tabIndex={-1} className="mb-6 text-2xl font-semibold outline-none">
            {step + 1}. {STEPS[step]}
          </h2>

          {step === 0 && (
            <form noValidate onSubmit={buyerForm.submit(async () => goTo(1))} className="space-y-5">
              <Field id={buyerForm.fieldId('fullName')} label="Nome completo" error={buyerForm.errors.fullName}>
                {(a) => <Input {...a} {...buyerForm.bind('fullName')} autoComplete="name" />}
              </Field>
              <Field id={buyerForm.fieldId('email')} label="E-mail para o recibo" error={buyerForm.errors.email}>
                {(a) => <Input {...a} {...buyerForm.bind('email')} type="email" autoComplete="email" />}
              </Field>
              <Field id={buyerForm.fieldId('country')} label="País" error={buyerForm.errors.country}>
                {(a) => <Input {...a} {...buyerForm.bind('country')} autoComplete="country-name" />}
              </Field>
              <div className="flex justify-between gap-3 pt-2">
                <Button variant="ghost" asChild>
                  <Link to="/cart">Voltar ao carrinho</Link>
                </Button>
                <Button type="submit">Continuar</Button>
              </div>
            </form>
          )}

          {step === 1 && (
            <WalletStep
              userId={userId}
              walletId={walletId}
              network={network}
              connection={connection}
              onSelect={(w, n) => {
                setWalletId(w)
                setNetwork(n)
                if (connection && (connection.walletId !== w || connection.network !== n)) setConnection(null)
              }}
              onConnection={setConnection}
              onBack={() => goTo(0)}
              onNext={() => goTo(2)}
            />
          )}

          {step === 2 && network && walletId && (
            <ReviewStep
              userId={userId}
              owner={owner}
              network={network}
              cartVersion={cartVersion}
              walletId={walletId}
              connection={connection}
              buyer={buyerForm.values as Buyer}
              onBack={() => goTo(1)}
              onEdit={goTo}
              onPlaced={(orderId) => navigate({ to: '/orders/$orderId', params: { orderId } })}
            />
          )}
          {step === 2 && (!network || !walletId) && (
            <Alert tone="warning" title="Escolha a carteira e a rede" action={<Button size="sm" onClick={() => goTo(1)}>Escolher</Button>} />
          )}
        </section>
        <SideSummary owner={owner} network={network ?? 'ethereum'} cartVersion={cartVersion} />
      </div>
    </div>
  )
}

function WalletStep({
  userId,
  walletId,
  network,
  connection,
  onSelect,
  onConnection,
  onBack,
  onNext,
}: {
  userId: string
  walletId: string | null
  network: Network | null
  connection: WalletConnection | null
  onSelect: (walletId: string | null, network: Network | null) => void
  onConnection: (c: WalletConnection | null) => void
  onBack: () => void
  onNext: () => void
}) {
  const wallets = useQuery(q.wallets(userId))
  const connect = useMutation({ mutationFn: ({ id, n }: { id: string; n: Network }) => api.wallets.connect(id, n) })
  const disconnect = useMutation({ mutationFn: ({ id, c }: { id: string; c: string }) => api.wallets.disconnect(id, c) })
  const [stepError, setStepError] = useState<string | null>(null)

  if (wallets.isPending) return <Skeleton className="h-40" />
  if (wallets.isError)
    return (
      <Alert tone="error" live title="Não foi possível carregar suas carteiras" action={<Button size="sm" onClick={() => wallets.refetch()}>Tentar de novo</Button>}>
        {wallets.error.message}
      </Alert>
    )
  const list = wallets.data.items
  if (list.length === 0)
    return (
      <div className="space-y-4">
        <Alert tone="info" title="Cadastre uma carteira para pagar">
          Você ainda não tem carteiras. Cadastre a principal e volte para concluir: seu carrinho e seus dados ficam salvos.
        </Alert>
        <div className="flex justify-between">
          <Button variant="ghost" onClick={onBack}>
            Voltar
          </Button>
          <Button asChild>
            <Link to="/account/wallets" search={{ returnTo: '/checkout' }}>
              Cadastrar carteira
            </Link>
          </Button>
        </div>
      </div>
    )

  const selected = list.find((w) => w.id === walletId) ?? null
  const isConnected = !!connection && connection.walletId === walletId && connection.network === network

  const doConnect = async () => {
    if (!selected || !network) return setStepError('Escolha a carteira e a rede antes de conectar.')
    setStepError(null)
    try {
      const c = await connect.mutateAsync({ id: selected.id, n: network })
      onConnection(c)
      announce(`${selected.label} conectada na rede ${NETWORK_LABEL[network]}.`, 'success')
    } catch (e) {
      setStepError(isApiError(e) ? e.message : 'Falha ao conectar.')
    }
  }

  const doDisconnect = async () => {
    if (!connection) return
    await disconnect.mutateAsync({ id: connection.walletId, c: connection.connectionId }).catch(() => undefined)
    onConnection(null)
    announce('Carteira desconectada.', 'info')
  }

  return (
    <div className="space-y-6">
      <fieldset>
        <legend className="mb-3 font-semibold">Carteira</legend>
        <div className="grid gap-3">
          {list.map((w) => (
            <WalletOption key={w.id} wallet={w} checked={w.id === walletId} onChange={() => onSelect(w.id, network && w.networks.includes(network) ? network : (w.networks[0] ?? null))} />
          ))}
        </div>
      </fieldset>

      {selected && (
        <div className="flex flex-col gap-2">
          <label htmlFor="checkout-network" className="font-semibold">
            Rede
          </label>
          <NativeSelect id="checkout-network" value={network ?? ''} onChange={(e) => onSelect(selected.id, (e.target.value || null) as Network | null)}>
            {selected.networks.map((n) => (
              <option key={n} value={n}>
                {NETWORK_LABEL[n]}
              </option>
            ))}
          </NativeSelect>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 rounded-[var(--radius-md)] bg-surface-2 p-4" aria-live="polite">
        {isConnected ? (
          <>
            <Badge tone="success">
              <Plug className="size-3" aria-hidden /> Conectada
            </Badge>
            <span className="font-mono text-sm">
              {selected && shortAddress(selected.address)} · {network && NETWORK_LABEL[network]}
            </span>
            <Button variant="ghost" size="sm" className="ml-auto" onClick={doDisconnect} loading={disconnect.isPending}>
              <Unplug aria-hidden /> Desconectar
            </Button>
          </>
        ) : (
          <>
            <Badge>Não conectada</Badge>
            <span className="text-sm text-muted">Conexão simulada: nenhuma extensão real é usada.</span>
            <Button size="sm" className="ml-auto" onClick={doConnect} loading={connect.isPending} disabled={!selected || !network}>
              <Plug aria-hidden /> Conectar carteira
            </Button>
          </>
        )}
      </div>
      {stepError && (
        <Alert tone="error" live title="Conexão não concluída">
          {stepError}
        </Alert>
      )}

      <div className="flex justify-between gap-3">
        <Button variant="ghost" onClick={onBack}>
          Voltar
        </Button>
        <Button
          onClick={() => {
            if (!isConnected) return setStepError('Conecte a carteira para continuar.')
            onNext()
          }}
        >
          Revisar pedido
        </Button>
      </div>
    </div>
  )
}

function WalletOption({ wallet, checked, onChange }: { wallet: Wallet; checked: boolean; onChange: () => void }) {
  return (
    <label className={cn('flex cursor-pointer items-center gap-4 rounded-[var(--radius-md)] border-2 bg-surface-2 p-4', checked ? 'border-primary' : 'border-transparent')}>
      <input type="radio" name="wallet" checked={checked} onChange={onChange} className="size-4 accent-[#d28a4c]" />
      <span className="flex-1">
        <span className="block font-semibold">
          {wallet.label} <span className="text-sm font-normal text-muted">({wallet.role === 'primary' ? 'principal' : 'secundária'})</span>
        </span>
        <span className="block font-mono text-sm text-muted">
          {WALLET_PROVIDER_LABEL[wallet.provider]} · {shortAddress(wallet.address)}
        </span>
      </span>
    </label>
  )
}

function ReviewStep({
  userId,
  owner,
  network,
  cartVersion,
  walletId,
  connection,
  buyer,
  onBack,
  onEdit,
  onPlaced,
}: {
  userId: string
  owner: string
  network: Network
  cartVersion: number
  walletId: string
  connection: WalletConnection | null
  buyer: Buyer
  onBack: () => void
  onEdit: (step: number) => void
  onPlaced: (orderId: string) => void
}) {
  const quote = useQuery(q.quote(owner, network, cartVersion))
  const accept = useAcceptChanges()
  /** Cotação que o usuário viu e aceitou. Se a atual divergir, exige nova confirmação. */
  const [acked, setAcked] = useState<Quote | null>(null)
  const [retrying, setRetrying] = useState(0)
  const place = usePlaceOrder(userId, owner, setRetrying)

  const current = quote.data
  // Primeira cotação válida vista = a que o usuário está revisando.
  if (current && current.valid && !acked) setAcked(current)

  const changed = !!current && !!acked && !sameValues(current, acked)
  const staleError = place.error && isApiError(place.error) && place.error.code === 'QUOTE_STALE'
  const canConfirm = !!current && current.valid && !changed && !quote.isFetching && !!connection

  const confirm = async () => {
    if (!current || !connection) return
    setRetrying(0)
    try {
      const order = await place.mutateAsync({ quoteId: current.id, walletId, connectionId: connection.connectionId, network, buyer })
      announce('Pedido enviado. Aguardando confirmação do pagamento.', 'info')
      onPlaced(order.id)
    } catch (e) {
      // Mantém `acked` com os valores antigos: a diferença força nova confirmação.
      if (isApiError(e) && e.code === 'QUOTE_STALE') void quote.refetch()
    }
  }

  if (quote.isPending) return <SummarySkeleton />
  if (quote.isError && !current)
    return (
      <Alert tone="error" live title="Não foi possível revisar o pedido" action={<Button size="sm" onClick={() => quote.refetch()}>Tentar de novo</Button>}>
        {quote.error.message}
      </Alert>
    )
  if (!current) return null

  return (
    <div className="space-y-6">
      {(!current.valid || changed || staleError) && (
        <Alert
          tone="warning"
          live
          title="Os valores mudaram. Revise e confirme de novo."
          action={
            !current.valid ? (
              <Button size="sm" onClick={() => accept.mutate(undefined, { onSuccess: () => setAcked(null) })} loading={accept.isPending}>
                Aceitar novos valores
              </Button>
            ) : (
              <Button size="sm" onClick={() => setAcked(current)}>
                Revisei os novos valores
              </Button>
            )
          }
        >
          {staleError ? place.error.message : 'Preço, disponibilidade ou taxas foram atualizados desde a última revisão.'}
        </Alert>
      )}

      <ul className="space-y-3" data-testid="review-lines">
        {current.lines.map((l) => (
          <li key={l.itemId} className={cn('flex items-center gap-4 rounded-[var(--radius-md)] bg-surface-2 p-3', l.status !== 'ok' && 'ring-2 ring-warning')}>
            <img src={l.imageUrl} alt="" width={56} height={56} className="size-14 rounded-[var(--radius-sm)]" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{l.name}</p>
              <p className="text-sm text-muted">
                {l.editionName} · {l.quantity} × {formatEth(l.unitPriceEth)}
              </p>
              {l.status !== 'ok' && <Badge tone="warning">{STATUS_TEXT[l.status]}</Badge>}
            </div>
            <p className="font-mono text-sm">{formatEth(l.lineTotalEth, 6)}</p>
          </li>
        ))}
      </ul>

      <dl className="grid gap-4 rounded-[var(--radius-md)] bg-surface-2 p-4 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-muted">Colecionador</dt>
          <dd>
            {buyer.fullName} · {buyer.email} · {buyer.country}{' '}
            <Button variant="link" size="sm" onClick={() => onEdit(0)}>
              Editar
            </Button>
          </dd>
        </div>
        <div>
          <dt className="text-muted">Pagamento</dt>
          <dd>
            {NETWORK_LABEL[network]} {connection ? '· carteira conectada' : '· carteira desconectada'}{' '}
            <Button variant="link" size="sm" onClick={() => onEdit(1)}>
              Alterar
            </Button>
          </dd>
        </div>
      </dl>

      <SummaryRows totals={current} />

      {place.isPending && (
        <p className="text-sm text-muted" role="status">
          {retrying ? `A rede está lenta. Confirmando o mesmo pedido (tentativa ${retrying + 1})…` : 'Enviando pedido…'}
        </p>
      )}
      {place.isError && !staleError && (
        <Alert tone="error" live title="O pedido não foi enviado">
          {place.error.message} Seus itens continuam no carrinho.
        </Alert>
      )}
      {!connection && <Alert tone="warning" title="Carteira desconectada" action={<Button size="sm" onClick={() => onEdit(1)}>Reconectar</Button>} />}

      <div className="flex justify-between gap-3">
        <Button variant="ghost" onClick={onBack} disabled={place.isPending}>
          Voltar
        </Button>
        <Button onClick={confirm} loading={place.isPending} disabled={!canConfirm} data-testid="confirm-order">
          Confirmar compra · {formatEth(current.totalEth, 6)}
        </Button>
      </div>
    </div>
  )
}

function SideSummary({ owner, network, cartVersion }: { owner: string; network: Network; cartVersion: number }) {
  const quote = useQuery(q.quote(owner, network, cartVersion))
  return (
    <aside aria-label="Resumo do pedido" className="h-fit space-y-4 rounded-[var(--radius-lg)] bg-surface p-6 lg:sticky lg:top-24">
      <h2 className="text-xl font-semibold">Resumo</h2>
      {quote.data ? (
        <>
          <p className="text-sm text-muted">
            {quote.data.lines.reduce((s, l) => s + l.quantity, 0)} item(ns) · rede {NETWORK_LABEL[network]}
          </p>
          <SummaryRows totals={quote.data} />
        </>
      ) : (
        <SummarySkeleton />
      )}
    </aside>
  )
}

function CheckoutSkeleton() {
  return (
    <div className="mx-auto max-w-6xl px-5 py-10" aria-busy="true" aria-label="Carregando pagamento">
      <Skeleton className="mb-6 h-10 w-56" />
      <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
        <Skeleton className="h-96 rounded-[var(--radius-lg)]" />
        <Skeleton className="h-64 rounded-[var(--radius-lg)]" />
      </div>
    </div>
  )
}
