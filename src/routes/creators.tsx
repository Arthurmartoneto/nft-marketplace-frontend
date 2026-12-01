import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight } from 'lucide-react'
import { q } from '@/api/queries'
import { MobileTopBar } from '@/components/layout/mobile-top-bar'
import { Button } from '@/components/ui/button'
import { Alert, Skeleton } from '@/components/ui/misc'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/creators')({
  // Não bloqueia a navegação: a tela mostra skeletons enquanto a lista chega.
  loader: ({ context }) => {
    void context.queryClient.prefetchQuery(q.artists())
  },
  component: CreatorsPage,
})

const container = 'mx-auto w-full max-w-[1200px] px-6 min-[1248px]:px-0'
const grid = 'grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6'

/** "Criadores": artistas com obras no catálogo; cada um abre o catálogo filtrado pelo nome. */
function CreatorsPage() {
  const { data, isPending, isError, error, refetch, isFetching } = useQuery(q.artists())

  return (
    <>
      <MobileTopBar title="Criadores" />
      <section aria-labelledby="creators-title" className={cn(container, 'pb-12 lg:pb-0 lg:pt-10')}>
        <h1 id="creators-title" className="text-2xl font-bold max-lg:sr-only">
          Criadores
        </h1>
        <p className="text-sm leading-6 text-muted lg:mt-3">
          Artistas com obras no catálogo da Kurio. Escolha um criador para ver só as obras dele no mercado.
        </p>

        <div className="mt-6 lg:mt-8" aria-busy={isFetching} data-testid="creators">
          {isError && !data ? (
            <Alert
              tone="error"
              live
              title="Não foi possível carregar os criadores"
              action={
                <Button size="sm" onClick={() => refetch()} loading={isFetching}>
                  Tentar de novo
                </Button>
              }
            >
              {error.message}
            </Alert>
          ) : isPending ? (
            <ul className={grid} aria-label="Carregando criadores">
              {Array.from({ length: 6 }, (_, i) => (
                <li key={i} className="flex items-center gap-4 bg-surface p-4" data-testid="creator-skeleton">
                  <Skeleton className="size-16 shrink-0 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-6 w-2/3" />
                    <Skeleton className="h-5 w-1/3" />
                  </div>
                </li>
              ))}
            </ul>
          ) : data.items.length === 0 ? (
            <div className="bg-surface p-10 text-center" data-testid="creators-empty">
              <h2 className="text-lg font-bold">Nenhum criador com obras no momento</h2>
              <p className="mt-2 text-sm text-muted">Quando houver obras no catálogo, os artistas aparecem aqui.</p>
              <Button asChild className="mt-6" variant="outline">
                <Link to="/" hash="catalogo">
                  Ir para o mercado
                </Link>
              </Button>
            </div>
          ) : (
            <ul className={grid} data-testid="creators-grid">
              {data.items.map((artist) => (
                <li key={artist.id}>
                  <Link
                    to="/"
                    search={{ q: artist.name }}
                    hash="catalogo"
                    className="group flex min-h-24 items-center gap-4 bg-surface p-4 transition-colors hover:bg-surface-2"
                    data-testid="creator-card"
                  >
                    <img src={artist.avatarUrl} alt="" width={64} height={64} loading="lazy" className="size-16 shrink-0 rounded-full bg-surface-2" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-lg font-bold group-hover:text-accent">{artist.name}</span>
                      <span className="block text-sm text-muted" data-testid="creator-count">
                        {artist.nftCount} {artist.nftCount === 1 ? 'obra' : 'obras'}
                        <span className="sr-only">. Ver no mercado</span>
                      </span>
                    </span>
                    <ArrowRight className="size-5 shrink-0 text-accent" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </>
  )
}
