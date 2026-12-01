import { useMutation } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { PasswordResetInput } from '@/contracts'
import { api } from '@/api/endpoints'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Alert } from '@/components/ui/misc'
import { useZodForm } from '@/lib/form'
import { authInput } from './styles'

/** Contas fictícias do seed, as mesmas documentadas no README ("Credenciais fictícias"). */
const DEMO_ACCOUNTS = [
  { name: 'Ana Ribeiro', email: 'ana@nftmarket.test', password: 'Senha123' },
  { name: 'Bruno Costa', email: 'bruno@nftmarket.test', password: 'Senha123' },
  { name: 'Arthur Calorio', email: 'arthurcalorio@gmail.com', password: 'Senha123' },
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
          Pedido registrado. Se existir uma conta com o e-mail <strong className="[overflow-wrap:anywhere]">{sentTo}</strong>, ela receberia as instruções para criar uma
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
                {/* E-mail e senha em linhas próprias: lado a lado não cabem e quebravam no meio da palavra. */}
                <p className="text-muted [overflow-wrap:anywhere]">
                  <span className="block">{account.email}</span>
                  <span className="sr-only"> · </span>
                  <span className="block">senha {account.password}</span>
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
