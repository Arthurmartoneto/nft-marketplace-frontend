import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Check, Plug, Unplug } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Buyer, NETWORK_LABEL, WALLET_PROVIDER_LABEL, type Network, type Quote, type Wallet, type WalletConnection } from '@/contracts'
import { isApiError } from '@/api/client'
import { api } from '@/api/endpoints'
import { q } from '@/api/queries'
import { Breadcrumb, CTA, FormField, LineItems, RADIO } from '@/components/checkout/parts'
import { MobileTopBar } from '@/components/layout/mobile-top-bar'
import { SummaryRows, SummarySkeleton } from '@/components/order-summary'
import { Button } from '@/components/ui/button'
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

/** Duas colunas do desktop: conteúdo da etapa | "Seus NFTs" (405 px no layout). */
const COLUMNS = 'grid gap-y-10 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-x-8 xl:grid-cols-[minmax(0,1fr)_405px]'
/** Bloco de opção/informação: cartão arredondado no mobile, linha com contorno no desktop. */
const CARD = 'rounded-2xl border border-transparent bg-surface p-4 lg:rounded-[var(--radius-sm)] lg:border-border lg:bg-transparent'
/** Par de ações da etapa: no mobile o CTA fica em cima e ocupa a largura. */
const ACTIONS = 'flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3'
const NEXT = cn(CTA, 'w-full sm:w-auto sm:min-w-56')
const BACK = 'min-h-11 text-muted hover:text-foreground'

