import { createFileRoute } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Image as ImageIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { PasswordInput, ProfileInput, type Session, type User } from '@/contracts'
import { isApiError } from '@/api/client'
import { api } from '@/api/endpoints'
import { keys, q } from '@/api/queries'
import { AccountShell } from '@/components/account-nav'
import { accountButton, accountField, accountInput, formError, requiredField, sectionTitle } from '@/components/account/styles'
import { PasswordInput as PasswordField } from '@/components/auth/password-input'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input, Textarea } from '@/components/ui/input'
import { Alert, Skeleton } from '@/components/ui/misc'
import { announce } from '@/lib/announcer'
import { useZodForm } from '@/lib/form'
import { cn } from '@/lib/utils'
import { useSession } from '@/session/session'

export const Route = createFileRoute('/_auth/account/profile')({ component: ProfilePage })

function ProfilePage() {
  const { user } = useSession()
  const profile = useQuery({ ...q.profile(user?.id ?? '_'), enabled: !!user })
  if (!user) return null
  return (
    <AccountShell title="Meu perfil">
      {profile.isPending ? (
        <div className="space-y-5" aria-busy="true" aria-label="Carregando perfil">
          <Skeleton className="h-6 w-56" />
          <div className="grid gap-x-7 gap-y-5 lg:grid-cols-2">
            <Skeleton className="h-[72px]" />
            <Skeleton className="h-[72px]" />
            <Skeleton className="h-[72px]" />
            <Skeleton className="h-[72px]" />
          </div>
          <Skeleton className="h-40" />
        </div>
      ) : profile.isError ? (
        <Alert tone="error" live title="Não foi possível carregar o perfil" action={<Button size="sm" onClick={() => profile.refetch()}>Tentar de novo</Button>}>
          {profile.error.message}
        </Alert>
      ) : (
        <div className="space-y-10">
          <ProfileForm user={profile.data} />
          <PasswordForm />
        </div>
      )}
    </AccountShell>
  )
}

function useSyncUser() {
  const qc = useQueryClient()
  return (u: User) => {
    qc.setQueryData(keys.profile(u.id), u)
    qc.setQueryData<Session | null>(keys.session, (s) => (s ? { ...s, user: u } : s))
  }
}

/** Reduz para 256 px (PNG/JPEG) antes do upload. GIF/WebP vão como estão. */
async function resizeImage(file: File): Promise<Blob> {
  if (!/^image\/(png|jpeg)$/.test(file.type)) return file
  const bitmap = await createImageBitmap(file).catch(() => null)
  if (!bitmap) return file
  const size = 256
  const scale = Math.min(1, size / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b ?? file), file.type, 0.9))
}

