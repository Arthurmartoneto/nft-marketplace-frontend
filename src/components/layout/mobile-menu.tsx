import { Link } from '@tanstack/react-router'
import { BookOpen, LogOut, Store, User, Users, Wallet } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import type { User as SessionUser } from '@/contracts'

const navLink = 'flex min-h-11 items-center gap-3 rounded-[var(--radius-md)] px-3 text-muted transition-colors hover:bg-surface-2 hover:text-accent [&.active]:text-accent'

export default function MobileMenu({
  open,
  onOpenChange,
  returnFocusTo,
  user,
  onLogout,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  returnFocusTo: HTMLElement
  user: SessionUser | null | undefined
  onLogout: () => Promise<void>
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Menu" side="right" returnFocusTo={returnFocusTo}>
        <nav aria-label="Menu móvel" className="flex flex-col gap-2" onClick={(e) => (e.target as HTMLElement).closest('a') && onOpenChange(false)}>
          <Link to="/" className={navLink} activeOptions={{ exact: true, includeSearch: false }}>
            <Store className="size-5" aria-hidden />
            Mercado
          </Link>
          {/* No mobile não há cabeçalho nem rodapé: o menu é o caminho para as páginas editoriais. */}
          <Link to="/creators" className={navLink}>
            <Users className="size-5" aria-hidden />
            Criadores
          </Link>
          <Link to="/learn" className={navLink}>
            <BookOpen className="size-5" aria-hidden />
            Aprenda
          </Link>
          {user ? (
            <>
              <Link to="/account/profile" className={navLink}>
                <User className="size-5" aria-hidden />
                Perfil
              </Link>
              <Link to="/account/wallets" search={{ returnTo: undefined }} className={navLink}>
                <Wallet className="size-5" aria-hidden />
                Carteiras
              </Link>
              <p className="px-3 pt-4 text-sm text-muted">
                Conectado como <span data-testid="current-user">{user.name}</span>
              </p>
              <Button
                variant="outline"
                className="h-12"
                onClick={() => {
                  onOpenChange(false)
                  void onLogout()
                }}
              >
                <LogOut aria-hidden /> Sair
              </Button>
            </>
          ) : (
            <>
              <Button asChild className="h-12">
                <Link to="/login" search={{ redirect: undefined, reason: undefined }}>
                  Entrar
                </Link>
              </Button>
              <Button asChild variant="outline" className="h-12">
                <Link to="/register" search={{ redirect: undefined }}>
                  Criar conta
                </Link>
              </Button>
            </>
          )}
        </nav>
      </DialogContent>
    </Dialog>
  )
}
