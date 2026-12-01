import { Link } from '@tanstack/react-router'
import type { NftSummary } from '@/contracts'
import { formatEth } from '@/lib/eth'
import { cn } from '@/lib/utils'
import { Skeleton } from './ui/misc'

/** Card do catálogo: moldura escura com a arte arredondada, nome e preço em destaque (layout Kurio). */
export function NftCard({ nft, priority, className }: { nft: NftSummary; priority?: boolean; className?: string }) {
  const soldOut = nft.available === 0
  return (
    <article className={cn('group relative flex h-full flex-col', className)} data-testid="nft-card" data-nft-id={nft.id}>
      <div className="relative grid aspect-[258/300] place-items-center bg-surface p-1 transition-colors duration-200 group-focus-within:bg-surface-2 group-hover:bg-surface-2 max-lg:rounded-[24px]">
        <img
          src={nft.imageUrl}
          alt=""
          width={500}
          height={500}
          loading={priority ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : 'auto'}
          decoding="async"
          className={cn(
            'aspect-square w-full rounded-[var(--radius-art)] object-cover transition-transform duration-300 group-hover:scale-[1.02] max-lg:rounded-[20px]',
            soldOut && 'opacity-60',
          )}
        />
      </div>
      <div className="flex flex-1 flex-col gap-2 pt-3 max-lg:px-2">
        <h3 className="text-base leading-5 max-lg:line-clamp-2 max-lg:min-h-10">
          <Link to="/nft/$nftId" params={{ nftId: nft.id }} className="after:absolute after:inset-0 after:content-['']">
            {nft.name}
          </Link>
        </h3>
        <p className="flex flex-wrap items-baseline gap-x-3 font-bold text-accent">
          <span className="whitespace-nowrap" data-testid="card-price">
            {formatEth(nft.floorPriceEth)}
          </span>
          {soldOut && (
            <span className="text-sm font-normal text-danger" data-testid="card-available">
              Esgotado
            </span>
          )}
        </p>
      </div>
    </article>
  )
}

/** Mesmas dimensões do card para não deslocar o layout (CLS). */
export function NftCardSkeleton() {
  return (
    <div className="flex flex-col" data-testid="nft-card-skeleton">
      <Skeleton className="aspect-[258/300] rounded-none max-lg:rounded-[24px]" />
      <div className="flex flex-col gap-2 pt-3">
        <Skeleton className="h-5 w-3/4" />
        <Skeleton className="h-6 w-1/3" />
      </div>
    </div>
  )
}
