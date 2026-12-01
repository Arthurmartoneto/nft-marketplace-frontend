/**
 * Handlers REST do servidor simulado. Contratos em `src/contracts` e no README.
 */
import * as z from 'zod/mini'
import {
  AddCartItemInput,
  CatalogParams,
  Category,
  CouponInput,
  CreateOrderInput,
  LoginInput,
  NewsletterInput,
  Network,
  PAGE_SIZE,
  PasswordInput,
  PasswordResetInput,
  SOCIAL_PROVIDER_LABEL,
  SocialLoginInput,
  ProfileInput,
  QuoteInput,
  RegisterInput,
  SortOption,
  WalletInput,
  type ArtistList,
  type ArtistSummary,
  type CatalogPage,
  type NewsletterSubscription,
  type Session,
  type Wallet,
} from '@/contracts'
import { bpsOf, compareEth } from '@/lib/eth'
import { db, hashPassword, persist, randomId } from '../db'
import {
  DomainError,
  acceptChanges,
  addToCart,
  applyCoupon,
  cartView,
  createOrder,
  createQuote,
  getOrCreateCart,
  mergeCarts,
  publicOrder,
  removeCoupon,
  removeItem,
  setItemQuantity,
  settleOrder,
  toSummary,
  updateEdition,
} from '../domain'
import { realtimeHandler } from '../realtime'
import { getScenario, once } from '../scenarios'
import { FEATURED_IDS, coupons as seedCoupons } from '../seed'
import { Ctx, ok, r } from '../http'
import { delay } from 'msw'

const DEFAULT_SESSION_TTL = 2 * 60 * 60_000

function openSession(userId: string): Session {
  const token = randomId('tok')
  const ttl = getScenario().sessionTtlMs ?? DEFAULT_SESSION_TTL
  const expiresAt = new Date(Date.now() + ttl).toISOString()
  db().sessions[token] = { userId, expiresAt }
  persist()
  return { token, user: db().users[userId]!.user, expiresAt }
}

const param = (ctx: Ctx, name: string) => String(ctx.params[name])

/* ------------------------------ Sessão ------------------------------ */

const auth = [
  r.post('/auth/register', async (ctx) => {
    const input = await ctx.body(RegisterInput)
    const users = Object.values(db().users)
    const fields: Record<string, string> = {}
    if (users.some((u) => u.user.email.toLowerCase() === input.email.toLowerCase())) fields.email = 'Este e-mail já está cadastrado'
    if (users.some((u) => u.user.username === input.username)) fields.username = 'Este nome de usuário já está em uso'
    if (Object.keys(fields).length)
      throw new DomainError(409, fields.email ? 'EMAIL_TAKEN' : 'USERNAME_TAKEN', 'Já existe uma conta com estes dados.', fields)
    const id = randomId('user')
    const salt = randomId('salt')
    db().users[id] = {
      user: { id, name: input.name, username: input.username, email: input.email, bio: '', avatarUrl: null },
      salt,
      passwordHash: await hashPassword(input.password, salt),
    }
    db().favorites[id] = []
    db().wallets[id] = []
    return ok(openSession(id), { status: 201 })
  }),

  r.post('/auth/login', async (ctx) => {
    const input = await ctx.body(LoginInput)
    const rec = Object.values(db().users).find((u) => u.user.email.toLowerCase() === input.email.toLowerCase())
    if (!rec || (await hashPassword(input.password, rec.salt)) !== rec.passwordHash)
      throw new DomainError(401, 'INVALID_CREDENTIALS', 'E-mail ou senha incorretos.')
    return ok(openSession(rec.user.id))
  }),

  r.get('/auth/session', (ctx) => {
    const u = ctx.user()
    const s = db().sessions[ctx.token()!]!
    return ok({ token: ctx.token()!, user: u.user, expiresAt: s.expiresAt } satisfies Session)
  }),

  r.post('/auth/logout', (ctx) => {
    const t = ctx.token()
    if (t) delete db().sessions[t]
    persist()
    return new Response(null, { status: 204 })
  }),

  /** Recuperação de senha simulada: valida o endereço e responde 202 exista ou não a conta (nenhum e-mail é enviado). */
  r.post('/auth/password-reset', async (ctx) => {
    await ctx.body(PasswordResetInput)
    return new Response(null, { status: 202 })
  }),

  /** Login social simulado: encontra ou cria a conta de demonstração do provedor e abre a mesma sessão do login. */
  r.post('/auth/social', async (ctx) => {
    const { provider } = await ctx.body(SocialLoginInput)
    const id = `user-social-${provider}`
    if (!db().users[id]) {
      db().users[id] = {
        user: {
          id,
          name: `Colecionador ${SOCIAL_PROVIDER_LABEL[provider]}`,
          username: `colecionador_${provider}`,
          email: `${provider}@social.nftmarket.test`,
          bio: '',
          avatarUrl: null,
        },
        salt: randomId('salt'),
        // Sem senha local: nenhum hash PBKDF2 é vazio, então esta conta só entra pelo provedor.
        passwordHash: '',
      }
      db().favorites[id] = []
      db().wallets[id] = []
    }
    return ok(openSession(id))
  }),
]

