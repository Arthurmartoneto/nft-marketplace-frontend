/**
 * Contratos compartilhados entre transporte (MSW handlers), cliente HTTP (Axios),
 * estado (TanStack Query) e interface. Toda resposta REST é validada por estes
 * schemas no cliente; os handlers do mock constroem as respostas a partir deles.
 */
import { z } from 'zod'

/* ------------------------------------------------------------------ */
/* Primitivos                                                          */
/* ------------------------------------------------------------------ */

/** Valor em ETH trafegado como string decimal (até 18 casas). Nunca number. */
export const EthAmount = z.string().regex(/^\d+(\.\d{1,18})?$/, 'Valor ETH inválido')
export type EthAmount = z.infer<typeof EthAmount>

export const Network = z.enum(['ethereum', 'polygon', 'arbitrum'])
export type Network = z.infer<typeof Network>

export const NETWORK_LABEL: Record<Network, string> = {
  ethereum: 'Ethereum',
  polygon: 'Polygon',
  arbitrum: 'Arbitrum',
}

export const Category = z.enum(['art', 'collectibles', 'music', 'photography', 'video', 'utility', 'sport', 'virtual-worlds'])
export type Category = z.infer<typeof Category>

export const CATEGORY_LABEL: Record<Category, string> = {
  art: 'Arte',
  collectibles: 'Colecionáveis',
  music: 'Música',
  photography: 'Fotografia',
  video: 'Vídeo',
  utility: 'Utilidade',
  sport: 'Esporte',
  'virtual-worlds': 'Mundos virtuais',
}

/* ------------------------------------------------------------------ */
/* Erros                                                               */
/* ------------------------------------------------------------------ */

export const ErrorCode = z.enum([
  'VALIDATION_ERROR',
  'SESSION_INVALID',
  'SESSION_EXPIRED',
  'INVALID_CREDENTIALS',
  'FORBIDDEN',
  'NOT_FOUND',
  'CONFLICT',
  'EMAIL_TAKEN',
  'USERNAME_TAKEN',
  'AVAILABILITY_CONFLICT',
  'EDITION_UNAVAILABLE',
  'QUANTITY_LIMIT',
  'COUPON_INVALID',
  'COUPON_EXPIRED',
  'QUOTE_STALE',
  'IDEMPOTENCY_CONFLICT',
  'WALLET_REJECTED',
  'WALLET_NOT_CONNECTED',
  'TRANSIENT',
  'INTERNAL',
])
export type ErrorCode = z.infer<typeof ErrorCode>

export const ApiError = z.object({
  error: z.object({
    code: ErrorCode,
    message: z.string(),
    /** Erros por campo, chave = nome do campo no formulário. */
    fields: z.record(z.string(), z.string()).optional(),
    /** Dados extras (ex.: nova cotação em QUOTE_STALE). */
    details: z.unknown().optional(),
  }),
})
export type ApiError = z.infer<typeof ApiError>

/* ------------------------------------------------------------------ */
/* Usuário e sessão                                                    */
/* ------------------------------------------------------------------ */

export const User = z.object({
  id: z.string(),
  name: z.string(),
  username: z.string(),
  email: z.email(),
  bio: z.string(),
  avatarUrl: z.string().nullable(),
})
export type User = z.infer<typeof User>

export const Session = z.object({
  token: z.string(),
  user: User,
  expiresAt: z.iso.datetime(),
})
export type Session = z.infer<typeof Session>

const password = z
  .string()
  .min(8, 'Mínimo de 8 caracteres')
  .max(72, 'Máximo de 72 caracteres')
  .regex(/[A-Za-z]/, 'Inclua ao menos uma letra')
  .regex(/\d/, 'Inclua ao menos um número')

export const LoginInput = z.object({
  email: z.email('E-mail inválido'),
  password: z.string().min(1, 'Informe a senha'),
})
export type LoginInput = z.infer<typeof LoginInput>

