import { expect, test } from './fixtures'

test.describe('Eventos Socket.IO', () => {
  test('duplicatas e eventos antigos não regridem o estado', async ({ page, app }) => {
    await app.open('/nft/nft-006')
    await app.waitRealtime()
    const nft = await app.mock((m) => m.getNft('nft-006')!)
    const ed = nft.editions[0]!
    const price = page.getByTestId(`edition-price-${ed.id}`)
    await expect(price).toBeVisible()

    await app.mock((m, a) => m.updateNft('nft-006', { editionId: a, priceEth: '1.11' }), ed.id)
    await expect(price).toHaveText(/1,11/)
    await app.mock((m, a) => m.updateNft('nft-006', { editionId: a, priceEth: '2.22' }), ed.id)
    await expect(price).toHaveText(/2,22/)

    // Mesmo evento de novo (mesmo id) e evento com versão antiga: nada muda.
    expect(await app.mock((m) => m.emitDuplicate('nft', 'nft-006'))).toBe(true)
    expect(await app.mock((m) => m.emitStale('nft', 'nft-006', 1))).toBe(true)
    await page.waitForTimeout(500)
    await expect(price).toHaveText(/2,22/)
  })

  test('desconexão: reconcilia com o REST ao reconectar', async ({ page, app }) => {
    await app.open('/nft/nft-008')
    await app.waitRealtime()
    const nft = await app.mock((m) => m.getNft('nft-008')!)
    const ed = nft.editions[0]!
    // Detalhe carregado ANTES da queda (senão o GET inicial já traria o preço novo).
    await expect(page.getByTestId(`edition-price-${ed.id}`)).toBeVisible()
    // Servidor fora: o evento emitido não chega a ninguém.
    await app.mock((m) => m.disconnect(true))
    await expect(page.getByTestId('realtime-status').first()).not.toHaveAttribute('data-status', 'connected')
    await app.mock((m, a) => m.updateNft('nft-008', { editionId: a, priceEth: '3.33' }), ed.id)
    await page.waitForTimeout(300)
    await expect(page.getByTestId(`edition-price-${ed.id}`)).not.toHaveText(/3,33/)
    // Volta: o cliente reconecta e busca o estado atual no REST.
    await app.mock((m) => m.reconnect())
    await app.waitRealtime()
    await expect(page.getByTestId(`edition-price-${ed.id}`)).toHaveText(/3,33/)
  })

  test('pedido pendente: queda de conexão e refresh retomam o mesmo pedido @mobile', async ({ page, app }) => {
    await app.open('/')
    await app.login('ana')
    await app.waitRealtime()
    await app.addToCart('nft-002')
    await page.goto('/checkout')
    await page.getByRole('button', { name: 'Continuar' }).click()
    await page.getByRole('radio', { name: /Carteira principal/ }).check()
    await page.getByRole('button', { name: 'Conectar carteira' }).click()
    await expect(page.getByText('Conectada', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Revisar pedido' }).click()
    // O servidor simulado segura a liquidação: o pedido fica pendente até o teste decidir.
    await app.mock((m) => m.holdOrders())
    await page.getByTestId('confirm-order').click()
    await expect(page).toHaveURL(/\/orders\/ord_/)
    const orderUrl = page.url()

    // Conexão cai com o pedido pendente.
    await app.mock((m) => m.disconnect(true))
    await expect(page.getByTestId('order-page')).toHaveAttribute('data-status', 'pending')

    // Recarrega: estado recuperado do REST, sem criar outra compra.
    await page.reload()
    await expect(page.getByTestId('order-page')).toHaveAttribute('data-status', 'pending')
    const orders = await app.mock((m) => m.orders())
    expect(orders).toHaveLength(1)

    // Checkout mostra o pedido pendente em vez de permitir nova compra às cegas.
    await page.goto('/checkout')
    await expect(page.getByText(/pedido aguardando confirmação/)).toBeVisible()

    // Servidor confirma enquanto o cliente está desconectado → reconexão reconcilia.
    await page.goto(orderUrl)
    await app.waitRealtime()
    await app.mock((m) => m.disconnect(true))
    await app.mock((m, id) => m.settleOrder(id), orders[0]!.id)
    await app.mock((m) => m.reconnect())
    await expect(page.getByRole('heading', { name: 'Compra confirmada' })).toBeVisible({ timeout: 15_000 })

    // Estado terminal: evento antigo "pending" não regride.
    await app.mock((m, id) => m.emitStale('order', id, 1), orders[0]!.id)
    await page.waitForTimeout(500)
    await expect(page.getByTestId('order-page')).toHaveAttribute('data-status', 'confirmed')
  })

  test('eventos de pedido de outro usuário não chegam após troca de sessão', async ({ page, app }) => {
    await app.open('/')
    await app.login('ana')
    await app.waitRealtime()
    await app.addToCart('nft-002')
    await page.goto('/checkout')
    await page.getByRole('button', { name: 'Continuar' }).click()
    await page.getByRole('radio', { name: /Carteira principal/ }).check()
    await page.getByRole('button', { name: 'Conectar carteira' }).click()
    await expect(page.getByText('Conectada', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Revisar pedido' }).click()
    await app.mock((m) => m.holdOrders())
    await page.getByTestId('confirm-order').click()
    await expect(page).toHaveURL(/\/orders\/ord_/)
    const orderId = (await app.mock((m) => m.orders()))[0]!.id

    await app.logout()
    await app.login('bruno')
    await app.waitRealtime()
    await app.mock((m, id) => m.settleOrder(id), orderId)
    await page.waitForTimeout(500)
    await expect(page.getByTestId('toast').filter({ hasText: 'Pagamento confirmado' })).toHaveCount(0)
    // E o pedido da Ana não é acessível ao Bruno.
    await page.goto(`/orders/${orderId}`)
    await expect(page.getByRole('heading', { name: 'Pedido não encontrado' })).toBeVisible()
  })
})