/* ------------------------------ Catálogo ------------------------------ */

/** Query string → parâmetros. Diferente da rota, aqui valor inválido é erro 422 (não é ignorado). */
const CatalogQuery = z.extend(CatalogParams, {
  category: z.optional(z.array(Category)),
  network: z.optional(Network),
  sort: z.optional(SortOption),
  page: z.optional(z.coerce.number().check(z.int(), z.positive())),
  available: z.optional(z.pipe(z.enum(['true', 'false']), z.transform((v) => v === 'true'))),
})

const catalog = [
  r.get(
    '/nfts',
    (ctx) => {
      const sp = ctx.url.searchParams
      const parsed = CatalogQuery.safeParse({
        q: sp.get('q') ?? undefined,
        category: sp.getAll('category').length ? sp.getAll('category') : undefined,
        network: sp.get('network') ?? undefined,
        minPrice: sp.get('minPrice') ?? undefined,
        maxPrice: sp.get('maxPrice') ?? undefined,
        available: sp.get('available') ?? undefined,
        sort: sp.get('sort') ?? undefined,
        page: sp.get('page') ?? undefined,
      })
      if (!parsed.success) throw new DomainError(422, 'VALIDATION_ERROR', 'Parâmetros de busca inválidos.')
      const p = parsed.data
      const all = getScenario().emptyCatalog ? [] : Object.values(db().nfts)
      const count = (key: 'category' | 'network') => all.reduce<Record<string, number>>((acc, n) => ({ ...acc, [n[key]]: (acc[n[key]] ?? 0) + 1 }), {})
      const facets = {
        categories: count('category'),
        networks: count('network'),
        maxPriceEth: all.reduce((max, n) => (compareEth(n.floorPriceEth, max) > 0 ? n.floorPriceEth : max), '0'),
      }
      let items = [...all]
      if (p.q) {
        const q = p.q.toLowerCase()
        items = items.filter((n) => n.name.toLowerCase().includes(q) || n.artist.name.toLowerCase().includes(q) || n.tags.some((t) => t.includes(q)))
      }
      if (p.category?.length) items = items.filter((n) => p.category!.includes(n.category))
      if (p.network) items = items.filter((n) => n.network === p.network)
      if (p.minPrice) items = items.filter((n) => compareEth(n.floorPriceEth, p.minPrice!) >= 0)
      if (p.maxPrice) items = items.filter((n) => compareEth(n.floorPriceEth, p.maxPrice!) <= 0)
      if (p.available) items = items.filter((n) => n.available > 0)
      const sort = p.sort ?? 'recent'
      items.sort((a, b) => {
        if (sort === 'price-asc') return compareEth(a.floorPriceEth, b.floorPriceEth) || a.id.localeCompare(b.id)
        if (sort === 'price-desc') return compareEth(b.floorPriceEth, a.floorPriceEth) || a.id.localeCompare(b.id)
        if (sort === 'popular') return b.likes - a.likes || a.id.localeCompare(b.id)
        return b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id)
      })
      const total = items.length
      const totalPages = Math.ceil(total / PAGE_SIZE)
      const page = p.page ?? 1
      const body: CatalogPage = {
        items: items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map(toSummary),
        page,
        pageSize: PAGE_SIZE,
        total,
        totalPages,
        facets,
      }
      return ok(body)
    },
    { read: true, catalog: true },
  ),

  r.get('/nfts/featured', () => ok({ items: getScenario().emptyCatalog ? [] : FEATURED_IDS.map((id) => toSummary(db().nfts[id]!)) }), { read: true }),

  r.get(
    '/nfts/:id',
    (ctx) => {
      const nft = db().nfts[param(ctx, 'id')]
      if (!nft) throw new DomainError(404, 'NOT_FOUND', 'Este NFT não existe ou foi removido.')
      return ok(nft)
    },
    { read: true },
  ),

  /** Artistas com obras no catálogo (derivado dos NFTs), do maior para o menor acervo. */
  r.get(
    '/artists',
    () => {
      const all = getScenario().emptyCatalog ? [] : Object.values(db().nfts)
      const byId = new Map<string, ArtistSummary>()
      for (const n of all) {
        const entry = byId.get(n.artist.id)
        if (entry) entry.nftCount += 1
        else byId.set(n.artist.id, { ...n.artist, nftCount: 1 })
      }
      const items = [...byId.values()].sort((a, b) => b.nftCount - a.nftCount || a.name.localeCompare(b.name))
      return ok({ items } satisfies ArtistList)
    },
    { read: true },
  ),
]