export const RegisterInput = z.object({
  name: z.string().trim().min(2, 'Informe seu nome').max(60),
  username: z
    .string()
    .trim()
    .min(3, 'Mínimo de 3 caracteres')
    .max(24, 'Máximo de 24 caracteres')
    .regex(/^[a-z0-9_]+$/, 'Use letras minúsculas, números e _'),
  email: z.email('E-mail inválido'),
  password,
})
export type RegisterInput = z.infer<typeof RegisterInput>

export const ProfileInput = z.object({
  name: RegisterInput.shape.name,
  username: RegisterInput.shape.username,
  email: z.email('E-mail inválido'),
  bio: z.string().max(280, 'Máximo de 280 caracteres'),
})
export type ProfileInput = z.infer<typeof ProfileInput>

export const PasswordInput = z.object({
  currentPassword: z.string().min(1, 'Informe a senha atual'),
  newPassword: password,
})
export type PasswordInput = z.infer<typeof PasswordInput>

/* ------------------------------------------------------------------ */
/* NFTs                                                                */
/* ------------------------------------------------------------------ */

export const Artist = z.object({
  id: z.string(),
  name: z.string(),
  avatarUrl: z.string(),
})
export type Artist = z.infer<typeof Artist>

export const Edition = z.object({
  id: z.string(),
  name: z.string(),
  priceEth: EthAmount,
  supply: z.number().int().nonnegative(),
  available: z.number().int().nonnegative(),
  /** Limite por pedido. */
  maxPerOrder: z.number().int().positive(),
})
export type Edition = z.infer<typeof Edition>

export const NftSummary = z.object({
  id: z.string(),
  name: z.string(),
  imageUrl: z.string(),
  artist: Artist,
  category: Category,
  network: Network,
  /** Menor preço entre as edições disponíveis (ou entre todas, se esgotado). */
  floorPriceEth: EthAmount,
  available: z.number().int().nonnegative(),
  likes: z.number().int().nonnegative(),
  createdAt: z.iso.datetime(),
  version: z.number().int().nonnegative(),
})
export type NftSummary = z.infer<typeof NftSummary>

export const NftDetail = NftSummary.extend({
  description: z.string(),
  gallery: z.array(z.object({ url: z.string(), alt: z.string() })),
  editions: z.array(Edition),
  tags: z.array(z.string()),
  contractAddress: z.string(),
})
export type NftDetail = z.infer<typeof NftDetail>

export const SortOption = z.enum(['recent', 'price-asc', 'price-desc', 'popular'])
export type SortOption = z.infer<typeof SortOption>

export const SORT_LABEL: Record<SortOption, string> = {
  recent: 'Mais recentes',
  'price-asc': 'Menor preço',
  'price-desc': 'Maior preço',
  popular: 'Mais populares',
}

export const PAGE_SIZE = 12

/** Parâmetros do catálogo — também é o schema de busca da rota "/". */
export const CatalogParams = z.object({
  q: z.string().trim().max(80).optional().catch(undefined),
  category: z.array(Category).optional().catch(undefined),
  network: Network.optional().catch(undefined),
  minPrice: EthAmount.optional().catch(undefined),
  maxPrice: EthAmount.optional().catch(undefined),
  available: z.boolean().optional().catch(undefined),
  sort: SortOption.optional().catch(undefined),
  page: z.number().int().positive().optional().catch(undefined),
})
export type CatalogParams = z.infer<typeof CatalogParams>

export const Paginated = <T extends z.ZodType>(item: T) =>
  z.object({
    items: z.array(item),
    page: z.number().int().positive(),
    pageSize: z.number().int().positive(),
    total: z.number().int().nonnegative(),
    totalPages: z.number().int().nonnegative(),
  })

export const CatalogPage = Paginated(NftSummary)
export type CatalogPage = z.infer<typeof CatalogPage>

export const FeaturedResponse = z.object({ items: z.array(NftSummary) })

