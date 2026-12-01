import { ZoomIn } from 'lucide-react'
import { useState } from 'react'
import type { NftDetail } from '@/contracts'
import { cn } from '@/lib/utils'

/**
 * Desktop: faixa vertical de miniaturas (100 px) + arte dentro de um painel `surface`.
 * Mobile: arte em largura total; as miniaturas flutuam sobre a base da imagem,
 * logo acima do painel de conteúdo que a sobrepõe.
 */
export function Gallery({ gallery }: { gallery: NftDetail['gallery'] }) {
  const [index, setIndex] = useState(0)
  const current = gallery[index] ?? gallery[0]!
  const many = gallery.length > 1

  return (
    <section aria-label="Galeria" className={cn('relative px-6 lg:px-0', many && 'lg:grid lg:grid-cols-[100px_minmax(0,1fr)] lg:items-start lg:gap-7')}>
      <div className="relative lg:order-2 lg:rounded-[var(--radius-md)] lg:bg-surface lg:p-5">
        <img
          src={current.url}
          alt={current.alt}
          width={400}
          height={400}
          fetchPriority="high"
          className="aspect-square w-full rounded-[24px] bg-surface-2 object-cover lg:rounded-[var(--radius-art)]"
        />
        <a
          href={current.url}
          target="_blank"
          rel="noreferrer"
          aria-label="Abrir imagem em tamanho original (nova aba)"
          className="absolute right-7 top-7 hidden size-9 place-items-center rounded-full bg-background text-foreground transition-colors hover:bg-surface-2 lg:grid"
        >
          <ZoomIn className="size-5" aria-hidden />
        </a>
      </div>
      {many && (
        <ul className="absolute inset-x-6 bottom-12 flex justify-center gap-2 lg:static lg:order-1 lg:flex-col lg:justify-start lg:gap-[15px]">
          {gallery.map((g, i) => (
            <li key={g.url}>
              <button
                type="button"
                onClick={() => setIndex(i)}
                aria-label={`Ver imagem ${i + 1} de ${gallery.length}`}
                aria-pressed={i === index}
                className={cn(
                  'block size-11 overflow-hidden rounded-[var(--radius-md)] border-2 bg-surface transition-[border-color,opacity] lg:size-[100px]',
                  i === index ? 'border-primary' : 'border-transparent opacity-80 hover:opacity-100',
                )}
              >
                <img src={g.url} alt="" width={100} height={100} loading="lazy" className="size-full object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
