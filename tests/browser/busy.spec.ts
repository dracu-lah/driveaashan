import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 640, height: 360 }, hasTouch: true });

test('the busy road loads, warns, and can be driven to the next scene', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  await page.goto('/?busy&seed=1&test');
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.locator('canvas#view[data-ready]')).toBeAttached({ timeout: 30_000 });
  const read = (get: string): Promise<unknown> => page.evaluate(`window.session.${get}`);
  expect(await read('run.world.level.id')).toBe('busy');

  await page.keyboard.down('KeyW');
  await page.waitForFunction('window.session.hud.hint?.key.startsWith("busy.")', null, { timeout: 30_000 });
  await page.waitForFunction('window.session.phase !== "driving"', null, { timeout: 90_000 });
  await page.keyboard.up('KeyW');
  expect(errors).toEqual([]);
});

test('it is the second of the four parts once 1.4 has a star', async ({ page }) => {
  await page.goto('/?test');
  await page.getByRole('button', { name: 'English' }).click();
  await page.locator('.screen-ask .row').first().click();
  await page.evaluate(() => {
    const key = 'driveaashan.save';
    const save = JSON.parse(localStorage.getItem(key)!);
    localStorage.setItem(key, JSON.stringify({ ...save, stars: { '1.1': 1, '1.4': 1 } }));
  });
  await page.reload();
  await page.getByRole('button', { name: 'Route map' }).click();
  await page.getByRole('button', { name: 'More' }).click();
  await page.getByRole('button', { name: /Busy road/ }).click();
  await expect.poll(() => page.evaluate('window.session.run.world.level.id'), { timeout: 30_000 }).toBe('busy');
  await expect(page.locator('canvas#view[data-ready]')).toBeAttached({ timeout: 30_000 });
});
