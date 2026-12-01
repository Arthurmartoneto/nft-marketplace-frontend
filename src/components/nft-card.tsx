import { Link } from '@tanstack/react-router'
import { NETWORK_LABEL, type NftSummary } from '@/contracts'
import { formatEth } from '@/lib/eth'
import { cn } from '@/lib/utils'
import { Skeleton } from './ui/misc'

export function NftCard({ nft, priority }: { nft: NftSummary; priority?: boolean }) {
  const soldOut = nft.available === 0
  return (
    <article
      className="group relative flex h-full flex-col overflow-hidden rounded-[var(--radius-lg)] bg-surface transition-transform duration-200 focus-within:-translate-y-1 hover:-translate-y-1"
      data-testid="nft-card"
      data-nft-id={nft.id}
    >
      <div className="aspect-square overflow-hidden bg-surface-2">
        <img
          src={nft.imageUrl}
          alt=""
          width={400}
          height={400}
          loading={priority ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : 'auto'}
          decoding="async"
          className={cn('size-full object-cover transition-transform duration-300 group-hover:scale-105', soldOut && 'opacity-75')}
        />
      </div>
      <div className="flex flex-1 flex-col gap-5 p-5">
        <div className="space-y-2">
          <h3 className="text-xl font-semibold leading-snug">
            <Link to="/nft/$nftId" params={{ nftId: nft.id }} className="after:absolute after:inset-0 after:content-['']">
              {nft.name}
            </Link>
          </h3>
          <p className="flex items-center gap-3 font-mono text-sm">
            <img src={nft.artist.avatarUrl} alt="" width={24} height={24} className="size-6 rounded-full" loading="lazy" />
            {nft.artist.name}
          </p>
        </div>
        <dl className="mt-auto flex items-end justify-between gap-3 font-mono">
          <div>
            <dt className="text-xs text-muted">Preço</dt>
            <dd className="whitespace-nowrap text-base" data-testid="card-price">
              {formatEth(nft.floorPriceEth)}
            </dd>
          </div>
          <div className="text-right">
            <dt className="text-xs text-muted">{NETWORK_LABEL[nft.network]}</dt>
            <dd className={cn('whitespace-nowrap text-sm', soldOut && 'text-danger')} data-testid="card-available">
              {soldOut ? 'Esgotado' : `${nft.available} disponíve${nft.available === 1 ? 'l' : 'is'}`}
            </dd>
          </div>
        </dl>
      </div>
    </article>
  )
}

/** Mesmas dimensões do card para não deslocar o layout (CLS). */
export function NftCardSkeleton() {
  return (
    <div className="flex flex-col overflow-hidden rounded-[var(--radius-lg)] bg-surface" data-testid="nft-card-skeleton">
      <Skeleton className="aspect-square rounded-none" />
      <div className="flex flex-col gap-5 p-5">
        <Skeleton className="h-7 w-3/4" />
        <Skeleton className="h-6 w-1/2" />
        <div className="flex justify-between gap-3">
          <Skeleton className="h-10 w-24" />
          <Skeleton className="h-10 w-24" />
        </div>
      </div>
    </div>
  )
}
