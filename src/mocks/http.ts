/**
 * Infra comum dos handlers REST: latência e falhas do cenário, autenticação,
 * formato único de erro e validação do corpo com os mesmos schemas do cliente.
 */
import { HttpResponse, delay, http, type DefaultBodyType, type HttpResponseResolver, type PathParams } from 'msw'
import type * as z from 'zod/mini'
import type { ApiError, ErrorCode } from '@/contracts'
import { db, loadDb, type UserRecord } from './db'
import { DomainError, resumeOrders } from './domain'
import { getScenario, nextLatency, nextReadFailure, takeForcedFailure, type FailureKind } from './scenarios'

export const API = import.meta.env.VITE_API_URL ?? 'https://api.nft-market.mock'

export const ok = <T extends DefaultBodyType>(body: T, init?: ResponseInit) => HttpResponse.json(body, init)

export const fail = (status: number, code: ErrorCode | string, message: string, fields?: Record<string, string>, details?: unknown) =>
  HttpResponse.json<ApiError>({ error: { code: code as ErrorCode, message, ...(fields && { fields }), ...(details !== undefined && { details }) } }, { status })

function failureResponse(kind: FailureKind) {
  if (kind === 'network') return HttpResponse.error()
  return fail(kind, kind >= 500 ? 'TRANSIENT' : 'INTERNAL', kind >= 500 ? 'Serviço temporariamente indisponível. Tente novamente.' : 'Falha simulada.')
}

export class Ctx {
  constructor(
    public request: Request,
    public params: PathParams,
    public route: string,
  ) {}

  get url() {
    return new URL(this.request.url)
  }

  token(): string | null {
    const h = this.request.headers.get('authorization')
    return h?.startsWith('Bearer ') ? h.slice(7) : null
  }

  /** Usuário da sessão (ou null). Não falha: rotas públicas usam isto. */
  optionalUser(): UserRecord | null {
    const t = this.token()
    const s = t ? db().sessions[t] : undefined
    if (!s || Date.parse(s.expiresAt) <= Date.now()) return null
    return db().users[s.userId] ?? null
  }

  /** Exige sessão válida; 401 com código distinto para expirada x inválida. */
  user(): UserRecord {
    const t = this.token()
    if (!t) throw new DomainError(401, 'SESSION_INVALID', 'Faça login para continuar.')
    const s = db().sessions[t]
    if (!s) throw new DomainError(401, 'SESSION_INVALID', 'Sessão inválida. Faça login novamente.')
    if (Date.parse(s.expiresAt) <= Date.now()) throw new DomainError(401, 'SESSION_EXPIRED', 'Sua sessão expirou. Faça login novamente.')
    if (getScenario().forbiddenPrivate) throw new DomainError(403, 'FORBIDDEN', 'Você não tem permissão para acessar este recurso.')
    const u = db().users[s.userId]
    if (!u) throw new DomainError(401, 'SESSION_INVALID', 'Sessão inválida.')
    return u
  }

  async body<S extends z.ZodMiniType>(schema: S): Promise<z.infer<S>> {
    let raw: unknown
    try {
      raw = await this.request.clone().json()
    } catch {
      throw new DomainError(400, 'VALIDATION_ERROR', 'Corpo da requisição inválido.')
    }
    const parsed = schema.safeParse(raw)
    if (!parsed.success) {
      const fields: Record<string, string> = {}
      for (const issue of parsed.error.issues) {
        const key = issue.path.join('.') || '_'
        fields[key] ??= issue.message
      }
      throw new DomainError(422, 'VALIDATION_ERROR', 'Verifique os campos destacados.', fields)
    }
    return parsed.data
  }
}

type Handler = (ctx: Ctx) => Promise<Response> | Response

interface RouteOptions {
  /** Leitura sujeita às falhas de leitura do cenário (catálogo/detalhe). */
  read?: boolean
  catalog?: boolean
}

let ready: Promise<void> | null = null
const ensureDb = () =>
  (ready ??= loadDb().then(() => {
    resumeOrders()
  }))

function route(method: 'get' | 'post' | 'put' | 'patch' | 'delete', path: string, handler: Handler, opts: RouteOptions = {}) {
  const key = `${method.toUpperCase()} ${path}`
  const resolver: HttpResponseResolver = async ({ request, params }) => {
    await ensureDb()
    await delay(nextLatency(opts.catalog ? 'catalog' : 'other'))
    const forced = takeForcedFailure(key)
    if (forced !== null) return failureResponse(forced)
    if (opts.read) {
      const f = nextReadFailure()
      if (f !== null) return failureResponse(f)
    }
    try {
      return await handler(new Ctx(request, params, key))
    } catch (e) {
      if (e instanceof DomainError) return fail(e.status, e.code, e.message, e.fields, e.details)
      console.error('[mock] erro inesperado', key, e)
      return fail(500, 'INTERNAL', 'Erro interno simulado.')
    }
  }
  return http[method](`${API}${path}`, resolver)
}

export const r = {
  get: (path: string, h: Handler, o?: RouteOptions) => route('get', path, h, o),
  post: (path: string, h: Handler, o?: RouteOptions) => route('post', path, h, o),
  put: (path: string, h: Handler, o?: RouteOptions) => route('put', path, h, o),
  patch: (path: string, h: Handler, o?: RouteOptions) => route('patch', path, h, o),
  delete: (path: string, h: Handler, o?: RouteOptions) => route('delete', path, h, o),
}

export { ensureDb }
