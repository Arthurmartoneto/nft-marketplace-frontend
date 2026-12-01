import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Heart, ShoppingCart } from 'lucide-react'
import { useEffect, useState } from 'react'
import * as z from 'zod/mini'
import { CATEGORY_LABEL, NETWORK_LABEL, type NftDetail } from '@/contracts'
import { isApiError } from '@/api/client'
import { q } from '@/api/queries'
import { NotFound } from '@/components/route-states'
import { Button } from '@/components/ui/button'
import { Alert, Badge, Skeleton } from '@/components/ui/misc'
import { useAddToCart } from '@/features/cart'
import { useFavorites, useToggleFavorite } from '@/features/favorites'
import { formatEth, mulEth } from '@/lib/eth'
import { QuantityStepper } from '@/components/quantity-stepper'
import { cn, shortAddress } from '@/lib/utils'
import { useSession } from '@/session/session'

export const Route = createFileRoute('/nft/$nftId')({
  validateSearch: z.object({ edition: z.catch(z.optional(z.string()), undefined) }),
  loader: ({ context, params }) => {
    void context.queryClient.prefetchQuery(q.nft(params.nftId))
  },
  component: NftPage,
})

function NftPage() {
  const { nftId } = Route.useParams()
  const { data, isPending, isError, error, refetch, isFetching } = useQuery(q.nft(nftId))

  useEffect(() => {
    if (data) document.title = `${data.name} — NFT Marketplace`
  }, [data])

  if (isPending) return <DetailSkeleton />
  if (isError) {
    if (isApiError(error) && error.code === 'NOT_FOUND')
      return <NotFound title="NFT não encontrado" message={`Não existe NFT com o identificador "${nftId}". Ele pode ter sido removido.`} />
    return (
      <div className="mx-auto max-w-3xl px-5 py-16">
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
    )
  }
  return <NftView nft={data} />
}

