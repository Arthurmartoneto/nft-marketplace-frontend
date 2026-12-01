/**
 * Cliente Socket.IO e reconciliação com o cache do TanStack Query.
 *
 * Garantias:
 *  - duplicatas (mesmo `id`) são descartadas;
 *  - eventos com `version` ≤ versão conhecida do recurso não regridem o estado;
 *  - `order.updated` de outro usuário é descartado (e o servidor nem envia);
 *  - ao reconectar, os recursos ativos são reconciliados via REST;
 *  - logout/troca de usuário encerra o socket e seus listeners.
 */
import type { Socket } from 'socket.io-client'
import type { QueryClient } from '@tanstack/react-query'
import {
  NftUpdatedEvent,
  OrderUpdatedEvent,
  type CatalogPage,
  type Cart,
  type NftDetail,
  type NftSummary,
  type Order,
} from '@/contracts'
import { whenMocksReady } from '@/api/client'
import { keys } from '@/api/queries'
import { announce } from '@/lib/announcer'

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL ?? 'wss://realtime.nft-market.mock'

export type RealtimeStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'offline'

type Listener = (s: RealtimeStatus) => void

class RealtimeClient {
  private socket: Socket | null = null
  private qc: QueryClient | null = null
  private userId: string | null = null
  private seen = new Set<string>()
  private seenOrder: string[] = []
  /** Maior versão já aplicada por recurso ("nft:id" / "order:id"). */
  private versions = new Map<string, number>()
  private listeners = new Set<Listener>()
  private status: RealtimeStatus = 'idle'
  private generation = 0

  init(qc: QueryClient) {
    this.qc = qc
  }

  getStatus = () => this.status
  subscribe = (fn: Listener) => {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }
  private setStatus(s: RealtimeStatus) {
    this.status = s
    for (const l of this.listeners) l(s)
  }

  /** (Re)conecta para a sessão atual. Chamado no boot, login, logout e troca de usuário. */
  async connect(token: string | null, userId: string | null) {
    const gen = ++this.generation
    this.disconnect()
    this.userId = userId
    await whenMocksReady()
    // Import tardio: o engine.io guarda a referência a WebSocket ao carregar o módulo,
    // então ele precisa ser avaliado DEPOIS de o MSW instalar a interceptação.
    const { io } = await import('socket.io-client')
    if (gen !== this.generation) return // outra sessão assumiu enquanto esperávamos

    this.setStatus('connecting')
    const socket = io(SOCKET_URL, {
      // O binding do MSW só suporta WebSocket (sem long-polling).
      transports: ['websocket'],
      auth: token ? { token } : {},
      reconnectionDelay: 500,
      reconnectionDelayMax: 4_000,
      // Tentativa que não abre nem falha (servidor caindo no meio do handshake) é abandonada em 4 s,
      // em vez dos 20 s padrão: a reconexão volta ao ciclo de backoff.
      timeout: 4_000,
    })
    this.socket = socket

    let connectedOnce = false
    socket.on('connect', () => {
      this.setStatus('connected')
      if (connectedOnce) this.reconcile()
      connectedOnce = true
    })
    socket.on('disconnect', () => this.setStatus('reconnecting'))
    socket.io.on('reconnect_attempt', () => this.setStatus('reconnecting'))
    socket.io.on('reconnect_failed', () => this.setStatus('offline'))
    socket.on('nft.updated', (raw: unknown) => this.onNftUpdated(raw))
    socket.on('order.updated', (raw: unknown) => this.onOrderUpdated(raw))
  }

  disconnect() {
    if (this.socket) {
      this.socket.removeAllListeners()
      this.socket.io.removeAllListeners()
      this.socket.disconnect()
      this.socket = null
    }
    this.userId = null
    this.versions.clear()
    this.setStatus('idle')
  }

  private firstTime(id: string) {
    if (this.seen.has(id)) return false
    this.seen.add(id)
    this.seenOrder.push(id)
    if (this.seenOrder.length > 1000) this.seen.delete(this.seenOrder.shift()!)
    return true
  }

  /** Aplica só se a versão é mais nova que a conhecida (evento ou REST). */
  private isNewer(key: string, version: number, restVersion?: number) {
    const known = Math.max(this.versions.get(key) ?? -1, restVersion ?? -1)
    if (version <= known) return false
    this.versions.set(key, version)
    return true
  }

