import { Link } from '@tanstack/react-router'

export function AccountNav() {
  const cls = 'rounded-full px-5 py-2 font-semibold bg-surface hover:bg-surface-2 [&.active]:bg-primary'
  return (
    <nav aria-label="Conta" className="mb-8 flex gap-3">
      <Link to="/account/profile" className={cls}>
        Perfil
      </Link>
      <Link to="/account/wallets" search={{ returnTo: undefined }} className={cls}>
        Carteiras
      </Link>
    </nav>
  )
}
