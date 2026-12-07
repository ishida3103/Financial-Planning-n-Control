import { expect, test, type Page } from '@playwright/test'
import { createAccount, expectNoA11yViolations, startWithProfile, watchErrors } from './helpers'

async function createProfile(page: Page, name: string, income: string) {
  await page.goto('/configuracoes')
  await page.getByLabel('Nome').fill(name)
  await page.getByLabel('Renda mensal').fill(income)
  await page.getByRole('button', { name: 'Criar perfil' }).click()
  await expect(page.getByText(`Perfil ${name} criado e ativo.`)).toBeVisible()
}

async function switchTo(page: Page, name: string) {
  await page.getByRole('button', { name: /trocar perfil/i }).click()
  await page.getByRole('menuitem', { name: new RegExp(name) }).click()
}

test.describe('Grupos', () => {
  test('divide pela renda, mostra a parte de cada um e o acerto; o outro membro vê o mesmo', async ({ page }) => {
    const done = watchErrors(page)
    // Lucas ganha 12.000 e Ana 8.000: a divisão pela renda fica 60% / 40%.
    await startWithProfile(page, 'Lucas', '12.000,00')
    await createProfile(page, 'Ana', '8.000,00')
    await switchTo(page, 'Lucas')
    await createAccount(page, { name: 'Inter corrente', balance: '3.000,00' })

    await page.goto('/grupos')
    await page.getByRole('button', { name: 'Criar grupo' }).click()
    let d = page.getByRole('dialog')
    await d.getByLabel('Nome').fill('Casa')
    await d.getByLabel('Orçamento mensal do grupo (opcional)').fill('2.000,00')
    await d.getByRole('button', { name: 'Criar grupo' }).click()
    await expect(d).toBeHidden()

    await page.getByLabel('Perfil para adicionar').selectOption({ label: 'Ana' })
    await page.getByRole('button', { name: 'Adicionar', exact: true }).click()
    await expect(page.getByRole('tab', { name: /Casa · 2/ })).toBeVisible()

    // Lucas paga o mercado da casa inteiro.
    await page.goto('/lancamentos')
    await page.getByRole('button', { name: 'Novo lançamento' }).click()
    d = page.getByRole('dialog')
    await d.getByLabel('Descrição').fill('Mercado do mês')
    await d.getByLabel('Valor').fill('500,00')
    await d.getByText('Mais opções: moeda, viagem, grupo, observação').click()
    await d.getByLabel('Compartilhar com o grupo').selectOption({ label: 'Casa' })
    await d.getByRole('button', { name: 'Lançar' }).click()
    await expect(d).toBeHidden()

    await page.goto('/grupos')
    const members = page.getByRole('table', { name: /Orçamento, gasto e acerto de cada membro/ })
    // Parte do orçamento: 1.200 / 800. Deveria pagar: 300 / 200. Pagou: 500 / 0.
    await expect(members.getByRole('row', { name: /Lucas/ })).toContainText('1.200,00')
    await expect(members.getByRole('row', { name: /Lucas/ })).toContainText('300,00')
    await expect(members.getByRole('row', { name: /Ana/ })).toContainText('800,00')
    await expect(members.getByRole('row', { name: /Ana/ })).toContainText('200,00')
    const settle = page.getByRole('heading', { name: 'Acerto de contas' }).locator('xpath=../..')
    await expect(settle).toContainText('Ana')
    await expect(settle).toContainText('R$ 200,00')
    await expectNoA11yViolations(page)

    // Ana vê o grupo e o gasto, mas não pode excluir o grupo.
    await switchTo(page, 'Ana')
    await page.goto('/grupos')
    await expect(page.getByText('Mercado do mês')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Sair do grupo' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Excluir', exact: true })).toBeHidden()

    // O Painel alterna para a visão do grupo.
    await page.goto('/')
    await page.getByRole('radio', { name: 'Casa' }).click()
    await expect(page.getByText('Mercado do mês').first()).toBeVisible()
    done()
  })
})

test.describe('Viagens', () => {
  test('orçamento na moeda da viagem; gasto em euro com cotação entra no total e na sobra', async ({ page }) => {
    const done = watchErrors(page)
    await startWithProfile(page)
    await createAccount(page, { name: 'Inter corrente', balance: '10.000,00' })

    await page.goto('/viagens')
    await page.getByRole('button', { name: 'Planejar viagem' }).click()
    const d = page.getByRole('dialog')
    await d.getByLabel('Nome').fill('Lisboa')
    await d.getByLabel('Destino').fill('Portugal')
    await d.getByLabel('Ida').fill('2027-03-10')
    await d.getByLabel('Volta').fill('2027-03-20')
    await d.getByLabel('Moeda').selectOption('EUR')
    await d.getByLabel('Orçamento').fill('1.000,00')
    await d.getByRole('button', { name: 'Criar viagem' }).click()
    await expect(d).toBeHidden()
    await expect(page.getByRole('heading', { name: 'Lisboa' })).toBeVisible()

    await page.getByRole('button', { name: 'Gasto da viagem' }).click()
    const e = page.getByRole('dialog')
    await e.getByLabel('Descrição').fill('Hotel')
    await e.getByLabel('Valor (EUR)').fill('400,00')
    await e.getByLabel('1 EUR em R$').fill('6,00')
    await e.getByLabel('Categoria').selectOption({ label: 'Viagens' })
    await e.getByRole('button', { name: 'Lançar' }).click()
    await expect(e).toBeHidden()

    await expect(page.getByText('40% usado')).toBeVisible()
    await expect(page.getByText('Hotel')).toBeVisible()
    await expect(page.getByText('R$ 2.400,00').first()).toBeVisible()
    const sobra = page.getByText('Sobra', { exact: true }).locator('xpath=..')
    await expect(sobra).toContainText('600,00')
    await expectNoA11yViolations(page)
    done()
  })
})
