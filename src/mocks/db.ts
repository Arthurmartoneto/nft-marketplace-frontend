/**
 * "Banco" do servidor simulado: estado único e consistente entre catálogo,
 * favoritos, carrinho, perfil, carteiras e pedidos. Persistido em localStorage
 * para sustentar refresh; `resetDb()` restaura integralmente o seed.
 */
import type { Cart, NftDetail, Order, Quote, User, Wallet } from '@/contracts'
import { seedNfts, seedUsers, seedWallets } from './seed'

const STORAGE_KEY = 'nftm:db:v6'

export interface UserRecord {
  user: User
  passwordHash: string
  salt: string
}

export interface SessionRecord {
  userId: string
  expiresAt: string
}

export interface CartRecord extends Cart {
  coupon: string | null
}

export interface QuoteRecord extends Quote {
  cartId: string
}

export interface OrderRecord extends Order {
  idempotencyKey: string
  requestHash: string
  settleAt: number
  outcome: 'confirmed' | 'rejected'
  /** Quantidades reservadas por edição (devolvidas em recusa). */
  reserved: { nftId: string; editionId: string; itemId: string; quantity: number }[]
  cartId: string
}

export interface WalletConnectionRecord {
  connectionId: string
  userId: string
  walletId: string
  network: string
  connectedAt: string
}

export interface DbState {
  seq: number
  users: Record<string, UserRecord>
  sessions: Record<string, SessionRecord>
  nfts: Record<string, NftDetail>
  favorites: Record<string, string[]>
  carts: Record<string, CartRecord>
  userCarts: Record<string, string>
  quotes: Record<string, QuoteRecord>
  orders: Record<string, OrderRecord>
  /** `${userId}:${key}` → orderId */
  idempotency: Record<string, string>
  wallets: Record<string, Wallet[]>
  connections: Record<string, WalletConnectionRecord>
  /** Inscrições na newsletter: e-mail em minúsculas → data ISO. Opcional: estado antigo pode não ter o campo. */
  newsletter?: Record<string, string>
  /** Último evento emitido por recurso (para reemissão de duplicatas/antigos nos testes). */
  eventSeq: number
}

let state: DbState | null = null

/* ------------------------------ senhas ------------------------------ */

const enc = new TextEncoder()
const toHex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')

export async function hashPassword(password: string, salt: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 60_000 },
    key,
    256,
  )
  return toHex(bits)
}

export function randomId(prefix: string) {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`
}

/* --------------------------- ciclo de vida --------------------------- */

async function seedState(): Promise<DbState> {
  const users: Record<string, UserRecord> = {}
  for (const u of seedUsers) {
    const salt = `seed-${u.id}`
    users[u.id] = {
      user: { id: u.id, name: u.name, username: u.username, email: u.email, bio: u.bio, avatarUrl: null },
      salt,
      passwordHash: await hashPassword(u.password, salt),
    }
  }
  return {
    seq: 1000,
    users,
    sessions: {},
    nfts: Object.fromEntries(seedNfts().map((n) => [n.id, n])),
    favorites: { 'user-ana': ['nft-002', 'nft-005'], 'user-bruno': [], 'user-arthur': [] },
    carts: {},
    userCarts: {},
    quotes: {},
    orders: {},
    idempotency: {},
    wallets: structuredClone(seedWallets),
    connections: {},
    newsletter: {},
    eventSeq: 0,
  }
}

export async function loadDb(): Promise<DbState> {
  if (state) return state
  const raw = localStorage.getItem(STORAGE_KEY)
  if (raw) {
    try {
      state = JSON.parse(raw) as DbState
      return state
    } catch {
      /* estado corrompido: volta ao seed */
    }
  }
  state = await seedState()
  persist()
  return state
}

export function db(): DbState {
  if (!state) throw new Error('DB do mock não inicializado')
  return state
}

export function persist() {
  if (state) localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
}

export async function resetDb() {
  state = await seedState()
  persist()
}

export function nextSeq() {
  const s = db()
  s.seq += 1
  return s.seq
}
