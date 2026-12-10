import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { createAccount, expectNoA11yViolations, startWithProfile, watchErrors } from './helpers'

test.describe('Primeiro acesso e perfil', () => {
  test('boas-vindas valida o nome e cria o perfil com categorias padrão', async ({ page }) => {
    const done = watchErrors(page)
    await page.goto('/app/')
    await expectNoA11yViolations(page)
    await page.getByRole('button', { name: 'Começar' }).click()
    await expect(page.getByText('Como devemos chamar você?')).toBeVisible()
    await page.getByLabel('Seu nome').fill('Lucas')
    await page.getByLabel('Renda mensal (opcional)').fill('abc')
    await page.getByRole('button', { name: 'Começar' }).click()
    await expect(page.getByText(/Use um valor como 8.500,00/)).toBeVisible()
    await page.getByLabel('Renda mensal (opcional)').fill('12.000,00')
    await page.getByRole('button', { name: 'Começar' }).click()
    await expect(page.getByRole('heading', { name: 'Painel', level: 1 })).toBeVisible()

    await page.getByRole('link', { name: 'Categorias' }).first().click()
    await expect(page.getByRole('tab', { name: /Gastos 9/ })).toBeVisible()
    await expect(page.getByRole('tab', { name: /Ganhos 3/ })).toBeVisible()
    done()
  })

  test('dados continuam depois de recarregar a página', async ({ page }) => {
    await startWithProfile(page)
    await createAccount(page, { name: 'Inter corrente', balance: '1.000,00' })
    await page.reload()
    await expect(page.getByText('Inter corrente')).toBeVisible()
    await expect(page.getByText('R$ 1.000,00').first()).toBeVisible()
  })
})

test.describe('Painel', () => {
  test('mostra exemplo identificado, navega meses e passa no axe', async ({ page }) => {
    const done = watchErrors(page)
    await startWithProfile(page)
    await expect(page.getByText('Estes números são um exemplo.')).toBeVisible()
    for (const kpi of ['Patrimônio líquido', 'Saldo em contas', 'Gasto no mês', 'Investido'])
      await expect(page.getByRole('link', { name: new RegExp(kpi) })).toBeVisible()

    const month = page.locator('header [aria-live="polite"]')
    const current = await month.textContent()
    await page.getByRole('button', { name: 'Próximo mês' }).click()
    await expect(month).not.toHaveText(current!)
    await page.getByRole('button', { name: 'Mês anterior' }).click()
    await expect(month).toHaveText(current!)

    await page.getByRole('button', { name: 'Ver como tabela' }).click()
    await expect(page.getByRole('table')).toContainText('Previsto')
    await page.getByRole('button', { name: 'Ver gráfico' }).click()

    await expectNoA11yViolations(page)
    await page.getByRole('button', { name: 'Novo lançamento' }).click()
    await expect(page.getByRole('dialog', { name: 'Novo lançamento' })).toBeVisible()
    done()
  })

  test('o exemplo fecha a conta: patrimônio = contas + investido − dívidas', async ({ page }) => {
    await startWithProfile(page)
    const value = async (label: string) => {
      const text = await page.getByRole('link', { name: new RegExp(label) }).locator('p').nth(1).textContent()
      return Number(text!.replace(/[^\d,-]/g, '').replace(',', '.'))
    }
    const debtText = await page.getByText(/Patrimônio = contas/).textContent()
    const debt = Number(debtText!.match(/R\$\s?([\d.,]+)/)![1].replace(/\./g, '').replace(',', '.'))
    const net = (await value('Patrimônio líquido')) * 1
    const accounts = await value('Saldo em contas')
    const invested = await value('Investido')
    expect(Math.round((accounts + invested - debt) * 100)).toBe(Math.round(net * 100))
  })
})

