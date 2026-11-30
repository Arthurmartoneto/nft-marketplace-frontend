/**
 * Cenários de rede e de negócio. Selecionados por `?scenario=<id>` (persistido em
 * localStorage), pelo painel de mocks ou por `window.__mock.setScenario()` nos testes.
 * Latência vem de um PRNG semeado: a mesma sequência de requisições produz os mesmos atrasos.
 */
import { mulberry32 } from './prng'

export type FailureKind = number | 'network'

export interface Scenario {
  id: string
  label: string
  description: string
  latency: [min: number, max: number]
  /** Catálogo sempre vazio. */
  emptyCatalog?: boolean
  /** Latência do catálogo alterna lenta/rápida para provocar respostas fora de ordem. */
  outOfOrder?: boolean
  /** Falhas nas N primeiras requisições de leitura do catálogo/detalhe. */
  readFailures?: { kind: FailureKind; times: number }
  sessionTtlMs?: number
  forbiddenPrivate?: boolean
  orderOutcome: 'confirmed' | 'rejected'
  orderSettleMs: number
  /** Primeira criação de pedido responde só depois do timeout do cliente. */
  orderCreateTimeout?: boolean
  /** No envio do pedido, o preço do 1º item sobe 10% (uma vez). */
  priceChangeOnSubmit?: boolean
  /** No envio do pedido, a edição do 1º item esgota (uma vez). */
  soldOutOnSubmit?: boolean
  /** Conexão com a carteira é recusada. */
  walletRejects?: boolean
}

const base: Omit<Scenario, 'id' | 'label' | 'description'> = {
  latency: [120, 450],
  orderOutcome: 'confirmed',
  orderSettleMs: 2500,
}

export const SCENARIOS: Scenario[] = [
  { ...base, id: 'padrao', label: 'Padrão', description: 'Sucesso com latência variável de 120–450 ms.' },
  { ...base, id: 'vazio', label: 'Catálogo vazio', description: 'Toda busca retorna zero resultados.', emptyCatalog: true },
  { ...base, id: 'lento', label: 'Rede lenta', description: 'Latência de 2,5–4 s em todas as chamadas.', latency: [2500, 4000] },
  {
    ...base,
    id: 'fora-de-ordem',
    label: 'Respostas fora de ordem',
    description: 'Consultas do catálogo alternam 2,5 s e 150 ms: a mais antiga chega por último.',
    outOfOrder: true,
  },
  {
    ...base,
    id: 'falha-conexao',
    label: 'Falha de conexão',
    description: 'As 3 primeiras leituras do catálogo/detalhe falham sem resposta; a 4ª funciona.',
    readFailures: { kind: 'network', times: 3 },
  },
  {
    ...base,
    id: 'erro-servidor',
    label: 'Erro 503',
    description: 'As 3 primeiras leituras do catálogo/detalhe retornam 503; a 4ª funciona.',
    readFailures: { kind: 503, times: 3 },
  },
  { ...base, id: 'sessao-curta', label: 'Sessão expira em 20 s', description: 'Sessões novas expiram 20 s após o login.', sessionTtlMs: 20_000 },
  { ...base, id: 'sem-permissao', label: 'Acesso negado', description: 'Rotas privadas respondem 403.', forbiddenPrivate: true },
  { ...base, id: 'preco-alterado', label: 'Preço muda no envio', description: 'Ao enviar o pedido, o preço do 1º item sobe 10%.', priceChangeOnSubmit: true },
  { ...base, id: 'esgotado', label: 'Edição esgota no envio', description: 'Ao enviar o pedido, a edição do 1º item esgota.', soldOutOnSubmit: true },
  {
    ...base,
    id: 'timeout-pedido',
    label: 'Timeout após criar pedido',
    description: 'O pedido é criado, mas a 1ª resposta demora 15 s; a nova tentativa recupera o mesmo pedido.',
    orderCreateTimeout: true,
  },
  { ...base, id: 'pagamento-recusado', label: 'Pagamento recusado', description: 'O pedido termina recusado.', orderOutcome: 'rejected' },
  { ...base, id: 'carteira-recusa', label: 'Carteira recusa', description: 'A conexão com a carteira é recusada.', walletRejects: true },
]

const STORAGE_KEY = 'nftm:scenario'

export function getScenarioId(): string {
  return localStorage.getItem(STORAGE_KEY) ?? 'padrao'
}

export function getScenario(): Scenario {
  const id = getScenarioId()
  return SCENARIOS.find((s) => s.id === id) ?? SCENARIOS[0]!
}

export function setScenarioId(id: string) {
  if (!SCENARIOS.some((s) => s.id === id)) throw new Error(`Cenário desconhecido: ${id}`)
  localStorage.setItem(STORAGE_KEY, id)
  resetRuntime()
}

/** Lê `?scenario=` da URL na inicialização. */
export function applyScenarioFromUrl() {
  const id = new URLSearchParams(location.search).get('scenario')
  if (id && SCENARIOS.some((s) => s.id === id)) setScenarioId(id)
}

/* ---------------- estado de execução (não persistido) ---------------- */

let rng = mulberry32(1)
let readCount = 0
let catalogCount = 0
const oneShot = new Set<string>()
/** Falhas forçadas pelos testes: chave "METHOD /path" → fila de falhas. */
const forced = new Map<string, FailureKind[]>()
/** Atraso fixo forçado (testes que controlam latência). */
let fixedLatency: number | null = null
/** Pedidos novos ficam pendentes até liquidação manual (testes). */
let holdOrders = false

export const setHoldOrders = (v: boolean) => {
  holdOrders = v
}
export const ordersHeld = () => holdOrders

export function resetRuntime() {
  rng = mulberry32(7)
  readCount = 0
  catalogCount = 0
  oneShot.clear()
  forced.clear()
  fixedLatency = null
  holdOrders = false
}
resetRuntime()

export function nextLatency(kind: 'catalog' | 'other' = 'other'): number {
  if (fixedLatency !== null) return fixedLatency
  const s = getScenario()
  if (kind === 'catalog' && s.outOfOrder) return catalogCount++ % 2 === 0 ? 2500 : 150
  const [min, max] = s.latency
  return Math.round(min + rng() * (max - min))
}

export function setFixedLatency(ms: number | null) {
  fixedLatency = ms
}

/** Falha de leitura do cenário (contador global, determinístico). */
export function nextReadFailure(): FailureKind | null {
  const f = getScenario().readFailures
  if (!f) return null
  return readCount++ < f.times ? f.kind : null
}

/** Efeitos de cenário que acontecem só uma vez por reset. */
export function once(key: string): boolean {
  if (oneShot.has(key)) return false
  oneShot.add(key)
  return true
}

export function forceFailure(route: string, kind: FailureKind, times = 1) {
  forced.set(route, [...(forced.get(route) ?? []), ...Array<FailureKind>(times).fill(kind)])
}

export function clearForcedFailures(route?: string) {
  if (route) forced.delete(route)
  else forced.clear()
}

export function takeForcedFailure(route: string): FailureKind | null {
  const queue = forced.get(route)
  if (!queue?.length) return null
  return queue.shift() ?? null
}
