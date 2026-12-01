import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import type { NftDetail, NftSummary } from '@/contracts'
import { q } from '@/api/queries'
import { NftCard, NftCardSkeleton } from '@/components/nft-card'
import { cn } from '@/lib/utils'

const row = 'flex snap-x snap-mandatory gap-5 overflow-x-auto pb-2 pt-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
/** 5 por vez no desktop, 3 no tablet e ~1,5 no celular (deixa claro que a faixa rola). */
const cell = 'w-[62%] shrink-0 snap-start sm:w-[calc((100%-2.5rem)/3)] lg:w-[calc((100%-5rem)/5)]'

/** "Mais desta coleção": mesma categoria, sem o NFT atual. Some se não houver nada (ou se a busca falhar). */
export function RelatedNfts({ nft }: { nft: NftDetail }) {
  const { data, isPending, isPlaceholderData, isError } = useQuery(q.catalog({ category: [nft.category] }))
  const loading = isPending || isPlaceholderData
  const items = loading ? [] : (data?.items ?? []).filter((i) => i.id !== nft.id && i.category === nft.category).slice(0, 10)

  if (isError || (!loading && items.length === 0)) return null

  return (
    <section aria-labelledby="related-title" className="mt-16 lg:mt-24">
      <h2 id="related-title" className="border-b border-line pb-3 text-base font-bold text-accent">
        Mais desta coleção
      </h2>
      {loading ? (
        <div className={cn(row, 'mt-6 overflow-x-hidden')} aria-busy="true" aria-label="Carregando NFTs da coleção">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className={cell}>
              <NftCardSkeleton />
            </div>
          ))}
        </div>
      ) : (
        <Carousel items={items} />
      )}
    </section>
  )
}

function Carousel({ items }: { items: NftSummary[] }) {
  const ref = useRef<HTMLUListElement>(null)
  const [pos, setPos] = useState({ page: 0, pages: 1 })

  const measure = () => {
    const el = ref.current
    if (!el || el.clientWidth === 0) return
    const pages = Math.max(1, Math.ceil((el.scrollWidth - el.clientWidth) / el.clientWidth - 0.05) + 1)
    const page = Math.min(pages - 1, Math.round(el.scrollLeft / el.clientWidth))
    setPos((p) => (p.page === page && p.pages === pages ? p : { page, pages }))
  }

  // O ResizeObserver dispara ao observar, então também faz a medição inicial.
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [items.length])

  const goTo = (page: number) => {
    const el = ref.current
    if (!el) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollTo({ left: page * el.clientWidth, behavior: reduced ? 'auto' : 'smooth' })
  }

  return (
    <>
      <ul ref={ref} onScroll={measure} className={cn(row, 'mt-6')}>
        {items.map((item) => (
          <li key={item.id} className={cell}>
            <NftCard nft={item} />
          </li>
        ))}
      </ul>
      {pos.pages > 1 && (
        <div className="mt-6 hidden justify-center gap-1 lg:flex">
          {Array.from({ length: pos.pages }, (_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => goTo(i)}
              aria-label={`Mostrar grupo ${i + 1} de ${pos.pages}`}
              aria-current={i === pos.page ? 'true' : undefined}
              className="grid size-6 place-items-center rounded-full"
            >
              <span className={cn('size-2.5 rounded-full border border-primary', i === pos.page && 'bg-primary')} />
            </button>
          ))}
        </div>
      )}
    </>
  )
}
