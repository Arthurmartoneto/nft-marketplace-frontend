import { createFileRoute } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Camera } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { PasswordInput, ProfileInput, type Session, type User } from '@/contracts'
import { isApiError } from '@/api/client'
import { api } from '@/api/endpoints'
import { keys, q } from '@/api/queries'
import { AccountNav } from '@/components/account-nav'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input, Textarea } from '@/components/ui/input'
import { Alert, Skeleton } from '@/components/ui/misc'
import { announce } from '@/lib/announcer'
import { useZodForm } from '@/lib/form'
import { useSession } from '@/session/session'

export const Route = createFileRoute('/_auth/account/profile')({ component: ProfilePage })

function ProfilePage() {
  const { user } = useSession()
  const profile = useQuery({ ...q.profile(user?.id ?? '_'), enabled: !!user })
  if (!user) return null
  return (
    <div className="mx-auto max-w-4xl px-5 py-10">
      <h1 className="mb-6 text-4xl font-semibold">Minha conta</h1>
      <AccountNav />
      {profile.isPending ? (
        <div className="space-y-4" aria-busy="true" aria-label="Carregando perfil">
          <Skeleton className="size-28 rounded-full" />
          <Skeleton className="h-64" />
        </div>
      ) : profile.isError ? (
        <Alert tone="error" live title="Não foi possível carregar o perfil" action={<Button size="sm" onClick={() => profile.refetch()}>Tentar de novo</Button>}>
          {profile.error.message}
        </Alert>
      ) : (
        <div className="space-y-8">
          <AvatarSection user={profile.data} />
          <ProfileForm user={profile.data} />
          <PasswordForm />
        </div>
      )}
    </div>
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

function AvatarSection({ user }: { user: User }) {
  const sync = useSyncUser()
  const inputRef = useRef<HTMLInputElement>(null)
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
  const initials = user.name
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
  return (
    <section aria-labelledby="avatar-title" className="flex flex-col items-start gap-5 rounded-[var(--radius-lg)] bg-surface p-6 sm:flex-row sm:items-center">
      <h2 id="avatar-title" className="sr-only">
        Avatar
      </h2>
      {user.avatarUrl ? (
        <img src={user.avatarUrl} alt={`Avatar de ${user.name}`} className="size-28 rounded-full object-cover" data-testid="avatar-image" />
      ) : (
        <div className="grid size-28 place-items-center rounded-full bg-primary font-mono text-3xl font-bold" aria-label={`Sem avatar. Iniciais ${initials}`} role="img">
          {initials}
        </div>
      )}
      <div className="space-y-2">
        <p className="font-semibold">{user.name}</p>
        <p className="font-mono text-sm text-muted">@{user.username}</p>
        <input
          ref={inputRef}
          id="avatar-input"
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          className="sr-only"
          aria-describedby="avatar-hint avatar-error"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) upload.mutate(file)
            e.target.value = ''
          }}
        />
        <Button variant="outline" size="sm" onClick={() => inputRef.current?.click()} loading={upload.isPending}>
          <Camera aria-hidden /> Trocar avatar
        </Button>
        <p id="avatar-hint" className="text-xs text-muted">
          PNG, JPG, WEBP ou GIF, até 2 MB.
        </p>
        {error && (
          <p id="avatar-error" className="text-sm text-danger" role="alert">
            {error}
          </p>
        )}
      </div>
    </section>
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
    <section aria-labelledby="profile-title" className="rounded-[var(--radius-lg)] bg-surface p-6">
      <h2 id="profile-title" className="mb-5 text-2xl font-semibold">
        Dados do perfil
      </h2>
      <form onSubmit={onSubmit} noValidate className="grid gap-5 sm:grid-cols-2">
        {form.errors._form && (
          <p id={form.formErrorId} tabIndex={-1} role="alert" className="rounded-[var(--radius-sm)] bg-danger/15 p-3 text-sm text-danger sm:col-span-2">
            {form.errors._form}
          </p>
        )}
        <Field id={form.fieldId('name')} label="Nome" error={form.errors.name}>
          {(a) => <Input {...a} {...form.bind('name')} autoComplete="name" />}
        </Field>
        <Field id={form.fieldId('username')} label="Nome de usuário" error={form.errors.username}>
          {(a) => <Input {...a} {...form.bind('username')} autoComplete="username" />}
        </Field>
        <Field id={form.fieldId('email')} label="E-mail" error={form.errors.email} className="sm:col-span-2">
          {(a) => <Input {...a} {...form.bind('email')} type="email" autoComplete="email" />}
        </Field>
        <Field id={form.fieldId('bio')} label="Bio" error={form.errors.bio} hint="Até 280 caracteres." className="sm:col-span-2">
          {(a) => <Textarea {...a} {...form.bind('bio')} />}
        </Field>
        <div className="flex items-center gap-4 sm:col-span-2">
          <Button type="submit" loading={save.isPending}>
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
    <section aria-labelledby="password-title" className="rounded-[var(--radius-lg)] bg-surface p-6">
      <h2 id="password-title" className="mb-5 text-2xl font-semibold">
        Alterar senha
      </h2>
      <form onSubmit={onSubmit} noValidate className="grid gap-5 sm:grid-cols-2">
        {form.errors._form && !form.errors.currentPassword && !form.errors.newPassword && (
          <p id={form.formErrorId} tabIndex={-1} role="alert" className="rounded-[var(--radius-sm)] bg-danger/15 p-3 text-sm text-danger sm:col-span-2">
            {form.errors._form}
          </p>
        )}
        <Field id={form.fieldId('currentPassword')} label="Senha atual" error={form.errors.currentPassword}>
          {(a) => <Input {...a} {...form.bind('currentPassword')} type="password" autoComplete="current-password" />}
        </Field>
        <Field id={form.fieldId('newPassword')} label="Nova senha" error={form.errors.newPassword} hint="Mínimo de 8 caracteres, com letra e número.">
          {(a) => <Input {...a} {...form.bind('newPassword')} type="password" autoComplete="new-password" />}
        </Field>
        <div className="sm:col-span-2">
          <Button type="submit" loading={change.isPending}>
            Alterar senha
          </Button>
        </div>
      </form>
    </section>
  )
}
