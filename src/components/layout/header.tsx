import { Link, useNavigate, useRouterState } from '@tanstack/react-router'
import { Heart, Home, LogIn, LogOut, Menu, Search, ShoppingCart, User } from 'lucide-react'
import { lazy, Suspense, useState } from 'react'
import { useCart } from '@/features/cart'
import { logout, useSession } from '@/session/session'
import { announce } from '@/lib/announcer'
import { cn } from '@/lib/utils'
import { RealtimeIndicator } from './realtime-indicator'

/** Menu móvel (Radix Dialog) carregado sob demanda: fora do bundle inicial. */
const MobileMenu = lazy(() => import('./mobile-menu'))

export function Logo({ className }: { className?: string }) {
  return (
    <Link to="/" className={cn('text-xs font-bold tracking-[0.1em]', className)} aria-label="Kurio, página inicial">
      KURIO
    </Link>
  )
}

function CartLink({ className, label }: { className?: string; label?: boolean }) {
  const { count } = useCart()
  return (
    <Link to="/cart" className={cn('relative grid size-11 place-items-center rounded-full transition-colors hover:text-accent [&.active]:text-accent', className)} data-testid="cart-link">
      <ShoppingCart className="size-6" aria-hidden />
      <span className="sr-only">
        Carrinho, {count} {count === 1 ? 'item' : 'itens'}
      </span>
      {label && <span className="sr-only">Carrinho</span>}
      {count > 0 && (
        <span aria-hidden className="absolute right-0.5 top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground" data-testid="cart-count">
          {count}
        </span>
      )}
    </Link>
  )
}

export function useLogout() {
  const navigate = useNavigate()
  return async () => {
    await logout()
    announce('Você saiu da sua conta.', 'info')
    void navigate({ to: '/' })
  }
}

/** "Mercado" fica ativo em todo o fluxo de compra (detalhe, carrinho, pagamento, recibo). */
function useSection(): 'inicio' | 'mercado' | 'criadores' | 'aprenda' | 'conta' | 'outro' {
  const path = useRouterState({ select: (s) => s.location.pathname })
  if (path === '/') return 'inicio'
  if (/^\/(nft|cart|checkout|orders)/.test(path)) return 'mercado'
  if (path.startsWith('/creators')) return 'criadores'
  if (path.startsWith('/learn')) return 'aprenda'
  if (path.startsWith('/account')) return 'conta'
  return 'outro'
}

/** Espera o campo existir (a rota "/" pode ainda estar montando) e leva o foco até ele. */
function focusCatalogSearch(tries = 30) {
  const input = document.getElementById('catalog-search')
  if (input) return input.focus()
  if (tries > 0) requestAnimationFrame(() => focusCatalogSearch(tries - 1))
}

const navItem = 'relative flex h-[45px] items-start pt-1 text-base transition-colors hover:text-accent'
const navActive = 'font-bold text-accent after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-primary'

/** Telas de compra e de acesso têm a própria barra no celular (voltar + título), sem cabeçalho nem barra inferior. */
function useHasOwnMobileChrome() {
  const section = useSection()
  const path = useRouterState({ select: (s) => s.location.pathname })
  return section === 'mercado' || path === '/login' || path === '/register'
}

/** Botão hambúrguer + menu lateral (Radix Dialog carregado sob demanda). */
function MenuButton({ className }: { className?: string }) {
  const { user } = useSession()
  const doLogout = useLogout()
  const [open, setOpen] = useState(false)
  const [trigger, setTrigger] = useState<HTMLElement | null>(null)
  return (
    <>
      <button
        type="button"
        className={cn('grid size-11 place-items-center rounded-full transition-colors hover:text-accent', className)}
        aria-label="Abrir menu"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={(e) => {
          setTrigger(e.currentTarget)
          setOpen(true)
        }}
      >
        <Menu className="size-6" aria-hidden />
      </button>
      {trigger && (
        <Suspense fallback={null}>
          <MobileMenu open={open} onOpenChange={setOpen} returnFocusTo={trigger} user={user} onLogout={doLogout} />
        </Suspense>
      )}
    </>
  )
}

/**
 * Cabeçalho em três composições:
 * - desktop (≥ 1024 px): navegação completa, como no layout;
 * - tablet / janela estreita (768–1023 px): logo, busca, carrinho, conta e menu hambúrguer, sem barra inferior;
 * - celular (< 768 px): logo e menu hambúrguer nas telas com barra inferior; as demais têm a própria barra.
 */
