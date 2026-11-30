/**
 * Cliente HTTP único. Toda chamada REST passa por aqui:
 *  - aguarda a camada de mocks (quando ativa) sem bloquear a primeira pintura;
 *  - injeta Authorization e X-Cart-Id;
 *  - normaliza erros em `ApiRequestError` (código + campos);
 *  - em 401 de sessão, notifica a camada de sessão (que guarda o destino e redireciona).
 * Não há respostas fictícias nem caminhos alternativos de negócio aqui.
 */
import axios, { AxiosError, type AxiosRequestConfig } from 'axios'
import type * as z from 'zod/mini'
import { ApiError, type ErrorCode } from '@/contracts'

export const API_URL = import.meta.env.VITE_API_URL ?? 'https://api.nft-market.mock'

let mocksReady: Promise<void> = Promise.resolve()
export const setMocksReady = (p: Promise<void>) => {
  mocksReady = p
}
export const whenMocksReady = () => mocksReady

/* ---------------------- armazenamento do cliente ---------------------- */

const TOKEN_KEY = 'nftm:client:token'
const CART_KEY = 'nftm:client:guest-cart'

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t: string | null) => (t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY)),
}

export const guestCartStore = {
  get: () => localStorage.getItem(CART_KEY),
  set: (id: string | null) => (id ? localStorage.setItem(CART_KEY, id) : localStorage.removeItem(CART_KEY)),
}

/* ------------------------------- erros ------------------------------- */

export class ApiRequestError extends Error {
  constructor(
    public status: number,
    public code: ErrorCode | 'NETWORK' | 'TIMEOUT' | 'CANCELED' | 'BAD_RESPONSE',
    message: string,
    public fields: Record<string, string> = {},
    public details?: unknown,
  ) {
    super(message)
    this.name = 'ApiRequestError'
  }

  /** Falhas que valem nova tentativa automática. */
  get transient() {
    return this.code === 'NETWORK' || this.code === 'TIMEOUT' || this.code === 'TRANSIENT' || this.status >= 500
  }
}

export const isApiError = (e: unknown): e is ApiRequestError => e instanceof ApiRequestError

type SessionListener = (code: 'SESSION_EXPIRED' | 'SESSION_INVALID') => void
let onSessionLost: SessionListener = () => {}
export const setSessionLostHandler = (fn: SessionListener) => {
  onSessionLost = fn
}

/* ------------------------------ instância ------------------------------ */

export const http = axios.create({ baseURL: API_URL, timeout: 10_000 })

http.interceptors.request.use(async (config) => {
  await mocksReady
  const token = tokenStore.get()
  if (token) config.headers.set('Authorization', `Bearer ${token}`)
  const cart = guestCartStore.get()
  if (cart) config.headers.set('X-Cart-Id', cart)
  return config
})

http.interceptors.response.use(
  (r) => r,
  (error: AxiosError) => {
    if (axios.isCancel(error)) throw new ApiRequestError(0, 'CANCELED', 'Requisição cancelada')
    if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT')
      throw new ApiRequestError(0, 'TIMEOUT', 'O servidor demorou para responder.')
    if (!error.response) throw new ApiRequestError(0, 'NETWORK', 'Sem conexão com o servidor. Verifique sua rede e tente de novo.')
    const parsed = ApiError.safeParse(error.response.data)
    const status = error.response.status
    if (!parsed.success) throw new ApiRequestError(status, status >= 500 ? 'TRANSIENT' : 'INTERNAL', 'Resposta inesperada do servidor.')
    const { code, message, fields, details } = parsed.data.error
    const sentToken = (error.config?.headers?.Authorization as string | undefined)?.slice(7)
    // Só derruba a sessão se o token rejeitado ainda é o atual (evita corrida após novo login).
    if (status === 401 && (code === 'SESSION_EXPIRED' || code === 'SESSION_INVALID') && sentToken && sentToken === tokenStore.get())
      onSessionLost(code)
    throw new ApiRequestError(status, code, message, fields, details)
  },
)

/** Requisição tipada: a resposta é validada pelo schema do contrato. */
export async function request<S extends z.ZodMiniType>(schema: S, config: AxiosRequestConfig): Promise<z.infer<S>> {
  const res = await http.request(config)
  const parsed = schema.safeParse(res.data)
  if (!parsed.success) {
    console.error('[api] contrato violado', config.method, config.url, parsed.error.issues)
    throw new ApiRequestError(res.status, 'BAD_RESPONSE', 'Resposta fora do contrato.')
  }
  return parsed.data
}

export async function requestVoid(config: AxiosRequestConfig): Promise<void> {
  await http.request(config)
}
