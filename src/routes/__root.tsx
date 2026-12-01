import { Outlet, createRootRouteWithContext } from '@tanstack/react-router'
import type { QueryClient } from '@tanstack/react-query'
import { lazy, Suspense, useEffect, useState } from 'react'
import { BottomNav, Header } from '@/components/layout/header'
import { RealtimeIndicator } from '@/components/layout/realtime-indicator'
import { Footer } from '@/components/layout/footer'
import { NotFound } from '@/components/route-states'
import { Toaster } from '@/components/ui/toaster'

const MockPanel = import.meta.env.VITE_ENABLE_MOCKS === 'true' ? lazy(() => import('@/components/mock-panel')) : null

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  component: RootLayout,
  notFoundComponent: () => <NotFound />,
})

function RootLayout() {
  // Painel de cenários só depois da 1ª pintura (fora do caminho crítico do LCP).
  const [panel, setPanel] = useState(false)
  useEffect(() => {
    if (!MockPanel) return
    const t = setTimeout(() => setPanel(true), 1500)
    return () => clearTimeout(t)
  }, [])
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#conteudo" className="sr-only-focusable fixed left-4 top-4 z-[70] rounded-[var(--radius-md)] bg-primary px-4 py-2 font-bold text-primary-foreground">
        Pular para o conteúdo
      </a>
      <Header />
      <main id="conteudo" tabIndex={-1} className="min-h-dvh flex-1 outline-none">
        <Outlet />
      </main>
      <Footer />
      <BottomNav />
      {/* No mobile não há cabeçalho: o estado do tempo real fica num ponto discreto no canto. */}
      <div className="fixed right-1 top-1 z-30 md:hidden">
        <RealtimeIndicator />
      </div>
      <Toaster />
      {MockPanel && panel && (
        <Suspense fallback={null}>
          <MockPanel />
        </Suspense>
      )}
    </div>
  )
}
