import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Page } from '@playwright/test'
import { expect, test, USERS, type App } from './fixtures'

const here = path.dirname(fileURLToPath(import.meta.url))

const item = (testId: string, attr: string, value: string) => `[data-testid="${testId}"][${attr}="${value}"]`

/** Do carrinho até a revisão, com carteira conectada (mesmo roteiro de checkout.spec.ts). */
async function toReview(page: Page, app: App, nftId = 'nft-002') {
  await app.addToCart(nftId)
  await page.goto('/cart')
  await expect(page.getByTestId('summary-total')).toBeVisible()
  await page.getByRole('link', { name: 'Ir para o pagamento' }).click()
  await expect(page.getByRole('heading', { name: '1. Seus dados' })).toBeVisible()
  await page.getByRole('button', { name: 'Continuar' }).click()
  await page.getByRole('radio', { name: /Carteira principal/ }).check()
  await page.getByLabel('Rede', { exact: true }).selectOption('polygon')
  await page.getByRole('button', { name: 'Conectar carteira' }).click()
  await expect(page.getByText('Conectada', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Revisar pedido' }).click()
  await expect(page.getByTestId('confirm-order')).toBeEnabled()
}

/** Compra completa de um NFT; devolve o id do pedido confirmado. */
async function buy(page: Page, app: App, nftId = 'nft-002') {
  await toReview(page, app, nftId)
  await page.getByTestId('confirm-order').click()
  await expect(page).toHaveURL(/\/orders\/ord_/)
  await expect(page.getByRole('heading', { name: 'Compra confirmada' })).toBeVisible({ timeout: 10_000 })
  return (await page.getByTestId('order-id').textContent())!.trim()
}

test.describe('Conta: menu lateral', () => {
  test('todos os itens do menu são links que navegam', async ({ page, app }) => {
    await app.open('/')
    await app.login('ana')
    await page.goto('/account/profile')
    const nav = page.getByRole('navigation', { name: 'Conta' })
    await expect(nav.locator('[aria-disabled]')).toHaveCount(0)
    for (const [name, url, heading] of [
      ['Atividade', /\/account\/activity$/, 'Atividade'],
      ['Lista de interesse', /\/account\/watchlist$/, 'Lista de interesse'],
      ['Ofertas', /\/account\/offers$/, 'Ofertas'],
      ['Arquivos baixados', /\/account\/downloads$/, 'Arquivos baixados'],
    ] as const) {
      await nav.getByRole('link', { name, exact: true }).click()
      await expect(page).toHaveURL(url)
      await expect(page.getByRole('heading', { level: 2, name: heading, exact: true })).toBeVisible()
      await expect(nav.getByRole('link', { name, exact: true })).toHaveClass(/(^|\s)active(\s|$)/)
    }
    await nav.getByRole('link', { name: 'Suporte', exact: true }).click()
    await expect(page).toHaveURL(/\/learn#ajuda$/)
  })

  test('faixa do menu no mobile: item ativo visível e sem overflow horizontal @mobile', async ({ page, app, isMobile }) => {
    test.skip(!isMobile, 'viewport móvel')
    await app.open('/')
    await app.login('ana')
    for (const [route, name] of [
      ['/account/downloads', 'Arquivos baixados'],
      ['/account/activity', 'Atividade'],
      ['/account/watchlist', 'Lista de interesse'],
      ['/account/offers', 'Ofertas'],
    ] as const) {
      await page.goto(route)
      await expect(page.getByRole('heading', { level: 2, name, exact: true })).toBeVisible()
      await expect(page.getByRole('navigation', { name: 'Conta' }).getByRole('link', { name, exact: true })).toBeInViewport({ ratio: 1 })
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      expect(overflow, route).toBeLessThanOrEqual(0)
    }
  })
})

test.describe('Lista de interesse', () => {
  test('mostra os favoritos; remover persiste e falha faz rollback', async ({ page, app }) => {
    await app.open('/')
    await app.login('ana')
    await page.goto('/account/watchlist')
    const items = page.getByTestId('watchlist-item')
    await expect(items).toHaveCount(2)
    const nft002 = page.locator(item('watchlist-item', 'data-nft-id', 'nft-002'))
    await expect(nft002.getByTestId('nft-card')).toBeVisible()
    await expect(page.locator(item('watchlist-item', 'data-nft-id', 'nft-005')).getByTestId('nft-card')).toBeVisible()

    // Falha da API: o item volta para a lista (rollback otimista).
    await app.mock((m) => m.failNext('DELETE /me/favorites/:nftId', 500))
    await nft002.getByRole('button', { name: /Remover/ }).click()
    await expect(page.getByTestId('toast').filter({ hasText: 'Não foi possível remover dos favoritos' })).toBeVisible()
    await expect(items).toHaveCount(2)

    await nft002.getByRole('button', { name: /Remover/ }).click()
    await expect(page.getByTestId('toast').filter({ hasText: 'removido dos favoritos' })).toBeVisible()
    await expect(items).toHaveCount(1)
    await page.reload()
    await expect(page.getByTestId('watchlist-item')).toHaveCount(1)
    await expect(nft002).toHaveCount(0)

    // O card leva ao detalhe do NFT.
    await page.getByTestId('watchlist-item').getByRole('link').first().click()
    await expect(page).toHaveURL(/\/nft\/nft-005/)
  })

  test('lista vazia oferece o catálogo', async ({ page, app }) => {
    await app.open('/')
    await app.login('bruno')
    await page.goto('/account/watchlist')
    await expect(page.getByText('Sua lista de interesse está vazia')).toBeVisible()
    await page.getByTestId('empty-state').getByRole('link', { name: 'Explorar o catálogo' }).click()
    await expect(page).toHaveURL(/\/(#catalogo)?$/)
  })
})

test.describe('Atividade e arquivos baixados', () => {
  test('estados vazios antes da primeira compra', async ({ page, app }) => {
    await app.open('/')
    await app.login('ana')
    await page.goto('/account/activity')
    await expect(page.getByText('Você ainda não fez nenhum pedido')).toBeVisible()
    await page.goto('/account/downloads')
    await expect(page.getByText('Nenhum recibo disponível')).toBeVisible()
  })

  test('falha ao carregar os pedidos permite tentar de novo', async ({ page, app }) => {
    await app.open('/')
    await app.login('ana')
    // 403 não é repetido automaticamente (só falhas transitórias são).
    await app.mock((m) => m.failNext('GET /orders', 403))
    await app.go('/account/activity')
    await expect(page.getByRole('alert').filter({ hasText: 'Não foi possível carregar seus pedidos' })).toBeVisible()
    await page.getByRole('button', { name: 'Tentar de novo' }).click()
    await expect(page.getByText('Você ainda não fez nenhum pedido')).toBeVisible()
  })

  test('pedido aparece na atividade com estado em texto, total e link para o recibo; o recibo é baixado', async ({ page, app }) => {
    await app.open('/')
    await app.login('ana')
    await app.waitRealtime()
    const orderId = await buy(page, app)
    const total = (await page.getByTestId('summary-total').first().textContent())!

    await page.goto('/account/activity')
    const row = page.getByTestId('activity-order')
    await expect(row).toHaveCount(1)
    await expect(row).toHaveAttribute('data-order-id', orderId)
    await expect(row.getByTestId('order-status')).toHaveText('Confirmado')
    await expect(row.getByTestId('activity-total')).toContainText(total.trim())
    await expect(row).toContainText('1 item')
    await row.getByRole('link', { name: /Ver recibo/ }).click()
    await expect(page).toHaveURL(new RegExp(`/orders/${orderId}$`))
    await expect(page.getByTestId('order-page')).toHaveAttribute('data-status', 'confirmed')

    // Arquivos baixados: download real de um arquivo gerado a partir do snapshot do pedido.
    const listed = page.waitForResponse((r) => r.request().method() === 'GET' && r.url().endsWith('/orders?status=confirmed') && r.ok())
    await page.goto('/account/downloads')
    const { items: confirmed } = (await (await listed).json()) as { items: { id: string; totalEth: string; subtotalEth: string; lines: { name: string }[] }[] }
    const order = confirmed.find((o) => o.id === orderId)!
    const receipt = page.getByTestId('download-order')
    await expect(receipt).toHaveCount(1)
    const downloadPromise = page.waitForEvent('download')
    await receipt.getByRole('button', { name: /Baixar recibo/ }).click()
    const download = await downloadPromise
    expect(download.suggestedFilename()).toBe(`recibo-${orderId}.txt`)
    const text = await readFile(await download.path(), 'utf8')
    expect(text).toContain(`Pedido: ${orderId}`)
    expect(text).toContain('Status: Confirmado')
    // Valores exatamente como a API devolveu (sem recálculo nem arredondamento).
    expect(text).toContain(`Total: ${order.totalEth} ETH`)
    expect(text).toContain(`Subtotal: ${order.subtotalEth} ETH`)
    expect(text).toContain(order.lines[0]!.name)
    await expect(page.getByTestId('toast').filter({ hasText: 'Recibo do pedido' })).toBeVisible()
  })

  test('pedido recusado fica na atividade, mas não gera recibo para baixar', async ({ page, app }) => {
    await app.open('/', { scenario: 'pagamento-recusado' })
    await app.login('ana')
    await app.waitRealtime()
    await toReview(page, app)
    await page.getByTestId('confirm-order').click()
    await expect(page.getByRole('heading', { name: 'Pagamento recusado' })).toBeVisible({ timeout: 10_000 })

    await page.goto('/account/activity')
    await expect(page.getByTestId('activity-order').getByTestId('order-status')).toHaveText('Recusado')
    await page.goto('/account/downloads')
    await expect(page.getByText('Nenhum recibo disponível')).toBeVisible()
  })

  test('atividade e lista de interesse de um usuário nunca aparecem para outro', async ({ page, app }) => {
    await app.open('/')
    await app.login('ana')
    await app.waitRealtime()
    const orderId = await buy(page, app)
    await page.goto('/account/activity')
    await expect(page.getByTestId('activity-order')).toHaveCount(1)
    await page.goto('/account/watchlist')
    await expect(page.getByTestId('watchlist-item')).toHaveCount(2)

    await app.logout()
    await app.login('bruno')
    // Navegação SPA: o cache em memória da sessão anterior é o que não pode vazar.
    await app.go('/account/activity')
    await expect(page.getByText('Você ainda não fez nenhum pedido')).toBeVisible()
    await expect(page.getByTestId('activity-order')).toHaveCount(0)
    await expect(page.getByText(orderId)).toHaveCount(0)
    await app.go('/account/downloads')
    await expect(page.getByText('Nenhum recibo disponível')).toBeVisible()
    await app.go('/account/watchlist')
    await expect(page.getByText('Sua lista de interesse está vazia')).toBeVisible()
    await expect(page.getByTestId('watchlist-item')).toHaveCount(0)
    // O recibo de Ana responde 404 para Bruno.
    await app.go(`/orders/${orderId}`)
    await expect(page.getByRole('heading', { name: 'Pedido não encontrado' })).toBeVisible()

    // E os dados de Ana continuam lá para ela.
    await app.logout()
    await app.login('ana')
    await app.go('/account/activity')
    await expect(page.getByTestId('activity-order')).toHaveAttribute('data-order-id', orderId)
  })
})

test.describe('Ofertas', () => {
  test('lista os cupons ativos e copia o código', async ({ page, app, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await app.open('/')
    await app.login('ana')
    await page.goto('/account/offers')
    const offers = page.getByTestId('offer')
    await expect(offers).toHaveCount(2)
    await expect(page.getByTestId('offer-code')).toHaveText(['BEMVINDO10', 'JUNGLE20'])
    // O cupom expirado do seed não é uma oferta ativa.
    await expect(page.getByText('EXPIRADO15')).toHaveCount(0)
    await expect(page.getByText(/lances\) não fazem parte desta versão/)).toBeVisible()

    const jungle = page.locator(item('offer', 'data-code', 'JUNGLE20'))
    await jungle.getByRole('button', { name: /Copiar código/ }).click()
    await expect(page.getByTestId('toast').filter({ hasText: 'Código JUNGLE20 copiado.' })).toBeVisible()
    await expect(jungle.getByRole('button', { name: /Copiado/ })).toBeVisible()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('JUNGLE20')

    await jungle.getByRole('link', { name: /Aplicar no carrinho/ }).click()
    await expect(page).toHaveURL(/\/cart$/)
  })

  test('falha ao copiar é avisada e o código continua visível', async ({ page, app }) => {
    await app.open('/')
    await app.login('ana')
    await page.goto('/account/offers')
    await expect(page.getByTestId('offer')).toHaveCount(2)
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.reject(new Error('negado')) } })
    })
    const welcome = page.locator(item('offer', 'data-code', 'BEMVINDO10'))
    await welcome.getByRole('button', { name: /Copiar código/ }).click()
    await expect(page.getByTestId('toast').filter({ hasText: 'Não foi possível copiar' })).toBeVisible()
    await expect(welcome.getByTestId('offer-code')).toHaveText('BEMVINDO10')
  })
})

