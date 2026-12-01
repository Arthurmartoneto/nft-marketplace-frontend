# Kurio — NFT Marketplace

**Demo:** https://nft-marketplace-frontend-iota.vercel.app

Solução do [desafio frontend da Jungle Gaming](https://github.com/junglegaming/frontend-challenge): marketplace de NFTs com descoberta, compra e conta do colecionador, em desktop e mobile, com API REST e tempo real (Socket.IO) simulados por MSW.

Decisões de arquitetura, contratos, cache, sessão, reconciliação REST × Socket.IO, limitações e desvios estão em [ARCHITECTURE.md](./ARCHITECTURE.md).

## Stack

React 19 · TypeScript (strict) · Vite 8 · TanStack Router · TanStack Query · Axios · Socket.IO client · Tailwind CSS 4 · shadcn/ui (Radix) · MSW 2 + `@mswjs/socket.io-binding` · Zod (mini) · Playwright · Lighthouse.

## Rodar localmente

Requisitos: Node ≥ 20 e pnpm 10 (`corepack enable`).

```bash
pnpm install
pnpm dev            # http://localhost:5173 com mocks
```

| Comando | O que faz |
| --- | --- |
| `pnpm dev` | Desenvolvimento com mocks (MSW REST + Socket.IO) |
| `pnpm build` | Verificação de tipos + build otimizado em `dist/` (mocks incluídos) |
| `pnpm preview` | Serve o build em http://localhost:4173 |
| `pnpm typecheck` | `tsc` em modo strict (app, testes e configs) |
| `pnpm lint` | ESLint (TypeScript + regras de hooks do React) |
| `pnpm test:e2e` | Playwright (Chromium desktop 1440 px + mobile 390 px); sobe build + preview sozinho |
| `pnpm test:e2e:update` | Regenera as baselines de regressão visual |
| `pnpm lighthouse` | Auditoria Lighthouse (precisa de `pnpm build && pnpm preview` rodando) |

Relatório HTML do Playwright: `pnpm exec playwright show-report`. Traces, vídeo e screenshot ficam em `test-results/` para testes que falharem.

## Variáveis de ambiente

Versionadas em `.env.development` e `.env.production` (não há segredos); `.env.example` documenta.

| Variável | Padrão | Uso |
| --- | --- | --- |
| `VITE_ENABLE_MOCKS` | `true` | Ativa a camada MSW (REST + Socket.IO). Obrigatória no build de demonstração. |
| `VITE_API_URL` | `https://api.nft-market.mock` | Origem da API REST (interceptada pelo MSW). |
| `VITE_SOCKET_URL` | `wss://realtime.nft-market.mock` | Origem do Socket.IO (interceptada pelo MSW). |

## Credenciais fictícias

| Usuário | E-mail | Senha | Observação |
| --- | --- | --- | --- |
| Ana Ribeiro | `ana@nftmarket.test` | `Senha123` | Carteiras principal e secundária cadastradas, 2 favoritos |
| Bruno Costa | `bruno@nftmarket.test` | `Senha123` | Sem carteiras (bom para testar o cadastro) |

Senhas são guardadas com PBKDF2-SHA-256 + sal (Web Crypto), nunca em claro.

"Continuar com Google/Facebook" é um login social **simulado**: entra em `Colecionador Google` ou `Colecionador Facebook`, contas de demonstração criadas no primeiro acesso (sem carteiras e sem senha local). "Esqueceu a senha?" não envia e-mail: o diálogo oferece as duas contas acima.

Cupons: `BEMVINDO10` (10%), `JUNGLE20` (20%), `EXPIRADO15` (expirado). Qualquer outro código é inválido.

## Cenários simulados e reset

O botão **Cenário** (canto inferior esquerdo) troca o cenário e oferece **Resetar tudo**, que restaura o seed (catálogo, usuários, carrinhos, pedidos) e volta ao cenário escolhido. Também dá para selecionar pela URL: `/?scenario=lento`.

| Cenário | Efeito |
| --- | --- |
| `padrao` | Sucesso, latência variável 120–450 ms (PRNG semeado: sempre a mesma sequência) |
| `vazio` | Catálogo sem resultados |
| `lento` | Latência de 2,5–4 s (skeletons) |
| `fora-de-ordem` | Consultas do catálogo alternam 2,5 s e 150 ms: a antiga chega por último |
| `falha-conexao` | As 3 primeiras leituras de catálogo/detalhe falham sem resposta |
| `erro-servidor` | As 3 primeiras leituras de catálogo/detalhe retornam 503 |
| `sessao-curta` | Sessões expiram 20 s após o login |
| `sem-permissao` | Rotas privadas respondem 403 |
| `preco-alterado` | Ao enviar o pedido, o preço do 1º item sobe 10% |
| `esgotado` | Ao enviar o pedido, a edição do 1º item esgota |
| `timeout-pedido` | O pedido é criado, mas a 1ª resposta demora 15 s (cliente estoura o timeout e recupera pela idempotência) |
| `pagamento-recusado` | O pedido termina recusado |
| `carteira-recusa` | A conexão com a carteira é recusada |

### Reproduzir os fluxos de falha

No console do navegador, `window.__mock` controla o **servidor simulado** (os efeitos chegam à UI pelas respostas REST e pelos eventos do socket, nunca escrevendo no cache):

```js
__mock.updateNft('nft-002', { priceEth: '1.5' })        // preço muda → nft.updated
__mock.updateNft('nft-003', { available: 0 })           // esgota → nft.updated
__mock.failNext('PUT /me/favorites/:nftId', 500)         // próxima mutation falha (rollback otimista)
__mock.failNext('GET /nfts', 'network', 3)               // falha de rede nas próximas 3 leituras
__mock.expireSessions()                                  // sessão expira no meio da navegação
__mock.disconnect(true); __mock.reconnect()              // derruba o socket e volta (reconciliação via REST)
__mock.holdOrders(); __mock.settleOrder('ord_1001')      // pedido fica pendente até liquidar
__mock.emitDuplicate('nft', 'nft-002')                   // evento duplicado (ignorado)
__mock.emitStale('nft', 'nft-002')                       // evento com versão antiga (ignorado)
__mock.reset()                                           // seed inicial
```

Roteiros manuais rápidos:

- **Preço muda no checkout:** entre como Ana, adicione um NFT, vá até a revisão do pagamento e rode `__mock.updateNft('<id>', { priceEth: '9' })`. A interface avisa, atualiza o resumo e bloqueia a confirmação até você aceitar os novos valores.
- **Timeout com idempotência:** cenário `timeout-pedido`, finalize uma compra: o cliente reenvia com a mesma `Idempotency-Key` e chega ao mesmo pedido (há um só em `__mock.orders()`).
- **Pedido pendente + queda:** `__mock.holdOrders()` antes de confirmar, depois `__mock.disconnect(true)` e recarregue a página: o pedido segue pendente, sem compra duplicada. `__mock.settleOrder(id)` + `__mock.reconnect()` confirma.

## Testes E2E

77 cenários em `tests/e2e/` (108 execuções): todos em Chromium desktop (1440 × 900) e os marcados `@mobile` também em mobile (390 × 844). Cada teste roda em contexto novo (localStorage, Service Worker e mocks zerados); latência, relógio (`page.clock`) e disparo de eventos são controlados pelo teste.

| # | Exigência | Spec |
| --- | --- | --- |
| 1 | Busca, filtros, ordenação, paginação, histórico | `catalog.spec.ts` |
| 2 | Acesso direto ao detalhe, inexistente | `catalog.spec.ts` |
| 3 | Cadastro, login, expiração, logout, troca de usuário | `auth.spec.ts` |
| 4 | Favoritos com falha e recuperação | `cart.spec.ts` |
| 5 | Carrinho, cupom, refresh e login | `cart.spec.ts` |
| 6 | Compra completa até o recibo | `checkout.spec.ts` |
| 7 | Pagamento recusado, clique repetido, timeout | `checkout.spec.ts` |
| 8 | Perfil, avatar, senha, carteiras | `account.spec.ts` |
| 9 | Preço/disponibilidade via Socket.IO no checkout | `checkout.spec.ts` |
| 10 | Duplicatas, eventos antigos, desconexão, pedido pendente | `realtime.spec.ts` |
| 11 | Teclado, foco em diálogos, validação | `a11y.spec.ts` |
| 12 | Skeletons, falha e nova tentativa | `catalog.spec.ts` |
| — | Menu da conta, atividade, lista de interesse, ofertas, download de recibo, remoção de avatar, recuperação de senha, login social, isolamento entre usuários | `account-extras.spec.ts` |
| — | Criadores, Aprenda, rodapé (links e newsletter), abas e compartilhamento do detalhe, busca na barra inferior | `public-extras.spec.ts` |

**Regressão visual:** `visual.spec.ts` (início, detalhe, carrinho, pagamento × desktop/mobile). As baselines em `tests/e2e/visual.spec.ts-snapshots/` são específicas do SO (sufixo `-win32`/`-linux`). O CI gera as de Linux que faltarem e publica como artefato; para versioná-las, rode `pnpm test:e2e:update` no mesmo ambiente.

## Lighthouse

`pnpm build && pnpm preview` e, em outro terminal, `pnpm lighthouse`. Configuração versionada em `lighthouse/config.json`; resultados (medianas de 3 medições, LCP/CLS/TBT, versões e ambiente) em [`lighthouse/RESULTS.md`](./lighthouse/RESULTS.md) e relatórios HTML/JSON em `lighthouse/reports/`. Análise e justificativas em [ARCHITECTURE.md › Performance](./ARCHITECTURE.md#performance).

## Deploy

**Produção:** https://nft-marketplace-frontend-iota.vercel.app

Vercel (`vercel.json`): build `pnpm build`, saída `dist`, rewrite de SPA para acesso direto e refresh de qualquer rota. Netlify também funciona (`public/_redirects`). Os mocks são ativados por `.env.production`, então a versão publicada tem a API e o tempo real simulados.
