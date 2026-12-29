/** The town page, and the screens with no built level yet. */
import { expect, type Page, test } from '@playwright/test';
import { createServer, type ViteDevServer } from 'vite';
import { coveredNames, faults, MAP, shot, SIZES, visit } from './fixtures/map.ts';

for (const size of SIZES) {
  for (const lang of ['en', 'ml'] as const) {
    test(`the town page fits at ${size.width} in ${lang}`, async ({ page }) => {
      test.setTimeout(90_000);
      await page.setViewportSize(size);
      await visit(page, { '1.1': 3 }, lang);
      await page.locator('.title-screen .btn').nth(1).click();
      await page.locator('.route-map .page').click();
      await expect(page.locator('.route-map .stop').first()).toBeVisible();
      await expect(page.locator('.route-map .stop:not(.locked)')).toHaveCount(0);
      await shot(page, `town-locked-${lang}-${size.width}`);
      expect(await faults(page, `${MAP}, .route-map .page`)).toEqual([]);
      await page.locator('.route-map .stop').first().click();
      await shot(page, `town-card-${lang}-${size.width}`);
      await page.getByRole('button', { name: lang === 'en' ? 'Open all stops' : /./ }).last().click();
      await expect(page.locator('.route-map .stop.next')).toBeFocused();
      await shot(page, `town-open-${lang}-${size.width}`);
      expect(await faults(page, MAP)).toEqual([]);
    });

    test(`an unknown level opens the map at ${size.width} in ${lang}`, async ({ page }) => {
      await page.setViewportSize(size);
      await visit(page, { '1.1': 3 }, lang, {}, '&level=town.99');
      await expect(page.locator('dialog.route-map')).toBeVisible();
      await shot(page, `unknown-${lang}-${size.width}`);
    });
  }
}

test.describe('screens with no built level yet', () => {
  let server: ViteDevServer;
  let url: string;

  test.beforeAll(async () => {
    server = await createServer({ server: { port: 0 }, logLevel: 'error' });
    await server.listen();
    url = `${server.resolvedUrls!.local[0]}tests/browser/pages/ui.html`;
  });
  test.afterAll(() => server.close());

  /** Stars or "Next" off the screen, or lying on another stop. */
  const astray = (page: Page) =>
    page.evaluate(() => {
      const found: string[] = [];
      const stops = [...document.querySelectorAll('.route-map .stop')];
      stops.forEach((stop, at) => {
        for (const part of stop.querySelectorAll('.stars, .flag')) {
          const one = part.getBoundingClientRect();
          const what = `${part.getAttribute('class')} of ${at + 1}`;
          if (one.left < 0 || one.right > innerWidth || one.top < 0 || one.bottom > innerHeight) found.push(`${what} leaves the screen`);
          const others = stops.filter((other) => other !== stop).flatMap((other) => [...other.querySelectorAll('.stone, .tag, .stars')]);
          for (const other of [...others, ...document.querySelectorAll('.route-map header > *, .route-map .map-more, .route-map .strip')]) {
            const two = other.getBoundingClientRect();
            if (Math.min(one.right, two.right) - Math.max(one.left, two.left) > 1 && Math.min(one.bottom, two.bottom) - Math.max(one.top, two.top) > 1) {
              found.push(`${what} covers ${other.getAttribute('class')} "${other.textContent}"`);
            }
          }
        }
      });
      return found;
    });

  for (const size of SIZES) {
    for (const lang of ['en', 'ml']) {
      for (const text of ['normal', 'large']) {
        test(`ten town stops and the board fit at ${size.width} in ${lang}, ${text} text`, async ({ page }) => {
          test.setTimeout(90_000);
          await page.setViewportSize(size);
          const open = async (query: string): Promise<void> => {
            await page.goto(`${url}?lang=${lang}&text=${text}&${query}`);
            await expect(page.locator('body')).toHaveAttribute('data-ready', 'true');
          };
          await open('screen=townmap&n=10');
          await shot(page, `town-ten-${lang}-${size.width}-${text}`);
          await expect(page.locator('.map-more')).toBeVisible();
          expect(await faults(page, '.route-map header > *, .route-map .map-more, .route-map .strip')).toEqual([]);
          expect(await coveredNames(page)).toEqual([]);
          expect(await astray(page)).toEqual([]);
          await open('screen=way');
          await shot(page, `board-${lang}-${size.width}-${text}`);
          expect(await faults(page, '.screen-way .btn')).toEqual([]);
          await expect(page.locator('.way-to-right')).toBeFocused();
        });
      }
    }
  }
});