/* ------------------------------------------------------------------ */
/* Favoritos                                                           */
/* ------------------------------------------------------------------ */

export const Favorites = z.object({ nftIds: z.array(z.string()) })
export type Favorites = z.infer<typeof Favorites>

/* ------------------------------------------------------------------ */
/* Carrinho e cotação                                                  */
/* ------------------------------------------------------------------ */

export const CartItem = z.object({
  id: z.string(),
  nftId: z.string(),
  editionId: z.string(),
  quantity: z.number().int().positive(),
  name: z.string(),
  editionName: z.string(),
  imageUrl: z.string(),
  network: Network,
  unitPriceEth: EthAmount,
  available: z.number().int().nonnegative(),
  maxPerOrder: z.number().int().positive(),
})
export type CartItem = z.infer<typeof CartItem>

export const Cart = z.object({
  id: z.string(),
  ownerId: z.string().nullable(),
  items: z.array(CartItem),
  couponCode: z.string().nullable(),
  version: z.number().int().nonnegative(),
})
export type Cart = z.infer<typeof Cart>

export const AddCartItemInput = z.object({
  nftId: z.string(),
  editionId: z.string(),
  quantity: z.number().int().positive(),
})
export type AddCartItemInput = z.infer<typeof AddCartItemInput>

export const QuoteLineStatus = z.enum(['ok', 'price-changed', 'insufficient', 'unavailable'])
export type QuoteLineStatus = z.infer<typeof QuoteLineStatus>

export const QuoteLine = z.object({
  itemId: z.string(),
  nftId: z.string(),
  editionId: z.string(),
  name: z.string(),
  editionName: z.string(),
  imageUrl: z.string(),
  quantity: z.number().int().positive(),
  unitPriceEth: EthAmount,
  lineTotalEth: EthAmount,
  available: z.number().int().nonnegative(),
  status: QuoteLineStatus,
})
export type QuoteLine = z.infer<typeof QuoteLine>

export const Coupon = z.object({
  code: z.string(),
  description: z.string(),
  /** Percentual de desconto em pontos-base (1000 = 10%). */
  percentBps: z.number().int().nonnegative(),
})
export type Coupon = z.infer<typeof Coupon>

export const Quote = z.object({
  id: z.string(),
  cartVersion: z.number().int().nonnegative(),
  network: Network,
  lines: z.array(QuoteLine),
  coupon: Coupon.nullable(),
  subtotalEth: EthAmount,
  discountEth: EthAmount,
  networkFeeEth: EthAmount,
  totalEth: EthAmount,
  /** Só é possível finalizar com valid=true (todas as linhas "ok"). */
  valid: z.boolean(),
  createdAt: z.iso.datetime(),
  expiresAt: z.iso.datetime(),
})
export type Quote = z.infer<typeof Quote>

export const QuoteInput = z.object({ network: Network })

export const CouponInput = z.object({ code: z.string().trim().min(1, 'Informe o cupom').max(32) })

/* ------------------------------------------------------------------ */
/* Carteiras                                                           */
/* ------------------------------------------------------------------ */

export const WalletRole = z.enum(['primary', 'secondary'])
export type WalletRole = z.infer<typeof WalletRole>

export const WalletProvider = z.enum(['metamask', 'coinbase', 'walletconnect'])
export type WalletProvider = z.infer<typeof WalletProvider>

export const WALLET_PROVIDER_LABEL: Record<WalletProvider, string> = {
  metamask: 'MetaMask',
  coinbase: 'Coinbase Wallet',
  walletconnect: 'WalletConnect',
}

export const Wallet = z.object({
  id: z.string(),
  role: WalletRole,
  label: z.string(),
  provider: WalletProvider,
  address: z.string(),
  networks: z.array(Network).min(1),
  updatedAt: z.iso.datetime(),
})
export type Wallet = z.infer<typeof Wallet>

