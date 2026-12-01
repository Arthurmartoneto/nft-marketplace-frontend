import AxeBuilder from '@axe-core/playwright'
import { expect, test } from './fixtures'

test.describe('Criadores', () => {
  test('lista os artistas com a contagem de obras e abre o catálogo filtrado', async ({ page, app }) => {
    await app.open('/')
    await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Criadores' }).click()
    await expect(page).toHaveURL(/\/creators$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Criadores' })).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Criadores' })).toHaveAttribute('aria-current', 'page')

    // Esperado calculado a partir do estado do servidor simulado (mesma regra do handler e da busca).
    const expected = await app.mock((m) => {
      const all = Array.from({ length: 48 }, (_, i) => m.getNft(`nft-${String(i + 1).padStart(3, '0')}`)!)
      const counts = new Map<string, number>()
      for (const n of all) counts.set(n.artist.name, (counts.get(n.artist.name) ?? 0) + 1)
      const artists = [...counts].map(([name, nftCount]) => ({ name, nftCount })).sort((a, b) => b.nftCount - a.nftCount || a.name.localeCompare(b.name))
      const top = artists[0]!
      const term = top.name.toLowerCase()
      const matches = all.filter((n) => n.name.toLowerCase().includes(term) || n.artist.name.toLowerCase().includes(term) || n.tags.some((t) => t.includes(term))).length
      return { artists, matches }
    })

    const cards = page.getByTestId('creator-card')
    await expect(cards).toHaveCount(expected.artists.length)
    const top = expected.artists[0]!
    await expect(cards.first()).toContainText(top.name)
    await expect(cards.first().getByTestId('creator-count')).toContainText(`${top.nftCount} ${top.nftCount === 1 ? 'obra' : 'obras'}`)

    await cards.first().click()
    await expect(page).toHaveURL(/\/\?q=/)
    await expect(page).toHaveURL(/#catalogo$/)
    await expect(page.getByLabel(/Buscar NFTs/)).toHaveValue(top.name)
    await expect(page.getByTestId('results-count')).toHaveText(new RegExp(`^${expected.matches} resultado`))
  })

  test('estado vazio no cenário de catálogo vazio', async ({ page, app }) => {
    await app.open('/creators', { scenario: 'vazio' })
    await expect(page.getByTestId('creators-empty')).toBeVisible()
    await expect(page.getByTestId('creator-card')).toHaveCount(0)
  })

  test('falha ao carregar mostra erro e recupera com nova tentativa', async ({ page, app }) => {
    await app.open('/')
    await expect(page.getByTestId('nft-card').first()).toBeVisible()
    await app.mock((m) => m.failNext('GET /artists', 503, 50))
    await app.go('/creators')
    await expect(page.getByRole('alert').filter({ hasText: 'Não foi possível carregar os criadores' })).toBeVisible({ timeout: 15_000 })
    await app.mock((m) => m.clearFailures('GET /artists'))
    await page.getByRole('button', { name: 'Tentar de novo' }).click()
    await expect(page.getByTestId('creator-card').first()).toBeVisible()
  })
})

