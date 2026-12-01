import { createFileRoute, Link } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import * as z from 'zod/mini'
import { NETWORK_LABEL, Network, WALLET_PROVIDER_LABEL, WalletInput, WalletProvider, type Wallet, type WalletRole } from '@/contracts'
import { api } from '@/api/endpoints'
import { keys, q } from '@/api/queries'
import { AccountShell } from '@/components/account-nav'
import { accountButton, accountInput, formError, requiredField, sectionTitle } from '@/components/account/styles'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Input, NativeSelect } from '@/components/ui/input'
import { Alert, Badge, Checkbox, Skeleton } from '@/components/ui/misc'
import { announce } from '@/lib/announcer'
import { useZodForm } from '@/lib/form'
import { cn } from '@/lib/utils'
import { useSession } from '@/session/session'

export const Route = createFileRoute('/_auth/account/wallets')({
  validateSearch: z.object({ returnTo: z.catch(z.optional(z.enum(['/checkout'])), undefined) }),
  component: WalletsPage,
})

const ROLE_LABEL: Record<WalletRole, string> = { primary: 'Carteira principal', secondary: 'Carteira secundária' }

/** Dados da carteira salva, exibidos na linguagem dos campos do Figma (somente leitura). */
const readLabel = 'mb-2 text-[15px] tracking-wide'
const readBox = 'flex min-h-12 items-center rounded-xl border border-border px-4 text-[15px] lg:min-h-10 lg:rounded-[var(--radius-sm)] lg:px-3 lg:text-sm'
/** O select mantém o próprio padding à direita (seta): só ajusta altura, raio e recuo esquerdo. */
const selectCls = 'h-12 rounded-xl pl-4 text-[15px] lg:h-10 lg:rounded-[var(--radius-sm)] lg:pl-3 lg:text-sm'

