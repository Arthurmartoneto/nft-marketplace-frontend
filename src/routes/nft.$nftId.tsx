import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Heart } from 'lucide-react'
import { Tabs } from 'radix-ui'
import { useEffect, useState } from 'react'
import * as z from 'zod/mini'
import { CATEGORY_LABEL, NETWORK_LABEL, type NftDetail } from '@/contracts'
import { isApiError } from '@/api/client'
import { q } from '@/api/queries'
import { MobileTopBar } from '@/components/layout/mobile-top-bar'
import { EditionChips } from '@/components/nft-detail/edition-chips'
import { FavoriteButton } from '@/components/nft-detail/favorite-button'
import { Gallery } from '@/components/nft-detail/gallery'
import { LikesPanel } from '@/components/nft-detail/likes-panel'
import { DesktopPurchase, MobilePurchaseBar, type PurchaseProps } from '@/components/nft-detail/purchase'
import { RelatedNfts } from '@/components/nft-detail/related-nfts'
import { ShareButton } from '@/components/nft-detail/share-button'
import { useIsDesktop } from '@/components/nft-detail/use-is-desktop'
import { NotFound } from '@/components/route-states'
import { Button } from '@/components/ui/button'
import { Alert, Skeleton } from '@/components/ui/misc'
import { useAddToCart } from '@/features/cart'
import { formatEth, mulEth } from '@/lib/eth'
import { cn, shortAddress } from '@/lib/utils'

export const Route = createFileRoute('/nft/$nftId')({
  validateSearch: z.object({ edition: z.catch(z.optional(z.string()), undefined) }),
  loader: ({ context, params }) => {
    void context.queryClient.prefetchQuery(q.nft(params.nftId))
  },
  component: NftPage,
})

/** Grade de 1200 px (com respiro lateral quando a janela é menor que o frame de 1440). */
const container = 'mx-auto w-full max-w-[1248px] lg:px-6'

const tab =
  '-mb-px min-h-11 border-b-2 border-transparent text-left text-base text-muted transition-colors hover:text-accent data-[state=active]:border-primary data-[state=active]:font-bold data-[state=active]:text-accent'

function NftPage() {
  const { nftId } = Route.useParams()
  const { data, isPending, isError, error, refetch, isFetching } = useQuery(q.nft(nftId))

  useEffect(() => {
    if (data) document.title = `${data.name} — NFT Marketplace`
  }, [data])

  if (isPending) return <DetailSkeleton />
  if (isError) {
    if (isApiError(error) && error.code === 'NOT_FOUND')
      return (
        <>
          <MobileTopBar />
          <NotFound title="NFT não encontrado" message={`Não existe NFT com o identificador "${nftId}". Ele pode ter sido removido.`} />
        </>
      )
    return (
      <>
        <MobileTopBar />
        <div className="mx-auto max-w-3xl px-6 py-10 lg:py-16">
          <Alert
            tone="error"
            live
            title="Não foi possível carregar este NFT"
            action={
              <Button size="sm" onClick={() => refetch()} loading={isFetching}>
                Tentar de novo
              </Button>
            }
          >
            {error.message}
          </Alert>
        </div>
      </>
    )
  }
  return <NftView nft={data} />
}

