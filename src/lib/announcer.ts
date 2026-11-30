/**
 * Feedback acessível: cada mensagem vira um toast visível e é lida por leitores
 * de tela via região aria-live (assertive para erro, polite para o resto).
 */
export type Tone = 'info' | 'success' | 'warning' | 'error'

export interface Announcement {
  id: number
  message: string
  tone: Tone
}

type Listener = (items: Announcement[]) => void

let items: Announcement[] = []
let seq = 0
const listeners = new Set<Listener>()
const emit = () => listeners.forEach((l) => l(items))

export function announce(message: string, tone: Tone = 'info', ttl = 6000) {
  const id = ++seq
  items = [...items.filter((i) => i.message !== message), { id, message, tone }].slice(-4)
  emit()
  if (ttl > 0) setTimeout(() => dismiss(id), ttl)
  return id
}

export function dismiss(id: number) {
  items = items.filter((i) => i.id !== id)
  emit()
}

export function subscribeAnnouncements(fn: Listener) {
  listeners.add(fn)
  fn(items)
  return () => {
    listeners.delete(fn)
  }
}

export const getAnnouncements = () => items
