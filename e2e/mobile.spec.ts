import { expect, test } from '@playwright/test'
import { createAccount, expectNoA11yViolations, startWithProfile, watchErrors } from './helpers'

test('celular: menu no topo, painel sem rolagem horizontal, contas funcionam', async ({ page }) => {
  const done = watchErrors(page)
  await startWithProfile(page)
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBeLessThanOrEqual(0)
  await expectNoA11yViolations(page)

  await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Contas' }).click()
  await expect(page.getByRole('heading', { name: 'Contas', level: 1 })).toBeVisible()
  await createAccount(page, { name: 'Inter corrente', balance: '1.234,56' })
  await expect(page.getByText('R$ 1.234,56').first()).toBeVisible()
  const overflow2 = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow2).toBeLessThanOrEqual(0)
  done()
})
