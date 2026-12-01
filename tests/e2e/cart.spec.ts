import { expect, test } from './fixtures'

test.describe('Favoritos', () => {
  test('favoritar persiste para o usuário; falha da mutation faz rollback @mobile', async ({ page, app }) => {
    await app.open('/')
    await app.login('ana')
    await page.goto('/nft/nft-010')
    const fav = page.getByTestId('favorite-button')
    await expect(fav).toHaveAttribute('aria-pressed', 'false')
    await fav.click()
    await expect(fav).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByText('adicionado aos favoritos').first()).toBeVisible()
    await page.reload()
    await expect(page.getByTestId('favorite-button')).toHaveAttribute('aria-pressed', 'true')

    // Falha no servidor: estado otimista volta e o usuário é avisado.
    await app.mock((m) => m.failNext('DELETE /me/favorites/:nftId', 500))
    await page.getByTestId('favorite-button').click()
    await expect(page.getByTestId('toast').filter({ hasText: 'Não foi possível remover dos favoritos' })).toBeVisible()
    await expect(page.getByTestId('favorite-button')).toHaveAttribute('aria-pressed', 'true')

    // Recuperação: nova tentativa funciona.
    await page.getByTestId('favorite-button').click()
    await expect(page.getByTestId('favorite-button')).toHaveAttribute('aria-pressed', 'false')
  })

  test('visitante é levado ao login ao favoritar', async ({ page, app }) => {
    await app.open('/nft/nft-010')
    await page.getByRole('link', { name: 'Entre para favoritar' }).click()
    await expect(page).toHaveURL(/\/login\?.*redirect=%2Fnft%2Fnft-010/)
  })
})

test.describe('Carrinho', () => {
  test('quantidades, remoção, cupom e persistência após refresh e login @mobile', async ({ page, app, isMobile }) => {
    await app.open('/')
    await app.addToCart('nft-002')
    await app.addToCart('nft-003')
    await page.goto('/cart')
    const items = page.getByTestId('cart-item')
    await expect(items).toHaveCount(2)
    await expect(page.getByTestId('summary-total')).toBeVisible()

    // Quantidade (respeita o limite) e total coerente com a cotação.
    const totalBefore = await page.getByTestId('summary-total').textContent()
    const second = items.nth(1)
    const inc = second.getByRole('button', { name: 'Aumentar quantidade' })
    if (await inc.isEnabled()) {
      await inc.click()
      await expect(page.getByTestId('summary-total')).not.toHaveText(totalBefore!)
    }

    // Cupom inválido, expirado e válido.
    const coupon = page.getByLabel('Cupom de desconto')
    await coupon.fill('NAOEXISTE')
    await page.getByRole('button', { name: 'Aplicar', exact: true }).click()
    await expect(page.getByText('Cupom inválido')).toBeVisible()
    await coupon.fill('EXPIRADO15')
    await page.getByRole('button', { name: 'Aplicar', exact: true }).click()
    await expect(page.getByText('Cupom expirado')).toBeVisible()
    await coupon.fill('bemvindo10')
    await page.getByRole('button', { name: 'Aplicar', exact: true }).click()
    await expect(page.getByText('Cupom BEMVINDO10 aplicado').first()).toBeVisible()
    await expect(page.getByTestId('summary-discount')).toContainText('−')

    // Remoção.
    await items.first().getByRole('button', { name: 'Remover' }).click()
    await expect(items).toHaveCount(1)

    // Refresh mantém o carrinho do visitante.
    await page.reload()
    await expect(page.getByTestId('cart-item')).toHaveCount(1)
    await expect(page.getByText('BEMVINDO10')).toBeVisible()

    // Login preserva os itens do visitante (merge no carrinho do usuário).
    await app.login('bruno', { from: '/cart' })
    await expect(page).toHaveURL(/\/cart/)
    await expect(page.getByTestId('cart-item')).toHaveCount(1)
    // O contador fica no cabeçalho (desktop) ou na barra inferior do catálogo (mobile: o carrinho não tem barra).
    if (isMobile) await page.goto('/')
    await expect(page.getByTestId('cart-count').filter({ visible: true })).toHaveText(/\d+/)
  })

  test('limite de estoque vindo da API é exibido', async ({ page, app }) => {
    await app.open('/')
    const nft = await app.mock((m) => m.getNft('nft-004')!)
    const ed = nft.editions.find((e) => e.available > 0)!
    await app.addToCart('nft-004', { editionId: ed.id })
    // Outro comprador leva quase tudo no servidor.
    await app.mock((m, a) => m.updateNft(a.id, { editionId: a.ed, available: 0 }), { id: 'nft-004', ed: ed.id })
    await page.goto('/cart')
    await expect(page.getByText('Alguns itens mudaram')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Ir para o pagamento' })).toBeDisabled()
    await page.getByRole('button', { name: 'Aceitar novos valores' }).click()
    await expect(page.getByText('Seu carrinho está vazio')).toBeVisible()
  })
})
