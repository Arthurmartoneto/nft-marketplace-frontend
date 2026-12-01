import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router'
import { useMutation } from '@tanstack/react-query'
import * as z from 'zod/mini'
import { LoginInput } from '@/contracts'
import { api } from '@/api/endpoints'
import { AuthLayout } from '@/components/auth-layout'
import { PasswordInput } from '@/components/auth/password-input'
import { ForgotPassword, SocialLogin } from '@/components/auth/social-login'
import { authField, authInput, authSubmit } from '@/components/auth/styles'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Alert } from '@/components/ui/misc'
import { announce } from '@/lib/announcer'
import { useZodForm } from '@/lib/form'
import { safeRedirect } from '@/lib/redirect'
import { sessionQuery, startSession } from '@/session/session'

const Search = z.object({
  redirect: z.catch(z.optional(z.string()), undefined),
  reason: z.catch(z.optional(z.enum(['expired', 'invalid', 'favorite', 'checkout', 'private'])), undefined),
})

export const Route = createFileRoute('/login')({
  validateSearch: Search,
  beforeLoad: async ({ context, search }) => {
    const s = await context.queryClient.ensureQueryData(sessionQuery)
    if (s) throw redirect({ to: safeRedirect(search.redirect) })
  },
  component: LoginPage,
})

const REASON: Record<string, string> = {
  expired: 'Sua sessão expirou. Entre de novo para continuar de onde parou.',
  invalid: 'Sua sessão não é mais válida. Entre novamente.',
  favorite: 'Entre para salvar seus favoritos.',
  checkout: 'Entre para finalizar a compra. Seu carrinho será mantido.',
  private: 'Entre para acessar esta página.',
}

function LoginPage() {
  const search = Route.useSearch()
  const navigate = useNavigate()
  const form = useZodForm(LoginInput, { email: '', password: '' }, 'login')
  const login = useMutation({ mutationFn: api.auth.login })

  const onSubmit = form.submit(async (data) => {
    const session = await login.mutateAsync(data)
    await startSession(session)
    announce(`Bem-vindo(a), ${session.user.name}.`, 'success')
    await navigate({ to: safeRedirect(search.redirect) })
  })

  return (
    <AuthLayout mode="login" title="Entrar" helper="Entre para gerenciar sua carteira, coleção e perfil de criador." redirect={search.redirect}>
      {search.reason && (
        <Alert tone={search.reason === 'expired' || search.reason === 'invalid' ? 'warning' : 'info'} title={REASON[search.reason] ?? ''} className="mb-5 text-sm" />
      )}
      <form onSubmit={onSubmit} noValidate className="space-y-3" aria-describedby={form.errors._form ? form.formErrorId : undefined}>
        {form.errors._form && (
          <p id={form.formErrorId} tabIndex={-1} role="alert" className="rounded-[var(--radius-sm)] bg-danger/15 p-3 text-sm text-danger">
            {form.errors._form}
          </p>
        )}
        <Field id={form.fieldId('email')} label="E-mail" error={form.errors.email} className={authField}>
          {(a) => <Input {...a} {...form.bind('email')} type="email" autoComplete="email" placeholder="contato@email.com" className={authInput} />}
        </Field>
        <Field id={form.fieldId('password')} label="Senha" error={form.errors.password} className={authField}>
          {(a) => <PasswordInput {...a} {...form.bind('password')} autoComplete="current-password" placeholder="Senha" className={authInput} />}
        </Field>
        <ForgotPassword
          email={form.values.email}
          onUseAccount={(credentials) => {
            form.setValues(credentials)
            form.setErrors({})
          }}
        />
        <Button type="submit" className={cn(authSubmit, 'mt-5 lg:mt-4')} loading={login.isPending}>
          Entrar
        </Button>
      </form>
      <SocialLogin redirect={search.redirect} />
    </AuthLayout>
  )
}
