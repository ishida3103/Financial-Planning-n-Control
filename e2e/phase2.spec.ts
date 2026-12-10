import { expect, test, type Page } from '@playwright/test'
import { createAccount, expectNoA11yViolations, startWithProfile, watchErrors } from './helpers'

async function expense(page: Page, description: string, value: string, category?: string, date?: string) {
  await page.goto('/app/lancamentos')
  await page.getByRole('button', { name: 'Novo lançamento' }).click()
  const d = page.getByRole('dialog')
  await d.getByLabel('Descrição').fill(description)
  await d.getByLabel('Valor').fill(value)
  if (date) await d.getByLabel('Data').fill(date)
  if (category) await d.getByLabel('Categoria').selectOption({ label: category })
  await d.getByRole('button', { name: 'Lançar' }).click()
  await expect(d).toBeHidden()
}

test.describe('Orçamento', () => {
  test('planeja por categoria, compara com o real e copia o mês anterior', async ({ page }) => {
    const done = watchErrors(page)
    await startWithProfile(page)
    await createAccount(page, { name: 'Inter corrente', balance: '2.000,00', date: '2026-11-01' })
    await expense(page, 'Feira', '300,00', 'Mercado', '2026-12-03')
    await page.goto('/app/orcamento')
    const input = page.getByLabel('Planejado para Mercado')
    await input.fill('500,00')
    await input.press('Enter')
    const row = page.getByRole('row').filter({ hasText: 'Mercado' })
    await expect(row).toContainText('300,00')
    await expect(row).toContainText('200,00')
    await expect(row).toContainText('60%')
    await expectNoA11yViolations(page)

    await page.getByRole('button', { name: 'Próximo mês' }).click()
    await page.getByRole('button', { name: /Copiar de dezembro/ }).click()
    await expect(page.getByLabel('Planejado para Mercado')).toHaveValue('500,00')
    done()
  })
})

test.describe('Desejos e cenários', () => {
  test('lista com total, cenário compara com a base e descarta sem mexer nos dados', async ({ page }) => {
    const done = watchErrors(page)
    await startWithProfile(page)
    await createAccount(page, { name: 'Inter corrente', balance: '10.000,00' })
    await page.goto('/app/desejos')
    await page.getByRole('button', { name: 'Criar lista' }).click()
    let d = page.getByRole('dialog')
    await d.getByLabel('Nome').fill('Casa nova')
    await d.getByRole('button', { name: 'Criar lista' }).click()
    await page.getByRole('button', { name: 'Adicionar item' }).click()
    d = page.getByRole('dialog')
    await d.getByLabel('Item').fill('Sofá')
    await d.getByLabel('Preço').fill('3.000,00')
    await d.getByLabel('Pagamento previsto').selectOption({ label: '6×' })
    await d.getByRole('button', { name: 'Adicionar item' }).click()
    await expect(page.getByText('Total da lista')).toBeVisible()
    await expect(page.getByText(/3\.000,00/).first()).toBeVisible()
    await expectNoA11yViolations(page)

    await page.getByRole('radio', { name: 'Cenários' }).click()
    await page.getByLabel('Nome do novo cenário').fill('Comprar o sofá')
    await page.getByRole('button', { name: 'Criar cenário' }).click()
    await page.getByRole('button', { name: 'Adicionar ajuste' }).click()
    d = page.getByRole('dialog')
    await expect(d.getByLabel('Pagamento')).toHaveValue('6')
    await d.getByRole('button', { name: 'Adicionar ao cenário' }).click()
    await expect(page.getByText('Comprar Sofá')).toBeVisible()
    const diff = page.locator('dt', { hasText: 'Diferença' }).locator('xpath=following-sibling::dd')
    await expect(diff).toContainText('3.000,00')
    await page.getByRole('button', { name: 'Ver como tabela' }).click()
    await expect(page.getByRole('table')).toContainText('Com o cenário')
    await expectNoA11yViolations(page)

    await page.getByRole('button', { name: 'Descartar cenário' }).click()
    await expect(page.getByText('Nenhum cenário ainda')).toBeVisible()
    await page.goto('/app/contas')
    await expect(page.getByText(/10\.000,00/).first()).toBeVisible()
    done()
  })

  test('"Comprei" abre o lançamento preenchido e marca o item', async ({ page }) => {
    await startWithProfile(page)
    await createAccount(page, { name: 'Inter corrente', balance: '1.000,00' })
    await page.goto('/app/desejos')
    await page.getByRole('button', { name: 'Criar lista' }).click()
    await page.getByRole('dialog').getByLabel('Nome').fill('Eletrônicos')
    await page.getByRole('dialog').getByRole('button', { name: 'Criar lista' }).click()
    await page.getByRole('button', { name: 'Adicionar item' }).click()
    await page.getByRole('dialog').getByLabel('Item').fill('Fone')
    await page.getByRole('dialog').getByLabel('Preço').fill('250,00')
    await page.getByRole('dialog').getByRole('button', { name: 'Adicionar item' }).click()
    await page.getByRole('button', { name: 'Comprei' }).click()
    const d = page.getByRole('dialog')
    await expect(d.getByLabel('Descrição')).toHaveValue('Fone')
    await expect(d.getByLabel('Valor')).toHaveValue('250,00')
    await d.getByRole('button', { name: 'Lançar' }).click()
    await expect(page.getByRole('button', { name: 'Desmarcar Fone como comprado' })).toBeVisible()
    await page.goto('/app/contas')
    await expect(page.getByText(/750,00/).first()).toBeVisible()
  })
})

