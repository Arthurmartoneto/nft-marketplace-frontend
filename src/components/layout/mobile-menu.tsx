import { Link } from '@tanstack/react-router'
import { LogOut, Store, User, Wallet } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { useSession } from '@/session/session'

export default function MobileMenu({
  open,
  onOpenChange,
  returnFocusTo,
  navLink,
  onLogout,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  returnFocusTo: HTMLElement
  navLink: string
  onLogout: () => Promise<void>
}) {
  const { user } = useSession()
  const setOpen = onOpenChange
  const doLogout = onLogout
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Menu" side="right" returnFocusTo={returnFocusTo}>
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
        </nav>
      </DialogContent>
    </Dialog>
  )
}
