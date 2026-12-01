import { Link } from '@tanstack/react-router'
import { CATEGORY_LABEL, type Category } from '@/contracts'
import { announce } from '@/lib/announcer'

const FEATURES = [
  { mark: 'W', title: 'Segurança da carteira', text: 'Proteja sua carteira e colecione arte digital verificada com confiança.' },
  { mark: 'C', title: 'Criadores em destaque', text: 'Conheça artistas, estúdios e comunidades que moldam a cultura digital na rede.' },
  { mark: 'D', title: 'Alertas de lançamentos', text: 'Receba calendários de cunhagem, novidades de listas de acesso e análises do mercado.' },
]

const COLLECTIONS: Category[] = ['art', 'photography', 'music', 'video', 'utility']

/** Itens fora do escopo (ajuda, atividade, redes sociais): texto sem link, para não simular navegação. */
function Unavailable({ children }: { children: React.ReactNode }) {
  return (
    <span className="cursor-not-allowed" aria-disabled="true" title="Indisponível nesta versão">
      {children}
    </span>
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
          <form
            className="pl-4"
            onSubmit={(e) => {
              e.preventDefault()
              announce('A newsletter não faz parte desta versão. Nenhum e-mail foi cadastrado.', 'info')
            }}
          >
            <p className="text-lg font-bold leading-4">Antecipe-se ao próximo lançamento</p>
            <div className="mt-5 flex">
              <label htmlFor="newsletter-email" className="sr-only">
                Endereço para a newsletter (indisponível nesta versão)
              </label>
              <input
                id="newsletter-email"
                type="email"
                placeholder="digite seu e-mail..."
                autoComplete="off"
                className="h-10 min-w-0 flex-1 bg-surface-2 px-3 text-sm text-foreground placeholder:text-secondary"
              />
              <button type="submit" className="h-10 rounded-r-[var(--radius-md)] bg-primary px-4 text-lg font-bold text-primary-foreground transition-colors hover:bg-primary-strong">
                Enviar
              </button>
            </div>
            <p className="mt-4 text-[13px] leading-[22px] text-muted">Receba lançamentos selecionados, histórias de criadores e novidades do mercado.</p>
          </form>
        </div>

        <div className="grid grid-cols-4 items-center gap-6 bg-surface-2 px-8 py-6 text-sm">
          <p className="text-xs font-bold tracking-[0.1em]">KURIO</p>
          <p className="leading-[22px]">Feito para colecionadores, criadores e cultura</p>
          <p>contato@email.com</p>
          <p>+55 11 4002 8922</p>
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
              {['Minha coleção', 'Atividade', 'Estúdio do criador', 'Lista de interesse'].map((t) => (
                <li key={t}>
                  <Unavailable>{t}</Unavailable>
                </li>
              ))}
            </ul>
          </nav>
          <div>
            <p className="text-lg font-bold">Central de ajuda</p>
            <ul className="mt-2 leading-[30px]">
              {['Central de ajuda', 'Como comprar NFTs', 'Carteira e segurança', 'Política do mercado', 'Denunciar item'].map((t) => (
                <li key={t}>
                  <Unavailable>{t}</Unavailable>
                </li>
              ))}
            </ul>
          </div>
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
            <ul className="mt-3 flex gap-2" aria-label="Redes sociais (indisponíveis nesta versão)">
              {['f', 'ig', 'tw', 'in', 'yt'].map((n) => (
                <li key={n} className="grid size-8 cursor-not-allowed place-items-center rounded-[var(--radius-md)] border border-primary text-xs font-bold text-accent" aria-hidden>
                  {n}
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
