import { expect, test } from '@playwright/test';
import { createServer, type ViteDevServer } from 'vite';

// The test page is not part of the built game, so it has its own dev server.
let server: ViteDevServer;
let url: string;

test.beforeAll(async () => {
  server = await createServer({ server: { port: 0 }, logLevel: 'error' });
  await server.listen();
  url = `${server.resolvedUrls!.local[0]}tests/browser/pages/yard.html`;
});

test.afterAll(() => server.close());
test.use({ viewport: { width: 844, height: 390 } });

for (const view of ['top', 'tilted', 'exit', 'junction', 'junction-top', 'bays', 'bays-top', 'bays-mark']) {
  test(`${view} of the yard and side road`, async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(`${url}?view=${view}`);
    await expect(page.locator('body')).toHaveAttribute('data-ready', 'true');
    await page.screenshot({ path: test.info().outputPath(`${view}.png`) });
    expect(errors).toEqual([]);
  });
}
