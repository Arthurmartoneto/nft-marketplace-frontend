/**
 * Aritmética de ETH sem perda de precisão.
 * Strings decimais na borda (API/UI), bigint em wei (18 casas) por dentro.
 * Nenhum valor monetário passa por `number`.
 */
const DECIMALS = 18
const WEI = 10n ** BigInt(DECIMALS)

export type Wei = bigint

export function toWei(eth: string): Wei {
  const match = /^(\d+)(?:\.(\d{1,18}))?$/.exec(eth.trim())
  if (!match) throw new Error(`Valor ETH inválido: "${eth}"`)
  const whole = match[1] ?? '0'
  const frac = (match[2] ?? '').padEnd(DECIMALS, '0')
  return BigInt(whole) * WEI + BigInt(frac)
}

export function fromWei(wei: Wei): string {
  if (wei < 0n) return '-' + fromWei(-wei)
  const whole = wei / WEI
  const frac = (wei % WEI).toString().padStart(DECIMALS, '0').replace(/0+$/, '')
  return frac ? `${whole}.${frac}` : whole.toString()
}

export const addEth = (...values: string[]): string => fromWei(values.reduce((acc, v) => acc + toWei(v), 0n))

export const mulEth = (eth: string, qty: number): string => {
  if (!Number.isInteger(qty) || qty < 0) throw new Error('Quantidade deve ser inteira')
  return fromWei(toWei(eth) * BigInt(qty))
}

/** Aplica pontos-base (1000 = 10%), arredondando para baixo em wei. */
export const bpsOf = (eth: string, bps: number): string => fromWei((toWei(eth) * BigInt(bps)) / 10_000n)

export const subEth = (a: string, b: string): string => {
  const r = toWei(a) - toWei(b)
  return fromWei(r < 0n ? 0n : r)
}

export const compareEth = (a: string, b: string): -1 | 0 | 1 => {
  const d = toWei(a) - toWei(b)
  return d === 0n ? 0 : d < 0n ? -1 : 1
}

/**
 * Formata para exibição com até `maxDecimals` casas, truncando (nunca arredonda para cima,
 * para não mostrar mais do que será cobrado) e mantendo ao menos 2 casas.
 */
export function formatEth(eth: string, maxDecimals = 4): string {
  const [whole = '0', frac = ''] = fromWei(toWei(eth)).split('.')
  const cut = frac.slice(0, maxDecimals).replace(/0+$/, '')
  const shown = cut.padEnd(2, '0')
  const wholeFmt = BigInt(whole).toLocaleString('pt-BR')
  const truncated = frac.length > maxDecimals && /[1-9]/.test(frac.slice(maxDecimals))
  return `${truncated ? '≈ ' : ''}${wholeFmt},${shown} ETH`
}
