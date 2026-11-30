/**
 * Ativação da camada de mocks no navegador e API de controle `window.__mock`,
 * usada pelo painel de cenários e pelos testes Playwright. Os controles mudam o
 * estado do *servidor* simulado; os efeitos chegam à UI pelas respostas REST e
 * pelos eventos Socket.IO — nunca escrevendo direto no cache do cliente.
 */
import { setupWorker } from 'msw/browser'
import type { RealtimeEvent } from '@/contracts'
import { db, loadDb, persist, resetDb } from './db'
import { clearTimers, resumeOrders, settleOrder, updateEdition } from './domain'
import { handlers } from './handlers'
import {
  connectionCount,
  dropConnections,
  emitDuplicate,
  emitStale,
  lastEventFor,
  resetRealtime,
  setRealtimeOnline,
} from './realtime'
import {
  SCENARIOS,
  applyScenarioFromUrl,
  clearForcedFailures,
  forceFailure,
  getScenarioId,
  resetRuntime,
  setFixedLatency,
  setHoldOrders,
  setScenarioId,
  type FailureKind,
} from './scenarios'

export const worker = setupWorker(...handlers)

const controls = {
  scenarios: SCENARIOS,
  getScenario: getScenarioId,
  /** Troca o cenário (efeitos "uma vez" e falhas forçadas são reiniciados). */
  setScenario: (id: string) => setScenarioId(id),
  /** Restaura o seed e o cenário padrão. Recarregue a página em seguida. */
  async reset(scenario = 'padrao') {
    clearTimers()
    await resetDb()
    resetRealtime()
    setScenarioId(scenario)
    for (const k of Object.keys(localStorage)) if (k.startsWith('nftm:client:')) localStorage.removeItem(k)
  },
  /** Próximas `times` chamadas da rota falham. Ex.: failNext('PUT /me/favorites/:nftId', 500). */
  failNext: (route: string, kind: FailureKind, times = 1) => forceFailure(route, kind, times),
  /** Remove falhas forçadas (de uma rota ou todas). */
  clearFailures: (route?: string) => clearForcedFailures(route),
  setLatency: (ms: number | null) => setFixedLatency(ms),
  /** Altera preço/estoque no servidor e emite `nft.updated`. */
  updateNft: (nftId: string, patch: { editionId?: string; priceEth?: string; available?: number }) =>
    updateEdition(nftId, patch.editionId ?? null, patch).version,
  getNft: (nftId: string) => structuredClone(db().nfts[nftId]),
  /** Reenvia o último evento do recurso (mesmo id). */
  emitDuplicate: (type: 'nft' | 'order', id: string) => emitDuplicate(type, id),
  /** Emite um evento com id novo e versão antiga. */
  emitStale(type: 'nft' | 'order', id: string, versionsBack = 1) {
    const last = lastEventFor(type, id)
    if (!last) return false
    const stale = structuredClone(last) as RealtimeEvent
    stale.id = `${last.id}-stale`
    stale.version = Math.max(0, last.version - versionsBack)
    if (stale.type === 'nft.updated') {
      stale.data.available = stale.data.available + 5
      stale.data.editions = stale.data.editions.map((e) => ({ ...e, available: e.available + 5 }))
    }
    if (stale.type === 'order.updated') {
      stale.data = { status: 'pending', failureReason: null, txHash: null }
    }
    emitStale(stale)
    return true
  },
  /** Derruba as conexões Socket.IO; com `stayOffline`, recusa reconexões. */
  disconnect: (stayOffline = false) => dropConnections(stayOffline),
  reconnect: () => setRealtimeOnline(true),
  connections: () => connectionCount(),
  /** Liquida imediatamente um pedido pendente. */
  settleOrder: (orderId: string) => settleOrder(orderId),
  /** Bloqueia a liquidação automática (pedido fica pendente até settleOrder). */
  holdOrders() {
    setHoldOrders(true)
    clearTimers()
    for (const o of Object.values(db().orders)) if (o.status === 'pending') o.settleAt = Number.MAX_SAFE_INTEGER
    persist()
  },
  orders: () => Object.values(db().orders).map((o) => ({ id: o.id, status: o.status, userId: o.userId, key: o.idempotencyKey })),
  /** Expira todas as sessões ativas no servidor. */
  expireSessions() {
    for (const s of Object.values(db().sessions)) s.expiresAt = new Date(Date.now() - 1000).toISOString()
    persist()
  },
}

export type MockControls = typeof controls

declare global {
  interface Window {
    __mock?: MockControls
  }
}

export async function startMocks() {
  applyScenarioFromUrl()
  resetRuntime()
  await loadDb()
  window.__mock = controls
  await worker.start({
    onUnhandledRequest(request, print) {
      const url = new URL(request.url)
      // Assets locais e módulos do Vite não são da API.
      if (url.origin === location.origin) return
      print.warning()
    },
    quiet: import.meta.env.PROD,
  })
  resumeOrders()
}
