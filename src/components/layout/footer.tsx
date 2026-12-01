import { Link } from '@tanstack/react-router'
import { useMutation } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { useState } from 'react'
import { CATEGORY_LABEL, NewsletterInput, type Category } from '@/contracts'
import { isApiError } from '@/api/client'
import { api } from '@/api/endpoints'
import { CONTACT_EMAIL, CONTACT_PHONE, mailto } from '@/lib/contact'

const FEATURES = [
  { mark: 'W', title: 'Segurança da carteira', text: 'Proteja sua carteira e colecione arte digital verificada com confiança.' },
  { mark: 'C', title: 'Criadores em destaque', text: 'Conheça artistas, estúdios e comunidades que moldam a cultura digital na rede.' },
  { mark: 'D', title: 'Alertas de lançamentos', text: 'Receba calendários de cunhagem, novidades de listas de acesso e análises do mercado.' },
]

const COLLECTIONS: Category[] = ['art', 'photography', 'music', 'video', 'utility']

/** Seções do guia (`/learn#…`) que respondem a cada item da coluna de ajuda. */
const HELP = [
  { label: 'Central de ajuda', hash: 'ajuda' },
  { label: 'Como comprar NFTs', hash: 'comprar' },
  { label: 'Carteira e segurança', hash: 'carteira' },
  { label: 'Política do mercado', hash: 'politica' },
]

/** Rotas privadas (`/_auth`): sem sessão, o guard leva ao login e volta para o destino. */
const ACCOUNT = ['Minha coleção', 'Atividade']

const SHARE_TEXT = 'Kurio: mercado de NFTs'

/** Facebook, X e LinkedIn abrem o diálogo de compartilhamento com o endereço do site; Instagram e YouTube não têm um, então abrem a plataforma. */
function socialLinks(siteUrl: string) {
  const url = encodeURIComponent(siteUrl)
  return [
    { mark: 'f', name: 'Compartilhar no Facebook', href: `https://www.facebook.com/sharer/sharer.php?u=${url}` },
    { mark: 'ig', name: 'Abrir o Instagram', href: 'https://www.instagram.com/' },
    { mark: 'tw', name: 'Compartilhar no X', href: `https://x.com/intent/post?url=${url}&text=${encodeURIComponent(SHARE_TEXT)}` },
    { mark: 'in', name: 'Compartilhar no LinkedIn', href: `https://www.linkedin.com/sharing/share-offsite/?url=${url}` },
    { mark: 'yt', name: 'Abrir o YouTube', href: 'https://www.youtube.com/' },
  ]
}

/**
 * Newsletter: `POST /newsletter` registra o endereço no servidor simulado (nenhum e-mail é enviado).
 * Validação no envio com o schema do contrato; erro por campo da API cai no mesmo lugar.
 */
function NewsletterForm() {
  const [email, setEmail] = useState('')
  const [fieldError, setFieldError] = useState<string | null>(null)
  const subscribe = useMutation({ mutationFn: api.newsletter.subscribe })

  const apiFieldError = isApiError(subscribe.error) ? subscribe.error.fields.email : undefined
  const invalid = fieldError ?? apiFieldError ?? null
  const failed = subscribe.isError && !apiFieldError

  const submit = (e?: React.FormEvent) => {
    e?.preventDefault()
    if (subscribe.isPending) return
    const value = email.trim()
    const parsed = NewsletterInput.safeParse({ email: value })
    if (!parsed.success) {
      subscribe.reset()
      setFieldError(value ? (parsed.error.issues[0]?.message ?? 'E-mail inválido') : 'Informe seu e-mail')
      document.getElementById('newsletter-email')?.focus()
      return
    }
    setFieldError(null)
    subscribe.mutate(parsed.data, { onSuccess: () => setEmail('') })
  }

  return (
    <form className="pl-4" onSubmit={submit} noValidate data-testid="newsletter-form">
      <p className="text-lg font-bold leading-4 max-xl:leading-6">Antecipe-se ao próximo lançamento</p>
      <div className="mt-5 flex">
        <label htmlFor="newsletter-email" className="sr-only">
          Endereço para a newsletter
        </label>
        <input
          id="newsletter-email"
          type="email"
          inputMode="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value)
            if (fieldError) setFieldError(null)
            if (subscribe.isError || subscribe.isSuccess) subscribe.reset()
          }}
          placeholder="digite seu e-mail..."
          autoComplete="email"
          aria-invalid={!!invalid}
          aria-describedby="newsletter-status newsletter-hint"
          className="h-10 min-w-0 flex-1 text-ellipsis border border-transparent bg-surface-2 px-3 text-sm text-foreground placeholder:text-secondary aria-[invalid=true]:border-danger"
        />
        <button
          type="submit"
          aria-busy={subscribe.isPending || undefined}
          aria-disabled={subscribe.isPending || undefined}
          className="inline-flex h-10 min-w-[88px] items-center justify-center gap-2 rounded-r-[var(--radius-md)] bg-primary px-4 text-lg font-bold text-primary-foreground transition-colors hover:bg-primary-strong aria-disabled:opacity-70"
        >
          {subscribe.isPending ? (
            <>
              <Loader2 className="size-5 animate-spin" aria-hidden />
              <span className="sr-only">Enviando…</span>
            </>
          ) : (
            'Enviar'
          )}
        </button>
      </div>
      {/* Região sempre presente: validação, sucesso e falha são anunciados por leitores de tela. */}
      <div id="newsletter-status" aria-live="polite" className="text-[13px] leading-[22px]" data-testid="newsletter-status">
        {invalid ? (
          <p className="mt-2 text-danger">
            <span aria-hidden>⚠ </span>
            {invalid}
          </p>
        ) : failed ? (
          <p className="mt-2 text-danger">
            <span aria-hidden>⚠ </span>
            Não foi possível registrar a inscrição: {subscribe.error.message}{' '}
            <button type="button" onClick={() => submit()} className="font-bold text-accent underline underline-offset-4 hover:no-underline">
              Tentar de novo
            </button>
          </p>
        ) : subscribe.isSuccess ? (
          <p className="mt-2 text-foreground">
            Inscrição registrada para <strong className="break-all">{subscribe.data.email}</strong> no ambiente simulado. Nenhum e-mail real é enviado.
          </p>
        ) : null}
      </div>
      <p id="newsletter-hint" className="mt-4 text-[13px] leading-[22px] text-muted">
        Receba lançamentos selecionados, histórias de criadores e novidades do mercado.
      </p>
    </form>
  )
}

