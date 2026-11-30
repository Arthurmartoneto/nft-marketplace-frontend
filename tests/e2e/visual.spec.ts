import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'

/**
 * Regressão visual com dados estáveis (seed fixo) e animações
 * desligadas. Baselines versionadas em tests/e2e/visual.spec.ts-snapshots/.
 * São específicas do SO (sufixo -win32/-linux): gere no mesmo ambiente do CI.
 */
async function stable(page: Page) {
  await page.waitForLoadState('networkidle')
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(300)
}

const masks = (page: Page) => [page.getByTestId('mock-panel-trigger'), page.getByTestId('realtime-status')]

test.describe('Regressão visual @mobile', () => {
  test.beforeEach(async ({ app }) => {
    await app.open('/')
  })

  test('início', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByTestId('nft-card').first()).toBeVisible()
    await stable(page)
    await expect(page).toHaveScreenshot('inicio.png', { fullPage: true, mask: masks(page) })
  })

  test('detalhe', async ({ page }) => {
    await page.goto('/nft/nft-002')
    await expect(page.getByTestId('nft-detail')).toBeVisible()
    await stable(page)
    await expect(page).toHaveScreenshot('detalhe.png', { fullPage: true, mask: masks(page) })
  })

  test('carrinho', async ({ page, app }) => {
    await app.addToCart('nft-002')
    await page.goto('/cart')
    await expect(page.getByTestId('summary-total')).toBeVisible()
    await stable(page)
    await expect(page).toHaveScreenshot('carrinho.png', { fullPage: true, mask: [...masks(page), page.getByTestId('toast')] })
  })

  test('pagamento', async ({ page, app }) => {
    await app.login('ana')
    await app.addToCart('nft-002')
    await page.goto('/checkout')
    await expect(page.getByRole('heading', { name: '1. Seus dados' })).toBeVisible()
    await expect(page.getByTestId('summary-total')).toBeVisible()
    await stable(page)
    await expect(page).toHaveScreenshot('pagamento.png', { fullPage: true, mask: [...masks(page), page.getByTestId('toast')] })
  })
})
