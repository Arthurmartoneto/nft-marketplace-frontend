import { Link, useRouter, type ErrorComponentProps } from '@tanstack/react-router'
import { useQueryErrorResetBoundary } from '@tanstack/react-query'
import { useEffect } from 'react'
import { isApiError } from '@/api/client'
import { Button } from './ui/button'
import { Skeleton } from './ui/misc'

export function RoutePending() {
  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-16" aria-busy="true" aria-label="Carregando">
      <Skeleton className="mb-6 h-10 w-1/2" />
      <Skeleton className="mb-3 h-5 w-full" />
      <Skeleton className="h-5 w-2/3" />
    </div>
  )
}

export function RouteError({ error, reset }: ErrorComponentProps) {
  const router = useRouter()
  const { reset: resetQueries } = useQueryErrorResetBoundary()
  useEffect(() => resetQueries(), [resetQueries])
  const message = isApiError(error) ? error.message : 'Algo deu errado ao carregar esta página.'
  return (
    <section className="mx-auto flex max-w-xl flex-col items-center gap-5 px-5 py-24 text-center" role="alert">
      <h1 className="text-3xl font-semibold">Não foi possível carregar</h1>
      <p className="text-muted">{message}</p>
      <div className="flex gap-3">
        <Button
          onClick={() => {
            reset()
            void router.invalidate()
          }}
        >
          Tentar de novo
        </Button>
        <Button variant="outline" asChild>
          <Link to="/">Ir para o início</Link>
        </Button>
      </div>
    </section>
  )
}

export function NotFound({ title = 'Página não encontrada', message = 'O endereço acessado não existe ou foi removido.' }: { title?: string; message?: string }) {
  return (
    <section className="mx-auto flex max-w-xl flex-col items-center gap-5 px-5 py-24 text-center">
      <p className="font-mono text-6xl font-bold text-primary" aria-hidden>
        404
      </p>
      <h1 className="text-3xl font-semibold">{title}</h1>
      <p className="text-muted">{message}</p>
      <Button asChild>
        <Link to="/">Voltar ao marketplace</Link>
      </Button>
    </section>
  )
}
