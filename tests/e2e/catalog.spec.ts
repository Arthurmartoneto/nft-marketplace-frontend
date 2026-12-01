import { expect, test } from './fixtures'

test.describe('Catálogo', () => {
  test('busca, filtros combinados, ordenação, paginação e restauração pelo histórico @mobile', async ({ page, app, isMobile }) => {
    await app.open('/')
    await expect(page.getByTestId('results-count')).toHaveText(/48 resultados/)
    await expect(page.getByTestId('page-indicator')).toHaveText('Página 1 de 4')

    // Paginação vai para a URL.
    await page.getByRole('button', { name: /Próxima/ }).click()
    await expect(page).toHaveURL(/page=2/)
    await expect(page.getByTestId('page-indicator')).toHaveText('Página 2 de 4')

    // Filtro reinicia a paginação e combina com a ordenação.
    if (isMobile) await page.getByRole('button', { name: 'Filtros' }).click()
    await page.getByRole('button', { name: /^Ethereum/ }).filter({ visible: true }).click()
    if (isMobile) await page.keyboard.press('Escape')
    await expect(page).not.toHaveURL(/page=/)
    await expect(page).toHaveURL(/network=ethereum/)
    await page.getByLabel('Ordenar por').selectOption('price-asc')
    await expect(page).toHaveURL(/sort=price-asc/)
    await expect(page).toHaveURL(/network=ethereum/)

    await expect(page.getByTestId('results')).toHaveAttribute('aria-busy', 'false')
    const prices = await page.getByTestId('catalog-grid').getByTestId('card-price').allTextContents()
    const values = prices.map((p) => Number(p.replace(/[^\d,]/g, '').replace(',', '.')))
    expect(values).toEqual([...values].sort((a, b) => a - b))

    // Busca (debounce) compõe com os filtros.
    await page.getByLabel(/Buscar NFTs/).fill('a')
    await expect(page).toHaveURL(/q=a/)
    await expect(page.getByTestId('results')).toHaveAttribute('aria-busy', 'false')
    await expect(page.getByTestId('results-count')).not.toHaveText(/atualizando|Carregando/)
    const filteredCount = await page.getByTestId('results-count').textContent()

    // Refresh preserva tudo.
    await page.reload()
    await expect(page.getByLabel(/Buscar NFTs/)).toHaveValue('a')
    await expect(page.getByTestId('results-count')).toHaveText(filteredCount!)
    await expect(page.getByLabel('Ordenar por')).toHaveValue('price-asc')

    // Histórico: volta para antes da busca.
    await page.goBack()
    await expect(page).not.toHaveURL(/q=a/)
    await expect(page.getByLabel(/Buscar NFTs/)).toHaveValue('')
    await expect(page).toHaveURL(/sort=price-asc/)
  })

  test('categorias combinadas e resultado vazio', async ({ page, app }) => {
    await app.open('/')
    await page.getByLabel('Música').filter({ visible: true }).check()
    await page.getByLabel('Fotografia').filter({ visible: true }).check()
    await expect(page).toHaveURL(/category=/)
    const cards = page.getByTestId('nft-card')
    await expect(cards.first()).toBeVisible()
    // Chips de filtros ativos: remover um chip atualiza a URL e mantém os demais.
    const chips = page.getByTestId('active-filters').getByRole('button')
    await expect(chips).toHaveCount(2)
    await chips.filter({ hasText: 'Fotografia' }).click()
    await expect(chips).toHaveCount(1)
    await expect(page).toHaveURL(/category=.*music/)
    await expect(page).not.toHaveURL(/photography/)
    // Faixa de preço (slider) pelo teclado: PageDown desce 10 centésimos por vez até o máximo chegar a 0 ETH.
    const maxThumb = page.getByLabel('Preço máximo em ETH')
    await maxThumb.focus()
    for (let i = 0; i < 40; i++) await page.keyboard.press('PageDown')
    await expect(page.getByTestId('price-range')).toHaveText(/0,00 – 0,00 ETH/)
    await page.getByRole('button', { name: 'Aplicar preço' }).click()
    await expect(page.getByTestId('empty-state')).toBeVisible()
    await page.getByRole('button', { name: 'Limpar busca e filtros' }).click()
    await expect(page.getByTestId('results-count')).toHaveText(/48 resultados/)
  })

  test('cenário de catálogo vazio', async ({ page, app }) => {
    await app.open('/', { scenario: 'vazio' })
    await expect(page.getByTestId('empty-state')).toBeVisible()
  })

  test('respostas fora de ordem: a mais antiga não sobrescreve a atual', async ({ page, app }) => {
    await app.open('/', { scenario: 'fora-de-ordem' })
    await expect(page.getByTestId('nft-card').first()).toBeVisible({ timeout: 10_000 })
    // 1ª consulta nova (lenta, 2,5 s) e 2ª (rápida, 150 ms) em sequência.
    await page.getByLabel('Ordenar por').selectOption('price-desc')
    await page.getByLabel('Ordenar por').selectOption('popular')
    await expect(page).toHaveURL(/sort=popular/)
    await page.waitForTimeout(3_000)
    const likesOrder = await page.getByTestId('catalog-grid').getByTestId('nft-card').evaluateAll((els) => els.map((e) => e.getAttribute('data-nft-id')))
    const expected = await app.mock((m) => {
      const all = Array.from({ length: 48 }, (_, i) => m.getNft(`nft-${String(i + 1).padStart(3, '0')}`)!)
      return all
        .sort((a, b) => b.likes - a.likes || a.id.localeCompare(b.id))
        .slice(0, 12)
        .map((n) => n.id)
    })
    expect(likesOrder).toEqual(expected)
  })
})

