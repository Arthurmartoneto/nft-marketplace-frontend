import { useSyncExternalStore } from 'react'

/** Mesmo corte do `lg` do Tailwind: troca entre a composição móvel e a de desktop. */
const QUERY = '(min-width: 1024px)'

const subscribe = (onChange: () => void) => {
  const media = window.matchMedia(QUERY)
  media.addEventListener('change', onChange)
  return () => media.removeEventListener('change', onChange)
}

/**
 * Usado só onde o mesmo controle existe nas duas composições (favoritar, compra):
 * renderizar um único nó evita rótulos e `data-testid` duplicados no DOM.
 */
export const useIsDesktop = () =>
  useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => true,
  )