test.describe('Avatar', () => {
  test('remover avatar: desabilitado sem avatar, remove de verdade e trata falha', async ({ page, app }) => {
    await app.open('/')
    await app.login('ana')
    await page.goto('/account/profile')
    const remove = page.getByTestId('avatar-remove')
    await expect(remove).toBeDisabled()

    await page.locator('#avatar-input').setInputFiles(path.join(here, 'assets', 'avatar.png'))
    await expect(page.getByTestId('avatar-image')).toBeVisible()
    await expect(remove).toBeEnabled()

    // Falha da API: o avatar continua e o erro aparece junto do campo.
    await app.mock((m) => m.failNext('DELETE /me/avatar', 500))
    await remove.click()
    await expect(page.locator('#avatar-error')).toBeVisible()
    await expect(page.getByTestId('avatar-image')).toBeVisible()

    await remove.click()
    await expect(page.getByTestId('toast').filter({ hasText: 'Avatar removido.' })).toBeVisible()
    await expect(page.getByTestId('avatar-image')).toHaveCount(0)
    await expect(page.getByRole('img', { name: 'Sem avatar' })).toBeVisible()
    await expect(remove).toBeDisabled()
    await page.reload()
    await expect(page.getByRole('img', { name: 'Sem avatar' })).toBeVisible()
    await expect(page.getByTestId('avatar-image')).toHaveCount(0)
  })
})

