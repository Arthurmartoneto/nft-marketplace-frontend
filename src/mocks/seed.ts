/**
 * Fixtures determinísticas. Mesma semente → mesmo catálogo, usuários e cupons.
 * Os preços são strings decimais geradas a partir de inteiros em milésimos de ETH.
 */
import type { Artist, Category, Coupon, Edition, Network, NftDetail, Wallet } from '@/contracts'
import { compareEth } from '@/lib/eth'
import { between, mulberry32, pick } from './prng'

export const SEED = 20261130
const NFT_COUNT = 48

/** Obras do layout (Kurio Apes): quatro artes, cada uma com suas séries. */
const APES = [
  { art: 'emerald', series: ['Emerald Ape', 'Neon Vessel', 'Jade Regent'] },
  { art: 'sage', series: ['Sage Nomad', 'Cosmic Bloom', 'Violet Nomad'] },
  { art: 'ivory', series: ['Ivory Baron', 'Midnight Envoy', 'Onyx Scholar'] },
  { art: 'golden', series: ['Golden Beat', 'Golden Frequency', 'Golden Signal'] },
] as const

const ADJ = ['Neon', 'Quiet', 'Lunar', 'Feral', 'Glass', 'Velvet', 'Solar', 'Hidden', 'Electric', 'Distant', 'Fractal', 'Golden']
const NOUN = ['Jungle', 'Bloom', 'Signal', 'Orbit', 'Tide', 'Echo', 'Canopy', 'Pulse', 'Mirage', 'Totem', 'Drift', 'Garden']
const ARTISTS = ['Keepitreal', 'Animakid', 'MoonDancer', 'Ghiblier', 'Shroomie', 'Robotica', 'NebulaKid', 'BeKind2Robots', 'Juanie', 'Mr Fox', 'Mutant Ape', 'Dish Studio']
const CATEGORIES: Category[] = ['art', 'collectibles', 'music', 'photography', 'video', 'utility', 'sport', 'virtual-worlds']
const NETWORKS: Network[] = ['ethereum', 'ethereum', 'polygon', 'arbitrum']
const TAGS = ['animado', 'generativo', '3d', 'pixel', 'abstrato', 'retrato', 'paisagem', 'raro', 'edição limitada']

const milli = (n: number) => {
  const whole = Math.floor(n / 1000)
  const frac = String(n % 1000).padStart(3, '0').replace(/0+$/, '')
  return frac ? `${whole}.${frac}` : String(whole)
}
const hex = (rng: () => number, len: number) =>
  Array.from({ length: len }, () => Math.floor(rng() * 16).toString(16)).join('')

export const artists: Artist[] = ARTISTS.map((name, i) => ({
  id: `artist-${String(i + 1).padStart(2, '0')}`,
  name,
  avatarUrl: `/assets/artists/artist-${String(i + 1).padStart(2, '0')}.svg`,
}))

