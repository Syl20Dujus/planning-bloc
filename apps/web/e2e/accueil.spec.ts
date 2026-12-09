import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test("la page d'accueil s'affiche sans problème d'accessibilité", async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Planning Bloc Opératoire' })).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations).toEqual([]);
});