test.describe('Recuperar senha', () => {
  test('diálogo valida o e-mail, explica a simulação e preenche o login com a conta de demonstração', async ({ page, app }) => {
    await app.open('/login?redirect=%2Faccount%2Fwallets')
    const trigger = page.getByRole('button', { name: 'Esqueceu a senha?' })
    await expect(trigger).not.toHaveAttribute('aria-disabled', 'true')
    await trigger.click()
    const dialog = page.getByRole('dialog', { name: 'Recuperar senha' })
    await expect(dialog).toBeVisible()

    const email = dialog.getByLabel('E-mail da conta')
    await email.fill('não é e-mail')
    await dialog.getByRole('button', { name: 'Enviar instruções' }).click()
    await expect(dialog.getByText('E-mail inválido')).toBeVisible()
    // O envio do diálogo não dispara o formulário de login que está por trás.
    await expect(page.locator('#login-email-error')).toHaveCount(0)

    // Endereço sem conta: mesma resposta (a API não revela se a conta existe).
    await email.fill('ninguem@nftmarket.test')
    const response = page.waitForResponse((r) => r.url().endsWith('/auth/password-reset'))
    await dialog.getByRole('button', { name: 'Enviar instruções' }).click()
    expect((await response).status()).toBe(202)
    await expect(dialog.getByText('Ambiente simulado: nenhum e-mail é enviado')).toBeVisible()
    await expect(dialog.getByText('ninguem@nftmarket.test')).toBeVisible()

    await dialog.getByRole('button', { name: /Ana Ribeiro/ }).click()
    await expect(dialog).toBeHidden()
    await expect(trigger).toBeFocused()
    await expect(page.getByLabel('E-mail')).toHaveValue(USERS.ana.email)
    await expect(page.getByLabel('Senha', { exact: true })).toHaveValue(USERS.ana.password)
    await page.getByRole('button', { name: 'Entrar', exact: true }).click()
    await expect(page).toHaveURL(/\/account\/wallets/)
  })

  test('Esc fecha o diálogo e devolve o foco', async ({ page, app }) => {
    await app.open('/login')
    const trigger = page.getByRole('button', { name: 'Esqueceu a senha?' })
    await trigger.click()
    const dialog = page.getByRole('dialog', { name: 'Recuperar senha' })
    await expect(dialog.getByLabel('E-mail da conta')).toBeFocused()
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('Tab')
      expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true)
    }
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(trigger).toBeFocused()
  })
})