test.describe('Painel e relatórios com dados reais', () => {
  test('o exemplo some no primeiro lançamento e os números fecham', async ({ page }) => {
    const done = watchErrors(page)
    await startWithProfile(page)
    await createAccount(page, { name: 'Inter corrente', balance: '3.000,00', date: '2026-11-01' })
    await expense(page, 'Mercado da semana', '420,00', 'Mercado', '2026-12-04')
    await page.goto('/app/')
    await expect(page.getByText('Estes números são um exemplo.')).toBeHidden()
    const balance = page.getByRole('link', { name: /Saldo em contas/ })
    await expect(balance).toContainText('2.580,00')
    await expect(page.getByRole('link', { name: /Patrimônio líquido/ })).toContainText('2.580,00')
    await expect(page.getByRole('link', { name: /Gasto no mês/ })).toContainText('420,00')
    await expect(page.getByText('Mercado da semana')).toBeVisible()
    await expectNoA11yViolations(page)

    await page.goto('/app/relatorios')
    await expect(page.getByRole('heading', { name: 'Relatórios', level: 1 })).toBeVisible()
    await page.getByRole('button', { name: 'Ver como tabela' }).click()
    await expect(page.getByRole('row').filter({ hasText: /dezembro 2026/i })).toContainText('420,00')
    await expect(page.getByRole('listitem').filter({ hasText: 'Mercado' })).toContainText('100%')
    await page.getByRole('radio', { name: 'Dia' }).click()
    await expectNoA11yViolations(page)
    done()
  })
})