test.describe('Detalhe', () => {
  test('acesso direto, edição e limite de quantidade @mobile', async ({ page, app }) => {
    await app.open('/nft/nft-003')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    const nft = await app.mock((m) => m.getNft('nft-003')!)
    const edition = nft.editions.find((e) => e.available > 0)!
    const max = Math.min(edition.available, edition.maxPerOrder)
    const qty = page.getByRole('spinbutton', { name: 'Quantidade' })
    await qty.fill(String(max + 5))
    await expect(qty).toHaveValue(String(max))
    await expect(page.getByRole('button', { name: 'Aumentar quantidade' })).toBeDisabled()
  })

  test('edição indisponível', async ({ page, app }) => {
    await app.open('/nft/nft-007?edition=nft-007-ed1')
    await expect(page.getByText('Edição indisponível')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Adicionar ao carrinho' })).toHaveCount(0)
  })

  test('NFT inexistente mostra 404 @mobile', async ({ page, app }) => {
    await app.open('/nft/nao-existe-123')
    await expect(page.getByRole('heading', { name: 'NFT não encontrado' })).toBeVisible()
  })

  test('rota inexistente mostra 404', async ({ page, app }) => {
    await app.open('/rota/que/nao/existe')
    await expect(page.getByRole('heading', { name: 'Página não encontrada' })).toBeVisible()
  })
})

test.describe('Carregamento e falhas', () => {
  test('skeletons durante carregamento lento @mobile', async ({ page, app }) => {
    await app.open('/', { scenario: 'lento' })
    await expect(page.getByTestId('nft-card-skeleton').first()).toBeVisible()
    await expect(page.getByTestId('nft-card').first()).toBeVisible({ timeout: 10_000 })
    await expect(page.getByTestId('nft-card-skeleton')).toHaveCount(0)

    await page.goto('/nft/nft-002')
    await expect(page.getByTestId('detail-skeleton')).toBeVisible()
    await expect(page.getByTestId('nft-detail')).toBeVisible({ timeout: 10_000 })
  })

  test('cenário erro-servidor: retentativas automáticas absorvem 503 transitório', async ({ page, app }) => {
    await app.open('/', { scenario: 'erro-servidor' })
    await expect(page.getByTestId('nft-card').first()).toBeVisible({ timeout: 15_000 })
  })

  test('falha 503 persistente mostra erro e recupera com nova tentativa', async ({ page, app }) => {
    await app.open('/')
    await expect(page.getByTestId('nft-card').first()).toBeVisible()
    // Servidor simulado responde 503 até o teste liberar (independe de quantas retentativas houver).
    await app.mock((m) => m.failNext('GET /nfts', 503, 50))
    await page.getByLabel('Ordenar por').selectOption('price-asc')
    await expect(page.getByRole('alert').filter({ hasText: 'Não foi possível carregar o catálogo' })).toBeVisible({ timeout: 15_000 })
    await app.mock((m) => m.clearFailures('GET /nfts'))
    await page.getByRole('button', { name: 'Tentar de novo' }).click()
    await expect(page.getByTestId('nft-card').first()).toBeVisible()
  })

  test('falha de conexão no detalhe e recuperação', async ({ page, app }) => {
    await app.open('/')
    await expect(page.getByTestId('nft-card').first()).toBeVisible()
    await app.mock((m) => m.failNext('GET /nfts/:id', 'network', 50))
    await app.go('/nft/nft-010')
    await expect(page.getByText('Não foi possível carregar este NFT')).toBeVisible({ timeout: 15_000 })
    await app.mock((m) => m.clearFailures('GET /nfts/:id'))
    await page.getByRole('button', { name: 'Tentar de novo' }).click()
    await expect(page.getByTestId('nft-detail')).toBeVisible()
  })
})
