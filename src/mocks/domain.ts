/**
 * Regras de negócio do servidor simulado. Os handlers HTTP só traduzem
 * request/response; tudo que muda estado passa por aqui, e toda mudança que
 * afeta um recurso observável emite o evento Socket.IO correspondente.
 */
import type { Cart, CartItem, Coupon, Network, NftDetail, NftSummary, Quote, QuoteLine } from '@/contracts'
import { addEth, bpsOf, compareEth, mulEth, subEth } from '@/lib/eth'
import { db, nextSeq, persist, randomId, type CartRecord, type OrderRecord } from './db'
import { emitNftUpdated, emitOrderUpdated } from './realtime'
import { getScenario, ordersHeld } from './scenarios'
import { NETWORK_FEE, coupons } from './seed'

export class DomainError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields?: Record<string, string>,
    public details?: unknown,
  ) {
    super(message)
  }
}

/* ------------------------------- NFTs ------------------------------- */

export function toSummary(n: NftDetail): NftSummary {
  return {
    id: n.id,
    name: n.name,
    imageUrl: n.imageUrl,
    artist: n.artist,
    category: n.category,
    network: n.network,
    floorPriceEth: n.floorPriceEth,
    available: n.available,
    likes: n.likes,
    createdAt: n.createdAt,
    version: n.version,
  }
}

function recompute(n: NftDetail) {
  const avail = n.editions.filter((e) => e.available > 0)
  const pool = avail.length ? avail : n.editions
  n.floorPriceEth = pool.reduce((min, e) => (compareEth(e.priceEth, min) < 0 ? e.priceEth : min), pool[0]!.priceEth)
  n.available = n.editions.reduce((s, e) => s + e.available, 0)
}

/** Altera preço/estoque de uma edição, incrementa a versão e emite `nft.updated`. */
export function updateEdition(nftId: string, editionId: string | null, patch: { priceEth?: string; available?: number }) {
  const nft = db().nfts[nftId]
  if (!nft) throw new DomainError(404, 'NOT_FOUND', 'NFT não encontrado')
  const edition = editionId ? nft.editions.find((e) => e.id === editionId) : nft.editions[0]
  if (!edition) throw new DomainError(404, 'NOT_FOUND', 'Edição não encontrada')
  if (patch.priceEth !== undefined) edition.priceEth = patch.priceEth
  if (patch.available !== undefined) edition.available = Math.max(0, Math.min(edition.supply, patch.available))
  recompute(nft)
  nft.version += 1
  persist()
  emitNftUpdated(nft)
  return nft
}

/* ------------------------------ Carrinho ------------------------------ */

export function getOrCreateCart(cartId: string | null, userId: string | null): CartRecord {
  const s = db()
  if (userId) {
    const id = s.userCarts[userId]
    if (id && s.carts[id]) return s.carts[id]
    const cart: CartRecord = { id: randomId('cart'), ownerId: userId, items: [], couponCode: null, coupon: null, version: 0 }
    s.carts[cart.id] = cart
    s.userCarts[userId] = cart.id
    persist()
    return cart
  }
  if (cartId && s.carts[cartId] && s.carts[cartId].ownerId === null) return s.carts[cartId]
  const cart: CartRecord = { id: randomId('cart'), ownerId: null, items: [], couponCode: null, coupon: null, version: 0 }
  s.carts[cart.id] = cart
  persist()
  return cart
}

/** Projeção pública: preço e estoque sempre atuais do catálogo. */
export function cartView(cart: CartRecord): Cart {
  const s = db()
  const items: CartItem[] = cart.items.flatMap((i) => {
    const nft = s.nfts[i.nftId]
    const ed = nft?.editions.find((e) => e.id === i.editionId)
    if (!nft || !ed) return []
    return [{ ...i, name: nft.name, editionName: ed.name, imageUrl: nft.imageUrl, network: nft.network, unitPriceEth: ed.priceEth, available: ed.available, maxPerOrder: ed.maxPerOrder }]
  })
  return { id: cart.id, ownerId: cart.ownerId, items, couponCode: cart.couponCode, version: cart.version }
}

function editionOf(nftId: string, editionId: string) {
  const nft = db().nfts[nftId]
  if (!nft) throw new DomainError(404, 'NOT_FOUND', 'NFT não encontrado')
  const ed = nft.editions.find((e) => e.id === editionId)
  if (!ed) throw new DomainError(404, 'NOT_FOUND', 'Edição não encontrada')
  return { nft, ed }
}