/** Rodapé do desktop (instância "Footer" do layout). No mobile o layout usa a barra inferior. */
export function Footer() {
  return (
    <footer className="mx-auto mt-24 hidden w-full max-w-[1248px] px-6 pb-6 lg:block min-[1248px]:max-w-[1200px] min-[1248px]:px-0">
      <div className="bg-surface">
        <div className="grid grid-cols-[repeat(3,minmax(0,1fr))_minmax(0,1.25fr)] px-8 py-8">
          {FEATURES.map((f) => (
            <div key={f.mark} className="border-r border-primary px-4 first:pl-4">
              <span className="grid size-[74px] place-items-center rounded-full bg-primary text-xl font-bold text-primary-foreground" aria-hidden>
                {f.mark}
              </span>
              <p className="mt-4 text-lg font-bold leading-6">{f.title}</p>
              <p className="mt-2 max-w-[22ch] text-sm leading-[22px] text-muted">{f.text}</p>
            </div>
          ))}
          <NewsletterForm />
        </div>

        <div className="grid grid-cols-4 items-center gap-6 bg-surface-2 px-8 py-6 text-sm">
          <p className="text-xs font-bold tracking-[0.1em]">KURIO</p>
          <p className="leading-[22px]">Feito para colecionadores, criadores e cultura</p>
          <p>
            <a href={mailto()} className="hover:text-accent">
              {CONTACT_EMAIL}
            </a>
          </p>
          <p>
            <a href={CONTACT_PHONE.href} className="hover:text-accent">
              {CONTACT_PHONE.label}
            </a>
          </p>
        </div>

        <div className="grid grid-cols-4 gap-6 px-8 pb-10 pt-8 text-sm">
          <nav aria-label="Meu perfil">
            <p className="text-lg font-bold">Meu perfil</p>
            <ul className="mt-2 space-y-0 leading-[30px]">
              <li>
                <Link to="/account/profile" className="hover:text-accent">
                  Meu perfil
                </Link>
              </li>
              {ACCOUNT.map((label) => (
                <li key={label}>
                  <Link to="/account/activity" className="hover:text-accent">
                    {label}
                  </Link>
                </li>
              ))}
              <li>
                <Link to="/creators" className="hover:text-accent">
                  Estúdio do criador
                </Link>
              </li>
              <li>
                <Link to="/account/watchlist" className="hover:text-accent">
                  Lista de interesse
                </Link>
              </li>
            </ul>
          </nav>
          <nav aria-label="Central de ajuda">
            <p className="text-lg font-bold">Central de ajuda</p>
            <ul className="mt-2 leading-[30px]">
              {HELP.map((h) => (
                <li key={h.hash}>
                  <Link to="/learn" hash={h.hash} className="hover:text-accent">
                    {h.label}
                  </Link>
                </li>
              ))}
              <li>
                <a href={mailto('Denúncia de item na Kurio')} className="hover:text-accent">
                  Denunciar item
                </a>
              </li>
            </ul>
          </nav>
          <nav aria-label="Coleções">
            <p className="text-lg font-bold">Coleções</p>
            <ul className="mt-2 leading-[30px]">
              {COLLECTIONS.map((c) => (
                <li key={c}>
                  <Link to="/" search={{ category: [c] }} hash="catalogo" className="hover:text-accent">
                    {CATEGORY_LABEL[c]}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <div>
            <p className="text-lg font-bold">Redes sociais</p>
            <ul className="mt-3 flex gap-2" aria-label="Redes sociais">
              {socialLinks(window.location.origin).map((s) => (
                <li key={s.mark}>
                  <a
                    href={s.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${s.name} (abre em nova aba)`}
                    title={s.name}
                    className="grid size-8 place-items-center rounded-[var(--radius-md)] border border-primary text-xs font-bold text-accent transition-colors hover:bg-primary/15"
                  >
                    <span aria-hidden>{s.mark}</span>
                  </a>
                </li>
              ))}
            </ul>
            <p className="mt-6 text-lg font-bold">Carteiras compatíveis</p>
            <p className="mt-2 inline-block rounded-[var(--radius-md)] border border-line bg-surface-2 px-2.5 py-1.5 text-[9px] font-bold tracking-[0.02em] text-accent">METAMASK · WALLETCONNECT · COINBASE</p>
          </div>
        </div>
      </div>
      <p className="pt-6 text-center text-sm">© 2026 Kurio. Propriedade digital para todos.</p>
    </footer>
  )
}