function NftView({ nft }: { nft: NftDetail }) {
  const search = Route.useSearch()
  const navigate = useNavigate({ from: '/nft/$nftId' })
  const [image, setImage] = useState(0)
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

  const current = nft.gallery[image] ?? nft.gallery[0]!

  return (
    <article className="mx-auto max-w-6xl px-5 py-10" data-testid="nft-detail">
      <nav aria-label="Trilha" className="mb-6 text-sm text-muted">
        <Link to="/" className="hover:text-foreground">
          Marketplace
        </Link>{' '}
        / <span aria-current="page">{nft.name}</span>
      </nav>
      <div className="grid gap-10 lg:grid-cols-2">
        <section aria-label="Galeria" className="space-y-4">
          <div className="overflow-hidden rounded-[var(--radius-lg)] bg-surface">
            <img src={current.url} alt={current.alt} width={400} height={400} fetchPriority="high" className="aspect-square w-full object-cover" />
          </div>
          <ul className="grid grid-cols-3 gap-3">
            {nft.gallery.map((g, i) => (
              <li key={g.url}>
                <button
                  type="button"
                  onClick={() => setImage(i)}
                  aria-label={`Ver imagem ${i + 1} de ${nft.gallery.length}`}
                  aria-pressed={i === image}
                  className={cn('block w-full overflow-hidden rounded-[var(--radius-sm)] border-2', i === image ? 'border-primary' : 'border-transparent opacity-70 hover:opacity-100')}
                >
                  <img src={g.url} alt="" width={120} height={120} loading="lazy" className="aspect-square w-full object-cover" />
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="nft-title" className="space-y-6">
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <Badge tone="primary">{CATEGORY_LABEL[nft.category]}</Badge>
              <Badge>{NETWORK_LABEL[nft.network]}</Badge>
            </div>
            <div className="flex items-start justify-between gap-4">
              <h1 id="nft-title" className="text-3xl font-semibold sm:text-5xl">
                {nft.name}
              </h1>
              <FavoriteButton nft={nft} />
            </div>
            <p className="text-muted">Cunhado em {new Date(nft.createdAt).toLocaleDateString('pt-BR', { dateStyle: 'long' })}</p>
          </div>

          <div className="flex items-center gap-3">
            <img src={nft.artist.avatarUrl} alt="" width={40} height={40} className="size-10 rounded-full" />
            <div>
              <p className="font-mono text-sm text-muted">Artista</p>
              <p className="font-semibold">{nft.artist.name}</p>
            </div>
          </div>

          <fieldset className="space-y-3">
            <legend className="mb-3 font-mono text-muted">Edição</legend>
            <div className="grid gap-3" role="radiogroup" aria-label="Edição">
              {nft.editions.map((e) => {
                const selected = e.id === edition.id
                return (
                  <label
                    key={e.id}
                    className={cn(
                      'flex cursor-pointer items-center justify-between gap-4 rounded-[var(--radius-md)] border-2 bg-surface p-4 transition-colors',
                      selected ? 'border-primary' : 'border-transparent hover:border-border',
                    )}
                  >
                    <span className="flex items-center gap-3">
                      <input
                        type="radio"
                        name="edition"
                        value={e.id}
                        checked={selected}
                        onChange={() => navigate({ search: { edition: e.id }, replace: true, resetScroll: false })}
                        className="size-4 accent-[#d28a4c]"
                      />
                      <span>
                        <span className="block font-semibold">{e.name}</span>
                        <span className="block text-sm text-muted">
                          {e.available === 0 ? 'Esgotada' : `${e.available} de ${e.supply} disponíveis`} · até {e.maxPerOrder} por pedido
                        </span>
                      </span>
                    </span>
                    <span className="whitespace-nowrap font-mono font-bold" data-testid={`edition-price-${e.id}`}>
                      {formatEth(e.priceEth)}
                    </span>
                  </label>
                )
              })}
            </div>
          </fieldset>

          {unavailable ? (
            <Alert tone="warning" title="Edição indisponível" live>
              Esta edição está esgotada. Escolha outra edição, se houver.
            </Alert>
          ) : (
            <div className="space-y-4 rounded-[var(--radius-lg)] bg-surface p-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <QuantityStepper value={qty} max={max} onChange={setQty} label={`Quantidade de ${nft.name}`} />
                <p className="font-mono">
                  <span className="text-sm text-muted">Total </span>
                  <span className="text-xl font-bold" data-testid="detail-total">
                    {formatEth(mulEth(edition.priceEth, qty))}
                  </span>
                </p>
              </div>
              <p className="text-sm text-muted" id="qty-hint">
                Máximo {max} {max === 1 ? 'unidade' : 'unidades'} nesta edição.
              </p>
              {addError && (
                <Alert tone="error" title="Não foi possível adicionar" live>
                  {addError.message}
                </Alert>
              )}
              <div className="flex flex-col gap-3 sm:flex-row">
                <Button className="sm:flex-1" onClick={() => addToCart(false)} loading={add.isPending}>
                  <ShoppingCart aria-hidden /> Adicionar ao carrinho
                </Button>
                <Button className="sm:flex-1" variant="outline" onClick={() => addToCart(true)} disabled={add.isPending}>
                  Comprar agora
                </Button>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <h2 className="font-mono text-muted">Descrição</h2>
            <p className="leading-relaxed">{nft.description}</p>
          </div>
          <dl className="grid grid-cols-2 gap-4 rounded-[var(--radius-lg)] bg-surface p-5 text-sm">
            <div>
              <dt className="text-muted">Contrato</dt>
              <dd className="font-mono">{shortAddress(nft.contractAddress)}</dd>
            </div>
            <div>
              <dt className="text-muted">Curtidas</dt>
              <dd className="font-mono">{nft.likes}</dd>
            </div>
            <div className="col-span-2">
              <dt className="text-muted">Tags</dt>
              <dd className="mt-1 flex flex-wrap gap-2">
                {nft.tags.map((t) => (
                  <Badge key={t}>{t}</Badge>
                ))}
              </dd>
            </div>
          </dl>
          <p className="text-sm text-muted">Histórico de atividade e ofertas não estão disponíveis nesta versão.</p>
        </section>
      </div>
    </article>
  )
}

function FavoriteButton({ nft }: { nft: NftDetail }) {
  const { user } = useSession()
  const { isFavorite } = useFavorites()
  const toggle = useToggleFavorite()
  const fav = isFavorite(nft.id)
  if (!user)
    return (
      <Button variant="secondary" size="icon" asChild>
        <Link to="/login" search={{ redirect: `/nft/${nft.id}`, reason: 'favorite' }} aria-label="Entre para favoritar">
          <Heart aria-hidden />
        </Link>
      </Button>
    )
  return (
    <Button
      variant="secondary"
      size="icon"
      aria-pressed={fav}
      aria-label={fav ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}
      onClick={() => toggle.mutate({ nftId: nft.id, favorite: !fav, name: nft.name })}
      data-testid="favorite-button"
    >
      <Heart aria-hidden className={fav ? 'fill-accent text-accent' : ''} />
    </Button>
  )
}

function DetailSkeleton() {
  return (
    <div className="mx-auto max-w-6xl px-5 py-10" aria-busy="true" aria-label="Carregando NFT" data-testid="detail-skeleton">
      <Skeleton className="mb-6 h-5 w-48" />
      <div className="grid gap-10 lg:grid-cols-2">
        <div className="space-y-4">
          <Skeleton className="aspect-square w-full rounded-[var(--radius-lg)]" />
          <div className="grid grid-cols-3 gap-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="aspect-square" />
            ))}
          </div>
        </div>
        <div className="space-y-6">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-14 w-3/4" />
          <Skeleton className="h-10 w-1/2" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-36 w-full" />
        </div>
      </div>
    </div>
  )
}
