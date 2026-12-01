import { Link } from '@tanstack/react-router'
import { Heart } from 'lucide-react'
import type { NftDetail } from '@/contracts'
import { Button } from '@/components/ui/button'
import { useFavorites, useToggleFavorite } from '@/features/favorites'
import { cn } from '@/lib/utils'
import { useSession } from '@/session/session'

/** Botão redondo de 36 px (como o "voltar" do topo), com área de toque estendida para 44 px. */
const iconClass =
  "relative size-9 border border-line bg-surface text-accent hover:bg-surface-2 before:absolute before:-inset-1 before:content-['']"
const labelledClass = 'px-4 font-normal'

/**
 * `icon`: ação do topo no mobile. `labelled`: botão "Favoritar" da linha de ações no desktop.
 * Visitante é levado ao login (nada é favoritado sem sessão).
 */
export function FavoriteButton({ nft, variant }: { nft: NftDetail; variant: 'icon' | 'labelled' }) {
  const { user } = useSession()
  const { isFavorite } = useFavorites()
  const toggle = useToggleFavorite()
  const fav = isFavorite(nft.id)
  const icon = variant === 'icon'

  if (!user)
    return (
      <Button variant={icon ? 'secondary' : 'outline'} size={icon ? 'icon' : 'md'} className={icon ? iconClass : labelledClass} asChild>
        <Link to="/login" search={{ redirect: `/nft/${nft.id}`, reason: 'favorite' }} aria-label="Entre para favoritar">
          <Heart aria-hidden />
          {!icon && 'Favoritar'}
        </Link>
      </Button>
    )

  return (
    <Button
      variant={icon ? 'secondary' : 'outline'}
      size={icon ? 'icon' : 'md'}
      className={icon ? iconClass : labelledClass}
      aria-pressed={fav}
      // No desktop o nome acessível é o próprio texto visível; o estado vai em aria-pressed.
      aria-label={icon ? (fav ? 'Remover dos favoritos' : 'Adicionar aos favoritos') : undefined}
      onClick={() => toggle.mutate({ nftId: nft.id, favorite: !fav, name: nft.name })}
      data-testid="favorite-button"
    >
      <Heart aria-hidden className={cn(fav && 'fill-accent text-accent')} />
      {!icon && 'Favoritar'}
    </Button>
  )
}
