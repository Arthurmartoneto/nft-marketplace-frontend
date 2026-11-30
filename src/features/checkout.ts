/**
 * Envio de pedido idempotente.
 *  - Uma chave por tentativa (= por cotação confirmada), salva em sessionStorage:
 *    refresh/reenvio usa a MESMA chave e recupera o mesmo pedido.
 *  - Timeout/queda de rede: reenvia automaticamente com a mesma chave.
 *  - Cliques repetidos: a mutation em andamento é reaproveitada.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRef } from 'react'
import type { CreateOrderInput, Order, Quote } from '@/contracts'
import { isApiError } from '@/api/client'
import { api } from '@/api/endpoints'
import { keys } from '@/api/queries'
import { newIdempotencyKey } from '@/lib/utils'

const ATTEMPT_KEY = 'nftm:client:order-attempt'

interface Attempt {
  userId: string
  quoteId: string
  key: string
}

function keyFor(userId: string, quoteId: string): string {
  try {
    const saved = JSON.parse(sessionStorage.getItem(ATTEMPT_KEY) ?? 'null') as Attempt | null
    if (saved && saved.userId === userId && saved.quoteId === quoteId) return saved.key
  } catch {
    /* ignora */
  }
  const attempt: Attempt = { userId, quoteId, key: newIdempotencyKey() }
  sessionStorage.setItem(ATTEMPT_KEY, JSON.stringify(attempt))
  return attempt.key
}

export const clearAttempt = () => sessionStorage.removeItem(ATTEMPT_KEY)

const MAX_RETRIES = 3

export function usePlaceOrder(userId: string, owner: string, onRetry: (n: number) => void) {
  const qc = useQueryClient()
  const inFlight = useRef<Promise<Order> | null>(null)

  return useMutation({
    mutationFn: async (input: CreateOrderInput): Promise<Order> => {
      if (inFlight.current) return inFlight.current
      const key = keyFor(userId, input.quoteId)
      const run = async () => {
        for (let attempt = 0; ; attempt++) {
          try {
            return await api.orders.create(input, key)
          } catch (e) {
            const retriable = isApiError(e) && (e.code === 'TIMEOUT' || e.code === 'NETWORK' || e.code === 'TRANSIENT')
            if (!retriable || attempt >= MAX_RETRIES) throw e
            onRetry(attempt + 1)
            await new Promise((r) => setTimeout(r, 600 * (attempt + 1)))
          }
        }
      }
      inFlight.current = run().finally(() => {
        inFlight.current = null
      })
      return inFlight.current
    },
    onSuccess: (order) => {
      clearAttempt()
      qc.setQueryData(keys.order(userId, order.id), order)
      void qc.invalidateQueries({ queryKey: keys.pendingOrders(userId) })
    },
    onError: (e) => {
      if (isApiError(e) && e.code === 'QUOTE_STALE') {
        // O servidor devolve a cotação nova: a UI mostra as mudanças e pede nova confirmação.
        void qc.invalidateQueries({ queryKey: keys.cart(owner) })
        void qc.invalidateQueries({ queryKey: keys.nfts })
      }
    },
  })
}

/** Mesma cotação do ponto de vista do usuário (valores e itens). */
export function sameValues(a: Quote, b: Quote) {
  return (
    a.totalEth === b.totalEth &&
    a.subtotalEth === b.subtotalEth &&
    a.discountEth === b.discountEth &&
    a.networkFeeEth === b.networkFeeEth &&
    a.lines.length === b.lines.length &&
    a.lines.every((l, i) => {
      const o = b.lines[i]
      return o && o.itemId === l.itemId && o.quantity === l.quantity && o.unitPriceEth === l.unitPriceEth && o.status === l.status
    })
  )
}