test.describe('Contas', () => {
  test('cria, valida, edita, arquiva, reativa e exclui', async ({ page }) => {
    const done = watchErrors(page)
    await startWithProfile(page)
    await page.goto('/app/contas')
    await expect(page.getByText('Nenhuma conta ainda')).toBeVisible()

    await page.getByRole('button', { name: 'Cadastrar a primeira conta' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('button', { name: 'Criar conta' }).click()
    await expect(dialog.getByText(/Dê um nome à conta/)).toBeVisible()
    await dialog.getByLabel('Nome').fill('Inter corrente')
    await dialog.getByLabel('Saldo inicial').fill('12,345')
    await dialog.getByRole('button', { name: 'Criar conta' }).click()
    await expect(dialog.getByText(/vírgula para os centavos/)).toBeVisible()
    await expectNoA11yViolations(page)
    await dialog.getByLabel('Instituição').selectOption('Inter')
    await dialog.getByLabel('Saldo inicial').fill('4.312,55')
    await dialog.getByRole('button', { name: 'Criar conta' }).click()
    await expect(page.getByText('Conta criada.')).toBeVisible()

    await createAccount(page, { name: 'Cheque especial', balance: '-250,00' })
    await createAccount(page, { name: 'Conta EUA', type: 'Conta corrente', currency: 'USD', balance: '1.000,00' })
    await expect(page.getByText('Total em reais')).toContainText('R$ 4.062,55')
    await expect(page.getByText('1 em outra moeda')).toBeVisible()
    await expect(page.getByText('US$ 1.000,00', { exact: true })).toBeVisible()

    await page.getByRole('button', { name: 'Editar Inter corrente' }).click()
    await expect(page.getByRole('dialog').getByLabel('Saldo inicial')).toHaveValue('4312,55')
    await page.getByRole('dialog').getByLabel('Nome').fill('Inter principal')
    await page.getByRole('dialog').getByRole('button', { name: 'Salvar alterações' }).click()
    await expect(page.getByText('Inter principal')).toBeVisible()

    await page.getByRole('button', { name: 'Arquivar Cheque especial' }).click()
    await expect(page.getByRole('heading', { name: 'Arquivadas' })).toBeVisible()
    await expect(page.getByText('Total em reais')).toContainText('R$ 4.312,55')
    await page.getByRole('button', { name: 'Reativar Cheque especial' }).click()
    await expect(page.getByRole('heading', { name: 'Arquivadas' })).toBeHidden()

    await page.getByRole('button', { name: 'Excluir Conta EUA' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Manter' }).click()
    await expect(page.getByText('Conta EUA')).toBeVisible()
    await page.getByRole('button', { name: 'Excluir Conta EUA' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Excluir conta' }).click()
    await expect(page.getByText('Conta EUA')).toBeHidden()
    await expectNoA11yViolations(page)
    done()
  })

  test('Esc fecha o formulário sem salvar', async ({ page }) => {
    await startWithProfile(page)
    await page.goto('/app/contas')
    await page.getByRole('button', { name: 'Cadastrar a primeira conta' }).click()
    await page.getByRole('dialog').getByLabel('Nome').fill('Rascunho')
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toBeHidden()
    await expect(page.getByText('Nenhuma conta ainda')).toBeVisible()
  })
})

test.describe('Categorias', () => {
  test('cria, impede duplicata, cria subcategoria, edita e exclui', async ({ page }) => {
    const done = watchErrors(page)
    await startWithProfile(page)
    await page.goto('/app/categorias')
    await page.getByRole('button', { name: 'Nova categoria' }).click()
    let dialog = page.getByRole('dialog')
    await dialog.getByLabel('Nome').fill('mercado')
    await dialog.getByRole('button', { name: 'Criar categoria' }).click()
    await expect(dialog.getByText('Já existe uma categoria com esse nome.')).toBeVisible()
    await dialog.getByLabel('Nome').fill('Pets')
    await dialog.getByText('Violeta', { exact: true }).click({ force: true })
    await dialog.getByRole('button', { name: 'Criar categoria' }).click()
    await expect(page.getByText('Pets', { exact: true })).toBeVisible()

    await page.getByRole('button', { name: 'Nova categoria' }).click()
    dialog = page.getByRole('dialog')
    await dialog.getByLabel('Nome').fill('Veterinário')
    await dialog.getByLabel('Dentro de').selectOption({ label: 'Pets' })
    await dialog.getByRole('button', { name: 'Criar categoria' }).click()
    await expect(page.getByText('Veterinário')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Excluir Pets' })).toBeDisabled()

    await page.getByRole('button', { name: 'Excluir Veterinário' }).click()
    await expect(page.getByText('Veterinário')).toBeHidden()
    await expect(page.getByRole('button', { name: 'Excluir Pets' })).toBeEnabled()

    await page.getByRole('tab', { name: /Ganhos/ }).click()
    await expect(page.getByText('Salário')).toBeVisible()
    await expect(page.getByText('Pets', { exact: true })).toBeHidden()
    await expectNoA11yViolations(page)
    done()
  })
})

test.describe('Perfis e isolamento', () => {
  test('cada perfil só vê os próprios dados', async ({ page }) => {
    const done = watchErrors(page)
    await startWithProfile(page, 'Lucas')
    await createAccount(page, { name: 'Conta do Lucas', balance: '100,00' })

    await page.goto('/app/configuracoes')
    await page.getByLabel('Nome').fill('Ana')
    await page.getByLabel('Renda mensal').fill('8.000,00')
    await page.getByRole('button', { name: 'Criar perfil' }).click()
    await expect(page.getByText('Perfil Ana criado e ativo.')).toBeVisible()

    await page.goto('/app/contas')
    await expect(page.getByText('Nenhuma conta ainda')).toBeVisible()
    await createAccount(page, { name: 'Conta da Ana', balance: '50,00' })
    await expect(page.getByText('Conta do Lucas')).toBeHidden()

    await page.getByRole('button', { name: /trocar perfil/i }).click()
    await page.getByRole('menuitem', { name: /Lucas/ }).click()
    await expect(page.getByText('Conta do Lucas')).toBeVisible()
    await expect(page.getByText('Conta da Ana')).toBeHidden()

    await page.goto('/app/configuracoes')
    await page.getByRole('button', { name: /Renda mensal R\$ 12.000,00/ }).click()
    await page.getByLabel('Renda mensal de Lucas').fill('13.500,00')
    await page.locator('#perfis').getByRole('button', { name: 'Salvar', exact: true }).click()
    await expect(page.getByRole('button', { name: /Renda mensal R\$ 13.500,00/ })).toBeVisible()
    await expectNoA11yViolations(page)
    done()
  })
})

test.describe('Backup', () => {
  test('baixa e restaura um backup', async ({ page }) => {
    const done = watchErrors(page)
    await startWithProfile(page)
    await createAccount(page, { name: 'Antes do backup', balance: '10,00' })
    await page.goto('/app/configuracoes')
    await expect(page.getByText('Nunca')).toBeVisible()
    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Baixar backup' }).click()
    const file = await download
    expect(file.suggestedFilename()).toMatch(/^trilha-backup-.*\.json$/)
    const path = await file.path()
    const json = JSON.parse(await readFile(path, 'utf8'))
    expect(json.format).toBe('trilha-backup')
    await expect(page.getByText('Nunca')).toBeHidden()

    await createAccount(page, { name: 'Depois do backup', balance: '20,00' })
    await page.goto('/app/configuracoes')
    await page.locator('input[type=file]').setInputFiles(path)
    await page.getByRole('alertdialog').getByRole('button', { name: 'Substituir dados' }).click()
    await expect(page.getByText('Continuar como')).toBeVisible()
    await page.getByRole('button', { name: /Lucas/ }).click()
    await page.goto('/app/contas')
    await expect(page.getByText('Antes do backup')).toBeVisible()
    await expect(page.getByText('Depois do backup')).toBeHidden()
    done()
  })

  test('recusa arquivo que não é backup', async ({ page }) => {
    await startWithProfile(page)
    await page.goto('/app/configuracoes')
    await page.locator('input[type=file]').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') })
    await expect(page.getByRole('alertdialog')).toBeHidden()
    await expect(page.locator('[data-sonner-toast]')).toBeVisible()
  })
})

test.describe('Navegação', () => {
  test('todas as telas do menu abrem sem erro', async ({ page }) => {
    const done = watchErrors(page)
    await startWithProfile(page)
    await createAccount(page, { name: 'Inter corrente', balance: '10,00' })
    const nav = page.getByRole('navigation', { name: 'Principal' }).first()
    const labels = await nav.getByRole('link').allTextContents()
    expect(labels.length).toBeGreaterThan(10)
    for (const label of labels) {
      await nav.getByRole('link', { name: label, exact: true }).click()
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    }
    await page.goto('/app/grupos')
    await expect(page.getByText('Em construção')).toBeHidden()
    await expectNoA11yViolations(page)
    done()
  })

  test('navegação por teclado: pular para o conteúdo', async ({ page }) => {
    await startWithProfile(page)
    await page.keyboard.press('Tab')
    await expect(page.getByRole('link', { name: 'Pular para o conteúdo' })).toBeFocused()
  })
})

test.describe('Movimento', () => {
  test('com "reduzir movimento", diálogo abre sem animação e o fundo não desfoca', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await startWithProfile(page)
    await page.goto('/app/contas')
    await page.getByRole('button', { name: 'Cadastrar a primeira conta' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    const style = await dialog.evaluate((el) => {
      const backdrop = document.querySelector('[data-slot="dialog-overlay"]') as HTMLElement | null
      return {
        animation: parseFloat(getComputedStyle(el).animationDuration),
        backdropFilter: backdrop ? getComputedStyle(backdrop).backdropFilter : 'none',
      }
    })
    expect(style.animation).toBeLessThan(0.01)
    expect(style.backdropFilter).toBe('none')
  })
})
