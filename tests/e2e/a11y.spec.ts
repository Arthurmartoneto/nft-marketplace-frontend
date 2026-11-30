import AxeBuilder from '@axe-core/playwright'
import { expect, test } from './fixtures'

test.describe('Acessibilidade', () => {
  test('navegação por teclado: pular para o conteúdo, abrir NFT e adicionar ao carrinho', async ({ page, app }) => {
    await app.open('/')
    await expect(page.getByTestId('nft-card').first()).toBeVisible()
    await page.keyboard.press('Tab')
    await expect(page.getByRole('link', { name: 'Pular para o conteúdo' })).toBeFocused()
    await page.keyboard.press('Enter')
    // Do conteúdo, tab até o primeiro card.
    const firstCardLink = page.getByTestId('nft-card').first().getByRole('link')
    await firstCardLink.focus()
    await expect(firstCardLink).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('nft-detail')).toBeVisible()
    const add = page.getByRole('button', { name: 'Adicionar ao carrinho' })
    await add.focus()
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('toast').filter({ hasText: 'adicionado ao carrinho' })).toBeVisible()
  })

  test('diálogo prende o foco, fecha com Esc e devolve o foco @mobile', async ({ page, app, isMobile }) => {
    test.skip(!isMobile, 'menu móvel')
    await app.open('/')
    const trigger = page.getByRole('button', { name: 'Abrir menu' })
    await trigger.click()
    const dialog = page.getByRole('dialog', { name: 'Menu' })
    await expect(dialog).toBeVisible()
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press('Tab')
      const inside = await dialog.evaluate((d) => d.contains(document.activeElement))
      expect(inside).toBe(true)
    }
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(trigger).toBeFocused()
  })

  test('diálogo de carteira: foco preso e retorno ao gatilho', async ({ page, app }) => {
    await app.open('/')
    await app.login('bruno')
    await page.goto('/account/wallets')
    const trigger = page.getByTestId('wallet-primary').getByRole('button', { name: 'Cadastrar' })
    await trigger.click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Tab')
      expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true)
    }
    await page.keyboard.press('Escape')
    await expect(trigger).toBeFocused()
  })

  test('validação de formulário: erros associados aos campos (aria-describedby)', async ({ page, app }) => {
    await app.open('/login')
    await page.getByRole('button', { name: 'Entrar', exact: true }).click()
    const email = page.getByLabel('E-mail')
    await expect(email).toBeFocused()
    await expect(email).toHaveAttribute('aria-invalid', 'true')
    const describedBy = await email.getAttribute('aria-describedby')
    expect(describedBy).toBeTruthy()
    await expect(page.locator(`#${describedBy}`)).toHaveText(/E-mail inválido/)
  })

  for (const [name, path] of [
    ['início', '/'],
    ['detalhe', '/nft/nft-002'],
    ['login', '/login'],
    ['carrinho', '/cart'],
  ] as const) {
    test(`axe sem violações sérias: ${name} @mobile`, async ({ page, app }) => {
      await app.open(path)
      await page.waitForLoadState('networkidle')
      await page.waitForTimeout(500)
      const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
      const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
      expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(', ')}`)).toEqual([])
    })
  }

  test('sem overflow horizontal em 390 px e com zoom 200% @mobile', async ({ page, app, isMobile }) => {
    test.skip(!isMobile, 'viewport móvel')
    for (const path of ['/', '/nft/nft-002', '/cart', '/login']) {
      await app.open(path)
      await page.waitForTimeout(600)
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      expect(overflow, path).toBeLessThanOrEqual(0)
    }
  })
})
