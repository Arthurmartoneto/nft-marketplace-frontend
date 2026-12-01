import { expect, test, USERS } from './fixtures'

test.describe('Sessão e conta', () => {
  test('cadastro com validação e conflito, login, logout @mobile', async ({ page, app }) => {
    await app.open('/register')
    // Validação do cliente: foco vai para o primeiro campo inválido.
    await page.getByRole('button', { name: 'Criar conta' }).click()
    await expect(page.getByLabel('Nome', { exact: true })).toBeFocused()
    await expect(page.getByText('Informe seu nome')).toBeVisible()

    // Conflito vindo da API (e-mail já usado), associado ao campo.
    await page.getByLabel('Nome', { exact: true }).fill('Carla Dias')
    await page.getByLabel('Nome de usuário').fill('carla')
    await page.getByLabel('E-mail').fill(USERS.ana.email)
    await page.getByLabel('Senha').fill('Segura123')
    await page.getByRole('button', { name: 'Criar conta' }).click()
    await expect(page.getByText('Este e-mail já está cadastrado')).toBeVisible()
    await expect(page.getByLabel('E-mail')).toHaveAttribute('aria-invalid', 'true')

    await page.getByLabel('E-mail').fill('carla@nftmarket.test')
    await page.getByRole('button', { name: 'Criar conta' }).click()
    await expect(page).toHaveURL('/')
    await expect(page.getByTestId('toast').filter({ hasText: 'Conta criada' })).toBeVisible()

    // Sessão sobrevive ao refresh.
    await page.reload()
    await page.goto('/account/profile')
    await expect(page.getByLabel('E-mail')).toHaveValue('carla@nftmarket.test')

    // Conta nova já vem com uma carteira principal simulada, pronta para o pagamento.
    await page.goto('/account/wallets')
    await expect(page.getByTestId('wallet-primary')).toContainText('Carteira de demonstração')
    await expect(page.getByTestId('wallet-primary')).toContainText(/0x[a-f0-9]{40}/)
  })

  test('login inválido e retorno ao fluxo anterior', async ({ page, app }) => {
    await app.open('/account/wallets')
    await expect(page).toHaveURL(/\/login\?redirect=/)
    await page.getByLabel('E-mail').fill(USERS.ana.email)
    await page.getByLabel('Senha').fill('errada123')
    await page.getByRole('button', { name: 'Entrar', exact: true }).click()
    await expect(page.getByRole('alert').filter({ hasText: 'E-mail ou senha incorretos' })).toBeVisible()
    await page.getByLabel('Senha').fill(USERS.ana.password)
    await page.getByRole('button', { name: 'Entrar', exact: true }).click()
    await expect(page).toHaveURL(/\/account\/wallets/)
    await expect(page.getByTestId('wallet-primary')).toContainText('Carteira principal')
  })

  test('expiração da sessão durante a navegação preserva o destino (relógio controlado)', async ({ page, app }) => {
    await page.clock.install()
    await app.open('/', { scenario: 'sessao-curta' })
    await app.login('ana')
    await page.goto('/account/profile')
    await expect(page.getByLabel('Nome', { exact: true })).toHaveValue(USERS.ana.name)
    // Sessão de 20 s no servidor simulado: avança o relógio da página.
    await page.clock.fastForward(25_000)
    await page.getByRole('link', { name: 'Carteiras' }).first().click()
    await expect(page).toHaveURL(/\/login\?.*reason=expired/)
    await expect(page.getByRole('main').getByText(/Sua sessão expirou/)).toBeVisible()
    await app.login('ana')
    await expect(page).toHaveURL(/\/account\/wallets/)
  })

  test('logout e troca de usuário limpam dados privados @mobile', async ({ page, app }) => {
    await app.open('/')
    await app.login('ana')
    await page.goto('/account/profile')
    await expect(page.getByLabel('Nome', { exact: true })).toHaveValue(USERS.ana.name)

    await app.logout()
    await expect(page).toHaveURL('/')
    await page.goto('/account/profile')
    await expect(page).toHaveURL(/\/login/)

    await app.login('bruno')
    await expect(page.getByLabel('Nome', { exact: true })).toHaveValue(USERS.bruno.name)
    await page.goto('/account/wallets')
    await expect(page.getByTestId('wallet-primary')).toContainText('Nenhuma carteira')
    // Nada da sessão anterior aparece na interface do novo usuário.
    await expect(page.getByText('Ana Ribeiro')).toHaveCount(0)
  })

  test('acesso não autorizado (403) é tratado', async ({ page, app }) => {
    await app.open('/', { scenario: 'sem-permissao' })
    await app.login('ana')
    await page.goto('/account/profile')
    await expect(page.getByText('Você não tem permissão para acessar este recurso.')).toBeVisible({ timeout: 15_000 })
  })
})