function checkQuantity(nftId: string, editionId: string, quantity: number) {
  const { ed } = editionOf(nftId, editionId)
  if (ed.available === 0) throw new DomainError(409, 'EDITION_UNAVAILABLE', 'Esta edição está esgotada.')
  if (quantity > ed.maxPerOrder)
    throw new DomainError(422, 'QUANTITY_LIMIT', `Limite de ${ed.maxPerOrder} por pedido nesta edição.`, { quantity: `Máximo ${ed.maxPerOrder}` })
  if (quantity > ed.available)
    throw new DomainError(409, 'AVAILABILITY_CONFLICT', `Só restam ${ed.available} unidade(s) desta edição.`, { quantity: `Disponível: ${ed.available}` })
}

function touch(cart: CartRecord) {
  cart.version += 1
  persist()
}

export function addToCart(cart: CartRecord, nftId: string, editionId: string, quantity: number) {
  const existing = cart.items.find((i) => i.nftId === nftId && i.editionId === editionId)
  const total = (existing?.quantity ?? 0) + quantity
  checkQuantity(nftId, editionId, total)
  if (existing) existing.quantity = total
  else {
    const { nft, ed } = editionOf(nftId, editionId)
    cart.items.push({
      id: `item_${nextSeq()}`,
      nftId,
      editionId,
      quantity,
      name: nft.name,
      editionName: ed.name,
      imageUrl: nft.imageUrl,
      network: nft.network,
      unitPriceEth: ed.priceEth,
      available: ed.available,
      maxPerOrder: ed.maxPerOrder,
    })
  }
  touch(cart)
}

export function setItemQuantity(cart: CartRecord, itemId: string, quantity: number) {
  const item = cart.items.find((i) => i.id === itemId)
  if (!item) throw new DomainError(404, 'NOT_FOUND', 'Item não está no carrinho')
  checkQuantity(item.nftId, item.editionId, quantity)
  item.quantity = quantity
  touch(cart)
}

export function removeItem(cart: CartRecord, itemId: string) {
  const before = cart.items.length
  cart.items = cart.items.filter((i) => i.id !== itemId)
  if (cart.items.length === before) throw new DomainError(404, 'NOT_FOUND', 'Item não está no carrinho')
  touch(cart)
}

/** Junta o carrinho do visitante ao do usuário, respeitando estoque e limite. */
export function mergeCarts(guestId: string, userCart: CartRecord) {
  const s = db()
  const guest = s.carts[guestId]
  if (!guest || guest.ownerId !== null || guest.id === userCart.id) return
  for (const g of guest.items) {
    const nft = s.nfts[g.nftId]
    const ed = nft?.editions.find((e) => e.id === g.editionId)
    if (!ed || ed.available === 0) continue
    const existing = userCart.items.find((i) => i.nftId === g.nftId && i.editionId === g.editionId)
    const wanted = Math.min((existing?.quantity ?? 0) + g.quantity, ed.available, ed.maxPerOrder)
    if (existing) existing.quantity = wanted
    else userCart.items.push({ ...g, id: `item_${nextSeq()}`, quantity: wanted })
  }
  if (!userCart.couponCode && guest.couponCode) {
    userCart.couponCode = guest.couponCode
    userCart.coupon = guest.coupon
  }
  delete s.carts[guestId]
  touch(userCart)
}

export function findCoupon(code: string): Coupon {
  const c = coupons.find((x) => x.code === code.trim().toUpperCase())
  if (!c) throw new DomainError(422, 'COUPON_INVALID', 'Cupom inválido.', { code: 'Cupom inválido' })
  if (Date.parse(c.expiresAt) < Date.now()) throw new DomainError(422, 'COUPON_EXPIRED', 'Este cupom expirou.', { code: 'Cupom expirado' })
  return { code: c.code, description: c.description, percentBps: c.percentBps }
}

export function applyCoupon(cart: CartRecord, code: string) {
  const coupon = findCoupon(code)
  cart.couponCode = coupon.code
  cart.coupon = coupon.code
  touch(cart)
}

export function removeCoupon(cart: CartRecord) {
  cart.couponCode = null
  cart.coupon = null
  touch(cart)
}

/* ------------------------------ Cotação ------------------------------ */

const QUOTE_TTL = 5 * 60_000