function NftView({ nft }: { nft: NftDetail }) {
  const search = Route.useSearch()
  const navigate = useNavigate({ from: '/nft/$nftId' })
  const isDesktop = useIsDesktop()
  const edition = nft.editions.find((e) => e.id === search.edition) ?? nft.editions.find((e) => e.available > 0) ?? nft.editions[0]!
  const max = Math.min(edition.available, edition.maxPerOrder)
  const [rawQty, setQty] = useState(1)
  // Quantidade sempre dentro do limite da edição selecionada.
  const qty = Math.max(1, Math.min(rawQty, max || 1))

  const add = useAddToCart()
  const unavailable = edition.available === 0
  const addError = add.error && isApiError(add.error) ? add.error : null

  const addToCart = async (thenGo: boolean) => {
    await add.mutateAsync({ nftId: nft.id, editionId: edition.id, quantity: qty, name: nft.name })
    if (thenGo) void navigate({ to: '/cart' })
  }

  const purchase: PurchaseProps = {
    name: nft.name,
    qty,
    max,
    onQty: setQty,
    total: formatEth(mulEth(edition.priceEth, qty)),
    pending: add.isPending,
    onAdd: () => void addToCart(false),
    onBuy: () => void addToCart(true),
  }

  const likes = `${nft.likes} ${nft.likes === 1 ? 'curtida' : 'curtidas'}`
  // "ID do token": o número de série do nome (ex.: "#042"); sem ele, o identificador do NFT.
  const tokenId = /#\s*(\d+)/.exec(nft.name)?.[0].replace(/\s/g, '') ?? nft.id
  const mintedAt = new Date(nft.createdAt).toLocaleDateString('pt-BR', { dateStyle: 'long' })
  const showBar = !isDesktop && !unavailable

  return (
    <article className={cn('lg:pb-24', showBar ? 'pb-48' : 'pb-12')} data-testid="nft-detail">
      <div className="bg-surface lg:bg-transparent">
        <MobileTopBar action={isDesktop ? undefined : <FavoriteButton nft={nft} variant="icon" />} />

        <div className={container}>
          <nav aria-label="Trilha" className="hidden pb-3 pt-6 text-sm font-bold lg:block">
            <Link to="/" className="hover:text-accent">
              Início
            </Link>
            <span aria-hidden> / </span>
            <Link to="/" search={{ category: [nft.category] }} className="hover:text-accent">
              Mercado
            </Link>
            <span className="sr-only" aria-current="page">
              {' '}
              / {nft.name}
            </span>
          </nav>

          <div className="lg:grid lg:grid-cols-[minmax(0,572fr)_minmax(0,595fr)] lg:items-start lg:gap-8">
            <Gallery key={nft.id} gallery={nft.gallery} />

            <section
              aria-labelledby="nft-title"
              className="relative -mt-9 space-y-5 rounded-t-[32px] bg-background px-6 pt-8 lg:mt-0 lg:space-y-4 lg:rounded-none lg:bg-transparent lg:p-0"
            >
              <div className="lg:border-b lg:border-line lg:pb-3">
                <div className="flex items-start justify-between gap-3">
                  <h1 id="nft-title" className="text-xl font-bold leading-tight lg:text-2xl">
                    {nft.name}
                  </h1>
                  <p className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-primary px-3 py-1 text-sm font-bold lg:hidden">
                    <Heart className="size-4 fill-accent text-accent" aria-hidden />
                    {nft.likes}
                    <span className="sr-only"> {nft.likes === 1 ? 'curtida' : 'curtidas'}</span>
                  </p>
                </div>
                <div className="mt-2 hidden flex-wrap items-center justify-between gap-x-6 gap-y-1 lg:flex">
                  <p className="text-xl font-bold text-accent">
                    <span className="sr-only">Preço da edição {edition.name}: </span>
                    {formatEth(edition.priceEth)}
                  </p>
                  <p className="inline-flex items-center gap-2 text-sm">
                    <Heart className="size-4 fill-accent text-accent" aria-hidden />
                    {likes} de colecionadores
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <h2 className="sr-only text-sm font-bold lg:not-sr-only">Sobre este NFT:</h2>
                <p className="text-sm leading-6 text-muted lg:line-clamp-3 lg:leading-[22px]">{nft.description}</p>
              </div>

              <div className="space-y-2">
                <EditionChips
                  editions={nft.editions}
                  selectedId={edition.id}
                  onSelect={(id) => void navigate({ search: { edition: id }, replace: true, resetScroll: false })}
                />
                {!unavailable && (
                  <p className="text-sm text-muted">
                    {edition.available} de {edition.supply} disponíveis · até {edition.maxPerOrder} por pedido
                  </p>
                )}
              </div>

              {unavailable && (
                <Alert tone="warning" title="Edição indisponível" live>
                  Esta edição está esgotada. Escolha outra edição, se houver.
                </Alert>
              )}
              {addError && (
                <Alert tone="error" title="Não foi possível adicionar" live>
                  {addError.message}
                </Alert>
              )}

              {isDesktop &&
                (unavailable ? (
                  <FavoriteButton nft={nft} variant="labelled" />
                ) : (
                  <DesktopPurchase {...purchase}>
                    <FavoriteButton nft={nft} variant="labelled" />
                  </DesktopPurchase>
                ))}

              <dl className="space-y-2 text-sm leading-6 text-muted">
                <div>
                  <dt className="inline">ID do token: </dt>
                  <dd className="inline">{tokenId}</dd>
                </div>
                <div>
                  <dt className="inline">Coleção: </dt>
                  <dd className="inline">{CATEGORY_LABEL[nft.category]}</dd>
                </div>
                {nft.tags.length > 0 && (
                  <div>
                    <dt className="inline">Atributos: </dt>
                    <dd className="inline">{nft.tags.join(', ')}</dd>
                  </div>
                )}
              </dl>

              <ShareButton name={nft.name} className="min-h-11 lg:min-h-0" />
            </section>
          </div>
        </div>
      </div>

      <div className={cn(container, 'px-6')}>
        <section aria-label="Informações do NFT" className="mt-12 lg:mt-20">
          {/* Abas de verdade (Radix): setas alternam, Tab entra no painel. Volta a "Detalhes" ao trocar de NFT. */}
          <Tabs.Root key={nft.id} defaultValue="details">
            <Tabs.List aria-label="Informações do NFT" className="flex flex-wrap gap-x-8 border-b border-line">
              <Tabs.Trigger value="details" className={tab}>
                Detalhes do NFT
              </Tabs.Trigger>
              {/* O contrato não tem avaliações: a aba mostra o que existe de fato, as curtidas. */}
              <Tabs.Trigger value="likes" className={tab}>
                Curtidas<span className="max-sm:sr-only"> de colecionadores</span> ({nft.likes})
              </Tabs.Trigger>
            </Tabs.List>

            <Tabs.Content value="details" className="space-y-4 pt-4 text-sm leading-[22px] text-muted">
              <p className="hidden whitespace-pre-line lg:block">{nft.description}</p>
              <dl className="space-y-4">
                <div>
                  <dt className="font-bold text-foreground">Rede:</dt>
                  <dd>
                    Cunhado na {NETWORK_LABEL[nft.network]} em {mintedAt}.
                  </dd>
                </div>
                <div>
                  <dt className="font-bold text-foreground">Contrato:</dt>
                  <dd title={nft.contractAddress}>{shortAddress(nft.contractAddress)}</dd>
                </div>
                <div>
                  <dt className="font-bold text-foreground">Artista:</dt>
                  <dd className="mt-1 flex items-center gap-2">
                    <img src={nft.artist.avatarUrl} alt="" width={24} height={24} loading="lazy" className="size-6 rounded-full" />
                    <Link to="/" search={{ q: nft.artist.name }} hash="catalogo" className="underline underline-offset-4 hover:text-accent" title="Ver obras deste artista no mercado">
                      {nft.artist.name}
                    </Link>
                  </dd>
                </div>
              </dl>
              <p>Histórico de atividade e ofertas não fazem parte desta versão.</p>
            </Tabs.Content>

            <Tabs.Content value="likes" className="pt-4">
              <LikesPanel nft={nft} />
            </Tabs.Content>
          </Tabs.Root>
        </section>

        <RelatedNfts nft={nft} />
      </div>

      {showBar && <MobilePurchaseBar {...purchase} />}
    </article>
  )
}

