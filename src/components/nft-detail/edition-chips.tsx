import type { Edition } from '@/contracts'
import { formatEth } from '@/lib/eth'
import { cn } from '@/lib/utils'

/**
 * Edições como "chips" em pílula, mas ainda um grupo de rádios nativo
 * (setas do teclado, nome acessível com o nome da edição, preço e disponibilidade).
 */
export function EditionChips({ editions, selectedId, onSelect }: { editions: Edition[]; selectedId: string; onSelect: (id: string) => void }) {
  return (
    <fieldset>
      <legend className="text-sm font-bold lg:text-base">Edição:</legend>
      <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label="Edição">
        {editions.map((e) => {
          const selected = e.id === selectedId
          const soldOut = e.available === 0
          return (
            <label
              key={e.id}
              className={cn(
                'relative inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm transition-colors lg:min-h-8 lg:px-3',
                'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent',
                selected ? 'border-primary bg-primary/10 text-foreground' : 'border-border text-muted hover:border-secondary',
              )}
            >
              <input type="radio" name="edition" value={e.id} checked={selected} onChange={() => onSelect(e.id)} className="sr-only" />
              <span className={cn('uppercase', soldOut && 'line-through')}>{e.name}</span>
              <span className="whitespace-nowrap font-bold text-accent" data-testid={`edition-price-${e.id}`}>
                {formatEth(e.priceEth)}
              </span>
              {soldOut ? <span className="text-xs">esgotada</span> : <span className="sr-only">{`, ${e.available} de ${e.supply} disponíveis`}</span>}
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}