/* ------------------------------ Newsletter ------------------------------ */

const newsletter = [
  /** Só registra o endereço no estado simulado: nenhum e-mail é enviado. Repetir o mesmo endereço devolve a inscrição existente. */
  r.post('/newsletter', async (ctx) => {
    const input = await ctx.body(NewsletterInput)
    const list = (db().newsletter ??= {})
    const key = input.email.toLowerCase()
    const existing = list[key]
    if (existing) return ok({ email: key, subscribedAt: existing } satisfies NewsletterSubscription)
    const subscribedAt = new Date().toISOString()
    list[key] = subscribedAt
    persist()
    return ok({ email: key, subscribedAt } satisfies NewsletterSubscription, { status: 201 })
  }),
]

/* ------------------------------ Favoritos ------------------------------ */

const favorites = [
  r.get('/me/favorites', (ctx) => ok({ nftIds: db().favorites[ctx.user().user.id] ?? [] })),
  r.put('/me/favorites/:nftId', (ctx) => {
    const id = ctx.user().user.id
    const nftId = param(ctx, 'nftId')
    const nft = db().nfts[nftId]
    if (!nft) throw new DomainError(404, 'NOT_FOUND', 'NFT não encontrado')
    const list = (db().favorites[id] ??= [])
    if (!list.includes(nftId)) {
      list.push(nftId)
      nft.likes += 1
    }
    persist()
    return ok({ nftIds: list })
  }),
  r.delete('/me/favorites/:nftId', (ctx) => {
    const id = ctx.user().user.id
    const nftId = param(ctx, 'nftId')
    const list = db().favorites[id] ?? []
    if (list.includes(nftId)) {
      db().favorites[id] = list.filter((x) => x !== nftId)
      const nft = db().nfts[nftId]
      if (nft) nft.likes = Math.max(0, nft.likes - 1)
    }
    persist()
    return ok({ nftIds: db().favorites[id] })
  }),
]

/* ------------------------------ Carrinho ------------------------------ */

/** Com Authorization: carrinho do usuário (sessão precisa ser válida). Sem: carrinho do visitante (X-Cart-Id). */
function cartFor(ctx: Ctx) {
  const userId = ctx.token() ? ctx.user().user.id : null
  return getOrCreateCart(ctx.request.headers.get('x-cart-id'), userId)
}

