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
| `POST /auth/register` | — | `RegisterInput` | 201 `Session` | 422 campos, 409 `EMAIL_TAKEN`/`USERNAME_TAKEN` |
| `POST /auth/login` | — | `LoginInput` | `Session` | 401 `INVALID_CREDENTIALS` |
| `GET /auth/session` | sim | — | `Session` | 401 `SESSION_EXPIRED`/`SESSION_INVALID` |
| `POST /auth/logout` | — | — | 204 | — |
| `GET /nfts?q&category*&network&minPrice&maxPrice&available&sort&page` | — | — | `CatalogPage` (12/pág.) | 422 parâmetros, 503 transitório |
| `GET /nfts/featured` | — | — | `{ items: NftSummary[] }` | 503 |
| `GET /nfts/:id` | — | — | `NftDetail` | 404 `NOT_FOUND` |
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
| `PUT /me/password` | sim | `PasswordInput` | 204 | 422 `currentPassword` |
| `GET`/`POST /me/wallets` · `PATCH /me/wallets/:id` | sim | `WalletInput` | `Wallet` | 422, 409 (função ou endereço já usado) |
| `POST /me/wallets/:id/connect` · `DELETE …/connect/:connectionId` | sim | `{ network }` | `WalletConnection` | 409 `WALLET_REJECTED`, 422 rede não habilitada |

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

- **Chaves**: dados privados ficam sob `['user', userId, …]` (favoritos, perfil, carteiras, pedidos). O carrinho fica sob `['cart', userId | 'guest']`. O catálogo usa `['nfts', 'list', paramsNormalizados]`; filtros equivalentes compartilham cache.
- **staleTime**: 30 s por padrão, 10 s no carrinho, 0 na cotação (sempre fresca) e ∞ na sessão (só muda por login/logout/401). gcTime de 5 min.
- **Retry**: apenas falhas transitórias (rede, timeout, 5xx), até 2 novas tentativas com backoff de 400 ms → 3 s. 4xx é resposta definitiva. Mutations não repetem sozinhas; a exceção é a criação de pedido, que repete com a **mesma** chave de idempotência.
- **Cancelamento e respostas obsoletas**: o `signal` do Query chega ao Axios. Trocar filtro aborta a requisição anterior e cada resposta só alimenta a própria chave, então uma resposta antiga nunca sobrescreve a atual (testado no cenário `fora-de-ordem`). `placeholderData` mantém a página anterior visível, esmaecida, enquanto a nova carrega.
- **Invalidação após mutations**: as mutations do carrinho devolvem o carrinho e gravam direto no cache (a cotação depende de `cart.version` e é refeita). Favoritos usam **atualização otimista com rollback** e reconciliam no `onSettled`. Perfil e avatar atualizam o perfil e a sessão. Carteiras invalidam a lista.
- A **sessão** não repassa `signal` ao Axios: ela é aguardada por guards (`beforeLoad`) e observada por componentes ao mesmo tempo, e desmontar um observer não pode cancelar a verificação que um guard está esperando.

## Sessão

- Token em `localStorage` (recuperável após refresh), validado no boot por `GET /auth/session`. Expiração padrão de 2 h; 20 s no cenário `sessao-curta`.
- Rotas privadas (`/_auth/*`: checkout, pedidos, perfil, carteiras) são protegidas no `beforeLoad`, que redireciona para `/login?redirect=<destino>`. O destino só é aceito se for caminho interno (`safeRedirect`).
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

- `db.ts`: estado único (usuários, sessões, NFTs, favoritos, carrinhos, cotações, pedidos, idempotência, carteiras, conexões), persistido em `localStorage`. O reset restaura o seed inteiro.
- `seed.ts`: 48 NFTs, 12 artistas, 1 a 3 edições por NFT, 3 redes, 2 usuários e 3 cupons, gerados por PRNG semeado (mulberry32): mesma semente, mesmos dados. As artes são SVGs gerados pela mesma semente (`scripts/generate-assets.mjs`) e versionados em `public/assets`.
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

