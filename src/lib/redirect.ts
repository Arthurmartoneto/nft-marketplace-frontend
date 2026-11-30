/** Só aceita destinos internos (evita open redirect via ?redirect=). */
export function safeRedirect(target: string | undefined): string {
  if (!target || !target.startsWith('/') || target.startsWith('//') || target.startsWith('/login') || target.startsWith('/register')) return '/'
  return target
}
