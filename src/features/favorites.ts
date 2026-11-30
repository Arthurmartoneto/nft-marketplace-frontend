import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Favorites } from '@/contracts'
import { isApiError } from '@/api/client'
import { api } from '@/api/endpoints'
import { keys, q } from '@/api/queries'
import { announce } from '@/lib/announcer'
import { useSession } from '@/session/session'

export function useFavorites() {
  const { user } = useSession()
  const query = useQuery({ ...q.favorites(user?.id ?? '_'), enabled: !!user })
  const ids = new Set(query.data?.nftIds ?? [])
  return { ...query, isFavorite: (id: string) => ids.has(id), enabled: !!user }
}

/**
 * Atualização otimista com rollback: o coração muda na hora; em falha volta ao
 * estado anterior, avisa e reconcilia com o servidor.
 */
export function useToggleFavorite() {
  const qc = useQueryClient()
  const { user } = useSession()
  return useMutation({
    mutationFn: ({ nftId, favorite }: { nftId: string; favorite: boolean; name: string }) =>
      favorite ? api.favorites.add(nftId) : api.favorites.remove(nftId),
    onMutate: async ({ nftId, favorite }) => {
      if (!user) return { previous: undefined }
      const key = keys.favorites(user.id)
      await qc.cancelQueries({ queryKey: key })
      const previous = qc.getQueryData<Favorites>(key)
      const set = new Set(previous?.nftIds ?? [])
      if (favorite) set.add(nftId)
      else set.delete(nftId)
      qc.setQueryData<Favorites>(key, { nftIds: [...set] })
      return { previous, key }
    },
    onError: (err, { favorite, name }, ctx) => {
      if (ctx?.key) qc.setQueryData(ctx.key, ctx.previous)
      if (isApiError(err) && err.status === 401) return
      announce(`Não foi possível ${favorite ? 'favoritar' : 'remover dos favoritos'} "${name}". Tente de novo.`, 'error')
    },
    onSuccess: (data, { favorite, name }) => {
      if (user) qc.setQueryData(keys.favorites(user.id), data)
      announce(favorite ? `"${name}" adicionado aos favoritos.` : `"${name}" removido dos favoritos.`, 'success')
    },
    onSettled: () => {
      if (user) void qc.invalidateQueries({ queryKey: keys.favorites(user.id) })
    },
  })
}
