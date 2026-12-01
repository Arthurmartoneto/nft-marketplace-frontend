import { useNavigate } from '@tanstack/react-router'
import { useMutation } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { PasswordResetInput, SOCIAL_PROVIDER_LABEL, SocialProvider } from '@/contracts'
import { isApiError } from '@/api/client'
import { api } from '@/api/endpoints'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Alert } from '@/components/ui/misc'
import { announce } from '@/lib/announcer'
import { useZodForm } from '@/lib/form'
import { safeRedirect } from '@/lib/redirect'
import { loginSocial } from '@/session/session'
import { authInput } from './styles'

function GoogleGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="size-[18px] shrink-0 text-accent" fill="currentColor" aria-hidden>
      <path d="M12.48 10.92v3.28h7.84c-.24 1.84-.853 3.187-1.787 4.133-1.147 1.147-2.933 2.4-6.053 2.4-4.827 0-8.6-3.893-8.6-8.72s3.773-8.72 8.6-8.72c2.6 0 4.507 1.027 5.907 2.347l2.307-2.307C18.747 1.44 16.133 0 12.48 0 5.867 0 .307 5.387.307 12s5.56 12 12.173 12c3.573 0 6.267-1.173 8.373-3.36 2.16-2.16 2.84-5.213 2.84-7.667 0-.76-.053-1.467-.173-2.053H12.48z" />
    </svg>
  )
}

function FacebookGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="size-5 shrink-0 text-accent" fill="currentColor" aria-hidden>
      <path d="M13.5 22v-8.5h2.6l.4-3.1h-3V8.5c0-.9.3-1.5 1.6-1.5h1.6V4.2c-.3 0-1.3-.2-2.4-.2-2.3 0-3.8 1.4-3.8 3.9v2.5H8v3.1h2.5V22z" />
    </svg>
  )
}

const GLYPH: Record<SocialProvider, () => React.ReactNode> = { google: GoogleGlyph, facebook: FacebookGlyph }

/**
 * Divisor "Ou continue com" + botões sociais. O login social é simulado pela API
 * (`POST /auth/social`), como as carteiras: entra na conta de demonstração do provedor
 * e segue o mesmo caminho do login por senha (carrinho de visitante, socket, retorno).
 */
export function SocialLogin({ redirect }: { redirect: string | undefined }) {
  const navigate = useNavigate()
  const social = useMutation({ mutationFn: loginSocial })
  const [error, setError] = useState<string | null>(null)

  const enter = async (provider: SocialProvider) => {
    setError(null)
    try {
      const session = await social.mutateAsync(provider)
      announce(`Bem-vindo(a), ${session.user.name}.`, 'success')
      await navigate({ to: safeRedirect(redirect) })
    } catch (e) {
      setError(isApiError(e) ? e.message : `Não foi possível entrar com ${SOCIAL_PROVIDER_LABEL[provider]}. Tente de novo.`)
    }
  }

  return (
    <div className="mt-8 lg:mt-7">
      <div className="flex items-center gap-3 lg:-mx-20">
        <span className="h-px flex-1 bg-line" aria-hidden />
        <p className="text-[13px]">Ou continue com</p>
        <span className="h-px flex-1 bg-line" aria-hidden />
      </div>
      {error && (
        <p role="alert" className="mt-3 rounded-[var(--radius-sm)] bg-danger/15 p-3 text-sm text-danger" data-testid="social-error">
          {error}
        </p>
      )}
      <div className="mt-3 space-y-3">
        {SocialProvider.options.map((provider) => {
          const Glyph = GLYPH[provider]
          const pending = social.isPending && social.variables === provider
          return (
            <button
              key={provider}
              type="button"
              disabled={social.isPending}
              aria-busy={pending || undefined}
              aria-describedby="social-note"
              onClick={() => void enter(provider)}
              className="flex h-11 w-full items-center justify-center gap-3 rounded-[var(--radius-md)] border border-border text-[13px] font-bold text-muted transition-colors hover:bg-surface-2/40 hover:text-accent disabled:pointer-events-none disabled:opacity-60 lg:h-10"
            >
              {pending ? <Loader2 className="size-[18px] shrink-0 animate-spin text-accent" aria-hidden /> : <Glyph />}
              Continuar com {SOCIAL_PROVIDER_LABEL[provider]}
            </button>
          )
        })}
      </div>
      <p id="social-note" className="mt-3 text-center text-xs text-muted">
        Login social simulado: você entra numa conta de demonstração do provedor, sem sair do site.
      </p>
    </div>
  )
}

