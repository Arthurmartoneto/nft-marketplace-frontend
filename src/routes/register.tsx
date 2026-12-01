import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router'
import { useMutation } from '@tanstack/react-query'
import * as z from 'zod/mini'
import { RegisterInput } from '@/contracts'
import { api } from '@/api/endpoints'
import { AuthLayout } from '@/components/auth-layout'
import { PasswordInput } from '@/components/auth/password-input'
import { SocialLogin } from '@/components/auth/social-login'
import { authField, authInput, authSubmit } from '@/components/auth/styles'
import { cn } from '@/lib/utils'

/** Dica do campo em corpo menor, para caber no cartão sem competir com os placeholders. */
const fieldWithHint = cn(authField, '[&>p]:text-xs')
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { announce } from '@/lib/announcer'
import { useZodForm } from '@/lib/form'
import { safeRedirect } from '@/lib/redirect'
import { sessionQuery, startSession } from '@/session/session'

export const Route = createFileRoute('/register')({
  validateSearch: z.object({ redirect: z.catch(z.optional(z.string()), undefined) }),
  beforeLoad: async ({ context, search }) => {
    const s = await context.queryClient.ensureQueryData(sessionQuery)
    if (s) throw redirect({ to: safeRedirect(search.redirect) })
  },
  component: RegisterPage,
})

function RegisterPage() {
  const search = Route.useSearch()
  const navigate = useNavigate()
  const form = useZodForm(RegisterInput, { name: '', username: '', email: '', password: '' }, 'register')
  const register = useMutation({ mutationFn: api.auth.register })

  const onSubmit = form.submit(async (data) => {
    const session = await register.mutateAsync(data)
    await startSession(session)
    announce('Conta criada. Bem-vindo(a)!', 'success')
    await navigate({ to: safeRedirect(search.redirect) })
  })

  return (
    <AuthLayout
      mode="register"
      title="Criar perfil de colecionador"
      helper="Crie seu perfil de colecionador e conecte uma carteira quando quiser."
      redirect={search.redirect}
    >
      <form onSubmit={onSubmit} noValidate className="space-y-3" aria-describedby={form.errors._form ? form.formErrorId : undefined}>
        {form.errors._form && (
          <p id={form.formErrorId} tabIndex={-1} role="alert" className="rounded-[var(--radius-sm)] bg-danger/15 p-3 text-sm text-danger">
            {form.errors._form}
          </p>
        )}
        <Field id={form.fieldId('name')} label="Nome" error={form.errors.name} className={authField}>
          {(a) => <Input {...a} {...form.bind('name')} autoComplete="name" placeholder="Nome" className={authInput} />}
        </Field>
        <Field id={form.fieldId('username')} label="Nome de usuário" error={form.errors.username} hint="Letras minúsculas, números e _ (3 a 24)." className={fieldWithHint}>
          {(a) => <Input {...a} {...form.bind('username')} autoComplete="username" placeholder="Nome de usuário" className={authInput} />}
        </Field>
        <Field id={form.fieldId('email')} label="E-mail" error={form.errors.email} className={authField}>
          {(a) => <Input {...a} {...form.bind('email')} type="email" autoComplete="email" placeholder="Digite seu e-mail" className={authInput} />}
        </Field>
        <Field id={form.fieldId('password')} label="Senha" error={form.errors.password} hint="Mínimo de 8 caracteres, com letra e número." className={fieldWithHint}>
          {(a) => <PasswordInput {...a} {...form.bind('password')} autoComplete="new-password" placeholder="Senha" className={authInput} />}
        </Field>
        <Button type="submit" className={cn(authSubmit, 'mt-6')} loading={register.isPending}>
          Criar conta
        </Button>
      </form>
      <SocialLogin redirect={search.redirect} />
    </AuthLayout>
  )
}
