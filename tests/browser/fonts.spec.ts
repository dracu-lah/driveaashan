/** The Malayalam font joins its letters whatever language the page is marked with, on a later visit too. */
import { expect, type Page, test } from '@playwright/test';

/** Widths of words with conjuncts in the game's font, under each language mark. */
const widths = (page: Page) =>
  page.evaluate(async () => {
    await document.fonts.load('40px "Baloo Chettan 2"', 'ക');
    return ['ml', 'en'].map((lang) => {
      const span = document.createElement('span');
      span.lang = lang;
      span.style.font = '40px "Baloo Chettan 2"';
      span.textContent = 'ക്ലച്ച് പ്രവർത്തിക്കുന്നു';
      document.body.append(span);
      const { width } = span.getBoundingClientRect();
      span.remove();
      return width;
    });
  });

test('conjuncts keep their shape from the first visit and from the cache', async ({ page }) => {
  await page.goto('/?test');
  await page.getByRole('button', { name: 'മലയാളം' }).click();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 30_000 });
  for (let visit = 0; visit < 2; visit++) {
    const [marked, unmarked] = await widths(page);
    expect(marked).toBe(unmarked);
    await page.reload();
    await expect(page.locator('canvas#view[data-ready]')).toBeAttached({ timeout: 30_000 });
    expect(await page.evaluate(() => document.documentElement.lang)).toBe('ml');
  }
});