/** Contas fictícias do seed, as mesmas documentadas no README ("Credenciais fictícias"). */
const DEMO_ACCOUNTS = [
  { name: 'Ana Ribeiro', email: 'ana@nftmarket.test', password: 'Senha123' },
  { name: 'Bruno Costa', email: 'bruno@nftmarket.test', password: 'Senha123' },
] as const

export interface DemoCredentials {
  email: string
  password: string
}

/**
 * "Esqueceu a senha?": diálogo que registra o pedido na API (`POST /auth/password-reset`,
 * sempre 202) e depois explica que o ambiente é simulado, oferecendo as contas de demonstração.
 */
export function ForgotPassword({ email, onUseAccount }: { email: string; onUseAccount: (credentials: DemoCredentials) => void }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="flex justify-end">
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <button
            type="button"
            className="inline-flex min-h-11 items-center rounded-[var(--radius-sm)] text-sm text-accent underline-offset-4 hover:underline lg:min-h-0 lg:text-[13px]"
          >
            Esqueceu a senha?
          </button>
        </DialogTrigger>
        <DialogContent title="Recuperar senha" description="Informe o e-mail da conta para pedir a redefinição da senha." className="border-b-[10px] border-primary">
          <PasswordResetFlow
            initialEmail={email}
            onClose={() => setOpen(false)}
            onUseAccount={(credentials) => {
              onUseAccount(credentials)
              setOpen(false)
            }}
          />
        </DialogContent>
      </Dialog>
    </div>
  )
}

function PasswordResetFlow({ initialEmail, onUseAccount, onClose }: { initialEmail: string; onUseAccount: (credentials: DemoCredentials) => void; onClose: () => void }) {
  const form = useZodForm(PasswordResetInput, { email: initialEmail }, 'reset')
  const reset = useMutation({ mutationFn: api.auth.passwordReset })
  const [sentTo, setSentTo] = useState<string | null>(null)
  const doneRef = useRef<HTMLParagraphElement>(null)
  // Depois do envio o formulário sai da tela: o foco vai para a confirmação.
  useEffect(() => {
    if (sentTo) doneRef.current?.focus()
  }, [sentTo])

  const submit = form.submit(async ({ email }) => {
    await reset.mutateAsync(email)
    setSentTo(email)
  })

  if (sentTo)
    return (
      <div className="space-y-4" data-testid="reset-done">
        <p ref={doneRef} tabIndex={-1} role="status" className="text-sm outline-none">
          Pedido registrado. Se existir uma conta com o e-mail <strong className="break-all">{sentTo}</strong>, ela receberia as instruções para criar uma
          nova senha.
        </p>
        <Alert tone="info" title="Ambiente simulado: nenhum e-mail é enviado">
          Para continuar, entre com uma das contas de demonstração abaixo. As senhas são as iniciais; “Resetar tudo”, no botão Cenário, restaura os dados.
        </Alert>
        <ul className="space-y-3">
          {DEMO_ACCOUNTS.map((account) => (
            <li key={account.email} className="flex flex-col gap-3 rounded-[var(--radius-md)] border border-line p-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 text-sm">
                <p className="font-bold">{account.name}</p>
                <p className="break-all text-muted">
                  {account.email} · senha {account.password}
                </p>
              </div>
              <Button type="button" size="sm" className="h-11 shrink-0 lg:h-9" onClick={() => onUseAccount({ email: account.email, password: account.password })}>
                Usar esta conta<span className="sr-only">: {account.name}</span>
              </Button>
            </li>
          ))}
        </ul>
      </div>
    )

  return (
    <form
      noValidate
      className="space-y-5"
      // O diálogo é um portal, mas eventos React sobem pela árvore de componentes:
      // sem isto, o envio daqui também dispararia o formulário de login.
      onSubmit={(e) => {
        e.stopPropagation()
        void submit(e)
      }}
    >
      {form.errors._form && !form.errors.email && (
        <p id={form.formErrorId} tabIndex={-1} role="alert" className="rounded-[var(--radius-sm)] bg-danger/15 p-3 text-sm text-danger">
          {form.errors._form}
        </p>
      )}
      <Field id={form.fieldId('email')} label="E-mail da conta" error={form.errors.email}>
        {(a) => <Input {...a} {...form.bind('email')} type="email" autoComplete="email" placeholder="contato@email.com" autoFocus className={authInput} />}
      </Field>
      <div className="flex flex-col-reverse gap-3 lg:flex-row lg:justify-end">
        <Button type="button" variant="ghost" className="h-12 rounded-xl lg:h-10 lg:rounded-[var(--radius-md)]" onClick={onClose}>
          Cancelar
        </Button>
        <Button type="submit" className="h-12 rounded-xl lg:h-10 lg:rounded-[var(--radius-md)]" loading={reset.isPending}>
          Enviar instruções
        </Button>
      </div>
    </form>
  )
}