  private onNftUpdated(raw: unknown) {
    const parsed = NftUpdatedEvent.safeParse(raw)
    if (!parsed.success || !this.qc) return
    const ev = parsed.data
    if (!this.firstTime(ev.id)) return
    const id = ev.resource.id
    const qc = this.qc
    const detail = qc.getQueryData<NftDetail>(keys.nft(id))
    if (!this.isNewer(`nft:${id}`, ev.version, detail?.version)) return

    const patchSummary = <T extends NftSummary>(n: T): T =>
      n.id === id && n.version < ev.version ? { ...n, floorPriceEth: ev.data.floorPriceEth, available: ev.data.available, version: ev.version } : n

    if (detail && detail.version < ev.version) {
      qc.setQueryData<NftDetail>(keys.nft(id), {
        ...patchSummary(detail),
        editions: detail.editions.map((e) => {
          const u = ev.data.editions.find((x) => x.id === e.id)
          return u ? { ...e, priceEth: u.priceEth, available: u.available } : e
        }),
      })
    }
    qc.setQueriesData<CatalogPage>({ queryKey: ['nfts', 'list'] }, (page) => page && { ...page, items: page.items.map(patchSummary) })
    qc.setQueriesData<{ items: NftSummary[] }>({ queryKey: keys.featured }, (d) => d && { items: d.items.map(patchSummary) })

    // Carrinho: o resumo é calculado pelo servidor → reconcilia via REST e avisa.
    const carts = qc.getQueriesData<Cart>({ queryKey: ['cart'] })
    const inCart = carts.flatMap(([, c]) => c?.items ?? []).find((i) => i.nftId === id)
    if (inCart) {
      const ed = ev.data.editions.find((e) => e.id === inCart.editionId)
      if (ed) {
        const what =
          ed.available === 0
            ? 'esgotou'
            : ed.priceEth !== inCart.unitPriceEth
              ? `mudou de preço para ${ed.priceEth} ETH`
              : ed.available < inCart.quantity
                ? `tem só ${ed.available} unidade(s) disponível(is)`
                : null
        if (what) announce(`${inCart.name} (${inCart.editionName}) ${what}. Resumo atualizado.`, 'warning')
      }
      void qc.invalidateQueries({ queryKey: ['cart'] })
    }
  }

  private onOrderUpdated(raw: unknown) {
    const parsed = OrderUpdatedEvent.safeParse(raw)
    if (!parsed.success || !this.qc) return
    const ev = parsed.data
    // Evento de outra sessão/usuário nunca toca o cache atual.
    if (!this.userId || ev.userId !== this.userId) return
    if (!this.firstTime(ev.id)) return
    const qc = this.qc
    const key = keys.order(this.userId, ev.resource.id)
    const cached = qc.getQueryData<Order>(key)
    if (!this.isNewer(`order:${ev.resource.id}`, ev.version, cached?.version)) return
    // Estados terminais não mudam mais.
    if (cached && cached.status !== 'pending') return
    if (cached) {
      qc.setQueryData<Order>(key, {
        ...cached,
        status: ev.data.status,
        failureReason: ev.data.failureReason,
        txHash: ev.data.txHash,
        version: ev.version,
      })
    }
    // Explorer URL e demais campos vêm do REST (fonte da verdade).
    void qc.invalidateQueries({ queryKey: key })
    if (ev.data.status !== 'pending') {
      void qc.invalidateQueries({ queryKey: keys.pendingOrders(this.userId) })
      void qc.invalidateQueries({ queryKey: ['cart'] })
      void qc.invalidateQueries({ queryKey: keys.nfts })
      announce(ev.data.status === 'confirmed' ? 'Pagamento confirmado.' : 'Pagamento recusado.', ev.data.status === 'confirmed' ? 'success' : 'error')
    }
  }

  /** Após reconexão: o que pode ter mudado offline é buscado de novo no REST. */
  private reconcile() {
    if (!this.qc) return
    void this.qc.invalidateQueries({ queryKey: keys.nfts, refetchType: 'active' })
    void this.qc.invalidateQueries({ queryKey: ['cart'], refetchType: 'active' })
    if (this.userId) void this.qc.invalidateQueries({ queryKey: ['user', this.userId, 'orders'], refetchType: 'active' })
  }
}

export const realtime = new RealtimeClient()