test.describe('Aprenda', () => {
  test('link direto para uma seção e navegação pelo cabeçalho', async ({ page, app }) => {
    await app.open('/learn#comprar')
    await expect(page.getByRole('heading', { level: 1, name: 'Aprenda a usar a Kurio' })).toBeAttached()
    await expect(page.getByRole('heading', { level: 2, name: 'Como comprar NFTs' })).toBeInViewport()
    await expect(page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Aprenda' })).toHaveAttribute('aria-current', 'page')

    // Todas as âncoras usadas pelo rodapé e pelo "Diário da Cunhagem" existem.
    for (const id of ['propriedade', 'criadores', 'atributos', 'carteira', 'comprar', 'politica', 'ajuda']) await expect(page.locator(`section#${id}`)).toBeAttached()

    await page.getByRole('navigation', { name: 'Nesta página' }).getByRole('link', { name: 'Política do mercado' }).click()
    await expect(page).toHaveURL(/\/learn#politica$/)
    await expect(page.getByRole('heading', { level: 2, name: 'Política do mercado' })).toBeInViewport()
  })

  test('cards do "Diário da Cunhagem" abrem a seção correspondente', async ({ page, app }) => {
    await app.open('/')
    const journal = page.getByRole('region', { name: 'Diário da Cunhagem' })
    await expect(journal.getByRole('link')).toHaveCount(4)
    await journal.getByRole('link', { name: 'Como proteger sua carteira' }).click()
    await expect(page).toHaveURL(/\/learn#carteira$/)
    await expect(page.getByRole('heading', { level: 2, name: 'Carteira e segurança' })).toBeInViewport()
  })

  for (const path of ['/creators', '/learn'] as const) {
    test(`axe sem violações sérias: ${path} @mobile`, async ({ page, app }) => {
      await app.open(path)
      await page.waitForLoadState('networkidle')
      await page.waitForTimeout(500)
      const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
      const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
      expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(', ')}`)).toEqual([])
    })
  }
})

test.describe('Rodapé', () => {
  test('newsletter: validação, sucesso registrado no servidor simulado e repetição idempotente', async ({ page, app }) => {
    await app.open('/')
    const form = page.getByTestId('newsletter-form')
    const input = form.getByLabel('Endereço para a newsletter')
    const status = page.getByTestId('newsletter-status')

    // Vazio e inválido: erro junto ao campo, nada é enviado.
    await form.getByRole('button', { name: 'Enviar' }).click()
    await expect(status).toHaveText(/Informe seu e-mail/)
    await expect(input).toHaveAttribute('aria-invalid', 'true')
    await expect(input).toBeFocused()
    await input.fill('colecionador@')
    await form.getByRole('button', { name: 'Enviar' }).click()
    await expect(status).toHaveText(/E-mail inválido/)

    await input.fill('Colecionador@Exemplo.com')
    await expect(input).toHaveAttribute('aria-invalid', 'false')
    await form.getByRole('button', { name: 'Enviar' }).click()
    await expect(status).toHaveText(/Inscrição registrada para colecionador@exemplo\.com no ambiente simulado\. Nenhum e-mail real é enviado\./)
    await expect(input).toHaveValue('')

    // Persistido como o resto do estado do mock; repetir o mesmo endereço não duplica.
    const stored = () =>
      page.evaluate(() => {
        const key = Object.keys(localStorage).find((k) => k.startsWith('nftm:db:'))!
        return Object.keys((JSON.parse(localStorage.getItem(key)!) as { newsletter?: Record<string, string> }).newsletter ?? {})
      })
    expect(await stored()).toEqual(['colecionador@exemplo.com'])
    await input.fill('colecionador@exemplo.com')
    await input.press('Enter')
    await expect(status).toHaveText(/Inscrição registrada/)
    expect(await stored()).toEqual(['colecionador@exemplo.com'])
  })

  test('newsletter: erro do servidor por campo e falha transitória com nova tentativa', async ({ page, app }) => {
    await app.open('/')
    const form = page.getByTestId('newsletter-form')
    const input = form.getByLabel('Endereço para a newsletter')
    const status = page.getByTestId('newsletter-status')
    await expect(page.getByTestId('nft-card').first()).toBeVisible()

    await app.mock((m) => m.failNext('POST /newsletter', 503))
    await input.fill('ana@exemplo.com')
    await form.getByRole('button', { name: 'Enviar' }).click()
    await expect(status).toHaveText(/Não foi possível registrar a inscrição/)
    await expect(input).toHaveValue('ana@exemplo.com')
    await status.getByRole('button', { name: 'Tentar de novo' }).click()
    await expect(status).toHaveText(/Inscrição registrada para ana@exemplo\.com/)
  })

  test('links de ajuda, conta, contato e redes sociais', async ({ page, app }) => {
    await app.open('/')
    const footer = page.getByRole('contentinfo')

    for (const [name, hash] of [
      ['Central de ajuda', 'ajuda'],
      ['Como comprar NFTs', 'comprar'],
      ['Carteira e segurança', 'carteira'],
      ['Política do mercado', 'politica'],
    ] as const)
      await expect(footer.getByRole('navigation', { name: 'Central de ajuda' }).getByRole('link', { name, exact: true })).toHaveAttribute('href', `/learn#${hash}`)

    await expect(footer.getByRole('link', { name: 'Denunciar item' })).toHaveAttribute('href', /^mailto:arthurcalorio@gmail.com\?subject=/)
    await expect(footer.getByRole('link', { name: 'arthurcalorio@gmail.com' })).toHaveAttribute('href', 'mailto:arthurcalorio@gmail.com')
    await expect(footer.getByRole('link', { name: '+55 61 99878-0905' })).toHaveAttribute('href', 'tel:+5561998780905')

    const account = footer.getByRole('navigation', { name: 'Meu perfil' })
    await expect(account.getByRole('link', { name: 'Minha coleção' })).toHaveAttribute('href', '/account/activity')
    await expect(account.getByRole('link', { name: 'Atividade' })).toHaveAttribute('href', '/account/activity')
    await expect(account.getByRole('link', { name: 'Lista de interesse' })).toHaveAttribute('href', '/account/watchlist')
    await expect(account.getByRole('link', { name: 'Estúdio do criador' })).toHaveAttribute('href', '/creators')

    const social = footer.getByRole('list', { name: 'Redes sociais' }).getByRole('link')
    await expect(social).toHaveCount(5)
    for (const link of await social.all()) {
      await expect(link).toHaveAttribute('target', '_blank')
      await expect(link).toHaveAttribute('rel', 'noopener noreferrer')
      await expect(link).toHaveAttribute('href', /^https:\/\//)
    }
    const origin = encodeURIComponent(new URL(page.url()).origin)
    await expect(footer.getByRole('link', { name: /Compartilhar no Facebook/ })).toHaveAttribute('href', `https://www.facebook.com/sharer/sharer.php?u=${origin}`)
    await expect(footer.getByRole('link', { name: /Compartilhar no LinkedIn/ })).toHaveAttribute('href', `https://www.linkedin.com/sharing/share-offsite/?url=${origin}`)
    await expect(footer.getByRole('link', { name: /Compartilhar no X/ })).toHaveAttribute('href', new RegExp(`^https://x\\.com/intent/post\\?url=${origin.replace(/[.%]/g, '\\$&')}&text=`))

    // Navegação de verdade (SPA) a partir do rodapé.
    await footer.getByRole('link', { name: 'Carteira e segurança' }).click()
    await expect(page).toHaveURL(/\/learn#carteira$/)
    await expect(page.getByRole('heading', { level: 2, name: 'Carteira e segurança' })).toBeInViewport()
    await page.getByRole('contentinfo').getByRole('link', { name: 'Estúdio do criador' }).click()
    await expect(page).toHaveURL(/\/creators$/)
  })
})

test.describe('Detalhe: abas e compartilhamento', () => {
  test('abas acessíveis; curtidas reais e favorito pela aba', async ({ page, app }) => {
    await app.open('/nft/nft-010')
    await expect(page.getByTestId('nft-detail')).toBeVisible()
    const likes = (await app.mock((m) => m.getNft('nft-010')!)).likes

    const details = page.getByRole('tab', { name: 'Detalhes do NFT' })
    const likesTab = page.getByRole('tab', { name: `Curtidas de colecionadores (${likes})` })
    await expect(details).toHaveAttribute('aria-selected', 'true')
    await expect(likesTab).toHaveAttribute('aria-selected', 'false')
    await expect(likesTab).not.toHaveAttribute('aria-disabled', 'true')
    await expect(page.getByRole('tabpanel')).toContainText('Contrato:')

    // Teclado: seta para a direita troca de aba.
    await details.focus()
    await page.keyboard.press('ArrowRight')
    await expect(likesTab).toHaveAttribute('aria-selected', 'true')
    const panel = page.getByRole('tabpanel')
    await expect(panel.getByTestId('likes-total')).toContainText(likes === 0 ? 'Nenhum colecionador' : String(likes))
    await expect(panel).toContainText('Avaliações escritas não fazem parte desta versão')
    // Visitante: convite para entrar, sem simular o favorito.
    await expect(panel.getByRole('link', { name: 'Entrar para favoritar' })).toHaveAttribute('href', /\/login\?.*redirect=%2Fnft%2Fnft-010/)

    await app.login('ana', { from: '/nft/nft-010' })
    await expect(page.getByTestId('nft-detail')).toBeVisible()
    await page.getByRole('tab', { name: /Curtidas de colecionadores/ }).click()
    await expect(page.getByTestId('likes-own')).toHaveText('Você ainda não favoritou este NFT.')
    await page.getByTestId('likes-toggle').click()
    await expect(page.getByTestId('likes-own')).toHaveText('Você favoritou este NFT.')
    await expect(page.getByTestId('likes-toggle')).toHaveText('Remover dos favoritos')
    // A contagem (dado do servidor) acompanha, e o botão principal da página reflete o mesmo estado.
    await expect(page.getByRole('tab', { name: `Curtidas de colecionadores (${likes + 1})` })).toBeVisible()
    await expect(page.getByTestId('favorite-button')).toHaveCount(1)
    await expect(page.getByTestId('favorite-button')).toHaveAttribute('aria-pressed', 'true')
  })

  test('compartilhar: sem navigator.share copia o link; falha da cópia é avisada', async ({ page, app, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    // Força o caminho alternativo (o Chromium de desktop pode expor navigator.share).
    await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'share', { value: undefined, configurable: true }))
    await app.open('/nft/nft-010')
    const share = page.getByRole('button', { name: 'Compartilhar este NFT' })
    await share.click()
    await expect(page.getByTestId('toast').filter({ hasText: 'Link copiado' })).toBeVisible()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(page.url())

    await page.evaluate(() => {
      navigator.clipboard.writeText = () => Promise.reject(new DOMException('bloqueado', 'NotAllowedError'))
    })
    await share.click()
    await expect(page.getByTestId('toast').filter({ hasText: 'Não foi possível copiar o link' })).toBeVisible()
  })
})

test.describe('Navegação inferior (mobile)', () => {
  test('botão central leva à busca do catálogo e o coração à lista de interesse @mobile', async ({ page, app, isMobile }) => {
    test.skip(!isMobile, 'barra inferior só existe no mobile')
    await app.open('/learn')
    const nav = page.getByRole('navigation', { name: 'Navegação', exact: true })
    await expect(nav.getByRole('link', { name: 'Lista de interesse' })).toHaveAttribute('href', '/account/watchlist')

    await nav.getByRole('button', { name: 'Ir para a busca' }).click()
    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByLabel(/Buscar NFTs/)).toBeFocused()

    // Já na página inicial: só devolve o foco ao campo.
    await page.getByTestId('nft-card').first().scrollIntoViewIfNeeded()
    await nav.getByRole('button', { name: 'Ir para a busca' }).click()
    await expect(page.getByLabel(/Buscar NFTs/)).toBeFocused()
  })
})

test.describe('Painel de cenários', () => {
  test('aplicar um cenário recarrega a página e muda os dados, mesmo com âncora na URL @mobile', async ({ page, app }) => {
    await app.open('/')
    await page.goto('/#catalogo')
    await expect(page.getByTestId('nft-card').first()).toBeVisible()
    await page.getByTestId('mock-panel-trigger').click()
    await page.getByLabel('Cenário', { exact: true }).selectOption('vazio')
    await page.getByRole('button', { name: 'Aplicar cenário' }).click()
    await expect(page.getByTestId('empty-state')).toBeVisible()
    // O cenário ativo fica visível no botão, também no mobile.
    await expect(page.getByTestId('mock-panel-current')).toBeVisible()
    await expect(page.getByTestId('mock-panel-current')).toHaveText('Cenário: Catálogo vazio')

    // "Resetar tudo" restaura os dados e aplica o cenário selecionado no painel.
    await page.getByTestId('mock-panel-trigger').click()
    await page.getByLabel('Cenário', { exact: true }).selectOption('padrao')
    await page.getByRole('button', { name: 'Resetar tudo' }).click()
    await expect(page.getByTestId('nft-card').first()).toBeVisible()
    await expect(page).toHaveURL('/')
  })
})
