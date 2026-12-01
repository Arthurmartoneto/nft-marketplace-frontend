import { NETWORK_LABEL, type Order } from '@/contracts'

const STATUS: Record<Order['status'], string> = { pending: 'Pendente', confirmed: 'Confirmado', rejected: 'Recusado' }

/**
 * Recibo em texto a partir do snapshot do pedido. Os valores são escritos exatamente
 * como a API devolveu (strings decimais em ETH): nada é somado nem arredondado aqui.
 */
export function receiptText(order: Order): string {
  const created = new Date(order.createdAt)
  const lines = [
    'KURIO - RECIBO DE COMPRA',
    'Ambiente de demonstração: transação simulada, sem valor real.',
    '',
    `Pedido: ${order.id}`,
    `Status: ${STATUS[order.status]}`,
    `Data: ${created.toLocaleDateString('pt-BR')} ${created.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} (${order.createdAt})`,
    `Rede: ${NETWORK_LABEL[order.network]}`,
    `Carteira: ${order.walletAddress}`,
    ...(order.txHash ? [`Transação (simulada): ${order.txHash}`] : []),
    ...(order.explorerUrl ? [`Explorador (simulado): ${order.explorerUrl}`] : []),
    '',
    'Colecionador',
    `  Nome: ${order.buyer.fullName}`,
    `  E-mail: ${order.buyer.email}`,
    `  País: ${order.buyer.country}`,
    '',
    'Itens',
    ...order.lines.map((l) => `  ${l.quantity} x ${l.name} (${l.editionName}) - unitário ${l.unitPriceEth} ETH - total ${l.lineTotalEth} ETH`),
    '',
    `Subtotal: ${order.subtotalEth} ETH`,
    ...(order.coupon ? [`Desconto (${order.coupon.code}, ${order.coupon.description}): ${order.discountEth} ETH`] : []),
    `Taxa de rede: ${order.networkFeeEth} ETH`,
    `Total: ${order.totalEth} ETH`,
    '',
  ]
  return lines.join('\r\n')
}

/** Dispara o download de um arquivo de texto gerado no navegador (Blob). */
export function downloadTextFile(filename: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  // O navegador já iniciou o download; libera a URL em seguida.
  setTimeout(() => URL.revokeObjectURL(url), 1_000)
}