export function Header() {
  const { user, isLoading } = useSession()
  const doLogout = useLogout()
  const navigate = useNavigate()
  const section = useSection()
  const ownMobileChrome = useHasOwnMobileChrome()

  const focusSearch = async () => {
    await navigate({ to: '/', search: (prev) => prev, hash: 'catalogo' })
    focusCatalogSearch()
  }

  return (
    <header className={cn('px-6 md:block min-[1248px]:px-0', ownMobileChrome && 'max-md:hidden')}>
      <div className="mx-auto flex h-14 max-w-[1200px] items-center justify-between border-b border-line lg:h-[69px] lg:items-end lg:pt-6">
        <div className="flex h-[45px] items-center lg:w-56">
          <Logo />
        </div>
        <nav aria-label="Principal" className="hidden gap-10 lg:flex">
          <Link to="/" className={cn(navItem, section === 'inicio' && navActive)} aria-current={section === 'inicio' ? 'page' : undefined}>
            Início
          </Link>
          <Link to="/" hash="catalogo" className={cn(navItem, section === 'mercado' && navActive)}>
            Mercado
          </Link>
          <Link to="/creators" className={cn(navItem, section === 'criadores' && navActive)} aria-current={section === 'criadores' ? 'page' : undefined}>
            Criadores
          </Link>
          <Link to="/learn" className={cn(navItem, section === 'aprenda' && navActive)} aria-current={section === 'aprenda' ? 'page' : undefined}>
            Aprenda
          </Link>
        </nav>
        {/* No celular, busca, carrinho e conta ficam na barra inferior: aqui sobra só o menu. */}
        <div className="flex h-[45px] items-center justify-end gap-2 max-md:[&>:not(:last-child)]:hidden lg:w-56">
          <RealtimeIndicator />
          <button type="button" onClick={focusSearch} aria-label="Ir para a busca" className="grid size-11 place-items-center rounded-full transition-colors hover:text-accent">
            <Search className="size-6" aria-hidden />
          </button>
          <CartLink />
          {isLoading ? (
            <span className="h-[35px] w-[100px]" aria-hidden />
          ) : user ? (
            <>
              <Link
                to="/account/profile"
                className={cn('flex h-[35px] max-w-36 items-center gap-2 rounded-[var(--radius-md)] border border-primary px-2 text-sm text-accent transition-colors hover:bg-primary/15', section === 'conta' && 'bg-primary/15')}
                title="Meu perfil"
              >
                <User className="size-4 shrink-0" aria-hidden />
                <span className="truncate" data-testid="current-user">
                  {user.name}
                </span>
              </Link>
              <button type="button" onClick={doLogout} className="grid size-11 place-items-center rounded-full transition-colors hover:text-accent" aria-label="Sair">
                <LogOut className="size-5" aria-hidden />
              </button>
            </>
          ) : (
            <Link
              to="/login"
              search={{ redirect: undefined, reason: undefined }}
              className="flex h-[35px] items-center gap-1.5 rounded-[var(--radius-md)] bg-primary px-2.5 text-base text-primary-foreground transition-colors hover:bg-primary-strong"
            >
              <LogIn className="size-5" aria-hidden /> Entrar
            </Link>
          )}
          <MenuButton className="lg:hidden" />
        </div>
      </div>
    </header>
  )
}

/**
 * Navegação inferior do celular (< 768 px; frame "Mobile / Início"): início, lista de interesse, busca (ação central),
 * carrinho e conta. Aparece no catálogo e na conta; telas de compra têm a própria barra de ação.
 */
export function BottomNav() {
  const section = useSection()
  const navigate = useNavigate()
  const path = useRouterState({ select: (s) => s.location.pathname })
  const ownMobileChrome = useHasOwnMobileChrome()

  if (ownMobileChrome) return null

  // No mobile o campo de busca fica no topo da página inicial: navega até lá (se preciso) e foca o campo.
  const goToSearch = async () => {
    if (path !== '/') await navigate({ to: '/' })
    focusCatalogSearch()
  }

  const item = 'grid size-12 place-items-center rounded-full text-secondary transition-colors hover:text-accent'
  const watchlist = path.startsWith('/account/watchlist')
  return (
    <>
      {/* Reserva o espaço da barra fixa para o conteúdo não ficar atrás dela. */}
      <div className="h-28 md:hidden" aria-hidden />
      {/* Tablet: sem barra inferior nem rodapé, o conteúdo terminava colado na borda da tela. */}
      <div className="hidden h-12 md:block lg:hidden" aria-hidden />
      <nav
        aria-label="Navegação"
        className="fixed inset-x-0 bottom-0 z-30 flex h-[88px] items-center justify-between rounded-t-[40px] bg-surface px-8 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgb(0_0_0/0.45)] md:hidden"
      >
        <Link to="/" className={cn(item, section === 'inicio' && 'text-accent')} aria-label="Início" aria-current={section === 'inicio' ? 'page' : undefined}>
          <Home className={cn('size-6', section === 'inicio' && 'fill-current')} aria-hidden />
        </Link>
        {/* Rota privada: sem sessão, o guard leva ao login e volta para a lista depois. */}
        <Link to="/account/watchlist" className={cn(item, watchlist && 'text-accent')} aria-label="Lista de interesse" aria-current={watchlist ? 'page' : undefined}>
          <Heart className="size-6 fill-current" aria-hidden />
        </Link>
        <button
          type="button"
          onClick={goToSearch}
          aria-label="Ir para a busca"
          className="-mt-12 grid size-16 shrink-0 place-items-center rounded-full bg-gradient-to-br from-primary-strong to-primary text-primary-foreground shadow-[0_6px_18px_rgb(0_0_0/0.5)] ring-[10px] ring-background transition-transform active:scale-95"
        >
          <Search className="size-7" aria-hidden />
        </button>
        <CartLink className="size-12 text-secondary" />
        {/* Rota privada: sem sessão, o guard leva ao login. O menu completo fica no hambúrguer do topo. */}
        <Link to="/account/profile" className={cn(item, section === 'conta' && !watchlist && 'text-accent')} aria-label="Minha conta">
          <User className="size-6 fill-current" aria-hidden />
        </Link>
      </nav>
    </>
  )
}
