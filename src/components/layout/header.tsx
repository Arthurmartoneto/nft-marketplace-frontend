import { Link, useNavigate } from '@tanstack/react-router'
import { LogOut, Menu, ShoppingCart, Store, User, Wallet } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog'
import { useCart } from '@/features/cart'
import { logout, useSession } from '@/session/session'
import { announce } from '@/lib/announcer'
import { RealtimeIndicator } from './realtime-indicator'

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
          <CartLink />
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Abrir menu">
                <Menu aria-hidden />
              </Button>
            </DialogTrigger>
            <DialogContent title="Menu" side="right">
              <nav aria-label="Menu móvel" className="flex flex-col gap-2" onClick={(e) => (e.target as HTMLElement).closest('a') && setOpen(false)}>
                <Link to="/" className={navLink}>
                  <Store className="mr-2 inline size-5" aria-hidden />
                  Marketplace
                </Link>
                {user ? (
                  <>
                    <Link to="/account/profile" className={navLink}>
                      <User className="mr-2 inline size-5" aria-hidden />
                      Perfil
                    </Link>
                    <Link to="/account/wallets" className={navLink}>
                      <Wallet className="mr-2 inline size-5" aria-hidden />
                      Carteiras
                    </Link>
                    <p className="px-3 pt-4 text-sm text-muted">Conectado como {user.name}</p>
                    <Button
                      variant="outline"
                      onClick={() => {
                        setOpen(false)
                        void doLogout()
                      }}
                    >
                      <LogOut aria-hidden /> Sair
                    </Button>
                  </>
                ) : (
                  <>
                    <Button asChild>
                      <Link to="/login" search={{ redirect: undefined, reason: undefined }}>
                        Entrar
                      </Link>
                    </Button>
                    <Button asChild variant="outline">
                      <Link to="/register" search={{ redirect: undefined }}>
                        Criar conta
                      </Link>
                    </Button>
                  </>
                )}
                <div className="pt-4">
                  <RealtimeIndicator />
                </div>
              </nav>
            </DialogContent>
          </Dialog>
        </div>
      </div>
    </header>
  )
}
