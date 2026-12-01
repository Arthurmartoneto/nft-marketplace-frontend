import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, Loader2, Search, SlidersHorizontal, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { CATEGORY_LABEL, CatalogParams, NETWORK_LABEL } from '@/contracts'
import { normalizeCatalog, q } from '@/api/queries'
import { CatalogFilters, SortSelect } from '@/components/catalog-filters'
import { NftCard, NftCardSkeleton } from '@/components/nft-card'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Alert } from '@/components/ui/misc'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/')({
  // Busca, filtros, ordenação e página vivem na URL (sobrevivem a refresh e histórico).
  validateSearch: CatalogParams,
  loaderDeps: ({ search }) => normalizeCatalog(search),
  // Não bloqueia a navegação: dispara a busca cedo e a tela mostra skeletons.
  loader: ({ context, deps }) => {
    void context.queryClient.prefetchQuery(q.catalog(deps))
    void context.queryClient.prefetchQuery(q.featured())
  },
  component: HomePage,
})

type Patch = Partial<CatalogParams>

function HomePage() {
  const search = Route.useSearch()
  const navigate = useNavigate({ from: '/' })

  /** Qualquer mudança de filtro volta para a página 1. */
  const update = (patch: Patch, opts: { resetPage?: boolean; replace?: boolean } = {}) =>
    navigate({
      search: (prev) => normalizeCatalog({ ...prev, ...patch, ...(opts.resetPage !== false && { page: undefined }) }),
      replace: opts.replace,
      resetScroll: false,
    })

  return (
    <>
      <Hero />
      <Featured />
      <section aria-labelledby="catalog-title" className="mx-auto max-w-6xl px-5 py-12" id="catalogo">
        <div className="mb-8 space-y-2">
          <h2 id="catalog-title" className="text-3xl font-semibold sm:text-4xl">
            Explore o marketplace
          </h2>
          <p className="text-muted sm:text-lg">Busque, filtre e ordene a coleção completa.</p>
        </div>
        <SearchBox value={search.q ?? ''} onChange={(q) => update({ q: q || undefined })} />
        <div className="mt-6 grid gap-8 lg:grid-cols-[240px_1fr]">
          <aside className="hidden lg:block" aria-label="Filtros">
            <CatalogFilters search={search} onChange={(p) => update(p)} idPrefix="desk" />
          </aside>
          <Results search={search} update={update} />
        </div>
      </section>
    </>
  )
}