function DetailSkeleton() {
  return (
    <div aria-busy="true" aria-label="Carregando NFT" data-testid="detail-skeleton" className="pb-12 lg:pb-24">
      <div className="bg-surface lg:bg-transparent">
        <MobileTopBar />
        <div className={container}>
          <Skeleton className="mb-3 mt-6 hidden h-5 w-40 lg:block" />
          <div className="lg:grid lg:grid-cols-[minmax(0,572fr)_minmax(0,595fr)] lg:items-start lg:gap-8">
            <div className="px-6 lg:grid lg:grid-cols-[100px_minmax(0,1fr)] lg:gap-7 lg:px-0">
              <div className="hidden flex-col gap-[15px] lg:flex">
                {[0, 1, 2, 3].map((i) => (
                  <Skeleton key={i} className="size-[100px] rounded-[var(--radius-md)]" />
                ))}
              </div>
              <Skeleton className="aspect-square w-full rounded-[24px] lg:rounded-[var(--radius-md)]" />
            </div>
            <div className="relative -mt-9 space-y-5 rounded-t-[32px] bg-background px-6 pt-8 lg:mt-0 lg:space-y-4 lg:rounded-none lg:bg-transparent lg:p-0">
              <Skeleton className="h-8 w-3/4" />
              <Skeleton className="h-7 w-1/3" />
              <Skeleton className="h-[66px] w-full" />
              <Skeleton className="h-8 w-2/3 rounded-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-20 w-1/2" />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
