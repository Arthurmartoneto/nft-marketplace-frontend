# Arquitetura

O plano seguido foi **esqueleto ponta a ponta + fatias verticais por risco**: primeiro um caminho mínimo atravessando toda a stack (Router → Query → Axios → MSW REST, e socket.io-client → MSW WebSocket → cache), depois cada fluxo como fatia completa (contrato, handler, cenários, interface, testes). O maior risco técnico, Socket.IO através do MSW, foi provado no primeiro dia (veja [Transporte em tempo real](#transporte-em-tempo-real-e-limitações-no-ambiente-de-mocks)).

## Camadas

```
UI (rotas + componentes)         src/routes, src/components
  │  useQuery / useMutation       src/features, src/api/queries.ts
  ▼
Estado remoto (TanStack Query) ◄── eventos aplicados com dedupe/versão ── src/realtime/socket.ts
  │  queryFn(signal)                                                        ▲ socket.io-client
  ▼                                                                        │ (WebSocket)
Cliente HTTP (Axios) ── valida respostas com src/contracts (Zod mini)      │
  │  REST                                                                  │
  ▼                                                                        │
MSW (Service Worker) ── handlers ── domínio do mock ── emite eventos ───────┘
                        src/mocks/handlers  src/mocks/domain.ts  src/mocks/realtime.ts
                                            src/mocks/db.ts (estado + localStorage)
```

- **Contratos** (`src/contracts`): um schema por recurso, usado pelo cliente (valida toda resposta), pelos handlers do mock (valida corpos de requisição e devolve erros por campo) e pela interface (tipos e formulários). Resposta fora do contrato vira erro `BAD_RESPONSE`, nunca dado parcial.
- **Componentes, hooks e Axios não têm resposta fictícia nem caminho alternativo de negócio.** Toda regra (estoque, cupom, cotação, idempotência, liquidação) mora em `src/mocks/domain.ts`, atrás da rede.
- Mocks entram por configuração (`VITE_ENABLE_MOCKS`) com import dinâmico: sem a flag, nada de MSW vai para o bundle.

## Contratos REST

Base: `VITE_API_URL`. Autenticação: `Authorization: Bearer <token>`. Carrinho de visitante: `X-Cart-Id`.

| Método e rota | Auth | Corpo | Resposta | Erros principais |
| --- | --- | --- | --- | --- |
| `POST /auth/register` | — | `RegisterInput` | 201 `Session` (a conta nasce com uma carteira principal simulada) | 422 campos, 409 `EMAIL_TAKEN`/`USERNAME_TAKEN` |
| `POST /auth/login` | — | `LoginInput` | `Session` | 401 `INVALID_CREDENTIALS` |
| `GET /auth/session` | sim | — | `Session` | 401 `SESSION_EXPIRED`/`SESSION_INVALID` |
| `POST /auth/logout` | — | — | 204 | — |
| `POST /auth/password-reset` | — | `PasswordResetInput` (`{ email }`) | 202 sempre, exista ou não a conta (nenhum e-mail é enviado) | 422 campo `email` |
| `GET /nfts?q&category*&network&minPrice&maxPrice&available&sort&page` | — | — | `CatalogPage` (12/pág., com `facets`: contagens por coleção e rede e preço máximo) | 422 parâmetros, 503 transitório |
| `GET /nfts/featured` | — | — | `{ items: NftSummary[] }` | 503 |
| `GET /nfts/:id` | — | — | `NftDetail` | 404 `NOT_FOUND` |
| `GET /artists` | — | — | `ArtistList`: `{ items: [{ id, name, avatarUrl, nftCount }] }`, derivado dos NFTs e ordenado por acervo (vazio no cenário `vazio`) | 503 |
| `POST /newsletter` | — | `NewsletterInput` (`{ email }`) | 201 `NewsletterSubscription` (200 se o endereço já estava inscrito) | 422 campo `email` |
| `GET /me/favorites` · `PUT`/`DELETE /me/favorites/:nftId` | sim | — | `Favorites` | 401, 403, 404 |
| `GET /cart` | opcional | — | `Cart` | 401 se o token expirou |
| `POST /cart/items` | opcional | `AddCartItemInput` | 201 `Cart` | 409 `EDITION_UNAVAILABLE`/`AVAILABILITY_CONFLICT`, 422 `QUANTITY_LIMIT` |
| `PATCH /cart/items/:itemId` · `DELETE /cart/items/:itemId` | opcional | `{ quantity }` | `Cart` | 404, 409, 422 |
| `PUT /cart/coupon` · `DELETE /cart/coupon` | opcional | `{ code }` | `Cart` | 422 `COUPON_INVALID`/`COUPON_EXPIRED` |
| `POST /cart/merge` | sim | `{ guestCartId }` | `Cart` | 401, 403 |
| `POST /cart/accept-changes` | opcional | — | `Cart` | — |
| `POST /quote` | opcional | `{ network }` | `Quote` | — |
| `POST /orders` + `Idempotency-Key` | sim | `CreateOrderInput` | 201 `Order` (200 + `Idempotent-Replayed` na repetição) | 409 `QUOTE_STALE` (com a cotação nova em `details`), `IDEMPOTENCY_CONFLICT`, `WALLET_NOT_CONNECTED` |
| `GET /orders?status` · `GET /orders/:id` | sim | — | `OrderList` · `Order` | 404 para pedido de outro usuário |
| `GET`/`PATCH /me/profile` | sim | `ProfileInput` | `User` | 422, 409 |
| `POST /me/avatar` (multipart `avatar`) | sim | arquivo ≤ 2 MB, PNG/JPG/WEBP/GIF | `User` | 422 |
| `DELETE /me/avatar` | sim | — | `User` (com `avatarUrl: null`) | 401 |
| `PUT /me/password` | sim | `PasswordInput` | 204 | 422 `currentPassword` |
| `GET`/`POST /me/wallets` · `PATCH /me/wallets/:id` | sim | `WalletInput` | `Wallet` | 422, 409 (função ou endereço já usado) |
| `POST /me/wallets/:id/connect` · `DELETE …/connect/:connectionId` | sim | `{ network }` | `WalletConnection` | 409 `WALLET_REJECTED`, 422 rede não habilitada |
| `GET /coupons` | — | — | `CouponList`: `{ items: Coupon[] }`, só os cupons não expirados | — |

Formato único de erro: `{ error: { code, message, fields?, details? } }`. Status usados: 401 sessão, 403 permissão, 404 inexistente, 409 conflito (disponibilidade, cotação, idempotência), 422 validação, 503 falha transitória. Falha de rede simulada = resposta de erro de rede (`HttpResponse.error()`).

**Valores em ETH** trafegam como string decimal (até 18 casas). Por dentro, cliente e mock convertem para `bigint` em wei (`src/lib/eth.ts`); nenhum valor monetário passa por `number`. A exibição trunca em 4 casas e marca `≈` quando há resto, para nunca mostrar mais do que será cobrado. **A cotação da API é a referência do total**: a interface não soma preços.

## Eventos Socket.IO

Envelope comum: `{ id, type, occurredAt, version, resource: { type, id }, data }`.

| Evento | `data` | Destino |
| --- | --- | --- |
| `nft.updated` | `floorPriceEth`, `available`, `editions[{ id, priceEth, available }]` | todas as conexões |
| `order.updated` | `status`, `failureReason`, `txHash` (+ `userId` no envelope) | só conexões autenticadas do dono |

Regras no cliente (`src/realtime/socket.ts`):

- **Duplicata** (mesmo `id`) é descartada (janela de 1000 ids).
- **Versão**: aplica só se `version` > maior versão conhecida do recurso, seja do evento anterior ou do dado REST em cache. Evento antigo não regride o estado.
- **Pedido terminal** (`confirmed`/`rejected`) não muda mais.
- `order.updated` com `userId` diferente da sessão atual é ignorado; o servidor simulado também não envia para conexões de outro usuário (o token vai no pacote CONNECT do Socket.IO).
- **Logout/troca de usuário** encerra o socket, remove todos os listeners e zera o registro de versões; a nova sessão abre outro socket.

## Reconciliação REST × Socket.IO

| Gatilho | Ação |
| --- | --- |
| `nft.updated` | Atualiza detalhe, páginas do catálogo e destaques em cache. Se o NFT está no carrinho, avisa (toast + `aria-live`) e **invalida o carrinho e a cotação**: o resumo é sempre recalculado pelo servidor. |
| `order.updated` | Atualiza o pedido em cache e refaz o GET (a URL do explorador e o snapshot vêm do REST). Em estado terminal, invalida carrinho, pedidos pendentes e catálogo. |
| Reconexão (`connect` após queda) | Invalida e refaz as queries **ativas** de catálogo, carrinho e pedidos: o que mudou enquanto offline vem do REST. |
| Pedido pendente sem evento | Polling de 10 s no pedido como rede de segurança. |
| Refresh com pedido pendente | O pedido é relido do REST; o checkout mostra "pedido aguardando confirmação" em vez de permitir compra às cegas. |

## Estratégia de cache, retries e sincronização

- **Chaves**: dados privados ficam sob `['user', userId, …]` (favoritos, perfil, carteiras, pedidos, inclusive as listas de Atividade e de recibos). O carrinho fica sob `['cart', userId | 'guest']`. O catálogo usa `['nfts', 'list', paramsNormalizados]`; filtros equivalentes compartilham cache.
- **staleTime**: 30 s por padrão, 10 s no carrinho, 0 na cotação (sempre fresca) e ∞ na sessão (só muda por login/logout/401). gcTime de 5 min.
- **Retry**: apenas falhas transitórias (rede, timeout, 5xx), até 2 novas tentativas com backoff de 400 ms → 3 s. 4xx é resposta definitiva. Mutations não repetem sozinhas; a exceção é a criação de pedido, que repete com a **mesma** chave de idempotência.
- **Cancelamento e respostas obsoletas**: o `signal` do Query chega ao Axios. Trocar filtro aborta a requisição anterior e cada resposta só alimenta a própria chave, então uma resposta antiga nunca sobrescreve a atual (testado no cenário `fora-de-ordem`). `placeholderData` mantém a página anterior visível, esmaecida, enquanto a nova carrega.
- **Invalidação após mutations**: as mutations do carrinho devolvem o carrinho e gravam direto no cache (a cotação depende de `cart.version` e é refeita). Favoritos usam **atualização otimista com rollback** e reconciliam no `onSettled`. Perfil e avatar (envio e remoção) atualizam o perfil e a sessão. Carteiras invalidam a lista.
- A **sessão** não repassa `signal` ao Axios: ela é aguardada por guards (`beforeLoad`) e observada por componentes ao mesmo tempo, e desmontar um observer não pode cancelar a verificação que um guard está esperando.

## Sessão

- Token em `localStorage` (recuperável após refresh), validado no boot por `GET /auth/session`. Expiração padrão de 2 h; 20 s no cenário `sessao-curta`.
- Rotas privadas (`/_auth/*`: checkout, pedidos, perfil, carteiras, atividade, lista de interesse, ofertas, arquivos baixados) são protegidas no `beforeLoad`, que redireciona para `/login?redirect=<destino>`. O destino só é aceito se for caminho interno (`safeRedirect`).
- **Expiração no meio da navegação**: qualquer 401 `SESSION_EXPIRED`/`SESSION_INVALID` com o token **atual** encerra a sessão local, avisa e leva ao login guardando a URL. Um 401 de um token antigo, durante uma troca de usuário, é ignorado.
- **Expiração no checkout**: os dados do colecionador, a carteira, a rede e a etapa ficam num rascunho em `sessionStorage`, ligado ao `userId`. Depois de entrar de novo, o checkout é retomado de onde parou. O rascunho de outro usuário é descartado.
- **Logout/troca**: remove `['user', …]` e `['cart', …]` do cache, limpa o rascunho e reabre o socket sem identidade.

## Carrinho

- Vive no servidor simulado. O visitante recebe um carrinho próprio (`X-Cart-Id` em `localStorage`), que sobrevive ao refresh. No login/cadastro, `POST /cart/merge` junta os itens no carrinho do usuário, respeitando estoque e limite por pedido. Falha no merge não bloqueia o login: o carrinho do visitante fica guardado.
- Cada item guarda o **preço de referência** do momento em que foi adicionado. A cotação marca a linha como `price-changed`, `insufficient` ou `unavailable` quando o catálogo diverge, e fica `valid: false`. O usuário precisa **aceitar os novos valores** (`/cart/accept-changes`) antes de seguir para o pagamento.

## Checkout e pedidos

1. Dados do colecionador → 2. carteira e rede (conexão simulada, com recusa e desconexão) → 3. revisão com cotação fresca.
- **Nova confirmação obrigatória**: a revisão guarda a cotação que o usuário viu. Se a cotação mudar (evento ou 409 `QUOTE_STALE` no envio), o botão de confirmar trava até o usuário revisar ou aceitar os novos valores.
- **Idempotência**: há uma `Idempotency-Key` por tentativa (por cotação), salva em `sessionStorage`. Timeout ou queda de rede reenviam com a mesma chave (até 3 vezes), e cliques repetidos reaproveitam a promessa em andamento. No servidor, a mesma chave com o mesmo corpo devolve o mesmo pedido, e corpo diferente gera 409.
- **Estados**: `pending` → `confirmed` | `rejected` (terminais). O estoque é reservado na criação e devolvido na recusa. Só na confirmação o servidor remove do carrinho **as quantidades compradas**; na recusa, o carrinho fica intacto.
- A tela de confirmação só aparece com o pedido `confirmed` vindo da simulação (evento ou REST). O **recibo é o snapshot** gravado na criação: alterar o catálogo depois não muda seus valores.

## Camada de mocks

- `db.ts`: estado único (usuários, sessões, NFTs, favoritos, carrinhos, cotações, pedidos, idempotência, carteiras, conexões, inscrições na newsletter), persistido em `localStorage`. O reset restaura o seed inteiro.
- `seed.ts`: 48 NFTs, 12 artistas, 1 a 3 edições por NFT, 3 redes, 3 usuários e 3 cupons, gerados por PRNG semeado (mulberry32): mesma semente, mesmos dados. As artes dos NFTs são as quatro do layout (`public/assets/nfts/ape-*.webp`); os avatares dos artistas são SVGs versionados.
- `scenarios.ts`: cenários de rede e de negócio, com latência do PRNG semeado (reproduzível). Falhas "uma vez" e falhas forçadas são estado de execução (reiniciam a cada carga).
- `browser.ts`: `window.__mock` muda o **estado do servidor** (preço, estoque, sessões, conexões, liquidação). Os testes usam esses controles, mas a UI só enxerga o efeito via REST e socket.io-client.

## Transporte em tempo real e limitações no ambiente de mocks

- **Transporte: apenas WebSocket.** O cliente usa `transports: ['websocket']`, porque o `@mswjs/socket.io-binding` não implementa long-polling.
- O binding cobre só o namespace `/` e eventos de texto, sem acks, rooms ou binário. O roteamento por usuário (`order.updated`) é feito no mock, com o token lido do pacote CONNECT (`40{"token":…}`).
- O binding não envia o *ping* do Engine.IO. O mock envia `2` a cada 20 s; sem isso, o cliente cairia após `pingInterval + pingTimeout`.
- O MSW (≥ 2.1x) remove o prefixo `/socket.io/` antes de casar o handler, por isso o link aponta para a origem (`wss://realtime.nft-market.mock/*`).
- O `engine.io-client` guarda a referência ao `WebSocket` global quando o módulo carrega. Por isso o `socket.io-client` é importado **depois** de o MSW instalar a interceptação (import dinâmico em `realtime.connect`).
- "Servidor fora do ar" (`__mock.disconnect(true)`) recusa novas conexões; o cliente tenta de novo com backoff (0,5–4 s) e reconcilia ao voltar.
- No navegador, o cookie store do MSW (tough-cookie + tldts, ~70 KB gzip) é substituído por um stub em memória (`src/mocks/shims/tough-cookie.ts`). A API simulada não usa cookies, porque a sessão vai no header `Authorization`.

## Acessibilidade

- Link "Pular para o conteúdo"; foco visível em todos os controles (`:focus-visible`, contorno de 3 px).
- Diálogos e drawers (Radix) prendem o foco, fecham com Esc e devolvem o foco ao gatilho, inclusive em diálogo controlado sem `<DialogTrigger>` (prop `returnFocusTo`).
- Formulários: `label` ligado a cada campo, erro e dica via `aria-describedby`, `aria-invalid`. No envio inválido, o foco vai para o primeiro campo com erro. A validação acontece no envio e, depois da primeira tentativa, enquanto o usuário digita: validar no *blur* empurrava o layout para baixo do ponteiro e "engolia" o clique no botão (encontrado pelos testes).
- Feedback de mutations e de tempo real: toast visível + regiões `aria-live` (polite; assertive para erros) sempre presentes no DOM. Ao mudar o estado do pedido, o foco vai para o novo título.
- Estados nunca dependem só de cor: "Esgotado", "Preço alterado", "Ao vivo"/"Reconectando" e status do pedido também aparecem em texto.
- `prefers-reduced-motion` desliga o shimmer e as transições. Os skeletons têm as dimensões do conteúdo final (CLS ≈ 0).
- Axe (WCAG 2.1 AA) sem violações sérias em início, detalhe, login e carrinho; sem overflow horizontal em 390 px (testado).

## Fidelidade visual e desvios do layout

A interface segue o Figma do desafio (página "Marketplace de NFTs", marca **Kurio**): 9 frames desktop (1440 px) e 6 mobile (414 px). O corte entre as duas composições é o `lg` do Tailwind (1024 px).

**Tokens** (variáveis do Figma, centralizadas em `src/index.css` › `@theme`):

| Figma | Valor | Classe |
| --- | --- | --- |
| `color/ink` | `#140D0A` | `bg-background` |
| `color/surface-card` | `#241612` | `bg-surface` |
| `color/surface-dark` | `#38220F` | `bg-surface-2` |
| `color/foreground` | `#F5F1EB` | `text-foreground` |
| `color/text-secondary` | `#CFB28C` | `text-muted` |
| `color/secondary` | `#B39463` | `text-secondary` |
| `color/text-accent` | `#E89B55` | `text-accent` |
| `color/primary` | `#D28A4C` | `bg-primary` (texto `#140D0A`) |
| `color/border-soft` / `color/border` | `#55321F` / `#3F2319` | `border-border` / `border-line` |
| `font/family` | Roboto Mono 400/500/700 | fonte única, servida de `public/fonts` |

**Composição**

- **Desktop**: cabeçalho com navegação central e sublinhado no item ativo, hero, filtros na lateral (coleções e redes com contagem, faixa de preço deslizante), abas, grade de 3 colunas, paginação numerada, promoções, "Diário da Cunhagem" e rodapé completo.
- **Tablet e janelas estreitas (768–1023 px)**: cabeçalho compacto com logo, busca, carrinho, conta e menu hambúrguer; sem barra inferior. O Figma não tem frame para essa faixa.
- **Mobile (< 768 px)**: barra superior só com logo e menu hambúrguer nas telas com barra inferior (o Figma não tem cabeçalho no mobile; o menu foi acrescentado para dar acesso a Criadores, Aprenda e conta). Sem rodapé, como nos frames. Busca e botão de filtros no topo, grade de 2 colunas desencontradas e barra de navegação inferior. Telas de compra têm botão de voltar e barra de ação fixa.
- **Login e cadastro** são um modal sobre a página inicial no Figma. Aqui continuam sendo rotas (`/login`, `/register`), porque o retorno ao fluxo anterior e a expiração de sessão dependem da URL; a página renderiza o mesmo cartão, centralizado.

**Desvios, e por quê**

- **Artes dos NFTs**: recortadas dos renders dos frames a 250 px (o plano gratuito do Figma limitou o acesso aos arquivos originais) e ampliadas para 500 px. No hero (450 px) e no detalhe (404 px) ficam menos nítidas que no Figma. Trocar os quatro arquivos em `public/assets/nfts/ape-*.webp` pelos originais resolve.
- **Dados do Figma que não existem no contrato**: avaliações com estrelas, preço riscado, Nome ENS, código de indicação, "Nome do perfil" e confirmação de senha (a remoção de avatar entrou na API: `DELETE /me/avatar`). Não foram inventados campos nem números: onde o layout mostra a nota, aparece o total real de curtidas, e a aba de avaliações virou "Curtidas de colecionadores" (total real, estado do favorito do usuário e alternador; não há avaliações escritas).
- **Coleções e redes**: os rótulos seguem o Figma onde há categoria equivalente. "Assinaturas" não tem categoria no contrato e "Solana" foi mantida como Arbitrum (as carteiras simuladas são EVM). As contagens vêm da API (`facets` em `GET /nfts`), não são fixas.
- **Busca no desktop**: o Figma só tem o ícone de lupa no cabeçalho. O enunciado exige busca na URL, então há um campo acima da grade; a lupa leva o foco até ele.
- **Abas do catálogo**: "Novos lançamentos" e "Em alta" aplicam a ordenação correspondente (`sort=recent` e `sort=popular`); não são coleções separadas.
- **Pagamento**: o Figma mostra um formulário único. O fluxo em etapas (dados → carteira e rede → revisão) foi mantido, porque o enunciado pede revisão antes do envio e nova confirmação quando preço ou estoque mudam.
- **Carteiras**: o formulário abre em diálogo (foco preso e devolvido ao gatilho), não embutido na página como no Figma.
- **Ícones**: lucide-react, os mais próximos dos glifos do Figma. Os ícones de redes sociais são marcas neutras, não os logotipos.
- **Contraste**: todos os textos usam `#F5F1EB`, `#CFB28C`, `#B39463` ou `#E89B55` sobre os fundos escuros (≥ 6:1). As cores de borda do Figma não são usadas em texto.

**Decisões de UX**

- Filtros ativos aparecem como chips removíveis acima dos resultados, e o botão de filtros (mobile) mostra a contagem: o estado da URL fica visível com o painel fechado.
- A faixa de preço é um controle de dois marcadores operável por teclado (setas, Home/End); o valor só vai para a URL ao aplicar.
- Valores em ETH nunca quebram linha e usam algarismos tabulares.
- Obras esgotadas ficam com a imagem atenuada, além do texto "Esgotado" (a cor não é o único indicador).
- Botões têm transição e feedback de pressionado; tudo respeita `prefers-reduced-motion`.
- **Área pública sem controles mortos**: "Criadores" (`/creators`, `GET /artists`) lista os artistas e abre o catálogo filtrado pelo nome; "Aprenda" (`/learn`) é o guia do aplicativo, com âncoras (`#propriedade`, `#criadores`, `#atributos`, `#carteira`, `#comprar`, `#politica`, `#ajuda`) usadas pelo "Diário da Cunhagem" e pela central de ajuda do rodapé. No rodapé, contato usa `mailto:`/`tel:`, as redes sociais abrem o compartilhamento do site (Facebook, X, LinkedIn) ou a plataforma (Instagram, YouTube) em nova aba, e a newsletter grava a inscrição no servidor simulado (`POST /newsletter`; nenhum e-mail é enviado, e a tela diz isso). No detalhe, "Compartilhar este NFT" usa `navigator.share` ou copia o link. No mobile, o botão central da barra inferior leva à busca e o coração à lista de interesse.
- **Conta e acesso sem controles mortos**: o menu "Meu perfil" leva a **Atividade** (`/account/activity`, histórico de `GET /orders` com estado em texto e link para o recibo), **Lista de interesse** (`/account/watchlist`, favoritos carregados pela query do detalhe, com remoção otimista), **Ofertas** (`/account/offers`, cupons de `GET /coupons` com "Copiar código"; lances entre colecionadores não existem nesta versão), **Arquivos baixados** (`/account/downloads`, recibo `.txt` dos pedidos confirmados, gerado no navegador com os valores do snapshot, sem recálculo) e **Suporte** (`/learn#ajuda`). "Remover" avatar chama `DELETE /me/avatar`.
- **Login social**: os botões "Continuar com Google/Facebook" do Figma não foram incluídos, porque não há provedor real por trás.
- **Simulado, e a tela diz isso**: **"Esqueceu a senha?"** abre um diálogo que registra o pedido (`POST /auth/password-reset`, 202 sem revelar se a conta existe), avisa que nenhum e-mail é enviado e oferece as contas fictícias do README para preencher o login.

## Performance

Resultados completos em [`lighthouse/RESULTS.md`](./lighthouse/RESULTS.md) (mediana de 3 medições por página e perfil, com versões e ambiente).

Otimizações aplicadas (valem para todo usuário, não só para a auditoria):

| Mudança | Efeito |
| --- | --- |
| `zod/mini` no lugar do Zod clássico | −17 KB gzip no bundle inicial |
| Cookie store do MSW sem tough-cookie/tldts | bundle de mocks 176 → 52 KB gzip |
| `modulepreload` do chunk de mocks | download em paralelo ao bundle principal |
| Menu móvel (Radix Dialog) sob demanda | −10 KB gzip no bundle inicial |
| socket.io-client e painel de cenários depois da 1ª pintura | fora do caminho crítico |
| Code splitting por rota; fontes locais com `preload` e `font-display: swap` | — |
| Hero estático (arte do layout) com `preload` | No desktop, o LCP da página inicial não depende da API (~0,7 s) |
| `main` com altura mínima de uma tela | O rodapé nasce abaixo da dobra: CLS 0,12 → 0 no detalhe desktop |

**Abaixo da meta: página inicial, mobile (88); o detalhe mobile fica no limite (90).** Nas duas, o elemento de LCP no mobile é uma imagem que é **dado da API**: a obra, no detalhe; o primeiro card do catálogo, no início (no frame mobile do Figma o card, com ~155 px, é maior que a arte do hero, com ~120 px, então o hero estático não é o maior elemento). Num carregamento a frio (Lighthouse limpa o storage), a primeira resposta REST só existe depois de: baixar o bundle principal → baixar e avaliar a camada de mocks → registrar e ativar o Service Worker do MSW → responder `GET /nfts` ou `GET /nfts/:id` → baixar a imagem. Com 4G lento e CPU 4× simulados, o Lighthouse estima ~3,8 s para essa cadeia serial, enquanto o LCP **observado** na mesma medição é ~0,4 s. Num backend real, a cadeia perde as etapas do MSW. Alternativas descartadas por contornarem o contrato, fugirem do layout ou simplificarem a página só para pontuar: pré-renderizar o catálogo, embutir os primeiros itens no HTML, aumentar a arte do hero além do Figma, ou trocar as obras por placeholders estáticos. Desktop fica ≥ 99 nas duas páginas; Accessibility, Best Practices e SEO ficam em 100 em todos os perfis; CLS é 0 em todos.

## Limitações conhecidas

- As baselines visuais versionadas são do Windows (`-win32`). Em Linux, o CI gera as que faltarem e publica como artefato.
- A conexão de carteira é simulada (sem extensão real). Hash de transação e link do explorador são fictícios.
- O estado do servidor simulado vive no `localStorage` de cada navegador: duas abas compartilham dados, mas eventos só chegam à aba que mudou o estado.
- Não há SSR. O SEO depende de título e descrição estáticos (o índice é 100 nas páginas auditadas).