export function seedNfts(): NftDetail[] {
  const rng = mulberry32(SEED)
  const base = Date.parse('2026-11-01T12:00:00.000Z')
  return Array.from({ length: NFT_COUNT }, (_, i) => {
    const n = i + 1
    const id = `nft-${String(n).padStart(3, '0')}`
    // Os dois sorteios são mantidos só para preservar a sequência do PRNG (preços e estoques estáveis).
    pick(rng, ADJ)
    pick(rng, NOUN)
    // Deslocado a cada 8 itens para a arte não coincidir com a categoria (que também segue o índice).
    const ape = APES[(i + Math.floor(i / 8)) % APES.length]!
    const name = `${ape.series[Math.floor(i / APES.length) % ape.series.length]} #${String(between(rng, 10, 999)).padStart(3, '0')}`
    const editionCount = between(rng, 1, 3)
    const basePrice = between(rng, 8, 2400) // em milésimos de ETH
    const editions: Edition[] = Array.from({ length: editionCount }, (_, e) => {
      // Tiragens do layout (1/10, 1/50, aberta): toda obra permite escolher mais de uma unidade.
      const supply = [10, 50, 200][e] ?? 10
      const drawn = between(rng, e === 0 ? 0 : 1, supply) // mantém a sequência do PRNG
      // 1ª edição esgotada só no nft-007 (fixture de "edição indisponível") e a cada 6º NFT; nas demais, de 2 a 7 unidades.
      const available = e === 0 ? (n === 7 || n % 6 === 0 ? 0 : 2 + (n % 6)) : drawn
      return {
        id: `${id}-ed${e + 1}`,
        name: ['1/10', '1/50', 'Aberta'][e] ?? `Edição ${e + 1}`,
        priceEth: milli(Math.max(1, Math.round(basePrice / (e + 1) ** 1.6))),
        supply,
        available,
        maxPerOrder: Math.min(supply, [5, 5, 10][e] ?? 5),
      }
    })
    const avail = editions.filter((e) => e.available > 0)
    const floor = (avail.length ? avail : editions).reduce((min, e) =>
      compareEth(e.priceEth, min.priceEth) < 0 ? e : min,
    )
    // Mesma arte nas quatro miniaturas, como no layout; o sufixo diferencia as entradas da galeria.
    const img = (v: number) => `/assets/nfts/ape-${ape.art}.webp${v ? `?v=${v}` : ''}`
    return {
      id,
      name,
      imageUrl: img(0),
      artist: artists[between(rng, 0, artists.length - 1)]!,
      category: CATEGORIES[i % CATEGORIES.length]!,
      network: pick(rng, NETWORKS),
      floorPriceEth: floor.priceEth,
      available: editions.reduce((s, e) => s + e.available, 0),
      likes: between(rng, 0, 980),
      createdAt: new Date(base - i * 9.5 * 3600_000).toISOString(),
      version: 1,
      description: `${name} é um colecionável digital finalizado à mão da coleção Kurio Editions, com procedência registrada na rede (simulada) e acesso para colecionadores.`,
      gallery: [0, 1, 2, 3].map((v) => ({ url: img(v), alt: `${name}, vista ${v + 1} de 4` })),
      editions,
      tags: [pick(rng, TAGS), pick(rng, TAGS)].filter((t, k, arr) => arr.indexOf(t) === k),
      contractAddress: `0x${hex(rng, 40)}`,
    }
  })
}

export const FEATURED_IDS = ['nft-001', 'nft-005', 'nft-012']

export interface SeedUser {
  id: string
  name: string
  username: string
  email: string
  password: string
  bio: string
}

/** Credenciais fictícias documentadas no README. */
export const seedUsers: SeedUser[] = [
  { id: 'user-ana', name: 'Ana Ribeiro', username: 'ana', email: 'ana@nftmarket.test', password: 'Senha123', bio: 'Colecionadora de arte generativa.' },
  { id: 'user-bruno', name: 'Bruno Costa', username: 'bruno', email: 'bruno@nftmarket.test', password: 'Senha123', bio: '' },
  { id: 'user-arthur', name: 'Arthur Calorio', username: 'arthur', email: 'arthurcalorio@gmail.com', password: 'Senha123', bio: '' },
]

export const seedWallets: Record<string, Wallet[]> = {
  'user-ana': [
    {
      id: 'wallet-ana-1',
      role: 'primary',
      label: 'Carteira principal',
      provider: 'metamask',
      address: '0x8ba1f109551bD432803012645Ac136ddd64DBA72',
      networks: ['ethereum', 'polygon', 'arbitrum'],
      updatedAt: '2026-11-20T10:00:00.000Z',
    },
    {
      id: 'wallet-ana-2',
      role: 'secondary',
      label: 'Reserva',
      provider: 'coinbase',
      address: '0x71C7656EC7ab88b098defB751B7401B5f6d8976F',
      networks: ['polygon'],
      updatedAt: '2026-11-20T10:00:00.000Z',
    },
  ],
  'user-bruno': [],
  'user-arthur': [
    {
      id: 'wallet-arthur-1',
      role: 'primary',
      label: 'Carteira de demonstração',
      provider: 'metamask',
      address: '0x52908400098527886E0F7030069857D2E4169EE7',
      networks: ['ethereum', 'polygon', 'arbitrum'],
      updatedAt: '2026-11-20T10:00:00.000Z',
    },
  ],
}

export interface CouponRecord extends Coupon {
  expiresAt: string
}

export const coupons: CouponRecord[] = [
  { code: 'BEMVINDO10', description: '10% de desconto', percentBps: 1000, expiresAt: '2099-01-01T00:00:00.000Z' },
  { code: 'JUNGLE20', description: '20% de desconto', percentBps: 2000, expiresAt: '2099-01-01T00:00:00.000Z' },
  { code: 'EXPIRADO15', description: '15% de desconto', percentBps: 1500, expiresAt: '2025-01-01T00:00:00.000Z' },
]

/** Taxa de rede fixa por rede (simulada). */
export const NETWORK_FEE: Record<Network, string> = {
  ethereum: '0.0042',
  polygon: '0.0001',
  arbitrum: '0.0006',
}
