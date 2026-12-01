import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, ChevronLeft, ChevronRight, Loader2, Search, SlidersHorizontal, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { CATEGORY_LABEL, CatalogParams, NETWORK_LABEL, type SortOption } from '@/contracts'
import { normalizeCatalog, q } from '@/api/queries'
import { CatalogFilters, SortSelect } from '@/components/catalog-filters'
import { NftCard, NftCardSkeleton } from '@/components/nft-card'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog'
import { Alert, Skeleton } from '@/components/ui/misc'
import { formatEth } from '@/lib/eth'
import { cn } from '@/lib/utils'
import { useIsDesktop } from '@/components/nft-detail/use-is-desktop'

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
type Update = (patch: Patch, opts?: { resetPage?: boolean; replace?: boolean }) => void

const container = 'mx-auto w-full max-w-[1200px] px-6 min-[1248px]:px-0'

function HomePage() {
  const search = Route.useSearch()
  const navigate = useNavigate({ from: '/' })
  // Mesma chave da grade: uma requisição só. As facetas alimentam os contadores dos filtros.
  const facets = useQuery(q.catalog(search)).data?.facets

  /** Qualquer mudança de filtro volta para a página 1. */
  const update: Update = (patch, opts = {}) =>
    void navigate({
      search: (prev) => normalizeCatalog({ ...prev, ...patch, ...(opts.resetPage !== false && { page: undefined }) }),
      replace: opts.replace,
      resetScroll: false,
    })

  const filterCount = activeFilters(search).length
  // Um campo de busca por composição (e não dois escondidos por CSS): um único controle rotulado no DOM.
  const isDesktop = useIsDesktop()

  return (
    <>
      <h1 className="sr-only">Kurio — mercado de NFTs</h1>
      {/* Mobile: busca + botão de filtros no topo (frame "Mobile / Início"). */}
      <div className={cn(container, 'flex gap-2 pt-10 lg:hidden')}>
        {!isDesktop && <SearchBox id="catalog-search" value={search.q ?? ''} onChange={(text) => update({ q: text || undefined })} className="flex-1" />}
        <Dialog>
          <DialogTrigger asChild>
            <button
              type="button"
              className="relative grid size-11 shrink-0 place-items-center rounded-[12px] bg-gradient-to-br from-primary-strong to-primary text-primary-foreground"
              aria-label={filterCount ? `Filtros, ${filterCount} ${filterCount === 1 ? 'ativo' : 'ativos'}` : 'Filtros'}
            >
              <SlidersHorizontal className="size-5" aria-hidden />
              {filterCount > 0 && (
                <span aria-hidden className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-foreground px-1 text-[10px] font-bold text-background" data-testid="filter-count">
                  {filterCount}
                </span>
              )}
            </button>
          </DialogTrigger>
          <DialogContent title="Filtros" side="left">
            <CatalogFilters search={search} facets={facets} onChange={(p) => update(p)} idPrefix="mob" />
          </DialogContent>
        </Dialog>
      </div>

      <Hero />

      <section aria-labelledby="catalog-title" className={cn(container, 'mt-6 scroll-mt-6 lg:mt-24 lg:grid lg:grid-cols-[310px_minmax(0,1fr)] lg:gap-12')} id="catalogo">
        <h2 id="catalog-title" className="sr-only">
          Catálogo de NFTs
        </h2>
        <aside className="hidden space-y-6 lg:block" aria-label="Filtros">
          <div className="bg-surface px-2 py-5">
            <CatalogFilters search={search} facets={facets} onChange={(p) => update(p)} idPrefix="desk" />
          </div>
          <Featured />
        </aside>
        <Results search={search} update={update} showSearch={isDesktop} />
      </section>

      <Promos />
      <Journal />
    </>
  )
}

