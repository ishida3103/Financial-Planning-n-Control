import AxeBuilder from '@axe-core/playwright'
import { expect, type Page } from '@playwright/test'

/** Fails the test on any uncaught page error or console error. */
export function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') errors.push(`${m.type()}: ${m.text()}`)
  })
  return () => expect(errors, 'erros no console').toEqual([])
}

export async function startWithProfile(page: Page, name = 'Lucas', income = '12.000,00') {
  await page.goto('/app/')
  await page.getByLabel('Seu nome').fill(name)
  if (income) await page.getByLabel('Renda mensal (opcional)').fill(income)
  await page.getByRole('button', { name: 'Começar' }).click()
  await expect(page.getByRole('heading', { name: 'Painel', level: 1 })).toBeVisible()
}

export async function createAccount(
  page: Page,
  a: { name: string; type?: string; bank?: string; currency?: string; balance: string; date?: string },
) {
  await page.goto('/app/contas')
  const first = page.getByRole('button', { name: 'Cadastrar a primeira conta' })
  if (await first.isVisible()) await first.click()
  else await page.getByRole('button', { name: 'Nova conta' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Nome').fill(a.name)
  if (a.type) await dialog.getByLabel('Tipo').selectOption({ label: a.type })
  if (a.bank) await dialog.getByLabel('Instituição').selectOption(a.bank)
  if (a.currency) await dialog.getByLabel('Moeda').selectOption(a.currency)
  await dialog.getByLabel('Saldo inicial').fill(a.balance)
  if (a.date) await dialog.getByLabel('Saldo em').fill(a.date)
  await dialog.getByRole('button', { name: 'Criar conta' }).click()
  await expect(dialog).toBeHidden()
}

export async function expectNoA11yViolations(page: Page) {
  const result = await new AxeBuilder({ page })
    // Toasts fade out while stacked; their transient opacity is not a resting state.
    .exclude("[data-sonner-toaster]")
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze()
  const describe = (v: (typeof result.violations)[number]) =>
    `${v.id}: ${v.help} -> ${v.nodes.map((n) => `${n.target.join(" ")} [${(n.failureSummary ?? "").split("\n")[1] ?? ""}]`).join(" | ")}`
  expect(result.violations.map(describe)).toEqual([])
}