test.describe('Login social (simulado)', () => {
  test('entra pela API, volta ao destino e leva o carrinho de visitante', async ({ page, app }) => {
    await app.open('/')
    await app.addToCart('nft-002')
    await page.goto('/login?redirect=%2Faccount%2Fwallets')
    await expect(page.getByText(/Login social simulado/)).toBeVisible()
    await page.getByRole('button', { name: 'Continuar com Google' }).click()
    await expect(page).toHaveURL(/\/account\/wallets/)
    await expect(page.getByTestId('toast').filter({ hasText: 'Bem-vindo(a), Colecionador Google.' })).toBeVisible()
    // Conta nova do provedor: sem carteiras.
    await expect(page.getByTestId('wallet-primary')).toContainText('Nenhuma carteira')
    // Mesmo caminho do login por senha: o carrinho de visitante foi juntado ao da conta.
    await page.goto('/cart')
    await expect(page.getByTestId('cart-item')).toHaveCount(1)

    // A sessão sobrevive ao refresh e a conta é a mesma em um novo login social.
    await page.goto('/account/profile')
    await expect(page.getByLabel('Nome', { exact: true })).toHaveValue('Colecionador Google')
    await page.getByLabel('Bio').fill('Conta de demonstração.')
    await page.getByRole('button', { name: 'Salvar alterações' }).click()
    await expect(page.getByText('✓ Salvo')).toBeVisible()
    await app.logout()
    await page.goto('/register')
    await page.getByRole('button', { name: 'Continuar com Google' }).click()
    await expect(page).toHaveURL('/')
    await page.goto('/account/profile')
    await expect(page.getByLabel('Bio')).toHaveValue('Conta de demonstração.')
  })

  test('Facebook usa outra conta; falha da API é exibida e permite tentar de novo', async ({ page, app }) => {
    await app.open('/login')
    await app.mock((m) => m.failNext('POST /auth/social', 500))
    await page.getByRole('button', { name: 'Continuar com Facebook' }).click()
    await expect(page.getByTestId('social-error')).toBeVisible()
    await expect(page).toHaveURL(/\/login/)
    expect(await page.evaluate(() => localStorage.getItem('nftm:client:token'))).toBeNull()

    await page.getByRole('button', { name: 'Continuar com Facebook' }).click()
    await expect(page).toHaveURL('/')
    await page.goto('/account/profile')
    await expect(page.getByLabel('Nome', { exact: true })).toHaveValue('Colecionador Facebook')
    await expect(page.getByLabel('E-mail')).toHaveValue('facebook@social.nftmarket.test')
  })
})