function computeQuote(cart: CartRecord, network: Network): Omit<Quote, 'id' | 'createdAt' | 'expiresAt'> {
  const view = cartView(cart)
  const lines: QuoteLine[] = view.items.map((i) => {
    const original = cart.items.find((x) => x.id === i.id)!
    const status: QuoteLine['status'] =
      i.available === 0 ? 'unavailable' : i.quantity > i.available ? 'insufficient' : compareEth(original.unitPriceEth, i.unitPriceEth) !== 0 ? 'price-changed' : 'ok'
    return {
      itemId: i.id,
      nftId: i.nftId,
      editionId: i.editionId,
      name: i.name,
      editionName: i.editionName,
      imageUrl: i.imageUrl,
      quantity: i.quantity,
      unitPriceEth: i.unitPriceEth,
      lineTotalEth: mulEth(i.unitPriceEth, i.quantity),
      available: i.available,
      status,
    }
  })
  let coupon: Coupon | null = null
  if (cart.couponCode) {
    try {
      coupon = findCoupon(cart.couponCode)
    } catch {
      coupon = null
    }
  }
  const subtotal = addEth('0', ...lines.map((l) => l.lineTotalEth))
  const discount = coupon ? bpsOf(subtotal, coupon.percentBps) : '0'
  const fee = lines.length ? NETWORK_FEE[network] : '0'
  return {
    cartVersion: cart.version,
    network,
    lines,
    coupon,
    subtotalEth: subtotal,
    discountEth: discount,
    networkFeeEth: fee,
    totalEth: addEth(subEth(subtotal, discount), fee),
    valid: lines.length > 0 && lines.every((l) => l.status === 'ok'),
  }
}

/**
 * Cria uma cotação. Linhas com preço alterado ficam "price-changed" até o usuário
 * aceitar (o que grava o novo preço de referência no item).
 */
export function createQuote(cart: CartRecord, network: Network): Quote {
  const q = computeQuote(cart, network)
  const now = Date.now()
  const quote = { ...q, id: `quote_${nextSeq()}`, createdAt: new Date(now).toISOString(), expiresAt: new Date(now + QUOTE_TTL).toISOString() }
  db().quotes[quote.id] = { ...quote, cartId: cart.id }
  persist()
  return quote
}

/** O usuário viu as mudanças: o preço atual passa a ser a referência do item. */
export function acceptChanges(cart: CartRecord) {
  const view = cartView(cart)
  for (const item of cart.items) {
    const v = view.items.find((x) => x.id === item.id)
    if (!v) continue
    item.unitPriceEth = v.unitPriceEth
    if (item.quantity > v.available && v.available > 0) item.quantity = v.available
  }
  cart.items = cart.items.filter((i) => view.items.find((v) => v.id === i.id)?.available !== 0)
  touch(cart)
}

/* ------------------------------ Pedidos ------------------------------ */

const sameQuote = (a: Omit<Quote, 'id' | 'createdAt' | 'expiresAt'>, b: Quote) =>
  a.totalEth === b.totalEth &&
  a.subtotalEth === b.subtotalEth &&
  a.discountEth === b.discountEth &&
  a.networkFeeEth === b.networkFeeEth &&
  a.cartVersion === b.cartVersion &&
  a.lines.length === b.lines.length &&
  a.lines.every((l, i) => l.unitPriceEth === b.lines[i]?.unitPriceEth && l.quantity === b.lines[i]?.quantity && l.status === 'ok')

const txHash = () => `0x${crypto.randomUUID().replace(/-/g, '')}${crypto.randomUUID().replace(/-/g, '')}`

