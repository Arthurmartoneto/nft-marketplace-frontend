import type { Page } from '@playwright/test'
import { expect, test, type App } from './fixtures'

/** Do carrinho até a tela de revisão, com carteira conectada. */
async function toReview(page: Page, app: App) {
  await app.addToCart('nft-002')
  await page.goto('/cart')
  await expect(page.getByTestId('summary-total')).toBeVisible()
  await page.getByRole('link', { name: 'Ir para o pagamento' }).click()
  await expect(page.getByRole('heading', { name: '1. Seus dados' })).toBeVisible()
  await page.getByRole('button', { name: 'Continuar' }).click()
  await expect(page.getByRole('heading', { name: '2. Carteira e rede' })).toBeFocused()
  await page.getByRole('radio', { name: /Carteira principal/ }).check()
  await page.getByLabel('Rede', { exact: true }).selectOption('polygon')
  await page.getByRole('button', { name: 'Conectar carteira' }).click()
  await expect(page.getByText('Conectada', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Revisar pedido' }).click()
  await expect(page.getByRole('heading', { name: '3. Revisão' })).toBeVisible()
  await expect(page.getByTestId('confirm-order')).toBeEnabled()
}

test.describe('Compra', () => {
  test('compra completa do catálogo ao recibo confirmado @mobile', async ({ page, app }) => {
    await app.open('/')
    await app.login('ana')
    await app.waitRealtime()
    await page.getByTestId('nft-card').first().getByRole('link').click()
    await expect(page.getByTestId('nft-detail')).toBeVisible()
    await page.getByRole('button', { name: 'Comprar agora' }).click()
    await expect(page).toHaveURL(/\/cart/)
    await expect(page.getByTestId('summary-total')).toBeVisible()
    await page.getByRole('link', { name: 'Ir para o pagamento' }).click()

    // Validação dos campos do layout.
    await page.getByLabel('Nome completo').fill('')
    await page.getByRole('button', { name: 'Continuar' }).click()
    await expect(page.getByText('Informe o nome completo')).toBeVisible()
    await expect(page.getByLabel('Nome completo')).toBeFocused()
    await page.getByLabel('Nome completo').fill('Ana Ribeiro')
    await page.getByRole('button', { name: 'Continuar' }).click()

    await page.getByRole('radio', { name: /Carteira principal/ }).check()
    await page.getByRole('button', { name: 'Conectar carteira' }).click()
    await expect(page.getByText('Conectada', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Revisar pedido' }).click()
    const total = (await page.getByTestId('summary-total').first().textContent())!

    await page.getByTestId('confirm-order').click()
    await expect(page).toHaveURL(/\/orders\/ord_/)
    await expect(page.getByTestId('order-page')).toHaveAttribute('data-status', 'pending')
    // Confirmação só aparece com o evento/estado confirmado da simulação.
    await expect(page.getByRole('heading', { name: 'Compra confirmada' })).toBeVisible({ timeout: 10_000 })
    await expect(page.getByTestId('tx-hash')).toHaveText(/^0x[0-9a-f]{64}$/)
    await expect(page.getByTestId('summary-total')).toHaveText(total)
    // Itens comprados saem do carrinho.
    await expect(page.getByTestId('cart-count').filter({ visible: true })).toHaveCount(0)

    // Recibo é snapshot: mudar o catálogo não altera o pedido.
    const orderUrl = page.url()
    const nftId = await app.mock((m) => m.orders()[0]!.id)
    expect(nftId).toMatch(/^ord_/)
    await app.mock((m) => m.updateNft('nft-001', { priceEth: '99' }))
    await page.goto(orderUrl)
    await expect(page.getByTestId('summary-total')).toHaveText(total)
  })

  test('pagamento recusado preserva os itens', async ({ page, app }) => {
    await app.open('/', { scenario: 'pagamento-recusado' })
    await app.login('ana')
    await app.waitRealtime()
    await toReview(page, app)
    await page.getByTestId('confirm-order').click()
    await expect(page.getByRole('heading', { name: 'Pagamento recusado' })).toBeVisible({ timeout: 10_000 })
    await expect(page.getByRole('heading', { name: 'Compra confirmada' })).toHaveCount(0)
    await page.getByRole('link', { name: 'Voltar ao carrinho' }).click()
    await expect(page.getByTestId('cart-item')).toHaveCount(1)
  })

  test('clique repetido não duplica o pedido', async ({ page, app }) => {
    await app.open('/')
    await app.login('ana')
    await toReview(page, app)
    const btn = page.getByTestId('confirm-order')
    await btn.dblclick({ force: true })
    await btn.click({ force: true }).catch(() => undefined)
    await expect(page).toHaveURL(/\/orders\/ord_/)
    const orders = await app.mock((m) => m.orders())
    expect(orders).toHaveLength(1)
  })

  test('timeout após criar o pedido recupera o mesmo pedido pela idempotência', async ({ page, app }) => {
    await app.open('/', { scenario: 'timeout-pedido' })
    await app.login('ana')
    await toReview(page, app)
    const keys: string[] = []
    page.on('request', (r) => {
      if (r.method() === 'POST' && r.url().endsWith('/orders')) keys.push(r.headers()['idempotency-key'] ?? '')
    })
    await page.getByTestId('confirm-order').click()
    await expect(page.getByText('Enviando pedido…')).toBeVisible()
    // O cliente estoura o timeout (6 s) e reenvia com a MESMA Idempotency-Key.
    await expect(page).toHaveURL(/\/orders\/ord_/, { timeout: 20_000 })
    expect(keys.length).toBeGreaterThanOrEqual(2)
    expect(new Set(keys).size).toBe(1)
    const orders = await app.mock((m) => m.orders())
    expect(orders).toHaveLength(1)
    await expect(page.getByRole('heading', { name: 'Compra confirmada' })).toBeVisible({ timeout: 10_000 })
  })

  test('carteira recusa a conexão', async ({ page, app }) => {
    await app.open('/', { scenario: 'carteira-recusa' })
    await app.login('ana')
    await app.addToCart('nft-002')
    await page.goto('/checkout')
    await page.getByRole('button', { name: 'Continuar' }).click()
    await page.getByRole('radio', { name: /Carteira principal/ }).check()
    await page.getByRole('button', { name: 'Conectar carteira' }).click()
    await expect(page.getByRole('alert').filter({ hasText: 'A conexão foi recusada na carteira' })).toBeVisible()
    await page.getByRole('button', { name: 'Revisar pedido' }).click()
    await expect(page.getByText('Conecte a carteira para continuar.')).toBeVisible()
  })

  test('preço alterado no envio exige nova confirmação', async ({ page, app }) => {
    await app.open('/', { scenario: 'preco-alterado' })
    await app.login('ana')
    await toReview(page, app)
    const before = await page.getByTestId('summary-total').first().textContent()
    await page.getByTestId('confirm-order').click()
    await expect(page.getByText('Os valores mudaram. Revise e confirme de novo.')).toBeVisible()
    await expect(page.getByTestId('confirm-order')).toBeDisabled()
    await page.getByRole('button', { name: 'Aceitar novos valores' }).click()
    await expect(page.getByTestId('confirm-order')).toBeEnabled()
    await expect(page.getByTestId('summary-total').first()).not.toHaveText(before!)
    await page.getByTestId('confirm-order').click()
    await expect(page).toHaveURL(/\/orders\/ord_/)
  })

  test('edição esgotada no envio bloqueia a compra', async ({ page, app }) => {
    await app.open('/', { scenario: 'esgotado' })
    await app.login('ana')
    await toReview(page, app)
    await page.getByTestId('confirm-order').click()
    await expect(page.getByText('Os valores mudaram. Revise e confirme de novo.')).toBeVisible()
    await expect(page.getByText('Esgotado').first()).toBeVisible()
    await expect(page.getByTestId('confirm-order')).toBeDisabled()
  })

  test('sessão expira no checkout: retoma com os dados preservados', async ({ page, app }) => {
    await app.open('/')
    await app.login('ana')
    await app.addToCart('nft-002')
    await page.goto('/checkout')
    await page.getByLabel('País').fill('Portugal')
    // Sessão expira no servidor; a próxima chamada privada (carteiras, etapa 2) recebe 401.
    await app.mock((m) => m.expireSessions())
    await page.getByRole('button', { name: 'Continuar' }).click()
    await expect(page).toHaveURL(/\/login\?.*reason=expired/)
    await app.login('ana')
    await expect(page).toHaveURL(/\/checkout/)
    await expect(page.getByRole('heading', { name: '2. Carteira e rede' })).toBeVisible()
    await page.getByRole('button', { name: 'Voltar' }).click()
    await expect(page.getByLabel('País')).toHaveValue('Portugal')
  })
})

test.describe('Tempo real no checkout', () => {
  test('preço muda via Socket.IO com item no carrinho: avisa, atualiza o resumo e bloqueia cotação desatualizada @mobile', async ({ page, app }) => {
    await app.open('/')
    await app.login('ana')
    await app.waitRealtime()
    await toReview(page, app)
    const before = await page.getByTestId('summary-total').first().textContent()
    const nft = await app.mock((m) => m.getNft('nft-002')!)
    const ed = nft.editions.find((e) => e.available > 0)!
    // O servidor simulado muda o preço e emite nft.updated pelo socket.
    await app.mock((m, a) => m.updateNft('nft-002', { editionId: a.id, priceEth: '7.5' }), { id: ed.id })
    await expect(page.getByTestId('toast').filter({ hasText: 'mudou de preço' })).toBeVisible()
    await expect(page.getByText('Os valores mudaram. Revise e confirme de novo.')).toBeVisible()
    await expect(page.getByTestId('confirm-order')).toBeDisabled()
    await page.getByRole('button', { name: 'Aceitar novos valores' }).click()
    await expect(page.getByTestId('summary-total').first()).not.toHaveText(before!)
    await expect(page.getByTestId('confirm-order')).toBeEnabled()
  })

  test('disponibilidade muda enquanto o carrinho está aberto', async ({ page, app }) => {
    await app.open('/')
    await app.addToCart('nft-003')
    await page.goto('/cart')
    await expect(page.getByTestId('cart-item')).toHaveCount(1)
    await app.waitRealtime()
    const nft = await app.mock((m) => m.getNft('nft-003')!)
    const ed = nft.editions.find((e) => e.available > 0)!
    await app.mock((m, a) => m.updateNft('nft-003', { editionId: a.id, available: 0 }), { id: ed.id })
    await expect(page.getByTestId('toast').filter({ hasText: 'esgotou' })).toBeVisible()
    await expect(page.getByTestId('cart-item').getByText('Esgotado')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Ir para o pagamento' })).toBeDisabled()
  })
})
