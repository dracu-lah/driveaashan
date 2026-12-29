import { expect, test } from '@playwright/test';
import { createServer, type ViteDevServer } from 'vite';

// The test page is not part of the built game, so it has its own dev server.
let server: ViteDevServer;
let url: string;

test.beforeAll(async () => {
  server = await createServer({ server: { port: 0 }, logLevel: 'error' });
  await server.listen();
  url = `${server.resolvedUrls!.local[0]}tests/browser/fixtures/solid.html`;
});

test.afterAll(() => server.close());

interface Panel {
  log: string[];
  add(name: string): void;
  speed(kmh: number): void;
  unmount(): void;
  mount(): void;
}
declare const panel: Panel;

test('Solid mounts, updates and unmounts from plain TypeScript', async ({ page }) => {
  // Solid's dev build reports misuse as console warnings, so those fail the test too.
  const problems: string[] = [];
  page.on('console', (message) => {
    if (['error', 'warning'].includes(message.type())) problems.push(message.text());
  });
  page.on('pageerror', (error) => problems.push(error.message));
  await page.goto(url);
  const count = page.locator('button.count');

  await expect(page.getByText('No names')).toBeVisible();
  await count.click();
  await expect(count).toHaveText('1');
  await expect(count).toHaveClass('count on');
  await expect(page).toHaveTitle('count 1');

  await page.evaluate(() => (panel.add('Anu'), panel.add('Biju'), panel.speed(31.6)));
  await expect(page.locator('li')).toHaveText(['Anu', 'Biju']);
  await expect(page.getByText('No names')).toHaveCount(0);
  await expect(page.locator('output')).toHaveText('32');
  await page.getByRole('button', { name: 'Biju' }).click();

  await page.keyboard.press('a');
  await expect(count).toHaveText('2');

  await page.evaluate(() => panel.unmount());
  await expect(page.locator('#root')).toBeEmpty();
  await page.keyboard.press('a');
  expect(await page.evaluate(() => panel.log)).toEqual(['Biju', 'panel cleanup']);

  await page.evaluate(() => panel.mount());
  await expect(count).toHaveText('0');
  expect(problems).toEqual([]);
});

test('a component renders to HTML at build time', async () => {
  const { Panel } = await server.ssrLoadModule('/tests/browser/fixtures/solid.panel.tsx');
  const { createComponent, renderToString } = await server.ssrLoadModule('@solidjs/web');
  const html: string = renderToString(() => createComponent(Panel, { names: ['Anu'] }));
  expect(html).toContain('>Anu</button>');
  expect(html).not.toContain('_hk');
});
