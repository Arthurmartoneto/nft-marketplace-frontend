import { createFileRoute, Link } from '@tanstack/react-router'
import { MobileTopBar } from '@/components/layout/mobile-top-bar'
import { CONTACT_EMAIL, CONTACT_PHONE, mailto } from '@/lib/contact'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/learn')({
  component: LearnPage,
})

const container = 'mx-auto w-full max-w-[1200px] px-6 min-[1248px]:px-0'
const link = 'font-bold text-accent underline underline-offset-4 hover:no-underline'

/** Seções do guia. Os ids são âncoras estáveis: cabeçalho, rodapé e "Diário da Cunhagem" apontam para elas. */
const SECTIONS = [
  { id: 'propriedade', title: 'Como funciona a propriedade de NFTs' },
  { id: 'criadores', title: 'Como encontrar criadores' },
  { id: 'atributos', title: 'Raridade, atributos e redes' },
  { id: 'carteira', title: 'Carteira e segurança' },
  { id: 'comprar', title: 'Como comprar NFTs' },
  { id: 'politica', title: 'Política do mercado' },
  { id: 'ajuda', title: 'Central de ajuda' },
] as const

type SectionId = (typeof SECTIONS)[number]['id']

function Section({ id, children }: { id: SectionId; children: React.ReactNode }) {
  const title = SECTIONS.find((s) => s.id === id)!.title
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-6 border-t border-line pt-8" data-testid={`learn-${id}`}>
      <h2 id={`${id}-title`} className="text-xl font-bold">
        {title}
      </h2>
      <div className="mt-4 space-y-4 text-sm leading-6 text-muted [&_li]:pl-1 [&_ol]:list-decimal [&_ol]:space-y-2 [&_ol]:pl-6 [&_strong]:text-foreground [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-6">
        {children}
      </div>
    </section>
  )
}

