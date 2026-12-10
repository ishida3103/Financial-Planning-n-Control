import { expect, test } from '@playwright/test'
import { createAccount, expectNoA11yViolations, startWithProfile, watchErrors } from './helpers'

test.describe('Investimentos', () => {
  test('renda fixa rende pelo CDI, ação usa o preço, aporte sai da conta e entra no patrimônio', async ({ page }) => {
    const done = watchErrors(page)
    await startWithProfile(page)
    await createAccount(page, { name: 'Corretora', type: 'Corretora', balance: '20.000,00', date: '2026-01-01' })
    await page.goto('/app/investimentos')

    await page.getByRole('button', { name: 'Cadastrar investimento' }).click()
    let d = page.getByRole('dialog')
    await d.getByLabel('Nome').fill('CDB 100% CDI')
    await d.getByLabel('Corretora / conta').selectOption({ label: 'Corretora' })
    await d.getByRole('button', { name: 'Criar investimento' }).click()
    await page.getByRole('button', { name: 'Aportar em CDB 100% CDI' }).click()
    d = page.getByRole('dialog')
    await d.getByLabel('Data').fill('2026-06-06')
    await d.getByLabel('Valor total').fill('10.000,00')
    await expect(d.getByLabel('Tirar o dinheiro de uma conta')).toBeChecked()
    await d.getByRole('button', { name: 'Registrar' }).click()
    await expect(d).toBeHidden()
    const cdb = page.getByRole('row').filter({ hasText: 'CDB 100% CDI' })
    await expect(cdb).toContainText(/\+\d/)

    await page.getByRole('button', { name: 'Novo investimento' }).click()
    d = page.getByRole('dialog')
    await d.getByLabel('Classe').selectOption({ label: 'Ações' })
    await d.getByLabel('Nome').fill('Petrobras PN')
    await d.getByLabel('Código (ticker)').fill('petr4')
    await d.getByRole('button', { name: 'Criar investimento' }).click()
    await page.getByRole('button', { name: 'Aportar em Petrobras PN' }).click()
    d = page.getByRole('dialog')
    await d.getByLabel('Quantidade').fill('100')
    await d.getByLabel('Valor total').fill('3.800,00')
    await d.getByRole('button', { name: 'Registrar' }).click()
    await page.getByRole('button', { name: 'Atualizar preço de Petrobras PN' }).click()
    await page.getByRole('dialog').getByLabel(/Preço de 1 PETR4/).fill('40,00')
    await page.getByRole('dialog').getByRole('button', { name: 'Salvar preço' }).click()
    const petr = page.getByRole('row').filter({ hasText: 'Petrobras PN' })
    await expect(petr).toContainText('4.000,00')
    await expect(petr).toContainText('+5,26%')

    await page.getByRole('button', { name: 'Registrar provento de Petrobras PN' }).click()
    await page.getByRole('dialog').getByLabel('Valor total').fill('50,00')
    await page.getByRole('dialog').getByRole('button', { name: 'Registrar' }).click()
    await expect(page.getByText('Proventos recebidos').locator('..')).toContainText('50,00')
    await expect(page.getByRole('table', { name: 'Alocação da carteira por classe' })).toContainText('Ações')
    await expect(page.getByText(/CDI \(10,65% a\.a\.\)/)).toBeVisible()
    await expectNoA11yViolations(page)

    await page.goto('/app/contas')
    await expect(page.getByText(/10\.000,00/).first()).toBeVisible()
    await page.goto('/app/lancamentos')
    await page.getByLabel('Período').getByRole('radio', { name: 'Personalizado' }).click()
    await page.getByLabel('De', { exact: true }).fill('2026-01-01')
    await expect(page.getByText('Aporte · CDB 100% CDI')).toBeVisible()
    await expect(page.getByText('Corretora → Investimentos')).toBeVisible()
    done()
  })
})

test.describe('Cofrinhos e metas', () => {
  test('guardar tira da conta, mostra progresso e quanto guardar por mês; retirar devolve', async ({ page }) => {
    const done = watchErrors(page)
    await startWithProfile(page)
    await createAccount(page, { name: 'Inter corrente', balance: '5.000,00' })
    await page.goto('/app/metas')
    await page.getByRole('button', { name: 'Criar cofrinho' }).click()
    const d = page.getByRole('dialog')
    await d.getByLabel('Nome').fill('Reserva')
    await d.getByLabel('Quanto quer juntar').fill('12.000,00')
    await d.getByLabel('Prazo (opcional)').fill('2027-12-06')
    await d.getByRole('button', { name: 'Criar cofrinho' }).click()
    await expect(page.getByText(/Guarde R\$\s1\.000,00 por mês/)).toBeVisible()

    await page.getByRole('button', { name: 'Guardar' }).click()
    const g = page.getByRole('dialog')
    await expect(g.getByLabel('Valor')).toHaveValue('1000,00')
    await g.getByRole('button', { name: 'Lançar' }).click()
    await expect(g).toBeHidden()
    await expect(page.getByText(/de R\$\s12\.000,00 · 8%/)).toBeVisible()
    await expectNoA11yViolations(page)

    await page.goto('/app/contas')
    await expect(page.getByText(/4\.000,00/).first()).toBeVisible()
    await page.goto('/app/')
    await expect(page.getByRole('link', { name: /Patrimônio líquido/ })).toContainText('5.000,00')

    await page.goto('/app/metas')
    await page.getByRole('button', { name: 'Retirar' }).click()
    const r = page.getByRole('dialog')
    await r.getByLabel('Valor').fill('300,00')
    await r.getByLabel('Para').selectOption({ label: 'Inter corrente' })
    await r.getByRole('button', { name: 'Lançar' }).click()
    await expect(page.getByText(/R\$\s700,00/).first()).toBeVisible()
    done()
  })
})