function SearchBox({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [text, setText] = useState(value)
  const last = useRef(value)
  // URL mudou por fora (voltar/avançar): sincroniza o campo.
  useEffect(() => {
    if (value !== last.current) {
      last.current = value
      setText(value)
    }
  }, [value])
  // Debounce: só vai para a URL (e para a API) depois de 350 ms sem digitar.
  useEffect(() => {
    if (text.trim() === last.current) return
    const t = setTimeout(() => {
      last.current = text.trim()
      onChange(text.trim())
    }, 350)
    return () => clearTimeout(t)
  }, [text, onChange])
  return (
    <form role="search" onSubmit={(e) => e.preventDefault()} className="relative">
      <label htmlFor="catalog-search" className="sr-only">
        Buscar NFTs por nome, artista ou tag
      </label>
      <Input
        id="catalog-search"
        type="search"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Busque por nome, artista ou tag"
        className="h-15 border-2 border-surface-2 bg-transparent pr-14 text-foreground placeholder:text-muted"
        autoComplete="off"
      />
      <Search className="pointer-events-none absolute right-5 top-1/2 size-6 -translate-y-1/2 text-muted" aria-hidden />
    </form>
  )
}

/** Filtros ativos como chips removíveis: o estado fica visível mesmo com o painel fechado (mobile). */
function activeFilters(s: CatalogParams): { key: string; label: string; clear: Patch }[] {
  const chips = (s.category ?? []).map((c) => ({
    key: `cat-${c}`,
    label: CATEGORY_LABEL[c],
    clear: { category: s.category!.length > 1 ? s.category!.filter((x) => x !== c) : undefined } as Patch,
  }))
  if (s.network) chips.push({ key: 'network', label: NETWORK_LABEL[s.network], clear: { network: undefined } })
  if (s.minPrice || s.maxPrice) {
    const label = s.minPrice && s.maxPrice ? `${s.minPrice} a ${s.maxPrice} ETH` : s.minPrice ? `A partir de ${s.minPrice} ETH` : `Até ${s.maxPrice} ETH`
    chips.push({ key: 'price', label, clear: { minPrice: undefined, maxPrice: undefined } })
  }
  if (s.available) chips.push({ key: 'available', label: 'Somente disponíveis', clear: { available: undefined } })
  return chips
}

function Results({ search, update }: { search: CatalogParams; update: (p: Patch, o?: { resetPage?: boolean }) => void }) {
  const query = useQuery(q.catalog(search))
  const { data, isPending, isError, error, isFetching, isPlaceholderData, refetch } = query
  const page = search.page ?? 1
  const resultsRef = useRef<HTMLDivElement>(null)
  const chips = activeFilters(search)

  const goTo = (p: number) => {
    update({ page: p > 1 ? p : undefined }, { resetPage: false })
    resultsRef.current?.focus()
    resultsRef.current?.scrollIntoView({ block: 'start' })
  }

  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted" aria-live="polite" data-testid="results-count">
          {isPending ? 'Carregando resultados…' : data ? `${data.total} resultado${data.total === 1 ? '' : 's'}` : ''}
          {isFetching && !isPending && (
            <span className="ml-2 inline-flex items-center gap-1">
              <Loader2 className="size-3 animate-spin" aria-hidden /> atualizando
            </span>
          )}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="secondary" size="sm" className="lg:hidden">
                <SlidersHorizontal aria-hidden /> Filtros
                {chips.length > 0 && (
                  <span className="grid min-w-5 place-items-center rounded-full bg-primary px-1 text-xs font-bold" data-testid="filter-count">
                    <span className="sr-only">, </span>
                    {chips.length}
                    <span className="sr-only"> {chips.length === 1 ? 'ativo' : 'ativos'}</span>
                  </span>
                )}
              </Button>
            </DialogTrigger>
            <DialogContent title="Filtros" side="left">
              <CatalogFilters search={search} onChange={(p) => update(p)} idPrefix="mob" />
            </DialogContent>
          </Dialog>
          <SortSelect value={search.sort} onChange={(sort) => update({ sort })} />
        </div>
      </div>

      {chips.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Filtros ativos" data-testid="active-filters">
          {chips.map((c) => (
            <li key={c.key}>
              <button
                type="button"
                onClick={() => update(c.clear)}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-surface py-1 pl-4 pr-3 text-sm font-semibold transition-colors hover:bg-surface-2"
              >
                <span className="sr-only">Remover filtro </span>
                {c.label}
                <X className="size-4 text-muted" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div ref={resultsRef} tabIndex={-1} className="scroll-mt-24 outline-none" aria-busy={isFetching} data-testid="results">
        {isError && !data ? (
          <Alert
            tone="error"
            live
            title="Não foi possível carregar o catálogo"
            action={
              <Button size="sm" onClick={() => refetch()} loading={isFetching}>
                Tentar de novo
              </Button>
            }
          >
            {error.message}
          </Alert>
        ) : isPending ? (
          <ul className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3" aria-label="Carregando NFTs">
            {Array.from({ length: 6 }, (_, i) => (
              <li key={i}>
                <NftCardSkeleton />
              </li>
            ))}
          </ul>
        ) : data.items.length === 0 ? (
          <div className="rounded-[var(--radius-lg)] bg-surface p-10 text-center" data-testid="empty-state">
            <h3 className="text-xl font-semibold">Nenhum NFT encontrado</h3>
            <p className="mt-2 text-muted">Tente outros termos ou remova alguns filtros.</p>
            <Button className="mt-6" variant="outline" onClick={() => update({ q: undefined, category: undefined, network: undefined, minPrice: undefined, maxPrice: undefined, available: undefined })}>
              Limpar busca e filtros
            </Button>
          </div>
        ) : (
          <>
            {isError && <Alert tone="warning" title="Mostrando resultados anteriores" className="mb-4">A atualização falhou: {error.message}</Alert>}
            <ul className={cn('grid gap-6 sm:grid-cols-2 xl:grid-cols-3 transition-opacity', isPlaceholderData && 'opacity-60')} data-testid="catalog-grid">
              {data.items.map((nft, i) => (
                <li key={nft.id}>
                  <NftCard nft={nft} priority={i < 3} />
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      {data && data.totalPages > 1 && (
        <nav aria-label="Paginação" className="flex items-center justify-center gap-3 pt-4">
          <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => goTo(page - 1)}>
            <ChevronLeft aria-hidden /> Anterior
          </Button>
          <span className="font-mono text-sm" aria-current="page" data-testid="page-indicator">
            Página {Math.min(page, data.totalPages)} de {data.totalPages}
          </span>
          <Button variant="secondary" size="sm" disabled={page >= data.totalPages} onClick={() => goTo(page + 1)}>
            Próxima <ChevronRight aria-hidden />
          </Button>
        </nav>
      )}
    </div>
  )
}

/** Hero estático (parte do layout) + destaques vindos da API. */
function Hero() {
  return (
    <section aria-labelledby="hero-title" className="mx-auto grid max-w-6xl items-center gap-10 px-5 pb-8 pt-12 md:grid-cols-2 md:pt-20">
      <div className="space-y-6">
        <h1 id="hero-title" className="text-[2.5rem] font-semibold leading-[1.1] sm:text-5xl sm:leading-[1.1] lg:text-[4.1875rem]">
          Descubra arte digital e colecione NFTs
        </h1>
        <p className="max-w-[34ch] text-lg leading-relaxed sm:text-[1.375rem]">Colecione obras de 12 artistas independentes em Ethereum, Polygon e Arbitrum.</p>
        <Button size="lg" asChild className="max-sm:w-full">
          <a href="#catalogo">Explorar coleção</a>
        </Button>
        {/* dt depois do dd no visual (número em destaque), mas dt/dd em ordem no DOM. */}
        <dl className="flex gap-8 pt-2 sm:gap-10">
          {[
            ['Obras', '48'],
            ['Artistas', '12'],
            ['Redes', '3'],
          ].map(([label, value]) => (
            <div key={label} className="flex flex-col-reverse">
              <dt className="text-base text-muted sm:text-xl">{label}</dt>
              <dd className="font-mono text-[1.375rem] font-bold sm:text-[1.75rem]">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
      <img
        src="/assets/hero.svg"
        alt=""
        width={600}
        height={600}
        fetchPriority="high"
        className="aspect-square w-full rounded-[var(--radius-lg)] bg-surface object-cover"
      />
    </section>
  )
}

function Featured() {
  const { data, isPending, isError, refetch } = useQuery(q.featured())
  return (
    <section aria-labelledby="featured-title" className="mx-auto max-w-6xl px-5 py-8">
      <div className="mb-8 space-y-2">
        <h2 id="featured-title" className="text-3xl font-semibold sm:text-4xl">
          Destaques
        </h2>
        <p className="text-muted sm:text-lg">Uma seleção de obras para começar a sua coleção.</p>
      </div>
      {isPending ? (
        <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3" aria-label="Carregando destaques">
          {[0, 1, 2].map((i) => (
            <li key={i}>
              <NftCardSkeleton />
            </li>
          ))}
        </ul>
      ) : isError ? (
        <Alert tone="error" title="Destaques indisponíveis no momento" action={<Button size="sm" onClick={() => refetch()}>Tentar de novo</Button>} />
      ) : (
        <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3" data-testid="featured">
          {data.items.map((n) => (
            <li key={n.id}>
              <NftCard nft={n} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