export const WalletInput = z.object({
  role: WalletRole,
  label: z.string().trim().min(2, 'Informe um nome').max(40, 'Máximo de 40 caracteres'),
  provider: WalletProvider,
  address: z.string().trim().regex(/^0x[a-fA-F0-9]{40}$/, 'Endereço deve ter 0x + 40 caracteres hexadecimais'),
  networks: z.array(Network).min(1, 'Selecione ao menos uma rede'),
})
export type WalletInput = z.infer<typeof WalletInput>

export const WalletConnection = z.object({
  walletId: z.string(),
  network: Network,
  connectionId: z.string(),
  connectedAt: z.iso.datetime(),
})
export type WalletConnection = z.infer<typeof WalletConnection>

/* ------------------------------------------------------------------ */
/* Pedidos                                                             */
/* ------------------------------------------------------------------ */

export const OrderStatus = z.enum(['pending', 'confirmed', 'rejected'])
export type OrderStatus = z.infer<typeof OrderStatus>

export const Buyer = z.object({
  fullName: z.string().trim().min(3, 'Informe o nome completo').max(80),
  email: z.email('E-mail inválido'),
  country: z.string().trim().min(2, 'Informe o país').max(56),
})
export type Buyer = z.infer<typeof Buyer>

export const CreateOrderInput = z.object({
  quoteId: z.string(),
  walletId: z.string(),
  connectionId: z.string(),
  network: Network,
  buyer: Buyer,
})
export type CreateOrderInput = z.infer<typeof CreateOrderInput>

export const Order = z.object({
  id: z.string(),
  userId: z.string(),
  status: OrderStatus,
  /** Motivo da recusa, quando status = rejected. */
  failureReason: z.string().nullable(),
  network: Network,
  walletAddress: z.string(),
  buyer: Buyer,
  /** Snapshot imutável no momento da criação. */
  lines: z.array(QuoteLine),
  coupon: Coupon.nullable(),
  subtotalEth: EthAmount,
  discountEth: EthAmount,
  networkFeeEth: EthAmount,
  totalEth: EthAmount,
  txHash: z.string().nullable(),
  explorerUrl: z.string().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  version: z.number().int().nonnegative(),
})
export type Order = z.infer<typeof Order>

export const OrderList = z.object({ items: z.array(Order) })

/* ------------------------------------------------------------------ */
/* Eventos em tempo real (Socket.IO)                                   */
/* ------------------------------------------------------------------ */

const EventBase = z.object({
  /** Identidade estável do evento: duplicatas têm o mesmo id. */
  id: z.string(),
  occurredAt: z.iso.datetime(),
  /** Versão do recurso após o evento; eventos com versão ≤ conhecida são ignorados. */
  version: z.number().int().nonnegative(),
})

export const NftUpdatedEvent = EventBase.extend({
  type: z.literal('nft.updated'),
  resource: z.object({ type: z.literal('nft'), id: z.string() }),
  data: z.object({
    floorPriceEth: EthAmount,
    available: z.number().int().nonnegative(),
    editions: z.array(Edition.pick({ id: true, priceEth: true, available: true })),
  }),
})
export type NftUpdatedEvent = z.infer<typeof NftUpdatedEvent>

export const OrderUpdatedEvent = EventBase.extend({
  type: z.literal('order.updated'),
  resource: z.object({ type: z.literal('order'), id: z.string() }),
  /** Dono do pedido: o cliente descarta eventos de outro usuário. */
  userId: z.string(),
  data: z.object({
    status: OrderStatus,
    failureReason: z.string().nullable(),
    txHash: z.string().nullable(),
  }),
})
export type OrderUpdatedEvent = z.infer<typeof OrderUpdatedEvent>

export const RealtimeEvent = z.discriminatedUnion('type', [NftUpdatedEvent, OrderUpdatedEvent])
export type RealtimeEvent = z.infer<typeof RealtimeEvent>