function CheckoutPage() {
  const { user } = useSession()
  const cart = useCart()
  const pending = useQuery({ ...q.pendingOrders(user?.id ?? '_'), enabled: !!user })

  if (!user) return null
  if (cart.isPending) return <CheckoutSkeleton />
  if (cart.isError)
    return (
      <div className="mx-auto max-w-[1200px]">
        <MobileTopBar title="Pagamento com carteira" fallback="/cart" />
        <div className="mx-auto max-w-3xl px-6 py-10 lg:py-16">
          <Alert tone="error" live title="Não foi possível carregar o carrinho" action={<Button size="sm" onClick={() => cart.refetch()}>Tentar de novo</Button>}>
            {cart.error.message}
          </Alert>
        </div>
      </div>
    )

  const pendingOrder = pending.data?.items[0]
  if (cart.data.items.length === 0)
    return (
      <div className="mx-auto max-w-[1200px]">
        <MobileTopBar title="Pagamento com carteira" fallback="/cart" />
        <section className="mx-auto flex max-w-xl flex-col items-center gap-5 px-6 py-16 text-center lg:py-24">
          <h1 className="text-2xl font-bold">Nada para pagar</h1>
          {pendingOrder ? (
            <>
              <p className="text-muted">Você tem um pedido aguardando confirmação.</p>
              <Button asChild className={NEXT}>
                <Link to="/orders/$orderId" params={{ orderId: pendingOrder.id }}>
                  Acompanhar pedido
                </Link>
              </Button>
            </>
          ) : (
            <>
              <p className="text-muted">Seu carrinho está vazio.</p>
              <Button asChild className={NEXT}>
                <Link to="/">Explorar NFTs</Link>
              </Button>
            </>
          )}
        </section>
      </div>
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
    <div className="mx-auto max-w-[1200px] pb-12 lg:pb-16">
      <MobileTopBar title="Pagamento com carteira" fallback="/cart" />
      <div className="px-6 min-[1248px]:px-0">
        <Breadcrumb current="Pagamento" />
        <h1 className="sr-only">Pagamento</h1>
        {pendingOrderId && (
          <Alert tone="info" title="Você já tem um pedido aguardando confirmação" className="mb-6" action={<Button size="sm" variant="outline" asChild><Link to="/orders/$orderId" params={{ orderId: pendingOrderId }}>Acompanhar</Link></Button>}>
            Não é preciso comprar de novo: o pedido pendente continua sendo processado.
          </Alert>
        )}
        <ol className="mb-8 flex items-center gap-3 text-sm lg:mt-3" aria-label="Etapas do pagamento">
          {STEPS.map((label, i) => (
            <li key={label} aria-current={i === step ? 'step' : undefined} className={cn('flex items-center gap-2', i === step ? 'font-bold text-foreground' : 'text-muted', i > 0 && "before:mr-1 before:h-px before:content-[''] before:w-4 before:bg-border sm:before:w-8")}>
              <span
                aria-hidden
                className={cn(
                  'grid size-7 shrink-0 place-items-center rounded-[var(--radius-md)] border text-xs font-bold',
                  i === step ? 'border-primary bg-primary text-primary-foreground' : i < step ? 'border-primary text-accent' : 'border-border',
                )}
              >
                {i < step ? <Check className="size-4" /> : i + 1}
              </span>
              {/* No mobile só a etapa atual mostra o nome; as demais continuam nomeadas para leitores de tela. */}
              <span className={cn(i !== step && 'sr-only sm:not-sr-only')}>{label}</span>
              {i < step && <span className="sr-only">(concluída)</span>}
            </li>
          ))}
        </ol>

        <div className={cn(step < 2 && COLUMNS)}>
          <section aria-labelledby="step-title" className="min-w-0">
            <h2 id="step-title" tabIndex={-1} className="mb-5 text-lg font-bold outline-none">
              {step + 1}. {STEPS[step]}
            </h2>

            {step === 0 && (
              <form noValidate onSubmit={buyerForm.submit(async () => goTo(1))} className="space-y-6">
                <fieldset className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
                  <legend className="mb-4 text-muted">Perfil do colecionador</legend>
                  <FormField id={buyerForm.fieldId('fullName')} label="Nome completo" required error={buyerForm.errors.fullName}>
                    {(a) => <Input {...a} {...buyerForm.bind('fullName')} autoComplete="name" />}
                  </FormField>
                  <FormField id={buyerForm.fieldId('email')} label="E-mail para o recibo" required error={buyerForm.errors.email}>
                    {(a) => <Input {...a} {...buyerForm.bind('email')} type="email" autoComplete="email" />}
                  </FormField>
                  <FormField id={buyerForm.fieldId('country')} label="País" required error={buyerForm.errors.country}>
                    {(a) => <Input {...a} {...buyerForm.bind('country')} autoComplete="country-name" />}
                  </FormField>
                </fieldset>
                <div className={ACTIONS}>
                  <Button variant="ghost" asChild className={BACK}>
                    <Link to="/cart">Voltar ao carrinho</Link>
                  </Button>
                  <Button type="submit" className={NEXT}>
                    Continuar
                  </Button>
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
          {/* Na revisão a própria etapa mostra "Seus NFTs" e os totais na coluna da direita. */}
          {step < 2 && <SideSummary owner={owner} network={network ?? 'ethereum'} cartVersion={cartVersion} />}
        </div>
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

  // Sem escolha prévia, a carteira principal (e a primeira rede dela) já vem selecionada: um passo a menos até conectar.
  const items = wallets.data?.items
  useEffect(() => {
    if (walletId || !items?.length) return
    const preferred = items.find((w) => w.role === 'primary') ?? items[0]!
    onSelect(preferred.id, preferred.networks[0] ?? null)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só ao carregar a lista; onSelect muda a cada render
  }, [items, walletId])

  if (wallets.isPending)
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Carregando carteiras">
        <Skeleton className="h-24 rounded-2xl lg:rounded-[var(--radius-sm)]" />
        <Skeleton className="h-24 rounded-2xl lg:rounded-[var(--radius-sm)]" />
      </div>
    )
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
        <div className={ACTIONS}>
          <Button variant="ghost" onClick={onBack} className={BACK}>
            Voltar
          </Button>
          <Button asChild className={NEXT}>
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
    <div className="space-y-7">
      <fieldset>
        {/* A legenda nomeia o grupo; o título visível divide a linha com "Trocar carteira" (um link absoluto sobre o fieldset caía em cima do cartão). */}
        <legend className="sr-only">Carteira</legend>
        <div className="mb-2 flex items-center justify-between gap-4">
          <p className="font-bold" aria-hidden>
            Carteira
          </p>
          <Link to="/account/wallets" search={{ returnTo: '/checkout' }} className="flex min-h-11 items-center text-sm font-bold text-accent underline-offset-4 hover:underline">
            Trocar carteira
          </Link>
        </div>
        <div className="grid gap-3">
          {list.map((w) => (
            <WalletOption key={w.id} wallet={w} checked={w.id === walletId} onChange={() => onSelect(w.id, network && w.networks.includes(network) ? network : (w.networks[0] ?? null))} />
          ))}
        </div>
      </fieldset>

      {selected && (
        <div className="flex flex-col gap-2">
          <label htmlFor="checkout-network" className="font-bold">
            Rede
          </label>
          <NativeSelect id="checkout-network" className="h-12 max-lg:rounded-2xl max-lg:border-line max-lg:bg-surface lg:h-10" value={network ?? ''} onChange={(e) => onSelect(selected.id, (e.target.value || null) as Network | null)}>
            {selected.networks.map((n) => (
              <option key={n} value={n}>
                {NETWORK_LABEL[n]}
              </option>
            ))}
          </NativeSelect>
        </div>
      )}

      <div className={cn(CARD, 'flex flex-wrap items-center gap-3', isConnected && 'border-foreground lg:border-foreground')} aria-live="polite">
        {isConnected ? (
          <>
            <Badge tone="success">
              <Plug className="size-3" aria-hidden /> Conectada
            </Badge>
            <span className="text-sm">
              <span className="whitespace-nowrap">{selected && shortAddress(selected.address)}</span> · {network && NETWORK_LABEL[network]}
            </span>
            <Button variant="ghost" size="sm" className="ml-auto min-h-11 lg:min-h-9" onClick={doDisconnect} loading={disconnect.isPending}>
              <Unplug aria-hidden /> Desconectar
            </Button>
          </>
        ) : (
          <>
            <Badge>Não conectada</Badge>
            <span className="min-w-0 flex-1 basis-48 text-sm text-muted">Conexão simulada: nenhuma extensão real é usada.</span>
            <Button size="sm" className="ml-auto h-11 max-lg:rounded-full max-lg:px-5 lg:h-9" onClick={doConnect} loading={connect.isPending} disabled={!selected || !network}>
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

      <div className={ACTIONS}>
        <Button variant="ghost" onClick={onBack} className={BACK}>
          Voltar
        </Button>
        <Button
          className={NEXT}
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
  const provider = WALLET_PROVIDER_LABEL[wallet.provider]
  return (
    <label className={cn(CARD, 'flex cursor-pointer items-center gap-4 transition-colors', checked && 'border-foreground lg:border-foreground')}>
      <input type="radio" name="wallet" checked={checked} onChange={onChange} className={RADIO} />
      <span className="min-w-0 flex-1">
        <span className="block font-bold">
          {wallet.label} <span className="text-sm font-normal text-muted">({wallet.role === 'primary' ? 'principal' : 'secundária'})</span>
        </span>
        <span className="block text-sm text-muted">
          {/* Mobile: tipo e endereço em linhas próprias, para o "·" não ficar órfão na quebra. */}
          <span className="max-sm:block">{provider}</span>
          <span className="max-sm:sr-only"> · </span>
          <span className="whitespace-nowrap">{shortAddress(wallet.address)}</span>
        </span>
        <span className="block text-sm text-muted">
          {wallet.networks.length === 1 ? 'Rede' : 'Redes'} {wallet.networks.map((n) => NETWORK_LABEL[n]).join(', ')}
        </span>
      </span>
      <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full border border-border bg-surface-2 text-sm font-bold text-accent">
        {provider.charAt(0)}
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

  if (quote.isPending)
    return (
      <div className="max-w-md">
        <SummarySkeleton />
      </div>
    )
  if (quote.isError && !current)
    return (
      <Alert tone="error" live title="Não foi possível revisar o pedido" action={<Button size="sm" onClick={() => quote.refetch()}>Tentar de novo</Button>}>
        {quote.error.message}
      </Alert>
    )
  if (!current) return null

  return (
    <div className={COLUMNS}>
      <div className="min-w-0 space-y-5">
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

        <dl className="grid gap-3 sm:grid-cols-2">
          <div className={CARD}>
            <dt className="flex items-center justify-between gap-3 font-bold">
              Colecionador
              <Button variant="link" size="sm" className="min-h-11 px-0 lg:min-h-0" onClick={() => onEdit(0)}>
                Editar
              </Button>
            </dt>
            <dd className="space-y-0.5 text-sm text-muted">
              <span className="block text-base text-foreground">{buyer.fullName}</span>
              <span className="block break-all">{buyer.email}</span>
              <span className="block">{buyer.country}</span>
            </dd>
          </div>
          <div className={CARD}>
            <dt className="flex items-center justify-between gap-3 font-bold">
              Pagamento
              <Button variant="link" size="sm" className="min-h-11 px-0 lg:min-h-0" onClick={() => onEdit(1)}>
                Alterar
              </Button>
            </dt>
            <dd className="space-y-0.5 text-sm text-muted">
              <span className="block text-base text-foreground">{NETWORK_LABEL[network]}</span>
              <span className="block">{connection ? 'Carteira conectada' : 'Carteira desconectada'}</span>
            </dd>
          </div>
        </dl>

        {!connection && <Alert tone="warning" title="Carteira desconectada" action={<Button size="sm" onClick={() => onEdit(1)}>Reconectar</Button>} />}
      </div>

      <div className="min-w-0 space-y-5">
        <div>
          <h3 className="text-lg font-bold">Seus NFTs</h3>
          <LinesHeader />
          <LineItems lines={current.lines} data-testid="review-lines" />
        </div>

        <SummaryRows totals={current} estimated />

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

        <div className="flex flex-col gap-2">
          <Button onClick={confirm} loading={place.isPending} disabled={!canConfirm} data-testid="confirm-order" className={cn(CTA, 'w-full')}>
            Confirmar compra · {formatEth(current.totalEth, 6)}
          </Button>
          <Button variant="ghost" onClick={onBack} disabled={place.isPending} className={BACK}>
            Voltar
          </Button>
        </div>
      </div>
    </div>
  )
}

/** Cabeçalho visual "NFTs | Subtotal" sobre a divisória, como no layout. */
function LinesHeader() {
  return (
    <div aria-hidden className="mb-3 mt-1 flex justify-between border-b border-line pb-2 font-medium">
      <span>NFTs</span>
      <span>Subtotal</span>
    </div>
  )
}

function SideSummary({ owner, network, cartVersion }: { owner: string; network: Network; cartVersion: number }) {
  const quote = useQuery(q.quote(owner, network, cartVersion))
  return (
    <aside aria-labelledby="side-summary-title" className="h-fit min-w-0 space-y-5 lg:sticky lg:top-24">
      <div>
        <h2 id="side-summary-title" className="text-lg font-bold">
          Seus NFTs
        </h2>
        <LinesHeader />
        {quote.data ? (
          <LineItems lines={quote.data.lines} />
        ) : (
          <div className="space-y-3" aria-hidden>
            <Skeleton className="h-[70px] rounded-2xl lg:rounded-none" />
          </div>
        )}
      </div>
      {quote.data ? (
        <>
          <p className="text-center text-sm text-muted">
            {quote.data.lines.reduce((s, l) => s + l.quantity, 0)} item(ns) · rede {NETWORK_LABEL[network]}
            <br />
            Tem um código promocional?{' '}
            <Link to="/cart" className="inline-flex min-h-6 items-center text-accent underline underline-offset-4">
              Aplique no carrinho
            </Link>
          </p>
          <SummaryRows totals={quote.data} estimated />
        </>
      ) : (
        <SummarySkeleton />
      )}
    </aside>
  )
}

function CheckoutSkeleton() {
  return (
    <div className="mx-auto max-w-[1200px] pb-12" aria-busy="true" aria-label="Carregando pagamento">
      <MobileTopBar title="Pagamento com carteira" fallback="/cart" />
      <div className="px-6 min-[1248px]:px-0">
        <Breadcrumb current="Pagamento" />
        <Skeleton className="mb-8 h-7 w-64 lg:mt-3" />
        <div className={COLUMNS}>
          <Skeleton className="h-72 rounded-2xl lg:rounded-[var(--radius-sm)]" />
          <Skeleton className="h-64 rounded-2xl lg:rounded-[var(--radius-sm)]" />
        </div>
      </div>
    </div>
  )
}
