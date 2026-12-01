import { Link } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { Heart } from 'lucide-react'
import type { NftDetail } from '@/contracts'
import { keys } from '@/api/queries'
import { Button } from '@/components/ui/button'
import { useFavorites, useToggleFavorite } from '@/features/favorites'
import { cn } from '@/lib/utils'
import { useSession } from '@/session/session'

/**
 * Aba "Curtidas de colecionadores": total real de curtidas, se o usuário atual favoritou e o mesmo
 * alternador de favorito da página (mesma mutation otimista). Não há avaliações escritas no contrato.
 */
export function LikesPanel({ nft }: { nft: NftDetail }) {
  const { user } = useSession()
  const favorites = useFavorites()
  const toggle = useToggleFavorite()
  const qc = useQueryClient()
  const fav = favorites.isFavorite(nft.id)

  const total =
    nft.likes === 0
      ? 'Nenhum colecionador curtiu este NFT ainda.'
      : nft.likes === 1
        ? '1 colecionador curtiu este NFT.'
        : `${nft.likes} colecionadores curtiram este NFT.`

  return (
    <div className="space-y-4 text-sm leading-[22px] text-muted" data-testid="likes-panel">
      <p className="flex items-center gap-2 text-base font-bold text-foreground" data-testid="likes-total">
        <Heart className="size-5 shrink-0 fill-accent text-accent" aria-hidden />
        {total}
      </p>

      {user ? (
        <>
          <p aria-live="polite" data-testid="likes-own">
            {favorites.isPending ? 'Verificando seus favoritos…' : fav ? 'Você favoritou este NFT.' : 'Você ainda não favoritou este NFT.'}
          </p>
          <Button
            variant="outline"
            className="min-h-11 lg:min-h-0"
            disabled={favorites.isPending || toggle.isPending}
            // O total vem do detalhe do NFT: refaz a leitura para a contagem acompanhar o favorito.
            onClick={() =>
              toggle.mutate({ nftId: nft.id, favorite: !fav, name: nft.name }, { onSettled: () => qc.invalidateQueries({ queryKey: keys.nft(nft.id) }) })
            }
            data-testid="likes-toggle"
          >
            <Heart aria-hidden className={cn(fav && 'fill-accent text-accent')} />
            {fav ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}
          </Button>
        </>
      ) : (
        <>
          <p>Entre na sua conta para favoritar este NFT e somar a sua curtida.</p>
          <Button variant="outline" className="min-h-11 lg:min-h-0" asChild>
            <Link to="/login" search={{ redirect: `/nft/${nft.id}`, reason: 'favorite' }}>
              <Heart aria-hidden />
              Entrar para favoritar
            </Link>
          </Button>
        </>
      )}

      <p>Avaliações escritas não fazem parte desta versão: as curtidas são o único sinal dos colecionadores sobre a obra.</p>
    </div>
  )
}