const cart = [
  r.get('/cart', (ctx) => ok(cartView(cartFor(ctx)))),
  r.post('/cart/items', async (ctx) => {
    const input = await ctx.body(AddCartItemInput)
    const c = cartFor(ctx)
    addToCart(c, input.nftId, input.editionId, input.quantity)
    return ok(cartView(c), { status: 201 })
  }),
  r.patch('/cart/items/:itemId', async (ctx) => {
    const input = await ctx.body(z.object({ quantity: z.int().check(z.positive('Quantidade mínima é 1')) }))
    const c = cartFor(ctx)
    setItemQuantity(c, param(ctx, 'itemId'), input.quantity)
    return ok(cartView(c))
  }),
  r.delete('/cart/items/:itemId', (ctx) => {
    const c = cartFor(ctx)
    removeItem(c, param(ctx, 'itemId'))
    return ok(cartView(c))
  }),
  r.put('/cart/coupon', async (ctx) => {
    const input = await ctx.body(CouponInput)
    const c = cartFor(ctx)
    applyCoupon(c, input.code)
    return ok(cartView(c))
  }),
  r.delete('/cart/coupon', (ctx) => {
    const c = cartFor(ctx)
    removeCoupon(c)
    return ok(cartView(c))
  }),
  r.post('/cart/merge', async (ctx) => {
    const input = await ctx.body(z.object({ guestCartId: z.string() }))
    const c = getOrCreateCart(null, ctx.user().user.id)
    mergeCarts(input.guestCartId, c)
    return ok(cartView(c))
  }),
  r.post('/cart/accept-changes', (ctx) => {
    const c = cartFor(ctx)
    acceptChanges(c)
    return ok(cartView(c))
  }),
  r.post('/quote', async (ctx) => {
    const input = await ctx.body(QuoteInput)
    return ok(createQuote(cartFor(ctx), input.network))
  }),
]

/* ------------------------------ Pedidos ------------------------------ */

const stableHash = (value: unknown) => JSON.stringify(value, Object.keys(value as object).sort())

const orders = [
  r.post('/orders', async (ctx) => {
    const u = ctx.user()
    const key = ctx.request.headers.get('idempotency-key')
    if (!key || key.length < 8) throw new DomainError(422, 'VALIDATION_ERROR', 'Cabeçalho Idempotency-Key obrigatório.')
    const input = await ctx.body(CreateOrderInput)
    const hash = stableHash({ ...input, buyer: stableHash(input.buyer) })

    // Mesma chave: recupera o mesmo pedido; conteúdo diferente: conflito.
    const existingId = db().idempotency[`${u.user.id}:${key}`]
    if (existingId) {
      const existing = db().orders[existingId]!
      if (existing.requestHash !== hash)
        throw new DomainError(409, 'IDEMPOTENCY_CONFLICT', 'Esta chave de idempotência já foi usada com outro conteúdo.')
      return ok(publicOrder(existing), { headers: { 'Idempotent-Replayed': 'true' } })
    }

    const conn = db().connections[input.connectionId]
    const wallet = (db().wallets[u.user.id] ?? []).find((w) => w.id === input.walletId)
    if (!wallet) throw new DomainError(404, 'NOT_FOUND', 'Carteira não encontrada.')
    if (!conn || conn.userId !== u.user.id || conn.walletId !== wallet.id || conn.network !== input.network)
      throw new DomainError(409, 'WALLET_NOT_CONNECTED', 'Conecte a carteira na rede selecionada antes de confirmar.')

    const scenario = getScenario()
    const c = getOrCreateCart(null, u.user.id)
    const first = c.items[0]
    if (first && scenario.priceChangeOnSubmit && once('price-change-on-submit')) {
      const ed = db().nfts[first.nftId]!.editions.find((e) => e.id === first.editionId)!
      updateEdition(first.nftId, first.editionId, { priceEth: bpsOf(ed.priceEth, 11_000) })
    }
    if (first && scenario.soldOutOnSubmit && once('sold-out-on-submit')) updateEdition(first.nftId, first.editionId, { available: 0 })

    const order = createOrder({
      userId: u.user.id,
      cart: c,
      quoteId: input.quoteId,
      network: input.network,
      walletAddress: wallet.address,
      buyer: input.buyer,
      idempotencyKey: key,
      requestHash: hash,
    })
    // Pedido criado, mas a resposta só chega depois do timeout do cliente.
    if (scenario.orderCreateTimeout && once('order-timeout')) await delay(15_000)
    return ok(publicOrder(order), { status: 201 })
  }),

  r.get('/orders', (ctx) => {
    const u = ctx.user()
    const status = ctx.url.searchParams.get('status')
    const items = Object.values(db().orders)
      .filter((o) => o.userId === u.user.id && (!status || o.status === status))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(publicOrder)
    return ok({ items })
  }),

  r.get('/orders/:id', (ctx) => {
    const u = ctx.user()
    const o = db().orders[param(ctx, 'id')]
    // Pedido de outro usuário responde 404: não revela existência.
    if (!o || o.userId !== u.user.id) throw new DomainError(404, 'NOT_FOUND', 'Pedido não encontrado.')
    if (o.status === 'pending' && o.settleAt <= Date.now()) settleOrder(o.id)
    return ok(publicOrder(db().orders[o.id]!))
  }),
]