/** Bloco "Avatar" do Figma: miniatura redonda, "Alterar" (upload) e "Remover" (`DELETE /me/avatar`). */
function AvatarBlock({ user }: { user: User }) {
  const sync = useSyncUser()
  const inputRef = useRef<HTMLInputElement>(null)
  const changeRef = useRef<HTMLButtonElement>(null)
  const [error, setError] = useState<string | null>(null)
  const upload = useMutation({
    mutationFn: async (file: File) => api.profile.uploadAvatar(file.size > 2 * 1024 * 1024 ? file : await resizeImage(file), file.name),
    onSuccess: (u) => {
      sync(u)
      setError(null)
      announce('Avatar atualizado.', 'success')
    },
    onError: (e) => setError(isApiError(e) ? (e.fields.avatar ?? e.message) : 'Falha no envio.'),
  })
  const remove = useMutation({
    mutationFn: api.profile.removeAvatar,
    onSuccess: (u) => {
      sync(u)
      setError(null)
      announce('Avatar removido.', 'success')
      // "Remover" fica desabilitado sem avatar: o foco passa para "Alterar" em vez de se perder.
      changeRef.current?.focus()
    },
    onError: (e) => setError(isApiError(e) ? e.message : 'Não foi possível remover o avatar.'),
  })
  return (
    <div role="group" aria-labelledby="avatar-title" className="flex flex-col gap-2">
      <p id="avatar-title" className="text-[15px] tracking-wide">
        Avatar
      </p>
      <div className="flex min-h-12 items-center gap-6 lg:min-h-10">
        {user.avatarUrl ? (
          <img src={user.avatarUrl} alt={`Avatar de ${user.name}`} className="size-[50px] shrink-0 rounded-full border border-border object-cover" data-testid="avatar-image" />
        ) : (
          <div className="grid size-[50px] shrink-0 place-items-center rounded-full border border-border bg-surface-2 text-accent" aria-label="Sem avatar" role="img">
            <ImageIcon className="size-6" aria-hidden />
          </div>
        )}
        <input
          ref={inputRef}
          id="avatar-input"
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          className="sr-only"
          tabIndex={-1}
          aria-label="Arquivo do avatar"
          aria-describedby={error ? 'avatar-hint avatar-error' : 'avatar-hint'}
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) upload.mutate(file)
            e.target.value = ''
          }}
        />
        <Button
          ref={changeRef}
          type="button"
          className="h-11 min-w-[98px] px-5 lg:h-10"
          onClick={() => inputRef.current?.click()}
          loading={upload.isPending}
          disabled={remove.isPending}
        >
          Alterar<span className="sr-only"> avatar</span>
        </Button>
        {/* Só há o que remover quando existe avatar. */}
        <button
          type="button"
          disabled={!user.avatarUrl || remove.isPending || upload.isPending}
          aria-busy={remove.isPending || undefined}
          onClick={() => remove.mutate()}
          className="inline-flex min-h-11 items-center rounded-[var(--radius-sm)] text-sm tracking-wide underline-offset-4 hover:underline disabled:cursor-not-allowed disabled:no-underline disabled:opacity-50"
          data-testid="avatar-remove"
        >
          {remove.isPending ? 'Removendo…' : 'Remover'}
          <span className="sr-only"> avatar</span>
        </button>
      </div>
      <p id="avatar-hint" className="text-xs text-muted">
        PNG, JPG, WEBP ou GIF, até 2 MB.
      </p>
      {error && (
        <p id="avatar-error" className="text-sm text-danger" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

function ProfileForm({ user }: { user: User }) {
  const sync = useSyncUser()
  const form = useZodForm(ProfileInput, { name: user.name, username: user.username, email: user.email, bio: user.bio }, 'profile')
  const save = useMutation({ mutationFn: api.profile.update })
  const [saved, setSaved] = useState(false)
  useEffect(() => {
    if (saved) {
      const t = setTimeout(() => setSaved(false), 4000)
      return () => clearTimeout(t)
    }
  }, [saved])

  const onSubmit = form.submit(async (data) => {
    const u = await save.mutateAsync(data)
    sync(u)
    setSaved(true)
    announce('Perfil atualizado.', 'success')
  })

  return (
    <section aria-labelledby="profile-title">
      <h2 id="profile-title" className={cn(sectionTitle, 'mb-6')}>
        Perfil do colecionador
      </h2>
      <form onSubmit={onSubmit} noValidate className="grid gap-x-7 gap-y-5 lg:grid-cols-2">
        {form.errors._form && (
          <p id={form.formErrorId} tabIndex={-1} role="alert" className={cn(formError, 'lg:col-span-2')}>
            {form.errors._form}
          </p>
        )}
        <Field id={form.fieldId('name')} label="Nome" error={form.errors.name} className={requiredField}>
          {(a) => <Input {...a} {...form.bind('name')} autoComplete="name" aria-required="true" className={accountInput} />}
        </Field>
        <Field id={form.fieldId('username')} label="Nome de usuário" error={form.errors.username} className={requiredField}>
          {(a) => <Input {...a} {...form.bind('username')} autoComplete="username" aria-required="true" className={accountInput} />}
        </Field>
        <Field id={form.fieldId('email')} label="E-mail" error={form.errors.email} className={requiredField}>
          {(a) => <Input {...a} {...form.bind('email')} type="email" autoComplete="email" aria-required="true" className={accountInput} />}
        </Field>
        <AvatarBlock user={user} />
        <Field id={form.fieldId('bio')} label="Bio" error={form.errors.bio} hint="Até 280 caracteres." className={cn(accountField, 'lg:col-span-2')}>
          {(a) => <Textarea {...a} {...form.bind('bio')} className="rounded-xl px-4 text-[15px] lg:rounded-[var(--radius-sm)] lg:px-3 lg:text-sm" />}
        </Field>
        <div className="flex flex-col gap-3 pt-2 lg:col-span-2 lg:flex-row lg:items-center lg:gap-4">
          <Button type="submit" className={accountButton} loading={save.isPending}>
            Salvar alterações
          </Button>
          {saved && <span className="text-sm text-success">✓ Salvo</span>}
        </div>
      </form>
    </section>
  )
}

function PasswordForm() {
  const form = useZodForm(PasswordInput, { currentPassword: '', newPassword: '' }, 'password')
  const change = useMutation({ mutationFn: api.profile.changePassword })
  const onSubmit = form.submit(async (data) => {
    await change.mutateAsync(data)
    form.setValues({ currentPassword: '', newPassword: '' })
    announce('Senha alterada.', 'success')
  })
  return (
    <section aria-labelledby="password-title">
      <h2 id="password-title" className={cn(sectionTitle, 'mb-5')}>
        Alterar senha
      </h2>
      <form onSubmit={onSubmit} noValidate className="grid gap-5 lg:max-w-[calc(50%-14px)]">
        {form.errors._form && !form.errors.currentPassword && !form.errors.newPassword && (
          <p id={form.formErrorId} tabIndex={-1} role="alert" className={formError}>
            {form.errors._form}
          </p>
        )}
        <Field id={form.fieldId('currentPassword')} label="Senha atual" error={form.errors.currentPassword} className={accountField}>
          {(a) => <PasswordField {...a} {...form.bind('currentPassword')} autoComplete="current-password" className={accountInput} />}
        </Field>
        <Field id={form.fieldId('newPassword')} label="Nova senha" error={form.errors.newPassword} hint="Mínimo de 8 caracteres, com letra e número." className={accountField}>
          {(a) => <PasswordField {...a} {...form.bind('newPassword')} autoComplete="new-password" className={accountInput} />}
        </Field>
        <div className="pt-2">
          <Button type="submit" className={accountButton} loading={change.isPending}>
            Alterar senha
          </Button>
        </div>
      </form>
    </section>
  )
}
