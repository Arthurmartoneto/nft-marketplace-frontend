import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from './fixtures'

const here = path.dirname(fileURLToPath(import.meta.url))

test.describe('Perfil e carteiras', () => {
  test('edição de perfil com validação e conflito; persiste após refresh @mobile', async ({ page, app }) => {
    await app.open('/')
    await app.login('ana')
    await page.goto('/account/profile')
    const username = page.getByLabel('Nome de usuário')
    await username.fill('Com Espaço')
    await page.getByRole('button', { name: 'Salvar alterações' }).click()
    await expect(page.getByText('Use letras minúsculas, números e _')).toBeVisible()
    await expect(username).toBeFocused()

    // Conflito vindo da API.
    await username.fill('bruno')
    await page.getByRole('button', { name: 'Salvar alterações' }).click()
    await expect(page.getByText('Este nome de usuário já está em uso')).toBeVisible()

    await username.fill('ana_r')
    await page.getByLabel('Bio').fill('Arte generativa e fotografia.')
    await page.getByRole('button', { name: 'Salvar alterações' }).click()
    await expect(page.getByText('✓ Salvo')).toBeVisible()
    await page.reload()
    await expect(page.getByLabel('Nome de usuário')).toHaveValue('ana_r')
    await expect(page.getByLabel('Bio')).toHaveValue('Arte generativa e fotografia.')
  })

  test('avatar: formato inválido e upload válido', async ({ page, app }) => {
    await app.open('/')
    await app.login('ana')
    await page.goto('/account/profile')
    const input = page.locator('#avatar-input')
    await input.setInputFiles({ name: 'nota.txt', mimeType: 'text/plain', buffer: Buffer.from('não é imagem') })
    await expect(page.getByText('Use PNG, JPG, WEBP ou GIF')).toBeVisible()
    await input.setInputFiles(path.join(here, 'assets', 'avatar.png'))
    await expect(page.getByTestId('avatar-image')).toBeVisible()
    await page.reload()
    await expect(page.getByTestId('avatar-image')).toHaveAttribute('src', /^data:image\/png;base64,/)
  })

  test('alteração de senha com erro da API e sucesso', async ({ page, app }) => {
    await app.open('/')
    await app.login('ana')
    await page.goto('/account/profile')
    await page.getByLabel('Senha atual').fill('errada000')
    await page.getByLabel('Nova senha').fill('curta')
    await page.getByRole('button', { name: 'Alterar senha' }).click()
    await expect(page.locator('#password-newPassword-error')).toContainText('Mínimo de 8 caracteres')
    await page.getByLabel('Nova senha').fill('NovaSenha9')
    await page.getByRole('button', { name: 'Alterar senha' }).click()
    await expect(page.getByText('Senha atual incorreta').first()).toBeVisible()
    await page.getByLabel('Senha atual').fill('Senha123')
    await page.getByRole('button', { name: 'Alterar senha' }).click()
    await expect(page.getByTestId('toast').filter({ hasText: 'Senha alterada' })).toBeVisible()

    // A senha nova vale no próximo login.
    await app.logout()
    await page.goto('/login')
    await page.getByLabel('E-mail').fill('ana@nftmarket.test')
    await page.getByLabel('Senha').fill('NovaSenha9')
    await page.getByRole('button', { name: 'Entrar', exact: true }).click()
    await expect(page).toHaveURL('/')
  })

  test('carteiras principal e secundária: cadastro, edição e erros @mobile', async ({ page, app }) => {
    await app.open('/')
    await app.login('bruno')
    await page.goto('/account/wallets')
    await page.getByTestId('wallet-primary').getByRole('button', { name: 'Cadastrar' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await dialog.getByLabel('Nome da carteira').fill('Minha MetaMask')
    await dialog.getByLabel('Endereço').fill('0x123')
    await dialog.getByRole('button', { name: 'Salvar' }).click()
    await expect(dialog.getByText('Endereço deve ter 0x + 40 caracteres hexadecimais')).toBeVisible()
    // Endereço já cadastrado por outro campo → erro da API? Aqui: endereço válido.
    await dialog.getByLabel('Endereço').fill('0x1111111111111111111111111111111111111111')
    await dialog.getByLabel('Polygon').check()
    await dialog.getByRole('button', { name: 'Salvar' }).click()
    await expect(dialog).toBeHidden()
    await expect(page.getByTestId('wallet-primary')).toContainText('Minha MetaMask')

    // Secundária com o mesmo endereço → conflito da API.
    await page.getByTestId('wallet-secondary').getByRole('button', { name: 'Cadastrar' }).click()
    await dialog.getByLabel('Nome da carteira').fill('Reserva')
    await dialog.getByLabel('Endereço').fill('0x1111111111111111111111111111111111111111')
    await dialog.getByRole('button', { name: 'Salvar' }).click()
    await expect(dialog.getByText('Este endereço já está cadastrado')).toBeVisible()
    await dialog.getByLabel('Endereço').fill('0x2222222222222222222222222222222222222222')
    await dialog.getByRole('button', { name: 'Salvar' }).click()
    await expect(dialog).toBeHidden()

    // Edição.
    await page.getByTestId('wallet-primary').getByRole('button', { name: 'Editar' }).click()
    await dialog.getByLabel('Nome da carteira').fill('Principal editada')
    await dialog.getByLabel('Ethereum').uncheck()
    await dialog.getByLabel('Polygon').uncheck()
    await dialog.getByRole('button', { name: 'Salvar' }).click()
    await expect(dialog.getByText('Selecione ao menos uma rede')).toBeVisible()
    await dialog.getByLabel('Arbitrum').check()
    await dialog.getByRole('button', { name: 'Salvar' }).click()
    await expect(dialog).toBeHidden()
    await page.reload()
    await expect(page.getByTestId('wallet-primary')).toContainText('Principal editada')
    await expect(page.getByTestId('wallet-primary')).toContainText('Arbitrum')
  })
})
