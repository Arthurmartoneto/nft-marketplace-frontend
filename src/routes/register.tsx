import { createFileRoute, Link, redirect, useNavigate } from '@tanstack/react-router'
import { useMutation } from '@tanstack/react-query'
import * as z from 'zod/mini'
import { RegisterInput } from '@/contracts'
import { api } from '@/api/endpoints'
import { AuthLayout } from '@/components/auth-layout'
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
    <AuthLayout title="Criar conta" subtitle="Bem-vindo(a)! Preencha os dados abaixo para começar a colecionar.">
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        {form.errors._form && (
          <p id={form.formErrorId} tabIndex={-1} role="alert" className="rounded-[var(--radius-sm)] bg-danger/15 p-3 text-sm text-danger">
            {form.errors._form}
          </p>
        )}
        <Field id={form.fieldId('name')} label="Nome" error={form.errors.name}>
          {(a) => <Input {...a} {...form.bind('name')} autoComplete="name" placeholder="Seu nome" />}
        </Field>
        <Field id={form.fieldId('username')} label="Nome de usuário" error={form.errors.username} hint="Letras minúsculas, números e _ (3 a 24).">
          {(a) => <Input {...a} {...form.bind('username')} autoComplete="username" placeholder="ex.: ana_ribeiro" />}
        </Field>
        <Field id={form.fieldId('email')} label="E-mail" error={form.errors.email}>
          {(a) => <Input {...a} {...form.bind('email')} type="email" autoComplete="email" placeholder="voce@exemplo.com" />}
        </Field>
        <Field id={form.fieldId('password')} label="Senha" error={form.errors.password} hint="Mínimo de 8 caracteres, com letra e número.">
          {(a) => <Input {...a} {...form.bind('password')} type="password" autoComplete="new-password" placeholder="Crie uma senha" />}
        </Field>
        <Button type="submit" className="w-full" loading={register.isPending}>
          Criar conta
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-muted">
        Já tem conta?{' '}
        <Link to="/login" search={{ redirect: search.redirect, reason: undefined }} className="font-semibold text-[#c9a3ff] hover:underline">
          Entrar
        </Link>
      </p>
    </AuthLayout>
  )
}