test.describe('Painel — renda comprometida', () => {
  test('mostra o comprometido do próximo mês e a % da renda', async ({ page }) => {
    const done = watchErrors(page)
    await startWithProfile(page) // renda do perfil: 12.000,00
    await createAccount(page, { name: 'Inter corrente', balance: '1.000,00' })
    await page.goto('/app/cartoes')
    await page.getByRole('button', { name: 'Cadastrar cartão' }).click()
    const c = page.getByRole('dialog')
    await c.getByLabel('Nome').fill('Inter Black')
    await c.getByLabel('Limite').fill('5.000,00')
    await c.getByLabel('Dia do fechamento').selectOption('5')
    await c.getByRole('button', { name: 'Criar cartão' }).click()
    await expect(c).toBeHidden()

    const recurrence = async (description: string, value: string, start: string, card?: string) => {
      await page.goto('/app/recorrencias')
      await page.getByRole('button', { name: 'Nova recorrência' }).click()
      const d = page.getByRole('dialog')
      await d.getByLabel('Descrição').fill(description)
      await d.getByLabel('Valor').fill(value)
      if (card) await d.getByLabel('Pago com').selectOption({ label: card })
      await d.getByLabel('Primeira vez em').fill(start)
      await d.getByRole('button', { name: 'Criar recorrência' }).click()
      await expect(d).toBeHidden()
    }
    await recurrence('Aluguel', '3.000,00', '2027-01-10')
    // dia 10 passa do fechamento (5): a cobrança de 10/12 cai na fatura de janeiro
    await recurrence('Academia', '600,00', '2026-12-10', 'Inter Black')

    await page.goto('/app/')
    const card = page.getByRole('region', { name: /Já comprometido em janeiro/ })
    await expect(card).toContainText('3.600,00')
    await expect(card).toContainText('30%')
    await expect(card.getByRole('meter')).toHaveAttribute('aria-valuenow', '30')
    await expect(card.getByRole('link', { name: /Faturas de cartão/ })).toContainText('600,00')
    await expect(card.getByRole('link', { name: /Contas e recorrências/ })).toContainText('3.000,00')
    await expect(card).toContainText('renda mensal do perfil')
    await card.screenshot({ path: 'test-results/commitment-card.png' })
    await expectNoA11yViolations(page)
    done()
  })
})

test.describe('Orçamento — copiar valores para', () => {
  test('copia o orçamento do mês para os próximos 3 meses e avisa ao terminar', async ({ page }) => {
    const done = watchErrors(page)
    await startWithProfile(page)
    await createAccount(page, { name: 'Inter corrente', balance: '2.000,00' })
    await page.goto('/app/orcamento')
    const copy = page.getByRole('button', { name: /Copiar valores para/ })
    await expect(copy).toBeDisabled() // nada planejado ainda
    for (const [cat, value] of [['Mercado', '1.500,00'], ['Transporte', '400,00']]) {
      const input = page.getByLabel(`Planejado para ${cat}`)
      await input.fill(value)
      await input.press('Enter')
    }
    await expect(copy).toBeEnabled()
    // um valor diferente já em fevereiro é substituído
    await page.getByRole('button', { name: 'Próximo mês' }).click()
    await page.getByRole('button', { name: 'Próximo mês' }).click()
    const feb = page.getByLabel('Planejado para Mercado')
    await feb.fill('900,00')
    await feb.press('Enter')
    await page.getByRole('button', { name: 'Mês anterior' }).click()
    await page.getByRole('button', { name: 'Mês anterior' }).click()

    await copy.click()
    const menu = page.getByRole('menu')
    // em dezembro não sobra mês no ano atual
    await expect(menu.getByRole('menuitem', { name: /O ano atual/ })).toHaveAttribute('aria-disabled', 'true')
    await expect(menu.getByRole('menuitem', { name: /Próximos 6 meses/ })).toContainText('jan/27 a jun/27')
    await page.screenshot({ path: 'test-results/budget-copy-menu.png' })
    await menu.getByRole('menuitem', { name: /Próximos 3 meses/ }).click()
    await expect(page.getByText('Orçamento de dezembro copiado para 3 meses (jan/27 a mar/27).')).toBeVisible()

    for (let i = 0; i < 3; i++) {
      await page.getByRole('button', { name: 'Próximo mês' }).click()
      await expect(page.getByLabel('Planejado para Mercado')).toHaveValue('1500,00')
      await expect(page.getByLabel('Planejado para Transporte')).toHaveValue('400,00')
    }
    await page.getByRole('button', { name: 'Próximo mês' }).click() // abril: fora do intervalo
    await expect(page.getByLabel('Planejado para Mercado')).toHaveValue('')
    await expectNoA11yViolations(page)
    done()
  })
})
