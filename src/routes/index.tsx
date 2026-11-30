import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, Loader2, Search, SlidersHorizontal } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { CatalogParams } from '@/contracts'
import { normalizeCatalog, q } from '@/api/queries'
import { CatalogFilters, SortSelect } from '@/components/catalog-filters'
import { NftCard, NftCardSkeleton } from '@/components/nft-card'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Alert, Skeleton } from '@/components/ui/misc'
import { formatEth } from '@/lib/eth'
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
      <Featured />
      <section aria-labelledby="catalog-title" className="mx-auto max-w-6xl px-5 py-12" id="catalogo">
        <div className="mb-8 space-y-2">
          <h2 id="catalog-title" className="text-3xl font-semibold sm:text-4xl">
            Explore o marketplace
          </h2>
          <p className="text-muted">Busque, filtre e ordene a coleção completa.</p>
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

function Results({ search, update }: { search: CatalogParams; update: (p: Patch, o?: { resetPage?: boolean }) => void }) {
  const query = useQuery(q.catalog(search))
  const { data, isPending, isError, error, isFetching, isPlaceholderData, refetch } = query
  const page = search.page ?? 1
  const resultsRef = useRef<HTMLDivElement>(null)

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
              </Button>
            </DialogTrigger>
            <DialogContent title="Filtros" side="left">
              <CatalogFilters search={search} onChange={(p) => update(p)} idPrefix="mob" />
            </DialogContent>
          </Dialog>
          <SortSelect value={search.sort} onChange={(sort) => update({ sort })} />
        </div>
      </div>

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

function Featured() {
  const { data, isPending, isError } = useQuery(q.featured())
  const hero = data?.items[0]
  return (
    <section aria-labelledby="hero-title" className="mx-auto grid max-w-6xl items-center gap-10 px-5 py-12 md:grid-cols-2 md:py-20">
      <div className="space-y-6">
        <h1 id="hero-title" className="text-4xl font-semibold leading-tight sm:text-5xl lg:text-6xl">
          Descubra arte digital e colecione NFTs
        </h1>
        <p className="text-lg text-[#d4d4d4] sm:text-xl">Marketplace de NFTs: colecione arte de mais de 12 artistas independentes.</p>
        <Button size="lg" asChild>
          <a href="#catalogo">Explorar coleção</a>
        </Button>
        <dl className="flex gap-8 font-mono">
          <div>
            <dt className="text-sm text-muted">Obras</dt>
            <dd className="text-2xl font-bold">48</dd>
          </div>
          <div>
            <dt className="text-sm text-muted">Artistas</dt>
            <dd className="text-2xl font-bold">12</dd>
          </div>
          <div>
            <dt className="text-sm text-muted">Redes</dt>
            <dd className="text-2xl font-bold">3</dd>
          </div>
        </dl>
      </div>
      <div aria-label="Destaques" role="region">
        {isPending ? (
          <Skeleton className="aspect-[4/5] w-full rounded-[var(--radius-lg)]" />
        ) : isError || !hero ? (
          <div className="grid aspect-[4/5] place-items-center rounded-[var(--radius-lg)] bg-surface p-8 text-center text-muted">Destaques indisponíveis no momento.</div>
        ) : (
          <div className="overflow-hidden rounded-[var(--radius-lg)] bg-surface" data-testid="featured">
            <img src={hero.imageUrl} alt={`Obra em destaque: ${hero.name}`} width={400} height={400} fetchPriority="high" className="aspect-square w-full object-cover" />
            <div className="flex items-end justify-between gap-4 p-5">
              <div>
                <h2 className="text-xl font-semibold">
                  <Link to="/nft/$nftId" params={{ nftId: hero.id }} className="hover:underline">
                    {hero.name}
                  </Link>
                </h2>
                <p className="mt-1 flex items-center gap-2 font-mono text-sm">
                  <img src={hero.artist.avatarUrl} alt="" width={24} height={24} className="size-6 rounded-full" />
                  {hero.artist.name}
                </p>
              </div>
              <p className="font-mono text-sm">{formatEth(hero.floorPriceEth)}</p>
            </div>
            <ul className="grid grid-cols-2 gap-3 px-5 pb-5">
              {data.items.slice(1).map((n) => (
                <li key={n.id}>
                  <Link to="/nft/$nftId" params={{ nftId: n.id }} className="flex items-center gap-3 rounded-[var(--radius-sm)] bg-surface-2 p-2 hover:bg-[#505050]">
                    <img src={n.imageUrl} alt="" width={48} height={48} className="size-12 rounded-md" loading="lazy" />
                    <span className="min-w-0 truncate text-sm font-semibold">{n.name}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  )
}
