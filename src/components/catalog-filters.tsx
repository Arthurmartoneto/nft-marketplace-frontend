import { useState } from 'react'
import { CATEGORY_LABEL, Category, NETWORK_LABEL, Network, SORT_LABEL, SortOption, type CatalogParams } from '@/contracts'
import { compareEth } from '@/lib/eth'
import { Checkbox } from './ui/misc'
import { Input, NativeSelect } from './ui/input'
import { Button } from './ui/button'

type Patch = Partial<CatalogParams>

const ETH_RE = /^\d+(\.\d{1,18})?$/

/** Filtros combináveis. Toda mudança vai para a URL e reinicia a paginação. */
export function CatalogFilters({ search, onChange, idPrefix = 'f' }: { search: CatalogParams; onChange: (p: Patch) => void; idPrefix?: string }) {

  const toggleCategory = (c: Category, on: boolean) => {
    const set = new Set(search.category ?? [])
    if (on) set.add(c)
    else set.delete(c)
    onChange({ category: set.size ? [...set] : undefined })
  }

  const active = !!(search.category?.length || search.network || search.minPrice || search.maxPrice || search.available)

  return (
    <div className="space-y-6">
      <fieldset className="space-y-3">
        <legend className="mb-2 font-semibold">Categoria</legend>
        {Category.options.map((c) => (
          <div key={c} className="flex items-center gap-3">
            <Checkbox
              id={`${idPrefix}-cat-${c}`}
              checked={search.category?.includes(c) ?? false}
              onCheckedChange={(v) => toggleCategory(c, v === true)}
            />
            <label htmlFor={`${idPrefix}-cat-${c}`} className="flex-1 cursor-pointer py-0.5 text-sm">
              {CATEGORY_LABEL[c]}
            </label>
          </div>
        ))}
      </fieldset>

      <div className="flex flex-col gap-2">
        <label htmlFor={`${idPrefix}-network`} className="font-semibold">
          Rede
        </label>
        <NativeSelect
          tone="dark"
          id={`${idPrefix}-network`}
          value={search.network ?? ''}
          onChange={(e) => onChange({ network: (e.target.value || undefined) as Network | undefined })}
        >
          <option value="">Todas</option>
          {Network.options.map((n) => (
            <option key={n} value={n}>
              {NETWORK_LABEL[n]}
            </option>
          ))}
        </NativeSelect>
      </div>

      {/* key: URL mudou por fora (histórico) → o formulário reinicia com os valores da URL. */}
      <PriceFilter key={`${search.minPrice ?? ''}|${search.maxPrice ?? ''}`} search={search} onChange={onChange} idPrefix={idPrefix} />

      <div className="flex items-center gap-3">
        <Checkbox id={`${idPrefix}-available`} checked={!!search.available} onCheckedChange={(v) => onChange({ available: v === true || undefined })} />
        <label htmlFor={`${idPrefix}-available`} className="flex-1 cursor-pointer py-0.5 text-sm">
          Somente disponíveis
        </label>
      </div>

      {active && (
        <Button
          variant="link"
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
    <div className="flex min-w-0 items-center gap-2">
      <label htmlFor="sort" className="whitespace-nowrap text-sm font-semibold max-sm:sr-only">
        Ordenar por
      </label>
      <NativeSelect id="sort" tone="dark" className="h-11 w-auto min-w-0 max-w-full" value={value ?? 'recent'} onChange={(e) => onChange(e.target.value === 'recent' ? undefined : (e.target.value as SortOption))}>
        {SortOption.options.map((s) => (
          <option key={s} value={s}>
            {SORT_LABEL[s]}
          </option>
        ))}
      </NativeSelect>
    </div>
  )
}

function PriceFilter({ search, onChange, idPrefix }: { search: CatalogParams; onChange: (p: Patch) => void; idPrefix: string }) {
  const [min, setMin] = useState(search.minPrice ?? '')
  const [max, setMax] = useState(search.maxPrice ?? '')
  const [priceError, setPriceError] = useState<string | null>(null)
  const applyPrice = (e: React.FormEvent) => {
    e.preventDefault()
    const mn = min.trim().replace(',', '.')
    const mx = max.trim().replace(',', '.')
    if ((mn && !ETH_RE.test(mn)) || (mx && !ETH_RE.test(mx))) return setPriceError('Use números como 0.5 ou 2')
    if (mn && mx && compareEth(mn, mx) > 0) return setPriceError('O mínimo deve ser menor que o máximo')
    setPriceError(null)
    onChange({ minPrice: mn || undefined, maxPrice: mx || undefined })
  }

  return (
    <form onSubmit={applyPrice} className="space-y-2" noValidate>
      <fieldset>
        <legend className="mb-2 font-semibold">Preço (ETH)</legend>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label htmlFor={`${idPrefix}-min`} className="sr-only">
              Preço mínimo em ETH
            </label>
            <Input
              tone="dark"
              className="px-4"
              id={`${idPrefix}-min`}
              inputMode="decimal"
              placeholder="Mín."
              value={min}
              onChange={(e) => setMin(e.target.value)}
              aria-invalid={!!priceError}
              aria-describedby={priceError ? `${idPrefix}-price-error` : undefined}
            />
          </div>
          <div>
            <label htmlFor={`${idPrefix}-max`} className="sr-only">
              Preço máximo em ETH
            </label>
            <Input
              tone="dark"
              className="px-4"
              id={`${idPrefix}-max`}
              inputMode="decimal"
              placeholder="Máx."
              value={max}
              onChange={(e) => setMax(e.target.value)}
              aria-invalid={!!priceError}
              aria-describedby={priceError ? `${idPrefix}-price-error` : undefined}
            />
          </div>
        </div>
      </fieldset>
      {priceError && (
        <p id={`${idPrefix}-price-error`} className="text-sm text-danger">
          {priceError}
        </p>
      )}
      <Button type="submit" variant="secondary" size="sm" className="w-full">
        Aplicar preço
      </Button>
    </form>
  )
}