test.describe('Financiamentos', () => {
  test('Price gera o cronograma, pagar parcela avança e amortizar reduz as próximas', async ({ page }) => {
    const done = watchErrors(page)
    await startWithProfile(page)
    await createAccount(page, { name: 'Inter corrente', balance: '20.000,00' })
    await page.goto('/app/dividas')
    await page.getByRole('button', { name: 'Cadastrar financiamento' }).click()
    const d = page.getByRole('dialog')
    await d.getByLabel('Nome').fill('Carro')
    await d.getByLabel('Valor financiado').fill('12.000,00')
    await d.getByLabel('Juros ao mês (%)').fill('1')
    await d.getByLabel('Parcelas').fill('12')
    await d.getByLabel('1ª parcela vence').fill('2027-01-10')
    await expect(d.getByText(/12 parcelas de R\$\s1\.066,19/)).toBeVisible()
    await d.getByRole('button', { name: 'Cadastrar' }).click()
    await expect(page.getByText('0 de 12 pagas')).toBeVisible()

    await page.getByRole('button', { name: 'Pagar parcela' }).click()
    const pay = page.getByRole('dialog')
    await expect(pay.getByLabel('Valor')).toHaveValue('1066,19')
    await pay.getByRole('button', { name: 'Lançar' }).click()
    await expect(pay).toBeHidden()
    await expect(page.getByText('1 de 12 pagas')).toBeVisible()

    await page.getByRole('button', { name: 'Amortizar' }).click()
    const ex = page.getByRole('dialog')
    await ex.getByLabel('Valor').fill('2.000,00')
    await ex.getByRole('button', { name: 'Registrar amortização' }).click()
    await expect(ex).toBeHidden()
    await expect(page.getByText(/Próxima: parcela 2 de R\$\s8\d\d,\d\d/)).toBeVisible()
    await page.getByRole('button', { name: /Cronograma/ }).click()
    await expect(page.getByRole('table')).toContainText('Saldo depois')
    await expectNoA11yViolations(page)

    await page.goto('/app/contas')
    await expect(page.getByText(/16\.933,81/).first()).toBeVisible()
    done()
  })
})

test.describe('Índices do Banco Central', () => {
  const SERIES: Record<string, unknown> = {
    '432': [{ data: '09/12/2026', valor: '13.75' }],
    '4389': [{ data: '08/12/2026', valor: '13.65' }],
    '13522': [{ data: '01/10/2026', valor: '4.63' }],
  }

  test('busca Selic, CDI e IPCA, mostra a origem e editar à mão volta para o modo manual', async ({ page }) => {
    const done = watchErrors(page)
    await page.route('https://api.bcb.gov.br/**', (route) => {
      const serie = /bcdata\.sgs\.(\d+)/.exec(route.request().url())?.[1] ?? ''
      return route.fulfill({ json: SERIES[serie] ?? [], headers: { 'access-control-allow-origin': '*' } })
    })
    await startWithProfile(page)
    await page.goto('/app/configuracoes')
    await page.getByRole('button', { name: 'Buscar do Banco Central' }).click()
    await expect(page.getByText('Índices do Banco Central: Selic 13,75%, CDI 13,65%, IPCA 4,63%.')).toBeVisible()
    await expect(page.getByLabel('Selic ao ano (%)')).toHaveValue('13,75')
    await expect(page.getByLabel('CDI ao ano (%)')).toHaveValue('13,65')
    await expect(page.getByLabel('IPCA ao ano (%)')).toHaveValue('4,63')
    await expect(page.getByText(/Banco Central, atualizado em .* · Selic de 09\/12, CDI de 08\/12, IPCA de out\/26 \(12 meses\)/)).toBeVisible()
    await expectNoA11yViolations(page)

    // valores persistem
    await page.reload()
    await expect(page.getByLabel('CDI ao ano (%)')).toHaveValue('13,65')

    // digitar um valor à mão desliga a atualização automática
    await page.getByLabel('CDI ao ano (%)').fill('12,00')
    await page.getByRole('button', { name: 'Salvar índices' }).click()
    await expect(page.getByText(/Valores informados à mão/)).toBeVisible()
    done()
  })

  test('Banco Central fora do ar: avisa e mantém os valores', async ({ page }) => {
    await page.route('https://api.bcb.gov.br/**', (route) => route.abort('failed'))
    await startWithProfile(page)
    await page.goto('/app/configuracoes')
    const cdi = await page.getByLabel('CDI ao ano (%)').inputValue()
    await page.getByRole('button', { name: 'Buscar do Banco Central' }).click()
    await expect(page.getByText(/O Banco Central não respondeu/)).toBeVisible()
    await expect(page.getByLabel('CDI ao ano (%)')).toHaveValue(cdi)
    await expect(page.getByText(/Valores informados à mão/)).toBeVisible()
  })
})
