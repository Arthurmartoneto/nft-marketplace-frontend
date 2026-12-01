/**
 * Sessão: token em localStorage (recuperável após refresh), estado em ['session'].
 * Login/logout/troca de usuário limpam o cache privado e reabrem o socket.
 */
import { queryOptions, useQuery } from '@tanstack/react-query'
import type { Session, SocialProvider } from '@/contracts'
import { guestCartStore, isApiError, tokenStore } from '@/api/client'
import { api } from '@/api/endpoints'
import { keys, queryClient } from '@/api/queries'
import { realtime } from '@/realtime/socket'
import { announce } from '@/lib/announcer'

export const sessionQuery = queryOptions({
  queryKey: keys.session,
  // Sem `signal`: a sessão é compartilhada por guards (beforeLoad) e observers; desmontar
  // um observer não pode cancelar a verificação que um guard está aguardando.
  queryFn: async (): Promise<Session | null> => {
    if (!tokenStore.get()) return null
    try {
      return await api.auth.session()
    } catch (e) {
      if (isApiError(e) && e.status === 401) {
        tokenStore.set(null)
        return null
      }
      throw e
    }
  },
  staleTime: Infinity,
  retry: (count, e) => isApiError(e) && e.transient && count < 2,
})

export function useSession() {
  const query = useQuery(sessionQuery)
  const session = query.data ?? null
  return { session, user: session?.user ?? null, isLoading: query.isPending }
}

/** Dono do carrinho no cache. */
export const cartOwner = (session: Session | null) => session?.user.id ?? 'guest'

function dropPrivateCache() {
  queryClient.removeQueries({ queryKey: ['user'] })
  queryClient.removeQueries({ queryKey: ['cart'] })
}

/** Inicia a sessão recém-criada (login ou cadastro). */
export async function startSession(session: Session) {
  const previous = queryClient.getQueryData<Session | null>(keys.session)
  if (previous && previous.user.id !== session.user.id) clearCheckoutDraft()
  dropPrivateCache()
  tokenStore.set(session.token)
  queryClient.setQueryData(keys.session, session)
  // Itens do visitante passam para o carrinho do usuário.
  const guest = guestCartStore.get()
  if (guest) {
    try {
      const merged = await api.cart.merge(guest)
      queryClient.setQueryData(keys.cart(session.user.id), merged)
      guestCartStore.set(null)
    } catch {
      // Login não depende do merge: o carrinho do visitante segue guardado para nova tentativa.
      announce('Não foi possível juntar os itens do carrinho de visitante agora.', 'warning')
    }
  }
  void realtime.connect(session.token, session.user.id)
}

/**
 * Login social (simulado pela API): depois da resposta, segue exatamente o caminho do login
 * por senha (`startSession`: token, merge do carrinho de visitante, socket).
 */
export async function loginSocial(provider: SocialProvider): Promise<Session> {
  const session = await api.auth.social(provider)
  await startSession(session)
  return session
}

/** Encerra localmente (logout, expiração, sessão inválida). */
export function endSession({ keepDraft = false } = {}) {
  tokenStore.set(null)
  dropPrivateCache()
  queryClient.setQueryData(keys.session, null)
  if (!keepDraft) clearCheckoutDraft()
  void realtime.connect(null, null)
}

export async function logout() {
  try {
    await api.auth.logout()
  } catch {
    /* sessão já inválida no servidor: segue o logout local */
  }
  endSession()
}

/* ----------------- rascunho do checkout (retomada após expiração) ----------------- */

const DRAFT_KEY = 'nftm:client:checkout-draft'

export interface CheckoutDraft {
  userId: string
  buyer: { fullName: string; email: string; country: string }
  walletId: string | null
  network: string | null
  step: number
}

export function saveCheckoutDraft(d: CheckoutDraft) {
  sessionStorage.setItem(DRAFT_KEY, JSON.stringify(d))
}

export function loadCheckoutDraft(userId: string): CheckoutDraft | null {
  try {
    const d = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? 'null') as CheckoutDraft | null
    return d && d.userId === userId ? d : null
  } catch {
    return null
  }
}

export function clearCheckoutDraft() {
  sessionStorage.removeItem(DRAFT_KEY)
}