/* ------------------------------ Conta ------------------------------ */

const MAX_AVATAR = 2 * 1024 * 1024

const account = [
  r.get('/me/profile', (ctx) => ok(ctx.user().user)),
  r.patch('/me/profile', async (ctx) => {
    const u = ctx.user()
    const input = await ctx.body(ProfileInput)
    const others = Object.values(db().users).filter((x) => x.user.id !== u.user.id)
    const fields: Record<string, string> = {}
    if (others.some((x) => x.user.email.toLowerCase() === input.email.toLowerCase())) fields.email = 'Este e-mail já está em uso'
    if (others.some((x) => x.user.username === input.username)) fields.username = 'Este nome de usuário já está em uso'
    if (Object.keys(fields).length) throw new DomainError(409, 'CONFLICT', 'Alguns dados já estão em uso.', fields)
    Object.assign(u.user, input)
    persist()
    return ok(u.user)
  }),
  r.post('/me/avatar', async (ctx) => {
    const u = ctx.user()
    const form = await ctx.request.formData()
    const file = form.get('avatar')
    if (!(file instanceof File)) throw new DomainError(422, 'VALIDATION_ERROR', 'Envie uma imagem.', { avatar: 'Selecione uma imagem' })
    if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type))
      throw new DomainError(422, 'VALIDATION_ERROR', 'Formato não suportado.', { avatar: 'Use PNG, JPG, WEBP ou GIF' })
    if (file.size > MAX_AVATAR) throw new DomainError(422, 'VALIDATION_ERROR', 'Imagem muito grande.', { avatar: 'Máximo de 2 MB' })
    const buf = new Uint8Array(await file.arrayBuffer())
    let bin = ''
    for (const b of buf) bin += String.fromCharCode(b)
    u.user.avatarUrl = `data:${file.type};base64,${btoa(bin)}`
    persist()
    return ok(u.user)
  }),
  r.delete('/me/avatar', (ctx) => {
    const u = ctx.user()
    u.user.avatarUrl = null
    persist()
    return ok(u.user)
  }),
  r.put('/me/password', async (ctx) => {
    const u = ctx.user()
    const input = await ctx.body(PasswordInput)
    if ((await hashPassword(input.currentPassword, u.salt)) !== u.passwordHash)
      throw new DomainError(422, 'VALIDATION_ERROR', 'Senha atual incorreta.', { currentPassword: 'Senha atual incorreta' })
    if (input.currentPassword === input.newPassword)
      throw new DomainError(422, 'VALIDATION_ERROR', 'A nova senha deve ser diferente.', { newPassword: 'Use uma senha diferente da atual' })
    u.salt = randomId('salt')
    u.passwordHash = await hashPassword(input.newPassword, u.salt)
    persist()
    return new Response(null, { status: 204 })
  }),

  r.get('/me/wallets', (ctx) => ok({ items: db().wallets[ctx.user().user.id] ?? [] })),
  r.post('/me/wallets', async (ctx) => {
    const u = ctx.user()
    const input = await ctx.body(WalletInput)
    const list = (db().wallets[u.user.id] ??= [])
    if (list.some((w) => w.role === input.role))
      throw new DomainError(409, 'CONFLICT', `Você já tem uma carteira ${input.role === 'primary' ? 'principal' : 'secundária'}.`, { role: 'Já cadastrada; edite a existente' })
    if (list.some((w) => w.address.toLowerCase() === input.address.toLowerCase()))
      throw new DomainError(409, 'CONFLICT', 'Endereço já cadastrado.', { address: 'Este endereço já está cadastrado' })
    const wallet: Wallet = { ...input, id: randomId('wallet'), updatedAt: new Date().toISOString() }
    list.push(wallet)
    persist()
    return ok(wallet, { status: 201 })
  }),
  r.patch('/me/wallets/:id', async (ctx) => {
    const u = ctx.user()
    const input = await ctx.body(WalletInput)
    const list = db().wallets[u.user.id] ?? []
    const w = list.find((x) => x.id === param(ctx, 'id'))
    if (!w) throw new DomainError(404, 'NOT_FOUND', 'Carteira não encontrada.')
    if (list.some((x) => x.id !== w.id && x.role === input.role))
      throw new DomainError(409, 'CONFLICT', 'Já existe uma carteira com esta função.', { role: 'Função já ocupada por outra carteira' })
    if (list.some((x) => x.id !== w.id && x.address.toLowerCase() === input.address.toLowerCase()))
      throw new DomainError(409, 'CONFLICT', 'Endereço já cadastrado.', { address: 'Este endereço já está cadastrado' })
    Object.assign(w, input, { updatedAt: new Date().toISOString() })
    persist()
    return ok(w)
  }),

  /** Simulação de conexão com a extensão da carteira. */
  r.post('/me/wallets/:id/connect', async (ctx) => {
    const u = ctx.user()
    const input = await ctx.body(z.object({ network: Network }))
    const w = (db().wallets[u.user.id] ?? []).find((x) => x.id === param(ctx, 'id'))
    if (!w) throw new DomainError(404, 'NOT_FOUND', 'Carteira não encontrada.')
    if (!w.networks.includes(input.network))
      throw new DomainError(422, 'VALIDATION_ERROR', 'Esta carteira não está habilitada nesta rede.', { network: 'Rede não habilitada nesta carteira' })
    if (getScenario().walletRejects) throw new DomainError(409, 'WALLET_REJECTED', 'A conexão foi recusada na carteira.')
    const connection = { connectionId: randomId('conn'), userId: u.user.id, walletId: w.id, network: input.network, connectedAt: new Date().toISOString() }
    db().connections[connection.connectionId] = connection
    persist()
    const { userId: _u, ...pub } = connection
    return ok(pub)
  }),
  r.delete('/me/wallets/:id/connect/:connectionId', (ctx) => {
    const u = ctx.user()
    const c = db().connections[param(ctx, 'connectionId')]
    if (c && c.userId === u.user.id) delete db().connections[c.connectionId]
    persist()
    return new Response(null, { status: 204 })
  }),
]

/* ------------------------------ Ofertas ------------------------------ */

/** Cupons promocionais ainda válidos (os mesmos que `PUT /cart/coupon` aceita). */
const offers = [
  r.get('/coupons', () =>
    ok({
      items: seedCoupons
        .filter((c) => Date.parse(c.expiresAt) > Date.now())
        .map(({ code, description, percentBps }) => ({ code, description, percentBps })),
    }),
  ),
]

export const handlers = [...auth, ...catalog, ...newsletter, ...favorites, ...cart, ...orders, ...account, ...offers, realtimeHandler]
