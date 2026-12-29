import { expect, test } from '@playwright/test';

test('empty game starts without errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/');

  await expect(page.locator('canvas#view')).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });
  expect(errors).toEqual([]);
});
