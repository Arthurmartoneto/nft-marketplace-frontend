import { Link } from '@tanstack/react-router'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'

interface AuthLayoutProps {
  mode: 'login' | 'register'
  /** Título (h1): visível no mobile; no desktop as abas cumprem o papel visual. */
  title: string
  /** Frase de apoio sob as abas (desktop). */
  helper: string
  /** Destino pós-login, preservado ao alternar entre /login e /register. */
  redirect: string | undefined
  children: React.ReactNode
}

/**
 * Telas de acesso no layout do Figma.
 * Desktop: cartão centralizado (abas "Entrar | Criar conta", fechar, barra primária na base).
 * Mobile: tela cheia com a marca KURIO, título e link para a outra rota no rodapé.
 */
export function AuthLayout({ mode, title, helper, redirect, children }: AuthLayoutProps) {
  const tab = 'rounded-[var(--radius-sm)] px-1 text-xl tracking-wide transition-colors hover:text-accent'
  const switchLink = 'inline-flex min-h-11 items-center rounded-[var(--radius-sm)] text-accent underline-offset-4 hover:underline'
  return (
    <div className="flex justify-center px-6 pb-12 pt-14 lg:py-16">
      <section
        aria-labelledby="auth-title"
        className="relative w-full max-w-[420px] lg:max-w-[500px] lg:rounded-t-[var(--radius-md)] lg:border-b-[10px] lg:border-primary lg:bg-surface lg:px-20 lg:pb-16 lg:pt-12 lg:shadow-2xl"
      >
        <Link
          to="/"
          aria-label="Fechar e voltar ao início"
          className="absolute right-2 top-2 hidden size-10 place-items-center rounded-full text-accent transition-colors hover:bg-surface-2 lg:grid"
        >
          <X className="size-5" aria-hidden />
        </Link>

        <p className="text-center lg:hidden">
          <Link to="/" aria-label="Kurio, página inicial" className="inline-block rounded-[var(--radius-sm)] text-[34px] font-bold leading-none tracking-[0.12em]">
            KURIO
          </Link>
        </p>

        <h1 id="auth-title" className="mb-7 mt-16 text-center text-xl font-bold lg:sr-only">
          {title}
        </h1>

        <nav aria-label="Acesso" className="hidden items-center justify-center gap-2 lg:flex">
          <Link
            to="/login"
            search={{ redirect, reason: undefined }}
            aria-current={mode === 'login' ? 'page' : undefined}
            className={cn(tab, mode === 'login' && 'text-accent')}
          >
            Entrar
          </Link>
          <span className="h-6 w-px bg-accent" aria-hidden />
          <Link
            to="/register"
            search={{ redirect }}
            aria-current={mode === 'register' ? 'page' : undefined}
            className={cn(tab, mode === 'register' && 'text-accent')}
          >
            Criar conta
          </Link>
        </nav>
        <p className="mb-6 mt-9 hidden text-center text-[13px] leading-snug lg:-mx-8 lg:block">{helper}</p>

        {children}

        <p className="mt-8 text-center text-[15px] text-muted lg:hidden">
          {mode === 'login' ? (
            <>
              Novo na Kurio?{' '}
              <Link to="/register" search={{ redirect }} className={switchLink}>
                Crie uma conta
              </Link>
            </>
          ) : (
            <>
              Já tem uma conta?{' '}
              <Link to="/login" search={{ redirect, reason: undefined }} className={switchLink}>
                Entre
              </Link>
            </>
          )}
        </p>
      </section>
    </div>
  )
}
