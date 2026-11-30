import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider, createRouter } from '@tanstack/react-router'
import { routeTree } from './routeTree.gen'
import { setMocksReady, setSessionLostHandler } from './api/client'
import { queryClient } from './api/queries'
import { realtime } from './realtime/socket'
import { endSession, sessionQuery } from './session/session'
import { announce } from './lib/announcer'
import { RouteError, RoutePending } from './components/route-states'
import './index.css'

/**
 * Mocks ativados por configuração (VITE_ENABLE_MOCKS). O worker sobe em paralelo
 * à primeira renderização: o shell pinta na hora e as chamadas REST/socket
 * aguardam `whenMocksReady()` no cliente — sem atrasar o LCP com worker.start().
 */
if (import.meta.env.VITE_ENABLE_MOCKS === 'true') {
  setMocksReady(import('./mocks/browser').then((m) => m.startMocks()))
}

realtime.init(queryClient)

const router = createRouter({
  routeTree,
  context: { queryClient },
  defaultPreload: 'intent',
  defaultPreloadStaleTime: 0,
  scrollRestoration: true,
  defaultPendingComponent: RoutePending,
  defaultErrorComponent: RouteError,
  defaultPendingMs: 150,
})

// Navegação SPA para os testes E2E (sem recarregar e perder o estado de execução do mock).
if (import.meta.env.VITE_ENABLE_MOCKS === 'true') Object.assign(window, { __router: router })

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

// Sessão expirou/ficou inválida no meio da navegação: guarda o destino e manda para o login.
setSessionLostHandler((code) => {
  const here = router.state.location.href
  endSession({ keepDraft: true })
  announce(code === 'SESSION_EXPIRED' ? 'Sua sessão expirou. Entre de novo para continuar de onde parou.' : 'Sessão inválida. Entre novamente.', 'warning')
  if (!here.startsWith('/login')) {
    void router.navigate({ to: '/login', search: { redirect: here, reason: code === 'SESSION_EXPIRED' ? 'expired' : 'invalid' } })
  }
})

/** Fora do caminho crítico: o socket abre quando o navegador fica ocioso após a 1ª pintura. */
const whenIdle = (fn: () => void) => ('requestIdleCallback' in window ? requestIdleCallback(fn, { timeout: 2000 }) : setTimeout(fn, 200))

queryClient
  .fetchQuery(sessionQuery)
  .then((s) => whenIdle(() => void realtime.connect(s?.token ?? null, s?.user.id ?? null)))
  .catch(() => whenIdle(() => void realtime.connect(null, null)))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
)
