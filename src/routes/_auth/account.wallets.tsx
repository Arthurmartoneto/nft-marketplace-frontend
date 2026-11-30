import { createFileRoute, Link } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import * as z from 'zod/mini'
import { NETWORK_LABEL, Network, WALLET_PROVIDER_LABEL, WalletInput, WalletProvider, type Wallet, type WalletRole } from '@/contracts'
import { api } from '@/api/endpoints'
import { keys, q } from '@/api/queries'
import { AccountNav } from '@/components/account-nav'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Input, NativeSelect } from '@/components/ui/input'
import { Alert, Badge, Checkbox, Skeleton } from '@/components/ui/misc'
import { announce } from '@/lib/announcer'
import { useZodForm } from '@/lib/form'
import { useSession } from '@/session/session'

export const Route = createFileRoute('/_auth/account/wallets')({
  validateSearch: z.object({ returnTo: z.catch(z.optional(z.enum(['/checkout'])), undefined) }),
  component: WalletsPage,
})

const ROLE_LABEL: Record<WalletRole, string> = { primary: 'Carteira principal', secondary: 'Carteira secundária' }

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
    <div className="mx-auto max-w-4xl px-5 py-10">
      <h1 className="mb-6 text-4xl font-semibold">Minha conta</h1>
      <AccountNav />
      {returnTo && wallets.data?.items.length ? (
        <Alert tone="success" title="Carteira pronta" className="mb-6" action={<Button size="sm" asChild><Link to="/checkout">Voltar ao pagamento</Link></Button>} />
      ) : null}
      {wallets.isPending ? (
        <div className="grid gap-5 sm:grid-cols-2" aria-busy="true" aria-label="Carregando carteiras">
          <Skeleton className="h-48 rounded-[var(--radius-lg)]" />
          <Skeleton className="h-48 rounded-[var(--radius-lg)]" />
        </div>
      ) : wallets.isError ? (
        <Alert tone="error" live title="Não foi possível carregar as carteiras" action={<Button size="sm" onClick={() => wallets.refetch()}>Tentar de novo</Button>}>
          {wallets.error.message}
        </Alert>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2">
          {(['primary', 'secondary'] as const).map((role) => {
            const w = wallets.data.items.find((x) => x.role === role) ?? null
            return (
              <section key={role} aria-labelledby={`wallet-${role}`} className="flex flex-col gap-4 rounded-[var(--radius-lg)] bg-surface p-6" data-testid={`wallet-${role}`}>
                <h2 id={`wallet-${role}`} className="text-xl font-semibold">
                  {ROLE_LABEL[role]}
                </h2>
                {w ? (
                  <>
                    <dl className="space-y-2 text-sm">
                      <div>
                        <dt className="text-muted">Nome</dt>
                        <dd className="font-semibold">{w.label}</dd>
                      </div>
                      <div>
                        <dt className="text-muted">Provedor</dt>
                        <dd>{WALLET_PROVIDER_LABEL[w.provider]}</dd>
                      </div>
                      <div>
                        <dt className="text-muted">Endereço</dt>
                        <dd className="break-all font-mono">{w.address}</dd>
                      </div>
                      <div>
                        <dt className="text-muted">Redes</dt>
                        <dd className="mt-1 flex flex-wrap gap-2">
                          {w.networks.map((n) => (
                            <Badge key={n}>{NETWORK_LABEL[n]}</Badge>
                          ))}
                        </dd>
                      </div>
                    </dl>
                    <Button variant="outline" className="mt-auto" onClick={(e) => edit(e, role, w)}>
                      <Pencil aria-hidden /> Editar
                    </Button>
                  </>
                ) : (
                  <>
                    <p className="text-muted">Nenhuma carteira cadastrada.</p>
                    <Button className="mt-auto" onClick={(e) => edit(e, role, null)}>
                      <Plus aria-hidden /> Cadastrar
                    </Button>
                  </>
                )}
              </section>
            )
          })}
        </div>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        {editing && (
          <DialogContent title={`${editing.wallet ? 'Editar' : 'Cadastrar'} ${ROLE_LABEL[editing.role].toLowerCase()}`} returnFocusTo={editing.trigger}>
            <WalletForm userId={user.id} role={editing.role} wallet={editing.wallet} onDone={() => setOpen(false)} key={`${editing.role}-${editing.wallet?.id ?? 'new'}-${String(open)}`} />
          </DialogContent>
        )}
      </Dialog>
    </div>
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
        <p id={form.formErrorId} tabIndex={-1} role="alert" className="rounded-[var(--radius-sm)] bg-danger/15 p-3 text-sm text-danger">
          {form.errors._form}
        </p>
      )}
      <Field id={form.fieldId('label')} label="Nome da carteira" error={form.errors.label}>
        {(a) => <Input {...a} {...form.bind('label')} placeholder="Ex.: Carteira principal" />}
      </Field>
      <Field id={form.fieldId('provider')} label="Provedor" error={form.errors.provider}>
        {(a) => (
          <NativeSelect {...a} value={form.values.provider} onChange={(e) => form.set('provider', e.target.value as WalletProvider)}>
            {WalletProvider.options.map((p) => (
              <option key={p} value={p}>
                {WALLET_PROVIDER_LABEL[p]}
              </option>
            ))}
          </NativeSelect>
        )}
      </Field>
      <Field id={form.fieldId('address')} label="Endereço" error={form.errors.address} hint="0x seguido de 40 caracteres hexadecimais.">
        {(a) => <Input {...a} {...form.bind('address')} className="font-mono text-sm" spellCheck={false} autoComplete="off" placeholder="0x…" />}
      </Field>
      <fieldset aria-describedby={form.errors.networks ? 'wallet-networks-error' : undefined}>
        <legend className="mb-3 text-sm font-semibold">Redes habilitadas</legend>
        <div className="flex flex-wrap gap-5">
          {Network.options.map((n) => (
            <div key={n} className="flex items-center gap-2">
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
      <div className="flex justify-end gap-3">
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit" loading={save.isPending}>
          Salvar
        </Button>
      </div>
    </form>
  )
}