export function createOrder(params: {
  userId: string
  cart: CartRecord
  quoteId: string
  network: Network
  walletAddress: string
  buyer: OrderRecord['buyer']
  idempotencyKey: string
  requestHash: string
}): OrderRecord {
  const s = db()
  const scenario = getScenario()
  const quote = s.quotes[params.quoteId]
  if (!quote || quote.cartId !== params.cart.id) throw new DomainError(404, 'NOT_FOUND', 'Cotação não encontrada')

  const current = computeQuote(params.cart, params.network)
  const expired = Date.parse(quote.expiresAt) < Date.now()
  if (expired || !current.valid || !sameQuote(current, quote) || quote.network !== params.network) {
    const fresh = createQuote(params.cart, params.network)
    throw new DomainError(409, 'QUOTE_STALE', 'Preço, disponibilidade ou taxas mudaram. Revise e confirme de novo.', undefined, fresh)
  }

  // Reserva o estoque comprado.
  const reserved = quote.lines.map((l) => ({ nftId: l.nftId, editionId: l.editionId, itemId: l.itemId, quantity: l.quantity }))
  for (const r of reserved) {
    const ed = s.nfts[r.nftId]!.editions.find((e) => e.id === r.editionId)!
    updateEdition(r.nftId, r.editionId, { available: ed.available - r.quantity })
  }

  const now = Date.now()
  const order: OrderRecord = {
    id: `ord_${nextSeq()}`,
    userId: params.userId,
    status: 'pending',
    failureReason: null,
    network: params.network,
    walletAddress: params.walletAddress,
    buyer: params.buyer,
    lines: structuredClone(quote.lines),
    coupon: quote.coupon,
    subtotalEth: quote.subtotalEth,
    discountEth: quote.discountEth,
    networkFeeEth: quote.networkFeeEth,
    totalEth: quote.totalEth,
    txHash: null,
    explorerUrl: null,
    createdAt: new Date(now).toISOString(),
    updatedAt: new Date(now).toISOString(),
    version: 1,
    idempotencyKey: params.idempotencyKey,
    requestHash: params.requestHash,
    settleAt: ordersHeld() ? Number.MAX_SAFE_INTEGER : now + scenario.orderSettleMs,
    outcome: scenario.orderOutcome,
    reserved,
    cartId: params.cart.id,
  }
  s.orders[order.id] = order
  s.idempotency[`${params.userId}:${params.idempotencyKey}`] = order.id
  delete s.quotes[quote.id]
  persist()
  scheduleSettle(order)
  return order
}

const timers = new Map<string, ReturnType<typeof setTimeout>>()

export function scheduleSettle(order: OrderRecord) {
  if (order.status !== 'pending' || timers.has(order.id)) return
  const wait = Math.max(0, order.settleAt - Date.now())
  // Pedido segurado (testes) ou prazo além do limite do setTimeout (2^31 ms): não agenda.
  if (wait > 2_147_483_647) return
  timers.set(
    order.id,
    setTimeout(() => {
      timers.delete(order.id)
      settleOrder(order.id)
    }, wait),
  )
}

/** Confirma ou recusa um pedido pendente. Estados terminais não mudam mais. */
export function settleOrder(orderId: string) {
  const s = db()
  const order = s.orders[orderId]
  if (!order || order.status !== 'pending') return
  const hash = txHash()
  order.status = order.outcome
  order.txHash = order.outcome === 'confirmed' ? hash : null
  order.explorerUrl = order.outcome === 'confirmed' ? `https://explorer.nft-market.mock/tx/${hash}` : null
  order.failureReason = order.outcome === 'rejected' ? 'Pagamento recusado pela carteira (saldo insuficiente simulado).' : null
  order.updatedAt = new Date().toISOString()
  order.version += 1

  if (order.outcome === 'confirmed') {
    // Remove do carrinho apenas o que foi comprado.
    const cart = s.carts[order.cartId]
    if (cart) {
      for (const r of order.reserved) {
        const item = cart.items.find((i) => i.nftId === r.nftId && i.editionId === r.editionId)
        if (!item) continue
        item.quantity -= r.quantity
      }
      cart.items = cart.items.filter((i) => i.quantity > 0)
      if (cart.items.length === 0) {
        cart.couponCode = null
        cart.coupon = null
      }
      cart.version += 1
    }
  } else {
    // Devolve o estoque reservado; os itens continuam no carrinho.
    for (const r of order.reserved) {
      const ed = s.nfts[r.nftId]?.editions.find((e) => e.id === r.editionId)
      if (ed) updateEdition(r.nftId, r.editionId, { available: ed.available + r.quantity })
    }
  }
  persist()
  emitOrderUpdated(order)
}

/** Liquida pedidos vencidos e reagenda os pendentes (após refresh do mock). */
export function resumeOrders() {
  for (const o of Object.values(db().orders)) {
    if (o.status !== 'pending') continue
    if (o.settleAt <= Date.now()) settleOrder(o.id)
    else scheduleSettle(o)
  }
}

export function clearTimers() {
  for (const t of timers.values()) clearTimeout(t)
  timers.clear()
}

export function publicOrder(o: OrderRecord) {
  const { idempotencyKey: _k, requestHash: _h, settleAt: _s, outcome: _o, reserved: _r, cartId: _c, ...order } = o
  return order
}
