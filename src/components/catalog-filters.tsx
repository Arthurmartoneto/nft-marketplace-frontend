import { useState } from 'react'
import { Checkbox as C, Slider } from 'radix-ui'
import { CATEGORY_LABEL, Category, NETWORK_LABEL, Network, SORT_LABEL, SortOption, type CatalogFacets, type CatalogParams } from '@/contracts'
import { cn } from '@/lib/utils'
import { Checkbox } from './ui/misc'
import { Button } from './ui/button'

type Patch = Partial<CatalogParams>

const row = 'flex min-h-10 w-full items-center justify-between gap-3 rounded-[var(--radius-sm)] px-3 text-left text-sm text-muted transition-colors hover:bg-surface-2 hover:text-accent'
const rowActive = 'font-bold text-accent'
const title = 'mb-2 text-lg font-bold text-foreground'

/** Filtros combináveis (painel "Filters" do layout). Toda mudança vai para a URL e reinicia a paginação. */
export function CatalogFilters({
  search,
  facets,
  onChange,
  idPrefix = 'f',
}: {
  search: CatalogParams
  facets: CatalogFacets | undefined
  onChange: (p: Patch) => void
  idPrefix?: string
}) {
  const toggleCategory = (c: Category, on: boolean) => {
    const set = new Set(search.category ?? [])
    if (on) set.add(c)
    else set.delete(c)
    onChange({ category: set.size ? [...set] : undefined })
  }

  const active = !!(search.category?.length || search.network || search.minPrice || search.maxPrice || search.available)
  const count = (n: number | undefined) => (n === undefined ? '' : `(${n})`)

  return (
    <div className="space-y-8">
      <fieldset>
        <legend className={title}>Coleções</legend>
        {Category.options.map((c) => {
          const on = search.category?.includes(c) ?? false
          return (
            <C.Root key={c} checked={on} onCheckedChange={(v) => toggleCategory(c, v === true)} aria-label={CATEGORY_LABEL[c]} className={cn(row, on && rowActive)}>
              <span>{CATEGORY_LABEL[c]}</span>
              <span className="font-bold" aria-hidden>
                {count(facets?.categories[c] ?? (facets ? 0 : undefined))}
              </span>
            </C.Root>
          )
        })}
      </fieldset>

      {/* key: URL ou limite mudou por fora (histórico, carga dos dados) → o controle reinicia com os novos valores. */}
      <PriceFilter key={`${search.minPrice ?? ''}|${search.maxPrice ?? ''}|${facets?.maxPriceEth ?? ''}`} search={search} maxPriceEth={facets?.maxPriceEth} onChange={onChange} />

      <div role="group" aria-labelledby={`${idPrefix}-network-title`}>
        <p id={`${idPrefix}-network-title`} className={title}>
          Rede
        </p>
        {Network.options.map((n) => {
          const on = search.network === n
          return (
            <button key={n} type="button" aria-pressed={on} onClick={() => onChange({ network: on ? undefined : n })} className={cn(row, on && rowActive)}>
              <span>{NETWORK_LABEL[n]}</span>
              <span aria-hidden>{count(facets?.networks[n] ?? (facets ? 0 : undefined))}</span>
            </button>
          )
        })}
      </div>

      <div className="flex min-h-10 items-center gap-3 px-3">
        <Checkbox id={`${idPrefix}-available`} checked={!!search.available} onCheckedChange={(v) => onChange({ available: v === true || undefined })} />
        <label htmlFor={`${idPrefix}-available`} className="flex-1 cursor-pointer py-2 text-sm text-muted">
          Somente disponíveis
        </label>
      </div>

      {active && (
        <Button
          variant="link"
          className="px-3"
          onClick={() => onChange({ category: undefined, network: undefined, minPrice: undefined, maxPrice: undefined, available: undefined })}
        >
          Limpar filtros
        </Button>
      )}
    </div>
  )
}

export function SortSelect({ value, onChange }: { value: SortOption | undefined; onChange: (s: SortOption | undefined) => void }) {
  return (
    <div className="flex min-w-0 items-center gap-1 text-base">
      <label htmlFor="sort" className="whitespace-nowrap max-sm:sr-only">
        Ordenar por:
      </label>
      <select
        id="sort"
        className="select-chevron h-11 min-w-0 max-w-full cursor-pointer rounded-[var(--radius-sm)] bg-background pl-1 pr-8 text-base text-foreground [background-position:right_4px_center]"
        value={value ?? 'recent'}
        onChange={(e) => onChange(e.target.value === 'recent' ? undefined : (e.target.value as SortOption))}
      >
        {SortOption.options.map((s) => (
          <option key={s} value={s}>
            {SORT_LABEL[s]}
          </option>
        ))}
      </select>
    </div>
  )
}

const brl = (cents: number) => (cents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
/** Centésimos de ETH → string decimal do contrato (sem ponto flutuante). */
const toEth = (cents: number) => `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, '0')}`.replace(/\.?0+$/, '') || '0'

/** Faixa de preço com dois marcadores (Radix Slider): setas, Home/End e PageUp/PageDown pelo teclado. */
function PriceFilter({ search, maxPriceEth, onChange }: { search: CatalogParams; maxPriceEth: string | undefined; onChange: (p: Patch) => void }) {
  const cents = (v: string | undefined, fallback: number) => (v === undefined ? fallback : Math.round(Number(v) * 100))
  const limit = Math.max(1, Math.ceil(Number(maxPriceEth ?? '0') * 100), cents(search.maxPrice, 0))
  const [range, setRange] = useState<[number, number]>([Math.min(cents(search.minPrice, 0), limit), Math.min(cents(search.maxPrice, limit), limit)])
  const thumb =
    'block size-4 rounded-full border-2 border-foreground bg-primary shadow transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        onChange({ minPrice: range[0] > 0 ? toEth(range[0]) : undefined, maxPrice: range[1] < limit ? toEth(range[1]) : undefined })
      }}
    >
      <p className={title}>Faixa de preço</p>
      <div className="px-3">
        <Slider.Root
          className="relative flex h-6 touch-none select-none items-center"
          min={0}
          max={limit}
          step={1}
          value={range}
          onValueChange={(v) => setRange([v[0] ?? 0, v[1] ?? limit])}
          disabled={!maxPriceEth}
        >
          <Slider.Track className="relative h-[3px] grow rounded-full bg-line">
            <Slider.Range className="absolute h-full rounded-full bg-primary" />
          </Slider.Track>
          <Slider.Thumb className={thumb} aria-label="Preço mínimo em ETH" aria-valuetext={`${brl(range[0])} ETH`} />
          <Slider.Thumb className={thumb} aria-label="Preço máximo em ETH" aria-valuetext={`${brl(range[1])} ETH`} />
        </Slider.Root>
        <p className="mt-2 text-sm" aria-live="polite" data-testid="price-range">
          Preço: {brl(range[0])} – {brl(range[1])} ETH
        </p>
        <Button type="submit" size="sm" className="mt-3" aria-label="Aplicar preço" disabled={!maxPriceEth}>
          Aplicar
        </Button>
      </div>
    </form>
  )
}
