import { expect, test, type Page } from '@playwright/test';

const SIZES = [
  { name: '640x360', width: 640, height: 360 },
  { name: '360x640', width: 360, height: 640 },
];

const read = <T>(page: Page, get: string): Promise<T> => page.evaluate(`(${get})(window.session)`) as Promise<T>;

/** Level 1.4, pass A, driven too fast into the bend until the mistake card. */
async function mistake(page: Page, lang: string, errors: string[]): Promise<void> {
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  await page.addInitScript((chosen) =>
    localStorage.setItem('driveaashan.save', JSON.stringify({ v: 2, lang: chosen, settings: {}, stars: {}, seenVariants: {}, finishedScenes: {}, tripLeg: 0, opened: true })),
  lang);
  await page.goto('/?test&variant=0');
  await page.locator('.title-screen nav button').nth(1).click();
  await page.locator('.stop').nth(3).click();
  await page.locator('.screen .btn.primary').click();
  await expect.poll(() => read(page, '(s) => s.run.world.level.id'), { timeout: 30_000 }).toBe('1.4');
  await expect(page.locator('canvas#view[data-ready]')).toBeAttached({ timeout: 30_000 });
  await page.keyboard.down('KeyW');
  await expect(page.locator('.screen-rewind')).toBeVisible({ timeout: 90_000 });
  await page.keyboard.up('KeyW');
}

const shot = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`) });

for (const size of SIZES) {
  for (const lang of ['en', 'ml']) {
    test(`see it again from both seats at ${size.name} in ${lang}`, async ({ page }) => {
      test.setTimeout(240_000);
      await page.setViewportSize(size);
      const errors: string[] = [];
      await mistake(page, lang, errors);
      await shot(page, `card-${size.name}-${lang}`);

      await page.locator('.screen-rewind .see').click();
      const replay = page.locator('.screen-replay');
      await expect(replay.locator('.foot-mark')).toBeVisible({ timeout: 30_000 });
      await shot(page, `mine-${size.name}-${lang}`);

      await replay.locator('.seat').click();
      await expect(replay.locator('.foot-mark')).toHaveCount(0);
      await shot(page, `theirs-${size.name}-${lang}`);
      await replay.locator('.tap').click();
      await expect(replay.locator('.tap')).toHaveCount(0, { timeout: 60_000 });
      await shot(page, `theirs-end-${size.name}-${lang}`);
      for (const button of await replay.locator('button').all()) expect((await button.boundingBox())!.height).toBeGreaterThan(47.9);

      await replay.locator('.back').click();
      await expect(page.locator('.screen-rewind .retry')).toBeVisible();
      expect(errors).toEqual([]);
    });
  }
}

test('reduced motion gets still pictures, and the replay can be left at once', async ({ page }) => {
  test.setTimeout(180_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(SIZES[0]!);
  const errors: string[] = [];
  await mistake(page, 'en', errors);
  await page.locator('.screen-rewind .see').click();
  const replay = page.locator('.screen-replay');
  await expect(replay.locator('.next')).toBeVisible();
  await replay.locator('.seat').click();
  await expect(replay.locator('.tap')).toHaveCount(0);
  await shot(page, 'still-1');
  await replay.locator('.next').click();
  await shot(page, 'still-2');
  await page.keyboard.press('Escape');
  await expect(page.locator('.screen-rewind')).toBeVisible();
  expect(errors).toEqual([]);
});
