import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import type { AddCartItemInput, Cart } from '@/contracts'
import { guestCartStore } from '@/api/client'
import { api } from '@/api/endpoints'
import { keys, q } from '@/api/queries'
import { announce } from '@/lib/announcer'
import { cartOwner, useSession } from '@/session/session'

export function useCart() {
  const { session, isLoading } = useSession()
  const owner = cartOwner(session)
  const query = useQuery({ ...q.cart(owner), enabled: !isLoading })
  // Visitante: guarda o id do carrinho para sobreviver ao refresh.
  useEffect(() => {
    if (owner === 'guest' && query.data && query.data.ownerId === null && guestCartStore.get() !== query.data.id) guestCartStore.set(query.data.id)
  }, [owner, query.data])
  const count = query.data?.items.reduce((s, i) => s + i.quantity, 0) ?? 0
  return { ...query, owner, count }
}

/** Todas as mutations do carrinho respondem o carrinho atualizado → grava direto no cache. */
function useCartMutation<V>(fn: (v: V) => Promise<Cart>, success?: (v: V) => string | null) {
  const qc = useQueryClient()
  const { session } = useSession()
  const owner = cartOwner(session)
  return useMutation({
    mutationFn: fn,
    onSuccess: (cart, vars) => {
      if (owner === 'guest' && cart.ownerId === null) guestCartStore.set(cart.id)
      qc.setQueryData(keys.cart(owner), cart)
      const msg = success?.(vars)
      if (msg) announce(msg, 'success')
    },
    onError: () => {
      // Estado do servidor pode ter mudado (estoque): reconcilia.
      void qc.invalidateQueries({ queryKey: keys.cart(owner) })
    },
  })
}

export const useAddToCart = () =>
  useCartMutation((v: AddCartItemInput & { name: string }) => api.cart.add(v), (v) => `${v.name} adicionado ao carrinho.`)

export const useSetQuantity = () => useCartMutation((v: { itemId: string; quantity: number }) => api.cart.setQuantity(v.itemId, v.quantity))

export const useRemoveItem = () =>
  useCartMutation((v: { itemId: string; name: string }) => api.cart.remove(v.itemId), (v) => `${v.name} removido do carrinho.`)

export const useApplyCoupon = () => useCartMutation((code: string) => api.cart.applyCoupon(code), (c) => `Cupom ${c.toUpperCase()} aplicado.`)

export const useRemoveCoupon = () => useCartMutation(() => api.cart.removeCoupon(), () => 'Cupom removido.')

export const useAcceptChanges = () => useCartMutation(() => api.cart.acceptChanges(), () => 'Novos valores aceitos.')
