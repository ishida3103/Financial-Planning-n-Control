import { expect, test, type Page } from '@playwright/test'
import { createAccount, expectNoA11yViolations, startWithProfile, watchErrors } from './helpers'

async function newEntry(page: Page) {
  await page.goto('/lancamentos')
  await page.getByRole('button', { name: 'Novo lançamento' }).click()
  return page.getByRole('dialog')
}

async function createCard(page: Page) {
  await page.goto('/cartoes')
  await page.getByRole('button', { name: 'Cadastrar cartão' }).click()
  const d = page.getByRole('dialog')
  await d.getByLabel('Nome').fill('Inter Black')
  await d.getByLabel('Limite').fill('5.000,00')
  await d.getByLabel('Dia do fechamento').selectOption('5')
  await d.getByLabel('Dia do vencimento').selectOption('12')
  await d.getByRole('button', { name: 'Criar cartão' }).click()
  await expect(d).toBeHidden()
}

test.describe('Lançamentos', () => {
  test('gasto realizado move o saldo; previsto não; excluir devolve', async ({ page }) => {
    const done = watchErrors(page)
    await startWithProfile(page)
    await createAccount(page, { name: 'Inter corrente', balance: '1.000,00' })

    let d = await newEntry(page)
    await d.getByRole('button', { name: 'Lançar' }).click()
    await expect(d.getByText('Descreva o lançamento')).toBeVisible()
    await d.getByLabel('Descrição').fill('Mercado')
    await d.getByLabel('Valor').fill('49,90')
    await d.getByRole('button', { name: 'Lançar' }).click()
    await expect(d).toBeHidden()
    await expect(page.getByRole('listitem').filter({ hasText: 'Mercado' })).toBeVisible()
    await expectNoA11yViolations(page)

    d = await newEntry(page)
    await d.getByLabel('Descrição').fill('Dentista')
    await d.getByLabel('Valor').fill('300,00')
    await d.getByLabel(/Previsto/).check()
    await d.getByRole('button', { name: 'Lançar' }).click()
    await expect(page.getByText('Previsto', { exact: true })).toBeVisible()

    await page.goto('/contas')
    await expect(page.getByText(/950,10/).first()).toBeVisible()

    await page.goto('/lancamentos')
    await page.getByRole('button', { name: 'Marcar Dentista como realizado' }).click()
    await page.goto('/contas')
    await expect(page.getByText(/650,10/).first()).toBeVisible()

    await page.goto('/lancamentos')
    await page.getByRole('button', { name: 'Excluir Mercado' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Excluir' }).click()
    await page.goto('/contas')
    await expect(page.getByText(/700,00/).first()).toBeVisible()
    done()
  })

  test('transferência entre contas não muda o total', async ({ page }) => {
    await startWithProfile(page)
    await createAccount(page, { name: 'Inter corrente', balance: '1.000,00' })
    await createAccount(page, { name: 'Reserva', type: 'Poupança', balance: '0,00' })
    const d = await newEntry(page)
    await d.getByRole('radio', { name: 'Transferência' }).click()
    await d.getByLabel('Descrição').fill('Guardar')
    await d.getByLabel('Valor').fill('400,00')
    await d.getByLabel('De', { exact: true }).selectOption({ label: 'Inter corrente' })
    await d.getByLabel('Para').selectOption({ label: 'Reserva' })
    await d.getByRole('button', { name: 'Lançar' }).click()
    await expect(d).toBeHidden()
    await page.goto('/contas')
    await expect(page.getByText(/600,00/).first()).toBeVisible()
    await expect(page.getByText(/400,00/).first()).toBeVisible()
    await expect(page.getByText(/Total em reais/)).toContainText('1.000,00')
  })
})

test.describe('Cartões', () => {
  test('compra parcelada ocupa o limite e cai em faturas seguidas; pagar fatura', async ({ page }) => {
    const done = watchErrors(page)
    await startWithProfile(page)
    await createAccount(page, { name: 'Inter corrente', balance: '5.000,00' })
    await createCard(page)

    await page.getByRole('button', { name: 'Compra neste cartão' }).click()
    const d = page.getByRole('dialog')
    await d.getByLabel('Descrição').fill('Geladeira')
    await d.getByLabel('Valor').fill('1.200,00')
    await d.getByLabel('Data').fill('2026-12-03')
    await d.getByLabel('Parcelas').selectOption('3')
    await expect(d.getByText(/3× de R\$\s400,00, a partir da fatura de dezembro/i)).toBeVisible()
    await d.getByRole('button', { name: 'Lançar' }).click()
    await expect(d).toBeHidden()

    await expect(page.getByText(/Limite usado/)).toBeVisible()
    await expect(page.getByText(/Disponível: R\$\s3\.800,00/)).toBeVisible()
    const tabs = page.getByRole('tablist', { name: /Faturas do Inter Black/ })
    await expect(tabs.getByRole('tab')).toHaveCount(3)
    await tabs.getByRole('tab', { name: /dezembro/i }).click()
    await expect(page.getByText('Geladeira (1/3)')).toBeVisible()
    await expectNoA11yViolations(page)

    await page.getByRole('button', { name: 'Pagar fatura' }).click()
    const pay = page.getByRole('dialog')
    await pay.getByLabel('De', { exact: true }).selectOption({ label: 'Inter corrente' })
    await pay.getByRole('button', { name: 'Lançar' }).click()
    await expect(pay).toBeHidden()
    await expect(page.getByText(/Disponível: R\$\s4\.200,00/)).toBeVisible()

    await page.goto('/contas')
    await expect(page.getByText(/4\.600,00/).first()).toBeVisible()

    await page.goto('/lancamentos')
    await page.getByRole('button', { name: 'Excluir Geladeira (1/3)' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Todas as parcelas' }).click()
    await expect(page.getByText(/Geladeira/)).toBeHidden()
    done()
  })
})

test.describe('Recorrências', () => {
  test('assinatura gera lançamentos previstos e soma no total mensal', async ({ page }) => {
    const done = watchErrors(page)
    await startWithProfile(page)
    await createAccount(page, { name: 'Inter corrente', balance: '1.000,00' })
    await page.goto('/recorrencias')
    await page.getByRole('button', { name: 'Criar recorrência' }).click()
    const d = page.getByRole('dialog')
    await d.getByLabel('Descrição').fill('Streaming')
    await d.getByLabel('Valor').fill('55,90')
    await d.getByRole('button', { name: 'Criar recorrência' }).click()
    await expect(d).toBeHidden()
    await expect(page.getByText(/Assinaturas ativas/)).toBeVisible()
    await expect(page.getByText(/55,90/).first()).toBeVisible()
    await expectNoA11yViolations(page)

    await page.goto('/lancamentos')
    await expect(page.getByText('Streaming').first()).toBeVisible()
    await expect(page.getByText('Previsto', { exact: true }).first()).toBeVisible()

    // a deleted occurrence never comes back
    await page.getByRole('button', { name: 'Excluir Streaming' }).first().click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Excluir' }).click()
    await page.reload()
    await expect(page.getByText('Streaming')).toHaveCount(0)
    done()
  })
})

test.describe('Importação', () => {
  test('CSV: mapeia colunas, sugere, marca duplicado e importa', async ({ page }) => {
    const done = watchErrors(page)
    await startWithProfile(page)
    await createAccount(page, { name: 'Inter corrente', balance: '1.000,00', date: '2026-11-30' })
    // an existing lançamento that the file repeats
    const d = await newEntry(page)
    await d.getByLabel('Descrição').fill('Padaria')
    await d.getByLabel('Valor').fill('12,00')
    await d.getByLabel('Data').fill('2026-12-02')
    await d.getByRole('button', { name: 'Lançar' }).click()
    await expect(d).toBeHidden()

    await page.getByText('Importar extrato', { exact: true }).first().click()
    await expect(page.getByRole('heading', { name: 'Importar extrato ou fatura' })).toBeVisible()
    const csv = 'Data;Histórico;Valor\n01/12/2026;SALARIO EMPRESA;8.000,00\n02/12/2026;PADARIA;-12,00\n03/12/2026;UBER TRIP;-23,50\n'
    await page.getByLabel('Arquivo do extrato').setInputFiles({ name: 'extrato.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) })
    await expect(page.getByText('2. Quais colunas são quais')).toBeVisible()
    await expect(page.getByLabel('Coluna de valor')).toHaveValue('Valor')
    await page.getByLabel('Salvar como (nome do banco)').fill('Banco teste')
    await page.getByRole('button', { name: 'Continuar' }).click()
    await expect(page.getByText(/parece já ter sido lançada/)).toBeVisible()
    await expect(page.getByLabel('Importar PADARIA')).not.toBeChecked()
    await expectNoA11yViolations(page)
    await page.getByRole('button', { name: 'Importar 2 lançamentos' }).click()
    await expect(page.getByRole('heading', { name: 'Lançamentos', level: 1 })).toBeVisible()
    await page.getByLabel('Período').getByRole('radio', { name: 'Personalizado' }).click()
    await page.getByLabel('De', { exact: true }).fill('2026-12-01')
    await page.getByLabel('Até', { exact: true }).fill('2026-12-31')
    await expect(page.getByText('SALARIO EMPRESA')).toBeVisible()
    await expect(page.getByText('UBER TRIP')).toBeVisible()
    await page.goto('/contas')
    await expect(page.getByText(/8\.964,50/).first()).toBeVisible()
    done()
  })
})

test.describe('Categorias', () => {
  test('excluir categoria em uso pede destino e move os lançamentos', async ({ page }) => {
    await startWithProfile(page)
    await createAccount(page, { name: 'Inter corrente', balance: '100,00' })
    const d = await newEntry(page)
    await d.getByLabel('Descrição').fill('Cinema')
    await d.getByLabel('Valor').fill('40,00')
    await d.getByLabel('Categoria').selectOption({ label: 'Lazer' })
    await d.getByRole('button', { name: 'Lançar' }).click()
    await expect(d).toBeHidden()
    await page.goto('/categorias')
    await page.getByRole('button', { name: 'Excluir Lazer' }).click()
    const m = page.getByRole('dialog')
    await expect(m.getByText(/Escolha para onde eles vão/)).toBeVisible()
    await m.getByLabel('Mover para').selectOption({ label: 'Mercado' })
    await m.getByRole('button', { name: 'Mover e excluir' }).click()
    await page.goto('/lancamentos')
    await expect(page.getByText(/Mercado · Inter corrente/)).toBeVisible()
  })
})