function WalletsPage() {
  const { user } = useSession()
  const { returnTo } = Route.useSearch()
  const wallets = useQuery({ ...q.wallets(user?.id ?? '_'), enabled: !!user })
  const [editing, setEditing] = useState<{ role: WalletRole; wallet: Wallet | null; trigger: HTMLElement } | null>(null)
  const [open, setOpen] = useState(false)
  const edit = (e: React.MouseEvent<HTMLButtonElement>, role: WalletRole, wallet: Wallet | null) => {
    setEditing({ role, wallet, trigger: e.currentTarget })
    setOpen(true)
  }

  if (!user) return null
  return (
    <AccountShell title="Carteiras">
      {returnTo && wallets.data?.items.length ? (
        <Alert tone="success" title="Carteira pronta" className="mb-6" action={<Button size="sm" asChild><Link to="/checkout">Voltar ao pagamento</Link></Button>} />
      ) : null}
      {wallets.isPending ? (
        <div className="space-y-10" aria-busy="true" aria-label="Carregando carteiras">
          <Skeleton className="h-48" />
          <Skeleton className="h-24" />
        </div>
      ) : wallets.isError ? (
        <Alert tone="error" live title="Não foi possível carregar as carteiras" action={<Button size="sm" onClick={() => wallets.refetch()}>Tentar de novo</Button>}>
          {wallets.error.message}
        </Alert>
      ) : (
        <div className="space-y-10">
          {(['primary', 'secondary'] as const).map((role) => {
            const w = wallets.data.items.find((x) => x.role === role) ?? null
            return (
              <section key={role} aria-labelledby={`wallet-${role}`} data-testid={`wallet-${role}`}>
                <div className="flex items-start justify-between gap-4">
                  <h2 id={`wallet-${role}`} className={cn(sectionTitle, 'min-w-0')}>
                    {ROLE_LABEL[role]}
                  </h2>
                  {/* px-0: o tamanho padrão do botão recolocava 24 px laterais e o link não encostava na margem direita. */}
                  <Button variant="link" className="-my-2.5 min-h-11 shrink-0 px-0 text-base tracking-wide" onClick={(e) => edit(e, role, w)}>
                    {w ? 'Editar' : 'Cadastrar'}
                    <span className="sr-only"> {ROLE_LABEL[role].toLowerCase()}</span>
                  </Button>
                </div>
                {/* Fora da linha do título: ao lado do link, no mobile, o texto quebrava em quatro linhas estreitas. */}
                {role === 'primary' && (
                  <p className="mt-1 text-[13px] tracking-wide text-muted">Estas carteiras ficam disponíveis no pagamento e para receber NFTs comprados.</p>
                )}
                {w ? (
                  <dl className="mt-5 grid gap-x-7 gap-y-5 lg:grid-cols-2">
                    <div>
                      <dt className={readLabel}>Nome da carteira</dt>
                      <dd className={readBox}>{w.label}</dd>
                    </div>
                    <div>
                      <dt className={readLabel}>Tipo de carteira</dt>
                      <dd className={readBox}>{WALLET_PROVIDER_LABEL[w.provider]}</dd>
                    </div>
                    <div>
                      <dt className={readLabel}>Endereço da carteira</dt>
                      <dd className={cn(readBox, 'break-all py-2')}>{w.address}</dd>
                    </div>
                    <div>
                      <dt className={readLabel}>Redes</dt>
                      <dd className="flex min-h-12 flex-wrap items-center gap-2 lg:min-h-10">
                        {w.networks.map((n) => (
                          <Badge key={n}>{NETWORK_LABEL[n]}</Badge>
                        ))}
                      </dd>
                    </div>
                  </dl>
                ) : (
                  <p className="mt-3 text-sm tracking-wide text-muted">Nenhuma carteira cadastrada.</p>
                )}
              </section>
            )
          })}
        </div>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        {editing && (
          <DialogContent
            title={`${editing.wallet ? 'Editar' : 'Cadastrar'} ${ROLE_LABEL[editing.role].toLowerCase()}`}
            returnFocusTo={editing.trigger}
            className="border-b-[10px] border-primary"
          >
            <WalletForm userId={user.id} role={editing.role} wallet={editing.wallet} onDone={() => setOpen(false)} key={`${editing.role}-${editing.wallet?.id ?? 'new'}-${String(open)}`} />
          </DialogContent>
        )}
      </Dialog>
    </AccountShell>
  )
}

function WalletForm({ userId, role, wallet, onDone }: { userId: string; role: WalletRole; wallet: Wallet | null; onDone: () => void }) {
  const qc = useQueryClient()
  const form = useZodForm(
    WalletInput,
    wallet
      ? { role, label: wallet.label, provider: wallet.provider, address: wallet.address, networks: wallet.networks }
      : { role, label: '', provider: 'metamask', address: '', networks: ['ethereum'] },
    'wallet',
  )
  const save = useMutation({
    mutationFn: (input: WalletInput) => (wallet ? api.wallets.update(wallet.id, input) : api.wallets.create(input)),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.wallets(userId) }),
  })

  const onSubmit = form.submit(async (data) => {
    await save.mutateAsync(data)
    announce(wallet ? 'Carteira atualizada.' : 'Carteira cadastrada.', 'success')
    onDone()
  })

  const networks = (form.values.networks ?? []) as Network[]
  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      {form.errors._form && (
        <p id={form.formErrorId} tabIndex={-1} role="alert" className={formError}>
          {form.errors._form}
        </p>
      )}
      <Field id={form.fieldId('label')} label="Nome da carteira" error={form.errors.label} className={requiredField}>
        {(a) => <Input {...a} {...form.bind('label')} placeholder="Ex.: Carteira principal" aria-required="true" className={accountInput} />}
      </Field>
      <Field id={form.fieldId('provider')} label="Tipo de carteira" error={form.errors.provider} className={requiredField}>
        {(a) => (
          <NativeSelect {...a} value={form.values.provider} aria-required="true" className={selectCls} onChange={(e) => form.set('provider', e.target.value as WalletProvider)}>
            {WalletProvider.options.map((p) => (
              <option key={p} value={p}>
                {WALLET_PROVIDER_LABEL[p]}
              </option>
            ))}
          </NativeSelect>
        )}
      </Field>
      <Field id={form.fieldId('address')} label="Endereço" error={form.errors.address} hint="0x seguido de 40 caracteres hexadecimais." className={requiredField}>
        {(a) => (
          <div className="space-y-2">
            <Input {...a} {...form.bind('address')} spellCheck={false} autoComplete="off" placeholder="Endereço 0x da carteira" aria-required="true" className={accountInput} />
            {/* A carteira é simulada: quem não tem um endereço à mão gera um válido com um toque. */}
            <Button
              type="button"
              variant="link"
              className="min-h-11 text-sm lg:min-h-0"
              onClick={() => form.set('address', '0x' + Array.from(crypto.getRandomValues(new Uint8Array(20)), (b) => b.toString(16).padStart(2, '0')).join(''))}
            >
              Gerar endereço de teste
            </Button>
          </div>
        )}
      </Field>
      <fieldset aria-describedby={form.errors.networks ? 'wallet-networks-error' : undefined}>
        <legend className="mb-1 text-[15px] tracking-wide">
          Redes habilitadas
          <span className="ml-1 text-accent" aria-hidden>
            *
          </span>
        </legend>
        <div className="flex flex-wrap gap-x-5">
          {Network.options.map((n) => (
            <div key={n} className="flex min-h-11 items-center gap-2">
              <Checkbox
                id={`wallet-net-${n}`}
                checked={networks.includes(n)}
                onCheckedChange={(v) => form.set('networks', v === true ? [...networks, n] : networks.filter((x) => x !== n))}
              />
              <label htmlFor={`wallet-net-${n}`} className="text-sm">
                {NETWORK_LABEL[n]}
              </label>
            </div>
          ))}
        </div>
        {form.errors.networks && (
          <p id="wallet-networks-error" className="mt-2 text-sm text-danger">
            ⚠ {form.errors.networks}
          </p>
        )}
      </fieldset>
      <div className="flex flex-col-reverse gap-3 pt-1 lg:flex-row lg:justify-end">
        <Button type="button" variant="ghost" className="h-12 rounded-xl lg:h-10 lg:rounded-[var(--radius-md)]" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit" className={accountButton} loading={save.isPending}>
          Salvar carteira
        </Button>
      </div>
    </form>
  )
}