- **O arquivo do Figma não foi acessado nesta implementação** (o ambiente não tinha acesso ao Figma). A identidade segue o padrão do template de NFT Marketplace referenciado: fundo `#2B2B2B`, superfícies `#3B3B3B`, roxo `#A259FF`, Work Sans para texto e Space Mono para dados, raios de 20 px. Os tokens estão centralizados em `src/index.css` (`@theme`) para ajuste fino contra o Figma.
- **Ajustes de contraste (AA)**: o botão primário usa `#9645F5` (branco sobre `#A259FF` dá 3,9:1; sobre `#9645F5`, 4,7:1). O texto secundário `#858584` foi clareado para `#B8B8B7` (≥ 4,8:1 nas três superfícies) e o vermelho de erro para `#FF9B9B`.
- **Assets substituídos**: as artes dos NFTs, o hero e os avatares são SVGs generativos determinísticos (`scripts/generate-assets.mjs`), versionados e servidos localmente. As fontes são servidas de `public/fonts` (Work Sans 400/600, Space Mono 400/700), sem dependência de rede.
- **Hero da página inicial**: arte estática do layout. Os destaques vêm da API numa faixa logo abaixo. Isso mantém o elemento de LCP independente da camada de dados (veja Performance).
- **Decisões de UX**:
  - Filtros ativos aparecem como chips removíveis acima dos resultados, e o botão "Filtros" (mobile) mostra a contagem: o estado da URL fica visível mesmo com o painel fechado.
  - Campos de formulário são brancos (login, cadastro, pagamento); os controles do catálogo (rede, preço, ordenação) usam a variante escura para não competir com as obras. O `<select>` continua nativo (teclado e leitores de tela), só com a aparência ajustada.
  - Valores em ETH nunca quebram linha e usam algarismos tabulares (Space Mono), para comparar preços e totais na vertical.
  - No mobile, as ações de compra do detalhe ocupam a largura toda, com 48 px de altura; o CTA do hero também.
  - Botões têm transição e feedback de pressionado; cards elevam no hover e no foco por teclado. Tudo respeita `prefers-reduced-motion`.
  - Obras esgotadas ficam com a imagem atenuada, além do texto "Esgotado" (a cor não é o único indicador).
- **Fora do escopo** (rankings, atividade, ofertas, suporte, newsletter): aparecem como indisponíveis, sem simular sucesso.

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
| Hero estático com `preload` | LCP mobile da página inicial 3,9 s → ~0,8 s |

**Abaixo da meta: detalhe do NFT, mobile (≈ 88).** No detalhe, o elemento de LCP é a imagem da obra, que é **dado da API**. Num carregamento a frio (Lighthouse limpa o storage), a primeira resposta REST só existe depois de: baixar o bundle principal → baixar e avaliar a camada de mocks → registrar e ativar o Service Worker do MSW → responder `GET /nfts/:id` → baixar a imagem. Com 4G lento e CPU 4× simulados, o Lighthouse estima ~3,8 s para essa cadeia serial, enquanto o LCP **observado** é ~0,5 s. Num backend real, a cadeia perde as etapas do MSW. Alternativas descartadas por contornarem o contrato ou simplificarem a página só para pontuar: pré-renderizar o detalhe, deduzir a URL da imagem pelo id, ou trocar a obra por um placeholder estático. Desktop fica ≥ 99 nas duas páginas; Accessibility, Best Practices e SEO ficam em 100 em todos os perfis.

## Limitações conhecidas

- As baselines visuais versionadas são do Windows (`-win32`). Em Linux, o CI gera as que faltarem e publica como artefato.
- A conexão de carteira é simulada (sem extensão real). Hash de transação e link do explorador são fictícios.
- O estado do servidor simulado vive no `localStorage` de cada navegador: duas abas compartilham dados, mas eventos só chegam à aba que mudou o estado.
- Não há SSR. O SEO depende de título e descrição estáticos (o índice é 100 nas páginas auditadas).