function SearchBox({ id, value, onChange, className }: { id: string; value: string; onChange: (v: string) => void; className?: string }) {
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
    <form role="search" onSubmit={(e) => e.preventDefault()} className={cn('relative', className)}>
      <label htmlFor={id} className="sr-only">
        Buscar NFTs por nome, artista ou tag
      </label>
      <Search className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-accent" aria-hidden />
      <input
        id={id}
        type="search"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Explorar coleções"
        autoComplete="off"
        className="h-11 w-full rounded-[12px] bg-surface pl-11 pr-3 text-sm font-bold text-foreground placeholder:text-muted lg:h-10 lg:rounded-[var(--radius-sm)] lg:border lg:border-border lg:bg-transparent lg:font-normal lg:placeholder:text-secondary"
      />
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

/** Abas do layout: recortes prontos da ordenação (o estado continua na URL). */
const TABS: { label: string; sort: SortOption | undefined }[] = [
  { label: 'Todos os NFTs', sort: undefined },
  { label: 'Novos lançamentos', sort: 'recent' },
  { label: 'Em alta', sort: 'popular' },
]

function Results({ search, update, showSearch }: { search: CatalogParams; update: Update; showSearch: boolean }) {
  const query = useQuery(q.catalog(search))
  const { data, isPending, isError, error, isFetching, isPlaceholderData, refetch } = query
  const page = search.page ?? 1
  const resultsRef = useRef<HTMLDivElement>(null)
  const chips = activeFilters(search)
  const grid = 'grid grid-cols-2 gap-x-4 gap-y-8 max-lg:[&>li:nth-child(even)]:translate-y-5 lg:grid-cols-3 lg:gap-x-[34px] lg:gap-y-[50px]'

  const goTo = (p: number) => {
    update({ page: p > 1 ? p : undefined }, { resetPage: false })
    resultsRef.current?.focus()
    resultsRef.current?.scrollIntoView({ block: 'start' })
  }

  return (
    <div className="min-w-0">
      {showSearch && <SearchBox id="catalog-search" value={search.q ?? ''} onChange={(text) => update({ q: text || undefined })} className="mb-6 max-lg:hidden" />}

      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <div role="group" aria-label="Recortes do catálogo" className="flex gap-5 overflow-x-auto">
          {TABS.map((t) => {
            const on = search.sort === t.sort || (!t.sort && search.sort !== 'recent' && search.sort !== 'popular')
            return (
              <button
                key={t.label}
                type="button"
                aria-pressed={on}
                onClick={() => update({ sort: t.sort })}
                className={cn('min-h-11 whitespace-nowrap border-b-2 border-transparent text-base transition-colors hover:text-accent lg:min-h-8', on && 'border-primary font-medium text-accent')}
              >
                {t.label}
              </button>
            )
          })}
        </div>
        <SortSelect value={search.sort} onChange={(sort) => update({ sort })} />
      </div>

      <p className="mt-3 text-sm text-muted" aria-live="polite" data-testid="results-count">
        {isPending ? 'Carregando resultados…' : data ? `${data.total} resultado${data.total === 1 ? '' : 's'}` : ''}
        {isFetching && !isPending && (
          <span className="ml-2 inline-flex items-center gap-1">
            <Loader2 className="size-3 animate-spin" aria-hidden /> atualizando
          </span>
        )}
      </p>

      {chips.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2" aria-label="Filtros ativos" data-testid="active-filters">
          {chips.map((c) => (
            <li key={c.key}>
              <button
                type="button"
                onClick={() => update(c.clear)}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-line py-1 pl-4 pr-3 text-sm text-muted transition-colors hover:border-primary hover:text-accent"
              >
                <span className="sr-only">Remover filtro </span>
                {c.label}
                <X className="size-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div ref={resultsRef} tabIndex={-1} className="mt-4 scroll-mt-6 outline-none" aria-busy={isFetching} data-testid="results">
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
          <ul className={grid} aria-label="Carregando NFTs">
            {Array.from({ length: 6 }, (_, i) => (
              <li key={i}>
                <NftCardSkeleton />
              </li>
            ))}
          </ul>
        ) : data.items.length === 0 ? (
          <div className="bg-surface p-10 text-center" data-testid="empty-state">
            <h3 className="text-lg font-bold">Nenhum NFT encontrado</h3>
            <p className="mt-2 text-sm text-muted">Tente outros termos ou remova alguns filtros.</p>
            <Button className="mt-6" variant="outline" onClick={() => update({ q: undefined, category: undefined, network: undefined, minPrice: undefined, maxPrice: undefined, available: undefined })}>
              Limpar busca e filtros
            </Button>
          </div>
        ) : (
          <>
            {isError && (
              <Alert tone="warning" title="Mostrando resultados anteriores" className="mb-4">
                A atualização falhou: {error.message}
              </Alert>
            )}
            <ul className={cn(grid, 'transition-opacity', isPlaceholderData && 'opacity-60')} data-testid="catalog-grid">
              {data.items.map((nft, i) => (
                <li key={nft.id}>
                  <NftCard nft={nft} priority={i < 3} />
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      {data && data.totalPages > 1 && <Pagination page={Math.min(page, data.totalPages)} totalPages={data.totalPages} goTo={goTo} />}
    </div>
  )
}

function Pagination({ page, totalPages, goTo }: { page: number; totalPages: number; goTo: (p: number) => void }) {
  const cell = 'grid size-11 place-items-center rounded-[var(--radius-md)] border border-line text-base transition-colors hover:border-primary hover:text-accent disabled:pointer-events-none disabled:opacity-40 lg:size-[35px]'
  return (
    <nav aria-label="Paginação" className="mt-14 flex flex-wrap items-center justify-center gap-2 lg:mt-[88px] lg:justify-end">
      <span className="sr-only" data-testid="page-indicator">
        Página {page} de {totalPages}
      </span>
      <button type="button" className={cell} disabled={page <= 1} onClick={() => goTo(page - 1)} aria-label="Página anterior">
        <ChevronLeft className="size-4" aria-hidden />
      </button>
      {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
        <button
          key={p}
          type="button"
          className={cn(cell, p === page && 'border-primary bg-primary font-bold text-primary-foreground hover:text-primary-foreground')}
          aria-current={p === page ? 'page' : undefined}
          aria-label={`Página ${p}`}
          onClick={() => goTo(p)}
        >
          {p}
        </button>
      ))}
      <button type="button" className={cell} disabled={page >= totalPages} onClick={() => goTo(page + 1)} aria-label="Próxima página">
        <ChevronRight className="size-4" aria-hidden />
      </button>
    </nav>
  )
}

/** Hero estático (parte do layout): o elemento de LCP não depende da camada de dados. */
function Hero() {
  return (
    <section aria-labelledby="hero-title" className={cn(container, 'mt-5 lg:mt-8')}>
      <div className="relative flex items-center gap-3 overflow-hidden rounded-[32px] bg-gradient-to-br from-surface-2 to-surface p-4 lg:h-[450px] lg:justify-between lg:rounded-none lg:bg-none lg:p-0 lg:pl-10">
        <div className="min-w-0 flex-1 lg:max-w-[600px]">
          <p className="text-sm font-bold tracking-[0.1em]">Bem-vindo à Kurio</p>
          <h2 id="hero-title" className="mt-2 text-xl font-bold uppercase leading-8 lg:text-[43px] lg:leading-[70px]">
            Seja dono do futuro da arte digital
          </h2>
          <p className="mt-1 max-w-[557px] text-sm leading-6 text-muted">
            Descubra NFTs selecionados de criadores emergentes e consagrados.
            <span className="max-lg:hidden"> Colecione arte digital rara, apoie artistas e tenha uma parte da cultura da internet.</span>
          </p>
          <a
            href="#catalogo"
            className="mt-2 inline-flex min-h-11 items-center gap-2 text-sm font-bold text-accent lg:mt-8 lg:h-10 lg:min-h-0 lg:w-[140px] lg:justify-center lg:rounded-[var(--radius-md)] lg:bg-primary lg:text-base lg:text-primary-foreground lg:transition-colors lg:hover:bg-primary-strong"
          >
            EXPLORAR <ArrowRight className="size-4 lg:hidden" aria-hidden />
          </a>
        </div>
        <img
          src="/assets/nfts/ape-emerald.webp"
          alt=""
          width={500}
          height={500}
          fetchPriority="high"
          className="aspect-square w-[40%] max-w-[450px] shrink-0 rounded-[20px] object-cover lg:w-[450px] lg:rounded-[24px]"
        />
      </div>
    </section>
  )
}

/** "NFT em destaque" (banner da lateral): primeiro destaque vindo da API. */
function Featured() {
  const { data, isPending, isError, refetch } = useQuery(q.featured())
  const nft = data?.items[0]
  if (!isPending && !isError && !nft) return null
  return (
    <section aria-labelledby="featured-title" className="bg-surface pt-6" data-testid="featured">
      <h2 id="featured-title" className="px-4 text-xl font-bold uppercase text-accent">
        NFT em destaque
      </h2>
      {isPending ? (
        <Skeleton className="mt-9 aspect-[310/368] rounded-[var(--radius-art)]" />
      ) : isError ? (
        <div className="p-4">
          <Alert tone="error" title="Destaque indisponível no momento" action={<Button size="sm" onClick={() => refetch()}>Tentar de novo</Button>} />
        </div>
      ) : (
        nft && (
          <Link to="/nft/$nftId" params={{ nftId: nft.id }} className="group mt-3 block">
            <p className="text-center text-lg font-bold uppercase">Oferta limitada</p>
            <p className="mt-1 text-center text-sm text-muted">
              {nft.name} · <span className="font-bold text-accent">{formatEth(nft.floorPriceEth)}</span>
            </p>
            <img src={nft.imageUrl} alt="" width={500} height={500} loading="lazy" className="mt-3 aspect-[310/368] w-full rounded-[var(--radius-art)] object-cover transition-opacity group-hover:opacity-90" />
          </Link>
        )
      )}
    </section>
  )
}

const PROMOS: { title: string; text: string; image: string; search: Patch }[] = [
  {
    title: 'Lançamentos gênesis de edição limitada',
    text: 'Colecione edições escassas diretamente dos criadores antes da revelação pública.',
    image: '/assets/nfts/ape-emerald-sm.webp',
    search: { sort: 'recent', available: true },
  },
  {
    title: 'Arte digital selecionada e muito mais',
    text: 'Explore novos artistas, coleções verificadas e obras digitais que definem a cultura.',
    image: '/assets/nfts/ape-ivory-sm.webp',
    search: { category: ['art'] },
  },
]

function Promos() {
  return (
    <section aria-label="Seleções" className={cn(container, 'mt-24 hidden gap-7 lg:grid lg:grid-cols-2')}>
      {PROMOS.map((p) => (
        <article key={p.title} className="flex h-[250px] bg-surface">
          <img src={p.image} alt="" width={250} height={250} loading="lazy" className="h-full w-[287px] shrink-0 rounded-[var(--radius-art)] object-cover" />
          <div className="flex min-w-0 flex-1 flex-col items-end justify-center gap-2 px-6 text-right">
            <h2 className="text-lg font-bold leading-6">{p.title}</h2>
            <p className="text-sm leading-6 text-muted">{p.text}</p>
            <Link
              to="/"
              search={p.search}
              hash="catalogo"
              className="inline-flex h-10 w-[140px] items-center justify-center gap-1 rounded-[var(--radius-md)] bg-primary text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-strong"
            >
              Explorar <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
        </article>
      ))}
    </section>
  )
}

const POSTS = [
  { date: '12 de setembro', read: 6, title: 'Como funciona a propriedade de NFTs', text: 'Aprenda a colecionar, negociar e verificar ativos digitais.', image: 'ivory', hash: 'propriedade' },
  { date: '13 de setembro', read: 2, title: '10 artistas digitais para acompanhar', text: 'Conheça criadores que moldam a cultura digital.', image: 'emerald', hash: 'criadores' },
  { date: '15 de setembro', read: 3, title: 'Raridade, atributos e procedência', text: 'Entenda raridade, procedência, direitos autorais e utilidade.', image: 'sage', hash: 'atributos' },
  { date: '15 de setembro', read: 2, title: 'Como proteger sua carteira', text: 'Proteja sua carteira, seus ativos e sua identidade.', image: 'golden', hash: 'carteira' },
]

/** "Diário da Cunhagem": cada card abre a seção correspondente do guia (`/learn#…`). O link do título cobre o card inteiro. */
function Journal() {
  return (
    <section aria-labelledby="journal-title" className={cn(container, 'mt-24 hidden lg:block')}>
      <h2 id="journal-title" className="text-center text-2xl font-bold">
        Diário da Cunhagem
      </h2>
      <p className="mt-4 text-center text-sm text-muted">Histórias, guias e insights para colecionadores sobre o universo da propriedade digital.</p>
      <ul className="mt-10 grid grid-cols-4 gap-6">
        {POSTS.map((p) => (
          <li key={p.title} className="group relative bg-surface transition-colors focus-within:bg-surface-2 hover:bg-surface-2">
            <img src={`/assets/nfts/ape-${p.image}-sm.webp`} alt="" width={250} height={250} loading="lazy" className="h-[195px] w-full object-cover object-top" />
            <div className="space-y-2 p-4">
              <p className="text-xs text-muted">
                {p.date} | Leitura de {p.read} min
              </p>
              <h3 className="text-sm font-bold leading-5">
                <Link to="/learn" hash={p.hash} className="after:absolute after:inset-0 after:content-['']">
                  {p.title}
                </Link>
              </h3>
              <p className="text-xs leading-4 text-muted">{p.text}</p>
              <p className="inline-flex items-center gap-1 text-xs font-bold text-accent group-hover:underline" aria-hidden>
                Ler mais <ArrowRight className="size-3.5" />
              </p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
