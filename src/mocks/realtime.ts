/**
 * Lado "servidor" do Socket.IO simulado. O MSW intercepta o WebSocket aberto pelo
 * socket.io-client e o @mswjs/socket.io-binding faz o (de)encode do protocolo.
 *
 * Limitações do binding (documentadas no ARCHITECTURE.md):
 *  - só transporte WebSocket (o cliente usa `transports: ['websocket']`);
 *  - só namespace "/", sem acks, rooms ou binário;
 *  - o binding não envia ping: emitimos o ping do Engine.IO ("2") aqui, senão o
 *    cliente derruba a conexão após pingInterval + pingTimeout.
 */
import { ws } from 'msw'
import { toSocketIo } from '@mswjs/socket.io-binding'
import type { NftDetail, NftUpdatedEvent, OrderUpdatedEvent, RealtimeEvent } from '@/contracts'
import { db, persist } from './db'

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL ?? 'wss://realtime.nft-market.mock'
const PING_INTERVAL = 20_000

interface Conn {
  id: number
  userId: string | null
  emit: (event: string, payload: unknown) => void
  close: () => void
}

const connections = new Map<number, Conn>()
let connSeq = 0
let online = true
const lastEvents = new Map<string, RealtimeEvent>()

/**
 * O MSW (≥ 2.1x) remove o prefixo "/socket.io/" do path antes de casar o handler,
 * então o link aponta para a origem do servidor Socket.IO, não para "/socket.io/".
 */
export const realtimeLink = ws.link(`${SOCKET_URL}/*`)

export const realtimeHandler = realtimeLink.addEventListener('connection', (connection) => {
  if (!online) {
    // Servidor "fora do ar": recusa a conexão; o cliente tenta de novo com backoff.
    queueMicrotask(() => connection.client.close(1011, 'unavailable'))
    return
  }
  const io = toSocketIo(connection)
  const id = ++connSeq
  const conn: Conn = {
    id,
    userId: null,
    emit: (event, payload) => io.client.emit(event, payload),
    close: () => connection.client.close(),
  }
  connections.set(id, conn)

  // Pacote CONNECT do cliente: "40{...auth}". O token identifica o usuário.
  connection.client.addEventListener('message', (event) => {
    if (typeof event.data !== 'string' || !event.data.startsWith('40')) return
    try {
      const auth = JSON.parse(event.data.slice(2) || '{}') as { token?: string }
      const session = auth.token ? db().sessions[auth.token] : undefined
      conn.userId = session && Date.parse(session.expiresAt) > Date.now() ? session.userId : null
    } catch {
      conn.userId = null
    }
  })

  const ping = setInterval(() => connection.client.send('2'), PING_INTERVAL)
  connection.client.addEventListener('close', () => {
    clearInterval(ping)
    connections.delete(id)
  })
})

function nextEventId() {
  const s = db()
  s.eventSeq += 1
  persist()
  return `evt_${String(s.eventSeq).padStart(6, '0')}`
}

function deliver(event: RealtimeEvent) {
  lastEvents.set(`${event.resource.type}:${event.resource.id}`, event)
  for (const c of connections.values()) {
    if (event.type === 'order.updated' && c.userId !== event.userId) continue
    c.emit(event.type, event)
  }
}

export function emitNftUpdated(nft: NftDetail) {
  const event: NftUpdatedEvent = {
    id: nextEventId(),
    type: 'nft.updated',
    occurredAt: new Date().toISOString(),
    version: nft.version,
    resource: { type: 'nft', id: nft.id },
    data: {
      floorPriceEth: nft.floorPriceEth,
      available: nft.available,
      editions: nft.editions.map((e) => ({ id: e.id, priceEth: e.priceEth, available: e.available })),
    },
  }
  deliver(event)
}

export function emitOrderUpdated(order: { id: string; userId: string; version: number; status: OrderUpdatedEvent['data']['status']; failureReason: string | null; txHash: string | null }) {
  const event: OrderUpdatedEvent = {
    id: nextEventId(),
    type: 'order.updated',
    occurredAt: new Date().toISOString(),
    version: order.version,
    userId: order.userId,
    resource: { type: 'order', id: order.id },
    data: { status: order.status, failureReason: order.failureReason, txHash: order.txHash },
  }
  deliver(event)
}

/* ------------------------- controles de teste ------------------------- */

/** Reenvia o último evento do recurso com o mesmo id (duplicata). */
export function emitDuplicate(resourceType: 'nft' | 'order', id: string) {
  const ev = lastEvents.get(`${resourceType}:${id}`)
  if (!ev) return false
  deliver(ev)
  return true
}

/** Emite um evento novo (id inédito) mas com versão antiga e dados antigos. */
export function emitStale(event: RealtimeEvent) {
  for (const c of connections.values()) {
    if (event.type === 'order.updated' && c.userId !== event.userId) continue
    c.emit(event.type, event)
  }
}

export function lastEventFor(resourceType: 'nft' | 'order', id: string) {
  return lastEvents.get(`${resourceType}:${id}`) ?? null
}

/** Derruba todas as conexões; com `stayOffline`, recusa reconexões até `setRealtimeOnline(true)`. */
export function dropConnections(stayOffline = false) {
  online = !stayOffline
  for (const c of connections.values()) c.close()
  connections.clear()
}

export function setRealtimeOnline(value: boolean) {
  online = value
}

export function connectionCount() {
  return connections.size
}

export function resetRealtime() {
  online = true
  lastEvents.clear()
}
