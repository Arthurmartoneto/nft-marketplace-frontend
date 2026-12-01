import { Link, useNavigate } from '@tanstack/react-router'
import { BadgePercent, Download, Heart, LogOut, ShoppingCart, TriangleAlert, User, Wallet, type LucideIcon } from 'lucide-react'
import { MobileTopBar } from '@/components/layout/mobile-top-bar'
import { announce } from '@/lib/announcer'
import { logout } from '@/session/session'

/** Seções do Figma que estão fora do escopo: aparecem no menu como indisponíveis, sem navegar. */
const UNAVAILABLE: { label: string; icon: LucideIcon }[] = [
  { label: 'Atividade', icon: ShoppingCart },
  { label: 'Lista de interesse', icon: Heart },
  { label: 'Ofertas', icon: BadgePercent },
  { label: 'Arquivos baixados', icon: Download },
  { label: 'Suporte', icon: TriangleAlert },
]

/**
 * Linha do menu. Mobile: aba com barra inferior numa faixa rolável.
 * Desktop: linha com barra de destaque grossa à esquerda (item ativo em accent).
 */
const row =
  'flex min-h-11 shrink-0 items-center gap-3 whitespace-nowrap border-b-2 border-transparent px-3 text-[15px] tracking-wide transition-colors lg:h-[45px] lg:w-full lg:border-b-0 lg:border-l-[6px] lg:pl-2.5'
const rowLink = `${row} text-muted hover:text-accent [&.active]:border-primary [&.active]:text-accent`

/** Menu lateral "Meu perfil" (desktop) / faixa de abas rolável (mobile). */
export function AccountNav() {
  const navigate = useNavigate()
  const doLogout = async () => {
    await logout()
    announce('Você saiu da sua conta.', 'info')
    void navigate({ to: '/' })
  }

  return (
    <div className="-mx-6 mb-6 border-b border-line lg:mx-0 lg:mb-0 lg:border-b-0 lg:bg-surface lg:pb-3 lg:pt-4">
      <h1 className="sr-only lg:not-sr-only lg:mb-2 lg:px-2.5 lg:text-lg lg:font-bold">Meu perfil</h1>
      <nav aria-label="Conta">
        <ul className="relative flex max-w-full overflow-x-auto px-3 lg:block lg:overflow-visible lg:px-0">
          <li>
            <Link to="/account/profile" className={rowLink}>
              <User className="size-[18px] shrink-0" aria-hidden />
              Dados do perfil
            </Link>
          </li>
          <li>
            <Link to="/account/wallets" search={{ returnTo: undefined }} className={rowLink}>
              <Wallet className="size-[18px] shrink-0" aria-hidden />
              Carteiras
            </Link>
          </li>
          {UNAVAILABLE.map(({ label, icon: Icon }) => (
            <li key={label}>
              <span className={`${row} cursor-not-allowed text-secondary`} aria-disabled="true" title="Indisponível nesta versão">
                <Icon className="size-[18px] shrink-0" aria-hidden />
                {label}
                <span className="sr-only"> (indisponível nesta versão)</span>
              </span>
            </li>
          ))}
          <li className="lg:mt-1 lg:border-t lg:border-border lg:pt-1">
            {/*
              Link (e não botão) de propósito: leva ao início depois de encerrar a sessão e
              não duplica o botão "Sair" do cabeçalho na árvore de acessibilidade.
            */}
            <Link
              to="/"
              className={`${row} font-bold text-accent hover:text-primary-strong`}
              onClick={(e) => {
                e.preventDefault()
                void doLogout()
              }}
            >
              <LogOut className="size-[18px] shrink-0" aria-hidden />
              Sair
            </Link>
          </li>
        </ul>
      </nav>
    </div>
  )
}

/** Moldura das páginas da conta: barra de voltar no mobile, menu à esquerda e conteúdo à direita no desktop. */
export function AccountShell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <>
      <MobileTopBar title={title} />
      <div className="mx-auto max-w-[1200px] px-6 pb-12 lg:grid lg:grid-cols-[310px_minmax(0,1fr)] lg:items-start lg:gap-7 lg:pb-20 lg:pt-8 min-[1248px]:px-0">
        <AccountNav />
        <div className="min-w-0">{children}</div>
      </div>
    </>
  )
}
