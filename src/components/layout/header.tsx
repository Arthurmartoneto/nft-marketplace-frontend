import { Link, useNavigate } from '@tanstack/react-router'
import { LogOut, Menu, ShoppingCart, User } from 'lucide-react'
import { lazy, Suspense, useState } from 'react'
import { Button } from '@/components/ui/button'
import { useCart } from '@/features/cart'
import { logout, useSession } from '@/session/session'
import { announce } from '@/lib/announcer'
import { RealtimeIndicator } from './realtime-indicator'

/** Menu móvel (Radix Dialog) carregado sob demanda: fora do bundle inicial. */
const MobileMenu = lazy(() => import('./mobile-menu'))

export function Logo() {
  return (
    <Link to="/" className="flex items-center gap-3 rounded-md" aria-label="NFT Marketplace, página inicial">
      <svg viewBox="0 0 32 32" className="size-8" aria-hidden>
        <path d="M16 3 29 24H3z" fill="#a259ff" />
        <circle cx="16" cy="19" r="5" fill="#fff" />
      </svg>
      <span className="font-mono text-lg font-bold sm:text-xl">NFT Marketplace</span>
    </Link>
  )
}

function CartLink() {
  const { count } = useCart()
  return (
    <Link to="/cart" className="relative flex items-center gap-2 rounded-[var(--radius-lg)] px-3 py-2 font-semibold hover:bg-surface" data-testid="cart-link">
      <ShoppingCart className="size-5" aria-hidden />
      <span className="max-sm:sr-only">Carrinho</span>
      <span className="sr-only">, {count} {count === 1 ? 'item' : 'itens'}</span>
      {count > 0 && (
        <span aria-hidden className="absolute -right-1 -top-1 grid min-w-5 place-items-center rounded-full bg-primary px-1 text-xs font-bold" data-testid="cart-count">
          {count}
        </span>
      )}
    </Link>
  )
}

function useLogout() {
  const navigate = useNavigate()
  return async () => {
    await logout()
    announce('Você saiu da sua conta.', 'info')
    void navigate({ to: '/' })
  }
}

export function Header() {
  const { user, isLoading } = useSession()
  const doLogout = useLogout()
  const [open, setOpen] = useState(false)
  const [trigger, setTrigger] = useState<HTMLElement | null>(null)
  const openMenu = (el: HTMLElement) => {
    setTrigger(el)
    setOpen(true)
  }

  const navLink = 'rounded-[var(--radius-lg)] px-3 py-2 font-semibold hover:bg-surface [&.active]:text-[#c9a3ff]'

  return (
    <header className="sticky top-0 z-30 border-b border-white/5 bg-background/95 backdrop-blur">
      <div className="mx-auto flex h-20 max-w-6xl items-center justify-between gap-4 px-5">
        <Logo />
        <nav aria-label="Principal" className="hidden items-center gap-2 lg:flex">
          <Link to="/" className={navLink} activeOptions={{ exact: true, includeSearch: false }}>
            Marketplace
          </Link>
          {user && (
            <>
              <Link to="/account/profile" className={navLink}>
                Perfil
              </Link>
              <Link to="/account/wallets" className={navLink}>
                Carteiras
              </Link>
            </>
          )}
          <CartLink />
          <RealtimeIndicator />
          {isLoading ? (
            <span className="h-12 w-32" aria-hidden />
          ) : user ? (
            <div className="flex items-center gap-2">
              <span className="max-w-40 truncate text-sm text-muted" data-testid="current-user">
                {user.name}
              </span>
              <Button variant="outline" size="sm" onClick={doLogout}>
                <LogOut aria-hidden /> Sair
              </Button>
            </div>
          ) : (
            <Button asChild>
              <Link to="/login" search={{ redirect: undefined, reason: undefined }}>
                <User aria-hidden /> Entrar
              </Link>
            </Button>
          )}
        </nav>

        <div className="flex items-center gap-1 lg:hidden">
          <RealtimeIndicator />
          <CartLink />
          <Button variant="ghost" size="icon" aria-label="Abrir menu" aria-haspopup="dialog" aria-expanded={open} onClick={(e) => openMenu(e.currentTarget)}>
            <Menu aria-hidden />
          </Button>
          {trigger && (
            <Suspense fallback={null}>
              <MobileMenu open={open} onOpenChange={setOpen} returnFocusTo={trigger} navLink={navLink} onLogout={doLogout} />
            </Suspense>
          )}
        </div>
      </div>
    </header>
  )
}
