/**
 * Fixtures dos E2E. Os controles (`window.__mock`) mudam o estado do SERVIDOR
 * simulado; a interface só vê o efeito pelas respostas REST (handlers MSW) e
 * pelos eventos que passam pelo socket.io-client.
 */
import { test as base, expect, type Page } from '@playwright/test'
import type { MockControls } from '../../src/mocks/browser'

export const USERS = {
  ana: { email: 'ana@nftmarket.test', password: 'Senha123', name: 'Ana Ribeiro' },
  bruno: { email: 'bruno@nftmarket.test', password: 'Senha123', name: 'Bruno Costa' },
} as const

type MockCall = <R, A = undefined>(fn: (m: MockControls, arg: A) => R, arg?: A) => Promise<Awaited<R>>

export interface App {
  /** Abre a rota com o cenário escolhido já ativo (antes de qualquer requisição). */
  open: (path?: string, opts?: { scenario?: string }) => Promise<void>
  mock: MockCall
  login: (user: keyof typeof USERS, opts?: { from?: string }) => Promise<void>
  logout: () => Promise<void>
  addToCart: (nftId: string, opts?: { quantity?: number; editionId?: string }) => Promise<void>
  waitRealtime: () => Promise<void>
  /** Navegação SPA (sem reload): preserva falhas forçadas e conexões do mock. */
  go: (href: string) => Promise<void>
}

export async function waitForMocks(page: Page) {
  await page.waitForFunction(() => !!window.__mock, null, { timeout: 15_000 })
}

export const test = base.extend<{ app: App }>({
  app: async ({ page }, use) => {
    const mock: MockCall = (fn, arg) =>
      page.evaluate(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        ([src, a]) => (new Function('m', 'a', `return (${src})(m, a)`) as any)(window.__mock, a),
        [fn.toString(), arg] as const,
      )

    const app: App = {
      mock,
      async open(path = '/', { scenario = 'padrao' } = {}) {
        await page.addInitScript((s) => {
          if (!sessionStorage.getItem('e2e:init')) {
            localStorage.setItem('nftm:scenario', s)
            sessionStorage.setItem('e2e:init', '1')
          }
        }, scenario)
        await page.goto(path)
        await waitForMocks(page)
      },
      async login(user, { from } = {}) {
        const u = USERS[user]
        if (from !== undefined || !page.url().includes('/login')) await page.goto(`/login${from ? `?redirect=${encodeURIComponent(from)}` : ''}`)
        await waitForMocks(page)
        await page.getByLabel('E-mail').fill(u.email)
        await page.getByLabel('Senha', { exact: true }).fill(u.password)
        await page.getByRole('button', { name: 'Entrar', exact: true }).click()
        await expect(page.getByRole('heading', { name: 'Entrar', exact: true })).toBeHidden()
      },
      async logout() {
        // Desktop: "Sair" fica no cabeçalho. Mobile: no menu da barra inferior (que não existe nas telas de compra).
        const sair = page.getByRole('button', { name: 'Sair' }).filter({ visible: true })
        if ((await sair.count()) === 0) {
          const menu = page.getByRole('button', { name: 'Abrir menu' })
          if (!(await menu.isVisible())) {
            await page.goto('/')
            await waitForMocks(page)
          }
          await menu.click()
        }
        await sair.first().click()
        await expect(page.getByText('Você saiu da sua conta.').first()).toBeAttached()
        await expect.poll(() => page.evaluate(() => localStorage.getItem('nftm:client:token'))).toBeNull()
      },
      async addToCart(nftId, { quantity = 1, editionId } = {}) {
        await page.goto(`/nft/${nftId}${editionId ? `?edition=${editionId}` : ''}`)
        await expect(page.getByTestId('nft-detail')).toBeVisible()
        if (quantity > 1) await page.getByRole('spinbutton', { name: 'Quantidade' }).fill(String(quantity))
        await page.getByRole('button', { name: 'Adicionar ao carrinho' }).click()
        await expect(page.getByTestId('toast').filter({ hasText: 'adicionado ao carrinho' })).toBeVisible()
      },
      async go(href) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await page.evaluate((h) => (window as any).__router.navigate({ href: h }), href)
      },
      async waitRealtime() {
        await expect(page.getByTestId('realtime-status').first()).toHaveAttribute('data-status', 'connected', { timeout: 15_000 })
      },
    }
    await use(app)
  },
})

export { expect }