/** "Aprenda": guia de uso deste aplicativo (conteúdo estático, fiel aos fluxos implementados). */
function LearnPage() {
  return (
    <>
      <MobileTopBar title="Aprenda" />
      <div className={cn(container, 'pb-12 lg:grid lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-12 lg:pb-0 lg:pt-10')}>
        <nav aria-label="Nesta página" className="max-lg:mb-8 lg:sticky lg:top-6 lg:self-start">
          <p className="text-lg font-bold">Nesta página</p>
          <ul className="mt-2 text-sm leading-[30px]">
            {SECTIONS.map((s) => (
              <li key={s.id}>
                <Link to="/learn" hash={s.id} className="inline-flex min-h-11 items-center hover:text-accent lg:min-h-0">
                  {s.title}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <article className="min-w-0 max-w-[75ch] space-y-10">
          <header>
            <h1 className="text-2xl font-bold">Aprenda a usar a Kurio</h1>
            <p className="mt-3 text-sm leading-6 text-muted">
              Guia rápido do mercado: como as obras são organizadas, como comprar e o que é simulado nesta versão de demonstração.
            </p>
          </header>

          <Section id="propriedade">
            <p>
              Cada NFT da Kurio é uma obra digital com uma ou mais <strong>edições</strong>. A edição é o que você compra: ela tem preço próprio, um número
              total de unidades, as unidades ainda disponíveis e um limite por pedido.
            </p>
            <ul>
              <li>
                Na página do NFT, escolha a edição nos botões de edição. Abaixo deles aparece, por exemplo, “3 de 10 disponíveis · até 5 por pedido”.
              </li>
              <li>
                Uma edição com zero unidades aparece como <strong>esgotada</strong> e não pode ser adicionada ao carrinho. Se o NFT tiver outra edição
                disponível, você pode escolhê-la.
              </li>
              <li>
                A aba “Detalhes do NFT” mostra a rede em que a obra foi cunhada, a data, o endereço do contrato e o artista.
              </li>
              <li>
                Quando um pedido é confirmado, o recibo registra as edições e quantidades compradas, os valores e a carteira que recebeu os itens. O recibo
                não muda depois, mesmo que o preço da obra mude.
              </li>
            </ul>
            <p>
              Preços e estoque podem mudar enquanto você navega: a página se atualiza sozinha e avisa quando um item do seu carrinho foi afetado. Nesta
              versão nenhum token real é cunhado ou transferido; veja a <Link to="/learn" hash="politica" className={link}>política do mercado</Link>.
            </p>
          </Section>

          <Section id="criadores">
            <p>
              A página <Link to="/creators" className={link}>Criadores</Link> lista os artistas com obras no catálogo e quantas obras cada um tem, do maior
              acervo para o menor.
            </p>
            <ul>
              <li>Selecione um criador para abrir o mercado já filtrado pelo nome dele.</li>
              <li>
                A busca do <Link to="/" hash="catalogo" className={link}>mercado</Link> também aceita o nome do artista, além do nome da obra e dos
                atributos.
              </li>
              <li>Na página de cada NFT, o artista aparece em “Detalhes do NFT”.</li>
            </ul>
          </Section>

          <Section id="atributos">
            <ul>
              <li>
                <strong>Raridade</strong> vem do tamanho da edição: quanto menos unidades existem, mais rara ela é. Uma edição “Original” tem uma única
                unidade; edições limitadas e abertas têm mais unidades e costumam custar menos.
              </li>
              <li>
                <strong>Atributos</strong> são as marcações da obra (por exemplo “generativo”, “3d”, “pixel”, “raro”). Aparecem na página do NFT e podem
                ser usados na busca.
              </li>
              <li>
                <strong>Coleções</strong> agrupam as obras por tipo (Arte digital, Fotografia, Música e outras). No mercado, você pode marcar várias ao
                mesmo tempo.
              </li>
              <li>
                <strong>Redes</strong>: cada obra foi cunhada em Ethereum, Polygon ou Arbitrum. Dá para filtrar o mercado por rede. No pagamento, a taxa
                de rede estimada depende da rede que você escolher.
              </li>
              <li>
                <strong>Curtidas</strong> mostram quantos colecionadores favoritaram a obra. Para favoritar, é preciso entrar na sua conta.
              </li>
            </ul>
            <p>
              Os filtros, a ordenação e a página ficam no endereço da página: você pode recarregar, voltar pelo histórico ou compartilhar o link sem
              perder a seleção.
            </p>
          </Section>

          <Section id="carteira">
            <p>
              Em <Link to="/account/wallets" search={{ returnTo: undefined }} className={link}>Carteiras</Link> (é preciso entrar na conta) você cadastra
              até duas carteiras: uma <strong>principal</strong> e uma <strong>secundária</strong>. Cada uma tem nome, tipo (MetaMask, Coinbase Wallet ou
              WalletConnect), endereço público e as redes em que está habilitada.
            </p>
            <ul>
              <li>O endereço tem o formato “0x” seguido de 40 caracteres hexadecimais. Confira antes de salvar: é para ele que os itens são registrados.</li>
              <li>No pagamento, você escolhe a carteira e a rede e pede a conexão. Só aparecem as redes habilitadas naquela carteira.</li>
              <li>
                <strong>A conexão é simulada.</strong> Nenhuma extensão é aberta, nada é assinado e nenhum valor sai de uma carteira real.
              </li>
            </ul>
            <p>
              <strong>Boas práticas que valem em qualquer mercado:</strong>
            </p>
            <ul>
              <li>Nunca informe sua frase de recuperação ou chave privada. A Kurio só pede o endereço público.</li>
              <li>Revise carteira, rede e total na etapa de revisão antes de confirmar.</li>
              <li>Use uma senha exclusiva na sua conta e saia ao terminar em um computador compartilhado. A sessão expira sozinha depois de duas horas.</li>
            </ul>
          </Section>

          <Section id="comprar">
            <ol>
              <li>
                <strong>Escolha a obra.</strong> No <Link to="/" hash="catalogo" className={link}>mercado</Link>, abra um NFT, selecione a edição e a
                quantidade e use “Adicionar ao carrinho” ou “Comprar agora”.
              </li>
              <li>
                <strong>Revise o carrinho.</strong> No <Link to="/cart" className={link}>carrinho</Link> você altera quantidades, remove itens e aplica um
                cupom de desconto. O total é calculado pelo servidor e inclui a taxa de rede estimada. O carrinho continua salvo se você recarregar a
                página.
              </li>
              <li>
                <strong>Entre na conta.</strong> O pagamento exige login. Os itens adicionados como visitante são juntados ao carrinho da sua conta.
              </li>
              <li>
                <strong>Pague em três etapas:</strong> seus dados (nome completo, e-mail para o recibo e país), carteira e rede, e revisão do pedido.
              </li>
              <li>
                <strong>Confirme.</strong> O pedido fica “aguardando confirmação” por alguns segundos e termina confirmado ou recusado. Confirmado, você
                vê o recibo com itens, valores, carteira e o identificador da transação. Recusado, nada é cobrado e o carrinho continua como estava.
              </li>
            </ol>
            <p>
              Se o preço ou o estoque de um item mudar antes da confirmação, a compra é bloqueada até você aceitar os novos valores. Clicar duas vezes em
              confirmar não gera dois pedidos.
            </p>
            <p>
              Cupons de demonstração: <strong>BEMVINDO10</strong> (10%) e <strong>JUNGLE20</strong> (20%).
            </p>
          </Section>

          <Section id="politica">
            <p>
              <strong>Tudo neste site é simulado.</strong> A Kurio é uma demonstração: a API e as atualizações em tempo real rodam no seu navegador.
            </p>
            <ul>
              <li>Não há pagamentos, cobranças nem transações reais em blockchain. Preços em ETH são fictícios.</li>
              <li>O identificador da transação e o link do explorador mostrados no recibo são fictícios.</li>
              <li>
                Contas, carteiras, carrinho, pedidos, favoritos e inscrições na newsletter ficam guardados apenas neste navegador. Nenhum e-mail é
                enviado.
              </li>
              <li>
                O botão “Cenário”, no canto inferior esquerdo, troca o comportamento simulado (rede lenta, pagamento recusado e outros) e a opção
                “Resetar tudo” restaura os dados iniciais.
              </li>
              <li>As obras, os artistas e os contatos exibidos são conteúdo de exemplo.</li>
            </ul>
          </Section>

          <Section id="ajuda">
            <ul>
              <li>
                <strong>Um item do carrinho mudou de preço ou esgotou:</strong> o carrinho mostra o aviso; aceite os novos valores ou remova o item para
                continuar.
              </li>
              <li>
                <strong>A sessão expirou no pagamento:</strong> entre de novo. O pagamento é retomado na etapa em que você estava.
              </li>
              <li>
                <strong>A carteira recusou a conexão:</strong> tente conectar outra vez ou escolha outra carteira ou rede.
              </li>
              <li>
                <strong>Quer começar do zero:</strong> use “Cenário” › “Resetar tudo”.
              </li>
              <li>
                <strong>Encontrou um item indevido:</strong>{' '}
                <a href={mailto('Denúncia de item na Kurio')} className={link}>
                  denuncie por e-mail
                </a>{' '}
                informando o endereço da página do NFT.
              </li>
            </ul>
            <p>
              Contato:{' '}
              <a href={mailto()} className={link}>
                {CONTACT_EMAIL}
              </a>{' '}
              ou{' '}
              <a href={CONTACT_PHONE.href} className={cn(link, 'whitespace-nowrap')}>
                {CONTACT_PHONE.label}
              </a>
              . São contatos de exemplo desta demonstração.
            </p>
          </Section>
        </article>
      </div>
    </>
  )
}
