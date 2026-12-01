/** Funções REST tipadas, uma por operação do contrato. */
import * as z from 'zod/mini'
import {
  ArtistList,
  NewsletterSubscription,
  type NewsletterInput,
  Cart,
  CatalogPage,
  CouponList,
  FeaturedResponse,
  Favorites,
  NftDetail,
  Order,
  OrderList,
  Quote,
  Session,
  User,
  Wallet,
  WalletConnection,
  type AddCartItemInput,
  type CatalogParams,
  type CreateOrderInput,
  type LoginInput,
  type Network,
  type PasswordInput,
  type ProfileInput,
  type RegisterInput,
  type SocialProvider,
  type WalletInput,
} from '@/contracts'
import { request, requestVoid } from './client'

type Signal = { signal?: AbortSignal }

export const api = {
  auth: {
    register: (input: RegisterInput) => request(Session, { method: 'POST', url: '/auth/register', data: input }),
    login: (input: LoginInput) => request(Session, { method: 'POST', url: '/auth/login', data: input }),
    session: ({ signal }: Signal = {}) => request(Session, { method: 'GET', url: '/auth/session', signal }),
    logout: () => requestVoid({ method: 'POST', url: '/auth/logout' }),
    /** Sempre 202: a resposta não revela se o e-mail tem conta. */
    passwordReset: (email: string) => requestVoid({ method: 'POST', url: '/auth/password-reset', data: { email } }),
    social: (provider: SocialProvider) => request(Session, { method: 'POST', url: '/auth/social', data: { provider } }),
  },

  nfts: {
    list: (params: CatalogParams, { signal }: Signal = {}) => {
      const sp = new URLSearchParams()
      if (params.q) sp.set('q', params.q)
      for (const c of params.category ?? []) sp.append('category', c)
      if (params.network) sp.set('network', params.network)
      if (params.minPrice) sp.set('minPrice', params.minPrice)
      if (params.maxPrice) sp.set('maxPrice', params.maxPrice)
      if (params.available) sp.set('available', 'true')
      if (params.sort) sp.set('sort', params.sort)
      if (params.page) sp.set('page', String(params.page))
      return request(CatalogPage, { method: 'GET', url: `/nfts?${sp}`, signal })
    },
    featured: ({ signal }: Signal = {}) => request(FeaturedResponse, { method: 'GET', url: '/nfts/featured', signal }),
    detail: (id: string, { signal }: Signal = {}) => request(NftDetail, { method: 'GET', url: `/nfts/${encodeURIComponent(id)}`, signal }),
  },

  artists: {
    list: ({ signal }: Signal = {}) => request(ArtistList, { method: 'GET', url: '/artists', signal }),
  },

  newsletter: {
    subscribe: (input: NewsletterInput) => request(NewsletterSubscription, { method: 'POST', url: '/newsletter', data: input }),
  },

  favorites: {
    list: ({ signal }: Signal = {}) => request(Favorites, { method: 'GET', url: '/me/favorites', signal }),
    add: (nftId: string) => request(Favorites, { method: 'PUT', url: `/me/favorites/${nftId}` }),
    remove: (nftId: string) => request(Favorites, { method: 'DELETE', url: `/me/favorites/${nftId}` }),
  },

  cart: {
    get: ({ signal }: Signal = {}) => request(Cart, { method: 'GET', url: '/cart', signal }),
    add: (input: AddCartItemInput) => request(Cart, { method: 'POST', url: '/cart/items', data: input }),
    setQuantity: (itemId: string, quantity: number) => request(Cart, { method: 'PATCH', url: `/cart/items/${itemId}`, data: { quantity } }),
    remove: (itemId: string) => request(Cart, { method: 'DELETE', url: `/cart/items/${itemId}` }),
    applyCoupon: (code: string) => request(Cart, { method: 'PUT', url: '/cart/coupon', data: { code } }),
    removeCoupon: () => request(Cart, { method: 'DELETE', url: '/cart/coupon' }),
    merge: (guestCartId: string) => request(Cart, { method: 'POST', url: '/cart/merge', data: { guestCartId } }),
    acceptChanges: () => request(Cart, { method: 'POST', url: '/cart/accept-changes' }),
    quote: (network: Network) => request(Quote, { method: 'POST', url: '/quote', data: { network } }),
  },

  orders: {
    /** Timeout curto: o cenário de timeout é recuperado reenviando a mesma chave. */
    create: (input: CreateOrderInput, idempotencyKey: string) =>
      request(Order, { method: 'POST', url: '/orders', data: input, headers: { 'Idempotency-Key': idempotencyKey }, timeout: 6_000 }),
    get: (id: string, { signal }: Signal = {}) => request(Order, { method: 'GET', url: `/orders/${id}`, signal }),
    list: (status?: 'pending' | 'confirmed' | 'rejected', { signal }: Signal = {}) =>
      request(OrderList, { method: 'GET', url: status ? `/orders?status=${status}` : '/orders', signal }),
  },

  profile: {
    get: ({ signal }: Signal = {}) => request(User, { method: 'GET', url: '/me/profile', signal }),
    update: (input: ProfileInput) => request(User, { method: 'PATCH', url: '/me/profile', data: input }),
    uploadAvatar: (file: Blob, filename: string) => {
      const form = new FormData()
      form.append('avatar', file, filename)
      return request(User, { method: 'POST', url: '/me/avatar', data: form })
    },
    removeAvatar: () => request(User, { method: 'DELETE', url: '/me/avatar' }),
    changePassword: (input: PasswordInput) => requestVoid({ method: 'PUT', url: '/me/password', data: input }),
  },

  wallets: {
    list: ({ signal }: Signal = {}) => request(z.object({ items: z.array(Wallet) }), { method: 'GET', url: '/me/wallets', signal }),
    create: (input: WalletInput) => request(Wallet, { method: 'POST', url: '/me/wallets', data: input }),
    update: (id: string, input: WalletInput) => request(Wallet, { method: 'PATCH', url: `/me/wallets/${id}`, data: input }),
    connect: (id: string, network: Network) => request(WalletConnection, { method: 'POST', url: `/me/wallets/${id}/connect`, data: { network } }),
    disconnect: (id: string, connectionId: string) => requestVoid({ method: 'DELETE', url: `/me/wallets/${id}/connect/${connectionId}` }),
  },

  coupons: {
    list: ({ signal }: Signal = {}) => request(CouponList, { method: 'GET', url: '/coupons', signal }),
  },
}
