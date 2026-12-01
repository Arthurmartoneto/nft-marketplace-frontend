import { createFileRoute, Link } from '@tanstack/react-router'
import { useQueries } from '@tanstack/react-query'
import { isApiError } from '@/api/client'
import { q } from '@/api/queries'
import { AccountShell } from '@/components/account-nav'
import { EmptyState, SectionHeader } from '@/components/account/parts'
import { accountButton } from '@/components/account/styles'
import { NftCard, NftCardSkeleton } from '@/components/nft-card'
import { Button } from '@/components/ui/button'
import { Alert } from '@/components/ui/misc'
import { useFavorites, useToggleFavorite } from '@/features/favorites'
import { useSession } from '@/session/session'

export const Route = createFileRoute('/_auth/account/watchlist')({ component: WatchlistPage })

const GRID = 'grid grid-cols-2 gap-x-4 gap-y-8 lg:grid-cols-3 lg:gap-x-6'
const removeButton = 'h-11 w-full px-3 lg:h-9'

/**
 * Favoritos do usuário. `GET /me/favorites` devolve só os ids; cada NFT vem da mesma
 * query do detalhe (cache compartilhado, atualizado pelos eventos `nft.updated`).
 */
function WatchlistPage() {
  const { user } = useSession()
  const favorites = useFavorites()
  const ids = favorites.data?.nftIds ?? []
  const details = useQueries({ queries: ids.map((id) => q.nft(id)) })
  const toggle = useToggleFavorite()
  if (!user) return null

  return (
    <AccountShell title="Lista de interesse">
      <section aria-labelledby="watchlist-title">
        <SectionHeader id="watchlist-title" title="Lista de interesse">
          NFTs que você favoritou. Preço e disponibilidade acompanham o catálogo.
        </SectionHeader>
        {favorites.isPending ? (
          <div className={GRID} aria-busy="true" aria-label="Carregando lista de interesse">
            {Array.from({ length: 3 }, (_, i) => (
              <NftCardSkeleton key={i} />
            ))}
          </div>
        ) : favorites.isError ? (
          <Alert tone="error" live title="Não foi possível carregar sua lista de interesse" action={<Button size="sm" onClick={() => favorites.refetch()}>Tentar de novo</Button>}>
            {favorites.error.message}
          </Alert>
        ) : ids.length === 0 ? (
          <EmptyState
            title="Sua lista de interesse está vazia"
            action={
              <Button asChild className={accountButton}>
                <Link to="/" hash="catalogo">
                  Explorar o catálogo
                </Link>
              </Button>
            }
          >
            Favorite um NFT na página da obra para acompanhá-lo por aqui.
          </EmptyState>
        ) : (
          <ul className={GRID} data-testid="watchlist">
            {ids.map((id, i) => {
              const detail = details[i]
              if (detail?.data) {
                const nft = detail.data
                return (
                  <li key={id} className="flex min-w-0 flex-col gap-3" data-testid="watchlist-item" data-nft-id={id}>
                    <NftCard nft={nft} priority={i < 3} className="h-auto flex-1" />
                    <Button type="button" variant="outline" className={removeButton} onClick={() => toggle.mutate({ nftId: id, favorite: false, name: nft.name })}>
                      Remover<span className="sr-only"> {nft.name} da lista de interesse</span>
                    </Button>
                  </li>
                )
              }
              if (detail?.isError) {
                const gone = isApiError(detail.error) && detail.error.code === 'NOT_FOUND'
                return (
                  <li key={id} className="flex min-w-0 flex-col gap-3" data-testid="watchlist-item" data-nft-id={id}>
                    <div role="alert" className="flex flex-1 flex-col justify-center gap-2 rounded-2xl bg-surface p-4 text-sm lg:rounded-[var(--radius-md)]">
                      <p className="font-bold">{gone ? 'Este NFT não está mais no catálogo' : 'Não foi possível carregar este NFT'}</p>
                      {!gone && <p className="text-muted">{detail.error.message}</p>}
                    </div>
                    {!gone && (
                      <Button type="button" className={removeButton} onClick={() => detail.refetch()}>
                        Tentar de novo
                      </Button>
                    )}
                    <Button type="button" variant="outline" className={removeButton} onClick={() => toggle.mutate({ nftId: id, favorite: false, name: 'NFT' })}>
                      Remover<span className="sr-only"> este NFT da lista de interesse</span>
                    </Button>
                  </li>
                )
              }
              return (
                <li key={id} aria-busy="true" aria-label="Carregando NFT">
                  <NftCardSkeleton />
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </AccountShell>
  )
}
