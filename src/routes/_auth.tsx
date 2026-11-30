import { createFileRoute, Outlet, redirect } from '@tanstack/react-router'
import { sessionQuery } from '@/session/session'

/** Layout sem caminho que protege checkout, pedidos, perfil e carteiras. */
export const Route = createFileRoute('/_auth')({
  beforeLoad: async ({ context, location }) => {
    const session = await context.queryClient.ensureQueryData(sessionQuery)
    if (!session) {
      throw redirect({
        to: '/login',
        search: { redirect: location.href, reason: location.pathname.startsWith('/checkout') ? 'checkout' : 'private' },
      })
    }
    return { session }
  },
  component: Outlet,
})
