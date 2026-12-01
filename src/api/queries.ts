/**
 * Chaves e queryOptions. Política (documentada no ARCHITECTURE.md):
 *  - dados privados ficam sob ['user', userId, ...] → isolados por usuário e
 *    removidos em bloco no logout/troca de usuário;
 *  - o carrinho é chaveado pelo dono (userId ou 'guest');
 *  - o catálogo é chaveado pelos parâmetros normalizados da busca;
 *  - o `signal` do Query chega ao Axios: trocar de filtro cancela a requisição anterior.
 */
import { QueryClient, keepPreviousData, queryOptions } from '@tanstack/react-query'
import type { CatalogParams, Network } from '@/contracts'
import { isApiError } from './client'
import { api } from './endpoints'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      // Só falhas transitórias são repetidas (rede, timeout, 5xx). 4xx é resposta definitiva.
      retry: (count, error) => isApiError(error) && error.transient && count < 2,
      retryDelay: (attempt) => Math.min(400 * 2 ** attempt, 3_000),
      refetchOnWindowFocus: true,
    },
    mutations: { retry: false },
  },
})

/** Normaliza para que filtros equivalentes compartilhem cache. */
export function normalizeCatalog(p: CatalogParams): CatalogParams {
  return {
    q: p.q?.trim() || undefined,
    category: p.category?.length ? [...p.category].sort() : undefined,
    network: p.network,
    minPrice: p.minPrice,
    maxPrice: p.maxPrice,
    available: p.available || undefined,
    sort: p.sort,
    page: p.page && p.page > 1 ? p.page : undefined,
  }
}

export const keys = {
  session: ['session'] as const,
  nfts: ['nfts'] as const,
  catalog: (p: CatalogParams) => ['nfts', 'list', normalizeCatalog(p)] as const,
  featured: ['nfts', 'featured'] as const,
  nft: (id: string) => ['nfts', 'detail', id] as const,
  artists: ['artists'] as const,
  user: (userId: string) => ['user', userId] as const,
  favorites: (userId: string) => ['user', userId, 'favorites'] as const,
  profile: (userId: string) => ['user', userId, 'profile'] as const,
  wallets: (userId: string) => ['user', userId, 'wallets'] as const,
  order: (userId: string, id: string) => ['user', userId, 'orders', id] as const,
  pendingOrders: (userId: string) => ['user', userId, 'orders', 'pending'] as const,
  orders: (userId: string) => ['user', userId, 'orders', 'all'] as const,
  confirmedOrders: (userId: string) => ['user', userId, 'orders', 'confirmed'] as const,
  coupons: ['coupons'] as const,
  cart: (owner: string) => ['cart', owner] as const,
  quote: (owner: string, network: Network, cartVersion: number) => ['cart', owner, 'quote', network, cartVersion] as const,
}

export const q = {
  catalog: (p: CatalogParams) =>
    queryOptions({
      queryKey: keys.catalog(p),
      queryFn: ({ signal }) => api.nfts.list(normalizeCatalog(p), { signal }),
      placeholderData: keepPreviousData,
    }),
  featured: () => queryOptions({ queryKey: keys.featured, queryFn: ({ signal }) => api.nfts.featured({ signal }), staleTime: 60_000 }),
  nft: (id: string) => queryOptions({ queryKey: keys.nft(id), queryFn: ({ signal }) => api.nfts.detail(id, { signal }) }),
  artists: () => queryOptions({ queryKey: keys.artists, queryFn: ({ signal }) => api.artists.list({ signal }), staleTime: 60_000 }),
  favorites: (userId: string) => queryOptions({ queryKey: keys.favorites(userId), queryFn: ({ signal }) => api.favorites.list({ signal }) }),
  profile: (userId: string) => queryOptions({ queryKey: keys.profile(userId), queryFn: ({ signal }) => api.profile.get({ signal }) }),
  wallets: (userId: string) => queryOptions({ queryKey: keys.wallets(userId), queryFn: ({ signal }) => api.wallets.list({ signal }) }),
  order: (userId: string, id: string) =>
    queryOptions({
      queryKey: keys.order(userId, id),
      queryFn: ({ signal }) => api.orders.get(id, { signal }),
      // Pedido pendente: o evento order.updated é o caminho principal; o polling lento é rede de segurança.
      refetchInterval: (query) => (query.state.data?.status === 'pending' ? 10_000 : false),
    }),
  pendingOrders: (userId: string) =>
    queryOptions({ queryKey: keys.pendingOrders(userId), queryFn: ({ signal }) => api.orders.list('pending', { signal }) }),
  /** Histórico completo (Atividade). Sempre refeito ao abrir; com pedido pendente, polling lento como no recibo. */
  orders: (userId: string) =>
    queryOptions({
      queryKey: keys.orders(userId),
      queryFn: ({ signal }) => api.orders.list(undefined, { signal }),
      staleTime: 0,
      refetchInterval: (query) => (query.state.data?.items.some((o) => o.status === 'pending') ? 10_000 : false),
    }),
  /** Pedidos confirmados (Arquivos baixados). */
  confirmedOrders: (userId: string) =>
    queryOptions({ queryKey: keys.confirmedOrders(userId), queryFn: ({ signal }) => api.orders.list('confirmed', { signal }), staleTime: 0 }),
  /** Cupons promocionais ativos: dado público, igual para todos os usuários. */
  coupons: () => queryOptions({ queryKey: keys.coupons, queryFn: ({ signal }) => api.coupons.list({ signal }), staleTime: 60_000 }),
  cart: (owner: string) => queryOptions({ queryKey: keys.cart(owner), queryFn: ({ signal }) => api.cart.get({ signal }), staleTime: 10_000 }),
  quote: (owner: string, network: Network, cartVersion: number) =>
    queryOptions({
      queryKey: keys.quote(owner, network, cartVersion),
      queryFn: () => api.cart.quote(network),
      staleTime: 0,
      placeholderData: keepPreviousData,
    }),
}
